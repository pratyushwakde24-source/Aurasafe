export type SessionStatus =
  | 'IDLE'
  | 'ACTIVE'
  | 'CHECK_IN_DUE'
  | 'SOS'
  | 'ESCALATED'
  | 'RESOLVED';

export type PersonaId = 'maya' | 'linda' | 'alex';

export type SpeakerRole = 'USER' | 'AI' | 'AMBIENT';

export type Sentiment = 'CALM' | 'UNEASY' | 'DISTRESSED';

export type SafetyEventType =
  | 'CODE_PHRASE'
  | 'SOS_TRIGGER'
  | 'CHECKIN_MISSED'
  | 'STEALTH_ACTIVATED'
  | 'GUARDIAN_NOTIFIED'
  | 'ESCALATION'
  | 'SESSION_STARTED'
  | 'SESSION_RESOLVED'
  | 'CHECKIN_ARMED'
  | 'CHECKIN_DISMISSED'
  | 'CALL_STARTED'
  | 'CALL_ENDED';

export interface TrustedContact {
  id: string;
  name: string;
  relation: string;
  avatarColor: string;
  avatarUrl?: string;
}

export interface GuardianSession {
  id: string;
  code: string;
  status: SessionStatus;
  persona: PersonaId;
  stealthMode: boolean;
  codePhrase: string;
  activeViewers: Array<{ id: string; name: string; color: string; joinedAt: string }>;
  createdAt: string;
  endedAt: string | null;
}

export interface LocationBeacon {
  id: string;
  sessionId: string;
  lat: number;
  lon: number;
  accuracy: number;
  batteryPct: number;
  landmark?: string;
  createdAt: string;
}

export interface TranscriptEvent {
  id: string;
  sessionId: string;
  speaker: SpeakerRole;
  persona?: PersonaId;
  text: string;
  sentiment: Sentiment;
  createdAt: string;
}

export interface SafetyEvent {
  id: string;
  sessionId: string;
  type: SafetyEventType;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface EvidenceItem {
  id: string;
  sessionId: string;
  sessionCode: string;
  audioDurationSec: number;
  transcript: string;
  aiSummary: string;
  redactedSummary: string;
  severityScore: number;
  severityReason: string;
  sha256Hash: string;
  provider: 'gemini' | 'mock';
  hasAudioBlob?: boolean;
  createdAt: string;
}

export interface SessionSnapshot {
  session: GuardianSession;
  beacons: LocationBeacon[];
  transcripts: TranscriptEvent[];
  events: SafetyEvent[];
  evidence: EvidenceItem[];
  contacts: TrustedContact[];
}

export interface DialogueHistoryItem {
  speaker: 'USER' | 'AI';
  text: string;
}

export interface DialogueResult {
  line: string;
  emotionalTone: 'warm' | 'urgent' | 'protective' | 'reassuring' | 'calm';
  shouldEscalate: boolean;
  nodeId: string;
  provider: 'gemini' | 'mock';
  quickReplies: string[];
  arcStage: number;
}

export interface PersonaConfig {
  id: PersonaId;
  name: string;
  relation: string;
  tagline: string;
  phoneLabel: string;
  avatarUrl: string;
  accentColor: string;
  voicePitch: number;
  voiceRate: number;
  systemPrompt: string;
}

export interface AccessibilityPrefs {
  highContrast: boolean;
  dyslexiaFont: boolean;
  largerText: boolean;
  reducedMotion: boolean;
}
