import React, { useEffect, useRef, useState } from 'react';
import { Music2, Volume2, VolumeX } from 'lucide-react';

export interface LofiAudioControlProps {
  enabled: boolean;
  volume: number;
  isDucked: boolean;
  onToggle: () => void;
  onVolumeChange: (nextVolume: number) => void;
}

export function LofiAudioControl({
  enabled,
  volume,
  isDucked,
  onToggle,
  onVolumeChange,
}: LofiAudioControlProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const percent = Math.round(volume * 100);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Lo-Fi ambient audio controls"
        aria-expanded={open}
        className={`inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
          enabled
            ? 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/15'
            : 'border-white/12 bg-white/[0.04] text-slate-400 hover:text-slate-200 hover:bg-white/[0.08]'
        }`}
        title={enabled ? 'Lo-Fi audio on' : 'Lo-Fi audio off'}
      >
        {enabled ? (
          <Volume2 className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
        ) : (
          <VolumeX className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        )}
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full transition-colors ${
            !enabled
              ? 'bg-slate-600'
              : isDucked
                ? 'bg-amber-400'
                : 'bg-cyan-400 animate-pulse'
          }`}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Ambient audio settings"
          className="absolute right-0 mt-2 w-60 rounded-xl border border-white/12 bg-[#0d101f]/95 backdrop-blur-xl shadow-2xl p-3.5 space-y-3 z-50 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Music2 className="w-4 h-4 text-cyan-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white leading-tight">Lo-Fi Ambient</p>
                <p className="text-[10px] font-mono text-slate-400 truncate">
                  {!enabled
                    ? 'Paused'
                    : isDucked
                      ? 'Ducked while speaking'
                      : 'Warm synth pad'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggle}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                enabled
                  ? 'bg-cyan-500/20 border-cyan-400/45 text-cyan-200 hover:bg-cyan-500/30'
                  : 'bg-white/[0.06] border-white/15 text-slate-300 hover:bg-white/[0.12]'
              }`}
            >
              {enabled ? 'On' : 'Off'}
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="lofi-volume-slider" className="text-slate-400 font-medium">
                Volume
              </label>
              <span className="font-mono text-cyan-200 tabular-nums">{percent}%</span>
            </div>
            <input
              id="lofi-volume-slider"
              type="range"
              min={0}
              max={100}
              step={1}
              value={percent}
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              className="w-full h-1.5 rounded-full appearance-none bg-white/15 accent-cyan-400 cursor-pointer"
            />
          </div>
        </div>
      )}
    </div>
  );
}
