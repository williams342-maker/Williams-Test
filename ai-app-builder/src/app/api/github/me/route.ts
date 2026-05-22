import { NextResponse } from 'next/server';

export async function GET(req: Request) {
  const token = req.headers.get('cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((c) => c.startsWith('gh_token='))
    ?.split('=')[1];

  if (!token) {
    return NextResponse.json({ error: 'not_authenticated' }, { status: 401 });
  }

  const resp = await fetch('https://api.github.com/user', {
    headers: { Authorization: `token ${token}`, Accept: 'application/vnd.github.v3+json' },
  });

  if (!resp.ok) {
    return NextResponse.json({ error: 'failed' }, { status: resp.status });
  }

  const data = await resp.json();
  return NextResponse.json({ login: data.login, id: data.id, name: data.name, avatar_url: data.avatar_url, html_url: data.html_url });
}
