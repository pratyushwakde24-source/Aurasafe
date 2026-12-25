import { useEffect, useState } from 'react';
import { Download, ShieldCheck, Play, Pause } from 'lucide-react';
import { api } from '../lib/api';
import { redactSensitiveText } from '../lib/ai/summarize';
import { EvidenceItem } from '../lib/types';

export function buildExportEvidencePayload(
  item: EvidenceItem,
  mode: 'full' | 'redacted'
): EvidenceItem & { exportedMode: 'full' | 'redacted' } {
  if (mode === 'redacted') {
    const safeSummary = redactSensitiveText(item.redactedSummary || item.aiSummary);
    const safeTranscript = redactSensitiveText(item.transcript);
    const safeReason = redactSensitiveText(item.severityReason);
    return {
      ...item,
      aiSummary: safeSummary,
      redactedSummary: safeSummary,
      transcript: safeTranscript,
      severityReason: safeReason,
      exportedMode: 'redacted',
    };
  }
  return {
    ...item,
    exportedMode: 'full',
  };
}

export function EvidenceVaultPage() {
  const [items, setItems] = useState<EvidenceItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'full' | 'redacted'>('full');
  const [loading, setLoading] = useState(true);
  const [playingId, setPlayingId] = useState<string | null>(null);

  useEffect(() => {
    api
      .listEvidence()
      .then((r) => {
        setItems(r.evidence);
        if (r.evidence.length > 0) setSelectedId(r.evidence[0].id);
      })
      .finally(() => setLoading(false));
  }, []);

  const selected = items.find((i) => i.id === selectedId) ?? items[0] ?? null;

  const handleExportJson = (item: EvidenceItem) => {
    const payload = buildExportEvidencePayload(item, viewMode);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `aurasafe-evidence-${item.sessionCode}-${item.id}-${viewMode}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="max-w-7xl mx-auto px-5 sm:px-8 py-8 space-y-6">
      <header className="border-b border-white/[0.075] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs text-slate-400">Evidence Vault · Local simulation store</p>
          <h1 className="font-display text-3xl font-bold text-white tracking-[-0.025em]">
            Post-session case records
          </h1>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>SHA-256 transcript integrity verification</span>
        </div>
      </header>

      {loading ? (
        <div className="h-96 rounded-xl surface-panel animate-pulse" />
      ) : items.length === 0 ? (
        <div className="p-16 rounded-xl surface-panel text-center text-sm text-slate-400">
          No archived records yet. Resolve a session to generate an incident summary.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Case list */}
          <aside className="lg:col-span-4 rounded-xl surface-panel divide-y divide-white/[0.06] overflow-hidden">
            {items.map((item) => {
              const active = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    active ? 'bg-white/[0.07]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-data text-sm font-semibold text-white">
                      {item.sessionCode}
                    </span>
                    <span
                      className={`text-xs font-mono-data font-medium ${
                        item.severityScore >= 8
                          ? 'text-rose-400'
                          : item.severityScore >= 5
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {item.severityScore}/10
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5 line-clamp-2 leading-relaxed">
                    {viewMode === 'redacted'
                      ? redactSensitiveText(item.redactedSummary || item.aiSummary)
                      : item.aiSummary}
                  </p>
                  <p className="mt-2.5 text-[11px] text-slate-500 font-mono-data">
                    {new Date(item.createdAt).toLocaleString()} · {item.audioDurationSec}s
                  </p>
                </button>
              );
            })}
          </aside>

          {/* Detail panel */}
          {selected && (
            <section className="lg:col-span-8 rounded-xl surface-panel p-6 sm:p-7 space-y-7">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/[0.075]">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span className="font-mono-data text-white">{selected.sessionCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(selected.createdAt).toLocaleString()}</span>
                    <span aria-hidden="true">·</span>
                    <span>{selected.provider === 'gemini' ? 'Live Gemini' : 'Mock Summary'}</span>
                  </div>
                  <h2 className="font-display text-2xl font-bold text-white mt-1 tracking-tight">
                    Incident report
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  {/* Clean segmented toggle */}
                  <div className="flex items-center p-0.5 rounded-lg bg-white/[0.05] border border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setViewMode('full')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                        viewMode === 'full' ? 'bg-white text-[#080B10]' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Full
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('redacted')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                        viewMode === 'redacted'
                          ? 'bg-white text-[#080B10]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Redacted
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleExportJson(selected)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/[0.14] hover:bg-white/[0.08] text-xs font-medium text-white cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export JSON
                  </button>
                </div>
              </div>

              {/* Severity gauge */}
              <div className="space-y-2.5 pb-5 border-b border-white/[0.075]">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-xs font-medium text-slate-300">Severity rating</span>
                  <span
                    className={`font-mono-data text-2xl font-bold ${
                      selected.severityScore >= 8
                        ? 'text-rose-400'
                        : selected.severityScore >= 5
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {selected.severityScore}/10
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      selected.severityScore >= 8
                        ? 'bg-rose-500'
                        : selected.severityScore >= 5
                        ? 'bg-amber-400'
                        : 'bg-emerald-400'
                    }`}
                    style={{ width: `${selected.severityScore * 10}%` }}
                  />
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">{selected.severityReason}</p>
              </div>

              {/* Summary */}
              <div className="space-y-2">
                <h3 className="text-xs font-medium text-slate-400">
                  {viewMode === 'redacted'
                    ? 'Redacted summary (names and places masked)'
                    : 'Incident narrative'}
                </h3>
                <p className="text-sm text-slate-100 leading-[1.7] max-w-[68ch]">
                  {viewMode === 'redacted'
                    ? redactSensitiveText(selected.redactedSummary || selected.aiSummary)
                    : selected.aiSummary}
                </p>
              </div>

              {/* Audio metadata strip */}
              <div className="flex items-center gap-4 py-3.5 px-4 rounded-lg bg-white/[0.03] border border-white/[0.06]">
                <button
                  type="button"
                  onClick={() =>
                    setPlayingId((prev) => (prev === selected.id ? null : selected.id))
                  }
                  aria-label="Toggle audio capture preview"
                  className="w-8 h-8 rounded-full bg-white text-[#080B10] flex items-center justify-center shrink-0 cursor-pointer hover:bg-slate-200 transition-colors"
                >
                  {playingId === selected.id ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5 ml-0.5" />
                  )}
                </button>
                <div className="flex-1 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      {playingId === selected.id
                        ? 'Playing audio capture placeholder'
                        : 'SOS audio recording metadata'}
                    </span>
                    <span className="font-mono-data">{selected.audioDurationSec}s</span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-white transition-all duration-700 ${
                        playingId === selected.id ? 'w-3/5' : 'w-1/4'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* Transcript log */}
              <div className="space-y-2">
                <h3 className="text-xs font-medium text-slate-400">
                  {viewMode === 'redacted'
                    ? 'Captured transcript (redacted)'
                    : 'Captured transcript'}
                </h3>
                <pre className="text-xs font-mono-data text-slate-300 whitespace-pre-wrap leading-relaxed bg-black/40 border border-white/[0.07] rounded-lg p-4 max-h-64 overflow-y-auto thin-scroll">
                  {viewMode === 'redacted'
                    ? redactSensitiveText(selected.transcript)
                    : selected.transcript}
                </pre>
              </div>

              {/* SHA-256 verification */}
              <div className="pt-4 border-t border-white/[0.075] space-y-1">
                <p className="text-xs text-slate-400">Tamper-evidence hash (SHA-256)</p>
                <p className="font-mono-data text-[11px] text-emerald-400/90 break-all">
                  {selected.sha256Hash}
                </p>
              </div>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
