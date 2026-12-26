# Payment Tracker

Track money in and money out. Each account sees only its own records.

## Features
- Sign up, log in and reset a forgotten password, with optional CAPTCHA
- Add, edit and delete payments, with running totals and filters
- Export to CSV, Excel and PDF
- Change history of added, edited and deleted payments, downloadable as CSV, Excel or PDF
- Light and dark mode
- Privacy notice and account deletion

## Setup (new project)
1. Create a project at supabase.com and run `setup.sql` in the SQL Editor.
2. Put your project URL and publishable key in `config.js`. Never use the secret key.
3. Authentication > URL Configuration: set the Site URL and Redirect URL to your live address.
4. Set up custom SMTP so emails reach people outside your Supabase team.
5. Optional CAPTCHA: put the Turnstile site key in `config.js`, publish, then enable it with the secret key under Authentication > Attack Protection.
6. Allow new users to sign up, with "Confirm email" on.

Upgrading from the admin-only version? Run `migration.sql` once instead of `setup.sql`.

Then run `history.sql` once to turn on the change history.

## Check the lock
Before entering real data, add a test payment, then open this in a private window:
`https://YOUR-PROJECT.supabase.co/rest/v1/payments?apikey=YOUR-KEY`
You should get a permission error, never the payment.

## Good to know
- Keep your own exports as a backup, somewhere private.
- Free Supabase projects can be paused after a quiet spell; restore yours from the dashboard.