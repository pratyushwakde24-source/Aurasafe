import { SessionStatus } from './types';

export const ALLOWED_TRANSITIONS: Record<SessionStatus, SessionStatus[]> = {
  IDLE: ['ACTIVE', 'SOS'],
  ACTIVE: ['CHECK_IN_DUE', 'SOS', 'RESOLVED'],
  CHECK_IN_DUE: ['ACTIVE', 'SOS', 'RESOLVED'],
  SOS: ['ESCALATED', 'RESOLVED'],
  ESCALATED: ['RESOLVED'],
  RESOLVED: ['ACTIVE'],
};

export function canTransition(from: SessionStatus, to: SessionStatus): boolean {
  if (from === to) return true;
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export function transitionStatus(from: SessionStatus, to: SessionStatus): SessionStatus {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid session status transition: ${from} -> ${to}`);
  }
  return to;
}

export function deriveSafetyTier(
  status: SessionStatus,
  hasDistressed: boolean,
  hasUneasy: boolean
): 'SAFE' | 'UNEASY' | 'SOS' {
  if (status === 'RESOLVED') {
    return 'SAFE';
  }
  if (status === 'SOS' || status === 'ESCALATED' || hasDistressed) {
    return 'SOS';
  }
  if (status === 'CHECK_IN_DUE' || hasUneasy) {
    return 'UNEASY';
  }
  return 'SAFE';
}

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateJoinCode(existingCodes?: Set<string>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      const idx = Math.floor(Math.random() * JOIN_CODE_ALPHABET.length);
      code += JOIN_CODE_ALPHABET[idx];
    }
    if (!existingCodes || !existingCodes.has(code)) {
      return code;
    }
  }
  return `AS${Date.now().toString(36).slice(-4).toUpperCase()}`;
}
