import { describe, it, expect, beforeEach } from 'vitest';
import { nextLineMock } from '../src/lib/ai/dialogue';
import { classifySentiment, containsCodePhrase } from '../src/lib/ai/sentiment';
import { redactSensitiveText } from '../src/lib/ai/summarize';
import {
  canTransition,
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
