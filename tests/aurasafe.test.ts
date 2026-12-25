import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { createApp } from '../server';
import { nextLineMock } from '../src/lib/ai/dialogue';
import { classifySentiment, containsCodePhrase } from '../src/lib/ai/sentiment';
import { redactSensitiveText } from '../src/lib/ai/summarize';
import { buildExportEvidencePayload } from '../src/pages/EvidenceVaultPage';
import {
  canTransition,
  deriveSafetyTier,
  generateJoinCode,
  transitionStatus,
} from '../src/lib/state-machine';
import {
  addBeacon,
  addTranscript,
  createSession,
  getSnapshotByCode,
  resetAndSeedDb,
  updateSessionStatus,
} from '../server/db';
import type { EvidenceItem } from '../src/lib/types';

describe('AuraSafe Dialogue Engine', () => {
  it('matches distress keywords with highest priority over mild keywords', () => {
    const res = nextLineMock('maya', [], 'I am walking past the library and someone is following me');
    expect(res.nodeId).toBe('maya_distress');
    expect(res.shouldEscalate).toBe(true);
    expect(res.emotionalTone).toBe('urgent');
  });

  it('returns silence fallback when user stays quiet', () => {
    const res = nextLineMock('linda', [], '', { isSilence: true });
    expect(res.nodeId).toBe('linda_silence_fallback');
    expect(res.line.toLowerCase()).toContain('still with me');
  });

  it('reaches "coming to get you" arc within 5 exchanges for all personas', () => {
    for (const persona of ['maya', 'linda', 'alex'] as const) {
      const history: Array<{ speaker: 'USER' | 'AI'; text: string }> = [];
      let reachedPickup = false;
      for (let turn = 0; turn < 5; turn++) {
        const reply = nextLineMock(persona, history, 'just moving along the block');
        history.push({ speaker: 'USER', text: 'just moving along the block' });
        history.push({ speaker: 'AI', text: reply.line });
        if (reply.line.toLowerCase().includes('coming to get you')) {
          reachedPickup = true;
          break;
        }
      }
      expect(reachedPickup).toBe(true);
    }
  });
});

describe('Sentiment & Code Phrase Classifier', () => {
  it('classifies distress phrases as DISTRESSED', () => {
    expect(classifySentiment('Help, leave me alone, stop following me!').sentiment).toBe('DISTRESSED');
    expect(classifySentiment('Call 911 I am not safe').sentiment).toBe('DISTRESSED');
  });

  it('classifies uneasy phrases as UNEASY', () => {
    expect(classifySentiment('This rideshare feels sketchy and weird').sentiment).toBe('UNEASY');
  });

  it('classifies calm arrivals as CALM', () => {
    expect(classifySentiment('I am home safe inside the lobby').sentiment).toBe('CALM');
  });

  it('matches custom code phrases case-insensitively', () => {
    expect(containsCodePhrase('Oh wait, I forgot my umbrella!', 'i forgot my umbrella')).toBe(true);
    expect(containsCodePhrase('Just grabbing coffee', 'i forgot my umbrella')).toBe(false);
  });
});

describe('Session State Machine', () => {
  it('permits valid lifecycle transitions', () => {
    expect(canTransition('IDLE', 'ACTIVE')).toBe(true);
    expect(canTransition('ACTIVE', 'CHECK_IN_DUE')).toBe(true);
    expect(canTransition('CHECK_IN_DUE', 'SOS')).toBe(true);
    expect(canTransition('SOS', 'ESCALATED')).toBe(true);
    expect(canTransition('ESCALATED', 'RESOLVED')).toBe(true);
  });

  it('rejects invalid transitions loudly', () => {
    expect(() => transitionStatus('IDLE', 'RESOLVED')).toThrow(/Invalid session status transition/);
    expect(() => transitionStatus('IDLE', 'ESCALATED')).toThrow(/Invalid session status transition/);
    expect(() => transitionStatus('ACTIVE', 'ESCALATED')).toThrow(/Invalid session status transition/);
  });

  it('generates unique 6-character join codes', () => {
    const codes = new Set<string>();
    for (let i = 0; i < 60; i++) {
      codes.add(generateJoinCode(codes));
    }
    expect(codes.size).toBe(60);
    for (const c of codes) {
      expect(c).toMatch(/^[A-Z0-9]{6}$/);
    }
  });
});

describe('Redaction Engine', () => {
  it('masks fixture names and campus locations', () => {
    const input = 'Maya met Alex outside Riverside Library near West Parking Garage.';
    const output = redactSensitiveText(input);
    expect(output).not.toContain('Maya');
    expect(output).not.toContain('Alex');
    expect(output).not.toContain('Riverside Library');
    expect(output).not.toContain('West Parking Garage');
    expect(output).toContain('[REDACTED NAME]');
    expect(output).toContain('[REDACTED LOCATION]');
  });
});

describe('Session Persistence Smoke Flow', () => {
  beforeEach(() => {
    resetAndSeedDb();
  });

  it('creates session, streams beacon, logs transcript, triggers SOS, and resolves', () => {
    const created = createSession({ persona: 'maya', codePhrase: 'I forgot my umbrella' });
    expect(created.session.code).toHaveLength(6);
    expect(created.session.status).toBe('ACTIVE');

    const beacon = addBeacon(created.session.code, {
      lat: 37.8712,
      lon: -122.2588,
      batteryPct: 79,
      landmark: 'Main Quad Walkway',
    });
    expect(beacon.landmark).toBe('Main Quad Walkway');

    addTranscript(created.session.code, {
      speaker: 'USER',
      text: 'Someone is behind me',
      sentiment: 'DISTRESSED',
    });

    const sosSession = updateSessionStatus(created.session.code, 'SOS');
    expect(sosSession.status).toBe('SOS');

    const resolved = updateSessionStatus(created.session.code, 'RESOLVED');
    expect(resolved.status).toBe('RESOLVED');

    const snap = getSnapshotByCode(created.session.code);
    expect(snap?.beacons.length).toBeGreaterThanOrEqual(2);
    expect(snap?.transcripts.length).toBe(1);
  });
});

describe('QA Stabilization Regressions', () => {
  beforeEach(() => {
    resetAndSeedDb();
  });

  it('derives SAFE tier for RESOLVED sessions even with distressed transcripts', () => {
    expect(deriveSafetyTier('RESOLVED', true, true)).toBe('SAFE');
    expect(canTransition('RESOLVED', 'SOS')).toBe(false);
    expect(canTransition('RESOLVED', 'ESCALATED')).toBe(false);
  });

  it('redacts all required landmarks, names, and phone numbers', () => {
    const input =
      'Maya, Linda, and Alex passed Lower Plaza Gate, Corner Market Awning, Bus Stop Shelter, Riverside Library South Entrance, and West Parking Garage. Call 555-234-5678.';
    const output = redactSensitiveText(input);
    for (const forbidden of [
      'Maya',
      'Linda',
      'Alex',
      'Lower Plaza Gate',
      'Corner Market Awning',
      'Bus Stop Shelter',
      'Riverside Library South Entrance',
      'West Parking Garage',
      '555-234-5678',
    ]) {
      expect(output).not.toContain(forbidden);
    }
    expect(output).toContain('[REDACTED NAME]');
    expect(output).toContain('[REDACTED LOCATION]');
    expect(output).toContain('[REDACTED PHONE]');
  });

  it('exports redacted JSON without mutating the original evidence item', () => {
    const original: EvidenceItem = {
      id: 'evd_test',
      sessionId: 'sess_test',
      sessionCode: 'TST999',
      audioDurationSec: 45,
      transcript: '[21:00:00] AI: Maya spotted someone near Bus Stop Shelter and Corner Market Awning.',
      aiSummary: 'Linda waited near Lower Plaza Gate while Alex drove past.',
      redactedSummary: 'Linda waited near Lower Plaza Gate while Alex drove past.',
      severityScore: 8,
      severityReason: 'Distress reported near Corner Market Awning.',
      sha256Hash: 'abc123',
      provider: 'gemini',
      createdAt: new Date().toISOString(),
    };

    const redactedExport = buildExportEvidencePayload(original, 'redacted');
    expect(redactedExport.exportedMode).toBe('redacted');
    expect(redactedExport.aiSummary).not.toContain('Linda');
    expect(redactedExport.aiSummary).not.toContain('Alex');
    expect(redactedExport.aiSummary).not.toContain('Lower Plaza Gate');
    expect(redactedExport.transcript).not.toContain('Maya');
    expect(redactedExport.transcript).not.toContain('Bus Stop Shelter');
    expect(redactedExport.transcript).not.toContain('Corner Market Awning');
    expect(redactedExport.severityReason).not.toContain('Corner Market Awning');

    // Original remains untouched
    expect(original.aiSummary).toContain('Lower Plaza Gate');
    expect(original.transcript).toContain('Bus Stop Shelter');

    const fullExport = buildExportEvidencePayload(original, 'full');
    expect(fullExport.exportedMode).toBe('full');
    expect(fullExport.aiSummary).toContain('Lower Plaza Gate');
    expect(fullExport.transcript).toContain('Bus Stop Shelter');
  });

  it('enforces RESOLVED guardrails, persona attribution, SOS deduplication, and favicon over HTTP', async () => {
    const app = createApp();
    const srv = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => srv.once('listening', resolve));
    const addr = srv.address() as { port: number };
    const base = `http://127.0.0.1:${addr.port}`;

    try {
      // Favicon serves 200 SVG (no 404)
      const fav = await fetch(`${base}/favicon.ico`);
      expect(fav.status).toBe(200);
      expect(fav.headers.get('content-type')).toContain('image/svg+xml');

      // Create fresh session with Maya
      const created = await fetch(`${base}/api/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ persona: 'maya', codePhrase: 'I forgot my umbrella' }),
      }).then((r) => r.json());
      const code = created.session.code as string;

      // AI line attributed to Maya
      await fetch(`${base}/api/session/${code}/transcript`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speaker: 'AI', persona: 'maya', text: 'Hey, Maya here!' }),
      });

      // Switch session persona to Linda and send Linda AI line
      await fetch(`${base}/api/session/${code}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ persona: 'linda' }),
      });
      await fetch(`${base}/api/session/${code}/transcript`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speaker: 'AI', persona: 'linda', text: 'Mom on the line.' }),
      });

      const afterSwitch = await fetch(`${base}/api/session/${code}`).then((r) => r.json());
      const aiLines = afterSwitch.transcripts.filter((t: { speaker: string }) => t.speaker === 'AI');
      expect(aiLines[0].persona).toBe('maya');
      expect(aiLines[1].persona).toBe('linda');

      // Distress keyword triggers exactly one SOS_TRIGGER
      await fetch(`${base}/api/session/${code}/transcript`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ speaker: 'USER', text: 'Help, someone is following me!' }),
      });
      // Rapid follow-up SOS call is deduplicated
      const dupSos = await fetch(`${base}/api/session/${code}/sos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'ai_escalation' }),
      }).then((r) => r.json());
      expect(dupSos.deduplicated).toBe(true);

      const afterSos = await fetch(`${base}/api/session/${code}`).then((r) => r.json());
      const sosEvents = afterSos.events.filter((e: { type: string }) => e.type === 'SOS_TRIGGER');
      expect(sosEvents.length).toBe(1);

      // Resolve session, then verify RESOLVED -> SOS and RESOLVED -> ESCALATED are rejected (409)
      await fetch(`${base}/api/session/${code}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: 'Safe now' }),
      });

      const sosAfterResolve = await fetch(`${base}/api/session/${code}/sos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'manual_button' }),
      });
      expect(sosAfterResolve.status).toBe(409);

      const escAfterResolve = await fetch(`${base}/api/session/${code}/escalate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: 'Should be rejected' }),
      });
      expect(escAfterResolve.status).toBe(409);

      // A legitimate new session can still be created and triggered
      const fresh = await fetch(`${base}/api/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ persona: 'alex' }),
      }).then((r) => r.json());
      const freshSos = await fetch(`${base}/api/session/${fresh.session.code}/sos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'manual_button' }),
      });
      expect(freshSos.status).toBe(200);
    } finally {
      srv.close();
    }
  });

  it('includes silence timer active guard, simulation label, and reduced motion preference', () => {
    const escapeSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/phone/EscapeCallView.tsx'),
      'utf-8'
    );
    expect(escapeSrc).toContain('callActiveRef.current = false');
    expect(escapeSrc).toContain('clearSilenceTimer()');

    const phoneSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/phone/PhoneCompanion.tsx'),
      'utf-8'
    );
    expect(phoneSrc).toContain('Simulation only');
    expect(phoneSrc).toContain('Reduced motion');
    expect(phoneSrc).toContain('toggleReducedMotion');

    const cssSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf-8');
    expect(cssSrc).toContain('html.a11y-reduced-motion');
  });
});
