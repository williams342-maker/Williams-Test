import { NextResponse } from 'next/server';

export async function GET() {
  const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID;
  const redirectUri = `${process.env.NEXT_PUBLIC_APP_URL ?? ''}/api/github/callback`;
  if (!GITHUB_CLIENT_ID) {
    return new NextResponse('GitHub client id not configured', { status: 500 });
  }

  const state = crypto.randomUUID();
  const params = new URLSearchParams({
    client_id: GITHUB_CLIENT_ID,
    redirect_uri: redirectUri,
    scope: 'repo',
    state,
    allow_signup: 'true',
  });

  const url = `https://github.com/login/oauth/authorize?${params.toString()}`;
  const res = NextResponse.redirect(url);
  // store state in cookie for verification
  res.cookies.set('gh_oauth_state', state, { httpOnly: true, path: '/', maxAge: 300 });
  return res;
}
