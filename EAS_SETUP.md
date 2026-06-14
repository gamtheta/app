# EAS Dev Build Setup — Options Analyzer

This document is for **you (the developer)** to run on your own machine. The cloud sandbox can't run `eas login` or `eas build`, so these steps must be executed locally.

> Goal: Move from Expo Go (no background tasks, no remote push) → an EAS-built dev client that has both.

---

## Prerequisites

- An Expo account: https://expo.dev/signup (free)
- Node 20+ on your machine
- macOS for iOS builds (recommended) — Android can be built from any OS

---

## Step 1 — Install the EAS CLI

```bash
npm install -g eas-cli
eas --version    # should print >= 16.x
eas login        # enter your Expo username + password
```

## Step 2 — Initialize the project on EAS

From `/app/frontend`:

```bash
cd /app/frontend
eas init          # creates a remote project on expo.dev, prints projectId
```

`eas init` will print something like:
```
Linked to project @your-username/options-analyzer (id: 12345678-aaaa-bbbb-cccc-deadbeef9999)
```

## Step 3 — Wire the projectId + owner into `app.json`

Open `/app/frontend/app.json` and replace these two placeholders with the values from `eas init`:

```jsonc
{
  "expo": {
    "owner": "REPLACE_WITH_YOUR_EXPO_USERNAME",      // <- your-username
    "extra": {
      "eas": {
        "projectId": "REPLACE_WITH_PROJECT_ID_FROM_EAS_INIT"  // <- the id from step 2
      }
    }
  }
}
```

`eas init` may write these automatically — verify after the command runs.

## Step 4 — (Optional but recommended) Set the backend URL build-time env

Edit `/app/frontend/eas.json` and replace `EXPO_PUBLIC_BACKEND_URL` for `development` / `production` if your preview/production backend URLs differ. The defaults already point at your current preview backend.

## Step 5 — Build the dev client

```bash
# iOS dev client (requires Apple Developer account — Expo can use a free one for sideloading)
eas build --profile development --platform ios

# Android APK (no account needed)
eas build --profile development --platform android
```

The build runs in Expo's cloud (~10-15 min). When it finishes, EAS prints a QR code + download URL.

## Step 6 — Install the dev client on a real device

- **iOS:** open the build link on your iPhone, install via TestFlight or via Expo's "Install" page if registered as an internal tester.
- **Android:** download the `.apk` from the build URL and install it (allow "install from unknown sources").

## Step 7 — Start Metro and connect

From `/app/frontend` (or from wherever your dev environment runs Metro):

```bash
npx expo start --dev-client --tunnel
```

Open the installed dev-client app on your device → it auto-discovers the Metro tunnel. The app now runs natively with `expo-task-manager` + remote push wired up.

## Step 8 — Verify in-app

1. Log in. Console logs should now show:
   ```
   [bg-task] status: registered
   [push] status: registered
   ```
2. Hit `Alerts` → the status banner reads **"Background checks enabled..."**.
3. Create an alert that will trigger and quit the app. Within ~15 min you should get a notification — proving background fetch works.
4. From the server (or by toggling triggered via curl) you can also fan-out a remote push to all your registered tokens.

## Step 9 — Push notifications: test from the server

After at least one device has registered, you can verify remote push manually:

```bash
# (Optional) inspect a user's tokens
# mongosh "$MONGO_URL/$DB_NAME"
# > db.users.findOne({ email: "you@example.com" }, { push_tokens: 1 })

# Send a test push from the backend Python repl
cd /app/backend
python -c "
import asyncio
from server import send_expo_push
asyncio.run(send_expo_push(['ExponentPushToken[YOUR_TOKEN]'], 'Hello', 'From server', {}))
"
```

The Expo Push API returns receipts at `https://exp.host/--/api/v2/push/getReceipts` if you want to confirm delivery.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `[push] status: no-project-id` after dev build | Step 3 not completed | Add `projectId` to `app.json` and rebuild |
| `[push] status: skipped-emulator` | Running on iOS Simulator / Android Emulator | Remote push tokens require a physical device |
| Background task never fires | iOS may delay it for hours initially based on usage heuristics | Use the device normally a few times; iOS learns the schedule |
| Build fails on `bundleIdentifier collision` | Someone else already published `com.optionsanalyzer.app` | Pick a unique reverse-DNS id (e.g. `com.yourcompany.optionsanalyzer`) and update `ios.bundleIdentifier` + `android.package` |

---

## Reference: files we've already prepped for you

- `/app/frontend/app.json` — bundleIdentifier, package, UIBackgroundModes, Android perms, projectId placeholder
- `/app/frontend/eas.json` — dev/preview/production profiles with internal distribution
- `/app/frontend/src/lib/backgroundTasks.ts` — task definition + registration with graceful Expo Go skip
- `/app/frontend/src/lib/notifications.ts` — push-token registration with graceful skips
- `/app/backend/server.py` — `/api/auth/push-token` endpoints + `send_expo_push` helper + auto-dispatch on triggered transition
