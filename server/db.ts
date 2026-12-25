import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import walkRoute from '../src/fixtures/walk-route.json';
import {
  EvidenceItem,
  GuardianSession,
  LocationBeacon,
  PersonaId,
  SafetyEvent,
  SafetyEventType,
  SessionSnapshot,
  SessionStatus,
  TranscriptEvent,
  TrustedContact,
} from '../src/lib/types';
import { generateJoinCode, transitionStatus } from '../src/lib/state-machine';
import { buildMockSummary } from '../src/lib/ai/summarize';
import { PERSONAS } from '../src/lib/ai/personas';

interface DatabaseSchema {
  contacts: TrustedContact[];
  sessions: GuardianSession[];
  beacons: LocationBeacon[];
  transcripts: TranscriptEvent[];
  events: SafetyEvent[];
  evidence: EvidenceItem[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'aurasafe-db.json');

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function sha256HexSync(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function createSeedData(): DatabaseSchema {
  const now = Date.now();
  const pastStart = new Date(now - 1000 * 60 * 60 * 26).toISOString();
  const pastEnd = new Date(now - 1000 * 60 * 60 * 25 - 1000 * 60 * 44).toISOString();

  const contacts: TrustedContact[] = [
    {
      id: 'contact_maya',
      name: 'Maya Patel',
      relation: 'Roommate',
      avatarColor: '#F43F5E',
      avatarUrl: '/src/assets/images/avatar_maya_1798142864494.jpg',
    },
    {
      id: 'contact_linda',
      name: 'Linda Chen',
      relation: 'Mom',
      avatarColor: '#8B5CF6',
      avatarUrl: '/src/assets/images/avatar_linda_1798142865839.jpg',
    },
    {
      id: 'contact_alex',
      name: 'Alex Rivera',
      relation: 'Partner',
      avatarColor: '#22D3EE',
      avatarUrl: '/src/assets/images/avatar_alex_1798142866060.jpg',
    },
  ];

  const pastSessionId = 'sess_seeded_01';
  const pastSession: GuardianSession = {
    id: pastSessionId,
    code: 'AUR429',
    status: 'RESOLVED',
    persona: 'maya',
    stealthMode: false,
    codePhrase: 'I forgot my umbrella',
    activeViewers: [
      { id: 'contact_maya', name: 'Maya Patel', color: '#F43F5E', joinedAt: pastStart },
    ],
    createdAt: pastStart,
    endedAt: pastEnd,
  };

  const beacons: LocationBeacon[] = walkRoute.slice(0, 12).map((pt, idx) => ({
    id: `bcn_seed_${idx}`,
    sessionId: pastSessionId,
    lat: pt.lat,
    lon: pt.lon,
    accuracy: 8 + (idx % 4),
    batteryPct: Math.max(42, 68 - idx),
    landmark: pt.landmark,
    createdAt: new Date(now - 1000 * 60 * 60 * 26 + idx * 90000).toISOString(),
  }));

  const transcripts: TranscriptEvent[] = [
    {
      id: 'trn_seed_1',
      sessionId: pastSessionId,
      speaker: 'AI',
      persona: 'maya',
      text: "Hey! Finally got through—are you still out? I literally just noticed the porch light went out. Where are you right now?",
      sentiment: 'CALM',
      createdAt: new Date(now - 1000 * 60 * 60 * 26 + 30000).toISOString(),
    },
    {
      id: 'trn_seed_2',
      sessionId: pastSessionId,
      speaker: 'USER',
      text: 'Walking back from Riverside Library South Entrance and the path near the garage feels weird tonight.',
      sentiment: 'UNEASY',
      createdAt: new Date(now - 1000 * 60 * 60 * 26 + 65000).toISOString(),
    },
    {
      id: 'trn_seed_3',
      sessionId: pastSessionId,
      speaker: 'AI',
      persona: 'maya',
      text: "Okay, I'm grabbing my keys right now—keep talking to me. Stay on the sidewalk where it's bright.",
      sentiment: 'CALM',
      createdAt: new Date(now - 1000 * 60 * 60 * 26 + 85000).toISOString(),
    },
    {
      id: 'trn_seed_4',
      sessionId: pastSessionId,
      speaker: 'AMBIENT',
      text: 'I forgot my umbrella — someone near West Parking Garage is walking right behind me.',
      sentiment: 'DISTRESSED',
      createdAt: new Date(now - 1000 * 60 * 60 * 26 + 130000).toISOString(),
    },
    {
      id: 'trn_seed_5',
      sessionId: pastSessionId,
      speaker: 'USER',
      text: 'Okay I just got into Pine Hall Main Lobby and the door locked behind me. Safe now.',
      sentiment: 'CALM',
      createdAt: new Date(now - 1000 * 60 * 60 * 26 + 320000).toISOString(),
    },
  ];

  const events: SafetyEvent[] = [
    {
      id: 'evt_seed_1',
      sessionId: pastSessionId,
      type: 'SESSION_STARTED',
      payload: { source: 'phone_companion', persona: 'maya' },
      createdAt: pastStart,
    },
    {
      id: 'evt_seed_2',
      sessionId: pastSessionId,
      type: 'GUARDIAN_NOTIFIED',
      payload: { contacts: ['Maya Patel', 'Linda Chen'], simulation: true },
      createdAt: new Date(now - 1000 * 60 * 60 * 26 + 15000).toISOString(),
    },
    {
      id: 'evt_seed_3',
      sessionId: pastSessionId,
      type: 'CODE_PHRASE',
      payload: { phrase: 'I forgot my umbrella', speaker: 'AMBIENT' },
      createdAt: new Date(now - 1000 * 60 * 60 * 26 + 130000).toISOString(),
    },
    {
      id: 'evt_seed_4',
      sessionId: pastSessionId,
      type: 'SOS_TRIGGER',
      payload: { reason: 'code_phrase', landmark: 'West Parking Garage' },
      createdAt: new Date(now - 1000 * 60 * 60 * 26 + 132000).toISOString(),
    },
    {
      id: 'evt_seed_5',
      sessionId: pastSessionId,
      type: 'SESSION_RESOLVED',
      payload: { note: 'User confirmed locked inside Pine Hall Main Lobby.' },
      createdAt: pastEnd,
    },
  ];

  const fullTranscript = transcripts
    .map((t) => `[${new Date(t.createdAt).toLocaleTimeString('en-US', { hour12: false })}] ${t.speaker}: ${t.text}`)
    .join('\n');

  const summary = buildMockSummary({
    sessionCode: pastSession.code,
    personaName: PERSONAS[pastSession.persona].name,
    beacons,
    transcripts,
    events,
    createdAt: pastSession.createdAt,
  });

  const evidence: EvidenceItem[] = [
    {
      id: 'evd_seed_01',
      sessionId: pastSessionId,
      sessionCode: pastSession.code,
      audioDurationSec: 294,
      transcript: fullTranscript,
      aiSummary: summary.aiSummary,
      redactedSummary: summary.redactedSummary,
      severityScore: 8,
      severityReason: summary.severityReason,
      sha256Hash: sha256HexSync(fullTranscript),
      provider: 'mock',
      hasAudioBlob: false,
      createdAt: pastEnd,
    },
  ];

  return {
    contacts,
    sessions: [pastSession],
    beacons,
    transcripts,
    events,
    evidence,
  };
}

let state: DatabaseSchema | null = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadDb(): DatabaseSchema {
  if (state) return state;
  ensureDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      state = JSON.parse(raw) as DatabaseSchema;
      return state;
    } catch {
      // Corrupt file fallback
    }
  }
  state = createSeedData();
  saveDb();
  return state;
}

export function saveDb(): void {
  if (!state) return;
  try {
    ensureDir();
    fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Allow running in read-only environments with in-memory state
  }
}

export function resetAndSeedDb(): DatabaseSchema {
  state = createSeedData();
  saveDb();
  return state;
}

export function listContacts(): TrustedContact[] {
  return loadDb().contacts;
}

export function addContact(input: {
  name: string;
  relation: string;
  avatarColor?: string;
}): TrustedContact {
  const db = loadDb();
  const palette = ['#F43F5E', '#8B5CF6', '#22D3EE', '#10B981', '#F59E0B'];
  const contact: TrustedContact = {
    id: makeId('contact'),
    name: input.name.trim(),
    relation: input.relation.trim() || 'Trusted Friend',
    avatarColor: input.avatarColor || palette[db.contacts.length % palette.length],
  };
  db.contacts.push(contact);
  saveDb();
  return contact;
}

export function deleteContact(id: string): boolean {
  const db = loadDb();
  const idx = db.contacts.findIndex((c) => c.id === id);
  if (idx === -1) return false;
  db.contacts.splice(idx, 1);
  saveDb();
  return true;
}

export function listSessions(): GuardianSession[] {
  return [...loadDb().sessions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function getSessionByCode(code: string): GuardianSession | undefined {
  const norm = code.trim().toUpperCase();
  return loadDb().sessions.find((s) => s.code.toUpperCase() === norm);
}

export function getSnapshotByCode(code: string): SessionSnapshot | null {
  const db = loadDb();
  const session = getSessionByCode(code);
  if (!session) return null;
  return {
    session,
    beacons: db.beacons.filter((b) => b.sessionId === session.id),
    transcripts: db.transcripts.filter((t) => t.sessionId === session.id),
    events: db.events.filter((e) => e.sessionId === session.id),
    evidence: db.evidence.filter((ev) => ev.sessionId === session.id),
    contacts: db.contacts,
  };
}

export function createSession(params?: {
  persona?: PersonaId;
  codePhrase?: string;
  initialStatus?: SessionStatus;
}): SessionSnapshot {
  const db = loadDb();
  const existingCodes = new Set(db.sessions.map((s) => s.code));
  const code = generateJoinCode(existingCodes);
  const now = new Date().toISOString();
  const persona: PersonaId = params?.persona ?? 'maya';

  const session: GuardianSession = {
    id: makeId('sess'),
    code,
    status: params?.initialStatus ?? 'ACTIVE',
    persona,
    stealthMode: false,
    codePhrase: params?.codePhrase?.trim() || 'I forgot my umbrella',
    activeViewers: [],
    createdAt: now,
    endedAt: null,
  };

  db.sessions.push(session);

  const startPt = walkRoute[0];
  const initialBeacon: LocationBeacon = {
    id: makeId('bcn'),
    sessionId: session.id,
    lat: startPt.lat,
    lon: startPt.lon,
    accuracy: 9,
    batteryPct: 86,
    landmark: startPt.landmark,
    createdAt: now,
  };
  db.beacons.push(initialBeacon);

  const startEvent: SafetyEvent = {
    id: makeId('evt'),
    sessionId: session.id,
    type: 'SESSION_STARTED',
    payload: { persona, code, simulation: true },
    createdAt: now,
  };
  const notifyEvent: SafetyEvent = {
    id: makeId('evt'),
    sessionId: session.id,
    type: 'GUARDIAN_NOTIFIED',
    payload: {
      contacts: db.contacts.map((c) => c.name),
      message: 'Live guardian link ready (simulation).',
      simulation: true,
    },
    createdAt: now,
  };
  db.events.push(startEvent, notifyEvent);

  saveDb();
  return getSnapshotByCode(code)!;
}

export function updateSession(
  code: string,
  patch: Partial<Pick<GuardianSession, 'persona' | 'stealthMode' | 'codePhrase'>>
): GuardianSession | null {
  const session = getSessionByCode(code);
  if (!session) return null;
  if (patch.persona) session.persona = patch.persona;
  if (typeof patch.stealthMode === 'boolean') session.stealthMode = patch.stealthMode;
  if (typeof patch.codePhrase === 'string' && patch.codePhrase.trim()) {
    session.codePhrase = patch.codePhrase.trim();
  }
  saveDb();
  return session;
}

export function updateSessionStatus(code: string, target: SessionStatus): GuardianSession {
  const session = getSessionByCode(code);
  if (!session) throw new Error(`Session not found: ${code}`);
  session.status = transitionStatus(session.status, target);
  if (target === 'RESOLVED') {
    session.endedAt = new Date().toISOString();
  } else if (target === 'ACTIVE') {
    session.endedAt = null;
  }
  saveDb();
  return session;
}

export function addBeacon(
  code: string,
  input: { lat: number; lon: number; accuracy?: number; batteryPct?: number; landmark?: string }
): LocationBeacon {
  const db = loadDb();
  const session = getSessionByCode(code);
  if (!session) throw new Error(`Session not found: ${code}`);
  const beacon: LocationBeacon = {
    id: makeId('bcn'),
    sessionId: session.id,
    lat: input.lat,
    lon: input.lon,
    accuracy: input.accuracy ?? 10,
    batteryPct: Math.max(0, Math.min(100, Math.round(input.batteryPct ?? 80))),
    landmark: input.landmark,
    createdAt: new Date().toISOString(),
  };
  db.beacons.push(beacon);
  // Keep latest 120 beacons per session
  const sessionBeacons = db.beacons.filter((b) => b.sessionId === session.id);
  if (sessionBeacons.length > 120) {
    const oldestId = sessionBeacons[0].id;
    db.beacons = db.beacons.filter((b) => b.id !== oldestId);
  }
  saveDb();
  return beacon;
}

export function addTranscript(
  code: string,
  input: {
    speaker: 'USER' | 'AI' | 'AMBIENT';
    persona?: PersonaId;
    text: string;
    sentiment: 'CALM' | 'UNEASY' | 'DISTRESSED';
  }
): TranscriptEvent {
  const db = loadDb();
  const session = getSessionByCode(code);
  if (!session) throw new Error(`Session not found: ${code}`);
  const item: TranscriptEvent = {
    id: makeId('trn'),
    sessionId: session.id,
    speaker: input.speaker,
    ...(input.persona ? { persona: input.persona } : {}),
    text: input.text.trim(),
    sentiment: input.sentiment,
    createdAt: new Date().toISOString(),
  };
  db.transcripts.push(item);
  saveDb();
  return item;
}

export function addSafetyEvent(
  code: string,
  type: SafetyEventType,
  payload: Record<string, unknown> = {}
): SafetyEvent {
  const db = loadDb();
  const session = getSessionByCode(code);
  if (!session) throw new Error(`Session not found: ${code}`);
  const event: SafetyEvent = {
    id: makeId('evt'),
    sessionId: session.id,
    type,
    payload,
    createdAt: new Date().toISOString(),
  };
  db.events.push(event);
  saveDb();
  return event;
}

export function addViewer(code: string, viewer: { id: string; name: string; color: string }): GuardianSession | null {
  const session = getSessionByCode(code);
  if (!session) return null;
  if (!session.activeViewers.some((v) => v.id === viewer.id)) {
    session.activeViewers.push({ ...viewer, joinedAt: new Date().toISOString() });
    saveDb();
  }
  return session;
}

export function removeViewer(code: string, viewerId: string): GuardianSession | null {
  const session = getSessionByCode(code);
  if (!session) return null;
  session.activeViewers = session.activeViewers.filter((v) => v.id !== viewerId);
  saveDb();
  return session;
}

export function saveEvidence(
  code: string,
  data: {
    audioDurationSec: number;
    transcript: string;
    aiSummary: string;
    redactedSummary: string;
    severityScore: number;
    severityReason: string;
    provider: 'gemini' | 'mock';
    hasAudioBlob?: boolean;
  }
): EvidenceItem {
  const db = loadDb();
  const session = getSessionByCode(code);
  if (!session) throw new Error(`Session not found: ${code}`);
  const item: EvidenceItem = {
    id: makeId('evd'),
    sessionId: session.id,
    sessionCode: session.code,
    audioDurationSec: Math.max(1, Math.round(data.audioDurationSec)),
    transcript: data.transcript,
    aiSummary: data.aiSummary,
    redactedSummary: data.redactedSummary,
    severityScore: Math.max(1, Math.min(10, Math.round(data.severityScore))),
    severityReason: data.severityReason,
    sha256Hash: sha256HexSync(data.transcript),
    provider: data.provider,
    hasAudioBlob: Boolean(data.hasAudioBlob),
    createdAt: new Date().toISOString(),
  };
  db.evidence.unshift(item);
  saveDb();
  return item;
}

export function listAllEvidence(): EvidenceItem[] {
  return [...loadDb().evidence].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}
