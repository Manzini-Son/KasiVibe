# KasiVibe-Slint

The Slint/Rust application is kept in this repository at `native/KasiVibe-Slint`, separately from the Expo application.

The current milestone is a Slint desktop shell with a GitHub Releases check at startup, Supabase email/password sign-in, and a basic signed-in feed read. The configured repository (`Manzini-Son/KasiVibe`) is public, but currently has no published GitHub Release, so the app reports that condition. The app allows an explicit continuation without updating only after the check completes; it does not embed credentials. When a newer release is published, the app links to it for review, but installing updates is not automated.

## Requirements

- Rust 1.95 or newer
- Platform-specific native build tools for the target OS

Build and run the desktop preview:

```sh
export EXPO_PUBLIC_SUPABASE_URL="https://your-project.supabase.co"
export EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY="your-public-publishable-key"
cargo run
```

Test the update-check logic with local mock GitHub responses:

```sh
cargo test update_tests
```

These tests cover newer/current releases, missing releases, draft/prerelease releases, and invalid version tags using a local HTTP mock; they do not contact GitHub or require credentials.

The native project is not yet a feature-complete KasiVibe port. Registration, session persistence, profile/social/feed actions, R2 media upload, in-app media playback, push notifications, and remaining feature parity still need to be implemented and tested. On desktop, a feed image or video is downloaded from the configured Supabase/R2 origin (maximum 50 MB) and opened with the operating system's default application. On Android, the app sends the validated media URL and MIME type to Android's `ACTION_VIEW` resolver so the user's selected compatible media application can handle it. Slint does not decode or play media inside the app.

## Desktop releases and protocol registration

Push a `vX.Y.Z` tag matching the package version in `Cargo.toml` to run `.github/workflows/native-release.yml`. The workflow builds a Debian/Ubuntu x64 `.deb`, a per-user Windows x64 setup `.exe`, and a universal macOS `.pkg`, then publishes them as assets on a GitHub Release. The Linux package is only for Debian/Ubuntu-family distributions. The GitHub Actions token needs `contents: write` permission. If a tag's release run fails, start the workflow manually from the default branch and enter that existing tag as `release_tag` to retry it without moving the tag.

The release packages register the `kasivibe://` URL scheme and include the app's public Supabase/R2 configuration at build time:

- Linux: install/remove the `.deb` with the system software installer or package manager. It installs the executable and desktop handler in system locations.
- Windows: run the setup executable; it installs under the current user's Programs directory and registers a per-user protocol handler. Remove it from Windows **Settings > Apps**.
- macOS: open the `.pkg` and approve installation to `/Applications`. To uninstall, move `KasiVibe-Slint.app` from Applications to Trash.

Browsers only download native installers; users must open the downloaded package and approve the OS prompt. They cannot silently install a desktop app. These desktop packages are currently unsigned. Windows SmartScreen and macOS Gatekeeper may warn; production distribution needs code-signing and notarization credentials. The Linux package does not bundle the host's GUI libraries, so the target system must provide the runtime libraries required by Slint. None of the packages require Rust to be installed.

The release workflow requires the public GitHub repository variables `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `EXPO_PUBLIC_R2_PUBLIC_BASE_URL`. They are embedded in the binary so installed users do not need to configure them. Do not use a service-role key.

The Android release job builds a 64-bit ARM APK (Android API 26+) using Slint's Android backend. It requires the repository Actions secrets `ANDROID_RELEASE_KEYSTORE_BASE64` and `ANDROID_RELEASE_KEYSTORE_PASSWORD` for a stable release signature. Back up the signing keystore securely; replacing or losing it prevents existing installs from receiving in-place updates. Do not commit the keystore or put its password in a repository variable. Android browsers can download the APK, but users must approve installation for that browser and confirm the OS installation prompt.

iOS IPA packaging is not included; it requires Apple signing and App Store/TestFlight setup on macOS/Xcode.
