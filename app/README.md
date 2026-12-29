# Client app

Served at iteratecoaching.com/app/. Clients sign in by email, see their program, and log sets.
The coach view at /app/coach.html shows every client's log and assigns programs.

Plain HTML, CSS and JS, no build step. Data and sign-in are in Supabase.

## Files

- `index.html`, `client.js`: the client page.
- `coach.html`, `coach.js`: the coach page.
- `common.js`: sign-in card, helpers, program validation.
- `config.js`: Supabase project URL and anon key. Never the service-role key.
- `schema.sql`: tables and row-level security. Run once in the Supabase SQL editor.
- `programs/first-strength.json`: starter program template.

## One-time setup in Supabase

1. SQL editor: run `schema.sql`.
2. Authentication, URL configuration: set Site URL to `https://iteratecoaching.com/app/` and add
   `https://iteratecoaching.com/app/` and `https://iteratecoaching.com/app/coach.html` as redirect URLs.
3. Put the project URL and anon key in `config.js`.
4. Sign in to the app once, then run the commented `insert into public.coaches` line at the end of `schema.sql` with the coach email.
5. Before real clients: set up custom SMTP (Authentication, Emails). The built-in email sender only allows a few sign-in emails per hour.

## Program format

One JSON object: `title`, optional `unit` and `rules`, and `days`. Each day has `id`, `label`, `when`, `title`, `note`
and `exercises`. Each exercise has `id`, `name`, `sets`, `reps`, and optional `start`, `bw`, `cue`.
The same exercise `id` on two days shares its "Last time" weight. Do not change ids after a client has logged.
