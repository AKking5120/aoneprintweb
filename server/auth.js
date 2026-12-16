import { createHmac, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const cookieName = '__Host-aone-admin';
const cookieAttributes = 'Path=/; HttpOnly; Secure; SameSite=Lax';
const signIn = '/admin/sign-in/';
const sessionSeconds = 3600;
const attempts = new Map();
const attemptWindow = 60_000;

const loginForm = `<form method="post" action="${signIn}">
<label class="field">Admin ID<input required name="id" maxlength="100" autocomplete="username" autocapitalize="none"></label>
<label class="field">Password<input required name="password" type="password" maxlength="128" autocomplete="current-password"></label>
<button class="btn">Sign in</button></form><p><a href="/admin/work/login/">Staff sign in</a></p>`;

function markup(form, message = '', status = 200) {
  return new Response(`<!doctype html><html lang="en-IN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>Admin sign in | Aone Prints</title><link rel="icon" href="/assets/aone.svg" type="image/svg+xml"><link rel="stylesheet" href="/assets/site.css"></head>
<body><main class="wrap section"><a href="/"><img class="shop-logo" src="/assets/aone.svg" alt="A-One Prints" width="100" height="76"></a><h1>Admin sign in</h1><div class="form">${message ? `<p role="status">${message}</p>` : ''}${form}</div><p><a href="/">Back to website</a></p></main></body></html>`,
  { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

function destination(url, path, cookie) {
  return new Response(null, { status: 303, headers: {
    Location: new URL(path, url).href, 'Cache-Control': 'no-store', ...(cookie ? { 'Set-Cookie': cookie } : {})
  } });
}

function credentials() {
  const { ADMIN_ID: id, ADMIN_PASSWORD_HASH: hash, ADMIN_SESSION_SECRET: secret } = process.env;
  return id && /^[a-f\d]{32}:[a-f\d]{128}$/i.test(hash || '') && /^[a-f\d]{64}$/i.test(secret || '')
    ? { id, hash, secret } : null;
}

function signature(expiry, { id, hash, secret }) {
  return createHmac('sha256', Buffer.from(secret, 'hex')).update(JSON.stringify([id, hash, expiry])).digest();
}

export function authorized(request) {
  const config = credentials();
  const token = (request.headers.get('Cookie') || '').split(';').map(part => part.trim())
    .find(part => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  if (!config || !/^\d{10}\.[a-f\d]{64}$/.test(token || '')) return false;
  const [expiry, supplied] = token.split('.');
  return Number(expiry) > Math.floor(Date.now() / 1000) &&
    timingSafeEqual(Buffer.from(supplied, 'hex'), signature(expiry, config));
}

function allowAttempt(ip, now) {
  if (attempts.size > 512) {
    for (const [key, attempt] of attempts) {
      if (attempt.expires <= now) attempts.delete(key);
    }
  }
  let attempt = attempts.get(ip);
  if (!attempt || attempt.expires <= now) {
    if (!attempt && attempts.size >= 1024) return false;
    attempt = { expires: now + attemptWindow, count: 0 };
    attempts.set(ip, attempt);
  }
  attempt.count += 1;
  return attempt.count <= 6;
}

export function adminRedirect(url) {
  return destination(url, signIn);
}

export async function authRoute(request, url) {
  const config = credentials();
  if (request.method === 'GET' && url.pathname === signIn) {
    if (authorized(request)) return destination(url, '/admin/');
    return config ? markup(loginForm) : markup('', 'Admin sign-in is temporarily unavailable.', 503);
  }
  if (request.method !== 'POST' || request.headers.get('Origin') !== url.origin) {
    return new Response('Forbidden', { status: 403 });
  }
  if (url.pathname === '/admin/sign-out/') {
    return destination(url, signIn, `${cookieName}=; ${cookieAttributes}; Max-Age=0`);
  }
  if (!config) return markup('', 'Admin sign-in is temporarily unavailable.', 503);
  if (Number(request.headers.get('Content-Length')) > 4096) return new Response('Request too large', { status: 413 });
  const ip = request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim() || 'unknown';
  if (!allowAttempt(ip, Date.now())) return markup(loginForm, 'Too many attempts. Try again in a minute.', 429);
  const body = await request.text();
  if (body.length > 4096) return new Response('Request too large', { status: 413 });
  const form = new URLSearchParams(body);
  const password = form.get('password') || '';
  if (password.length > 128) return markup(loginForm, 'Incorrect admin ID or password.', 401);
  const [salt, expected] = config.hash.split(':');
  const actual = await derive(password, Buffer.from(salt, 'hex'), 64);
  const matches = timingSafeEqual(actual, Buffer.from(expected, 'hex'));
  if (!matches || form.get('id') !== config.id) return markup(loginForm, 'Incorrect admin ID or password.', 401);
  attempts.delete(ip);
  const expiry = String(Math.floor(Date.now() / 1000) + sessionSeconds);
  const token = expiry + '.' + signature(expiry, config).toString('hex');
  return destination(url, '/admin/', `${cookieName}=${token}; ${cookieAttributes}; Max-Age=${sessionSeconds}`);
}
