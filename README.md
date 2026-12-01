# Aone Prints

Mobile-friendly printing and décor catalog with quote requests and an owner admin panel.

The website is served by a Vercel Node.js function. Supabase provides passwordless owner sign-in and stores quote requests, product edits, photos and WhatsApp settings.

## Deployment

- Set the four Vercel environment variables listed in `.env.example`. Use a Supabase publishable key or legacy anon key and a random 32-byte hex value for `AONE_STORAGE_SECRET`. Set `ADMIN_EMAIL` to the owner's address.
- Apply the SQL in `supabase/migrations` in the target Supabase project. Use the Supabase SQL editor to insert the SHA-256 hex digest of `AONE_STORAGE_SECRET` into the private configuration table:

  ```sql
  insert into aoneprint_private.config (singleton, storage_secret_hash)
  values (true, '<sha256-hex-digest>')
  on conflict (singleton) do update set storage_secret_hash = excluded.storage_secret_hash;
  ```

- Open `/admin/` and request a sign-in email for the configured owner. Copy the link or six-digit code from the Supabase email into the verification form. Supabase's built-in mailer sends to authorized project team addresses. Configure custom SMTP if the owner's address is outside that team.
- Regenerate catalog pages and the sitemap with `python3 build.py` after editing the catalog. Set `AONE_SITE_URL` if the production domain changes.

The quote form offers a prefilled email option in addition to the website inbox.
