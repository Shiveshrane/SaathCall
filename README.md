# SaathCall

**SaathCall** is a mobile-first, privacy-first safety companion (installable Android PWA + Family Live Tracker) built for late-night cab/auto rides and solo commutes.

## Why SaathCall?

When someone feels unsafe in a cab, auto, or empty stretch, an obvious "SOS" app can escalate danger if glanced at, and a static fake call screen falls apart the moment they need to speak.

SaathCall solves this by combining **realistic decoy calls**, a **harmless disguise screen**, **silent catchphrase-triggered SOS**, and a **live family tracking link** — while keeping personal contacts, phone numbers, secret catchphrases, and PINs **strictly on the user's own device**.

## SaathCall vs. Built-in Phone SOS Button

| | Built-in Phone SOS | SaathCall |
| :--- | :--- | :--- |
| **When it works** | Reactive — only pulled *after* danger escalates | Preventive + reactive — deters a threat early via a live decoy family call |
| **Visibility to threat** | Loud siren, countdown, giant red Emergency screen | Completely covert — looks like a normal call or utility screen; only a 6px dim-green dot |
| **How you trigger it** | Pressing power button 5× rapidly (obvious if watched) | Speaking an innocent secret catchphrase naturally on a call |
| **If forced to hang up / cancel** | Alert stops immediately | Hanging up closes the call UI while live tracking keeps running until a 4-digit Safe-End PIN |
| **What family receives** | Static SMS/location link | Live moving map, breadcrumb trail, sudden-stop/deviation alerts & regional-language audio briefing |

## Core Features

- **1-Tap Decoy Calls (`Papa`, `Maa`, `Didi`):** Launch an instant dark-mode call screen or arm a natural incoming call ring after a random `1–10s` delay.
- **Disguise Mode:** Switches the app into a harmless *Network & Battery Diagnostics* screen. Tapping **Retry Signal** silently arms a random `1–10s` incoming decoy call with no visible countdown. Long-press the header for 2 seconds to exit.
- **Standby Ride Guard:** Dimmed fake lock screen with Screen Wake Lock and discreet covert trigger support.
- **Covert SOS Activation:** When triggered, the rider's phone never flashes red, plays a siren, or shows "SOS" — only a subtle **6px dim-green dot** next to the call timer confirms tracking is active.
- **Live Family Tracking (`/family/[code]`):** Family members open a private read-only URL to view a live OpenStreetMap + Leaflet moving pin, breadcrumb trail, speed/battery/anomaly indicators, and emergency quick actions (`Google Maps`, `Call 112`).
- **On-Device Privacy Database (`IndexedDB`):** All personal data — trusted family contacts, WhatsApp numbers, secret catchphrase, and 4-digit Safe-End PIN — is stored locally inside the mobile app's **IndexedDB** database (`saathcall_device_db`) and never uploaded to a central user database.

## Tech Stack

- **Frontend / PWA:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Android Web App Manifest + separate installable Disguised Shortcut Apps (`/disguise/calculator`, `/disguise/notes`, `/disguise/journal`)
- **Sarvam AI (4 Products):** `saaras:v4` (codemix STT), `sarvam-prism` (`/v2/systemone` covert catchphrase & distress brain), `sarvam-105b-conversations` (two-way Indic decoy persona + regional translation), and `bulbul:v4-flash` (decoy caller voice + regional family audio briefings)
- **On-Device Privacy Database:** Browser `IndexedDB` (`lib/localDb.ts`) with `localStorage` fallback — contacts, catchphrases, personas, and Safe-End PIN never leave the user's phone
- **Live Map & Instant Alerts:** Leaflet + OpenStreetMap + Nominatim street addresses, ephemeral Upstash Redis GPS relay (auto-expiring), and Telegram Bot instant alerts with interactive **Confirm Rider Safe** auto-stop button

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` for the Rider PWA and `http://localhost:3000/family/ananya-9482` for the Family Live Tracker.
