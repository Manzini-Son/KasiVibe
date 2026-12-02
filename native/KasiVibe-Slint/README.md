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

The native project is not yet a feature-complete KasiVibe port. Registration, session persistence, profile/social/feed actions, R2 media upload, native media decoding/playback, push notifications, and remaining feature parity still need to be implemented and tested. The current feed displays text and media URLs only. Slint provides the UI; video decoding requires a separate platform-compatible media backend.

## Desktop releases and protocol registration

Push a `vX.Y.Z` tag matching the package version in `Cargo.toml` to run `.github/workflows/native-release.yml`. The workflow builds a Linux x64 tarball, Windows x64 ZIP, and universal macOS DMG, then publishes them as assets on a GitHub Release. The GitHub Actions token needs `contents: write` permission.

The included installers register the `kasivibe://` URL scheme:

- Linux: extract the tarball and run `./install.sh`; it installs for the current user and registers an XDG URL handler.
- Windows: extract the ZIP and run `install.ps1`; it installs under the current user's Programs directory and adds a per-user registry handler.
- macOS: move the app from the DMG into Applications; the app bundle's `Info.plist` declares the URL scheme.

These desktop packages are currently unsigned. Windows SmartScreen and macOS Gatekeeper may warn; production distribution should add code signing/notarization credentials. The Linux package does not bundle the host's GUI libraries, so the target system must provide the runtime libraries required by Slint. None of the packages require Rust to be installed. The first public release will not exist until a matching tag is pushed and the workflow succeeds.

Android APK and iOS IPA packaging are not included yet. They require mobile Slint build configuration; iOS distribution additionally requires Apple signing and App Store/TestFlight setup on macOS/Xcode.
