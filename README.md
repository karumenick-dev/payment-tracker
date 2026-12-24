# Payment Tracker

## Setup
1. Create a project at supabase.com.
2. Authentication > Users: add a user with your email and a strong password.
3. In the Authentication settings, turn off new user sign-ups.
4. Copy your user's UID into both places in `setup.sql`, then run it in the SQL Editor.
5. Put your project URL and publishable (or anon) key in `config.js`. Change `CURRENCY` if needed.
6. Serve the folder (`npx serve .`) and log in. To go live, use any static host.

## Check the lock
Before entering real data, add a test payment, log out, and open
`https://YOUR-PROJECT.supabase.co/rest/v1/payments?apikey=YOUR-KEY`.
You should get a permission error, never the payment.
