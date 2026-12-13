# Per-school web addresses (S26): hosting steps

What the app does once these are done:

| Address | What it is |
|---|---|
| `https://<school>.edu-pilot.net` | each school's own Edupilot (Wakefield: `wakefield.edu-pilot.net`); only that school's people sign in there |
| `https://app.edu-pilot.net` | the shared address: "Find your school"; old links and bookmarks still work and are sent on |
| `https://console.edu-pilot.net` | Platform Console (paths stay `/console/...`) |
| `https://practice.edu-pilot.net` | Edupilot Practice (paths stay `/practice/...`) |
| `https://edu-pilot.net`, `www.` | free for the marketing site (not this app) |

Until `ROOT_DOMAIN` is set, the app stays on one address exactly as before S26, so these steps
can be done in any order and switched on last.

## 1. Domain and DNS (at the registrar, then Vercel)

Each school needs a name under `edu-pilot.net`, so the host needs a **wildcard**
(`*.edu-pilot.net`) with a wildcard HTTPS certificate. On Vercel the wildcard certificate is only
issued when the domain uses **Vercel's nameservers**.

- [ ] Vercel → the project → Settings → Domains: add `edu-pilot.net`, then `*.edu-pilot.net`.
      Vercel shows its nameservers (`ns1.vercel-dns.com`, `ns2.vercel-dns.com`).
- [ ] **Before** changing nameservers, copy every DNS record you have at the registrar (above all
      the email records: Resend's DKIM/SPF `TXT` and `MX` records, and any for your mailbox) into
      Vercel → Domains → `edu-pilot.net` → DNS records. Otherwise email stops when the
      nameservers change.
- [ ] At the registrar where `edu-pilot.net` was bought: set the nameservers to Vercel's.
- [ ] Wait until Vercel shows both domains as valid (minutes to 48 hours). Then
      `https://app.edu-pilot.net/health` and `https://wakefield.edu-pilot.net/health` both answer.
- [ ] The marketing site: point `edu-pilot.net` and `www.edu-pilot.net` at wherever it is hosted
      (a separate Vercel project, or a record in Vercel DNS). The app treats both as the shared
      address if they ever reach it.

Hosting somewhere other than Vercel: the same three things are needed: a wildcard DNS record
`*.edu-pilot.net` pointing at the app, a wildcard certificate (DNS-01 challenge), and the app
receiving the original `Host` header.

## 2. Environment variables (Vercel → Settings → Environment Variables, Production)

- [ ] `ROOT_DOMAIN` = `edu-pilot.net`
- [ ] `APP_URL` = `https://app.edu-pilot.net` (links in emails are built from it: scheme and port)
- [ ] Redeploy.

## 3. After switching on

- [ ] The scheduler (`/jobs/tick`) and the Backup workflow's `EDUPILOT_URL`: use
      `https://app.edu-pilot.net` (any address works for these, but keep one).
- [ ] Uptime checker: `https://app.edu-pilot.net/health/check`.
- [ ] Console owners: sign in again at `https://console.edu-pilot.net/console/sign-in` (a cookie
      belongs to one address, so everyone signs in once more after the switch).
- [ ] Staff and parents with old bookmarks: opening them shows "Find your school", or, if they
      were still signed in there, takes them straight to their school (signed in).
- [ ] Tell each school its address (Console → the school shows it; the Owner can change it:
      the old one forwards for 90 days).

## Trying it on your computer

In `.env.local`: `ROOT_DOMAIN=localhost`, then open `http://wakefield.localhost:3000`,
`http://app.localhost:3000`, `http://console.localhost:3000`. Browsers send every
`*.localhost` name to your own computer, so no DNS is needed.
