import React, { useEffect, useState } from 'react';
import { Wifi, Battery } from 'lucide-react';

interface IPhoneFrameProps {
  children: React.ReactNode;
  stealthActive?: boolean;
  dimmed?: boolean;
  compact?: boolean;
}

export function IPhoneFrame({
  children,
  stealthActive = false,
  dimmed = false,
  compact = false,
}: IPhoneFrameProps) {
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: false })
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(
        new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: false })
      );
    }, 15000);
    return () => window.clearInterval(id);
  }, []);

  const heightClass = compact ? 'sm:h-[668px]' : 'sm:h-[750px]';
  const widthClass = compact ? 'sm:w-[338px]' : 'sm:w-[376px]';

  return (
    <div
      className={`relative mx-auto w-full ${widthClass} min-h-[100dvh] sm:min-h-0 ${heightClass} flex flex-col bg-[#050506] sm:rounded-[52px] sm:p-[10px] sm:ring-1 sm:ring-white/[0.16] sm:shadow-[0_40px_100px_-20px_rgba(0,0,0,0.9),0_0_0_4px_#14161a,0_0_0_5px_rgba(255,255,255,0.08)] transition-all duration-300`}
    >
      {/* Precision titanium side buttons */}
      <div className="hidden sm:block absolute -left-[7px] top-[128px] w-[2px] h-7 rounded-l bg-zinc-700" />
      <div className="hidden sm:block absolute -left-[7px] top-[174px] w-[2px] h-12 rounded-l bg-zinc-700" />
      <div className="hidden sm:block absolute -left-[7px] top-[234px] w-[2px] h-12 rounded-l bg-zinc-700" />
      <div className="hidden sm:block absolute -right-[7px] top-[190px] w-[2px] h-16 rounded-r bg-zinc-700" />

      {/* Inner OLED display */}
      <div
        className={`relative flex-1 flex flex-col overflow-hidden sm:rounded-[42px] sm:ring-1 sm:ring-white/[0.06] ${
          stealthActive ? 'bg-black' : dimmed ? 'bg-[#020304]' : 'bg-[#080B10]'
        }`}
      >
        {/* Status bar + Dynamic Island */}
        {!dimmed && (
          <div className="relative z-20 flex items-center justify-between px-6 pt-3 pb-2 text-[11px] font-medium text-white/90 select-none shrink-0">
            <span className="font-mono-data w-12 tracking-tight">{clock}</span>
            <div className="w-[100px] h-[26px] rounded-full bg-black ring-1 ring-white/[0.06] flex items-center justify-end pr-2.5">
              <div className="w-2.5 h-2.5 rounded-full bg-[#0c1017] ring-1 ring-white/10" />
            </div>
            <div className="flex items-center justify-end gap-1.5 w-12 text-white/80">
              <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
              <Battery className="w-4 h-4" aria-hidden="true" />
            </div>
          </div>
        )}

        <div className="relative flex-1 flex flex-col overflow-hidden">{children}</div>

        {/* Home indicator */}
        <div className="hidden sm:flex justify-center pb-2 pt-1 shrink-0 pointer-events-none">
          <div className={`w-28 h-1 rounded-full ${dimmed ? 'bg-white/10' : 'bg-white/25'}`} />
        </div>
      </div>
    </div>
  );
}
