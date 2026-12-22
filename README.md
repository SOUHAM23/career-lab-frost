# Career Lab Frost

Personal GenAI career learning workspace and offline-capable Android app with Frost, the white tiger mascot.

Web production: https://career-lab-frost.vercel.app/

Android builds: GitHub Actions → Build Career Lab APK. See `DEPLOYMENT.md` for setup, build, notifications and backup instructions.

Cloud sync is configured for private account-based progress syncing on the website and Android 1.3.0. See CLOUD_SYNC.md.

Account profiles: use a unique case-insensitive username (3–24 letters, digits or underscores), editable from the account chip. First email sign-in claims the requested username; subsequent sign-ins use username or email plus the existing password. See `USERNAME_AUTH.md`.

Frost v1.3.0 has an original playful oval white tiger mascot with little striped arms across the website dashboard, browser favicon, Android launcher and reminders.

The full-body Frost mascot is preserved; a separate original close-up launcher and favicon are provided in `app-icon.png`.

Android 1.3.0 and mobile web introduce a dark sky-blue daily trail, dedicated phone learning/practice/build/profile screens and native root-container system bar insets. Desktop workspace remains available. Run `node mobile-render.test.cjs` for presentation logic smoke tests.

## Frost Academy — 1.4.0
23 original interactive courses: 69 teaching cards with visual walkthroughs, 92 objective checks, 23 spoken/self-reviewed interview exercises and implementation labs. Native Android TTS and system speech recognition, browser speech fallback, editable transcript, mastery and weak review. No paid AI API used. Run `node academy.test.cjs` and existing sync tests. Spoken answers are not automatically semantically graded; transcript is not uploaded by Frost or saved in lesson records.
