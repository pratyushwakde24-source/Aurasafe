import { ExternalLink, ArrowRight } from 'lucide-react';
import { PhoneCompanion } from '../components/phone/PhoneCompanion';
import { GuardianSession } from '../lib/types';

interface PhoneAppPageProps {
  onSessionChange?: (session: GuardianSession) => void;
  activeSession?: GuardianSession | null;
  onNavigate: (path: string) => void;
}

export function PhoneAppPage({
  onSessionChange,
  activeSession,
  onNavigate,
}: PhoneAppPageProps) {
  const steps = [
    {
      num: '01',
      title: 'Place an Escape Call',
      body: 'Choose Maya, Linda, or Alex. Answer the ringing screen and speak via microphone or tap-to-speak replies with no mic permission required.',
    },
    {
      num: '02',
      title: 'Activate Stealth Camouflage',
      body: 'Triple-tap the Aura Ring or select Stealth Mode to reveal a working calculator. Hold = for 2 seconds to trigger silent SOS; enter 7373 to unlock.',
    },
    {
      num: '03',
      title: 'Stream to a Second Tab',
      body: 'Open the live Guardian Dashboard alongside this companion to watch coordinates, battery, transcript sentiment, and SOS alerts update over SSE.',
    },
  ];

  return (
    <main className="max-w-7xl mx-auto px-0 sm:px-8 sm:py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        {/* Interactive Phone Frame */}
        <div className="lg:col-span-6 flex justify-center">
          <PhoneCompanion
            onSessionChange={onSessionChange}
            onNavigate={onNavigate}
          />
        </div>

        {/* Clean desktop editorial guide */}
        <aside className="hidden lg:flex lg:col-span-6 flex-col space-y-8 max-w-lg">
          <div className="space-y-3">
            <p className="text-xs font-medium text-slate-400">Interactive companion</p>
            <h1 className="font-display text-4xl font-bold text-white tracking-[-0.025em] leading-[1.1]">
              Walk through every protection flow live.
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Every control operates against the local Express session store and SSE broadcast hub.
              SMS, calls, and emergency dispatches remain strictly simulated.
            </p>
          </div>

          <div className="divide-y divide-white/[0.08] border-t border-b border-white/[0.08]">
            {steps.map((s) => (
              <div key={s.num} className="py-5 flex gap-5">
                <span className="font-mono-data text-xs text-slate-500 pt-0.5 shrink-0">
                  {s.num}
                </span>
                <div className="space-y-1">
                  <p className="font-display text-sm font-semibold text-white">{s.title}</p>
                  <p className="text-xs text-slate-400 leading-relaxed">{s.body}</p>
                </div>
              </div>
            ))}
          </div>

          {activeSession && (
            <div className="flex items-center gap-3">
              <a
                href={`/guardian/${activeSession.code}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white text-[#080B10] hover:bg-slate-200 text-xs font-semibold transition-colors"
              >
                Open Guardian ({activeSession.code})
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => onNavigate('/vault')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-white/15 hover:border-white/30 text-xs font-medium text-white cursor-pointer transition-colors"
              >
                Evidence Vault
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
