# KasiVibe

Cross-platform community and creator app built with Expo, React Native, and TypeScript.

## Production setup

For local development, email confirmation is disabled in [`supabase/config.toml`](./supabase/config.toml) so signups work without SMTP. If testing against a hosted Supabase project, temporarily turn off **Confirm email** in its Authentication email-provider settings too; local config does not change hosted project settings. Turn confirmation back on before production deployment and configure a custom SMTP provider as described below.

In Expo development builds, unauthenticated users also see a **Use test account** button. It creates a real Supabase anonymous user so account-backed features can be tested without an email address; it is not an administrator account. Anonymous sign-ins are enabled in the local Supabase config for this purpose. If using a hosted project, enable anonymous sign-ins in its Auth settings only on a non-production project. The button is hidden in production builds, but that does not disable the backend feature: disable anonymous sign-ins in Supabase before launch.

KasiVibe uses Supabase Auth, Postgres, and Storage for account registration, profiles, feed posts, and uploaded media.

1. Create a Supabase project and copy `.env.example` to `.env.local`.
2. Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the Supabase project Connect/API settings. These are client-side values; never put a `service_role` key in the app.
3. Apply all SQL migrations in [`supabase/migrations`](./supabase/migrations) in timestamp order in the Supabase SQL Editor. The migrations create the core schema, social interactions, and direct messaging.
4. In the hosted Supabase project, set **Authentication → URL Configuration → Site URL** to `https://www.kasivibe.co.za` and add `https://www.kasivibe.co.za/**` to **Redirect URLs**. Keep any redirect URLs needed for local and mobile development. The values in [`supabase/config.toml`](./supabase/config.toml) configure local Supabase and do not update hosted project settings. For reliable delivery to users, set up a custom SMTP provider in the Supabase project's **Authentication → SMTP Settings**. Supabase's default SMTP service is intended for testing: it only sends to authorized team addresses and is heavily rate-limited. See the [Supabase SMTP guide](https://supabase.com/docs/guides/auth/auth-smtp).
5. Restart Expo after setting environment variables:

   ```bash
   npx expo start
   ```

The migration creates the profile and post tables, profile-creation trigger, row-level security policies, and public `avatars` and `post-media` buckets. Users can only upload to their own storage folder. The post-media bucket has a 50 MB file limit.

Uploaded video files are served directly from Supabase Storage and played using Expo Video. MP4/H.264 is the most broadly compatible format; Supabase Storage does not transcode uploaded video. Supabase recommends resumable/TUS uploads for files larger than 6 MB, so add that upload path before relying on larger clips in production.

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
