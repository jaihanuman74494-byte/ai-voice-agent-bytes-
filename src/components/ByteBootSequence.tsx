import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  FolderGit2,
  Loader2,
  Mic,
  Monitor,
  Sparkles,
} from 'lucide-react';
import { ByteAvatar } from './ByteAvatar';

export const CALIBRATED_SPOKEN_LINE =
  "Sir, I've adjusted myself to your system. What would you like me to do next?";

export interface ByteBootSequenceProps {
  isSpeaking: boolean;
  onSpeakCalibrated: (text: string) => void;
  onComplete: () => void;
  audioControl?: React.ReactNode;
}

interface ScanStep {
  id: string;
  label: string;
  status: 'pending' | 'scanning' | 'done';
  detail: string;
  icon: 'device' | 'audio' | 'hardware' | 'bridge';
}

const INITIAL_STEPS: ScanStep[] = [
  {
    id: 'device',
    label: 'Detecting device & screen layout',
    status: 'scanning',
    detail: 'Reading viewport, pixel ratio, and form factor...',
    icon: 'device',
  },
  {
    id: 'audio',
    label: 'Checking browser audio, Speech Recognition & TTS voices',
    status: 'pending',
    detail: 'Waiting...',
    icon: 'audio',
  },
  {
    id: 'hardware',
    label: 'Configuring UI layout & lightweight animation mode',
    status: 'pending',
    detail: 'Waiting...',
    icon: 'hardware',
  },
  {
    id: 'bridge',
    label: "Initializing Bytes' workspace & local action bridge",
    status: 'pending',
    detail: 'Waiting...',
    icon: 'bridge',
  },
];

function detectDeviceSummary(): string {
  if (typeof window === 'undefined') return 'Standard desktop viewport';
  const w = window.innerWidth;
  const h = window.innerHeight;
  const dpr = Number((window.devicePixelRatio || 1).toFixed(1));
  const formFactor = w < 640 ? 'Mobile' : w < 1024 ? 'Tablet' : 'Desktop PC';
  return `${formFactor} • ${w}×${h} • ${dpr}× DPR`;
}

function detectAudioSummary(): string {
  if (typeof window === 'undefined') return 'Audio check skipped';
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  const hasAudio = Boolean(win.AudioContext || win.webkitAudioContext);
  const hasStt = Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  const hasTts = 'speechSynthesis' in window;
  const voiceCount = hasTts ? window.speechSynthesis.getVoices().length : 0;

  const parts: string[] = [];
  parts.push(hasAudio ? 'Web Audio OK' : 'Audio unavailable');
  parts.push(hasStt ? 'STT ready' : 'Text fallback');
  if (hasTts) {
    parts.push(voiceCount > 0 ? `${voiceCount} TTS voices` : 'TTS ready');
  } else {
    parts.push('No TTS');
  }
  return parts.join(' • ');
}

function detectHardwareSummary(): string {
  if (typeof window === 'undefined') return 'Lightweight SVG mode';
  const reducedMotion = Boolean(
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  const cores =
    typeof navigator !== 'undefined' && navigator.hardwareConcurrency
      ? `${navigator.hardwareConcurrency} cores`
      : 'Standard CPU';
  const compact = window.innerWidth < 768;
  const animMode = reducedMotion ? 'Reduced motion' : 'Lightweight SVG mode';
  return `${animMode} • ${cores} • ${compact ? 'Compact UI' : 'Wide studio'}`;
}

async function probeWorkspaceBridge(): Promise<string> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 1400);
  try {
    const resp = await fetch('/api/agent/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'list_workspace_files', payload: {} }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      return `Bridge responded (HTTP ${resp.status})`;
    }
    const data = (await resp.json()) as { files?: unknown[] };
    const count = Array.isArray(data.files) ? data.files.length : 0;
    return `Sandbox online • ${count} ${count === 1 ? 'file' : 'files'} in ./byte-workspace/`;
  } catch {
    return 'Workspace initialized • Ready offline';
  } finally {
    window.clearTimeout(timer);
  }
}

export function ByteBootSequence({
  isSpeaking,
  onSpeakCalibrated,
  onComplete,
  audioControl,
}: ByteBootSequenceProps) {
  const [steps, setSteps] = useState<ScanStep[]>(INITIAL_STEPS);
  const [phase, setPhase] = useState<'scanning' | 'docking' | 'ready'>('scanning');
  const [progress, setProgress] = useState(8);
  const [spokenTriggered, setSpokenTriggered] = useState(false);

  const onSpeakRef = useRef(onSpeakCalibrated);
  const onCompleteRef = useRef(onComplete);
  const completedRef = useRef(false);
  const hasHeardSpeechRef = useRef(false);

  useEffect(() => {
    onSpeakRef.current = onSpeakCalibrated;
  }, [onSpeakCalibrated]);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (isSpeaking) {
      hasHeardSpeechRef.current = true;
    }
  }, [isSpeaking]);

  const finishBoot = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  useEffect(() => {
    let cancelled = false;
    const timers: number[] = [];

    const updateStep = (
      id: string,
      patch: Partial<Pick<ScanStep, 'status' | 'detail'>>
    ) => {
      if (cancelled) return;
      setSteps((prev) =>
        prev.map((step) => (step.id === id ? { ...step, ...patch } : step))
      );
    };

    // Step 1: Device & screen layout (~0 -> 850ms)
    timers.push(
      window.setTimeout(() => {
        if (cancelled) return;
        updateStep('device', { status: 'done', detail: detectDeviceSummary() });
        updateStep('audio', {
          status: 'scanning',
          detail: 'Probing AudioContext, STT & speechSynthesis voices...',
        });
        setProgress(32);
      }, 850)
    );

    // Step 2: Browser audio, STT & TTS (~850 -> 1700ms)
    timers.push(
      window.setTimeout(() => {
        if (cancelled) return;
        updateStep('audio', { status: 'done', detail: detectAudioSummary() });
        updateStep('hardware', {
          status: 'scanning',
          detail: 'Tuning layout density & motion preferences...',
        });
        setProgress(58);
      }, 1700)
    );

    // Step 3: Hardware & UI mode (~1700 -> 2550ms)
    timers.push(
      window.setTimeout(() => {
        if (cancelled) return;
        updateStep('hardware', { status: 'done', detail: detectHardwareSummary() });
        updateStep('bridge', {
          status: 'scanning',
          detail: 'Connecting to ./byte-workspace/ local action bridge...',
        });
        setProgress(82);
      }, 2550)
    );

    // Step 4: Local action bridge probe (~2550 -> 3450ms)
    timers.push(
      window.setTimeout(async () => {
        if (cancelled) return;
        const summary = await probeWorkspaceBridge();
        if (cancelled) return;
        updateStep('bridge', { status: 'done', detail: summary });
        setProgress(100);
        setPhase('docking');

        // Smooth dock settle then switch to speaking & speak aloud
        timers.push(
          window.setTimeout(() => {
            if (cancelled) return;
            setPhase('ready');
            setSpokenTriggered(true);
            onSpeakRef.current(CALIBRATED_SPOKEN_LINE);
          }, 420)
        );
      }, 3350)
    );

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  // Automatically enter the workspace smoothly once Bytes finishes speaking (with safe timeout)
  useEffect(() => {
    if (!spokenTriggered) return;

    // Fallback auto-advance if TTS is muted or unsupported
    const maxWait = window.setTimeout(() => {
      finishBoot();
    }, 5200);

    return () => window.clearTimeout(maxWait);
  }, [spokenTriggered]);

  useEffect(() => {
    if (!spokenTriggered || !hasHeardSpeechRef.current || isSpeaking) return;
    const settle = window.setTimeout(() => {
      finishBoot();
    }, 750);
    return () => window.clearTimeout(settle);
  }, [isSpeaking, spokenTriggered]);

  const renderIcon = (icon: ScanStep['icon']) => {
    switch (icon) {
      case 'device':
        return <Monitor className="w-4 h-4 text-cyan-400 shrink-0" />;
      case 'audio':
        return <Mic className="w-4 h-4 text-purple-400 shrink-0" />;
      case 'hardware':
        return <Cpu className="w-4 h-4 text-sky-400 shrink-0" />;
      default:
        return <FolderGit2 className="w-4 h-4 text-emerald-400 shrink-0" />;
    }
  };

  const avatarState = phase === 'ready' ? 'speaking' : 'thinking';

  return (
    <div className="byte-standby-root relative min-h-screen w-full overflow-hidden flex flex-col items-center justify-center px-5 py-8 sm:px-8">
      {/* Top-right compact Lo-Fi Audio Control */}
      {audioControl && (
        <div className="fixed top-4 right-4 sm:top-5 sm:right-6 z-50">
          {audioControl}
        </div>
      )}

      {/* Subtle full-viewport square circuit grid overlay */}
      <div aria-hidden="true" className="byte-bg-grid pointer-events-none fixed inset-0" />

      {/* Soft ambient deep-space radial glow */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 w-[820px] h-[500px] rounded-full opacity-40 blur-[110px]"
          style={{
            background:
              phase === 'ready'
                ? 'radial-gradient(ellipse at 50% 50%, rgba(34, 211, 238, 0.34), rgba(168, 85, 247, 0.24) 52%, transparent 74%)'
                : 'radial-gradient(ellipse at 35% 45%, rgba(168, 85, 247, 0.32), transparent 55%), radial-gradient(ellipse at 65% 50%, rgba(34, 211, 238, 0.32), transparent 60%)',
          }}
        />
      </div>

      <main className="relative z-10 w-full max-w-[680px] flex flex-col items-center text-center">
        {/* Status Eyebrow */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-cyan-400/30 bg-[#0d1020]/85 text-[11px] font-mono uppercase tracking-[0.2em] text-cyan-300 mb-4">
          <Sparkles className="w-3.5 h-3.5 text-purple-400" />
          <span>{phase === 'ready' ? 'system calibrated • online' : 'system calibration'}</span>
        </div>

        {/* Prominent glowing cyan/purple headline */}
        <h1
          className="font-display font-bold tracking-tight leading-[1.2] max-w-xl mb-5 bg-gradient-to-r from-[#22d3ee] via-[#a5b4fc] to-[#a855f7] bg-clip-text text-transparent drop-shadow-[0_0_24px_rgba(34,211,238,0.28)]"
          style={{ fontSize: 'clamp(1.35rem, 3.2vw, 1.95rem)', textWrap: 'balance' }}
        >
          {phase === 'ready'
            ? 'Bytes is synced and docked to your screen'
            : 'Bytes is looking after your PC and adjusting to your system...'}
        </h1>

        {/* Main Glowing Calibration Viewport */}
        <div className="relative w-full mb-5">
          <div
            aria-hidden="true"
            className="byte-card-ambient pointer-events-none absolute -inset-[2px] rounded-[18px] opacity-60"
          />
          <div className="byte-card-border relative rounded-2xl p-[1.5px]">
            <div className="byte-circuit-surface relative rounded-[14.5px] overflow-hidden px-5 py-6 sm:px-7 sm:py-7 flex flex-col items-center">
              <div
                aria-hidden="true"
                className="byte-dot-matrix pointer-events-none absolute inset-0 opacity-60"
              />

              {/* Centered ByteAvatar with smooth docking settle */}
              <div
                className={`relative z-10 flex justify-center transition-transform duration-700 ease-out ${
                  phase === 'docking'
                    ? 'translate-y-1.5 scale-[1.03]'
                    : phase === 'ready'
                      ? 'translate-y-0 scale-[1.04]'
                      : 'translate-y-0 scale-100'
                }`}
              >
                <ByteAvatar
                  state={avatarState}
                  showPedestal
                  className="w-[220px] sm:w-[255px] h-auto"
                />
              </div>

              {/* Clean Subtitle Bubble when calibrated & speaking */}
              {phase === 'ready' && (
                <div
                  role="status"
                  aria-live="polite"
                  className="relative z-10 mt-2 mb-4 max-w-md rounded-2xl border border-cyan-400/45 bg-[#090d1b]/95 px-4 py-3 shadow-[0_0_24px_rgba(34,211,238,0.2)]"
                >
                  <p className="text-sm font-medium text-cyan-100 leading-relaxed">
                    &ldquo;{CALIBRATED_SPOKEN_LINE}&rdquo;
                  </p>
                </div>
              )}

              {/* Thin progress rail */}
              <div className="relative z-10 w-full h-1.5 rounded-full bg-white/10 overflow-hidden mb-5 mt-1">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#a855f7] via-[#38bdf8] to-[#22d3ee] transition-all duration-500 ease-out"
                  style={{ width: `${progress}%` }}
                />
              </div>

              {/* Real Environment Detection Checklist */}
              <ul className="relative z-10 w-full space-y-2.5 text-left">
                {steps.map((step) => (
                  <li
                    key={step.id}
                    className={`flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition-all duration-300 ${
                      step.status === 'done'
                        ? 'border-emerald-400/30 bg-emerald-500/[0.06]'
                        : step.status === 'scanning'
                          ? 'border-cyan-400/40 bg-cyan-500/[0.07]'
                          : 'border-white/8 bg-white/[0.02] opacity-55'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="mt-0.5 shrink-0">
                        {step.status === 'done' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : step.status === 'scanning' ? (
                          <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />
                        ) : (
                          renderIcon(step.icon)
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-100 leading-snug">
                          {step.label}
                        </p>
                        <p
                          className={`text-[11px] font-mono mt-0.5 truncate ${
                            step.status === 'done' ? 'text-cyan-200/85' : 'text-slate-400'
                          }`}
                        >
                          {step.detail}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Clean optional advance button so users never feel stuck */}
        <button
          type="button"
          onClick={finishBoot}
          className={`px-5 py-2.5 rounded-full border text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
            phase === 'ready'
              ? 'border-cyan-400/60 bg-gradient-to-r from-purple-600/85 to-cyan-500/85 text-white shadow-[0_0_22px_rgba(34,211,238,0.28)] hover:from-purple-500 hover:to-cyan-400'
              : 'border-white/15 bg-white/[0.04] text-slate-400 hover:text-slate-200 hover:bg-white/[0.08]'
          }`}
        >
          {phase === 'ready' ? 'Enter Workspace' : 'Skip calibration'}
        </button>
      </main>
    </div>
  );
}
