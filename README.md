# Aone Prints

Mobile-friendly printing and décor catalog with quote requests and an owner admin panel.

The website is served by a Vercel Node.js function. The admin panel uses ID and password sign-in. Supabase stores quote requests, product edits, photos and WhatsApp settings.

## Deployment

- Set the Vercel environment variables listed in `.env.example`. Use a Supabase publishable key or legacy anon key and a random 32-byte hex value for `AONE_STORAGE_SECRET`. Set `ADMIN_ID`, put the scrypt hash in `ADMIN_PASSWORD_HASH` as `saltHex:hashHex` (16-byte salt and 64-byte output), and generate a separate random 32-byte hex value for `ADMIN_SESSION_SECRET`.
- Apply the SQL in `supabase/migrations` in the target Supabase project. Use the Supabase SQL editor to insert the SHA-256 hex digest of `AONE_STORAGE_SECRET` into the private configuration table:

  ```sql
  insert into aoneprint_private.config (singleton, storage_secret_hash)
  values (true, '<sha256-hex-digest>')
  on conflict (singleton) do update set storage_secret_hash = excluded.storage_secret_hash;
  ```

- Open `/admin/` and sign in with the configured admin ID and password.
- Regenerate catalog pages and the sitemap with `python3 build.py` after editing the catalog. Set `AONE_SITE_URL` if the production domain changes.

The quote form offers a prefilled email option in addition to the website inbox.
