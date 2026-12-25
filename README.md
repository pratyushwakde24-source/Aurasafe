# AuraSafe — Discreet AI Safety Guardian & Escape Companion

![Mode: Zero-Key Mock + Optional Gemini](https://img.shields.io/badge/AI_Mode-Mock_Ready_%7C_Gemini_Optional-f43f5e)
![Realtime: SSE + REST Beacons](https://img.shields.io/badge/Realtime-SSE_Sync-22d3ee)
![Simulation Only](https://img.shields.io/badge/Dispatch-Simulation_Only-8b5cf6)

We've all been there — walking back from the library at night, sitting in an uncomfortable rideshare, or realizing a first date feels off — wishing for a quiet, believable way out. Panic buttons escalate confrontation, fake-call apps play robotic loops anyone can spot, and emergency calls can't give your friends live context. **AuraSafe** is a calm, discreet personal safety companion that rings your phone with a dynamic AI persona who listens and responds to what you say, camouflages itself behind a working calculator, listens for your private code phrase, and streams live GPS, battery, and transcript context to trusted guardians.

---

## Architecture

```mermaid
flowchart LR
  subgraph Phone["Phone Companion (/app)"]
    AR[Aura Ring & Quick Actions]
    EC[Escape Call · Web Speech API]
    SC[Stealth Calculator · Notes Skin]
    AG[Ambient Code-Phrase Listener]
  end

  subgraph Server["Express + Vite Server (server.ts)"]
    API[REST API /api/session/*]
    SM[Session State Machine]
    AI[AI Abstraction: Gemini helium | Mock Trees]
    SSE[SSE Broadcast Hub]
    DB[(Persistent Store · .data/aurasafe-db.json)]
  end

  subgraph Guardian["Guardian Dashboard (/guardian/:code)"]
    MAP[Leaflet Dark Map · Breadcrumb Trail]
    TR[Live Sentiment Transcript]
    TL[Alert Timeline & SOS Overlay]
    EV[Evidence Vault · SHA-256]
  end

  Phone -->|POST beacons / transcript / SOS| API
  EC -->|POST /api/dialogue| AI
  API --> SM --> DB
  API --> SSE
  SSE -->|Realtime EventSource| Guardian
```

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Frontend | React 19, TypeScript, Tailwind CSS v4, Framer Motion, lucide-react |
| Map | Leaflet with CARTO Dark Matter free tiles (no API key required) |
| Voice | Browser Web Speech API (`speechSynthesis` + `SpeechRecognition`) + Web Audio API ringtone/SOS cues |
| Backend | Express + Vite dev/static server (`server.ts`) with Server-Sent Events (SSE) |
| AI | `@google/genai` (`gemini-helium` via Interactions API) with automatic deterministic mock dialogue-tree fallback |
| Validation & Tests | Zod + Vitest |
| Persistence | Local JSON datastore (`.data/aurasafe-db.json`) mirroring the Prisma relational schema entities |

---

## Quickstart

```bash
npm install
npm run seed      # seeds 3 trusted contacts + past session AUR429 with Evidence Vault item
npm run dev       # starts server on http://localhost:3000 in deterministic mock mode
```

Run tests and production build:

```bash
npm test          # Vitest suite (dialogue trees, sentiment, state machine, redaction, persistence)
npm run build     # Production build
```

Optional `.env` variables (see `.env.example`):
- `GEMINI_API_KEY` — optional; when present and `DEMO_MODE` is not `mock`, upgrades escape-call replies and incident summaries to live Gemini (`gemini-helium`).
- `DEMO_MODE=mock` — forces deterministic offline mock mode.

---

## 3-Minute Demo Script

1. **Landing Hero (`/`)** — Explore the live embedded iPhone companion beside the dusk campus hero and open the full companion via **Launch App**.
2. **Phone Home (`/app`)** — Notice the animated Aura Ring and your 6-character session code. Tap **Dashboard** to open `/guardian/[code]` in a second tab side by side.
3. **Escape Call** — Tap **Escape Call**, pick **Maya** (or Mom / Alex), and tap **Ring my phone now**. Hear the Web Audio ringtone, tap **Answer**, and use the **tap-to-speak chips** (works with zero microphone permission!). Watch live transcript lines stream immediately into the Guardian tab.
4. **Ambient Code Phrase** — Return to home and tap **Test phrase** to simulate `"I forgot my umbrella"` triggering a silent SOS and red vignette overlay on the Guardian tab.
5. **Stealth Camouflage** — Tap **Stealth Mode** (or triple-tap the Aura Ring). Do real arithmetic (`7 × 6 = 42`), toggle the **Notes** skin, **hold `=` for 2 seconds** for silent SOS, then type **`7373`** to return to AuraSafe.
6. **Guardian War Room** — Watch the dark Leaflet trail advance along Riverside Campus, click **Contact Authorities (Simulation)** to preview the scripted emergency dispatch packet, then click **Mark Resolved & Save Evidence**.
7. **Evidence Vault (`/vault`)** — Inspect the seeded session `AUR429` and your newly resolved session: toggle **Show redacted**, inspect the severity score and reasoning, check the **SHA-256 tamper-evidence hash**, and click **Export JSON**.

---

## Accessibility

Toggle directly inside **Phone Companion → Settings**:
- **High-Contrast Mode**: pure `#000` canvas, `#fff` ink, crisp visible outlines and borders.
- **Dyslexia-Friendly Font**: switches UI typography to Atkinson Hyperlegible with expanded letter and word spacing.
- **Larger Text Scale**: scales root typography up for effortless readability at night.
- **Reduced Motion**: respects system `prefers-reduced-motion` via CSS and Framer Motion `MotionConfig`.

---

## Safety, Privacy & Simulation Disclosure

- **Simulation Only**: AuraSafe never places real phone calls, SMS messages, or emergency dispatches. Every dispatch button displays clear simulation labeling and logs events locally.
- **Privacy First**: When running in mock mode, zero user audio or text leaves your machine. When Gemini is enabled, server-side calls use `store: false`.
- **Real-World Deployment Roadmap**: Replace the simulated beacon/dispatch transport with Twilio Programmable Voice/SMS, native iOS/Android background geolocation and hardware-button SOS triggers, encrypted blob storage for audio captures, and on-device wake-phrase detection.
