# Username and profile sign-in — v1.2.0

The sidebar displays Guest until sign-in, then the account's username. Existing accounts can choose or change their username by clicking the account chip or opening cloud account settings. New users choose a username at signup; because email confirmation is enabled, the preferred username is claimed on first successful email sign-in, and a collision requires another choice. Usernames are unique and normalized to lowercase. All existing progress remains attached to the same Supabase user ID.

Email sign-in keeps using Supabase Auth. Username sign-in POSTs to the deployed username-login Edge Function. That function privately resolves the email through a service-role-only, rate-limited RPC and exchanges the password with Supabase Auth. No email address or service-role key is exposed before authentication. The Android WebView allowlist permits only the exact username-login Edge Function path in addition to existing Auth and REST endpoints.

Apply the SQL migration supabase/migrations/20261223_username_profiles.sql and deploy supabase/functions/username-login/index.ts with JWT verification disabled at the gateway (login itself requires a correct password; private lookup is restricted to service_role). Verify the database access grants, test duplicate and rate-limit handling, and run node sync-core.test.js, node sync-client.test.js, and node --experimental-strip-types username-edge.test.mjs.

The default Supabase email delivery service is for organization members. To open registration to arbitrary outside email addresses, configure a production SMTP provider separately without disabling email confirmation.
