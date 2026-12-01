# JobPilot

Auto-apply to jobs that match your resume skills, preferred titles and locations.

- `job_portal/` – FastAPI backend (SQLite, JWT in HttpOnly cookies). Swagger at http://localhost:8886/docs
- `frontend/` – React + TypeScript + Vite + Tailwind UI at http://localhost:5173

## Run

```bash
./run.sh            # installs dependencies, starts backend :8886 and frontend :5173
cd job_portal && venv/bin/python -m pytest -q   # backend tests
cd frontend && npm run build                    # type-check + production build
```

## Deployment

See [Render + Supabase deployment](../DEPLOYMENT.md) for the free HTTPS subdomain setup,
PostgreSQL, persistent resumes, email delivery, first-admin creation and free-tier limitations.
The free configuration is a beta/hobby deployment, not an always-on production service.

## Create an administrator

From `job_portal/`, activate the backend virtualenv and run `python createsuperuser`.
Enter an existing account's email and its current authenticator code (hidden input).
Only activated, active accounts with a valid code are promoted. Sign out and back in afterward.
The legacy `python tools/make_admin.py <email>` command now prompts for the code too.
For production, configure the backend with Render's Supabase `DATABASE_URL` before running;
otherwise this command affects only your local database. Keep database credentials private.
The command identifies whether it is using SQLite or PostgreSQL without printing credentials,
and rejects incomplete email addresses before any database lookup. You can also pass the email
explicitly as `python createsuperuser "you@gmail.com"`; only the authenticator code is then prompted.
An exported `DATABASE_URL` in your shell takes precedence over the `.env` value.

## How it works

1. Sign up with email and an authenticator app (TOTP, no password): on desktop, scan the QR code using your phone. On mobile devices, **Open in Authenticator** adds the account to a compatible installed app; the QR remains as an alternative for scanning from another device. The setup key is not displayed as text. Return to JobPilot and enter the 6-digit code to activate, then use a fresh code each time you sign in. Upload a resume (PDF/DOCX/TXT) – skills are detected automatically.
2. Set preferred job titles, locations, job types and minimum salary.
3. Connect LinkedIn, Naukri, Indeed, Glassdoor, Foundit or Instahyre.
4. Auto-apply scores every job (55% skills, 30% title, 15% location), and applies to those above your
   minimum match score on connected platforms, up to your daily limit. It runs on a schedule
   (`AUTO_APPLY_INTERVAL_MINUTES`, default 30, `0` disables) or on demand.

### Automatic run timing

The **Automatic run schedule** card at the top of Auto-apply shows the server's actual configured
interval and an **Enable automatic runs** switch. Schedule, Run preferences and usage appear side by
side on desktop and stack on smaller screens; scheduling explanations expand on demand.
Whole-hour intervals use hours (for example, 600 minutes appears as **Every 10 hours**); other intervals retain minutes.
The next server check is visible even when the account is paused or setup is incomplete,
in the browser's local time zone with an explicit 12-hour AM/PM clock, or an in-progress indicator during a sweep.
Paused accounts do not run; enable the switch and complete setup to participate. This is a shared
interval, not a user-selectable daily clock time. The first check is one interval after startup;
later checks are one interval after the preceding sweep finishes. Restarting resets the timer.
The displayed check starts processing eligible accounts in turn, not every account at that exact
instant. Setup, daily/plan limits, duplicates and match thresholds still apply.

`GET /api/v1/auto-apply/status` reports `schedule_interval_minutes`, `next_scheduled_at` (UTC, nullable)
and `scheduled_sweep_running`. A missing next check is not inferred from the last manual/user run.
The page explicitly identifies disabled or unavailable scheduling instead of promising background runs.
With scheduling disabled, a saved preference can be turned off but cannot be newly enabled from the page.

The Render Free blueprint deliberately sets `AUTO_APPLY_INTERVAL_MINUTES=0`. Only **Run now** is
available there until an administrator enables scheduling on an always-on backend. Setting a positive
interval does not prevent Render Free from sleeping; sleeping processes cannot run scheduled jobs.
No hosting plan or deployment setting is changed by the account switch.

### Auto-apply run history

The latest recorded run opens automatically under Auto-apply > Run history. Each run has an
application table with platform, role/company, apply date, application ID, current tracker status
and actions. On phones the same information stacks into labeled rows. Select a role or **View details**
to expand its advertised package (INR LPA), location, job type, remote flag, experience, skills,
posting date, description and match score. Package fields that a posting omits say **Not disclosed**.
The original posting remains available through the row's external-link action.

New runs save immutable job details, the exact application ID and its tracker creation date.
Current linked status, notes, interview date and offer package are shown separately and refresh
with the page's normal visible-tab sync. A durable run-snapshot link on the application prevents
later reused/deleted tracker IDs from being matched to the wrong history row.
Apply dates are tracker timestamps, not verified external submission dates.
**Queued for submission** means the user must finish applying on the employer's website;
**Recorded as applied** is a tracker record, not proof of an external submission.
Outcomes and advertised job details are snapshots from the run, not current tracker/posting values.

New manual and scheduled runs save job snapshots atomically with their applications. The history
survives later edits/deletion of a job or tracker entry, but is removed when the account is deleted.
`GET /api/v1/auto-apply/runs/{id}` returns details only for the signed-in user's run.
Older runs retain their totals and explicitly report that job-by-job details were not saved;
timestamps are not used to guess which applications belonged to them.
Runs with older title/company snapshots retain those rows, but clearly mark unrecorded application
IDs, dates, salary and extended details as unavailable. Deleting a tracker entry removes its live
status/notes from history without deleting its original saved job details.

## AI resume tools (free engine)

Resume studio, Cover letters and AI assistant are metered per plan (see [BILLING.md](BILLING.md)):

- **Analyze** – ATS score out of 100 (contact, sections, length, action verbs, quantified impact, keywords, writing),
  ATS checks, keyword match against an optional job description and bullet-by-bullet rewrites. Rescoring an edited draft
  uses a separate allowance.
- **Tailor** – targeted summary, job-relevant skills and bullets first, weak openers ("responsible for") rewritten.
  Missing keywords are only added when the user confirms them; facts are never invented. Saved under *My resumes*.
- **Cover letters** – professional / enthusiastic / concise, from the uploaded or a tailored resume.
- **Assistant** – chat that asks clarifying questions before drafting summaries or adding metrics to bullets.
- **Templates** – Classic, Modern, Compact and Executive; single-column PDF, DOCX or TXT downloads.

Everything runs on the built-in rule-based engine at no cost. Optionally point it at any free OpenAI-compatible model
for more natural prose (summaries, cover letters, chat); it falls back to the rules on any error:

```
AI_BASE_URL=http://localhost:11434/v1   # e.g. local Ollama
AI_MODEL=llama3.1
AI_API_KEY=                             # only if the endpoint needs one
```

API: `/api/v1/tools/*` (usage, resume, analyze, tailor, cover-letters, documents, templates, render, assistant).

## Limitations

These platforms offer no public apply API or OAuth for this use case. "Connect" stores your profile
URL/handle (validated by domain), the job feed combines public-provider postings, samples and jobs you add, and
auto-apply records applications in the tracker instead of submitting them on the external sites.

Settings (env vars): `DATABASE_URL`, `JWT_SECRET_KEY` (required), `CORS_ORIGINS`, `MAX_RESUME_MB`, `AUTO_APPLY_INTERVAL_MINUTES`.

## Profile photos

Settings > Profile supports uploading, replacing and removing your photo. It appears immediately
in the header, its profile preview and settings; initials are used when no photo is set.
JPG, PNG and WebP files up to 2 MB and 16 megapixels are accepted. Images are orientation-corrected,
resized to at most 256 pixels and re-encoded as JPEG without camera metadata.
Photos are saved with the user's account in the database, not on Render's ephemeral filesystem.
Only the signed-in user can change their photo through `POST` / `DELETE /api/v1/profile/avatar`.

## Job refresh

Visible, online job lists refresh the stored catalogue every 30 seconds and on focus or successful
changes. This polling does **not** fetch new postings from external sites.
**Fetch live jobs** imports postings for preferred titles/locations from Remotive and Arbeitnow,
plus Adzuna when configured. Eligible auto-apply runs fetch postings before matching too.
There is no independent external-feed polling schedule. Scheduled auto-apply only runs when
enabled and the backend is awake; the free Render blueprint disables that schedule.

## Installed app and mobile access

- **Install App** is beside the username in the header (an install icon on phones). Chrome/Edge show the
  native prompt when eligible; iPhone/iPad users get Safari > Share > Add to Home Screen instructions.
- The public homepage also has a prominent gold install banner directly below navigation, with a
  full-width labeled button on phones. Visitors can install before signing up, using the same flow.
- The banner and installation dialog explain the browser-installed app, optional installation,
  device access, online account storage and limited service-worker cache. They show the current
  hostname and recommend HTTPS to keep data encrypted in transit. Uninstalling does not delete
  server-held account data; account/data requests go through the homepage's developer contact.
- After installation the button stays hidden across visits in that browser. A new native install
  prompt restores it if the app becomes installable again. Installation in other browsers cannot
  be detected reliably.
- Deploy the frontend on **HTTPS** for installation on phones. `http://localhost:5173` is suitable
  for desktop development; a phone's `localhost` is not your computer. An HTTP LAN IP can preview
  the responsive UI but cannot install a PWA. For LAN previews, run Vite with `npm run dev -- --host 0.0.0.0`.
- Serve `manifest.json`, `sw.js`, `offline.html` and the icons at the site root, and forward `/api`
  to the backend on the same origin. Serve `sw.js` with revalidation (`Cache-Control: no-cache`).
- The service worker caches only the offline notice and public icons, never API responses, account
  pages, resumes or payments. Live features require internet. It replaces the prior worker at `/sw.js`
  without caching old dashboard HTML.
- Navigation, settings, forms and admin views adapt to narrow screens; settings and dialogs scroll
  separately, and the installed app uses the device's safe area and dynamic viewport height.
- Below desktop width, a persistent bottom bar provides Home, Jobs, Tracker, Auto-apply and More.
  More opens the existing navigation drawer for Connections, Plans and admin access. The bar sits
  outside the scrolling content, respects the bottom safe area and never covers page actions.
  Phone workspaces use gold-accented editorial headers, layered cards and larger touch controls.
  The desktop sidebar and mobile drawer repeat the homepage's builder credit and contact tagline
  beneath the feedback and logout actions.
- Connectivity recovery dismisses the offline banner in place, without reloading or navigating.
  The current page, signup step and entered values remain intact. Connectivity probes pause while
  the app is hidden and check again on return, including after opening an authenticator app.
  Slow probes show a non-blocking **Reconnecting to JobPilot** notice after five seconds and
  allow up to 90 seconds for a sleeping server to wake. Failed probes show **Cannot reach
  JobPilot**, not a claim that the internet is disconnected; the offline message is reserved
  for browser-reported disconnection. Health checks require the API's JSON response, so a
  hosting startup page is not mistaken for a healthy server. Render Free can still display
  its startup screen on a full refresh; always-on hosting is needed to prevent idle sleep.

## Session expiry

```ini
ACCESS_TOKEN_EXPIRE_MINUTES=30
REFRESH_TOKEN_EXPIRE_MINUTES=10080
REFRESH_TOKEN_EXPIRE_DAYS=7
```

`REFRESH_TOKEN_EXPIRE_MINUTES` takes precedence; days is a compatibility fallback when minutes is
not set. `10080` minutes equals seven days. Restart the backend after changes; existing tokens
keep their original expiry until login/refresh.

Settings > Security > **Session & security** shows a live access-token countdown and **Session expiry**,
the actual refresh-cookie expiry (seven days with the configuration above), not the shorter access-token date.
A banner appears at the top during the last five minutes of access-token validity with
**Refresh session** and dismiss controls. Access expiry automatically attempts renewal; ordinary
401 responses also renew and replay through the same shared refresh request. A network/server
failure does not log the user out; an explicitly rejected refresh requires signing in again.
Refresh rotation starts a new refresh lifetime (seven days by default). Each sign-in has its own
database-backed refresh session, so signing in or refreshing on another device does not revoke it.
Concurrent refreshes share the same rotation for 60 seconds; the immediately previous cookie is
accepted only during that window, preventing tabs from logging each other out. After the window,
old rotated cookies are rejected. Logging out revokes only the current device session; admin
deactivation or authenticator reset revokes all of the account's refresh sessions.

`GET /api/v1/auth/session` restores expiry metadata on reload without rotating the session.
Login, refresh and session responses expose only timestamps alongside the public user, never
the HttpOnly cookie values. Browser time differences are accounted for using server time.
The default 30-minute access-token lifetime is not the seven-day sign-in lifetime: a valid
refresh cookie renews access automatically. During session restoration, timeouts, network errors,
server errors and hosting startup HTML keep the page in a reconnecting state, not the login
screen. Restoration retries every 15 seconds while visible/online, on return/reconnect, or manually.
Only a confirmed authentication rejection ends restoration as signed out. Signing out, a revoked
or expired refresh token, deleted browser cookies, or an admin deactivation/authenticator reset
can still require sign-in before seven days. Existing valid pre-upgrade refresh cookies are
adopted on their next renewal without requiring another sign-in. A cookie already invalidated
before the upgrade cannot be recovered; sign in once to establish a new session.

### Gmail mailbox errors are separate

The `job_portal.mail_poller` background task reads bank payment alerts, not JobPilot login sessions.
Gmail's **Application-specific password required** error means that payment-email polling could
not authenticate; it does not sign dashboard users out.

Enable 2-Step Verification on the mailbox's Google account, create a
[Google App Password](https://support.google.com/accounts/answer/185833), and set the backend's
`IMAP_PASSWORD` to that 16-character password without spaces (not the Google account password).
Keep it in the server's environment/secret settings, never source control or chat, then restart
the backend. If the Google account does not offer App passwords, its account/organization policy
must be addressed before using this Gmail IMAP integration. To turn off mailbox polling, clear
`IMAP_HOST` and restart; this also stops email-based payment verification.

## Admin Pro access and live totals

Admin > Users has a gift action to **Grant Pro** (or **Extend Pro**). After confirmation,
`POST /api/v1/admin/users/{id}/pro` grants the configured `PRO_DAYS`, extending any unexpired Pro
access. It creates a complimentary subscription and user notification, and logs the acting admin.
It does not create an order, payment or invoice. Only admins can use this endpoint.
Pro accounts also have a **Remove Pro** action. After an explicit warning and confirmation,
`DELETE /api/v1/admin/users/{id}/pro` switches the account immediately to Free and marks its
active Pro subscriptions cancelled, including remaining paid time. The user is notified and the
acting admin is logged. Subscription dates, orders, payments, invoices and prior usage are
preserved; this does not issue a refund or reset the Free lifetime limit. An account already
on Free returns a conflict rather than issuing another removal notification.
User action icons keep consistent positions in one row, with enough table width for all seven
Pro actions. On narrow screens the action row scrolls horizontally instead of wrapping.
Hover and keyboard-focus tooltips reflect the current action and explain disabled self-actions.

Lists, dashboard totals, auto-apply usage, billing and admin counters refresh after successful
changes, including deletions. Other tabs in the same browser receive a refresh signal; visible
pages also refresh on focus and every 30 seconds to pick up server-side or other-device changes.
Background refreshes preserve filters and unsaved profile, preference and auto-apply controls.

New Pro activations (verified payments or admin grants) show a gold crown-and-confetti
**Congratulations, you're Pro!** popup, with the expiry date and a shortcut to Auto-apply.
It waits until the tab is visible and other dialogs are closed. Motion is brief and respects
reduced-motion preferences; no auto-apply setting is changed by the popup.
`POST /api/v1/profile/pro-welcome` atomically claims the welcome for the signed-in account,
so it does not repeat on reload, another device or an extension of still-active Pro.
Reactivation after expiry or removal receives a fresh welcome. Existing Pro accounts are not
retroactively marked for celebration. Account plan metadata syncs on focus, after changes and
every 30 seconds while visible, including grants made by an admin on another device.

## Loading placeholders

Initial session restoration and page loads use page-shaped skeletons rather than a universal list:
dashboard metrics/chart/recent activity, job cards, application rows, the auto-apply schedule/preferences/
history, plan cards, connected-platform cards, admin tables and settings forms. Placeholders use a moving
shimmer highlight, not just pulsing bars. They are replaced by the real content (or empty state) when requests
finish; fast responses may show them only briefly. Background polling keeps already loaded content
visible instead of replacing it with placeholders. Reduced-motion preferences disable shimmer
animation, and screen readers receive a loading status rather than decorative placeholder shapes.

## Device sign-in (passkeys)

After activation, Settings > Security > **Biometric & device sign-in** lets users enroll a passkey.
Adding or removing a device requires a current TOTP code. Enrollment asks the browser for a
user-verified discoverable platform credential; supported phones may use Face ID, fingerprint
or their screen-lock PIN. The OS decides the unlock method: the application cannot force a
fingerprint, and biometric data never reaches the backend.

Enrolling opts the current browser into device sign-in by default; the toggle can turn that
preference off. The sign-in page always retains **Use authenticator code instead**. Passkeys
can be synced by the user's OS/password manager; they are not guaranteed to stay on one physical
device. User-specific credential records and single-use, five-minute challenges are stored
in the database. Signatures, origin, RP ID, user verification and applicable counters are verified.
Admin TOTP resets also revoke passkeys and pending enrollment challenges.

If device sign-in fails, the login page displays the error in a help popup with passkey
enrollment steps, same-domain guidance and a **Use authenticator code** button. That button
switches back to the existing login form without navigating away or clearing entered values.
Closing the popup leaves the error visible and allows another device sign-in attempt.

Passkeys require HTTPS, except trusted localhost development origins. Defaults support the
frontend at `http://localhost:5173`. For another development port or hostname, set
`WEBAUTHN_ORIGIN` and `WEBAUTHN_RP_ID` explicitly. On Render, the trusted
`RENDER_EXTERNAL_URL` supplies the default origin and hostname; custom domains require explicit
configuration. Never derive these values from arbitrary request headers.

## Guide

The header **Guide** button opens a keyboard-accessible spotlight walkthrough for the current page.
Dashboard, jobs, applications, auto-apply, connections, billing and each admin tab have distinct
instructions. Settings has its own Guide button for Profile, Security, Preferences or Shortcuts; onboarding
offers a manual guide without consuming automatic displays. `/guide` is a directory with one entry
per topic, sourced from the same guide definitions rather than duplicating walkthrough text.
The walkthrough automatically opens on the first two signed-in workspace
visits per account (including a full reload), not twice on every browser or page. The count is
persisted in the database, and manual replays do not consume additional automatic displays.
Onboarding remains separate and can be completed or skipped before the workspace guide appears.

## Public website

`/` is the public JobPilot landing page, with features, workflow, an interactive workspace preview,
security information, plan summaries, FAQs and Log in / Sign up links. Its responsive dark-and-gold
design includes scroll reveals, floating accents and an animated activity chart; reduced-motion
preferences disable animations and keep all content visible. The full footer links to the developer's
LinkedIn, GitHub, Medium and profile. Developer links, contact information and copyright appear
only on the homepage, not on authentication, onboarding or signed-in pages.
Signed-in visitors can open their dashboard from the same page. Authentication remains at
`/login` and `/signup`; protected routes still require a session. Preview jobs are illustrative,
not real listings. Marketing copy describes current capabilities, including the external-application
limitation, rather than promising submission on third-party websites.
Both authentication pages use the full screen width with fluid gutters shared by the header.
Laptops and desktops place branding on the left and a viewport-scaled form on the right, rather
than capping the whole page inside a centered container. Tablets and phones use a single-column
form; form widths remain bounded for readability. The page follows the available viewport height,
and short screens and authenticator setup scroll naturally without clipping.
Page headings and signup progress steps are centered within the form card; field labels stay left-aligned.

## Shared appearance

Settings > Profile shows the account's current Free or Pro plan tag beside its identity details,
separately from the Admin/User role.
Account details, Resume and About you stack vertically at every screen size rather than
splitting the profile into side-by-side desktop columns.
Security also stacks Account protection, Session & security and Biometric & device sign-in
vertically at every screen size.
The top profile button and its hover card show Free plan or Pro plan instead of the account role;
admin navigation and permissions still use the account role.

The public site, authentication, onboarding, workspace, settings and admin pages share the dark
ink surfaces, champagne accents, editorial headings and responsive controls. Champagne is the
default accent; existing per-user colour choices are preserved and can be changed in Profile.
Pages use the available screen width with responsive gutters rather than fixed centered page caps.
Workspace navigation contains the main application routes; profile, security, preferences and
shortcuts are available from the header settings button. Security groups email verification,
TOTP information, live session details and device passkeys. The Guide button still provides
contextual help and a link to the guide directory. Workspace pages show real account data rather
than repeating the illustrative marketing demo.

Dashboard and application date filters have labeled date inputs, immediate presets, an explicit
**Apply** button for custom ranges and a clear control. Invalid or future ranges cannot be applied.
Jobs, applications and admin lists share labeled filter groups, selected-state chips, result
summaries and **Clear filters**. On phones, chip groups become compact native selects.
Search and non-date filters still update automatically; background refreshes retain selections.
Admin user filters give Account status its own full-width row below Search users and Role;
Add user stays in the filter header so it does not crowd or misalign the filter controls.

Page and tab entrances do not replay on background data refreshes. Reduced-motion preferences
disable CSS animation and smooth scrolling throughout the app, and pause the authentication
background's SVG animation, including when that preference changes while the page is open.
The installed app and offline fallback use the same dark surface colour.

## Mobile checkout

On phones, Plans checkout offers a generic UPI app chooser and app-specific shortcuts (Google Pay,
PhonePe and Paytm on Android; Google Pay on iOS). Links preserve the server-issued payee, exact
amount, currency and note. They depend on installed apps, browser support and the provider accepting
the payment; the website cannot reliably detect installed UPI apps. A collapsible QR remains available
for another device. Desktop checkout continues to show its QR.

After paying, return to JobPilot. Checkout polls every five seconds and checks again on focus or
visibility restoration. Errors remain visible while polling retries. No deep-link navigation or
client callback marks an order paid: existing bank-credit verification remains authoritative.

## Product feedback

Signed-in users can choose **Share feedback** in the navigation (inside Menu on phones), give a
1-5 star rating and optionally leave up to 2,000 characters. Submissions store the authenticated user,
page pathname (not query parameters), time and review status. Administrators can use
**Admin > Feedback** to page through submissions, filter New / Reviewed and change review status.
User deletion cascades to feedback. New tables are created by startup initialization and receive
the same PostgreSQL RLS protection as other private tables.

## Free AI engine (optional)

The resume tools work out of the box with a built-in rules engine. For open-ended edits, smarter summaries and the
Chat tab in the resume editor, connect any free model that speaks the OpenAI chat protocol. In `.env`:

```
AI_PROVIDER=ollama        # local and free, no key: run `ollama pull llama3.1`
# or a free-tier hosted model, with its key:
AI_PROVIDER=groq          # | openrouter | gemini
AI_API_KEY=<your free-tier key>
# optional overrides if a provider renames a model or you run your own server:
AI_MODEL=
AI_BASE_URL=
```

Presets live in `app/services/ai/llm.py` (check the model names against your provider's current free list).
Use is priced by plan through monthly quotas in `app/services/plans.py` (Free 10 / Pro 300 / Elite unlimited "AI resume
edits", plus the existing analysis, tailoring, cover-letter and chat quotas). The model's output is never trusted
blindly: an edit that introduces numbers the user did not supply is rejected and the rules engine answers instead.
If the model is unreachable, everything falls back to the rules engine.
