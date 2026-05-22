import { NextResponse } from 'next/server';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const returnedState = url.searchParams.get('state');
  const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID;
  const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET;

  if (!code || !returnedState) {
    return new NextResponse('Missing code/state', { status: 400 });
  }

  const cookieState = req.headers.get('cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((c) => c.startsWith('gh_oauth_state='))
    ?.split('=')[1];

  if (!cookieState || cookieState !== returnedState) {
    return new NextResponse('Invalid state', { status: 400 });
  }

  if (!GITHUB_CLIENT_ID || !GITHUB_CLIENT_SECRET) {
    return new NextResponse('GitHub OAuth not configured', { status: 500 });
  }

  const tokenResp = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: GITHUB_CLIENT_ID, client_secret: GITHUB_CLIENT_SECRET, code }),
  });

  const data = await tokenResp.json();
  if (!data?.access_token) {
    return new NextResponse('Failed to exchange code for token', { status: 500 });
  }

  const res = NextResponse.redirect('/');
  // set token cookie (HttpOnly)
  res.cookies.set('gh_token', data.access_token, { httpOnly: true, path: '/', maxAge: 60 * 60 * 24 * 30 });
  // clear state cookie
  res.cookies.set('gh_oauth_state', '', { httpOnly: true, path: '/', maxAge: 0 });
  return res;
}
