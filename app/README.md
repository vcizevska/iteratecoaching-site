# Client app

Served at iteratecoaching.com/app/. Clients sign in by email, see their program, and log sets.
The coach view at /app/coach.html shows every client's log and assigns programs.

Plain HTML, CSS and JS, no build step. Data and sign-in are in Supabase.

## Files

- `index.html`, `client.js`: the client page.
- `coach.html`, `coach.js`: the coach page.
- `common.js`: sign-in card, helpers, program validation.
- `intake.js`: intake questions, the intake form, and the coach screening flags.
- `config.js`: Supabase project URL and publishable key. Never a secret key.
- `schema.sql`: tables and row-level security. Run once in the Supabase SQL editor.
- `programs/index.json`: the list of starter programs. Each entry names a file in `programs/`.
- `programs/*.json`: one starter program each. To add one, add the file and a line in `index.json`.

## One-time setup in Supabase

1. SQL editor: run `schema.sql`.
2. Authentication, URL configuration: set Site URL to `https://iteratecoaching.com/app/` and add
   `https://iteratecoaching.com/app/**` as a redirect URL.
3. Put the project URL and publishable key in `config.js`.
4. Sign in to the app once, then run the commented `insert into public.coaches` line at the end of `schema.sql` with the coach email.
5. Before real clients: set up custom SMTP (Authentication, Emails). The built-in email sender only allows a few sign-in emails per hour.

## Program format

One JSON object: `title`, optional `unit` and `rules`, and `days`. Each day has `id`, `label`, `when`, `title`, `note`
and `exercises`. Each exercise has `id`, `name`, `sets`, `reps`, and optional `start`, `bw`, `cue`.
The same exercise `id` on two days shares its "Last time" weight. Do not change ids after a client has logged.

## Tests

`tests/` holds two Playwright checks that run against the live app every Monday (see `.github/workflows/app-tests.yml`),
and on demand from the Actions tab.

- `signup.spec.js`: a new person picks "I'm a coaching client", signs in, fills in the intake and reaches the waiting screen.
- `app.spec.js`: a client logs a set and it survives a reload, the coach sees it, and the access rules are checked
  (signed-out visitors read nothing, one client cannot read or change another's data, a client cannot become a coach).

The tests make their own throwaway users and delete them afterwards. They need one GitHub Actions secret,
`SUPABASE_SECRET_KEY`, a Supabase secret key. They do not check that sign-in emails arrive.
