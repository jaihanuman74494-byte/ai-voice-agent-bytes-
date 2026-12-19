import React, { useState } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Radio, Send, Square } from 'lucide-react';
import { ByteAvatar } from './ByteAvatar';
import type { UseByteVoiceReturn } from '../hooks/useByteVoice';

interface ByteVoiceDockProps {
  voice: UseByteVoiceReturn;
  onSubmitText: (text: string) => void;
  isAgentRunning: boolean;
}

const STATE_LABELS: Record<UseByteVoiceReturn['byteState'], string> = {
  standby: 'Standby · enable service to wake Byte',
  idle: 'Ready · click Mic or hold Space',
  listening: 'Listening… speak your command',
  thinking: 'Thinking… planning next step',
  speaking: 'Speaking… start talking to interrupt',
  coding: 'Working… executing on device',
  confirm: 'Needs attention · check safety status',
};

const BORDER_GLOW_CLASSES: Record<UseByteVoiceReturn['byteState'], string> = {
  standby: 'border-slate-700/80',
  idle: 'border-cyan-500/35 shadow-[0_0_24px_rgba(34,211,238,0.12)]',
  listening: 'border-cyan-400/75 shadow-[0_0_28px_rgba(34,211,238,0.28)]',
  thinking: 'border-purple-400/75 shadow-[0_0_28px_rgba(168,85,247,0.28)]',
  speaking: 'border-sky-400/75 shadow-[0_0_28px_rgba(56,189,248,0.26)]',
  coding: 'border-indigo-400/75 shadow-[0_0_28px_rgba(99,102,241,0.26)]',
  confirm: 'border-amber-400/80 shadow-[0_0_28px_rgba(245,158,11,0.28)]',
};

export function ByteVoiceDock({
  voice,
  onSubmitText,
  isAgentRunning,
}: ByteVoiceDockProps) {
  const [fallbackInput, setFallbackInput] = useState('');

  const handleFallbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = fallbackInput.trim();
    if (!trimmed || isAgentRunning) return;
    onSubmitText(trimmed);
    setFallbackInput('');
  };

  const liveCaption =
    voice.interimTranscript ||
    (voice.isSpeaking ? voice.lastSpokenText : '') ||
    (voice.lastTranscript ? `Heard: "${voice.lastTranscript}"` : '');

  return (
    <section
      aria-label="Byte hands-free voice controller"
      className={`rounded-2xl bg-[#0d101f] border p-4 sm:px-5 sm:py-4 text-slate-100 transition-all duration-300 ${BORDER_GLOW_CLASSES[voice.byteState]}`}
    >
      <div className="flex flex-col md:flex-row md:items-center gap-4">
        {/* Live Byte Avatar + Live Transcript below */}
        <div className="flex items-center gap-4 min-w-0 flex-1">
          <div className="shrink-0 w-[92px] flex flex-col items-center">
            <ByteAvatar
              state={voice.byteState}
              showPedestal={false}
              className="w-[88px] h-auto"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-display font-semibold text-white">
                Byte
              </span>
              <span aria-hidden="true" className="text-slate-600 text-xs">
                ·
              </span>
              <span
                className={`text-xs font-medium ${
                  voice.byteState === 'confirm'
                    ? 'text-amber-300'
                    : voice.byteState === 'thinking'
                      ? 'text-purple-300'
                      : voice.byteState === 'listening' || voice.byteState === 'speaking'
                        ? 'text-cyan-300'
                        : 'text-slate-400'
                }`}
              >
                {STATE_LABELS[voice.byteState]}
              </span>
            </div>

            {/* Live interim transcript or spoken reply */}
            <p
              aria-live="polite"
              className={`text-xs sm:text-[13px] truncate ${
                voice.interimTranscript
                  ? 'text-cyan-200 font-medium'
                  : voice.isSpeaking
                    ? 'text-sky-200'
                    : 'text-slate-400'
              }`}
            >
              {liveCaption ||
                (voice.isSttSupported
                  ? 'Say a command like "Open Instagram and swipe to the next reel".'
                  : 'Voice input is unavailable in this browser — type your command below.')}
            </p>

            {voice.error && (
              <div className="flex items-center gap-2 text-[11px] text-amber-300 pt-0.5">
                <span className="truncate">{voice.error}</span>
                <button
                  type="button"
                  onClick={voice.clearError}
                  className="underline hover:text-amber-200 cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Controls: Mic PTT, Always Listen, Mute/Unmute, Stop Speaking */}
        <div className="flex items-center flex-wrap gap-2 shrink-0">
          {voice.isSttSupported && (
            <>
              <button
                type="button"
                onClick={voice.toggleListening}
                aria-pressed={voice.isListening}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-full text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  voice.isListening
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : 'bg-white/5 border-white/15 text-slate-200 hover:border-cyan-400/60 hover:bg-white/10'
                }`}
              >
                {voice.isListening ? (
                  <MicOff className="w-3.5 h-3.5 text-cyan-300" />
                ) : (
                  <Mic className="w-3.5 h-3.5 text-cyan-300" />
                )}
                <span>{voice.isListening ? 'Stop Mic' : 'Talk to Byte'}</span>
              </button>

              <button
                type="button"
                onClick={voice.toggleAlwaysListen}
                aria-pressed={voice.alwaysListen}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-full text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  voice.alwaysListen
                    ? 'bg-purple-500/25 border-purple-400 text-purple-100'
                    : 'bg-white/5 border-white/15 text-slate-300 hover:border-purple-400/60 hover:text-white'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                <span>Always listen</span>
              </button>
            </>
          )}

          {voice.isSpeaking && (
            <button
              type="button"
              onClick={voice.stopSpeaking}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-full text-xs font-medium border border-sky-400/60 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop voice</span>
            </button>
          )}

          {voice.isTtsSupported && (
            <button
              type="button"
              onClick={voice.toggleMute}
              aria-pressed={voice.isMuted}
              aria-label={voice.isMuted ? 'Unmute Byte voice output' : 'Mute Byte voice output'}
              className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-full text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                voice.isMuted
                  ? 'bg-rose-500/15 border-rose-400/50 text-rose-200'
                  : 'bg-white/5 border-white/15 text-slate-300 hover:border-white/30 hover:text-white'
              }`}
            >
              {voice.isMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-cyan-300" />
              )}
              <span>{voice.isMuted ? 'Muted' : 'Voice on'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Graceful fallback text input (shown prominently if SpeechRecognition is unsupported) */}
      {!voice.isSttSupported && (
        <form onSubmit={handleFallbackSubmit} className="mt-3 flex items-center gap-2">
          <input
            type="text"
            value={fallbackInput}
            onChange={(e) => setFallbackInput(e.target.value)}
            placeholder="Type a command for Byte..."
            className="flex-1 min-h-[40px] px-3.5 py-2 rounded-full bg-slate-900/90 border border-white/15 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            disabled={!fallbackInput.trim() || isAgentRunning}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-full bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      )}
    </section>
  );
}
