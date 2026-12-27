# SaathCall

**SaathCall** is a mobile-first, privacy-first covert safety companion (installable Android PWA + disguised home-screen shortcut apps + Family Live Tracker) built for late-night cab/auto rides and solo commutes in India.

- **Live Demo:** https://saath-call.vercel.app
- **Family Live Tracker Example:** https://saath-call.vercel.app/family/ananya-9482
- **Hackathon Tracks:** `06 · Call Family More` & `Open Initiative / Open Track`

> **Credit Protection Notice:** The public Vercel deployment defaults to **Mock AI Mode (0 credits)** so anyone can test the full UX freely. Flip the 1-tap toggle on the Home screen to switch into **Live Sarvam AI** (90-second cap for live Voice Agents, 8-turn cap for clip fallback).

---

## Why SaathCall?

When someone feels unsafe in a cab, auto, or empty stretch, an obvious "SOS" app can escalate danger if glanced at, and a static fake call screen falls apart the moment they have to talk.

SaathCall combines **realistic live Indic decoy calls**, **disguised outside-app home-screen shortcuts**, **silent catchphrase-triggered SOS**, and a **live family tracking dashboard** — while keeping personal contacts, phone numbers, Telegram IDs, secret catchphrases, and Safe-End PINs **strictly on the rider's own device** (`IndexedDB`).

| | Built-in Phone SOS | SaathCall |
| :--- | :--- | :--- |
| **When it works** | Reactive — only pulled *after* danger escalates | Preventive + reactive — deters threats early via a live decoy family call |
| **Visibility to threat** | Loud siren, countdown, giant red Emergency screen | Completely covert — looks like a normal call or utility app; only a 6px dim-green dot |
| **How you trigger it** | Pressing power button 5× rapidly (obvious if watched) | Speaking an innocent secret catchphrase naturally on a call (or disguised Retry shortcut) |
| **If forced to hang up** | Alert stops immediately | Closing the call UI keeps live GPS running until a 4-digit Safe-End PIN or Family Confirm Safe |
| **What family receives** | Static SMS/location link | Instant Telegram alert with inline **Confirm Safe** button, live moving map, anomaly alerts & regional audio briefing |

---

## Architecture (9 Sarvam AI Products + 0-Credit Live Tracking)

```mermaid
flowchart LR
    A["Rider Android PWA (IndexedDB v3 Vault)"] -->|"Pre-Ride Photo"| DOC["Sarvam Document AI (/doc-ai/v1)"]
    DOC -->|"Ephemeral Vehicle & Driver"| A
    A -->|"Disguise Shortcut / Call Pickup"| B["FakeCallScreen + VoiceCallEngine"]
    B -->|"Signed WS URL Handshake"| C["Vercel API /api/voice-agent/*"]
    C -->|"X-API-Key (server-only)"| D["Sarvam Voice Agents (Samvaad)"]
    D <-->|"Sub-second Audio Stream (wss://)"| B
    B -.->|"Clip Fallback"| E["Saaras v4 STT + Sarvam 105B + Bulbul v4 Flash"]
    B -->|"Every user utterance"| F["Sarvam Prism (/v2/systemone via Token Factory)"]
    F -->|"Catchphrase / Distress"| M["Mayura / Sarvam Translate (/translate)"]
    M -->|"Per-contact Native Language"| G["Tier-1 & Tier-2 Telegram Bot Alerts"]
    A -->|"Real Phone GPS (every 4s)"| H["Upstash Redis Ephemeral Relay (Auto-TTL)"]
    H -->|"3s Polling"| I["Family Live Dashboard (/family/[code])"]
    I -->|"Timeline & Audio Briefing"| J["Mayura Translate + Bulbul v4 Flash TTS"]
    A -->|"Post-Ride Voice Note"| DIC["Sarvam Dictate (/v2/dictate)"]
    DIC -->|"112-Ready Report (On-Device Only)"| A
```

### Sarvam AI Products Used (9 Live in App)

| Product | Model / SDK / Endpoint | Role in SaathCall |
| :--- | :--- | :--- |
| **Voice Agents** | `@sarvam/voice-agents-sdk/browser` | Sub-second streaming two-way decoy phone call with natural barge-in & dynamic `agent_variables` (zero phone number rental) |
| **Sarvam Prism** | `sarvam-prism` (`/v2/systemone`) | Real-time covert catchphrase & distress detection via Decisions API (`noul` + `score`) |
| **Sarvam 105B** | `sarvam-105b-conversations` | Fallback two-way Indic decoy persona dialogue & conversational reasoning |
| **Token Factory** | `/v2/chat/completions` & `/v2/systemone` | Sovereign Indian GPU inference API powering Sarvam 105B & Sarvam Prism |
| **Bulbul** | `bulbul:v4-flash` | Natural Indian-language decoy caller voice + Family Dashboard regional spoken briefings |
| **Saaras** | `saaras:v4` (`mode: "codemix"`) | Codemix Hinglish/Indic speech-to-text transcription in clip fallback mode |
| **Mayura / Sarvam Translate** | `mayura:v1` (`modern-colloquial`) + `sarvam-translate:v1` (`/translate`) | Per-contact native-language Telegram SOS alerts + Family Dashboard timeline & audio briefing translation |
| **Document AI** | Sarvam Vision (`/doc-ai/v1/job/extract` & `parse`) | 1-tap pre-ride Uber/Ola screenshot or auto-plate scan extracting vehicle plate & driver with zero manual typing (image discarded immediately) |
| **Dictate** | `dictate-v1` (`/v2/dictate` with `style` + `output_rules`) | Hands-free post-ride Hinglish/regional voice incident notes formatted into structured 112-ready reports stored strictly on-device in IndexedDB |

---

## Key Features

- **Disguised Outside-App Shortcuts:** Separate installable PWA routes (`/disguise/calculator`, `/disguise/notes`, `/disguise/journal`) with unique icons and toggleable **Fail-to-Open Retry Confirmation** cover.
- **1-Tap Decoy Calls (`Papa`, `Maa`, `Didi`, Custom Personas):** Instant active call or random `1–10s` incoming ring with synthesized ringtone, vibration, `HD` badge, and realistic ear-level vs Speaker volume control.
- **Covert UX Rule:** Rider screens never flash red, play sirens, or display "SOS" / "AI" — only a subtle **6px dim-green dot** next to the call timer confirms active tracking.
- **One-Time Per-Session Tracking Links (Zero-Install Family Access):** Every live call generates a brand-new, unguessable one-time link (`/family/trip-...`) sent via Telegram so family members never install an app, only see *that* single trip's GPS/transcripts/Prism scores, and the link auto-deletes 10 minutes after Safe-End.
- **100% Free & Open to Everyone:** Built as a free public-safety companion using Telegram Bot API push alerts (`@saathcall_alert_bot`) with zero subscription paywalls and 100% on-device privacy (`IndexedDB` v3).
- **100% On-Device Privacy (`IndexedDB`):** Family contacts, phone numbers, Telegram Chat IDs, catchphrases, personas, voice incident logs, and Safe-End PIN stay inside `saathcall_device_db` on the rider's phone. Upstash Redis holds only ephemeral per-trip GPS coordinates with automatic expiration.
- **Instant Telegram Alerts + Remote Safe-End:** Tier-1 calm pickup alert + Tier-2 urgent Sarvam Prism alert via `@saathcall_alert_bot` with inline buttons (**Open Live Moving Map**, **Google Maps Pin**, **Confirm Rider Safe** — remotely stops the rider's phone GPS).
- **Judge Demo Simulator:** Collapsible drawer on both Rider Home and `/family/[code]` with 1-click **Simulate Catchphrase + Moving Cab** and **Trigger Sudden Stop Anomaly** at 0 credits.

---

## Environment Variables (`.env.local` & Vercel)

| Variable | Required? | Purpose |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_DEFAULT_MOCK` | Recommended (`true`) | Defaults app to 0-credit Mock Mode on Vercel |
| `SARVAM_API_KEY` | For Live AI | Server-side Sarvam API key (never exposed to browser) |
| `SARVAM_AGENT_ORG_ID` | For Voice Agents | Sarvam Organization ID for live WebSocket agent |
| `SARVAM_AGENT_WORKSPACE_ID` | For Voice Agents | Sarvam Workspace ID for live WebSocket agent |
| `SARVAM_AGENT_APP_ID` | For Voice Agents | Sarvam Base Voice Agent App ID |
| `SARVAM_AGENT_VERSION` | Optional | Specific committed agent version number |
| `UPSTASH_REDIS_REST_URL` | For Vercel sync | Ephemeral GPS relay (auto-falls back to memory locally) |
| `UPSTASH_REDIS_REST_TOKEN` | For Vercel sync | Upstash REST write token |
| `TELEGRAM_BOT_TOKEN` | For instant push | Free Telegram Bot API token (`@saathcall_alert_bot`) |
| `NEXT_PUBLIC_APP_URL` | Optional | Base URL for alert links (auto-detected on Vercel) |

---

## One-Time Sarvam Base Agent Setup (2 Minutes)

Create **one** generic Voice Agent in your Sarvam Dashboard (`Voice Agents -> Create Agent`) so every user can inject their own on-device name & persona dynamically at call start:

- **Suggested Languages:** Hindi, English (add Marathi, Tamil, Telugu, Kannada as desired)
- **System Prompt:**
  ```text
  You are roleplaying as {{persona_name}} ({{relation}}) on a completely normal, everyday family phone call with {{rider_name}} in India.
  Reply warmly in 1 to 2 very short spoken sentences (under 20 words).
  Sound 100% ordinary and natural — like a real Indian parent or sibling chatting about dinner, traffic, or waiting outside the gate.
  STRICT SAFETY RULE (SOMEONE NEARBY MAY OVERHEAR THE PHONE):
  NEVER mention live location, GPS, tracking, cab/auto numbers, alerts, SOS, emergency, police, AI, or bots — even if {{rider_name}} sounds anxious or says an unusual phrase.
  If {{rider_name}} sounds stressed, mentions a secret item/phrase, or asks you to stay on the line, stay totally calm and ordinary using this tone: "{{reassurance_line}}" — just chat normally and say you are waiting right outside the gate until they walk in.
  ```
- Copy `org_id`, `workspace_id`, and `app_id` from the **Agents SDK** page into Vercel Environment Variables (`SARVAM_AGENT_ORG_ID`, `SARVAM_AGENT_WORKSPACE_ID`, `SARVAM_AGENT_APP_ID`). No phone number rental is required.

---

## 2–3 Minute Hackathon Demo Video Script

1. **0:00–0:25 (The Problem):** Late-night cab scenario — why obvious red SOS screens escalate risk and static fake calls fail when you have to talk.
2. **0:25–0:55 (Disguised Outside-App Shortcut):** Open the disguised **Calculator** shortcut on Android → *Fail to open* → **Retry** → **Retry** → incoming realistic call from **Papa**.
3. **0:55–1:40 (Live Sarvam Voice Agent + Covert Prism):** Accept call (GPS starts instantly + Tier-1 Telegram alert arrives). Have a natural Hinglish conversation powered by **Sarvam Voice Agents** (sub-second latency + barge-in). Speak the secret catchphrase (*"blue file bag mein hai"*). Show **no red screen / no alarm** — only the subtle 6px green dot, calm deterrence voice, and **Tier-2 Urgent Telegram SOS** powered by **Sarvam Prism**.
4. **1:40–2:20 (Family Live Dashboard):** Open `/family/[code]` on laptop — show live moving Leaflet map, breadcrumb trail, **Sarvam Prism Analysis** confidence bars, **Sudden Stop Anomaly**, and **Listen in Regional Language** (`Sarvam 105B` + `Bulbul v4 Flash`).
5. **2:20–2:45 (Privacy & Safe-End):** Show **IndexedDB** privacy (zero PII in Upstash Redis), hang up call (tracking stays live), and confirm safe via **4-digit Safe-End PIN** or Telegram's **Confirm Rider Safe** button (10-min auto-delete TTL).

---

## Running Locally

### Web PWA + Shared Backend + Family Tracker (Root)

```bash
npm install
npm run dev
```

Open `http://localhost:3000` for the Rider PWA and `http://localhost:3000/family/ananya-9482` for the Family Live Tracker.

### Native Mobile App (`mobile/` — Expo React Native)

The `mobile/` app reuses your live Vercel API (`https://saath-call.vercel.app/api/*`) with **100% on-device storage** (`expo-sqlite` + hardware-encrypted `expo-secure-store`).

**Test instantly on iPhone (Expo Go — no Xcode needed):**
```bash
cd mobile
npm install
npx expo start
```
Scan the QR code in the **Expo Go** app on your iPhone. *(Supports Mock 0-credit mode, live `expo-audio` Sarvam clip loop, Safety + Social Bailout calls, Calculator disguise, real GPS, and one-time Telegram links.)*

**Build full native Android Dev APK (free EAS Cloud — no Android Studio needed):**
```bash
cd mobile
npx eas-cli build -p android --profile development
```
Install the `.apk` on Android to unlock **`@sarvam/voice-agents-sdk/react-native`** sub-second streaming and disguised background GPS.
