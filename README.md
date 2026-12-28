# SaathCall

**SaathCall** is a free, open-to-everyone, privacy-first **covert safety & social bailout companion** built across a **Native iOS & Android App** (`mobile/` — Expo React Native), an **Installable Web PWA**, and a **Zero-Install Family Live Tracker** (`https://saath-call.vercel.app`).

- **Live Web App & Backend:** https://saath-call.vercel.app
- **Family Live Tracker Example:** https://saath-call.vercel.app/family/ananya-9482
- **Telegram Alert Bot (100% Free):** [@saathcall_alert_bot](https://t.me/saathcall_alert_bot)
- **Hackathon Tracks:** `06 · Call Family More` & `Open Initiative / Open Track`

> **Credit Protection Notice:** Both the Web PWA and Mobile App include a toggle between **Demo / Mock Mode (0 credits)** and **Live Sarvam AI** (90-second cap for live Voice Agents, 8-turn cap for clip fallback) so judges and testers can explore safely before flipping into Live AI.

---

## Why SaathCall?

When someone feels unsafe in a late-night cab, auto, or empty stretch, an obvious red "SOS" app can escalate danger if glanced at — and a static fake call screen falls apart the moment they have to actually talk. And sometimes, you simply need a believable phone call to politely step out of an awkward gathering or social event (**Social Bailout Mode**).

SaathCall combines **sub-second live Indian-language decoy calls**, **separate Home Screen decoy crash triggers**, **silent catchphrase-triggered SOS**, **camera plate & vehicle scanning**, **post-ride voice incident reports**, and **one-time zero-install family live tracking links** — while keeping all personal data **100% on the user's own device** (`SQLite` + hardware `Keychain / Keystore` on mobile; `IndexedDB` on web).

| | Built-in Phone SOS | SaathCall |
| :--- | :--- | :--- |
| **When it helps** | Reactive — only pulled *after* danger escalates | Preventive + reactive — deters threats early via a live two-way decoy family call (plus zero-GPS **Bailout Mode** for introverts) |
| **Visibility to threat** | Loud siren, countdown, giant red Emergency screen | Completely covert — looks like an ordinary call; decoy caller **never** mentions GPS, tracking, or cab numbers if overheard; only a 6px dim-green dot confirms live tracking |
| **How you trigger it** | Pressing power button 5× rapidly (obvious if watched) | Tap a separate **Calculator / Journal / Notes** Home Screen icon → realistic OS crash → **Send Diagnostic** → random 3–10s delay → random family persona calls; or speak an innocent catchphrase naturally during a call |
| **If forced to hang up** | Alert stops immediately | Closing the call screen keeps live GPS streaming in the background until a 4-digit **Safe-End PIN** or Family **Confirm Safe** |
| **What family receives** | Static SMS link | Instant Telegram alert in each family member's native language with a **one-time per-trip map link**, vehicle plate + visual description, Sarvam Prism distress scores, inline **Confirm Rider Safe** button, and regional audio briefings |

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

### Sarvam AI Products Used (9 Live in App)

| Product | Model / SDK / Endpoint | Role in SaathCall |
| :--- | :--- | :--- |
| **Voice Agents** | `@sarvam/voice-agents-sdk` (`react-native` & `browser`) | Sub-second streaming two-way decoy phone calls with natural barge-in, **dual Male & Female voice agent routing**, dynamic `agent_variables`, and **all 11 Sarvam Indian languages** (zero phone number rental) |
| **Sarvam Vision** | `sarvam-vision-v1` (`/v2/chat/completions`) | Runs in parallel with Document AI to read angled 1-line & 2-line Indian cab/auto plates and generate rich visual vehicle descriptions (color, body style, yellow/white/EV plate, roof/stickers) |
| **Document AI** | `/doc-ai/v1/job/extract` & `/parse` | Structured OCR extraction from Uber/Ola/Rapido screenshots & auto/cab photos (original image is discarded immediately in memory) |
| **Sarvam Prism** | `sarvam-prism` (`/v2/systemone`) | Real-time covert catchphrase & distress detection running silently in the background on every user utterance |
| **Sarvam 105B** | `sarvam-105b-conversations` | Structures post-ride voice incident logs into clean English + uppercase license plates + routes/areas + 112 messages, and powers clip-fallback conversation & family briefings |
| **Token Factory** | `/v2/chat/completions` & `/v2/systemone` | Sovereign Indian GPU inference powering Sarvam 105B & Sarvam Prism |
| **Dictate** | `/v2/dictate` (`language_code: "auto"`, `style` + `output_rules`) | Hands-free post-ride voice incident dictation (English, Hinglish, Hindi, Marathi, regional) saved strictly on-device |
| **Mayura / Sarvam Translate** | `mayura:v1` (`modern-colloquial`) + `sarvam-translate:v1` (`/translate`) | Per-contact native-language Telegram alerts + Family Dashboard timeline & regional audio briefing translation |
| **Bulbul & Saaras** | `bulbul:v4-flash` & `saaras:v4` (`codemix`) | Regional spoken family briefings + clip-fallback speech-to-text & text-to-speech |

---

## Complete Feature List

### 1. Dual Call Modes & Sleek "Ink & Marigold" Native UI
- **Safety Call Mode:** Realistic two-way AI family call paired with live background GPS streaming, Sarvam Prism silent catchphrase monitoring, and instant one-time Telegram alerts.
- **Social Bailout Call Mode (for Introverts & Awkward Situations):** Polite, believable escape calls (`Boss`, `Roommate`, or custom callers) using **AI voice only — zero GPS tracking and zero Telegram alerts**.
- **Hero Call Studio & Scheduled Rings:** Pick a caller with one tap, hit **Call now**, or schedule an incoming ring in **`10 sec`**, **`30 sec`**, **`1 min`**, or **`Surprise`** (random 1–10s) so you can put your phone in your pocket and receive a natural ring.
- **Setup Readiness Checklist:** Automatically guides first-time users through linking a family member on Telegram, setting a personal Safe-End PIN, and adding catchphrases — then disappears once protected.

### 2. Separate Home Screen Decoy Icon Trigger (`Calculator` / `Journal` / `Notes`)
- **Normal SaathCall Launch:** Opening the SaathCall icon always opens the normal SaathCall app cleanly.
- **External Decoy Shortcut (`saathcall://decoy?app=Calculator|Journal|Notes`):** Place a separate **Calculator**, **Journal**, or **Notes** shortcut icon on your iPhone Home Screen (via a 15-second Apple Shortcut from the in-app setup sheet) or Android Home Screen.
- **Realistic Crash → Delayed Random Caller:** Tapping the decoy icon opens a realistic OS error dialog (**`"Calculator" Cannot Be Opened`** → **`Send Diagnostic`**). Tapping **Send Diagnostic** returns cleanly to Home, waits a **random 3–10 seconds**, and triggers an incoming Safety Call from a **randomly picked Safety persona** (never repeating the previous caller).

### 3. Live Two-Way Native Voice Across 11 Indian Languages & Dual Voice Genders
- **Custom Native Audio Engine** ([nativeAudioInterface.ts](file:///Users/shiveshrane/Desktop/SaathCall/mobile/src/services/nativeAudioInterface.ts)): Built on `react-native-audio-api@1.0.3` with native device-rate `AudioContext`, linear `srcRate → 16 kHz` microphone resampling, Apple `iosVoiceProcessing` & Android `voiceCommunication` hardware AEC/NS/AGC, and real **Earpiece ↔ Speaker** switching (starts discreetly on Earpiece by default).
- **Male & Female Voice Agent Routing:** Automatically routes Male personas (`Papa`, `Bhaiya`, `Boss`) to `SARVAM_AGENT_APP_ID` / `SARVAM_AGENT_APP_ID_MALE` and Female personas (`Maa`, `Didi`, `Roommate`) to `SARVAM_AGENT_APP_ID_FEMALE`.
- **11 Supported Languages Per Caller:** Configure each caller independently in **Hindi, Marathi, English, Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi, or Odia** — dynamically passing `initial_language_name`, `agent_variables.language`, and native-script opening greetings.
- **Overhearing Safety Guardrail:** Decoy caller prompts strictly forbid mentioning live location, GPS, cab numbers, tracking, alerts, or AI — keeping you safe even if someone sitting next to you overhears the call.

### 4. Pre-Ride Camera & Screenshot Scanner (Document AI + Sarvam Vision)
- Snap a live photo of an auto/cab plate with the native camera or pick an Uber/Ola/Rapido screenshot from Photos.
- Extracts **1-line & 2-line Indian license plates** (including Bharat `BH` series), driver name, pickup/drop, **and a rich visual vehicle description** (*e.g., "White Maruti Dzire sedan with yellow commercial plate"*).
- **Zero Photo Storage:** Image bytes are processed in memory and discarded immediately; extracted ride details attach ephemerally to your active Safety Call, appear in family Telegram alerts & the live map, and auto-clear the moment you enter your Safe-End PIN.

### 5. Post-Ride Voice Incident Log (Sarvam Dictate + Sarvam 105B)
- Prompted gently right after you confirm Safe-End (*"Glad you're home safe — save a private voice note?"*) or accessible anytime from Home → **Voice report**.
- Records compact **16 kHz mono AAC** audio (up to 28 seconds, ~110 KB), auto-detects English / Hinglish / regional speech via Sarvam Dictate, and extracts a clean English summary, formatted uppercase license plate, route/area/landmarks, severity (`LOW`/`MEDIUM`/`HIGH`), and a **112 / family-ready shareable message**.
- Stored **100% locally on-device** (`SQLite` on mobile, `IndexedDB` on web) — never uploaded to any database.

### 6. One-Time Per-Trip Family Live Tracker & Free Telegram Alerts
- Every real Safety Call generates a fresh, unguessable one-time link (`/family/trip-...`) so family members **never install an app** and only see *that single trip*.
- Instant **Tier-1 (Calm Pickup)** and **Tier-2 (Urgent Sarvam Prism)** Telegram push alerts via [@saathcall_alert_bot](https://t.me/saathcall_alert_bot), auto-translated into each contact's preferred Indian language via **Mayura**.
- Inline Telegram buttons: **Open Live Moving Map**, **Google Maps Pin**, and **Confirm Rider Safe** (remotely stops GPS streaming on the rider's phone).
- Live map shows moving GPS breadcrumb trail, speed/sudden-stop/highway anomalies, vehicle plate & visual details, Sarvam Prism confidence meters, and **Listen in Regional Language** (`Bulbul v4 Flash`).
- **Auto-Destruct Ephemeral Relay:** Upstash Redis stores only temporary trip coordinates/events and auto-expires 10 minutes after Safe-End.

### 7. 100% On-Device Privacy Vault
- **Mobile (`mobile/`):** Contacts, personas, and incident reports live in local **`expo-sqlite`** (`saathcall_mobile.db`); your 4-digit **Safe-End PIN** (with eye-reveal toggle in Vault) and **secret catchphrases** are hardware-encrypted in **iOS Keychain / Android Keystore** via `expo-secure-store`.
- **Web PWA:** All personal data lives in browser **`IndexedDB` v3** (`saathcall_device_db`).
- **Instant Safe-End PIN Close:** Entering the 4th correct digit stops GPS synchronously and closes immediately without waiting on network latency.

---

## Environment Variables (`.env.local` & Vercel)

| Variable | Required? | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_DEFAULT_MOCK` | Recommended (`true`) | Defaults initial state to 0-credit Demo/Mock mode |
| `SARVAM_API_KEY` | For Live AI | Core Sarvam API key (`api.sarvam.ai` — Prism, 105B, Vision, Document AI, Dictate, Mayura, Bulbul, Saaras) |
| `SARVAM_VOICE_AGENT_API_KEY` | For Voice Agents | Dedicated Sarvam Voice Agents API key (`apps.sarvam.ai`, falls back to `SARVAM_API_KEY`) |
| `SARVAM_AGENT_ORG_ID` | For Voice Agents | Sarvam Organization ID |
| `SARVAM_AGENT_WORKSPACE_ID` | For Voice Agents | Sarvam Workspace ID |
| `SARVAM_AGENT_APP_ID` | For Voice Agents | Default / Male committed Sarvam Voice Agent App ID |
| `SARVAM_AGENT_APP_ID_MALE` | Optional | Explicit Male Voice Agent App ID (defaults to `SARVAM_AGENT_APP_ID`) |
| `SARVAM_AGENT_APP_ID_FEMALE` | Recommended | Female Voice Agent App ID for Maa / Didi / female personas (falls back to `SARVAM_AGENT_APP_ID`) |
| `SARVAM_AGENT_VERSION` | Optional | Specific committed agent version number |
| `UPSTASH_REDIS_REST_URL` | For Vercel sync | Ephemeral per-trip GPS relay (auto-falls back to memory locally) |
| `UPSTASH_REDIS_REST_TOKEN` | For Vercel sync | Upstash REST write token |
| `TELEGRAM_BOT_TOKEN` | For instant push | Free Telegram Bot API token (`@saathcall_alert_bot`) |
| `NEXT_PUBLIC_APP_URL` | Optional | Base URL for alert links (auto-detected on Vercel) |

---

## Sarvam Voice Agent Setup (Male + Female Voices, 2 Minutes)

Create **two** generic Voice Agents in your Sarvam Dashboard (`Voice Agents → Create Agent` — one with a **Male Bulbul voice** and one with a **Female Bulbul voice**) so every user can inject their own on-device persona, language, and name dynamically at call start:

- **Enabled Languages:** Hindi, Marathi, English (and any of Sarvam's 11 supported languages: Gujarati, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi, Odia)
- **System Prompt:**
  ```text
  You are roleplaying as {{persona_name}} ({{relation}}) on a completely normal, everyday family phone call with {{rider_name}} in India.
  Speak naturally in {{language}} in 1 to 2 very short spoken sentences (under 20 words).
  Sound 100% ordinary and warm — like a real Indian parent or sibling chatting about dinner, traffic, or waiting outside the gate.
  STRICT SAFETY RULE (SOMEONE NEARBY MAY OVERHEAR THE PHONE):
  NEVER mention live location, GPS, tracking, cab/auto numbers, alerts, SOS, emergency, police, AI, or bots — even if {{rider_name}} sounds anxious or says an unusual phrase.
  If {{rider_name}} sounds stressed, mentions a secret item/phrase, or asks you to stay on the line, stay totally calm and ordinary using this tone: "{{reassurance_line}}" — just chat normally and say you are waiting right outside the gate until they walk in.
  ```
- Click **Commit agent** on both agents, then add `SARVAM_AGENT_ORG_ID`, `SARVAM_AGENT_WORKSPACE_ID`, `SARVAM_AGENT_APP_ID` (Male), `SARVAM_AGENT_APP_ID_FEMALE` (Female), and `SARVAM_VOICE_AGENT_API_KEY` to Vercel Environment Variables. No phone number rental is required.

---

## Running Locally & Building Mobile Apps

### 1. Web PWA + Shared Backend + Family Tracker (Root)

```bash
npm install
npm run dev
```

Open `http://localhost:3000` for the Rider PWA and `http://localhost:3000/family/ananya-9482` for the Family Live Tracker.

### 2. Native iOS App on Physical iPhone (`mobile/` — Expo + Xcode)

The `mobile/` app talks directly to your Vercel backend (`https://saath-call.vercel.app/api/*`) with 100% on-device storage (`expo-sqlite` + `expo-secure-store`) and full native C++ `react-native-audio-api` streaming + native camera (`expo-image-picker`).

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
3. To carry SaathCall standalone on your iPhone without USB/Metro, switch Xcode's scheme from **Debug** to **Release** and press **`⌘R`** once.

### 3. Native Android APK (`mobile/` — EAS Cloud or Local USB)

**Standalone Android `.apk` via free EAS Cloud (no Android Studio required):**
```bash
cd mobile
npx eas-cli login
npx eas-cli build -p android --profile preview
```
Scan the QR code when the build finishes to install the standalone `.apk` directly on any Android phone.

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
│   ├── page.tsx                        # Web PWA Rider Console
│   ├── disguise/[app]/page.tsx         # Web PWA Disguised Calculator/Notes/Journal routes
│   ├── family/[circleCode]/page.tsx    # Zero-Install One-Time Family Live Tracker
│   └── api/
│       ├── voice-agent/                # Locked Sarvam Voice Agent config & signed WS proxy (Male + Female)
│       ├── prism/                      # Sarvam Prism covert catchphrase & distress scoring
│       ├── doc-scan/                   # Parallel Sarvam Document AI + Vision plate & vehicle scanner
│       ├── dictate/                    # Sarvam Dictate + 105B structured voice incident reports
│       ├── translate/                  # Mayura / Sarvam Translate regional text
│       ├── stt/ & tts/ & chat/         # Saaras STT, Bulbul TTS, Sarvam 105B clip fallback & briefings
│       ├── notify/whatsapp/            # Free Telegram Bot alerts + remote Confirm Safe webhook
│       └── sos/stream/                 # Ephemeral Upstash Redis GPS relay (auto-TTL)
├── lib/                                # Shared Sarvam AI client, IndexedDB v3 vault, state machine
├── components/                         # Web PWA UI, VoiceCallEngine, FamilySituationFeed, DemoSimulator
└── mobile/                             # Native iOS & Android App (Expo SDK 58 + React Native)
    ├── App.tsx                         # Deep-link decoy router, live trip orchestration, floating dock
    ├── app.json & eas.json             # iOS/Android permissions, plugins, EAS APK build profiles
    └── src/
        ├── theme.ts                    # Ink & Marigold design tokens + serif display typography
        ├── storage/deviceVault.ts      # On-device expo-sqlite + Keychain/Keystore SecureStore vault
        ├── services/
        │   ├── nativeAudioInterface.ts # Custom react-native-audio-api 16kHz AEC + Earpiece/Speaker engine
        │   ├── voiceEngine.ts          # Hybrid Voice Agent (Male/Female, 11 languages) + clip/mock engine
        │   └── locationService.ts      # Background GPS task, anomalies, one-time Telegram dispatch
        ├── screens/                    # HomeTab, FamilyTab (Vault), PersonasTab (Callers), DecoyCrashScreen, Incoming/Active Call
        └── components/                 # RideScanModal, IncidentReportModal, DecoyShortcutModal, SafeEndPinModal
```
