# Optional: React on Vercel, API on Render

> This is the alternative layout. The default `render.yaml` runs one Render service that serves both the app and the API
> (`Dockerfile`). To use this guide instead, set `dockerfilePath: ./Dockerfile.api` and add `WEBAUTHN_ORIGIN` / `WEBAUTHN_RP_ID`.

The browser only ever talks to your Vercel domain. Vercel forwards `/api/*` to Render
(`frontend/vercel.json`), so login cookies stay first-party and HttpOnly. Do not point the app straight at the
Render URL from the browser: cross-site cookies are blocked by Safari, Brave and others.

Your Supabase database, Brevo email and UPI billing setup are unchanged (see `DEPLOYMENT.md` sections 1-2).

## 1. Render (API only)

`render.yaml` now builds `Dockerfile.api` (no frontend build, faster and smaller).

1. Push to GitHub and let Render redeploy the blueprint. Keep the service name `jobpilot` or edit it in step 2.
2. In Render → Environment add:

| Variable | Value |
| --- | --- |
| `DATABASE_URL`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` | as before |
| `WEBAUTHN_ORIGIN` | `https://YOUR-APP.vercel.app` (the Vercel address users see) |
| `WEBAUTHN_RP_ID` | `YOUR-APP.vercel.app` |
| `AI_PROVIDER`, `AI_API_KEY` | optional free AI engine: `groq`, `openrouter` or `gemini` (not `ollama`; it is local-only) |

3. Check `https://YOUR-SERVICE.onrender.com/api/v1/ping` returns `{"status":"ok"}`.

Until the Vercel site is live, the Render URL no longer serves the web app (it is API only). Deploy Vercel first if
you need zero downtime, or keep using the single-service `Dockerfile` by setting `dockerfilePath` back.

## 2. Vercel (frontend)

1. **Add New → Project**, import the repository, set **Root Directory** to `frontend`. Framework: Vite
   (the settings come from `vercel.json`).
2. Open `frontend/vercel.json` and replace `https://jobpilot.onrender.com` with your real Render URL if it differs.
3. Deploy. No environment variables are needed on Vercel.

## 3. Scheduled auto-apply on a sleeping Render Free service

Moving the frontend to Vercel does **not** make scheduled auto-apply work: the old timer lived inside the API process,
and that process is asleep after 15 idle minutes. Instead an outside scheduler wakes the API and starts the sweep.

1. In Render → Environment, copy the generated value of `CRON_SECRET` (the blueprint creates it).
   `AUTO_APPLY_INTERVAL_MINUTES` stays `0`; `AUTO_APPLY_EXTERNAL_MINUTES` (default `4320`, about 3 days) and `AUTO_APPLY_CRON` (default `0 0 */3 * *`) drive what the Auto-apply page shows; keep the cron identical to the workflow's.
2. In GitHub → Settings → Secrets and variables → Actions add:
   `API_URL` = your **Render** URL (not Vercel) and `CRON_SECRET` = the value you copied.
3. `.github/workflows/auto-apply.yml` now runs on `0 0 */3 * *` (00:00 UTC on days 1, 4, 7 ... 31 of each month, so about every 3 days; the gap is 1 day at month end): it waits up to about 3 minutes for Render to wake, then calls
   `POST /api/v1/auto-apply/sweep`. Run it once by hand from the **Actions** tab to confirm (green run = working).

Notes: GitHub may delay scheduled runs and pauses them on repositories with no activity for 60 days. Private repos get
2,000 free Actions minutes a month; each run uses roughly 1-2 minutes, so this costs only a few minutes a month. Each user still only needs to switch on
"Enable automatic runs" and finish setup on the Auto-apply page; daily limits and the Free plan's 5 total auto-applies apply.

Alternative: ping `/api/v1/ping` every 10 minutes from a free monitor (e.g. UptimeRobot) so the service never sleeps, and
set `AUTO_APPLY_INTERVAL_MINUTES=30`. That uses about 744 of Render Free's 750 monthly hours and is not guaranteed.
The surest fix is a paid always-on Render instance.

## 4. Check it works

- Sign up / sign in on the Vercel URL (cookies set for the Vercel domain).
- Sign in on a second device or private window: login rate-limits are per client IP, which now works because the
  API trusts `X-Forwarded-For` (`FORWARDED_ALLOW_IPS=*` in `Dockerfile.api`).
- Upload a resume, run an analysis, open the Resume Library, save a job from AI Job Search and drag it in My Jobs.
- Passkeys: register one on the Vercel domain. They are tied to that domain, so passkeys created on `onrender.com`
  will not carry over.

## Known limits (please test these once on your own deployment)

- **Render Free sleeps** after 15 idle minutes; the first request can take about a minute. Scheduled auto-apply
  therefore comes from GitHub Actions (section 3); "Run now" always works.
- **Proxy limits:** Vercel's proxying of `/api` has its own request-size and duration limits. Resume upload
  (a few MB) and AI calls (up to about 90 s) are the two to try; if one fails, tell me what error you get.
- The UPI payment webhook should keep pointing at the **Render** URL (`/api/webhooks/payment-verify`), not Vercel.
- Old `onrender.com` sessions and passkeys do not carry over to the new domain.
