import React, { useState, useCallback, useEffect, useRef } from 'react';
import { Mic, Terminal, Database, ShieldCheck, Power } from 'lucide-react';
import { ByteAvatar } from './ByteAvatar';

interface ByteStandbyScreenProps {
  onWake: () => void;
  onWakeStart?: () => void;
  onFirstInteraction?: () => void;
  audioControl?: React.ReactNode;
}

const FEATURES = [
  { icon: Mic, label: 'Talk to it' },
  { icon: Terminal, label: 'Builds apps & web pages' },
  { icon: Database, label: 'Manages databases' },
  { icon: ShieldCheck, label: 'Asks before risky moves' },
] as const;

export function ByteStandbyScreen({
  onWake,
  onWakeStart,
  onFirstInteraction,
  audioControl,
}: ByteStandbyScreenProps) {
  const [isWaking, setIsWaking] = useState(false);
  const wakeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (wakeTimerRef.current !== null) {
        window.clearTimeout(wakeTimerRef.current);
      }
    };
  }, []);

  const handleWakeClick = useCallback(() => {
    if (isWaking) return;
    setIsWaking(true);
    onWakeStart?.();

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    wakeTimerRef.current = window.setTimeout(
      () => {
        onWake();
      },
      prefersReduced ? 120 : 950
    );
  }, [isWaking, onWake, onWakeStart]);

  return (
    <div
      onPointerDown={() => onFirstInteraction?.()}
      className={`byte-standby-root relative min-h-screen w-full overflow-hidden flex flex-col items-center justify-center px-5 py-10 sm:px-8 sm:py-12 transition-opacity duration-500 ${
        isWaking ? 'byte-waking-stage' : ''
      }`}
    >
      {/* Top-right compact Lo-Fi Audio Control */}
      {audioControl && (
        <div
          className="fixed top-4 right-4 sm:top-5 sm:right-6 z-50"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {audioControl}
        </div>
      )}

      {/* Subtle full-viewport square grid overlay */}
      <div aria-hidden="true" className="byte-bg-grid pointer-events-none fixed inset-0" />

      {/* Soft ambient deep-space radial pools */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 w-[900px] h-[520px] rounded-full opacity-35 blur-[110px]"
          style={{
            background:
              'radial-gradient(ellipse at 32% 45%, rgba(244, 114, 182, 0.24), transparent 55%), radial-gradient(ellipse at 68% 45%, rgba(34, 211, 238, 0.28), transparent 55%), radial-gradient(ellipse at 50% 60%, rgba(168, 85, 247, 0.26), transparent 65%)',
          }}
        />
      </div>

      {/* Main Centered Content Stack */}
      <main
        className={`relative z-10 w-full max-w-[820px] flex flex-col items-center text-center transition-all duration-700 ease-out ${
          isWaking ? 'byte-exit-transition' : ''
        }`}
      >
        {/* Top Header Copy */}
        <header className="mb-7 sm:mb-8 max-w-2xl">
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.26em] text-[#22d3ee] mb-3">
            A ROBOT LIVES IN YOUR PC
          </p>

          <h1
            className="font-display font-bold tracking-tight text-white leading-[1.08]"
            style={{
              fontSize: 'clamp(2.5rem, 5.8vw, 4.1rem)',
              textWrap: 'balance',
            }}
          >
            Meet{' '}
            <span className="bg-gradient-to-r from-[#a855f7] via-[#7c7ef8] to-[#38bdf8] bg-clip-text text-transparent">
              Byte
            </span>
          </h1>

          <p className="mt-3.5 text-sm sm:text-[16px] leading-[1.6] text-[#94a3b8] max-w-[560px] mx-auto">
            Your voice-controlled full-stack engineer. Tell it what to build — it listens, talks
            back, and gets to work on your computer.
          </p>
        </header>

        {/* Hero Viewport Card with Multi-Corner Glowing Gradient Border */}
        <div className="relative w-full max-w-[760px] mb-7 sm:mb-8">
          {/* Outer soft ambient bloom */}
          <div
            aria-hidden="true"
            className={`byte-card-ambient pointer-events-none absolute -inset-[2px] rounded-[18px] transition-opacity duration-500 ${
              isWaking ? 'opacity-90' : 'opacity-65'
            }`}
          />

          {/* Thin gradient border shell */}
          <div className="byte-card-border relative rounded-2xl p-[1.5px]">
            {/* Inner dark circuit viewport */}
            <div className="byte-circuit-surface relative w-full h-[310px] sm:h-[360px] rounded-[14.5px] overflow-hidden flex flex-col items-center justify-between">
              {/* Dot-matrix interior pattern */}
              <div aria-hidden="true" className="byte-dot-matrix pointer-events-none absolute inset-0" />

              {/* Subtle inner top-to-bottom vignette */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 68% 58% at 50% 52%, rgba(34, 211, 238, 0.08), transparent 72%), linear-gradient(180deg, rgba(7, 9, 18, 0.25) 0%, rgba(7, 9, 18, 0.05) 50%, rgba(7, 9, 18, 0.6) 100%)',
                }}
              />

              {/* Background Circuit Board SVG (Traces, Nodes, RAM Bars, Corner Dial) */}
              <svg
                aria-hidden="true"
                viewBox="0 0 760 360"
                preserveAspectRatio="xMidYMid slice"
                className="pointer-events-none absolute inset-0 w-full h-full"
              >
                <defs>
                  <linearGradient id="traceBlueLeft" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.06" />
                    <stop offset="65%" stopColor="#38bdf8" stopOpacity="0.32" />
                    <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.5" />
                  </linearGradient>
                  <linearGradient id="traceBlueRight" x1="100%" y1="0%" x2="0%" y2="0%">
                    <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.08" />
                    <stop offset="65%" stopColor="#6366f1" stopOpacity="0.34" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.5" />
                  </linearGradient>
                  <linearGradient id="tracePurple" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#f472b6" stopOpacity="0.32" />
                    <stop offset="55%" stopColor="#a855f7" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.08" />
                  </linearGradient>
                  <linearGradient id="ramBarGlow" x1="0%" y1="100%" x2="0%" y2="0%">
                    <stop offset="0%" stopColor="#1e3a5f" stopOpacity="0.4" />
                    <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.55" />
                    <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.9" />
                  </linearGradient>
                  <radialGradient id="dialGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* Left-side vertical RAM / Server bar accents */}
                <g opacity="0.85">
                  {[
                    { x: 34, y: 120, h: 122, fillOpacity: 0.42 },
                    { x: 48, y: 102, h: 140, fillOpacity: 0.56 },
                    { x: 62, y: 138, h: 104, fillOpacity: 0.36 },
                  ].map((bar, idx) => (
                    <g key={idx}>
                      <rect
                        x={bar.x}
                        y={bar.y}
                        width="8"
                        height={bar.h}
                        rx="4"
                        fill="#0f172a"
                        stroke="#38bdf8"
                        strokeOpacity="0.26"
                        strokeWidth="1"
                      />
                      <rect
                        x={bar.x + 2}
                        y={bar.y + bar.h * (0.28 + idx * 0.1)}
                        width="4"
                        height={bar.h * (0.58 - idx * 0.08)}
                        rx="2"
                        fill="url(#ramBarGlow)"
                        opacity={bar.fillOpacity}
                        className={idx === 1 ? 'byte-server-pulse' : ''}
                      />
                      {/* Small indicator segments */}
                      <rect
                        x={bar.x + 2}
                        y={bar.y + 8}
                        width="4"
                        height="4"
                        rx="1.5"
                        fill="#22d3ee"
                        opacity={idx === 1 ? 0.85 : 0.45}
                      />
                    </g>
                  ))}
                  {/* Tiny horizontal tick rail beneath bars */}
                  <line x1="28" y1="252" x2="78" y2="252" stroke="#38bdf8" strokeOpacity="0.2" strokeWidth="1" />
                  <circle cx="28" cy="252" r="2" fill="#38bdf8" fillOpacity="0.45" />
                  <circle cx="78" cy="252" r="2" fill="#38bdf8" fillOpacity="0.45" />
                </g>

                {/* Subtle circular dial / arc in the top-right corner */}
                <g transform="translate(692, 68)">
                  <circle cx="0" cy="0" r="46" fill="url(#dialGlow)" />
                  <circle
                    cx="0"
                    cy="0"
                    r="38"
                    fill="none"
                    stroke="#38bdf8"
                    strokeOpacity="0.16"
                    strokeWidth="1"
                    strokeDasharray="4 6"
                  />
                  <path
                    d="M -28 -22 A 35 35 0 0 1 32 -14"
                    fill="none"
                    stroke="#22d3ee"
                    strokeOpacity="0.42"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 24 22 A 32 32 0 0 1 -22 23"
                    fill="none"
                    stroke="#a855f7"
                    strokeOpacity="0.34"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                  <circle
                    cx="0"
                    cy="0"
                    r="21"
                    fill="none"
                    stroke="#38bdf8"
                    strokeOpacity="0.18"
                    strokeWidth="1"
                  />
                  <circle cx="0" cy="0" r="3" fill="#22d3ee" fillOpacity="0.65" />
                </g>

                {/* Left glowing PCB traces */}
                <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M 0 66 H 96 L 122 92 H 210" stroke="url(#tracePurple)" strokeWidth="1.25" />
                  <path d="M 0 170 H 120 L 146 196 H 236" stroke="url(#traceBlueLeft)" strokeWidth="1.25" />
                  <path d="M 92 360 V 298 L 128 262 H 218" stroke="url(#traceBlueLeft)" strokeWidth="1.25" />
                  <path d="M 152 0 V 48 L 178 74 H 232" stroke="#38bdf8" strokeOpacity="0.18" strokeWidth="1" />
                </g>

                {/* Right glowing PCB traces */}
                <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M 760 156 H 644 L 614 186 H 524" stroke="url(#traceBlueRight)" strokeWidth="1.25" />
                  <path d="M 760 228 H 628 L 598 258 H 532" stroke="url(#traceBlueRight)" strokeWidth="1.25" />
                  <path d="M 656 360 V 302 L 626 272 H 556" stroke="#22d3ee" strokeOpacity="0.24" strokeWidth="1" />
                  <path d="M 594 0 V 44 L 566 72 H 522" stroke="#a855f7" strokeOpacity="0.2" strokeWidth="1" />
                </g>

                {/* Bottom subtle horizontal bus traces */}
                <g fill="none" stroke="#38bdf8" strokeOpacity="0.16" strokeWidth="1">
                  <path d="M 164 316 H 264" />
                  <path d="M 496 316 H 596" />
                </g>

                {/* Terminal nodes */}
                <g>
                  <circle cx="210" cy="92" r="3.2" fill="#0b0c15" stroke="#a855f7" strokeWidth="1.4" />
                  <circle cx="210" cy="92" r="1.2" fill="#f472b6" />

                  <circle cx="236" cy="196" r="3.2" fill="#0b0c15" stroke="#22d3ee" strokeWidth="1.4" />
                  <circle cx="236" cy="196" r="1.2" fill="#22d3ee" />

                  <circle cx="218" cy="262" r="3" fill="#0b0c15" stroke="#38bdf8" strokeWidth="1.3" />
                  <circle cx="232" cy="74" r="2.5" fill="#38bdf8" fillOpacity="0.45" />

                  <circle cx="524" cy="186" r="3.2" fill="#0b0c15" stroke="#22d3ee" strokeWidth="1.4" />
                  <circle cx="524" cy="186" r="1.2" fill="#22d3ee" />

                  <circle cx="532" cy="258" r="3" fill="#0b0c15" stroke="#6366f1" strokeWidth="1.3" />
                  <circle cx="522" cy="72" r="2.5" fill="#a855f7" fillOpacity="0.55" />

                  <circle cx="164" cy="316" r="2.5" fill="#38bdf8" fillOpacity="0.45" />
                  <circle cx="596" cy="316" r="2.5" fill="#22d3ee" fillOpacity="0.45" />
                </g>
              </svg>

              {/* Top-center status pill inside the card */}
              <div className="relative z-10 mt-4 sm:mt-5">
                <div
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] sm:text-xs font-mono tracking-wide border backdrop-blur-md transition-colors duration-300 ${
                    isWaking
                      ? 'bg-[#082f49]/70 border-[#22d3ee]/50 text-[#a5f3fc]'
                      : 'bg-[#0d1020]/75 border-white/12 text-[#94a3b8]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-1.5 h-1.5 rounded-full transition-colors duration-300 ${
                      isWaking ? 'bg-[#22d3ee] shadow-[0_0_8px_#22d3ee]' : 'bg-[#64748b]'
                    }`}
                  />
                  <span>
                    {isWaking
                      ? 'booting • Byte is waking up...'
                      : 'standby • press power to wake Byte'}
                  </span>
                </div>
              </div>

              {/* Centerpiece Robot Character ("Byte") + Pedestal */}
              <div className="relative z-10 w-full flex flex-col items-center justify-end pb-5 sm:pb-6">
                <ByteAvatar
                  state={isWaking ? 'idle' : 'standby'}
                  showPedestal
                  className="w-[290px] sm:w-[340px] h-auto"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Wake Byte Up Pill CTA Button */}
        <button
          type="button"
          onClick={handleWakeClick}
          disabled={isWaking}
          className="byte-wake-btn group inline-flex items-center justify-center gap-2.5 min-h-[48px] px-7 py-3 rounded-full text-sm sm:text-[15px] font-semibold text-white cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38bdf8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0c15] disabled:cursor-wait"
        >
          <Power
            className={`w-4 h-4 text-[#67e8f9] transition-transform duration-300 ${
              isWaking ? 'scale-110 rotate-12' : 'group-hover:scale-110'
            }`}
            strokeWidth={2.2}
          />
          <span>{isWaking ? 'Waking Byte...' : 'Wake Byte up'}</span>
        </button>

        {/* Bottom 4-Item Feature Row */}
        <ul className="mt-9 sm:mt-11 flex flex-wrap items-center justify-center gap-x-7 gap-y-3 text-xs sm:text-[13px] text-[#94a3b8]">
          {FEATURES.map(({ icon: Icon, label }) => (
            <li key={label} className="inline-flex items-center gap-2 whitespace-nowrap">
              <Icon className="w-4 h-4 text-[#22d3ee] shrink-0" strokeWidth={1.9} />
              <span>{label}</span>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
