# Payment Tracker

A private tracker for money in and money out. Only the admin can log in, view or change records.

## Features
- Add, edit and delete payments, with running totals
- Filter by month and type
- Export to CSV, Excel and PDF (Excel and PDF carry a watermark and a dated stamp)
- Light and dark mode
- Forgot password by email, with a notice when the password changes

## Files
| File | Purpose |
|---|---|
| `index.html`, `style.css` | Page and design |
| `app.js` | Login, payments and CSV export |
| `export.js` | Excel and PDF export |
| `theme.js` | Light and dark mode |
| `config.js` | Supabase URL, publishable key and currency |
| `setup.sql` | Creates the table and the admin-only rule |

## Setup
1. Create a project at supabase.com.
2. Authentication > Users: add a user with your email and a strong password.
3. In the Authentication settings, turn off new user sign-ups.
4. Copy your user's UID into both places in `setup.sql`, then run it in the SQL Editor.
5. Put your project URL and publishable key in `config.js`. Never use the secret key.
6. Serve the folder (`npx serve .`) and log in. To go live, use any static host.

## Password reset
1. Authentication > URL Configuration: set the Site URL and add a Redirect URL, both your live site address.
2. Authentication > Emails: turn on the "Password changed" security notification.
3. The built-in email service only sends to members of your Supabase organisation, about 2 emails an hour. Set up custom SMTP for anything more.

## Check the lock
Before entering real data, add a test payment, then open this in a private window:
`https://YOUR-PROJECT.supabase.co/rest/v1/payments?apikey=YOUR-KEY`
You should get a permission error, never the payment.

## Good to know
- Keep your own exports as a backup, somewhere private.
- Free Supabase projects can be paused after a quiet spell; restore yours from the dashboard.