# KasiVibe

Cross-platform community and creator app built with Expo, React Native, and TypeScript.

## Production setup

For local development, email confirmation is disabled in [`supabase/config.toml`](./supabase/config.toml) so signups work without SMTP. Local Supabase captures outgoing emails in its local email testing server; it does not send them through Resend. If testing against a hosted Supabase project, temporarily turn off **Confirm email** in its Authentication email-provider settings too; local config does not change hosted project settings. Turn confirmation back on before production deployment and configure Resend SMTP as described below.

In Expo development builds, signed-out users also see a **Use test account** button. It creates a real Supabase anonymous user and signed-in session so account-backed features can be tested without an email address; it is not an administrator account. Anonymous sign-ins are enabled in the local Supabase config for this purpose. If using a hosted project, enable anonymous sign-ins in its Auth settings only on a non-production project. The button is hidden in production builds, but that does not disable the backend feature: disable anonymous sign-ins in Supabase before launch.

KasiVibe uses Supabase Auth and Postgres for account registration, profiles, feed posts, and post text. Supabase Storage holds profile pictures; Cloudflare R2 holds post images and videos. Hosted account registration requires email confirmation and a working SMTP provider.

1. Create a Supabase project and copy `.env.example` to `.env.local`.
2. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the Supabase project's Connect/API settings. These are client-side values; never put a `service_role` key in the app.
   For Vercel deployments, add those `EXPO_PUBLIC_` variables and `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` in **Project Settings → Environment Variables** for each environment you deploy (Production and, if used, Preview), then redeploy. The latter two are read by the email-confirmation API route at runtime. Expo embeds `EXPO_PUBLIC_` values when it builds the web bundle; the ignored local `.env.local` file is not deployed.
3. Apply all SQL migrations in [`supabase/migrations`](./supabase/migrations) in timestamp order in the Supabase SQL Editor. They create the core schema, social interactions, and direct messaging, and disable new post-media uploads to Supabase Storage.
   The `20261108110000_authenticated_members_only.sql` migration removes signed-out database read access to profiles, posts, comments, reactions, and follows. The app also shows only sign-in/sign-up options to signed-out visitors and does not load the feed or profiles until a session is restored.
4. Configure Cloudflare R2 and deploy the media Worker:
   - Create the R2 bucket with `npx wrangler r2 bucket create kasivibe-post-media`.
   - Enable public reads for the bucket using a custom domain you control. Set that HTTPS origin as `R2_PUBLIC_BASE_URL` in [`cloudflare/wrangler.toml`](./cloudflare/wrangler.toml). Do not expose the R2 S3 API credentials to the app.
   - Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in that file to the same Supabase project values used by the app. Set `CORS_ALLOWED_ORIGINS` to the exact web app and local development origins that need browser uploads.
   - Deploy with `npx wrangler deploy --config cloudflare/wrangler.toml`. The Worker validates each Supabase access token before it can upload or delete an object, and applies the 50 MB limit and supported media-type allow-list.
   - Set `EXPO_PUBLIC_R2_MEDIA_API_URL` to the deployed Worker URL plus `/media`, and `EXPO_PUBLIC_R2_PUBLIC_BASE_URL` to the R2 custom domain origin. These are public endpoint URLs, not secrets. Restart Expo after setting them.
5. Configure Resend:
   - Add and verify a sending domain you control in Resend, and publish the DNS records Resend provides (including SPF and DKIM). Wait for the domain to show as verified.
   - In Resend, create an API key with permission to send from that domain. Keep it private; do not put it in `.env.local`, Expo config, or app code.
   - Use a From address on the verified domain, such as `no-reply@your-domain`. The address must be authorized by the verified domain.
6. In the hosted Supabase project, open **Authentication → Email → SMTP Settings**, enable custom SMTP, and enter:

   | Setting | Value |
   | --- | --- |
   | Sender email | The From address on your verified domain, e.g. `no-reply@your-domain` |
   | Sender name | `KasiVibe` |
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | Your Resend API key |

   Save the settings. SMTP credentials belong only in the Supabase dashboard, not in this app. See [Resend's Supabase SMTP guide](https://resend.com/docs/send-with-supabase-smtp) and the [Supabase SMTP guide](https://supabase.com/docs/guides/auth/auth-smtp).
7. In **Authentication → Providers → Email**, make sure email/password sign-in and **Confirm email** are enabled. The local value `enable_confirmations = false` in [`supabase/config.toml`](./supabase/config.toml) is for local development only and does not change the hosted project.
8. In **Authentication → URL Configuration**, set **Site URL** to `https://www.kasivibe.co.za` and add `https://www.kasivibe.co.za/**` to **Redirect URLs**. Add only the additional local or mobile callback URLs you actually use. In **Authentication → Email → Templates → Confirm signup**, set the confirmation link to:

   ```html
   <a href="{{ .ConfirmationURL }}">Confirm your email</a>
   ```

   Supabase verifies the confirmation token and redirects the user to the Site URL. Use `{{ .ConfirmationURL }}` rather than the app's `/api/auth/confirm` route: that route only runs on Vercel and is not included in the static Apache/shared-hosting export. After changing the template, ask users with pending accounts to request a new confirmation email, then open the newest link.
9. Restart Expo after setting environment variables:

   ```bash
   npx expo start
   ```

For a first end-to-end check, register with an inbox outside your Supabase organization, open the confirmation message, then sign in. If the email does not arrive, check the Resend domain verification and email logs, then Supabase **Authentication → Logs** and SMTP settings. Supabase's built-in sender is only for testing and is restricted to authorized team addresses.

The Supabase migrations create the profile and post tables, profile-creation trigger, row-level security policies, and public `avatars` and legacy `post-media` buckets. New profile pictures continue to use Supabase Storage. New post images and videos go to R2; the `posts.media_url` column stores their public URL while post text, hashtags, and other metadata stay in Postgres. Existing Supabase post-media objects remain readable, but the latest migration removes client write access to that legacy bucket.

Uploaded video files are served directly from the R2 public domain and played using Expo Video. MP4/H.264 is the most broadly compatible format. The Worker currently supports JPEG, PNG, WebP, MP4, QuickTime, WebM, and M4V uploads up to 50 MB; it does not transcode video.

## KasiVibe-Slint installation from the website

On web, the **Download Installer** control makes a best-effort `kasivibe://` protocol probe when it appears. If the browser indicates that it switched to the native app, the control is hidden. Otherwise, the page checks the latest public GitHub Release and selects an installer asset matching the detected OS. Native installers must register the `kasivibe` protocol for this probe to work.

Web browsers cannot silently install native software. The button downloads the matching installer; the user must open it and approve the operating system's installation prompt. Android additionally asks the user to allow APK installs from the browser before confirming installation. This is a browser/OS security boundary and cannot be bypassed by the website. The protocol probe is best-effort, so it may be blocked or prompt the user to open KasiVibe-Slint and is not definitive app detection.

The release workflow publishes a Windows x64 setup `.exe` (per-user install and standard Apps & Features uninstaller), a universal macOS `.pkg` (installs to `/Applications`; uninstall by moving the app to Trash), a Linux x64 `.deb` for Debian/Ubuntu, and a signed arm64 Android `.apk` (Android 8.0/API 26+). Desktop packages are currently unsigned/not notarized, so Windows SmartScreen and macOS Gatekeeper may show warnings; production distribution requires signing certificates and macOS notarization. iOS app-store packages are not built.

The Slint source and desktop release workflow live in [`native/KasiVibe-Slint`](./native/KasiVibe-Slint). Before publishing, add these public values as GitHub repository **Variables** so the native app can sign in and open R2 media without users configuring environment variables:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `EXPO_PUBLIC_R2_PUBLIC_BASE_URL`

These are client-side values, not service-role credentials. The release workflow fails early if they are missing. To publish installers, push a `vX.Y.Z` tag matching the Cargo package version. Ensure Actions are enabled and the workflow token has `contents: write`.

Android releases also require `ANDROID_RELEASE_KEYSTORE_BASE64` and `ANDROID_RELEASE_KEYSTORE_PASSWORD` in repository **Secrets**. Keep an offline backup of the keystore: Android only accepts updates signed with the same key.

## Administrator impersonation and audit

The impersonation migration requires administrators to be assigned the server-managed Supabase Auth `app_metadata.role = "admin"` value. Set this only through a trusted Supabase admin environment; never accept it from user-editable metadata or the app. The database checks both the signed JWT claim and the current `auth.users.raw_app_meta_data` value before starting or continuing a session.

Administrators can open the in-app dashboard to see total profiles, total posts, profiles created in the last seven days, and the live count of signed-in members online. The dashboard metrics use database counts; online status is shared through a private Supabase Realtime presence channel. After applying the migrations, disable **Allow public access** in the hosted project's Realtime settings so the dashboard's presence read policy remains admin-only. The migration also marks the existing live-feed channel private while keeping its Postgres-change subscription available to app users. Online counts cover signed-in app sessions, not visitors who are browsing while signed out.

Each session requires a reason, carries the administrator and target IDs in its session token, expires after 30 minutes, and can only be stopped by its administrator. RLS uses that server-validated context for profile, post, social, messaging, group-sharing, and storage writes. The append-only `audit_events` table records starts, stops, expirations, revocations, and successful row mutations, with actor, target, time, entity, reason, and the request IP when Supabase supplies it. An expiration is recorded on the next request or when the administrator starts another session. Authenticated administrators can query the audit table; application users cannot modify it.

The mutation audit does not record read-only queries or failed requests. For reliable IP attribution, ensure the Supabase ingress overwrites forwarded-IP headers rather than trusting values supplied by clients. Database owners can always alter database objects, so the append-only guarantee applies to application roles; use an external log sink if tamper evidence against project/database owners is required.

The age-gate migration requires a valid date of birth showing age 18 or older during new account registration. Birth dates are stored in a private table with no client-role access; the database rejects underage signups even if client-side checks are bypassed. The development-only anonymous test account uses a fixed synthetic birth date.

Users can report posts or profiles from their three-dot menu. Each account can report an item once. Ten distinct reports create an immutable `content_review_events` entry for administrator review; the threshold triggers a review, not an automatic finding or penalty. Admins can read the report and review tables.

Signed-in users can like and unlike posts with the heart beside the post's views, Boza, and comments; the heart and count update immediately and stay in sync.

Users can block another account from its profile or a post's action menu, and manage unblocks from their own profile. Blocking hides each account's posts and messages from the other, prevents new follows and interactions, and removes any existing follow between them.

Signed-in users can start a private message from another user's profile or from Mail. The profile's **Private message alerts** switch opts into push notifications on that browser or device. The registration remains active after signing out; turning the switch off disables delivery and removes all device registrations linked to the account. Push notifications contain the sender's name but not the private message text. Native in-app messages continue to update in real time and play the existing brief sound when alerts are enabled; web alerts use the browser/OS notification sound.

### Private message push notification setup

The migration `20261110010000_private_message_notifications.sql` adds the profile preference and private device-subscription storage. Apply it along with the other migrations before enabling notification preferences.

1. Generate a Web Push VAPID key pair with `npx --yes web-push generate-vapid-keys`. Set the public key as `EXPO_PUBLIC_WEB_PUSH_VAPID_KEY` in the web build environment (the same value goes in `.env.local` for local web testing). Set the public and private keys and a `mailto:` subject as Supabase Edge Function secrets; never put the private key in the app:

   ```sh
   npx supabase secrets set --project-ref <project-ref> \
     WEB_PUSH_VAPID_PUBLIC_KEY=<public-key> \
     WEB_PUSH_VAPID_PRIVATE_KEY=<private-key> \
     WEB_PUSH_VAPID_SUBJECT=mailto:notifications@your-domain
   ```

2. Generate a long random `DIRECT_MESSAGE_WEBHOOK_SECRET` and set it as a Supabase Edge Function secret. Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Deploy the dispatcher:

   ```sh
   npx supabase secrets set --project-ref <project-ref> DIRECT_MESSAGE_WEBHOOK_SECRET=<random-secret>
   npx supabase functions deploy notify-direct-message --project-ref <project-ref>
   ```

3. In the Supabase Dashboard, create a Database Webhook for `public.direct_messages`, on `INSERT`, using `POST` to `https://<project-ref>.supabase.co/functions/v1/notify-direct-message`. Add the header `x-kasivibe-webhook-secret` with the same secret. The function verifies this header itself; `verify_jwt` is disabled for this endpoint in `supabase/config.toml`.

4. For native push, run `npx eas init` to link the Expo project and add its EAS project ID to app config. Configure the project's APNs and FCM credentials in EAS, then create and distribute a development/production build. The existing message WAV is registered as the native custom notification sound. A web browser controls its own notification sound, so web push uses the browser/OS default sound when enabled there.

Web push requires HTTPS and browser notification permission. Native push requires a device/build with remote notifications configured; Expo Go is not a substitute for a production or development build. Users can opt in from their profile after signing in, and subsequently receive alerts while signed out as long as the browser/device still allows notifications.

The About screen includes Terms and Conditions covering the age limit, stated data-use and no-sale policy, billboard-style advertising, and anti-bullying rules. Have counsel review and complete the privacy, jurisdiction, liability, dispute, moderation, and contact details before publication.

## Development and validation

```bash
npx expo start
npx expo lint
npx tsc --noEmit
```

Web builds can be exported with:

```bash
npm run build
```

### Apache/shared hosting deployment

The export is written to `dist/`. After building, upload the **contents** of
`dist/` (including hidden files such as `.htaccess`) into the domain's document
root, commonly `public_html/`. Do not upload the repository root or place the
`dist/` directory itself inside the document root. The Apache rules in
`public/.htaccess` disable directory listings and route app paths to
`index.html`; Expo copies this file into each web export.

If the domain shows an `Index of /` page, the web server is responding but the
app's exported files are not in the document root it is serving. Build the web
export, then upload its contents there and confirm that `index.html` and the
hidden `.htaccess` file are present directly in that directory.

If the domain is intended to use Vercel instead, connect the domain to the
Vercel project configured by `vercel.json` rather than pointing it at an
Apache document root.
