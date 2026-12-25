import { PERSONAS } from '../ai/personas';
import { PersonaId } from '../types';

let audioCtx: AudioContext | null = null;
let ringInterval: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function startRingtone(): void {
  stopRingtone();
  const playBurst = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [440, 480];
    const gains: GainNode[] = [];
    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.06, now + 0.05);
      gain.gain.setValueAtTime(0.06, now + 0.75);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.9);
      gains.push(gain);
    }
  };
  playBurst();
  ringInterval = window.setInterval(playBurst, 2600);
}

export function stopRingtone(): void {
  if (ringInterval !== null) {
    window.clearInterval(ringInterval);
    ringInterval = null;
  }
}

export function playSosAlertTone(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  [0, 0.28, 0.56].forEach((offset, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(idx % 2 === 0 ? 780 : 620, now + offset);
    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.09, now + offset + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.24);
  });
}

export function triggerHapticPulse(pattern: number | number[] = 40): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported devices
    }
  }
}

export function speakAsPersona(
  text: string,
  persona: PersonaId,
  callbacks?: { onStart?: () => void; onEnd?: () => void }
): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    callbacks?.onStart?.();
    const timer = globalThis.setTimeout(() => callbacks?.onEnd?.(), Math.min(4500, Math.max(1500, text.length * 42)));
    return () => globalThis.clearTimeout(timer);
  }

  try {
    window.speechSynthesis.cancel();
    const cfg = PERSONAS[persona] ?? PERSONAS.maya;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.pitch = cfg.voicePitch;
    utterance.rate = cfg.voiceRate;
    utterance.lang = 'en-US';

    const voices = window.speechSynthesis.getVoices();
    const englishVoice =
      voices.find((v) => v.lang.startsWith('en-US') && /samantha|ava|allison|google us/i.test(v.name)) ||
      voices.find((v) => v.lang.startsWith('en'));
    if (englishVoice) {
      utterance.voice = englishVoice;
    }

    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      callbacks?.onEnd?.();
    };

    utterance.onstart = () => callbacks?.onStart?.();
    utterance.onend = finish;
    utterance.onerror = finish;

    window.speechSynthesis.speak(utterance);

    // Safety timer in case some headless/sandboxed browsers skip onend
    const safetyTimer = window.setTimeout(finish, Math.max(3000, text.length * 75));
    return () => {
      window.clearTimeout(safetyTimer);
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    };
  } catch {
    callbacks?.onStart?.();
    const timer = window.setTimeout(() => callbacks?.onEnd?.(), 2000);
    return () => window.clearTimeout(timer);
  }
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function createSpeechListener(options: {
  continuous?: boolean;
  onTranscript: (text: string, isFinal: boolean) => void;
  onStatus?: (listening: boolean, error?: string) => void;
}): { start: () => void; stop: () => void } {
  if (typeof window === 'undefined') {
    return { start: () => {}, stop: () => {} };
  }
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    return {
      start: () => options.onStatus?.(false, 'unsupported'),
      stop: () => {},
    };
  }

  let active = false;
  let recognition: SpeechRecognitionLike | null = null;

  const start = () => {
    if (active) return;
    active = true;
    try {
      recognition = new Ctor();
      recognition.continuous = options.continuous ?? true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript?.trim();
          if (text) {
            options.onTranscript(text, result.isFinal);
          }
        }
      };
      recognition.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          active = false;
          options.onStatus?.(false, 'denied');
        } else {
          options.onStatus?.(false, ev.error);
        }
      };
      recognition.onend = () => {
        if (active && options.continuous) {
          try {
            recognition?.start();
          } catch {
            active = false;
            options.onStatus?.(false);
          }
        } else {
          active = false;
          options.onStatus?.(false);
        }
      };
      recognition.start();
      options.onStatus?.(true);
    } catch {
      active = false;
      options.onStatus?.(false, 'error');
    }
  };

  const stop = () => {
    active = false;
    try {
      recognition?.stop();
    } catch {
      // Ignore
    }
    recognition = null;
    options.onStatus?.(false);
  };

  return { start, stop };
}
