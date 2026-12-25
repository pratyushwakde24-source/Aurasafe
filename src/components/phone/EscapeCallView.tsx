import { useEffect, useRef, useState } from 'react';
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { DialogueHistoryItem, PersonaId } from '../../lib/types';
import { PERSONAS } from '../../lib/ai/personas';
import { api } from '../../lib/api';
import {
  createSpeechListener,
  isSpeechRecognitionSupported,
  speakAsPersona,
  startRingtone,
  stopRingtone,
  stopSpeaking,
  triggerHapticPulse,
} from '../../lib/voice';

interface EscapeCallViewProps {
  persona: PersonaId;
  sessionCode: string;
  onEndCall: () => void;
  onSosTriggered: (reason: string) => void;
  onTranscriptSent?: () => void;
}

export function EscapeCallView({
  persona,
  sessionCode,
  onEndCall,
  onSosTriggered,
  onTranscriptSent,
}: EscapeCallViewProps) {
  const cfg = PERSONAS[persona] ?? PERSONAS.maya;
  const [phase, setPhase] = useState<'ringing' | 'connected'>('ringing');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);
  const [listening, setListening] = useState(false);
  const [micDenied, setMicDenied] = useState(false);
  const [messages, setMessages] = useState<Array<{ speaker: 'AI' | 'USER'; text: string }>>([]);
  const [quickReplies, setQuickReplies] = useState<string[]>([
    'Walking past the library',
    'In a weird rideshare',
    'Leaving a bad date',
    'Someone is following me',
  ]);
  const [textInput, setTextInput] = useState('');
  const [lastProvider, setLastProvider] = useState<'mock' | 'gemini'>('mock');

  const historyRef = useRef<DialogueHistoryItem[]>([]);
  const silenceTimerRef = useRef<number | null>(null);
  const callActiveRef = useRef(false);
  const stopSpeakRef = useRef<(() => void) | null>(null);
  const listenerRef = useRef<{ start: () => void; stop: () => void } | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const clearSilenceTimer = () => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  };

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, aiThinking]);

  useEffect(() => {
    if (phase === 'ringing') {
      startRingtone();
      return () => stopRingtone();
    }
    stopRingtone();
    return undefined;
  }, [phase]);

  useEffect(() => {
    if (phase !== 'connected') return undefined;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    return () => {
      callActiveRef.current = false;
      stopRingtone();
      stopSpeaking();
      stopSpeakRef.current?.();
      stopSpeakRef.current = null;
      listenerRef.current?.stop();
      listenerRef.current = null;
      clearSilenceTimer();
    };
  }, []);

  const resetSilenceTimer = () => {
    clearSilenceTimer();
    if (!callActiveRef.current) return;
    silenceTimerRef.current = window.setTimeout(async () => {
      silenceTimerRef.current = null;
      if (!callActiveRef.current) return;
      try {
        const reply = await api.nextDialogue({
          persona,
          history: historyRef.current,
          userUtterance: '',
          isSilence: true,
        });
        if (!callActiveRef.current) return;
        appendAiLine(reply.line, reply.quickReplies, reply.provider);
      } catch {
        // Ignore transient errors
      }
    }, 15000);
  };

  const appendAiLine = (line: string, replies?: string[], provider?: 'mock' | 'gemini') => {
    if (!callActiveRef.current) return;
    setMessages((prev) => [...prev, { speaker: 'AI', text: line }]);
    historyRef.current = [...historyRef.current, { speaker: 'AI', text: line }];
    if (replies && replies.length > 0) setQuickReplies(replies);
    if (provider) setLastProvider(provider);

    api
      .sendTranscript(sessionCode, 'AI', line, persona)
      .then(() => onTranscriptSent?.())
      .catch(() => {});

    if (speakerOn) {
      stopSpeakRef.current?.();
      stopSpeakRef.current = speakAsPersona(line, persona, {
        onStart: () => {
          if (callActiveRef.current) setAiSpeaking(true);
        },
        onEnd: () => {
          setAiSpeaking(false);
          if (callActiveRef.current) resetSilenceTimer();
        },
      });
    } else {
      resetSilenceTimer();
    }
  };

  const handleUserUtterance = async (utterance: string) => {
    const clean = utterance.trim();
    if (!clean) return;
    if (clean.toLowerCase() === 'end call') {
      handleHangup();
      return;
    }
    if (clean.toLowerCase() === 'trigger silent sos') {
      onSosTriggered('escape_call_button');
      return;
    }

    clearSilenceTimer();
    stopSpeakRef.current?.();
    stopSpeakRef.current = null;
    setAiSpeaking(false);

    setMessages((prev) => [...prev, { speaker: 'USER', text: clean }]);
    historyRef.current = [...historyRef.current, { speaker: 'USER', text: clean }];
    setTextInput('');
    setAiThinking(true);

    try {
      const tr = await api.sendTranscript(sessionCode, 'USER', clean);
      onTranscriptSent?.();
      if (tr.triggeredSos) {
        onSosTriggered('code_phrase');
      }
    } catch {
      // Continue call even if network hiccups
    }

    try {
      const reply = await api.nextDialogue({
        persona,
        history: historyRef.current,
        userUtterance: clean,
      });
      if (!callActiveRef.current) return;
      setAiThinking(false);
      appendAiLine(reply.line, reply.quickReplies, reply.provider);
      if (reply.shouldEscalate) {
        onSosTriggered('ai_escalation');
      }
    } catch {
      setAiThinking(false);
    }
  };

  const handleAnswer = async () => {
    stopRingtone();
    clearSilenceTimer();
    callActiveRef.current = true;
    triggerHapticPulse(35);
    setPhase('connected');
    api.sendEvent(sessionCode, 'CALL_STARTED', { persona: cfg.name }).catch(() => {});

    if (isSpeechRecognitionSupported() && !muted) {
      const listener = createSpeechListener({
        continuous: true,
        onTranscript: (text, isFinal) => {
          if (isFinal && text.length > 2) {
            handleUserUtterance(text);
          }
        },
        onStatus: (isOn, error) => {
          setListening(isOn);
          if (error === 'denied' || error === 'unsupported') {
            setMicDenied(true);
          }
        },
      });
      listenerRef.current = listener;
      listener.start();
    } else {
      setMicDenied(true);
    }

    setAiThinking(true);
    try {
      const opener = await api.nextDialogue({
        persona,
        history: [],
        userUtterance: '',
      });
      if (!callActiveRef.current) return;
      setAiThinking(false);
      appendAiLine(opener.line, opener.quickReplies, opener.provider);
    } catch {
      setAiThinking(false);
    }
  };

  const handleHangup = () => {
    callActiveRef.current = false;
    stopRingtone();
    stopSpeaking();
    stopSpeakRef.current?.();
    stopSpeakRef.current = null;
    listenerRef.current?.stop();
    listenerRef.current = null;
    clearSilenceTimer();
    setAiSpeaking(false);
    setAiThinking(false);
    api.sendEvent(sessionCode, 'CALL_ENDED', { durationSec: elapsedSec }).catch(() => {});
    onEndCall();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (next) {
      listenerRef.current?.stop();
      setListening(false);
    } else if (phase === 'connected' && isSpeechRecognitionSupported()) {
      listenerRef.current?.start();
    }
  };

  const formattedTime = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(
    elapsedSec % 60
  ).padStart(2, '0')}`;

  return (
    <div className="relative flex-1 flex flex-col bg-[#080B10] text-white overflow-hidden">
      {/* Subtle blurred caller backdrop (authentic iOS call screen feel) */}
      <img
        src={cfg.avatarUrl}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover scale-125 blur-3xl opacity-22 pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#080B10]/50 via-[#080B10]/78 to-[#05070a] pointer-events-none" />

      <AnimatePresence mode="wait">
        {phase === 'ringing' ? (
          <motion.div
            key="ringing"
            initial={{ opacity: 0, scale: 0.99 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.24 }}
            className="relative z-10 flex-1 flex flex-col items-center justify-between py-12 px-7"
          >
            <div className="text-center mt-2">
              <p className="text-xs text-white/60 tracking-wide mb-6">Mobile · Incoming Call</p>
              <img
                src={cfg.avatarUrl}
                alt={cfg.name}
                referrerPolicy="no-referrer"
                className="mx-auto w-28 h-28 rounded-full object-cover ring-1 ring-white/25 shadow-2xl mb-5"
              />
              <h2 className="font-display text-3xl font-semibold tracking-tight text-white">
                {cfg.name}
              </h2>
              <p className="text-sm text-white/65 mt-1">{cfg.relation}</p>
            </div>

            <div className="w-full space-y-6">
              <div className="flex items-center justify-around px-2">
                <button
                  type="button"
                  onClick={handleHangup}
                  aria-label="Decline call"
                  className="flex flex-col items-center gap-2.5 cursor-pointer group"
                >
                  <span className="w-16 h-16 rounded-full bg-rose-600 group-hover:bg-rose-500 flex items-center justify-center shadow-lg transition-colors">
                    <PhoneOff className="w-6 h-6 text-white" strokeWidth={1.9} />
                  </span>
                  <span className="text-xs text-white/75">Decline</span>
                </button>

                <button
                  type="button"
                  data-testid="answer-call-btn"
                  onClick={handleAnswer}
                  aria-label="Answer incoming call"
                  className="flex flex-col items-center gap-2.5 cursor-pointer group"
                >
                  <span className="w-16 h-16 rounded-full bg-emerald-500 group-hover:bg-emerald-400 flex items-center justify-center shadow-lg transition-transform active:scale-95">
                    <Phone className="w-6 h-6 text-white" strokeWidth={1.9} />
                  </span>
                  <span className="text-xs text-white font-medium">Accept</span>
                </button>
              </div>
              <p className="text-center text-[11px] text-white/40">
                Simulated AI escape call
              </p>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="connected"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="relative z-10 flex-1 flex flex-col px-4 pt-3 pb-4 overflow-hidden"
          >
            {/* Active caller header */}
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.1] shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={cfg.avatarUrl}
                  alt={cfg.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover ring-1 ring-white/20 shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-semibold text-white truncate">
                    {cfg.name}
                  </h2>
                  <div className="flex items-center gap-1.5 text-[11px] text-white/55 font-mono-data">
                    <span>{formattedTime}</span>
                    <span aria-hidden="true">·</span>
                    <span>{lastProvider === 'gemini' ? 'Live AI' : 'Voice Sim'}</span>
                  </div>
                </div>
              </div>

              {/* Minimal monochrome waveform */}
              <div className="flex items-center gap-[3px] h-5 shrink-0" aria-hidden="true">
                {[0.45, 0.95, 0.65, 1, 0.5].map((scale, i) => (
                  <motion.span
                    key={i}
                    animate={
                      aiSpeaking
                        ? { scaleY: [0.3, scale, 0.35] }
                        : listening
                        ? { scaleY: [0.22, 0.5, 0.22] }
                        : { scaleY: 0.2 }
                    }
                    transition={{
                      repeat: Infinity,
                      duration: aiSpeaking ? 0.6 + i * 0.08 : 1.15,
                      ease: 'easeInOut',
                    }}
                    className={`w-[2.5px] h-4 rounded-full origin-center ${
                      aiSpeaking ? 'bg-white' : listening ? 'bg-sky-300' : 'bg-white/25'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Live conversation bubbles */}
            <div className="flex-1 overflow-y-auto thin-scroll py-3 space-y-2.5 pr-0.5">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${m.speaker === 'USER' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-[12.5px] leading-relaxed ${
                      m.speaker === 'USER'
                        ? 'bg-white text-[#080B10] font-medium rounded-br-sm'
                        : 'bg-white/[0.1] backdrop-blur-md text-white/95 rounded-bl-sm border border-white/[0.08]'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
              {aiThinking && (
                <div className="flex justify-start">
                  <div className="bg-white/[0.08] rounded-2xl rounded-bl-sm px-3.5 py-2 text-[11px] text-white/70">
                    {cfg.name} is replying...
                  </div>
                </div>
              )}
              <div ref={scrollEndRef} />
            </div>

            {/* Tap-to-speak & control deck */}
            <div className="pt-2.5 border-t border-white/[0.1] shrink-0 space-y-2">
              <p className="text-[11px] text-white/50">
                {listening
                  ? 'Listening · or tap a reply'
                  : micDenied
                  ? 'Tap a reply to respond without microphone'
                  : 'Quick reply'}
              </p>

              <div className="flex flex-wrap gap-1.5">
                {quickReplies.slice(0, 4).map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleUserUtterance(chip)}
                    className="px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] border border-white/[0.08] text-[11px] text-white/90 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {chip}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleUserUtterance(textInput);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Speak or type..."
                  aria-label="Reply to caller"
                  className="flex-1 bg-white/[0.07] border border-white/[0.1] rounded-lg px-3 py-2 text-xs text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-white/40"
                />
                <button
                  type="submit"
                  aria-label="Send reply"
                  className="p-2 rounded-lg bg-white/[0.12] hover:bg-white/[0.2] text-white cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>

              <div className="flex items-center justify-between pt-1.5 px-2">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                  className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                    muted ? 'bg-white text-black' : 'bg-white/[0.12] text-white hover:bg-white/[0.2]'
                  }`}
                >
                  {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => setSpeakerOn((s) => !s)}
                  aria-label={speakerOn ? 'Turn speaker off' : 'Turn speaker on'}
                  className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                    speakerOn ? 'bg-white/[0.22] text-white' : 'bg-white/[0.08] text-white/50'
                  }`}
                >
                  <Volume2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onSosTriggered('call_sos_button')}
                  aria-label="Silent SOS"
                  className="w-11 h-11 rounded-full bg-rose-600/25 border border-rose-500/40 text-rose-200 hover:bg-rose-600/40 flex items-center justify-center cursor-pointer"
                >
                  <ShieldAlert className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleHangup}
                  aria-label="End call"
                  className="w-12 h-11 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
