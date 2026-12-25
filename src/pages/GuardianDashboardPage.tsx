import { useEffect, useRef, useState } from 'react';
import {
  Phone,
  MessageSquare,
  Share2,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  FileText,
  X,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { api } from '../lib/api';
import { PERSONAS } from '../lib/ai/personas';
import { deriveSafetyTier } from '../lib/state-machine';
import {
  EvidenceItem,
  LocationBeacon,
  SafetyEvent,
  SessionSnapshot,
  TranscriptEvent,
} from '../lib/types';
import { playSosAlertTone } from '../lib/voice';
import { LeafletMap } from '../components/LeafletMap';

interface GuardianDashboardPageProps {
  code: string;
  onNavigate: (path: string) => void;
}

export function GuardianDashboardPage({ code, onNavigate }: GuardianDashboardPageProps) {
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [durationSec, setDurationSec] = useState(0);
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [sessionList, setSessionList] = useState<Array<{ code: string; status: string }>>([]);
  const [codeInput, setCodeInput] = useState(code);

  const prevStatusRef = useRef<string | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const notify = (msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => setActionToast((p) => (p === msg ? null : p)), 2800);
  };

  useEffect(() => {
    api.listSessions().then((r) => setSessionList(r.sessions)).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setError(null);
    setCodeInput(code);

    const es = new EventSource(
      `/api/session/${encodeURIComponent(code)}/stream?viewer=Guardian&color=%2338BDF8`
    );

    const handleInit = (ev: MessageEvent) => {
      if (!active) return;
      const data = JSON.parse(ev.data) as SessionSnapshot;
      setSnapshot(data);
      prevStatusRef.current = data.session.status;
      setConnected(true);
    };

    const handleSession = (ev: MessageEvent) => {
      if (!active) return;
      const session = JSON.parse(ev.data);
      setSnapshot((prev) => {
        if (!prev) return prev;
        const nextStatus = session.status;
        if (
          prevStatusRef.current &&
          prevStatusRef.current !== 'SOS' &&
          prevStatusRef.current !== 'ESCALATED' &&
          (nextStatus === 'SOS' || nextStatus === 'ESCALATED')
        ) {
          if (soundEnabled) playSosAlertTone();
        }
        prevStatusRef.current = nextStatus;
        return { ...prev, session };
      });
    };

    const handleBeacon = (ev: MessageEvent) => {
      if (!active) return;
      const beacon = JSON.parse(ev.data) as LocationBeacon;
      setSnapshot((prev) => {
        if (!prev || prev.beacons.some((b) => b.id === beacon.id)) return prev;
        return { ...prev, beacons: [...prev.beacons, beacon].slice(-120) };
      });
    };

    const handleTranscript = (ev: MessageEvent) => {
      if (!active) return;
      const item = JSON.parse(ev.data) as TranscriptEvent;
      setSnapshot((prev) => {
        if (!prev || prev.transcripts.some((t) => t.id === item.id)) return prev;
        return { ...prev, transcripts: [...prev.transcripts, item] };
      });
    };

    const handleEvent = (ev: MessageEvent) => {
      if (!active) return;
      const item = JSON.parse(ev.data) as SafetyEvent;
      setSnapshot((prev) => {
        if (!prev || prev.events.some((e) => e.id === item.id)) return prev;
        return { ...prev, events: [...prev.events, item] };
      });
    };

    const handleEvidence = (ev: MessageEvent) => {
      if (!active) return;
      const item = JSON.parse(ev.data) as EvidenceItem;
      setSnapshot((prev) => {
        if (!prev || prev.evidence.some((e) => e.id === item.id)) return prev;
        return { ...prev, evidence: [item, ...prev.evidence] };
      });
    };

    es.addEventListener('init', handleInit);
    es.addEventListener('session', handleSession);
    es.addEventListener('beacon', handleBeacon);
    es.addEventListener('transcript', handleTranscript);
    es.addEventListener('event', handleEvent);
    es.addEventListener('evidence', handleEvidence);
    es.onerror = () => setConnected(false);

    api.getSession(code).catch((err) => {
      if (active) setError((err as Error).message);
    });

    return () => {
      active = false;
      es.close();
    };
  }, [code, soundEnabled]);

  useEffect(() => {
    if (!snapshot) return undefined;
    const startMs = new Date(snapshot.session.createdAt).getTime();
    const update = () => {
      const endMs = snapshot.session.endedAt
        ? new Date(snapshot.session.endedAt).getTime()
        : Date.now();
      setDurationSec(Math.max(0, Math.floor((endMs - startMs) / 1000)));
    };
    update();
    if (snapshot.session.endedAt) return undefined;
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [snapshot]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [snapshot?.transcripts.length]);

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = codeInput.trim().toUpperCase();
    if (clean.length >= 4) onNavigate(`/guardian/${clean}`);
  };

  const handleSimulateCall = async () => {
    await api.sendEvent(code, 'GUARDIAN_NOTIFIED', {
      action: 'Guardian initiated callback (simulation).',
    });
    notify('Simulated callback logged');
  };

  const handleSimulateMessage = async () => {
    await api.sendEvent(code, 'GUARDIAN_NOTIFIED', {
      action: 'Guardian sent: "I see your live pin, stay on the lit path." (simulation).',
    });
    notify('Simulated message sent');
  };

  const handleShareLink = () => {
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    notify('Live link copied');
  };

  const handleEscalateAuthorities = async () => {
    if (snapshot?.session.status === 'RESOLVED') {
      notify('Session is already resolved.');
      return;
    }
    try {
      await api.escalateSession(code, 'Guardian reviewed dispatch card (simulation).');
      setShowDispatchModal(true);
    } catch (err) {
      notify((err as Error).message);
    }
  };

  const handleResolveSession = async () => {
    try {
      await api.resolveSession(code, 'Resolved by guardian from dashboard.');
      await api.createEvidence(code, Math.max(30, durationSec), false);
      notify('Resolved · Saved to Evidence Vault');
    } catch (err) {
      notify((err as Error).message);
    }
  };

  if (error && !snapshot) {
    return (
      <main className="max-w-2xl mx-auto px-6 py-24 text-center space-y-5">
        <h1 className="font-display text-3xl font-bold text-white tracking-tight">
          Session not found
        </h1>
        <p className="text-slate-400 text-sm leading-relaxed">
          No active session matches <span className="font-mono-data text-white">{code}</span>.
          Select a recent session below or launch the companion app.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          {sessionList.slice(0, 4).map((s) => (
            <button
              key={s.code}
              type="button"
              onClick={() => onNavigate(`/guardian/${s.code}`)}
              className="px-4 py-2 rounded-lg border border-white/15 hover:border-white/30 text-xs font-mono-data text-white cursor-pointer"
            >
              {s.code} · {s.status}
            </button>
          ))}
        </div>
      </main>
    );
  }

  if (!snapshot) {
    return (
      <main className="max-w-7xl mx-auto px-5 sm:px-8 py-10">
        <div className="h-[520px] rounded-2xl surface-panel animate-pulse" />
      </main>
    );
  }

  const { session, beacons, transcripts, events, evidence } = snapshot;
  const isResolved = session.status === 'RESOLVED';
  const hasDistressed = transcripts.some((t) => t.sentiment === 'DISTRESSED');
  const hasUneasy = transcripts.some((t) => t.sentiment === 'UNEASY');
  const tier = deriveSafetyTier(session.status, hasDistressed, hasUneasy);
  const isSosOverlay = !isResolved && (session.status === 'SOS' || session.status === 'ESCALATED');
  const latestBeacon = beacons[beacons.length - 1];
  const personaCfg = PERSONAS[session.persona] ?? PERSONAS.maya;

  const tierLabel = isResolved ? 'RESOLVED' : tier;
  const tierColor = isResolved
    ? 'text-emerald-400'
    : tier === 'SOS'
    ? 'text-rose-400'
    : tier === 'UNEASY'
    ? 'text-amber-400'
    : 'text-emerald-400';

  const durationFormatted = `${String(Math.floor(durationSec / 60)).padStart(2, '0')}:${String(
    durationSec % 60
  ).padStart(2, '0')}`;

  const distressedSnippets = transcripts
    .filter((t) => t.sentiment !== 'CALM')
    .slice(-3)
    .map((t) => `${t.speaker}: "${t.text}"`)
    .join(' | ');

  return (
    <div className="relative min-h-[calc(100vh-4rem)]">
      {isSosOverlay && (
        <div
          data-testid="guardian-sos-overlay"
          className="fixed inset-0 z-30 pointer-events-none sos-vignette-pulse"
          style={{
            boxShadow: 'inset 0 0 150px 28px rgba(225, 29, 72, 0.5)',
          }}
        />
      )}

      <main className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 py-8 space-y-6">
        {/* Command header */}
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-white/[0.075]">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
              <span>Guardian Dashboard</span>
              <span aria-hidden="true">/</span>
              <span className="font-mono-data text-slate-200">{session.code}</span>
              <span aria-hidden="true">·</span>
              <span>{connected ? 'Live SSE connected' : 'Reconnecting'}</span>
              <span aria-hidden="true">·</span>
              <span>Simulation mode</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-[-0.025em]">
              {isResolved
                ? 'Session resolved'
                : tier === 'SOS'
                ? 'Active SOS alert'
                : tier === 'UNEASY'
                ? 'Elevated attention required'
                : 'Monitoring live session'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Active viewer avatars */}
            <div className="flex items-center gap-2 pr-3 border-r border-white/[0.08]">
              <div className="flex -space-x-2">
                {(session.activeViewers.length > 0
                  ? session.activeViewers
                  : [{ id: 'g1', name: 'Guardian', color: '#38BDF8' }]
                ).map((v) => (
                  <span
                    key={v.id}
                    title={v.name}
                    className="w-6 h-6 rounded-full ring-2 ring-[#080B10] flex items-center justify-center text-[10px] font-semibold text-[#080B10]"
                    style={{ backgroundColor: v.color }}
                  >
                    {v.name.slice(0, 1).toUpperCase()}
                  </span>
                ))}
              </div>
              <span className="text-xs text-slate-400 font-mono-data">
                {Math.max(1, session.activeViewers.length)} watching
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-label={soundEnabled ? 'Mute alert sound' : 'Enable alert sound'}
              className="p-2 rounded-lg border border-white/[0.1] hover:border-white/[0.2] text-slate-300 hover:text-white cursor-pointer transition-colors"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <form onSubmit={handleJoinCode} className="flex items-center gap-1.5">
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Code"
                maxLength={6}
                aria-label="Switch session code"
                className="w-24 px-2.5 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.1] text-xs font-mono-data text-white uppercase focus:outline-none focus:ring-1 focus:ring-white/40"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg border border-white/[0.12] hover:bg-white/[0.08] text-xs font-medium text-white cursor-pointer transition-colors"
              >
                Switch
              </button>
            </form>
          </div>
        </header>

        {/* Unified KPI telemetry bar (hairline grid, zero card clutter) */}
        <section className="rounded-xl surface-panel grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.075]">
          <div className="px-5 py-4">
            <p className="text-[11px] text-slate-400">Safety tier</p>
            <div className={`mt-1.5 flex items-center gap-2 font-display text-lg font-semibold ${tierColor}`}>
              {!isResolved && tier === 'SOS' ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>{tierLabel}</span>
            </div>
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] text-slate-400">Battery</p>
            <p className="mt-1.5 font-mono-data text-lg font-semibold text-white">
              {latestBeacon ? `${latestBeacon.batteryPct}%` : '--'}
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] text-slate-400">Session duration</p>
            <p className="mt-1.5 font-mono-data text-lg font-semibold text-white">
              {durationFormatted}
            </p>
          </div>

          <div className="px-5 py-4">
            <p className="text-[11px] text-slate-400">Active caller</p>
            <div className="mt-1.5 flex items-center gap-2">
              <img
                src={personaCfg.avatarUrl}
                alt={personaCfg.name}
                referrerPolicy="no-referrer"
                className="w-5 h-5 rounded-full object-cover"
              />
              <span className="font-display text-sm font-semibold text-white">
                {personaCfg.name}
              </span>
            </div>
          </div>

          <div className="px-5 py-4 col-span-2 lg:col-span-1">
            <p className="text-[11px] text-slate-400">Latest landmark</p>
            <p className="mt-1.5 text-sm font-medium text-white truncate">
              {latestBeacon?.landmark ?? 'Riverside Campus'}
            </p>
          </div>
        </section>

        {/* Action toolbar */}
        <section className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSimulateCall}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.08] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Phone className="w-3.5 h-3.5 text-slate-300" />
            Call User
          </button>
          <button
            type="button"
            onClick={handleSimulateMessage}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.08] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5 text-slate-300" />
            Message User
          </button>
          <button
            type="button"
            onClick={handleShareLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.08] text-xs font-medium text-white cursor-pointer transition-colors"
          >
            <Share2 className="w-3.5 h-3.5 text-slate-300" />
            Copy Live Link
          </button>
          <button
            type="button"
            data-testid="contact-authorities-btn"
            disabled={isResolved}
            aria-disabled={isResolved}
            title={isResolved ? 'Unavailable for resolved sessions' : undefined}
            onClick={handleEscalateAuthorities}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              isResolved
                ? 'bg-white/[0.06] border border-white/[0.08] text-slate-500 cursor-not-allowed'
                : 'bg-rose-600 hover:bg-rose-500 text-white cursor-pointer'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Contact Authorities (Simulation)
          </button>

          <div className="flex items-center gap-2 ml-auto">
            {session.status !== 'RESOLVED' && (
              <button
                type="button"
                onClick={handleResolveSession}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white text-[#080B10] hover:bg-slate-200 text-xs font-semibold cursor-pointer transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Resolve &amp; Save
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('/vault')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/[0.1] hover:border-white/[0.2] text-xs font-medium text-slate-200 cursor-pointer transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              Vault ({evidence.length})
            </button>
          </div>
        </section>

        {/* Primary Split: Map + Transcript */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 flex flex-col gap-3 rounded-xl surface-panel p-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-display text-sm font-semibold text-white">Live route</h2>
              <span className="text-[11px] text-slate-400 font-mono-data">
                {beacons.length} waypoint{beacons.length === 1 ? '' : 's'}
                {latestBeacon ? ` · ±${latestBeacon.accuracy}m` : ''}
              </span>
            </div>
            <LeafletMap beacons={beacons} tier={tier} className="flex-1 min-h-[380px]" />
          </div>

          <div className="lg:col-span-5 flex flex-col rounded-xl surface-panel p-4 h-[448px]">
            <div className="flex items-center justify-between pb-3 px-1 border-b border-white/[0.075]">
              <h2 className="font-display text-sm font-semibold text-white">Live transcript</h2>
              <span className="text-[11px] text-slate-400 font-mono-data">
                {transcripts.length} lines
              </span>
            </div>
            <div className="flex-1 overflow-y-auto thin-scroll divide-y divide-white/[0.06] pr-1">
              {transcripts.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center text-xs text-slate-500 px-8">
                  Start an Escape Call or trigger the code phrase on the phone companion to stream
                  live utterances here.
                </div>
              ) : (
                transcripts.map((t) => (
                  <div
                    key={t.id}
                    className={`py-3 px-2 rounded-lg text-xs leading-relaxed ${
                      t.sentiment === 'DISTRESSED'
                        ? 'bg-rose-500/[0.08] text-rose-100 my-1'
                        : t.sentiment === 'UNEASY'
                        ? 'bg-amber-500/[0.06] text-amber-50 my-1'
                        : 'text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                      <span className="font-medium text-white">
                        {t.speaker === 'AI'
                          ? (t.persona ? PERSONAS[t.persona]?.name : undefined) ?? personaCfg.name
                          : t.speaker === 'AMBIENT'
                          ? 'Ambient Audio'
                          : 'User'}
                        <span className="mx-1.5 text-slate-600">·</span>
                        <span
                          className={
                            t.sentiment === 'DISTRESSED'
                              ? 'text-rose-400'
                              : t.sentiment === 'UNEASY'
                              ? 'text-amber-400'
                              : 'text-slate-500'
                          }
                        >
                          {t.sentiment.toLowerCase()}
                        </span>
                      </span>
                      <span className="font-mono-data text-slate-500">
                        {new Date(t.createdAt).toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </div>
                    <p>{t.text}</p>
                  </div>
                ))
              )}
              <div ref={transcriptEndRef} />
            </div>
          </div>
        </section>

        {/* Event Log Table */}
        <section className="rounded-xl surface-panel overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.075]">
            <h2 className="font-display text-sm font-semibold text-white">Safety event log</h2>
            <span className="text-[11px] text-slate-400 font-mono-data">
              {events.length} event{events.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="divide-y divide-white/[0.06]">
            {[...events].reverse().map((ev) => {
              const isCritical =
                ev.type === 'SOS_TRIGGER' || ev.type === 'CODE_PHRASE' || ev.type === 'ESCALATION';
              return (
                <div
                  key={ev.id}
                  className="px-5 py-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs hover:bg-white/[0.02] transition-colors"
                >
                  <span
                    className={`sm:col-span-3 font-medium ${
                      isCritical ? 'text-rose-400' : 'text-white'
                    }`}
                  >
                    {ev.type.replace(/_/g, ' ')}
                  </span>
                  <span className="sm:col-span-7 text-slate-400 truncate">
                    {String(
                      ev.payload.note ||
                        ev.payload.detail ||
                        ev.payload.action ||
                        ev.payload.message ||
                        ev.payload.phrase ||
                        ev.payload.reason ||
                        'Event recorded'
                    )}
                  </span>
                  <span className="sm:col-span-2 sm:text-right font-mono-data text-slate-500">
                    {new Date(ev.createdAt).toLocaleTimeString('en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Emergency Dispatch Simulation Modal */}
      <AnimatePresence>
        {showDispatchModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.97, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.97, opacity: 0 }}
              className="w-full max-w-lg rounded-2xl bg-[#0E131C] border border-white/[0.14] p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-rose-400 font-medium">
                    Simulation only · No real dispatch placed
                  </p>
                  <h3 className="font-display text-xl font-bold text-white mt-1">
                    Emergency dispatch summary
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDispatchModal(false)}
                  aria-label="Close summary"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <dl className="divide-y divide-white/[0.08] border-t border-b border-white/[0.08] text-xs">
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-slate-400">Session code</dt>
                  <dd className="font-mono-data text-white">{session.code}</dd>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-slate-400 shrink-0">Location</dt>
                  <dd className="text-white text-right">
                    {latestBeacon
                      ? `${latestBeacon.landmark} (${latestBeacon.lat.toFixed(5)}, ${latestBeacon.lon.toFixed(5)})`
                      : 'Unavailable'}
                  </dd>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-slate-400">Battery</dt>
                  <dd className="font-mono-data text-white">{latestBeacon?.batteryPct ?? '--'}%</dd>
                </div>
                <div className="py-3 space-y-1">
                  <dt className="text-slate-400">Transcript context</dt>
                  <dd className="text-slate-200 leading-relaxed">
                    {distressedSnippets || 'Silent SOS triggered; awaiting further utterances.'}
                  </dd>
                </div>
              </dl>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowDispatchModal(false)}
                  className="px-4 py-2 rounded-lg bg-white text-[#080B10] hover:bg-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {actionToast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg bg-[#131924] border border-white/[0.14] text-xs text-white shadow-xl"
          >
            {actionToast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
