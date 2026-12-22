# Career Lab + Frost

The original GenAI Career Lab, with Frost (an original white tiger design), daily learning targets, streaks, and Android hourly reminders. Website and phone share the same curriculum and features, but progress is currently **device-local**, not synchronized to a cloud account.

## Vercel (24/7 web hosting)
The `dist` folder is a static web app; no server or secrets are required. Use the separate Vercel export or upload its files to a fresh GitHub repo. In Vercel select **New Project** and import that repo. Choose Other / no framework, no build command, output directory `.` if using the export as repository root. Deploy to Production. Alternatively upload the export ZIP through https://vercel.com/drop and sign in/claim the project for a persistent deployment. Hosting plan limits and account ownership still apply. Original ChatGPT Site is independent.

If using Vercel CLI on your PC: extract the Vercel zip, open a terminal in the folder, install Vercel CLI (`npm install -g vercel`), sign in (`vercel login`), then run `vercel --prod`. Follow the project-link prompts.

Website reminders run while a page is open, not after closure. Android reminders use local Android alarms and do not need Vercel hosting.

## Android APK (personal use)
Native Android shell, local bundled UI, original mascot, Android notification channel and alarm receiver, backup export/import. Android 8.0+; Android 13+ requires notification permission. Reminders default to 8 AM–11 PM each hour (editable). Completing your daily goal suppresses remaining reminders for the day. Android may delay inexact alarms due to battery/Doze restrictions. Force-stopping the app stops Android alarms until the app opens again. After reboot, the receiver reschedules. No network permission is required.

### Build with GitHub Actions (no local Android SDK needed)
1. Create an empty private GitHub repository.
2. Extract the Android source ZIP and upload/commit all files, preserving the `android` and `.github/workflows` directories.
3. Go to **Actions → Build Career Lab APK → Run workflow**. If GitHub Actions prompts for permission, enable Actions for your repository.
4. When the job is green, click the run and download the artifact named `career-lab-debug-apk`. Unzip the artifact.
5. Transfer `app-debug.apk` to your Android phone. Open the APK and allow installation from the file manager only if you trust your own build. Open it and go to Daily goal & reminders, enable hourly reminders and grant notification permission.
6. A CI debug signing key is not permanent between workflows; for app upgrades using the same package without losing local data, use a consistent independently secured signing key and release build (never commit secrets). Before reinstalling/exporting to another device, export your learning backup.

### Build in Android Studio
1. Install Android Studio and Android SDK Platform 35 plus JDK 17.
2. Open the `android` folder as a Gradle project. Use Gradle 8.9 (network access to Google Maven is required during initial setup).
3. Sync the project, build a debug APK via Build > Build Bundle(s) / APK(s) > Build APK(s), or run `gradle :app:assembleDebug` from the android folder.
4. Output: `android/app/build/outputs/apk/debug/app-debug.apk`.

### Verify the phone behavior
- Enable notifications and tap Test reminder; verify an actual system notification.
- Choose the first/last hour to match your routine. Check the next hour while the app is closed.
- Complete three distinct learning actions. Confirm Frost celebrates and generally sends no more reminders for the day.
- Reboot your phone and ensure the next scheduled reminder is restored.
- Use Workspace Settings → Export JSON / Import JSON for backups and transfers. A browser's data is not synced automatically to the native app.

This workspace had no Android SDK or Java compiler, so the native source and workflow have **not yet been compiled or tested on an Android device**. Web streak logic passed programmatic smoke checks. The Debug APK is intended for personal installation, not Play Store publication.
