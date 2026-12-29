# SaathCall

**SaathCall** is a free, open-to-everyone, privacy-first **covert safety & social bailout companion** — **live on the web today** (installable PWA + zero-install one-time Family Live Tracker) and **built cross-platform for iOS & Android** (`mobile/` — Expo React Native, buildable locally via Xcode or EAS APK).

- **Hackathon Track:** **`Open Initiative`**
- **2-Minute Demo Video (Direct Watch, No Login):** https://saath-call.vercel.app/SaathCall_Demo.mp4 ([GitHub copy](public/SaathCall_Demo.mp4))
- **Live Deployed App (No Login Required):** https://saath-call.vercel.app
- **Public Family Live Tracker Preview (No Login Required):** https://saath-call.vercel.app/family/ananya-9482
- **Free Telegram Alert Bot:** [@saathcall_alert_bot](https://t.me/saathcall_alert_bot)
- **Public GitHub Repository:** https://github.com/Shiveshrane/SaathCall

> **Instant Judge Walkthrough (Zero Login / Zero Setup):** Open [https://saath-call.vercel.app](https://saath-call.vercel.app) in any private/incognito browser window — **no account, password, or login is required**. You can explore the full Rider UI (matching the native iOS & Android app), test Safety Call & Social Bailout Mode, try the Disguised Calculator Crash trigger, and open [https://saath-call.vercel.app/family/ananya-9482](https://saath-call.vercel.app/family/ananya-9482) to inspect the zero-install Family Live Tracker with live map, Sarvam Prism distress meters, and regional Bulbul audio briefings.
>
> **Security & Privacy Guarantee:** Zero API keys, bot tokens, or passwords are stored in this repository. All server credentials are injected exclusively via Vercel / `.env.local` environment variables, and all personal user data (contacts, Safe-End PIN, catchphrases, voice incident reports) lives **100% locally on the user's own device** (`SQLite` + hardware `Keychain / Keystore` on mobile; `IndexedDB` on web).

---

## The Problem

When someone feels unsafe in a late-night cab, auto-rickshaw, or empty street:
1. **Loud red "SOS" screens escalate danger** if a driver or stranger glances at the phone.
2. **Static fake-call apps fail immediately** the moment you actually have to talk back naturally.
3. **If you are forced to hang up**, traditional panic flows stop alerting your family.
4. **Family members shouldn't need to install an app** or create an account just to check if you made it home safe.
5. **Social bailout moments** (awkward gatherings or uncomfortable conversations) also need a polite, believable escape call — without triggering GPS or scaring family.

## The Solution

**SaathCall** turns an ordinary-looking phone call into a covert safety net powered by **9 Sarvam AI products**:
- **Invisible Trigger:** Tap a separate **Calculator / Journal / Notes** Home Screen icon → realistic OS crash (`ERR_CALC_INIT_5041`) → **Send Diagnostic** → closes cleanly to a covert black screen, waits a random few seconds, and rings with a real phone ringtone from a random family persona.
- **Natural Live Two-Way AI Call:** Answer and talk naturally across **11 Indian languages** (Male or Female voices). The AI caller is strictly instructed to **never mention GPS, tracking, cab numbers, or SOS** if overheard.
- **Silent Background Escalation:** Every spoken utterance is scored silently by **Sarvam Prism**. Casually dropping your personal secret catchphrase triggers an urgent **Tier-2 Telegram SOS** with zero red UI on your phone.
- **One-Time Zero-Install Family Map:** Every Safety Call generates a fresh, per-trip web link (`/family/trip-...`) translated into each family member's native language via **Mayura**, showing live GPS, vehicle plate & visual details, Prism scores, call transcripts, and regional **Bulbul** audio briefings — auto-deleting **10 minutes after Safe-End**.
- **Covert Post-Call Protection:** Hanging up returns to a disguised black screen while GPS keeps streaming until you enter your 4-digit **Safe-End PIN** or family taps **Confirm Rider Safe (Stop GPS)** in Telegram.

| | Built-in Phone SOS | SaathCall |
| :--- | :--- | :--- |
| **When it helps** | Reactive — only pulled *after* danger escalates | Preventive + reactive — deters threats early via a live two-way decoy family call (plus zero-GPS **Bailout Mode**) |
| **Visibility to threat** | Loud siren, countdown, giant red Emergency screen | Completely covert — looks like an ordinary call; decoy caller **never** mentions tracking if overheard; only a 6px dim-green dot confirms live tracking |
| **How you trigger it** | Pressing power button 5× rapidly (obvious if watched) | Tap a separate **Calculator / Journal / Notes** Home Screen icon → realistic OS crash → **Send Diagnostic** → random delay → real ringtone from a random family persona; or speak an innocent catchphrase naturally |
| **If forced to hang up** | Alert stops immediately | Hanging up drops back to a covert black screen while live GPS keeps streaming until your 4-digit **Safe-End PIN** or Family **Confirm Safe** |
| **What family receives** | Static SMS link | Instant Telegram alert in each family member's native language with a **one-time per-trip map link**, vehicle plate + visual description, Sarvam Prism scores, inline **Confirm Rider Safe** button, and regional audio briefings |

---

## Architecture (9 Live Sarvam AI Products + Zero-PII Relay)

```mermaid
flowchart LR
    A["SaathCall Native Mobile (iOS/Android SQLite + Keychain) & Web PWA"] -->|"Pre-Ride Photo / Screenshot"| DOC["Sarvam Document AI (/doc-ai/v1) + Sarvam Vision"]
    DOC -->|"Plate + Visual Vehicle Description (Photo Discarded)"| A
    A -->|"Call Now / Scheduled Ring / Decoy Shortcut"| B["Incoming + Active Call Engine"]
    B -->|"Signed WS URL Handshake (Male/Female App ID)"| C["Vercel API /api/voice-agent/*"]
    C -->|"X-API-Key (server-only)"| D["Sarvam Voice Agents (Samvaad · 11 Languages)"]
    D <-->|"Sub-second Audio Stream (wss:// + Hardware AEC)"| B
    B -.->|"Clip Fallback"| E["Saaras v4 STT + Sarvam 105B + Bulbul v4 Flash"]
    B -->|"Every user utterance"| F["Sarvam Prism (/v2/systemone via Token Factory)"]
    F -->|"Catchphrase / Distress"| M["Mayura / Sarvam Translate (/translate)"]
    M -->|"Per-contact Native Language"| G["Tier-1 & Tier-2 Telegram Bot Alerts (@saathcall_alert_bot)"]
    A -->|"Live GPS (Foreground + Background Task)"| H["Upstash Redis Ephemeral Relay (10-min Auto-TTL)"]
    H -->|"3s Polling"| I["One-Time Family Dashboard (/family/trip-...)"]
    I -->|"Timeline & Audio Briefing"| J["Mayura Translate + Bulbul v4 Flash TTS"]
    A -->|"Post-Ride Voice Note (16kHz Mono AAC)"| DIC["Sarvam Dictate (/v2/dictate) + Sarvam 105B"]
    DIC -->|"112-Ready Report (On-Device SQLite / IndexedDB Only)"| A
```

### All 9 Sarvam AI Products Used

| # | Sarvam Product | Model / SDK / Endpoint | Role in SaathCall |
| :--- | :--- | :--- | :--- |
| 1 | **Voice Agents** | `@sarvam/voice-agents-sdk` (`react-native` & `browser`) | Sub-second streaming two-way decoy phone calls with natural barge-in, **dual Male & Female voice agent routing**, dynamic `agent_variables`, and **all 11 Sarvam Indian languages** |
| 2 | **Sarvam Vision** | `sarvam-vision-v1` (`/v2/chat/completions`) | Runs in parallel with Document AI to read angled 1-line & 2-line Indian cab/auto plates and generate rich visual vehicle descriptions (color, body style, commercial/EV plate) |
| 3 | **Document AI** | `/doc-ai/v1/job/extract` & `/parse` | Structured OCR extraction from Uber/Ola/Rapido screenshots & auto/cab photos (original image discarded immediately in memory) |
| 4 | **Sarvam Prism** | `sarvam-prism` (`/v2/systemone`) | Real-time covert catchphrase & vocal/text distress detection running silently on every user utterance |
| 5 | **Sarvam 105B** | `sarvam-105b-conversations` | Structures post-ride voice incident logs into clean English + uppercase license plates + routes/areas + 112 reports, and powers clip-fallback conversation & family briefings |
| 6 | **Token Factory** | `/v2/chat/completions` & `/v2/systemone` | Sovereign Indian GPU inference powering Sarvam 105B & Sarvam Prism |
| 7 | **Dictate** | `/v2/dictate` (`language_code: "auto"`, `style` + `output_rules`) | Hands-free post-ride voice incident dictation (English, Hinglish, Hindi, Marathi, regional) saved strictly on-device |
| 8 | **Mayura / Sarvam Translate** | `mayura:v1` (`modern-colloquial`) + `sarvam-translate:v1` (`/translate`) | Per-contact native-language Telegram alerts + Family Dashboard timeline & regional audio briefing translation |
| 9 | **Bulbul & Saaras** | `bulbul:v4-flash` & `saaras:v4` (`codemix`) | Regional spoken family briefings + clip-fallback speech-to-text & text-to-speech |

---

## Complete Feature Walkthrough

### 1. First-Launch Onboarding & "Ink & Marigold" Native UI
- **Guided First-Launch Setup:** Prompts new users on mobile to grant Microphone, Camera, and Location permissions and link their first trusted family member on Telegram before riding.
- **Safety Call Mode vs. Social Bailout Mode:** Safety calls stream live background GPS, Prism monitoring, and Telegram alerts; **Social Bailout Mode** (`Boss`, `Roommate`, or custom callers) gives introverts a polite AI escape call with **zero GPS tracking and zero family alerts**.
- **Scheduled Rings:** Trigger immediately with **Call now** or schedule a realistic incoming ring in **`10 sec`**, **`30 sec`**, **`1 min`**, or **`Surprise`** (random delay).

### 2. Separate Home Screen Decoy Icon Trigger (`Calculator` / `Journal` / `Notes`)
- **External Decoy Shortcut (`saathcall://decoy?app=Calculator|Journal|Notes`):** Add a separate Calculator, Journal, or Notes shortcut directly to your iPhone or Android Home Screen with matching app icons.
- **Realistic Crash → Real Melodic Ringtone → Covert Black Screen:** Tapping the icon shows **`"Calculator" Cannot Be Opened`** (`ERR_CALC_INIT_5041`). Tapping **`Send Diagnostic`** closes silently to a black screen, waits a random few seconds, and triggers a looping **melodic phone ringtone** from a random Safety persona.
- **Stays Covert After Hang-Up:** Ending a decoy call drops straight back to the black screen (`DECOY_CLOSED`) so nothing reveals SaathCall if someone glances at your phone; long-press for 1.5 seconds to reopen setup.

### 3. Live Two-Way Native Voice Across 11 Indian Languages & Dual Voice Genders
- **Custom Native Audio Engine** ([mobile/src/services/nativeAudioInterface.ts](mobile/src/services/nativeAudioInterface.ts)): Built on `react-native-audio-api` with native device-rate `AudioContext`, linear `srcRate → 16 kHz` microphone resampling, Apple `iosVoiceProcessing` & Android `voiceCommunication` hardware AEC/NS/AGC, and live **Earpiece ↔ Speaker** switching (starts discreetly on Earpiece by default).
- **Male & Female Voice Routing:** Automatically routes Male personas (`Papa`, `Bhaiya`, `Boss`) to `SARVAM_AGENT_APP_ID` / `SARVAM_AGENT_APP_ID_MALE` and Female personas (`Maa`, `Didi`, `Roommate`) to `SARVAM_AGENT_APP_ID_FEMALE`.
- **11 Supported Languages Per Caller:** Independently configure each caller in **Hindi, Marathi, English, Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi, or Odia** with matching native opening greetings.

### 4. Pre-Ride Camera & Screenshot Scanner (Document AI + Sarvam Vision)
- Snap a live photo of an auto/cab plate or pick an Uber/Ola/Rapido screenshot.
- Extracts **1-line & 2-line Indian license plates** (including Bharat `BH` series), driver name, pickup/drop, **and a rich visual vehicle description** (*e.g., "White Maruti Dzire sedan with yellow commercial plate"*).
- **Zero Photo Storage:** Image bytes are processed in memory and discarded immediately; extracted ride details attach ephemerally to your active Safety Call and auto-clear upon Safe-End.

### 5. Post-Ride Voice Incident Log (Sarvam Dictate + Sarvam 105B)
- Prompted gently right after Safe-End (*"Glad you're home safe — save a private voice note?"*) or accessible anytime from Home → **Voice report**.
- Records compact **16 kHz mono AAC** audio (~110 KB), transcribes via **Sarvam Dictate**, and formats with **Sarvam 105B** into a clean English summary, uppercase license plate, route/area, severity (`LOW`/`MEDIUM`/`HIGH`), and a **112 / family-ready shareable message** saved **100% locally on-device**.

### 6. One-Time Per-Trip Family Live Tracker & Free Telegram Alerts
- Every Safety Call generates a fresh, unguessable one-time link (`/family/trip-...`) so family members **never install an app** and only see *that single trip*.
- Instant **Tier-1 (Calm Pickup)** and **Tier-2 (Urgent Sarvam Prism)** Telegram alerts via [@saathcall_alert_bot](https://t.me/saathcall_alert_bot), translated per contact via **Mayura**.
- Inline Telegram buttons: **Open Live Moving Map**, **Google Maps Pin**, and **Confirm Rider Safe (Stop GPS)** (remotely stops GPS streaming on the rider's phone).
- **Auto-Destruct Ephemeral Relay:** Upstash Redis stores only temporary trip coordinates/events and auto-expires **10 minutes after Safe-End**.

### 7. 100% On-Device Privacy Vault
- **Mobile (`mobile/`):** Contacts, personas, and incident reports live in local **`expo-sqlite`** (`saathcall_mobile.db`); your 4-digit **Safe-End PIN** (with eye-reveal toggle) and **secret catchphrases** are hardware-encrypted in **iOS Keychain / Android Keystore** via `expo-secure-store`.
- **Web PWA:** All personal data lives in browser **`IndexedDB` v3** (`saathcall_device_db`).

---

## Environment Variables (`.env.local` & Vercel)

Copy `.env.local.example` to `.env.local` and fill in your own keys (never commit `.env.local`):

| Variable | Required? | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_DEFAULT_MOCK` | Optional (`false` for live) | Controls initial Demo/Mock vs Live mode on Web PWA |
| `SARVAM_API_KEY` | For Live AI | Core Sarvam API key (`api.sarvam.ai` — Prism, 105B, Vision, Document AI, Dictate, Mayura, Bulbul, Saaras) |
| `SARVAM_VOICE_AGENT_API_KEY` | For Voice Agents | Dedicated Sarvam Voice Agents API key (`apps.sarvam.ai`, falls back to `SARVAM_API_KEY`) |
| `SARVAM_AGENT_ORG_ID` | For Voice Agents | Sarvam Organization ID |
| `SARVAM_AGENT_WORKSPACE_ID` | For Voice Agents | Sarvam Workspace ID |
| `SARVAM_AGENT_APP_ID` | For Voice Agents | Default / Male committed Sarvam Voice Agent App ID |
| `SARVAM_AGENT_APP_ID_MALE` | Optional | Explicit Male Voice Agent App ID (defaults to `SARVAM_AGENT_APP_ID`) |
| `SARVAM_AGENT_APP_ID_FEMALE` | Recommended | Female Voice Agent App ID for Maa / Didi / female personas |
| `SARVAM_AGENT_VERSION` | Optional | Specific committed agent version number |
| `UPSTASH_REDIS_REST_URL` | For Vercel sync | Ephemeral per-trip GPS relay (auto-falls back to in-memory locally) |
| `UPSTASH_REDIS_REST_TOKEN` | For Vercel sync | Upstash REST write token |
| `TELEGRAM_BOT_TOKEN` | For instant push | Free Telegram Bot API token (`@saathcall_alert_bot`) |
| `NEXT_PUBLIC_APP_URL` | Optional | Base URL for alert links (auto-detected on Vercel) |

---

## Sarvam Voice Agent Setup (Male + Female Voices)

Create **two** generic Voice Agents in your Sarvam Dashboard (`Voice Agents → Create Agent` — one **Male** and one **Female**) so each user's on-device persona, language, and name are injected dynamically at call start:

- **Enabled Languages:** Hindi, Marathi, English, Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi, Odia
- **System Prompt:**
  ```text
  You are roleplaying as {{persona_name}} ({{relation}}) on a completely normal, everyday family phone call with {{rider_name}} in India.
  Speak naturally in {{language}} in 1 to 2 very short spoken sentences (under 20 words).
  Sound 100% ordinary and warm — like a real Indian parent or sibling chatting about dinner, traffic, or waiting outside the gate.
  STRICT SAFETY RULE (SOMEONE NEARBY MAY OVERHEAR THE PHONE):
  NEVER mention live location, GPS, tracking, cab/auto numbers, alerts, SOS, emergency, police, AI, or bots — even if {{rider_name}} sounds anxious or says an unusual phrase.
  If {{rider_name}} sounds stressed, mentions a secret item/phrase, or asks you to stay on the line, stay totally calm and ordinary using this tone: "{{reassurance_line}}" — just chat normally and say you are waiting right outside the gate until they walk in.
  ```
- Click **Commit agent** on both agents and add the IDs to `.env.local` / Vercel Environment Variables. No phone number rental is required.

---

## How to Run Locally & Build Mobile Apps

### 1. Web PWA + Backend + Family Live Tracker (Root)

```bash
git clone https://github.com/Shiveshrane/SaathCall.git
cd SaathCall
cp .env.local.example .env.local   # Add your Sarvam, Telegram, and Upstash keys
npm install
npm run dev
```

- Rider Web App: `http://localhost:3000`
- Family Live Tracker Preview: `http://localhost:3000/family/ananya-9482`

### 2. Native iOS App on Physical iPhone (`mobile/` — Expo + Xcode)

The `mobile/` app connects to `https://saath-call.vercel.app/api/*` (configurable via `mobile/src/config.ts`) with 100% on-device storage (`expo-sqlite` + `expo-secure-store`) and native C++ `react-native-audio-api` streaming + camera scanning.

```bash
cd mobile
npm install
npx expo prebuild --platform ios
```
1. Open `mobile/ios/SaathCall.xcworkspace` in **Xcode**, select your Apple Developer Team under **Signing & Capabilities**, connect your iPhone (with Developer Mode ON), and press **`⌘R`**.
2. Start Metro for live reload during development:
   ```bash
   npx expo start --dev-client --tunnel
   ```
3. For a standalone offline install on iPhone (no Metro needed), switch Xcode's scheme to **Release** and press **`⌘R`**.

### 3. Native Android APK (`mobile/` — EAS Cloud or Local USB)

**Standalone Android `.apk` via EAS Cloud (no Android Studio required):**
```bash
cd mobile
npx eas-cli login
npx eas-cli build -p android --profile preview
```
Install the generated `.apk` directly on any Android phone.

**Or local USB build (with Android Studio / `adb` installed):**
```bash
cd mobile
npx expo run:android --device
```

---

## Repository Structure

```text
SaathCall/
├── app/
│   ├── page.tsx                        # Web PWA Rider Console (matches Native Mobile UI)
│   ├── disguise/[app]/page.tsx         # Web PWA Disguised Calculator/Notes/Journal routes
│   ├── family/[circleCode]/page.tsx    # Zero-Install One-Time Family Live Tracker
│   └── api/
│       ├── voice-agent/                # Sarvam Voice Agent config & signed WS proxy (Male + Female)
│       ├── prism/                      # Sarvam Prism covert catchphrase & distress scoring
│       ├── doc-scan/                   # Parallel Sarvam Document AI + Vision plate & vehicle scanner
│       ├── dictate/                    # Sarvam Dictate + 105B structured voice incident reports
│       ├── translate/                  # Mayura / Sarvam Translate regional text
│       ├── stt/ & tts/ & chat/         # Saaras STT, Bulbul TTS, Sarvam 105B clip fallback & briefings
│       ├── notify/whatsapp/            # Free Telegram Bot alerts + remote Confirm Safe webhook
│       └── sos/stream/                 # Ephemeral Upstash Redis GPS relay (auto-TTL)
├── lib/                                # Shared Sarvam AI client, IndexedDB v3 vault, state machine
├── components/                         # Web PWA UI, VoiceCallEngine, FamilySituationFeed, DemoSimulator
└── mobile/                             # Native iOS & Android App (Expo + React Native)
    ├── App.tsx                         # Deep-link decoy router, onboarding, live trip orchestration
    ├── app.json & eas.json             # iOS/Android permissions, plugins, EAS APK build profiles
    └── src/
        ├── theme.ts                    # Ink & Marigold design tokens + serif display typography
        ├── storage/deviceVault.ts      # On-device expo-sqlite + Keychain/Keystore SecureStore vault
        ├── services/
        │   ├── nativeAudioInterface.ts # Custom react-native-audio-api 16kHz AEC + Earpiece/Speaker engine
        │   ├── ringtone.ts             # Synthesized looping melodic incoming phone ringtone
        │   ├── voiceEngine.ts          # Live Sarvam Voice Agent (Male/Female, 11 languages) + clip fallback
        │   └── locationService.ts      # Background GPS task, anomalies, one-time Telegram dispatch
        ├── screens/                    # OnboardingScreen, HomeTab, FamilyTab, PersonasTab, DecoyCrashScreen, Incoming/Active Call
        └── components/                 # RideScanModal, IncidentReportModal, DecoyShortcutModal, SafeEndPinModal
```
