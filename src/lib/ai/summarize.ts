import incidentTemplates from '../../fixtures/incident-templates.json';
import { LocationBeacon, SafetyEvent, TranscriptEvent } from '../types';
import { classifySentiment } from './sentiment';

export interface SummaryResult {
  aiSummary: string;
  redactedSummary: string;
  severityScore: number;
  severityReason: string;
  provider: 'gemini' | 'mock';
}

export function redactSensitiveText(text: string): string {
  let redacted = text;
  const names = [...incidentTemplates.knownNamesToRedact].sort((a, b) => b.length - a.length);
  const places = [...incidentTemplates.knownPlacesToRedact].sort((a, b) => b.length - a.length);

  for (const place of places) {
    const regex = new RegExp(place.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    redacted = redacted.replace(regex, '[REDACTED LOCATION]');
  }
  for (const name of names) {
    const regex = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    redacted = redacted.replace(regex, '[REDACTED NAME]');
  }
  // Mask phone-like numbers
  redacted = redacted.replace(/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g, '[REDACTED PHONE]');
  return redacted;
}

export function buildMockSummary(params: {
  sessionCode: string;
  personaName: string;
  beacons: LocationBeacon[];
  transcripts: TranscriptEvent[];
  events: SafetyEvent[];
  createdAt: string;
}): SummaryResult {
  const { sessionCode, personaName, beacons, transcripts, events, createdAt } = params;
  const hasSos = events.some((e) => e.type === 'SOS_TRIGGER' || e.type === 'CHECKIN_MISSED');
  const hasCodePhrase = events.some((e) => e.type === 'CODE_PHRASE');
  const hasEscalation = events.some((e) => e.type === 'ESCALATION');
  const distressedLines = transcripts.filter(
    (t) => t.sentiment === 'DISTRESSED' || classifySentiment(t.text).sentiment === 'DISTRESSED'
  );
  const uneasyLines = transcripts.filter(
    (t) => t.sentiment === 'UNEASY' || classifySentiment(t.text).sentiment === 'UNEASY'
  );

  let severityScore = 2;
  if (uneasyLines.length > 0) severityScore = Math.max(severityScore, 5);
  if (hasCodePhrase) severityScore = Math.max(severityScore, 7);
  if (distressedLines.length > 0) severityScore = Math.max(severityScore, 8);
  if (hasSos) severityScore = Math.max(severityScore, 9);
  if (hasEscalation) severityScore = 10;

  const firstBeacon = beacons[0];
  const lastBeacon = beacons[beacons.length - 1];
  const startLocation = firstBeacon?.landmark ?? 'Riverside Library South Entrance';
  const endLocation = lastBeacon?.landmark ?? startLocation;
  const dateLabel = new Date(createdAt).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  const triggers = events
    .filter((e) =>
      ['CODE_PHRASE', 'SOS_TRIGGER', 'CHECKIN_MISSED', 'STEALTH_ACTIVATED', 'ESCALATION'].includes(
        e.type
      )
    )
    .map((e) => e.type.replace(/_/g, ' ').toLowerCase());

  const triggerText =
    triggers.length > 0
      ? `Notable safety triggers recorded: ${Array.from(new Set(triggers)).join(', ')}.`
      : 'No acute SOS trigger was activated during this session.';

  const snippet = distressedLines[0]?.text ?? uneasyLines[0]?.text ?? transcripts[0]?.text;
  const quoteText = snippet ? ` Key captured utterance: "${snippet}".` : '';

  const aiSummary = [
    `Session ${sessionCode} began at ${dateLabel} near ${startLocation} and tracked ${beacons.length} location beacon(s) ending near ${endLocation}.`,
    `Active escape companion persona: ${personaName}. ${transcripts.length} transcript line(s) logged (${distressedLines.length} distressed, ${uneasyLines.length} uneasy).`,
    `${triggerText}${quoteText}`,
    severityScore >= 8
      ? incidentTemplates.severityGuidance.high
      : severityScore >= 5
      ? incidentTemplates.severityGuidance.moderate
      : incidentTemplates.severityGuidance.low,
  ].join(' ');

  const severityReason =
    severityScore >= 9
      ? 'Silent SOS or escalation event was recorded alongside elevated situational indicators.'
      : severityScore >= 7
      ? 'Code phrase or explicit distress language triggered immediate guardian alerting.'
      : severityScore >= 5
      ? 'Uneasy context phrases were logged while the companion kept the user engaged on the line.'
      : 'Routine safety walk completed without distress keywords or SOS escalation.';

  return {
    aiSummary,
    redactedSummary: redactSensitiveText(aiSummary),
    severityScore,
    severityReason,
    provider: 'mock',
  };
}
