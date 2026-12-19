import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { ByteStandbyScreen } from './components/ByteStandbyScreen';
import { ByteDeveloperWorkspace } from './components/ByteDeveloperWorkspace';
import { ByteBootSequence } from './components/ByteBootSequence';
import { ByteMiniCompanion } from './components/ByteMiniCompanion';
import { LofiAudioControl } from './components/LofiAudioControl';
import { PWAInstallButton } from './components/PWAInstallButton';
import { lofiAudio } from './utils/lofiAudio';
import { ByteAgentPhase, useByteVoice } from './hooks/useByteVoice';
import { useNetworkStatus } from './hooks/useNetworkStatus';

type BootPhase = 'standby' | 'booting' | 'awake';

export default function App() {
  const [bootPhase, setBootPhase] = useState<BootPhase>('standby');
  const [agentPhase, setAgentPhase] = useState<ByteAgentPhase>('idle');
  const workspaceCommandRef = useRef<((cmd: string) => void) | null>(null);

  const [lofiEnabled, setLofiEnabled] = useState<boolean>(true);
  const [lofiVolume, setLofiVolume] = useState<number>(0.42);
  const [isMiniCompanion, setIsMiniCompanion] = useState<boolean>(false);
  const [restoreAnimActive, setRestoreAnimActive] = useState<boolean>(false);

  const handleToggleMiniCompanion = useCallback((next: boolean) => {
    setIsMiniCompanion(next);
    if (!next) {
      setRestoreAnimActive(true);
      window.setTimeout(() => setRestoreAnimActive(false), 320);
    }
  }, []);

  const { isOnline } = useNetworkStatus();

  const byteVoice = useByteVoice({
    onCommand: (spoken) => {
      workspaceCommandRef.current?.(spoken);
    },
    agentPhase,
    serviceRunning: true,
    enableSpacebarPtt: bootPhase === 'awake',
    enableWakeWord: bootPhase === 'awake',
    initialWakeWordEnabled: true,
    onWakeDetected: () => lofiAudio.setDucked(true),
    initialMuted: false,
    isOnline,
  });

  useEffect(() => {
    lofiAudio.setDucked(byteVoice.isSpeaking || byteVoice.isWakeArmed);
  }, [byteVoice.isSpeaking, byteVoice.isWakeArmed]);

  const handleToggleLofi = useCallback(() => {
    setLofiEnabled((prev) => {
      const next = !prev;
      lofiAudio.setEnabled(next);
      return next;
    });
  }, []);

  const handleLofiVolumeChange = useCallback((nextVolume: number) => {
    setLofiVolume(nextVolume);
    lofiAudio.setVolume(nextVolume);
  }, []);

  const handleFirstInteractionAudio = useCallback(() => {
    if (lofiEnabled) {
      lofiAudio.start();
    }
  }, [lofiEnabled]);

  const handleWakeStart = useCallback(() => {
    if (lofiEnabled) {
      lofiAudio.start();
    }
  }, [lofiEnabled]);

  const handleCalibratedSpeak = useCallback(
    (line: string) => {
      byteVoice.speak(line);
    },
    [byteVoice]
  );

  const audioControlElement = (
    <LofiAudioControl
      enabled={lofiEnabled}
      volume={lofiVolume}
      isDucked={byteVoice.isSpeaking}
      onToggle={handleToggleLofi}
      onVolumeChange={handleLofiVolumeChange}
    />
  );

  if (bootPhase === 'standby') {
    return (
      <ByteStandbyScreen
        onWake={() => setBootPhase('booting')}
        onWakeStart={handleWakeStart}
        onFirstInteraction={handleFirstInteractionAudio}
        audioControl={audioControlElement}
      />
    );
  }

  if (bootPhase === 'booting') {
    return (
      <ByteBootSequence
        isSpeaking={byteVoice.isSpeaking}
        onSpeakCalibrated={handleCalibratedSpeak}
        onComplete={() => setBootPhase('awake')}
        audioControl={audioControlElement}
      />
    );
  }

  return (
    <div className="min-h-screen cyber-void text-[#eef6ff] flex flex-col relative overflow-x-clip">
      {/* Cyber Grid & Faint Animated Scanlines */}
      <div
        aria-hidden="true"
        className="cyber-grid-bg fixed inset-0 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="cyber-scanlines fixed inset-0 pointer-events-none opacity-65"
      />
      {/* Subtle Ambient Corner Glows */}
      <div
        aria-hidden="true"
        className="fixed -top-40 -left-32 w-[420px] h-[420px] rounded-full bg-[#00f0ff]/[0.07] blur-[120px] pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="fixed -bottom-48 -right-32 w-[460px] h-[460px] rounded-full bg-[#ff2a85]/[0.06] blur-[130px] pointer-events-none"
      />

      {/* Cyberpunk Top HUD Bar */}
      <header
        aria-hidden={isMiniCompanion}
        className={`sticky top-0 z-40 bg-[#07080f]/86 backdrop-blur-xl transition-all duration-200 ease-out ${
          isMiniCompanion
            ? 'h-0 opacity-0 border-b-0 pointer-events-none overflow-hidden'
            : 'border-b border-[#00f0ff]/20 opacity-100'
        }`}
      >
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-[#00f0ff]/60 via-[#a855f7]/45 to-[#ff2a85]/55 pointer-events-none"
        />
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setBootPhase('standby')}
            className="text-lg font-display font-bold tracking-tight whitespace-nowrap shrink-0 flex items-center gap-2.5 cursor-pointer"
          >
            <span className="bg-gradient-to-r from-[#00f0ff] via-[#a855f7] to-[#ff2a85] bg-clip-text text-transparent">
              Byte
            </span>
            <span className="hidden sm:inline text-[11px] font-mono text-slate-400 tracking-wider">
              Launcher
            </span>
          </button>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => handleToggleMiniCompanion(true)}
              aria-pressed={isMiniCompanion}
              aria-label="Enable Mini Companion mode"
              title="Mini Companion"
              className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 border border-[#00f0ff]/35 bg-[#00f0ff]/[0.08] hover:bg-[#00f0ff]/[0.16] hover:border-[#00f0ff]/75 text-[#d9fcff] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5 shrink-0 text-[#00f0ff]" />
              <span className="hidden sm:inline">Mini Companion</span>
            </button>
            {audioControlElement}
          </div>
        </div>
      </header>

      {/* Main Content (kept mounted during Mini Companion mode so voice/tasks/autofix stay live) */}
      <main
        aria-hidden={isMiniCompanion}
        className={`relative z-10 flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 transition-all duration-200 ease-out origin-bottom-right ${
          isMiniCompanion
            ? 'max-h-0 py-0 opacity-0 scale-[0.97] pointer-events-none overflow-hidden'
            : `py-6 sm:py-7 opacity-100 scale-100 ${restoreAnimActive ? 'byte-workspace-restore' : ''}`
        }`}
      >
        <ByteDeveloperWorkspace
          voice={byteVoice}
          isOnline={isOnline}
          onPhaseChange={setAgentPhase}
          activeCommandRef={workspaceCommandRef}
          onReturnStandby={() => setBootPhase('standby')}
        />
      </main>

      {/* Collapsed Mini Companion Overlay */}
      {isMiniCompanion && (
        <>
          <div className="fixed inset-0 z-30 flex items-center justify-center px-6">
            <div className="text-center max-w-sm space-y-4">
              <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#00f0ff]/85">
                Mini Companion Active
              </p>
              <p className="text-sm text-slate-300 leading-relaxed">
                Byte is floating over your screen. Drag the HUD anywhere, talk hands-free, or restore the full launcher.
              </p>
              <button
                type="button"
                onClick={() => handleToggleMiniCompanion(false)}
                className="cyber-chamfer-sm inline-flex items-center gap-2 px-4 py-2.5 border border-[#00f0ff]/45 bg-[#00f0ff]/12 hover:bg-[#00f0ff]/22 text-[#e6fcff] text-xs font-medium transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5 text-[#00f0ff]" />
                <span>Restore Workspace</span>
              </button>
            </div>
          </div>

          <ByteMiniCompanion
            voice={byteVoice}
            activeTabLabel="Launcher"
            onExpand={() => handleToggleMiniCompanion(false)}
          />
        </>
      )}
    </div>
  );
}
