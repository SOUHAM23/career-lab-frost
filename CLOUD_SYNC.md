# Cloud sync staging branch

Status: client + Android bridge + database migration implemented and tested with simulated clients. Production is intentionally unchanged until the Supabase project is provisioned and its migration and endpoint are verified.

## Provision and release
1. Create a dedicated Supabase project on a free plan (do not upgrade billing automatically). Apply `supabase/migrations/20261222_career_lab_progress.sql` as a migration. Verify RLS, grants and the constrained revision update function.
2. Obtain the project URL `https://<reference>.supabase.co` and **publishable** key only. Put them in `dist/cloud-config.js` and copy the exact file to `android/app/src/main/assets/cloud-config.js`. Publishable keys are designed for untrusted client code, because RLS restricts rows to the authenticated owner. Never use a service role or secret key.
3. Pin the matching Supabase project hostname in `android/app/src/main/java/com/careerlab/frost/MainActivity.java` (constant `CLOUD_HOST`). This grants only the authentication and REST endpoints access through the WebView. No remote page is loaded in the JavaScript bridge.
4. Configure the Supabase Auth site URL and redirect allow list to `https://career-lab-frost.vercel.app/` if the project settings allow it; use email/password with confirmation enabled. Users confirm the email, then sign in on both devices.
5. Run `node sync-core.test.js` and `node sync-client.test.js`. Smoke test authentication, RLS and cloud writes using an approved real account if possible. Publish the static files to the existing Vercel project, merge into main and confirm the GitHub Actions APK build.
6. Android 1.1 uses a new debug build. If the previous debug APK was installed, **export JSON from the previous app before uninstalling** (build runners may use different signing keys). Install the new APK, import the exported JSON using Settings, then sign in and merge local data. Export the web copy as well if you plan to change origins.

## Behaviour
- Sign in using the same private account on each device. State sync checks every 15 seconds while the page/app is open, and when local state changes, focus returns, or connectivity resumes.
- Offline state stays local; concurrent changes are resolved using a previous synced base and a server-side compare-and-swap revision. Independent edits merge. Conflicting edits to the same field prefer the submitting device and retain a prior cloud snapshot for export.
- Supabase Row Level Security restricts read access to the owner. The write RPC checks the authenticated account (no client-specified target account) and expected revision.
- Android native hourly reminders are still local alarms, subject to system battery policies. A closed Android app does not sync with the remote service in the background, so PC completions are reflected after the phone reconnects/opens.
- Existing signed-in clients store an access/refresh session and offline progress locally. Do not use a shared device without signing out and protecting local storage.
