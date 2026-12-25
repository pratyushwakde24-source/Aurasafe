import { ArrowRight, ArrowUpRight, PhoneCall, EyeOff, Radio, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { ASSETS } from '../lib/assets';
import { GuardianSession } from '../lib/types';
import { PhoneCompanion } from '../components/phone/PhoneCompanion';

interface LandingPageProps {
  onNavigate: (path: string) => void;
  onSessionChange?: (session: GuardianSession) => void;
}

export function LandingPage({ onNavigate, onSessionChange }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-[#080B10]">
      {/* Hero section */}
      <section className="relative overflow-hidden border-b border-white/[0.075]">
        <div className="absolute inset-0 z-0">
          <img
            src={ASSETS.heroNightWalk}
            alt="Quiet lit university walkway at dusk"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-22 scale-[1.01]"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#080B10]/70 via-[#080B10]/88 to-[#080B10]" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#080B10] via-[#080B10]/65 to-transparent" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7 space-y-7"
            >
              <p className="text-[13px] font-medium text-slate-400">
                Personal safety companion · Runs entirely in the browser
              </p>

              <h1
                className="font-display text-4xl sm:text-5xl lg:text-[3.75rem] font-bold text-white tracking-[-0.03em] leading-[1.05]"
                style={{ textWrap: 'balance' }}
              >
                Leave any uncomfortable moment without raising a scene.
              </h1>

              <p className="text-base sm:text-[17px] text-slate-300/90 leading-[1.65] max-w-[54ch]">
                AuraSafe rings your phone with a realistic voice call that responds to what you say,
                hides behind a working calculator, listens for a private code phrase, and streams live
                context to trusted guardians.
              </p>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('/app')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-[13px] font-semibold text-white transition-colors cursor-pointer"
                >
                  Open Companion
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('/guardian/AUR429')}
                  className="inline-flex items-center gap-1.5 px-5 py-3 rounded-lg border border-white/15 hover:border-white/30 bg-white/[0.02] hover:bg-white/[0.06] text-[13px] font-medium text-slate-100 transition-colors cursor-pointer"
                >
                  View Guardian Dashboard
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>

              <dl className="grid grid-cols-3 gap-6 pt-8 border-t border-white/[0.08] max-w-lg">
                <div>
                  <dt className="text-[11px] text-slate-400">SOS triggers</dt>
                  <dd className="font-mono-data text-lg font-semibold text-white mt-0.5">4 paths</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-slate-400">Dialogue nodes</dt>
                  <dd className="font-mono-data text-lg font-semibold text-white mt-0.5">39+ trees</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-slate-400">Integrity hash</dt>
                  <dd className="font-mono-data text-lg font-semibold text-white mt-0.5">SHA-256</dd>
                </div>
              </dl>
            </motion.div>

            {/* Live embedded iPhone companion */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5 flex justify-center"
            >
              <PhoneCompanion
                compact
                onSessionChange={onSessionChange}
                onNavigate={onNavigate}
              />
            </motion.div>
          </div>
        </div>
      </section>

      {/* Capabilities — architectural hairline layout (no heavy nested cards) */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 py-24 space-y-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-white/[0.075]">
          <div className="space-y-2 max-w-xl">
            <p className="text-xs font-medium text-slate-400">01. Core architecture</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-[-0.025em]">
              Engineered for quiet exits and immediate clarity.
            </h2>
          </div>
          <p className="text-sm text-slate-400 max-w-sm leading-relaxed">
            Every layer works immediately offline in deterministic mock mode and upgrades to live
            Gemini dialogue when a server key is present.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
          {/* Capability 1: Escape Calls */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-8 pb-8 lg:pb-0 lg:pr-10 border-b lg:border-b-0 lg:border-r border-white/[0.075]">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 text-slate-300">
                <PhoneCall className="w-4 h-4 text-rose-400" />
                <span className="text-xs font-medium">Dynamic escape calls</span>
              </div>
              <h3 className="font-display text-2xl font-semibold text-white tracking-tight">
                A call that actually listens and answers back.
              </h3>
              <p className="text-[15px] text-slate-300/85 leading-[1.65] max-w-xl">
                Choose a persona before walking out. When triggered, your screen rings realistically
                with audio tones, speaks back naturally, guides you toward lit public streets, and
                stays live with a 15-second check-in prompt if you fall silent.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-6 border-t border-white/[0.075]">
              {[
                { name: 'Maya', role: 'Roommate', tone: 'Urgent & protective', src: ASSETS.avatarMaya },
                { name: 'Linda', role: 'Mom', tone: 'Calm & grounding', src: ASSETS.avatarLinda },
                { name: 'Alex', role: 'Partner', tone: 'Steady & direct', src: ASSETS.avatarAlex },
              ].map((p) => (
                <div key={p.name} className="space-y-2.5">
                  <img
                    src={p.src}
                    alt={p.name}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover border border-white/15"
                  />
                  <div>
                    <p className="text-sm font-medium text-white">{p.name}</p>
                    <p className="text-xs text-slate-400">{p.role}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 hidden sm:block">{p.tone}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Capability 2: Guardian Dashboard */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-8">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 text-slate-300">
                <Radio className="w-4 h-4 text-sky-400" />
                <span className="text-xs font-medium">Realtime guardian view</span>
              </div>
              <h3 className="font-display text-2xl font-semibold text-white tracking-tight">
                Live context before anyone has to ask.
              </h3>
              <p className="text-[15px] text-slate-300/85 leading-[1.65]">
                Trusted contacts open a shared session code to follow live location trails on a dark
                map, battery level, sentiment-tagged conversation lines, and an event timeline pushed
                over Server-Sent Events.
              </p>
            </div>

            <div className="pt-6 border-t border-white/[0.075] flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-400">Sample archived session</p>
                <p className="font-mono-data text-sm font-medium text-white mt-0.5">AUR429</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/guardian/AUR429')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-white hover:text-rose-300 transition-colors cursor-pointer"
              >
                Open session
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Stealth Mode spotlight */}
      <section className="border-t border-white/[0.075] bg-white/[0.015]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="flex items-center gap-2.5 text-slate-300">
                <EyeOff className="w-4 h-4 text-slate-300" />
                <span className="text-xs font-medium">02. Discreet camouflage</span>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-[-0.025em]">
                Indistinguishable from a standard utility app.
              </h2>
              <p className="text-[15px] text-slate-300/85 leading-[1.65] max-w-lg">
                Triple-tap the Aura Ring to flip the interface into a fully functioning calculator
                with an instant Notes app switch. Zero icons, badges, or safety copy remain on
                screen.
              </p>

              <div className="divide-y divide-white/[0.08] border-t border-b border-white/[0.08] max-w-md">
                <div className="py-4 flex items-baseline justify-between gap-6">
                  <span className="font-mono-data text-sm font-medium text-white whitespace-nowrap">
                    Hold = (2s)
                  </span>
                  <span className="text-xs text-slate-400 text-right">
                    Triggers silent SOS with no visible alarm
                  </span>
                </div>
                <div className="py-4 flex items-baseline justify-between gap-6">
                  <span className="font-mono-data text-sm font-medium text-white whitespace-nowrap">
                    Type 7373
                  </span>
                  <span className="text-xs text-slate-400 text-right">
                    Restores the AuraSafe companion screen
                  </span>
                </div>
                <div className="py-4 flex items-baseline justify-between gap-6">
                  <span className="text-sm font-medium text-white whitespace-nowrap">
                    Notes toggle
                  </span>
                  <span className="text-xs text-slate-400 text-right">
                    Instant secondary disguise with editable entries
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="overflow-hidden rounded-2xl border border-white/[0.08]">
                <img
                  src={ASSETS.stealthCamoPreview}
                  alt="Matte black smartphone resting on dark slate surface"
                  referrerPolicy="no-referrer"
                  className="w-full h-72 sm:h-96 object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Evidence Vault preview strip */}
      <section className="border-t border-white/[0.075]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-20 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-2.5 max-w-xl">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>03. Evidence vault</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Structured summaries with client-verified SHA-256 hashes.
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              Every resolved session generates an incident narrative, a redacted copy safe for
              sharing, a severity score, and a downloadable JSON record.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/vault')}
            className="self-start lg:self-auto inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-white/15 hover:border-white/30 bg-white/[0.03] hover:bg-white/[0.07] text-[13px] font-medium text-white transition-colors cursor-pointer shrink-0"
          >
            Inspect Evidence Vault
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Quiet footer */}
      <footer className="border-t border-white/[0.075]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-9 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-display font-semibold text-slate-200">AuraSafe</span>
            <span aria-hidden="true">·</span>
            <span>Browser-based safety demo. All SMS, calls, and dispatches are simulated.</span>
          </div>
          <div className="flex items-center gap-6 text-slate-400">
            <button
              type="button"
              onClick={() => onNavigate('/app')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Companion
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/guardian/AUR429')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Guardian
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/vault')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Vault
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
