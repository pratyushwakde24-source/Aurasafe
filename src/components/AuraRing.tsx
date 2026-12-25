import { useRef } from 'react';
import { Shield, ShieldAlert, Clock } from 'lucide-react';
import { SessionStatus } from '../lib/types';

interface AuraRingProps {
  status: SessionStatus;
  onTripleTap?: () => void;
  onPrimaryTap?: () => void;
  label?: string;
  sublabel?: string;
  size?: 'sm' | 'md';
}

export function AuraRing({
  status,
  onTripleTap,
  onPrimaryTap,
  label,
  sublabel,
  size = 'md',
}: AuraRingProps) {
  const tapTimesRef = useRef<number[]>([]);

  const handleClick = () => {
    const now = Date.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 650);
    recent.push(now);
    tapTimesRef.current = recent;

    if (recent.length >= 3 && onTripleTap) {
      tapTimesRef.current = [];
      onTripleTap();
      return;
    }
    onPrimaryTap?.();
  };

  const isSos = status === 'SOS' || status === 'ESCALATED';
  const isDue = status === 'CHECK_IN_DUE';
  const isActive = status === 'ACTIVE';

  const conicGradient = isSos
    ? 'conic-gradient(from 0deg, #E11D48, #4C0519, #FB7185, #BE123C, #E11D48)'
    : isDue
    ? 'conic-gradient(from 0deg, #F59E0B, #451A03, #FBBF24, #D97706, #F59E0B)'
    : isActive
    ? 'conic-gradient(from 0deg, rgba(225,29,72,0.9), rgba(255,255,255,0.45), rgba(56,189,248,0.65), rgba(255,255,255,0.12), rgba(225,29,72,0.9))'
    : 'conic-gradient(from 0deg, rgba(148,163,184,0.35), rgba(255,255,255,0.08), rgba(148,163,184,0.35))';

  const glowColor = isSos
    ? 'rgba(225, 29, 72, 0.36)'
    : isDue
    ? 'rgba(245, 158, 11, 0.25)'
    : isActive
    ? 'rgba(225, 29, 72, 0.16)'
    : 'rgba(148, 163, 184, 0.08)';

  const dimensions = size === 'sm' ? 'w-[172px] h-[172px]' : 'w-[200px] h-[200px]';
  const innerInset = size === 'sm' ? 'inset-[5px]' : 'inset-[6px]';

  const statusText =
    label ??
    (isSos
      ? 'SOS Active'
      : isDue
      ? 'Check-In Due'
      : isActive
      ? 'Protected'
      : status === 'RESOLVED'
      ? 'Safe'
      : 'Standby');

  const helperText =
    sublabel ??
    (isSos
      ? 'Transmitting live'
      : isDue
      ? 'Tap to confirm'
      : isActive
      ? 'Triple-tap for stealth'
      : 'Tap to arm session');

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`${statusText}. ${helperText}`}
      className={`group relative ${dimensions} rounded-full flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:ring-offset-4 focus-visible:ring-offset-[#080B10] active:scale-[0.98] transition-transform cursor-pointer`}
    >
      {/* Subtle outer atmospheric glow */}
      <div
        className="absolute -inset-6 rounded-full blur-3xl aura-ring-breathe pointer-events-none"
        style={{ background: glowColor }}
      />

      {/* Hairline reference track */}
      <div className="absolute -inset-2 rounded-full border border-white/[0.06] pointer-events-none" />

      {/* Precision thin conic orbital ring */}
      <div
        className="absolute inset-0 rounded-full aura-ring-spin"
        style={{
          background: conicGradient,
          animationDuration: isSos ? '3s' : isDue ? '6s' : '16s',
        }}
      />

      {/* Inner matte obsidian core */}
      <div
        className={`absolute ${innerInset} rounded-full bg-gradient-to-b from-[#0E131D] to-[#080B10] border border-white/[0.06] flex flex-col items-center justify-center text-center px-5`}
      >
        {isSos ? (
          <ShieldAlert className="w-6 h-6 text-rose-400 mb-2.5" strokeWidth={1.75} aria-hidden="true" />
        ) : isDue ? (
          <Clock className="w-6 h-6 text-amber-400 mb-2.5" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Shield
            className={`w-6 h-6 mb-2.5 ${isActive ? 'text-white' : 'text-slate-400'}`}
            strokeWidth={1.75}
            aria-hidden="true"
          />
        )}
        <span className="font-display text-lg font-semibold text-white tracking-tight leading-tight">
          {statusText}
        </span>
        <span className="mt-1 text-[11px] text-slate-400 leading-snug">{helperText}</span>
      </div>
    </button>
  );
}
