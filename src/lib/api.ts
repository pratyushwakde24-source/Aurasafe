import {
  DialogueHistoryItem,
  DialogueResult,
  EvidenceItem,
  GuardianSession,
  LocationBeacon,
  PersonaId,
  SafetyEvent,
  SafetyEventType,
  SessionSnapshot,
  TranscriptEvent,
  TrustedContact,
} from './types';

async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(errBody.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getConfig: () =>
    jsonFetch<{ mode: 'mock' | 'gemini'; simulationOnly: boolean; appName: string }>('/api/config'),

  getContacts: () => jsonFetch<{ contacts: TrustedContact[] }>('/api/contacts'),

  addContact: (name: string, relation: string) =>
    jsonFetch<{ contact: TrustedContact }>('/api/contacts', {
      method: 'POST',
      body: JSON.stringify({ name, relation }),
    }),

  deleteContact: (id: string) =>
    jsonFetch<{ ok: boolean }>(`/api/contacts/${id}`, { method: 'DELETE' }),

  listSessions: () => jsonFetch<{ sessions: GuardianSession[] }>('/api/sessions'),

  createSession: (persona: PersonaId, codePhrase?: string) =>
    jsonFetch<SessionSnapshot>('/api/session', {
      method: 'POST',
      body: JSON.stringify({ persona, codePhrase }),
    }),

  getSession: (code: string) => jsonFetch<SessionSnapshot>(`/api/session/${code}`),

  patchSession: (
    code: string,
    patch: Partial<Pick<GuardianSession, 'persona' | 'stealthMode' | 'codePhrase'>>
  ) =>
    jsonFetch<{ session: GuardianSession }>(`/api/session/${code}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  sendBeacon: (
    code: string,
    beacon: { lat: number; lon: number; accuracy?: number; batteryPct?: number; landmark?: string }
  ) =>
    jsonFetch<{ beacon: LocationBeacon }>(`/api/session/${code}/beacon`, {
      method: 'POST',
      body: JSON.stringify(beacon),
    }),

  sendEvent: (code: string, type: SafetyEventType, payload: Record<string, unknown> = {}) =>
    jsonFetch<{ event: SafetyEvent }>(`/api/session/${code}/event`, {
      method: 'POST',
      body: JSON.stringify({ type, payload }),
    }),

  sendTranscript: (
    code: string,
    speaker: 'USER' | 'AI' | 'AMBIENT',
    text: string,
    persona?: PersonaId
  ) =>
    jsonFetch<{ transcript: TranscriptEvent; triggeredSos: boolean }>(
      `/api/session/${code}/transcript`,
      {
        method: 'POST',
        body: JSON.stringify({ speaker, text, ...(persona ? { persona } : {}) }),
      }
    ),

  checkinAction: (code: string, action: 'arm' | 'due' | 'dismiss' | 'missed', durationMin?: number) =>
    jsonFetch<{ session: GuardianSession }>(`/api/session/${code}/checkin`, {
      method: 'POST',
      body: JSON.stringify({ action, durationMin }),
    }),

  triggerSos: (code: string, reason: string, detail?: string) =>
    jsonFetch<{ session: GuardianSession; event: SafetyEvent }>(`/api/session/${code}/sos`, {
      method: 'POST',
      body: JSON.stringify({ reason, detail }),
    }),

  escalateSession: (code: string, note?: string) =>
    jsonFetch<{ session: GuardianSession; event: SafetyEvent }>(`/api/session/${code}/escalate`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),

  resolveSession: (code: string, note?: string) =>
    jsonFetch<{ session: GuardianSession; event: SafetyEvent }>(`/api/session/${code}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),

  createEvidence: (code: string, audioDurationSec: number, hasAudioBlob = false) =>
    jsonFetch<{ evidence: EvidenceItem }>(`/api/session/${code}/evidence`, {
      method: 'POST',
      body: JSON.stringify({ audioDurationSec, hasAudioBlob }),
    }),

  listEvidence: () => jsonFetch<{ evidence: EvidenceItem[] }>('/api/evidence'),

  nextDialogue: (params: {
    persona: PersonaId;
    history: DialogueHistoryItem[];
    userUtterance: string;
    isSilence?: boolean;
  }) =>
    jsonFetch<DialogueResult>('/api/dialogue', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
};
