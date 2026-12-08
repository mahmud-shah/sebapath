# Deployment

Sebapath runs on Netlify's free plan at `https://sebapath.tmahmud.tech`, with
the existing Supabase project on its free plan. Netlify builds every push to
`main` on GitHub; there is no separate upload step.

## Before the first deployment

- `npm.cmd run check` passes on `main`.
- All migrations in `supabase/migrations/` have been run in the Supabase SQL
  Editor, and the SQL tests pass.
- The first super admin exists and can sign in with the authenticator app
  (see [database.md](database.md)).
- `supabase/scripts/remove-demonstration-hospitals.sql` has been run once, so
  the database holds no demonstration hospital (see
  [database.md](database.md#removing-demonstration-data)).

## 1. Create the Netlify site

1. Sign in at netlify.com with the GitHub account that owns
   `mahmud-shah/sebapath`.
2. Choose **Add new project → Import an existing project**, choose GitHub, allow
   Netlify to read the `sebapath` repository only, and select it.
3. Keep the detected Next.js settings: branch `main`, build command
   `npm run build`. Netlify reads the Node.js version from `.nvmrc`.
4. Before the first deploy, add the environment variables below, then deploy.
5. New Netlify projects are private: only signed-in team members can open
   them, and the patient pages cannot load their data. Open **Project
   configuration → General → Visitor access → Project visibility**, set
   production to **Public** and save. A private window must show Sebapath,
   not Netlify's "This site is private" page.

## 2. Environment variables

Add them in **Project configuration → Environment variables → Add a
variable → Add a single variable**, with the values from `.env.local` and the
same value for the live app and previews. The keys offered on the import
screen are saved as secret, so add the two `NEXT_PUBLIC_` keys from this page
instead:

| Name                                   | Contains secret values |
| -------------------------------------- | ---------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | No                     |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | No                     |
| `SUPABASE_SECRET_KEY`                  | Yes                    |

On the free plan every variable is available to the build and to the server
code, and scopes cannot be changed.

The two `NEXT_PUBLIC_` values are built into the browser code, so they must
not be marked secret: Netlify fails a build whose output contains a secret
value. The secret key is read only by server code while the site runs. The
secret flag cannot be removed later: a public key saved as secret must be
deleted and added again.

If a build stops because Netlify's secret detection found the publishable key,
add `SECRETS_SCAN_SMART_DETECTION_OMIT_VALUES` with the publishable key as its
value, and deploy again. Never do this for the secret key.

The build refuses to run without `NEXT_PUBLIC_SUPABASE_URL`, because the
Content-Security-Policy is built from it.

## 3. Connect the address

1. In Netlify, open **Domain management → Add a domain** and enter
   `sebapath.tmahmud.tech`.
2. Where the DNS for `tmahmud.tech` is managed, add one record:

   | Type  | Host       | Value                              |
   | ----- | ---------- | ---------------------------------- |
   | CNAME | `sebapath` | the site's `*.netlify.app` address |

3. Wait until Netlify shows the domain as verified and has issued the HTTPS
   certificate, then check that `http://` redirects to `https://`.

The other records of `tmahmud.tech`, such as `notes`, are not touched.

## 4. Supabase settings

In the Supabase dashboard, **Authentication → URL Configuration**:

- **Site URL:** `https://sebapath.tmahmud.tech`

Leave the other settings as they are.

## Security headers

`next.config.ts` sends these headers on every response:

- `Content-Security-Policy`: scripts, styles, fonts, images and workers only
  from Sebapath itself; network requests only to Sebapath and the Supabase
  project; no plugins; no framing by other sites. Scripts allow
  `'unsafe-inline'` because Next.js inlines its startup scripts; removing it
  would need a nonce on every request, which makes every page server-rendered.
  Development builds also allow `'unsafe-eval'`, which the Next.js development
  server needs.
- `Strict-Transport-Security` for two years, including subdomains of
  `sebapath.tmahmud.tech`.
- `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: strict-origin-when-cross-origin` and
  `Cross-Origin-Opener-Policy: same-origin`.
- `Permissions-Policy` turning off the camera, microphone, location, payment
  and USB access.

Zod is set to `jitless` in `src/instrumentation-client.ts`, so it never tests
for `eval`, which the policy would report as a violation.

## Free plan limits

- Netlify accounts created since September 2025 get 300 credits a month on
  the free plan. Every production deploy costs 15 credits, and visits use
  more. When the credits run out, the site shows "Site not available" until
  the next month. Accounts created earlier stay on the older free plan and its
  monthly limits; the team's billing page shows which one applies.
- Because every push to `main` deploys, push finished work together. To push
  several commits without deploying each one, open **Project configuration →
  Developer settings → Continuous deployment → Build settings → Configure**,
  set **Build status** to **Stopped builds**, and set it back to **Active
  builds** before the last push.
- A Supabase free project pauses after seven days of low activity. Upgrade it
  before the public pilot.
- `tmahmud.tech` must be renewed when its free year ends, or the address stops
  working.

## After each deployment

Check on a phone and a computer:

- Hospital list, test list, test details, plan page and search.
- A broker report with a place.
- Install the app, open a few pages, go offline and reopen them.
- Staff sign-in with the authenticator app, a staff invite and a report
  status change.
- The page response in the browser's Network tab carries the security
  headers, and the console shows no errors from Sebapath.
