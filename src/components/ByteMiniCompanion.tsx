import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  GripHorizontal,
  Maximize2,
  Mic,
  MicOff,
  Radio,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ByteAvatar, ByteState } from './ByteAvatar';
import type { UseByteVoiceReturn } from '../hooks/useByteVoice';

interface ByteMiniCompanionProps {
  voice: UseByteVoiceReturn;
  activeTabLabel: string;
  onExpand: () => void;
}

interface HudPosition {
  x: number;
  y: number;
}

const STATUS_META: Record<
  ByteState,
  { label: string; dotClass: string; badgeClass: string; ringClass: string }
> = {
  standby: {
    label: 'Standby',
    dotClass: 'bg-slate-400',
    badgeClass: 'border-slate-500/35 bg-slate-500/12 text-slate-300',
    ringClass: 'border-white/15',
  },
  idle: {
    label: 'Ready',
    dotClass: 'bg-cyan-400',
    badgeClass: 'border-cyan-400/30 bg-cyan-500/12 text-cyan-200',
    ringClass: 'border-cyan-400/30',
  },
  listening: {
    label: 'Listening',
    dotClass: 'bg-cyan-300 animate-pulse',
    badgeClass: 'border-cyan-300/50 bg-cyan-400/20 text-cyan-100',
    ringClass: 'border-cyan-400/65 shadow-[0_0_32px_rgba(34,211,238,0.28)]',
  },
  thinking: {
    label: 'Thinking',
    dotClass: 'bg-purple-400 animate-pulse',
    badgeClass: 'border-purple-400/45 bg-purple-500/18 text-purple-100',
    ringClass: 'border-purple-400/55 shadow-[0_0_32px_rgba(168,85,247,0.26)]',
  },
  speaking: {
    label: 'Speaking',
    dotClass: 'bg-sky-300 animate-pulse',
    badgeClass: 'border-sky-400/45 bg-sky-500/18 text-sky-100',
    ringClass: 'border-sky-400/55 shadow-[0_0_32px_rgba(56,189,248,0.25)]',
  },
  coding: {
    label: 'Building',
    dotClass: 'bg-indigo-300 animate-pulse',
    badgeClass: 'border-indigo-400/45 bg-indigo-500/20 text-indigo-100',
    ringClass: 'border-indigo-400/55 shadow-[0_0_32px_rgba(129,140,248,0.28)]',
  },
  confirm: {
    label: 'Needs approval',
    dotClass: 'bg-amber-400 animate-pulse',
    badgeClass: 'border-amber-400/50 bg-amber-500/18 text-amber-100',
    ringClass: 'border-amber-400/65 shadow-[0_0_34px_rgba(245,158,11,0.28)]',
  },
};

function getViewportMargin(): number {
  if (typeof window === 'undefined') return 16;
  return window.innerWidth < 640 ? 12 : 24;
}

function clampPosition(
  pos: HudPosition,
  cardWidth: number,
  cardHeight: number,
  margin: number
): HudPosition {
  const maxX = Math.max(margin, window.innerWidth - cardWidth - margin);
  const maxY = Math.max(margin, window.innerHeight - cardHeight - margin);
  return {
    x: Math.min(Math.max(pos.x, margin), maxX),
    y: Math.min(Math.max(pos.y, margin), maxY),
  };
}

export function ByteMiniCompanion({
  voice,
  activeTabLabel,
  onExpand,
}: ByteMiniCompanionProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const [position, setPosition] = useState<HudPosition | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const placeDefaultOrClamp = useCallback(() => {
    const el = cardRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const margin = getViewportMargin();
    setPosition((prev) => {
      if (!prev) {
        return clampPosition(
          {
            x: window.innerWidth - rect.width - margin,
            y: window.innerHeight - rect.height - margin,
          },
          rect.width,
          rect.height,
          margin
        );
      }
      return clampPosition(prev, rect.width, rect.height, margin);
    });
  }, []);

  useLayoutEffect(() => {
    placeDefaultOrClamp();
  }, [placeDefaultOrClamp]);

  useEffect(() => {
    const handleResize = () => {
      placeDefaultOrClamp();
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, [placeDefaultOrClamp]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragStateRef.current = {
      pointerId: e.pointerId,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const el = cardRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !el) return;
    const rect = el.getBoundingClientRect();
    const margin = getViewportMargin();
    setPosition(
      clampPosition(
        {
          x: e.clientX - drag.offsetX,
          y: e.clientY - drag.offsetY,
        },
        rect.width,
        rect.height,
        margin
      )
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors when pointer is already canceled
    }
    setIsDragging(false);
  };

  const statusMeta = STATUS_META[voice.byteState] ?? STATUS_META.idle;
  const displayStatusLabel =
    voice.isWakeArmed && voice.byteState === 'listening'
      ? 'Wake armed'
      : statusMeta.label;

  let subtitleText = 'Say "Hey Bytes" or tap the mic to talk.';
  let subtitleKind: 'live' | 'spoken' | 'idle' = 'idle';

  if (voice.error) {
    subtitleText = voice.error;
    subtitleKind = 'live';
  } else if (voice.isListening && voice.interimTranscript.trim()) {
    subtitleText = `"${voice.interimTranscript.trim()}"`;
    subtitleKind = 'live';
  } else if (voice.isSpeaking && voice.lastSpokenText.trim()) {
    subtitleText = voice.lastSpokenText.trim();
    subtitleKind = 'spoken';
  } else if (voice.isWakeArmed) {
    subtitleText = 'Yes, sir — go ahead with your command.';
    subtitleKind = 'live';
  } else if (voice.lastSpokenText.trim()) {
    subtitleText = voice.lastSpokenText.trim();
    subtitleKind = 'spoken';
  } else if (voice.lastTranscript.trim()) {
    subtitleText = `"${voice.lastTranscript.trim()}"`;
    subtitleKind = 'live';
  }

  // Re-clamp slightly if subtitle expands/shrinks the card height near bottom edge
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      placeDefaultOrClamp();
    });
    return () => window.cancelAnimationFrame(id);
  }, [subtitleText, placeDefaultOrClamp]);

  const positionStyle = position
    ? {
        left: 0,
        top: 0,
        transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
      }
    : undefined;

  return (
    <aside
      ref={cardRef}
      aria-label="Byte Mini Companion"
      data-byte-mini-hud="true"
      style={positionStyle}
      className={`fixed z-50 w-[min(324px,calc(100vw-24px))] sm:w-[332px] select-none ${
        position ? '' : 'bottom-3 right-3 sm:bottom-6 sm:right-6'
      } ${
        isDragging
          ? 'cursor-grabbing'
          : 'transition-transform duration-200 ease-out'
      }`}
    >
      <div
        className={`relative rounded-2xl border bg-[#0d1020]/92 backdrop-blur-xl text-slate-100 byte-mini-enter transition-[transform,border-color,box-shadow] duration-200 ease-out ${
          isDragging
            ? 'scale-[1.015] shadow-[0_24px_60px_rgba(2,6,23,0.85)]'
            : 'shadow-[0_18px_48px_rgba(2,6,23,0.72)]'
        } ${statusMeta.ringClass}`}
      >
      {/* Top gradient hairline accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent"
      />

      {/* Draggable header bar */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        title="Drag to move Byte"
        className="flex items-center justify-between gap-2 px-3 pt-2.5 pb-2 border-b border-white/8 touch-none cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
          <span className="text-sm font-display font-bold tracking-tight bg-gradient-to-r from-purple-400 via-indigo-300 to-cyan-400 bg-clip-text text-transparent">
            Byte
          </span>
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 truncate">
            {activeTabLabel}
          </span>
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onExpand();
          }}
          aria-label="Expand full workspace"
          title="Restore full workspace"
          className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-white/12 bg-white/[0.05] hover:bg-cyan-500/18 hover:border-cyan-400/50 text-slate-200 hover:text-cyan-100 transition-colors cursor-pointer shrink-0"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      {/* Main compact HUD row: Avatar + status & controls */}
      <div className="p-3 flex items-center gap-3">
        <div className="relative shrink-0 w-[84px] sm:w-[96px] h-[68px] sm:h-[76px] rounded-xl border border-white/10 bg-[#090c18] overflow-hidden flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-0 byte-dot-matrix opacity-45 pointer-events-none"
          />
          <ByteAvatar
            state={voice.byteState}
            showPedestal={false}
            className="relative z-10 w-[82px] sm:w-[94px] h-auto"
          />
        </div>

        <div className="flex-1 min-w-0 flex flex-col gap-2.5">
          {/* Live status indicator */}
          <div
            className={`inline-flex self-start items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium ${statusMeta.badgeClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`} />
            <span className="truncate">{displayStatusLabel}</span>
          </div>

          {/* Primary voice actions (44px+ touch friendly) */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={voice.toggleListening}
              disabled={!voice.isSttSupported}
              aria-label={voice.isListening ? 'Stop listening' : 'Start talking to Byte'}
              aria-pressed={voice.isListening}
              title={
                !voice.isSttSupported
                  ? 'Speech recognition unavailable in this browser'
                  : voice.isListening
                    ? 'Stop listening'
                    : 'Talk to Byte'
              }
              className={`inline-flex items-center justify-center gap-1.5 flex-1 h-11 rounded-xl border text-xs font-semibold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                voice.isListening
                  ? 'border-cyan-300/75 bg-cyan-400/22 text-cyan-50 shadow-[0_0_20px_rgba(34,211,238,0.28)]'
                  : 'border-purple-400/45 bg-gradient-to-r from-purple-600/35 to-cyan-500/25 hover:from-purple-500/45 hover:to-cyan-400/35 text-white'
              }`}
            >
              {voice.isListening ? (
                <>
                  <MicOff className="w-4 h-4 shrink-0" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 shrink-0" />
                  <span>Talk</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={voice.toggleMute}
              aria-label={voice.isMuted ? 'Unmute Byte voice' : 'Mute Byte voice'}
              aria-pressed={voice.isMuted}
              title={voice.isMuted ? 'Unmute replies' : 'Mute replies'}
              className={`inline-flex items-center justify-center w-11 h-11 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                voice.isMuted
                  ? 'border-white/10 bg-white/[0.04] text-slate-500 hover:text-slate-300'
                  : 'border-white/12 bg-white/[0.06] text-cyan-200 hover:border-cyan-400/45'
              }`}
            >
              {voice.isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            {voice.isSttSupported && (
              <button
                type="button"
                onClick={voice.toggleWakeWord}
                aria-label={
                  voice.wakeWordEnabled
                    ? 'Disable Hey Bytes wake word'
                    : 'Enable Hey Bytes wake word'
                }
                aria-pressed={voice.wakeWordEnabled}
                title={
                  voice.wakeWordEnabled
                    ? 'Wake word ON ("Hey Bytes")'
                    : 'Wake word OFF'
                }
                className={`inline-flex items-center justify-center w-11 h-11 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                  voice.wakeWordEnabled
                    ? 'border-purple-400/45 bg-purple-500/18 text-purple-100'
                    : 'border-white/10 bg-white/[0.04] text-slate-500 hover:text-slate-300'
                }`}
              >
                <Radio className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mini subtitle bubble */}
      <div className="px-3 pb-3">
        <div
          aria-live="polite"
          className={`relative rounded-xl border px-3 py-2 text-xs leading-relaxed ${
            voice.error
              ? 'border-amber-400/40 bg-amber-500/12 text-amber-100'
              : subtitleKind === 'live'
                ? 'border-cyan-400/35 bg-cyan-500/10 text-cyan-50'
                : subtitleKind === 'spoken'
                  ? 'border-white/10 bg-white/[0.05] text-slate-200'
                  : 'border-white/8 bg-[#090c18]/80 text-slate-400'
          }`}
        >
          <p className="line-clamp-3 break-words">{subtitleText}</p>
        </div>
      </div>
      </div>
    </aside>
  );
}
