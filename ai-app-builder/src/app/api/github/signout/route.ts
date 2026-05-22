import { NextResponse } from 'next/server';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  // Clear the gh_token cookie by setting it to empty and max-age 0
  res.cookies.set('gh_token', '', { path: '/', httpOnly: true, maxAge: 0 });
  return res;
}
