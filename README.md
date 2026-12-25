# AuraSafe — Stealth AI Safety Guardian, Ambient Threat Detector & Autonomous Escape Companion

> **Your safety, quietly supported.**

![Mode: Zero-Key Mock + Optional Gemini](https://img.shields.io/badge/AI_Mode-Mock_Ready_%7C_Gemini_3.5_Flash_Lite-f43f5e)
![Realtime: SSE + REST Beacons](https://img.shields.io/badge/Realtime-SSE_Sync-22d3ee)
![Simulation Only](https://img.shields.io/badge/Dispatch-Simulation_Only-8b5cf6)

Personal safety situations can make openly asking for help difficult. Panic buttons escalate confrontation, fake-call apps play robotic loops anyone can spot, and emergency calls can't give trusted friends live context. **AuraSafe** is a calm, discreet personal safety companion that rings your phone with a dynamic AI persona who responds in real time, camouflages itself behind a working calculator and Notes disguise, listens for your private code phrase, streams live telemetry and transcripts to trusted guardians, and archives privacy-aware, SHA-256-verified incident records.

---

## Key Features

- **Live Gemini AI Escape Calls (`gemini-3.5-flash-lite`):** Three distinct personas (**Maya**, **Linda**, and **Alex**) with structured JSON validation, configurable 15-second request timeout (`GEMINI_TIMEOUT_MS`), abort handling, and automatic deterministic mock fallback.
- **Stealth Calculator & Notes Disguise:** Functional calculator (`7 × 6 = 42`), realistic iOS-style Notes skin, long-press `=` silent SOS trigger, and discreet PIN unlock (`7373`).
- **Ambient Code-Phrase Detection:** Browser Speech Recognition integration (with tap-to-speak and **Test** simulation fallback when no microphone is available) to detect your custom phrase (default: `"I forgot my umbrella"`).
- **Simulated Silent SOS:** Dimmed low-visibility alert screen displaying an explicit **`SIMULATION ONLY`** label, two-step cancel confirmation, and strict backend state-transition protection (including `RESOLVED` session guardrails and SOS event deduplication).
- **Connected Guardian Dashboard (`/guardian/:code`):** Real-time Server-Sent Events (SSE) hub displaying live location telemetry on a dark Leaflet map, active caller attribution per transcript line, safety event log, `RESOLVED` state display, and simulated dispatch preview.
- **Evidence Vault (`/vault`):** Post-session incident summaries (Gemini or deterministic mock), severity rating (`1–10`), **Full** ↔ **Redacted** toggle (masking names, landmarks, and phone numbers across summary, sidebar, transcript, and JSON export without mutating original records), and **SHA-256** tamper-evidence hashes.
- **Accessibility Controls:** High-contrast mode, dyslexia-friendly font (Atkinson Hyperlegible), larger text scale, and **Reduced Motion** toggle (synced with `html.a11y-reduced-motion` and Framer Motion `<MotionConfig>`).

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
    SM[Session State Machine & SOS Dedup]
    AI[AI Abstraction: Gemini 3.5 Flash Lite | Mock Trees]
    SSE[SSE Broadcast Hub]
    DB[(Local JSON Store · .data/aurasafe-db.json)]
  end

  subgraph Guardian["Guardian Dashboard (/guardian/:code)"]
    MAP[Leaflet Dark Map · Breadcrumb Trail]
    TR[Live Sentiment Transcript]
    TL[Alert Timeline & SOS Overlay]
    EV[Evidence Vault · Redaction · SHA-256]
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
| Map | Leaflet with CARTO Dark Matter tiles (no mapping API key required) |
| Voice | Browser Web Speech API (`speechSynthesis` + `SpeechRecognition`) + Web Audio API ringtone/SOS cues |
| Backend | Express + Vite dev/static server (`server.ts`) with Server-Sent Events (SSE) |
| AI | `@google/genai` (`gemini-3.5-flash-lite` via Interactions API) with 15 s timeout, abort handling, and automatic deterministic mock fallback |
| Validation & Tests | Zod + Vitest |
| Persistence & Integrity | Local JSON datastore (`.data/aurasafe-db.json`) + SHA-256 hashing (Node `crypto` / Web Crypto API) |

---

## Installation & Local Development

```bash
npm install
# Note: if npm reports an optional esbuild peer conflict with Vite 8, use:
# npm install --legacy-peer-deps

npm run seed      # seeds 3 trusted contacts + resolved archive AUR429
npm run dev       # starts Express + Vite server at http://localhost:3000
```

Available commands:

```bash
npm run dev       # Start dev server (http://localhost:3000)
npm run build     # Build production bundle
npm run start     # Start server
npm run seed      # Reset & seed local JSON demo database
npm run lint      # TypeScript type check (tsc --noEmit)
npm test          # Run Vitest regression suite (17/17 tests)
```

---

## Environment Variables & Gemini API Setup

AuraSafe works **out of the box with zero API keys** in deterministic mock mode. To enable live Gemini dialogue and incident summaries, copy `.env.example` to `.env` and add your key:

```env
GEMINI_API_KEY=your_gemini_api_key_here
```

| Variable | Purpose | Required |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Preferred server-side key for live Gemini (`gemini-3.5-flash-lite`) escape-call replies and incident summaries. | Optional (auto-falls back to mock) |
| `GOOGLE_API_KEY` | Fallback key read by `server/ai-server.ts` if `GEMINI_API_KEY` is unset. | Optional |
| `DEMO_MODE` | Set to `mock` to force deterministic offline mock mode even when a key is present. Omit/leave blank to auto-detect. | Optional |
| `GEMINI_TIMEOUT_MS` | Override the default `15000` ms per-request Gemini timeout. | Optional |
| `PORT` | Server port (defaults to `3000`). | Optional |
| `NODE_ENV` | Set to `production` to serve `dist/` instead of Vite dev middleware. | Optional |
| `DISABLE_HMR` | Set to `true` to disable Vite HMR and file watching. | Optional |

### Mock Mode vs Live Gemini Mode
- **Mock mode:** Runs automatically when no API key is configured, or whenever `DEMO_MODE=mock` is set. All dialogue, sentiment, summaries, and redaction work locally with zero external API calls.
- **Live Gemini mode:** Activates automatically when `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) is present and `DEMO_MODE` is not `mock`. Any network error, invalid key, or request timeout cleanly falls back to the mock dialogue tree or mock summary generator.

---

## Verification Status

- `npm run lint` (`tsc --noEmit`): **0 errors**
- `npm test` (Vitest): **17/17 passing** (dialogue engine, sentiment & code phrase, state machine & `RESOLVED` guardrails, SOS deduplication, per-line persona attribution, redaction & redacted JSON export, `/favicon.ico`, timer cleanup guards, simulation label, and Reduced Motion)
- Live browser revalidation verified across `/`, `/app`, `/guardian/[code]`, and `/vault` on desktop (`1440×900`) and mobile (`390×844`) viewports.

---

## Safety, Privacy & Simulation Disclosure

- **Simulation Only:** AuraSafe never places real phone calls, SMS messages, or emergency dispatches. Every alert and dispatch control is clearly labeled as a simulation.
- **Privacy First:** In mock mode, zero audio or text leaves your machine. When Gemini is enabled, server-side calls use `store: false`. Never commit `.env` or expose API keys.
- **No External Emergency Credentials Required:** No Twilio, SMS, calling, mapping, or emergency-service credentials are required for this simulated hackathon version.
