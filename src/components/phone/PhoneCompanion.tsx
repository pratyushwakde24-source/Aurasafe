import { useEffect, useRef, useState } from 'react';
import {
  PhoneCall,
  ShieldAlert,
  Timer,
  EyeOff,
  Mic,
  Settings,
  ArrowLeft,
  ArrowUpRight,
  Check,
  UserPlus,
  Trash2,
  Copy,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import walkRoute from '../../fixtures/walk-route.json';
import { api } from '../../lib/api';
import { PERSONA_LIST, PERSONAS } from '../../lib/ai/personas';
import { useAccessibility } from '../../lib/accessibility';
import {
  GuardianSession,
  PersonaId,
  TrustedContact,
} from '../../lib/types';
import {
  createSpeechListener,
  isSpeechRecognitionSupported,
  triggerHapticPulse,
} from '../../lib/voice';
import { AuraRing } from '../AuraRing';
import { IPhoneFrame } from '../IPhoneFrame';
import { EscapeCallView } from './EscapeCallView';
import { StealthCalculator } from './StealthCalculator';

type PhoneScreen = 'home' | 'persona' | 'call' | 'stealth' | 'sos' | 'settings';

interface PhoneCompanionProps {
  compact?: boolean;
  initialSessionCode?: string;
  onSessionChange?: (session: GuardianSession) => void;
  onNavigate?: (path: string) => void;
}

export function PhoneCompanion({
  compact = false,
  initialSessionCode,
  onSessionChange,
  onNavigate,
}: PhoneCompanionProps) {
  const {
    prefs,
    toggleHighContrast,
    toggleDyslexiaFont,
    toggleLargerText,
    toggleReducedMotion,
  } = useAccessibility();

  const [session, setSession] = useState<GuardianSession | null>(null);
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [screen, setScreen] = useState<PhoneScreen>('home');
  const [selectedPersona, setSelectedPersona] = useState<PersonaId>('maya');
  const [codePhrase, setCodePhrase] = useState('I forgot my umbrella');
  const [aiMode, setAiMode] = useState<'mock' | 'gemini'>('mock');
  const [copied, setCopied] = useState(false);

  const [checkInSec, setCheckInSec] = useState<number | null>(null);
  const [showTimerPicker, setShowTimerPicker] = useState(false);

  const [ambientOn, setAmbientOn] = useState(false);
  const [ambientStatus, setAmbientStatus] = useState<string>('Standby');
  const ambientListenerRef = useRef<{ start: () => void; stop: () => void } | null>(null);

  const routeIdxRef = useRef(0);
  const [batteryPct, setBatteryPct] = useState(86);

  const [sosElapsedSec, setSosElapsedSec] = useState(0);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioRecordedRef = useRef(false);

  const [newContactName, setNewContactName] = useState('');
  const [newContactRelation, setNewContactRelation] = useState('');

  const showToast = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => setStatusNotice((prev) => (prev === msg ? null : prev)), 2600);
  };

  useEffect(() => {
    let mounted = true;
    api.getConfig().then((c) => mounted && setAiMode(c.mode)).catch(() => {});
    api.getContacts().then((r) => mounted && setContacts(r.contacts)).catch(() => {});

    const initSession = async () => {
      try {
        if (initialSessionCode) {
          const snap = await api.getSession(initialSessionCode);
          if (!mounted) return;
          setSession(snap.session);
          setSelectedPersona(snap.session.persona);
          setCodePhrase(snap.session.codePhrase);
          onSessionChange?.(snap.session);
          return;
        }
        const savedCode = sessionStorage.getItem('aurasafe_active_code');
        if (savedCode) {
          try {
            const snap = await api.getSession(savedCode);
            if (!mounted) return;
            setSession(snap.session);
            setSelectedPersona(snap.session.persona);
            setCodePhrase(snap.session.codePhrase);
            onSessionChange?.(snap.session);
            return;
          } catch {
            // Create fresh session if stale
          }
        }
        const created = await api.createSession('maya', 'I forgot my umbrella');
        if (!mounted) return;
        setSession(created.session);
        sessionStorage.setItem('aurasafe_active_code', created.session.code);
        onSessionChange?.(created.session);
      } catch (err) {
        console.error('Failed to initialize AuraSafe session:', err);
      }
    };

    initSession();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSessionCode]);

  useEffect(() => {
    const nav = navigator as unknown as {
      getBattery?: () => Promise<{ level: number }>;
    };
    if (nav.getBattery) {
      nav
        .getBattery()
        .then((b) => setBatteryPct(Math.round(b.level * 100)))
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!session || session.status === 'RESOLVED' || session.status === 'IDLE') return undefined;
    const id = window.setInterval(() => {
      routeIdxRef.current = (routeIdxRef.current + 1) % walkRoute.length;
      const wp = walkRoute[routeIdxRef.current];
      setBatteryPct((b) => Math.max(12, b - (routeIdxRef.current % 5 === 0 ? 1 : 0)));
      api
        .sendBeacon(session.code, {
          lat: wp.lat,
          lon: wp.lon,
          accuracy: 8 + (routeIdxRef.current % 5),
          batteryPct,
          landmark: wp.landmark,
        })
        .catch(() => {});
    }, 3000);
    return () => window.clearInterval(id);
  }, [session, batteryPct]);

  useEffect(() => {
    if (checkInSec === null || !session) return undefined;
    if (checkInSec <= 0) {
      setCheckInSec(null);
      api
        .checkinAction(session.code, 'missed')
        .then((r) => {
          setSession(r.session);
          onSessionChange?.(r.session);
          setScreen('sos');
          showToast('Missed check-in triggered silent SOS');
        })
        .catch(() => {});
      return undefined;
    }
    if (checkInSec === 60 && session.status === 'ACTIVE') {
      api
        .checkinAction(session.code, 'due')
        .then((r) => {
          setSession(r.session);
          onSessionChange?.(r.session);
        })
        .catch(() => {});
    }
    const id = window.setTimeout(() => setCheckInSec((s) => (s === null ? null : s - 1)), 1000);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkInSec, session?.code]);

  useEffect(() => {
    if (screen !== 'sos' && session?.status !== 'SOS' && session?.status !== 'ESCALATED') {
      setSosElapsedSec(0);
      return undefined;
    }
    const id = window.setInterval(() => setSosElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [screen, session?.status]);

  useEffect(() => {
    return () => {
      ambientListenerRef.current?.stop();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const attemptAudioCapture = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = () => {
        audioRecordedRef.current = true;
      };
      recorder.start();
    } catch {
      // Gracefully continue without mic permission
    }
  };

  const triggerSos = async (reason: string, stayCamouflaged = false) => {
    if (!session) return;
    triggerHapticPulse([40, 50, 40]);
    attemptAudioCapture();
    try {
      const res = await api.triggerSos(session.code, reason);
      setSession(res.session);
      onSessionChange?.(res.session);
      setCheckInSec(null);
      if (!stayCamouflaged) {
        setScreen('sos');
      } else {
        showToast('Silent SOS sent');
      }
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleResolveAndSaveEvidence = async () => {
    if (!session) return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      } catch {
        // Ignore
      }
    }
    try {
      const res = await api.resolveSession(session.code, 'Marked safe from phone companion.');
      await api.createEvidence(session.code, Math.max(25, sosElapsedSec), audioRecordedRef.current);
      setSession(res.session);
      onSessionChange?.(res.session);
      setCancelConfirm(false);
      setScreen('home');
      showToast('Marked safe · Saved to Vault');
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleNewSession = async () => {
    try {
      const created = await api.createSession(selectedPersona, codePhrase);
      setSession(created.session);
      sessionStorage.setItem('aurasafe_active_code', created.session.code);
      routeIdxRef.current = 0;
      onSessionChange?.(created.session);
      showToast(`Session ${created.session.code} armed`);
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const enterStealth = () => {
    if (session) api.patchSession(session.code, { stealthMode: true }).catch(() => {});
    setScreen('stealth');
  };

  const exitStealth = () => {
    if (session) api.patchSession(session.code, { stealthMode: false }).catch(() => {});
    setScreen('home');
  };

  const toggleAmbient = () => {
    if (!session) return;
    if (ambientOn) {
      ambientListenerRef.current?.stop();
      setAmbientOn(false);
      setAmbientStatus('Standby');
      return;
    }
    setAmbientOn(true);
    if (!isSpeechRecognitionSupported()) {
      setAmbientStatus('Simulated mode · tap Test');
      return;
    }
    const listener = createSpeechListener({
      continuous: true,
      onTranscript: (text, isFinal) => {
        if (!isFinal) return;
        api
          .sendTranscript(session.code, 'AMBIENT', text)
          .then((r) => {
            if (r.triggeredSos) {
              setScreen('sos');
              triggerHapticPulse([50, 40, 50]);
            }
          })
          .catch(() => {});
      },
      onStatus: (listening, err) => {
        if (err === 'denied' || err === 'unsupported') {
          setAmbientStatus('Mic unavailable · tap Test');
        } else {
          setAmbientStatus(listening ? 'Listening discreetly' : 'Paused');
        }
      },
    });
    ambientListenerRef.current = listener;
    listener.start();
  };

  const simulateCodePhrase = async () => {
    if (!session) return;
    try {
      const r = await api.sendTranscript(
        session.code,
        'AMBIENT',
        `${codePhrase} — I need someone near West Parking Garage right now.`
      );
      if (r.triggeredSos) {
        const snap = await api.getSession(session.code);
        setSession(snap.session);
        onSessionChange?.(snap.session);
        setScreen('sos');
        showToast('Code phrase detected · SOS active');
      }
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const copyGuardianLink = () => {
    if (!session) return;
    const url = `${window.location.origin}/guardian/${session.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    showToast('Guardian link copied');
    window.setTimeout(() => setCopied(false), 1800);
  };

  const openGuardianTab = () => {
    if (!session) return;
    if (onNavigate) {
      onNavigate(`/guardian/${session.code}`);
    } else {
      window.location.href = `/guardian/${session.code}`;
    }
  };

  const handleSaveSettings = async () => {
    if (!session) return;
    try {
      const res = await api.patchSession(session.code, {
        persona: selectedPersona,
        codePhrase,
      });
      setSession(res.session);
      onSessionChange?.(res.session);
      showToast('Settings saved');
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName.trim()) return;
    try {
      const res = await api.addContact(newContactName.trim(), newContactRelation.trim() || 'Friend');
      setContacts((prev) => [...prev, res.contact]);
      setNewContactName('');
      setNewContactRelation('');
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const handleDeleteContact = async (id: string) => {
    try {
      await api.deleteContact(id);
      setContacts((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      showToast((err as Error).message);
    }
  };

  const formatCountdown = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  return (
    <IPhoneFrame
      stealthActive={screen === 'stealth'}
      dimmed={screen === 'sos'}
      compact={compact}
    >
      <AnimatePresence mode="wait">
        {screen === 'stealth' && (
          <motion.div
            key="stealth"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="flex-1 flex flex-col"
          >
            <StealthCalculator
              onUnlock={exitStealth}
              onSilentSos={() => triggerSos('stealth_long_press', true)}
            />
          </motion.div>
        )}

        {screen === 'sos' && (
          <motion.div
            key="sos"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 flex flex-col items-center justify-between bg-[#020304] text-slate-300 px-6 py-14 select-none"
          >
            <div className="text-center opacity-70">
              <p className="font-mono-data text-5xl font-light text-white/40 tracking-tight">
                {new Date().toLocaleTimeString('en-US', {
                  hour: 'numeric',
                  minute: '2-digit',
                  hour12: false,
                })}
              </p>
              <p className="text-[11px] text-white/25 mt-2">Low-visibility dimmed display</p>
            </div>

            <div className="flex flex-col items-center gap-4">
              <div className="relative w-14 h-14 flex items-center justify-center">
                <div className="absolute inset-0 rounded-full border border-rose-500/35 animate-ping" />
                <div className="w-3 h-3 rounded-full bg-rose-500/80" />
              </div>
              <div className="text-center">
                <p className="text-xs text-rose-400/90 font-medium">Silent alert transmitting</p>
                <p className="text-[11px] text-white/30 font-mono-data mt-1">
                  {formatCountdown(sosElapsedSec)} · {session?.code}
                </p>
                <p className="text-[10px] uppercase tracking-[0.14em] text-white/25 font-mono-data mt-2">
                  Simulation only
                </p>
              </div>
            </div>

            <div className="w-full space-y-2.5">
              {!cancelConfirm ? (
                <button
                  type="button"
                  onClick={() => setCancelConfirm(true)}
                  className="w-full py-3.5 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white/80 hover:bg-white/[0.1] transition-colors cursor-pointer"
                >
                  Cancel alert
                </button>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCancelConfirm(false)}
                    className="flex-1 py-3 rounded-xl bg-white/[0.06] text-xs text-slate-300 cursor-pointer"
                  >
                    Keep active
                  </button>
                  <button
                    type="button"
                    data-testid="confirm-safe-btn"
                    onClick={handleResolveAndSaveEvidence}
                    className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white cursor-pointer"
                  >
                    I&apos;m safe
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={enterStealth}
                className="w-full py-2 text-[11px] text-white/30 hover:text-white/55 cursor-pointer"
              >
                Disguise as calculator
              </button>
            </div>
          </motion.div>
        )}

        {screen === 'call' && session && (
          <motion.div
            key="call"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 flex flex-col overflow-hidden"
          >
            <EscapeCallView
              persona={selectedPersona}
              sessionCode={session.code}
              onEndCall={() => setScreen('home')}
              onSosTriggered={(reason) => triggerSos(reason)}
            />
          </motion.div>
        )}

        {screen === 'persona' && (
          <motion.div
            key="persona"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.18 }}
            className="flex-1 flex flex-col px-5 pt-2 pb-5 overflow-y-auto thin-scroll"
          >
            <div className="flex items-center gap-3 pb-4 border-b border-white/[0.075]">
              <button
                type="button"
                onClick={() => setScreen('home')}
                aria-label="Back to home"
                className="p-2 -ml-2 rounded-lg text-slate-300 hover:bg-white/[0.08] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <h2 className="font-display text-base font-semibold text-white">Select caller</h2>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed my-4">
              Each caller uses a distinct voice profile and adaptive conversation flow.
            </p>

            <div className="divide-y divide-white/[0.07] border-t border-b border-white/[0.07] flex-1">
              {PERSONA_LIST.map((p) => {
                const active = selectedPersona === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={`persona-${p.id}`}
                    onClick={() => {
                      setSelectedPersona(p.id);
                      if (session) api.patchSession(session.code, { persona: p.id }).catch(() => {});
                    }}
                    className={`w-full flex items-center gap-3.5 py-3.5 px-2 -mx-2 rounded-lg text-left transition-colors cursor-pointer ${
                      active ? 'bg-white/[0.07]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <img
                      src={p.avatarUrl}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-full object-cover ring-1 ring-white/15 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold text-white">
                          {p.name}
                        </span>
                        <span className="text-[11px] text-slate-400">{p.relation}</span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{p.tagline}</p>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        active ? 'border-white bg-white' : 'border-white/25'
                      }`}
                    >
                      {active && <Check className="w-2.5 h-2.5 text-[#080B10]" strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              data-testid="start-escape-call-btn"
              onClick={() => setScreen('call')}
              className="mt-5 w-full py-3.5 rounded-xl bg-white hover:bg-slate-200 text-xs font-semibold text-[#080B10] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <PhoneCall className="w-4 h-4" />
              Ring my phone
            </button>
          </motion.div>
        )}

        {screen === 'settings' && (
          <motion.div
            key="settings"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.18 }}
            className="flex-1 flex flex-col px-5 pt-2 pb-5 overflow-y-auto thin-scroll"
          >
            <div className="flex items-center gap-3 pb-4 border-b border-white/[0.075]">
              <button
                type="button"
                onClick={() => setScreen('home')}
                aria-label="Back to home"
                className="p-2 -ml-2 rounded-lg text-slate-300 hover:bg-white/[0.08] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <h2 className="font-display text-base font-semibold text-white">Settings</h2>
            </div>

            <div className="space-y-6 py-4">
              <div className="space-y-2">
                <label className="text-[11px] font-medium text-slate-400 block">
                  Ambient code phrase
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={codePhrase}
                    onChange={(e) => setCodePhrase(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg bg-white/[0.05] border border-white/[0.1] text-xs text-white focus:outline-none focus:ring-1 focus:ring-white/40"
                  />
                  <button
                    type="button"
                    onClick={handleSaveSettings}
                    className="px-3.5 py-2 rounded-lg bg-white text-[#080B10] hover:bg-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </div>

              <div className="space-y-1 pt-4 border-t border-white/[0.075]">
                <p className="text-[11px] font-medium text-slate-400 mb-2">Accessibility</p>
                <div className="divide-y divide-white/[0.06] border-t border-b border-white/[0.06]">
                  {[
                    {
                      label: 'High-contrast mode',
                      checked: prefs.highContrast,
                      onToggle: toggleHighContrast,
                    },
                    {
                      label: 'Dyslexia-friendly font',
                      checked: prefs.dyslexiaFont,
                      onToggle: toggleDyslexiaFont,
                    },
                    {
                      label: 'Larger text scale',
                      checked: prefs.largerText,
                      onToggle: toggleLargerText,
                    },
                    {
                      label: 'Reduced motion',
                      checked: prefs.reducedMotion,
                      onToggle: toggleReducedMotion,
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      role="switch"
                      aria-checked={item.checked}
                      onClick={item.onToggle}
                      className="w-full flex items-center justify-between py-3 text-left cursor-pointer"
                    >
                      <span className="text-xs text-slate-200">{item.label}</span>
                      <span
                        className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                          item.checked ? 'bg-rose-500 justify-end' : 'bg-white/15 justify-start'
                        }`}
                      >
                        <span className="w-4 h-4 rounded-full bg-white shadow" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5 pt-4 border-t border-white/[0.075]">
                <p className="text-[11px] font-medium text-slate-400">Trusted contacts</p>
                <div className="divide-y divide-white/[0.06]">
                  {contacts.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {c.avatarUrl ? (
                          <img
                            src={c.avatarUrl}
                            alt={c.name}
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 rounded-full object-cover shrink-0"
                          />
                        ) : (
                          <span
                            className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold text-white shrink-0"
                            style={{ backgroundColor: c.avatarColor }}
                          >
                            {c.name.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs text-white truncate">{c.name}</p>
                          <p className="text-[11px] text-slate-500">{c.relation}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteContact(c.id)}
                        aria-label={`Remove ${c.name}`}
                        className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleAddContact} className="space-y-2 pt-2">
                  <input
                    type="text"
                    value={newContactName}
                    onChange={(e) => setNewContactName(e.target.value)}
                    placeholder="Contact name"
                    className="w-full px-3 py-2 rounded-lg bg-white/[0.05] border border-white/[0.1] text-xs text-white placeholder:text-slate-500"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newContactRelation}
                      onChange={(e) => setNewContactRelation(e.target.value)}
                      placeholder="Relation"
                      className="flex-1 px-3 py-2 rounded-lg bg-white/[0.05] border border-white/[0.1] text-xs text-white placeholder:text-slate-500"
                    />
                    <button
                      type="submit"
                      className="px-3 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs text-white flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                </form>
              </div>

              <p className="pt-3 border-t border-white/[0.075] text-[11px] text-slate-500 leading-relaxed">
                AI engine: {aiMode === 'gemini' ? 'Live Gemini' : 'Deterministic Mock'} · Calls and
                alerts are simulated.
              </p>
            </div>
          </motion.div>
        )}

        {screen === 'home' && (
          <motion.div
            key="home"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="flex-1 flex flex-col px-5 pt-2 pb-4 overflow-y-auto thin-scroll"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 pb-2 shrink-0">
              <div className="min-w-0">
                <p className="font-display text-[15px] font-semibold text-white tracking-tight">
                  AuraSafe
                </p>
                <p className="text-[11px] text-slate-500 font-mono-data">
                  {session ? `${session.code} · ${batteryPct}%` : 'Connecting'}
                </p>
              </div>
              <button
                type="button"
                data-testid="phone-settings-btn"
                onClick={() => setScreen('settings')}
                aria-label="Open settings"
                className="w-8 h-8 rounded-full hover:bg-white/[0.08] border border-white/[0.08] flex items-center justify-center text-slate-300 cursor-pointer transition-colors"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Central Aura Ring */}
            <div className="flex flex-col items-center justify-center py-5 shrink-0">
              <AuraRing
                status={session?.status ?? 'IDLE'}
                size={compact ? 'sm' : 'md'}
                onTripleTap={enterStealth}
                onPrimaryTap={() => {
                  if (!session || session.status === 'RESOLVED') {
                    handleNewSession();
                  } else if (session.status === 'CHECK_IN_DUE') {
                    setCheckInSec(null);
                    api.checkinAction(session.code, 'dismiss').then((r) => {
                      setSession(r.session);
                      onSessionChange?.(r.session);
                      showToast('Check-in confirmed safe');
                    });
                  } else if (session.status === 'SOS' || session.status === 'ESCALATED') {
                    setScreen('sos');
                  } else {
                    showToast('Triple-tap ring for Stealth Mode');
                  }
                }}
              />
            </div>

            {/* Check-in countdown banner */}
            {checkInSec !== null && (
              <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2 shrink-0">
                <div>
                  <p className="text-[10px] text-amber-300 font-medium">Check-in countdown</p>
                  <p className="font-mono-data text-sm font-semibold text-white">
                    {formatCountdown(checkInSec)}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCheckInSec(0)}
                    className="px-2 py-1 rounded-md bg-white/10 text-[10px] text-slate-200 cursor-pointer"
                  >
                    Expire
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCheckInSec(null);
                      if (session) {
                        api.checkinAction(session.code, 'dismiss').then((r) => {
                          setSession(r.session);
                          onSessionChange?.(r.session);
                        });
                      }
                    }}
                    className="px-2.5 py-1 rounded-md bg-amber-400 text-[11px] font-semibold text-black cursor-pointer"
                  >
                    OK
                  </button>
                </div>
              </div>
            )}

            {/* Monochrome + single-accent action grid */}
            <div className="grid grid-cols-2 gap-2 shrink-0">
              <button
                type="button"
                data-testid="escape-call-btn"
                onClick={() => setScreen('persona')}
                className="flex flex-col items-start gap-2.5 p-3.5 rounded-xl bg-white/[0.045] hover:bg-white/[0.08] border border-white/[0.075] text-left transition-colors cursor-pointer"
              >
                <PhoneCall className="w-4 h-4 text-white" strokeWidth={1.75} />
                <div>
                  <p className="text-xs font-semibold text-white">Escape Call</p>
                  <p className="text-[11px] text-slate-400">
                    {PERSONAS[selectedPersona].name} ready
                  </p>
                </div>
              </button>

              <button
                type="button"
                data-testid="silent-sos-btn"
                onClick={() => triggerSos('manual_button')}
                className="flex flex-col items-start gap-2.5 p-3.5 rounded-xl bg-rose-600/15 hover:bg-rose-600/24 border border-rose-500/35 text-left transition-colors cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4 text-rose-400" strokeWidth={1.75} />
                <div>
                  <p className="text-xs font-semibold text-rose-100">Silent SOS</p>
                  <p className="text-[11px] text-rose-200/70">Dim &amp; transmit</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setShowTimerPicker((v) => !v)}
                className="flex flex-col items-start gap-2.5 p-3.5 rounded-xl bg-white/[0.045] hover:bg-white/[0.08] border border-white/[0.075] text-left transition-colors cursor-pointer"
              >
                <Timer className="w-4 h-4 text-slate-300" strokeWidth={1.75} />
                <div>
                  <p className="text-xs font-semibold text-white">Check-In</p>
                  <p className="text-[11px] text-slate-400">Safety timer</p>
                </div>
              </button>

              <button
                type="button"
                data-testid="stealth-mode-btn"
                onClick={enterStealth}
                className="flex flex-col items-start gap-2.5 p-3.5 rounded-xl bg-white/[0.045] hover:bg-white/[0.08] border border-white/[0.075] text-left transition-colors cursor-pointer"
              >
                <EyeOff className="w-4 h-4 text-slate-300" strokeWidth={1.75} />
                <div>
                  <p className="text-xs font-semibold text-white">Stealth Mode</p>
                  <p className="text-[11px] text-slate-400">Calculator</p>
                </div>
              </button>
            </div>

            {showTimerPicker && (
              <div className="mt-2 p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.075] flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] text-slate-400">Auto-SOS in</span>
                <div className="flex gap-1.5">
                  {[10, 20, 30].map((min) => (
                    <button
                      key={min}
                      type="button"
                      onClick={() => {
                        setCheckInSec(min * 60);
                        setShowTimerPicker(false);
                        if (session) api.checkinAction(session.code, 'arm', min).catch(() => {});
                        showToast(`Check-in set (${min}m)`);
                      }}
                      className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white cursor-pointer"
                    >
                      {min}m
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Ambient code phrase row */}
            <div className="mt-3 pt-3 border-t border-white/[0.075] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <Mic
                  className={`w-3.5 h-3.5 shrink-0 ${ambientOn ? 'text-white' : 'text-slate-500'}`}
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-slate-200 truncate">
                    {ambientOn ? ambientStatus : `"${codePhrase}"`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={simulateCodePhrase}
                  className="text-[11px] text-slate-400 hover:text-white cursor-pointer transition-colors"
                >
                  Test
                </button>
                <button
                  type="button"
                  onClick={toggleAmbient}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium cursor-pointer border transition-colors ${
                    ambientOn
                      ? 'bg-white text-[#080B10] border-white'
                      : 'bg-transparent text-slate-300 border-white/15 hover:border-white/30'
                  }`}
                >
                  {ambientOn ? 'On' : 'Listen'}
                </button>
              </div>
            </div>

            {/* Guardian share row */}
            <div className="mt-3 pt-3 border-t border-white/[0.075] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex -space-x-2">
                  {contacts.slice(0, 3).map((c) =>
                    c.avatarUrl ? (
                      <img
                        key={c.id}
                        src={c.avatarUrl}
                        alt={c.name}
                        referrerPolicy="no-referrer"
                        className="w-6 h-6 rounded-full object-cover ring-2 ring-[#080B10]"
                      />
                    ) : (
                      <span
                        key={c.id}
                        className="w-6 h-6 rounded-full ring-2 ring-[#080B10] flex items-center justify-center text-[10px] font-semibold text-white"
                        style={{ backgroundColor: c.avatarColor }}
                      >
                        {c.name.slice(0, 1)}
                      </span>
                    )
                  )}
                </div>
                <span className="text-[11px] text-slate-400 truncate">
                  {contacts.length} guardians
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={copyGuardianLink}
                  aria-label="Copy guardian link"
                  className="p-1.5 rounded-md hover:bg-white/[0.08] text-slate-400 hover:text-white cursor-pointer transition-colors"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={openGuardianTab}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-white/15 hover:border-white/30 text-[11px] font-medium text-white whitespace-nowrap cursor-pointer transition-colors"
                >
                  Guardian
                  <ArrowUpRight className="w-3 h-3 text-slate-400" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {statusNotice && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="absolute bottom-5 left-4 right-4 z-40 px-3 py-2 rounded-lg bg-[#131924]/95 border border-white/[0.14] text-[11px] text-center text-white shadow-xl pointer-events-none"
          >
            {statusNotice}
          </motion.div>
        )}
      </AnimatePresence>
    </IPhoneFrame>
  );
}
