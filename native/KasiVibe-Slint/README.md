# KasiVibe-Slint

The Slint/Rust application is kept in this repository at `native/KasiVibe-Slint`, separately from the Expo application.

The current milestone is a Slint native shell with the web app's signed-out entry screen, Supabase email/password sign-in and registration, age/terms validation, email-code confirmation, and a signed-in feed. The feed supports Home, Trending, and Explore views, local post/profile search, profile viewing, text-post publishing, post reactions and comments, and Supabase direct-message inboxes and conversations. The app restores the saved Supabase session on startup and removes it when the user logs out. The GitHub Releases check runs in the background and shows an Update button only when a newer release is available; installing updates is not automated.

## Requirements

- Rust 1.95 or newer
- Platform-specific native build tools for the target OS

Build and run the desktop preview:

```sh
cd native/KasiVibe-Slint
export EXPO_PUBLIC_SUPABASE_URL="https://your-project.supabase.co"
export EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY="your-public-publishable-key"
export EXPO_PUBLIC_R2_PUBLIC_BASE_URL="https://your-media-domain.example"
export EXPO_PUBLIC_R2_MEDIA_API_URL="https://your-worker.example.workers.dev/media"
cargo run --jobs 1
```

Run the native unit tests, including update-check and registration validation cases:

```sh
cargo test --jobs 1
```

The tests do not contact GitHub or require Supabase credentials.

The native project is not yet a feature-complete KasiVibe port. Native text-post creation does not yet support media/link attachments; profile editing, R2 media upload, push notifications, and remaining feature parity still need to be implemented and tested. Feed images load inline in the background after the feed appears (up to 6 previews per feed load, 5 MB per image). Video posters are generated and cached by the Cloudflare Worker using its Media Transformations binding; the app requests posters for all feed videos, with frames sampled at one second or the first frame for shorter videos. This keeps video decoding off user devices. Configure `EXPO_PUBLIC_R2_MEDIA_API_URL` to the deployed Worker endpoint and deploy the `MEDIA` binding from `cloudflare/wrangler.toml`. Full videos are not saved to the media cache or played until the centered play control is tapped. Desktop playback stays inline with audio and stops at the end of the video or when another video starts; its controls rewind or fast-forward by 10 seconds and pause or resume playback. Playback requires `ffmpeg`, `ffprobe`, and `ffplay`. Android does not yet support inline video playback. Media downloads are streamed to cache files instead of being buffered fully in memory, with a 50 MB limit per file. Tapping an image opens it in the device's default image viewer. The Mail inbox refreshes automatically while open, polling every five seconds; there is no manual refresh control.

## Desktop releases and protocol registration

Push a `vX.Y.Z` tag matching the package version in `Cargo.toml` to run `.github/workflows/native-release.yml`. The workflow builds a Debian/Ubuntu x64 `.deb`, a per-user Windows x64 setup `.exe`, and a universal macOS `.pkg`, then publishes them as assets on a GitHub Release. The Linux package is only for Debian/Ubuntu-family distributions. The GitHub Actions token needs `contents: write` permission. If a tag's release run fails, start the workflow manually from the default branch and enter that existing tag as `release_tag` to retry it without moving the tag.

The release packages register the `kasivibe://` URL scheme and include the app's public Supabase/R2 configuration at build time:

- Linux: install/remove the `.deb` with the system software installer or package manager. It installs the executable and desktop handler in system locations.
- Windows: run the setup executable; it installs under the current user's Programs directory and registers a per-user protocol handler. Remove it from Windows **Settings > Apps**.
- macOS: open the `.pkg` and approve installation to `/Applications`. To uninstall, move `KasiVibe-Slint.app` from Applications to Trash.

Browsers only download native installers; users must open the downloaded package and approve the OS prompt. They cannot silently install a desktop app. These desktop packages are currently unsigned. Windows SmartScreen and macOS Gatekeeper may warn; production distribution needs code-signing and notarization credentials. The Linux package does not bundle the host's GUI libraries, so the target system must provide the runtime libraries required by Slint. None of the packages require Rust to be installed.

The release workflow requires the public GitHub repository variables `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `EXPO_PUBLIC_R2_PUBLIC_BASE_URL`, and `EXPO_PUBLIC_R2_MEDIA_API_URL`. They are embedded in the binary so installed users do not need to configure them. Do not use a service-role key.

The Android release job builds a 64-bit ARM APK (Android API 26+) using Slint's Android backend. It requires the repository Actions secrets `ANDROID_RELEASE_KEYSTORE_BASE64` and `ANDROID_RELEASE_KEYSTORE_PASSWORD` for a stable release signature. Back up the signing keystore securely; replacing or losing it prevents existing installs from receiving in-place updates. Do not commit the keystore or put its password in a repository variable. Android browsers can download the APK, but users must approve installation for that browser and confirm the OS installation prompt.

iOS IPA packaging is not included; it requires Apple signing and App Store/TestFlight setup on macOS/Xcode.
