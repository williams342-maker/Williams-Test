import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  const token = req.headers.get('cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((c) => c.startsWith('gh_token='))
    ?.split('=')[1];

  if (!token) {
    return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });
  }

  const body = await req.json();
  const { owner, repo, path, message, content, createRepo, branch, createBranch } = body;
  if (!owner || !repo || !path || !content) {
    return NextResponse.json({ error: 'missing_fields' }, { status: 400 });
  }

  try {
    // Optionally create repo
    if (createRepo) {
      const createResp = await fetch('https://api.github.com/user/repos', {
        method: 'POST',
        headers: { Authorization: `token ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: repo, private: false }),
      });
      if (!createResp.ok && createResp.status !== 422) {
        const text = await createResp.text();
        return NextResponse.json({ error: `create_repo_failed: ${text}` }, { status: 500 });
      }
    }

    // If branch requested, attempt to create branch from default branch if asked
    if (branch) {
      // Get repo info to find default branch
      const repoInfo = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
        headers: { Authorization: `token ${token}`, Accept: 'application/vnd.github.v3+json' },
      });
      if (!repoInfo.ok) {
        return NextResponse.json({ error: 'repo_lookup_failed' }, { status: 500 });
      }
      const repoJson = await repoInfo.json();
      const defaultBranch = repoJson.default_branch;

      if (createBranch && branch !== defaultBranch) {
        // Get default branch ref sha
        const refResp = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/ref/heads/${encodeURIComponent(defaultBranch)}`, {
          headers: { Authorization: `token ${token}`, Accept: 'application/vnd.github.v3+json' },
        });
        if (!refResp.ok) {
          return NextResponse.json({ error: 'default_ref_lookup_failed' }, { status: 500 });
        }
        const refJson = await refResp.json();
        const sha = refJson.object?.sha;
        if (!sha) {
          return NextResponse.json({ error: 'default_ref_no_sha' }, { status: 500 });
        }

        // Attempt to create new branch ref
        const createRefResp = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/refs`, {
          method: 'POST',
          headers: { Authorization: `token ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ref: `refs/heads/${branch}`, sha }),
        });

        // If the ref already exists, ignore the 422
        if (!createRefResp.ok && createRefResp.status !== 422) {
          const text = await createRefResp.text();
          return NextResponse.json({ error: `create_ref_failed: ${text}` }, { status: 500 });
        }
      }
    }

    // Determine if file exists to get sha (for update)
    const contentsUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeURIComponent(path)}${branch ? `?ref=${encodeURIComponent(branch)}` : ''}`;
    let existingSha: string | undefined;
    const getResp = await fetch(contentsUrl, { headers: { Authorization: `token ${token}`, Accept: 'application/vnd.github.v3+json' } });
    if (getResp.ok) {
      const getJson = await getResp.json();
      existingSha = getJson.sha;
    }

    // Prepare PUT body
    const putUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodeURIComponent(path)}`;
    const putBody: Record<string, unknown> = { message: message || 'Add preview', content };
    if (branch) (putBody as Record<string, unknown>).branch = branch;
    if (existingSha) (putBody as Record<string, unknown>).sha = existingSha;

    const putResp = await fetch(putUrl, {
      method: 'PUT',
      headers: { Authorization: `token ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(putBody),
    });

    if (!putResp.ok) {
      const text = await putResp.text();
      return NextResponse.json({ error: `upload_failed: ${text}` }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
