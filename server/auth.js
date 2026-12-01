import { configured, supabase } from './supabase.js';

const COOKIE = '__Host-aone-admin';
const attrs = 'Path=/; HttpOnly; Secure; SameSite=Lax';
const signIn = '/admin/sign-in/';

const markup = (form, message = '') => new Response(`<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Admin sign in | Aone Prints</title><link rel="stylesheet" href="/assets/site.css"></head>
<body><main class="wrap section"><h1>Admin sign in</h1><div class="form">${message ? `<p role="status">${message}</p>` : ''}${form}</div><p><a href="/">Back to website</a></p></main></body></html>`,
{ headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });

const emailForm = `<form method="post" action="${signIn}"><label class="field">Owner email<input required name="email" type="email" autocomplete="email"></label><button class="btn">Send sign-in email</button></form>`;
const verifyForm = `<form method="post" action="/admin/verify/"><label class="field">Sign-in link or six-digit email code<input required name="proof" autocomplete="one-time-code" maxlength="2200"></label><button class="btn">Verify</button></form><p><a href="${signIn}">Send a new sign-in email</a></p>`;

function destination(url, path, cookie) {
  return new Response(null, { status: 303, headers: {
    Location: new URL(path, url).href, 'Cache-Control': 'no-store', ...(cookie ? { 'Set-Cookie': cookie } : {})
  } });
}

function ownerEmail() {
  return process.env.ADMIN_EMAIL?.trim().toLowerCase();
}

export async function authorized(request) {
  const token = (request.headers.get('Cookie') || '').split(';').map(part => part.trim())
    .find(part => part.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  if (!token || !configured()) return false;
  const { ok, data } = await supabase('/auth/v1/user', { token });
  return Boolean(ok && data.email_confirmed_at && data.email?.toLowerCase() === ownerEmail());
}

function extractProof(raw) {
  if (/^\d{6}$/.test(raw)) return { email: ownerEmail(), token: raw, type: 'email' };
  try {
    const url = new URL(raw);
    if (url.origin !== new URL(process.env.SUPABASE_URL).origin || url.pathname !== '/auth/v1/verify') return null;
    const token = url.searchParams.get('token');
    const type = url.searchParams.get('type');
    if (token && ['magiclink', 'signup', 'email'].includes(type)) return { token_hash: token, type: 'email' };
  } catch {}
  return null;
}

export function adminRedirect(url) {
  return destination(url, signIn);
}

export async function authRoute(request, url) {
  if (!configured()) return markup('', 'Admin sign-in is temporarily unavailable.');
  if (request.method === 'GET') {
    if (url.pathname === signIn) return markup(emailForm);
    return new Response('Method not allowed', { status: 405 });
  }
  if (request.method !== 'POST' || request.headers.get('Origin') !== url.origin) {
    return new Response('Forbidden', { status: 403 });
  }
  if (url.pathname === '/admin/sign-out/') return destination(url, signIn, `${COOKIE}=; ${attrs}; Max-Age=0`);
  if (Number(request.headers.get('Content-Length')) > 5000) return new Response('Request too large', { status: 413 });
  const form = new URLSearchParams(await request.text());
  if (url.pathname === signIn) {
    if (form.get('email')?.trim().toLowerCase() === ownerEmail()) {
      const { ok } = await supabase('/auth/v1/otp', { method: 'POST', body: { email: ownerEmail(), create_user: true } });
      if (!ok) return markup(emailForm, 'The sign-in email could not be sent. Please try again later.');
    }
    return markup(verifyForm, 'If this is the owner address, check your email. Copy the sign-in link or code into the field below.');
  }
  const body = extractProof(form.get('proof')?.trim() || '');
  if (!body) return markup(verifyForm, 'Enter the sign-in link or code from the Supabase email.');
  const { ok, data } = await supabase('/auth/v1/verify', { method: 'POST', body });
  if (!ok || !data.access_token || !data.user?.email_confirmed_at ||
      data.user.email?.toLowerCase() !== ownerEmail()) {
    return markup(verifyForm, 'This sign-in link or code could not be verified. Request a new email.');
  }
  const maxAge = Math.min(3600, Number(data.expires_in) || 3600);
  return destination(url, '/admin/', `${COOKIE}=${data.access_token}; ${attrs}; Max-Age=${maxAge}`);
}
