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

## Quote and order operations

1. Apply `supabase/migrations/202612030001_aoneprint_workflow.sql` after the existing storage migration and configuration. This adds transactional workflow updates and keeps the old quote inbox data in place.
2. Keep the Vercel variables in `.env.example` configured. Set an owner password distinct from staff passwords. Keep `ADMIN_SESSION_SECRET` stable because customer links depend on it. Rotate it if compromised and reissue private links.
3. Sign in as owner at `/admin/`, then open **Quote & order operations**. Create individual staff accounts in **Manage staff**, assign minimum permissions, and give each person their sign-in URL `/admin/work/login/` and their password through a separate secure channel.
4. Create an enquiry, prepare a quote, and mark it sent. Share the exact version link with the customer. For counter and phone orders, use **Create order manually** and record the customer's approval. The order page supports manual payments, proof review, dispatch or pickup, receipts, and a private tracking link.
5. **Business settings** lets the owner enable taxes on quotes, enter default pickup instructions and edit WhatsApp templates. The current payment and WhatsApp flows are manual. Gateway payments, GST invoices and automated messages require business configuration and integration work.

Run `npm ci && npm test` for the application and migrations integration test. It uses an isolated PostgreSQL instance, creates sample data there, and leaves the production database untouched.
