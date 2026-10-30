# 🇿🇦 KasiConnect Mobile App

Cross-platform social and community creator application built with **React Native**, **Expo**, and **TypeScript** matching the exact UI design from the mockups.

## ✨ Features

- **Pixel-Accurate KasiConnect Dark Theme**:
  - Top navigation bar featuring the golden `+` (Create Post) button, custom community logo with orange smile arc, and paper plane Direct Messages button with unread count badge (`7`).
  - Centered `HOME` tab indicator with cyan accent underline.
- **Authentic Township Content & Custom Reactions**:
  - `👍 Sharp` button: interactive South African slang like reaction with live count and toggling.
  - `💬` Comment button: opens an interactive bottom sheet to view and post comments with real-time feedback.
  - `🔥 Boza` button: interactive township "Boss/Champ" reaction with live counter.
- **Rich Media Cards**:
  - Photo posts (Langa community street art mural).
  - Video posts with play/pause interaction overlay.
  - Interactive clickable hashtags (`#KasiConnect`, `#StreetArt`, `#SouthAfrica`).
- **Interactive Modals**:
  - **Create Post Modal**: Type caption, select trending hashtags, pick media preview, and publish to the live feed.
  - **Comments Sheet**: View discussion, like individual comments, and add new comments.
  - **Direct Messages Sheet**: Preview incoming DMs, mark all as read (clears badge counter).
  - Pull-to-refresh feed simulation.

## 🚀 Running the App

### Start the Dev Server
```bash
npx expo start
```

### Run on Mobile (Android & iOS)
- Install **Expo Go** on your physical phone (from Google Play Store or Apple App Store).
- Run `npx expo start` and scan the QR code with your phone camera or Expo Go.

### Run on Web (Browser)
```bash
npm run web
# or
npx expo start --web
```

### Run on Android Emulator
```bash
npm run android
```

### Run on iOS Simulator (macOS only)
```bash
npm run ios
```

## 🛠️ Verification & Quality Checks

- **TypeScript Typecheck**:
  ```bash
  npx tsc --noEmit
  ```
- **Linter**:
  ```bash
  npx eslint .
  ```
- **Expo Doctor Health Check**:
  ```bash
  npx expo-doctor
  ```
