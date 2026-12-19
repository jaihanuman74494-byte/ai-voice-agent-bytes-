import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ByteState } from '../components/ByteAvatar';

export type ByteAgentPhase = 'idle' | 'thinking' | 'coding' | 'confirm';
export type ByteWakeStatus = 'off' | 'standby' | 'armed';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
  readonly message?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

export interface UseByteVoiceOptions {
  /** Called with a finalized spoken command ready to send to the agent. */
  onCommand?: (transcript: string) => void;
  /** Called the moment a wake phrase ("Hey Bytes" / "Hello Bytes") is heard. */
  onWakeDetected?: () => void;
  /** Called when the 5-second post-wake command window opens or closes. */
  onWakeWindowChange?: (armed: boolean) => void;
  /** Current execution phase from the agent loop. */
  agentPhase?: ByteAgentPhase;
  /** Whether the underlying service is enabled (maps idle/standby). */
  serviceRunning?: boolean;
  /** Enable Spacebar push-to-talk shortcut (disable on standby landing screen). */
  enableSpacebarPtt?: boolean;
  /** Whether passive wake-word listening is active (default true once awake). */
  enableWakeWord?: boolean;
  /** Initial state of the "Always Listen for 'Hey Bytes'" toggle. */
  initialWakeWordEnabled?: boolean;
  /** BCP-47 speech recognition/synthesis language. */
  lang?: string;
  /** Initial muted state for TTS replies. */
  initialMuted?: boolean;
  /** Whether the browser currently has internet connectivity. */
  isOnline?: boolean;
}

export interface UseByteVoiceReturn {
  isSttSupported: boolean;
  isSttOfflineUnavailable: boolean;
  isTtsSupported: boolean;
  usingLocalVoice: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  alwaysListen: boolean;
  wakeWordEnabled: boolean;
  isWakeArmed: boolean;
  wakeStatus: ByteWakeStatus;
  isMuted: boolean;
  interimTranscript: string;
  lastTranscript: string;
  lastSpokenText: string;
  error: string | null;
  byteState: ByteState;
  startListening: () => void;
  stopListening: () => void;
  toggleListening: () => void;
  setAlwaysListen: (value: boolean) => void;
  toggleAlwaysListen: () => void;
  setWakeWordEnabled: (value: boolean) => void;
  toggleWakeWord: () => void;
  speak: (text: string) => void;
  stopSpeaking: () => void;
  toggleMute: () => void;
  setMuted: (value: boolean) => void;
  clearError: () => void;
}

const WAKE_PHRASE_RE = /\b(?:hey|hello)\s+bytes?\b/i;
const WAKE_WINDOW_MS = 5000;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as WindowWithSpeech;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function playWakeChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 587.33, offset: 0, dur: 0.14 }, // D5
      { freq: 880.0, offset: 0.09, dur: 0.22 }, // A5
    ];

    notes.forEach(({ freq, offset, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.linearRampToValueAtTime(0.09, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + dur + 0.03);
    });

    window.setTimeout(() => {
      void ctx.close();
    }, 550);
  } catch {
    // Ignore audio context edge cases
  }
}

function extractCommandAfterWakePhrase(text: string): {
  matched: boolean;
  remainder: string;
} {
  const match = WAKE_PHRASE_RE.exec(text);
  if (!match) return { matched: false, remainder: '' };
  const after = text
    .slice(match.index + match[0].length)
    .replace(/^[,.:!?\s-]+/, '')
    .trim();
  return { matched: true, remainder: after };
}

function pickCrispVoice(
  voices: SpeechSynthesisVoice[],
  lang: string,
  preferLocal = false
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const langPrefix = lang.toLowerCase().split('-')[0];
  const langMatching = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const localPool = (langMatching.length ? langMatching : voices).filter((v) => v.localService);

  // When offline, strictly prefer local OS system voices so TTS never hangs on cloud voices
  const pool =
    preferLocal && localPool.length > 0
      ? localPool
      : langMatching.length
        ? langMatching
        : voices;

  const preferredNames = preferLocal
    ? ['samantha', 'daniel', 'alex', 'karen', 'moira', 'zira', 'david', 'aria', 'natural', 'enhanced']
    : [
        'google us english',
        'google uk english female',
        'samantha',
        'daniel',
        'aria',
        'jenny',
        'ava',
        'natural',
        'enhanced',
        'neural',
      ];

  for (const hint of preferredNames) {
    const found = pool.find((v) => v.name.toLowerCase().includes(hint));
    if (found) return found;
  }

  return pool.find((v) => v.default) ?? pool[0] ?? null;
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    target.isContentEditable
  );
}

export function useByteVoice({
  onCommand,
  onWakeDetected,
  onWakeWindowChange,
  agentPhase = 'idle',
  serviceRunning = true,
  enableSpacebarPtt = true,
  enableWakeWord = true,
  initialWakeWordEnabled = true,
  lang = 'en-US',
  initialMuted = false,
  isOnline = true,
}: UseByteVoiceOptions = {}): UseByteVoiceReturn {
  const recognitionCtor = useMemo(() => getSpeechRecognitionCtor(), []);
  const isSttSupported = recognitionCtor !== null;
  const isTtsSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [alwaysListen, setAlwaysListenState] = useState(false);
  const [wakeWordEnabled, setWakeWordEnabledState] = useState(initialWakeWordEnabled);
  const [isWakeArmed, setIsWakeArmed] = useState(false);
  const [isMuted, setIsMuted] = useState(initialMuted);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [lastTranscript, setLastTranscript] = useState('');
  const [lastSpokenText, setLastSpokenText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSttOfflineUnavailable, setIsSttOfflineUnavailable] = useState(false);
  const [usingLocalVoice, setUsingLocalVoice] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const alwaysListenRef = useRef(alwaysListen);
  const wakeWordActiveRef = useRef(wakeWordEnabled && enableWakeWord);
  const isWakeArmedRef = useRef(false);
  const isMutedRef = useRef(isMuted);
  const isOnlineRef = useRef(isOnline);
  const sttOfflineRef = useRef(false);
  const isListeningRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const manuallyStoppedRef = useRef(false);
  const permissionDeniedRef = useRef(false);
  const spaceHeldRef = useRef(false);
  const interimRef = useRef('');
  const pendingFinalRef = useRef('');
  const restartTimerRef = useRef<number | null>(null);
  const wakeTimeoutRef = useRef<number | null>(null);
  const lastChimeAtRef = useRef<number>(0);

  const onCommandRef = useRef(onCommand);
  const onWakeDetectedRef = useRef(onWakeDetected);
  const onWakeWindowChangeRef = useRef(onWakeWindowChange);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    onCommandRef.current = onCommand;
  }, [onCommand]);

  useEffect(() => {
    onWakeDetectedRef.current = onWakeDetected;
  }, [onWakeDetected]);

  useEffect(() => {
    onWakeWindowChangeRef.current = onWakeWindowChange;
  }, [onWakeWindowChange]);

  useEffect(() => {
    alwaysListenRef.current = alwaysListen;
  }, [alwaysListen]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    wakeWordActiveRef.current = wakeWordEnabled && enableWakeWord;
  }, [enableWakeWord, wakeWordEnabled]);

  useEffect(() => {
    isOnlineRef.current = isOnline;
    if (isOnline && sttOfflineRef.current) {
      sttOfflineRef.current = false;
      setIsSttOfflineUnavailable(false);
      setError(null);
    } else if (!isOnline) {
      sttOfflineRef.current = false;
    }
  }, [isOnline]);

  // Preload speechSynthesis voices
  useEffect(() => {
    if (!isTtsSupported) return;
    const synth = window.speechSynthesis;
    const loadVoices = () => {
      voicesRef.current = synth.getVoices();
    };
    loadVoices();
    synth.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      synth.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [isTtsSupported]);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const clearWakeTimeout = useCallback(() => {
    if (wakeTimeoutRef.current !== null) {
      window.clearTimeout(wakeTimeoutRef.current);
      wakeTimeoutRef.current = null;
    }
  }, []);

  const setWakeArmed = useCallback(
    (next: boolean) => {
      if (isWakeArmedRef.current === next) return;
      isWakeArmedRef.current = next;
      setIsWakeArmed(next);
      onWakeWindowChangeRef.current?.(next);
    },
    []
  );

  const stopSpeaking = useCallback(() => {
    if (!isTtsSupported) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore synth cancel edge cases
    }
    isSpeakingRef.current = false;
    setIsSpeaking(false);
  }, [isTtsSupported]);

  const speak = useCallback(
    (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      setLastSpokenText(cleaned);

      if (!isTtsSupported || isMutedRef.current) return;

      try {
        const synth = window.speechSynthesis;
        synth.cancel();

        const utterance = new SpeechSynthesisUtterance(cleaned);
        utterance.lang = lang;
        utterance.rate = 1.04;
        utterance.pitch = 1.02;

        const available = voicesRef.current.length
          ? voicesRef.current
          : synth.getVoices();
        const preferLocal =
          !isOnlineRef.current || (typeof navigator !== 'undefined' && !navigator.onLine);
        const chosen = pickCrispVoice(available, lang, preferLocal);
        if (chosen) {
          utterance.voice = chosen;
          setUsingLocalVoice(Boolean(chosen.localService));
        } else {
          setUsingLocalVoice(preferLocal);
        }

        utterance.onstart = () => {
          isSpeakingRef.current = true;
          setIsSpeaking(true);
        };
        utterance.onend = () => {
          isSpeakingRef.current = false;
          setIsSpeaking(false);
        };
        utterance.onerror = () => {
          isSpeakingRef.current = false;
          setIsSpeaking(false);
        };

        synth.speak(utterance);
      } catch {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
      }
    },
    [isTtsSupported, lang]
  );

  const dispatchCommand = useCallback(
    (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;
      clearWakeTimeout();
      setWakeArmed(false);
      setLastTranscript(trimmed);
      setInterimTranscript('');
      interimRef.current = '';
      pendingFinalRef.current = '';
      onCommandRef.current?.(trimmed);
    },
    [clearWakeTimeout, setWakeArmed]
  );

  const armWakeWindow = useCallback(() => {
    const now = Date.now();
    // Prevent re-chiming repeatedly on consecutive interim frames
    if (!isWakeArmedRef.current && now - lastChimeAtRef.current > 900) {
      lastChimeAtRef.current = now;
      playWakeChime();
      if (isSpeakingRef.current) {
        stopSpeaking();
      }
      onWakeDetectedRef.current?.();
    }
    setWakeArmed(true);
    clearWakeTimeout();
    wakeTimeoutRef.current = window.setTimeout(() => {
      setWakeArmed(false);
      setInterimTranscript('');
      interimRef.current = '';
      pendingFinalRef.current = '';
    }, WAKE_WINDOW_MS);
  }, [clearWakeTimeout, setWakeArmed, stopSpeaking]);

  const stopListening = useCallback(() => {
    clearRestartTimer();
    clearWakeTimeout();
    setWakeArmed(false);
    manuallyStoppedRef.current = true;
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // ignore if already stopped
      }
    }
    const buffered = `${pendingFinalRef.current} ${interimRef.current}`.trim();
    if (buffered && !alwaysListenRef.current && !wakeWordActiveRef.current) {
      dispatchCommand(buffered);
    } else {
      setInterimTranscript('');
      interimRef.current = '';
      pendingFinalRef.current = '';
    }
    isListeningRef.current = false;
    setIsListening(false);
  }, [clearRestartTimer, clearWakeTimeout, dispatchCommand, setWakeArmed]);

  const startListening = useCallback(
    (isPassiveWakeStart = false) => {
      if (!isPassiveWakeStart) {
        setError(null);
      }
      clearRestartTimer();

      if (!recognitionCtor) {
        if (!isPassiveWakeStart) {
          setError('Speech recognition is not supported in this browser. Use text input instead.');
        }
        return;
      }

      const browserOffline =
        !isOnlineRef.current || (typeof navigator !== 'undefined' && !navigator.onLine);
      if (browserOffline && isPassiveWakeStart) {
        // Avoid noisy cloud STT retry loops while offline; keep text input instant
        sttOfflineRef.current = true;
        setIsSttOfflineUnavailable(true);
        return;
      }

      if (permissionDeniedRef.current && isPassiveWakeStart) return;

      // Barge-in when user explicitly clicks the mic
      if (!isPassiveWakeStart && isSpeakingRef.current) {
        stopSpeaking();
      }

      if (isListeningRef.current && recognitionRef.current) {
        if (!isPassiveWakeStart) {
          armWakeWindow();
        }
        return;
      }

      manuallyStoppedRef.current = false;
      pendingFinalRef.current = '';
      interimRef.current = '';
      if (!isPassiveWakeStart) {
        setInterimTranscript('');
      }

      let rec = recognitionRef.current;
      if (!rec) {
        rec = new recognitionCtor();
        recognitionRef.current = rec;
      }

      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        isListeningRef.current = true;
        setIsListening(true);
      };

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        let finalChunk = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const phrase = result[0]?.transcript ?? '';
          if (result.isFinal) {
            finalChunk += `${phrase} `;
          } else {
            interim += phrase;
          }
        }

        const cleanInterim = interim.trim();
        const cleanFinal = finalChunk.trim();

        // Check passive wake-word mode vs direct listening mode
        const directMode = alwaysListenRef.current || spaceHeldRef.current;
        const wakeModeOnly = !directMode && wakeWordActiveRef.current;

        if (wakeModeOnly) {
          // Scan interim transcript for wake phrase ("Hey Bytes" / "Hello Bytes")
          if (cleanInterim) {
            const interimCheck = extractCommandAfterWakePhrase(cleanInterim);
            if (interimCheck.matched) {
              armWakeWindow();
              interimRef.current = interimCheck.remainder || 'Listening for your command...';
              setInterimTranscript(interimCheck.remainder || 'Listening...');
            } else if (isWakeArmedRef.current) {
              // Refresh 5s countdown while user is actively speaking
              armWakeWindow();
              interimRef.current = cleanInterim;
              setInterimTranscript(cleanInterim);
            }
          }

          // Handle finalized utterance in wake-word mode
          if (cleanFinal) {
            const finalCheck = extractCommandAfterWakePhrase(cleanFinal);
            if (finalCheck.matched) {
              if (finalCheck.remainder) {
                playWakeChime();
                onWakeDetectedRef.current?.();
                dispatchCommand(finalCheck.remainder);
              } else {
                // Only said "Hey Bytes" — keep listening for up to 5 seconds
                armWakeWindow();
                setInterimTranscript('Listening... say your command');
              }
            } else if (isWakeArmedRef.current) {
              dispatchCommand(cleanFinal);
            }
          }
          return;
        }

        // Direct listening mode (click Mic, Spacebar PTT, or Always Listen)
        if (isSpeakingRef.current) {
          stopSpeaking();
        }

        if (cleanInterim) {
          interimRef.current = cleanInterim;
          setInterimTranscript(cleanInterim);
        } else if (!cleanFinal) {
          interimRef.current = '';
          setInterimTranscript('');
        }

        if (cleanFinal) {
          if (alwaysListenRef.current) {
            const wakeTrimmed = extractCommandAfterWakePhrase(cleanFinal);
            dispatchCommand(
              wakeTrimmed.matched && wakeTrimmed.remainder ? wakeTrimmed.remainder : cleanFinal
            );
          } else {
            pendingFinalRef.current = `${pendingFinalRef.current} ${cleanFinal}`.trim();
            setInterimTranscript(pendingFinalRef.current);
            if (!spaceHeldRef.current) {
              manuallyStoppedRef.current = true;
              try {
                rec?.stop();
              } catch {
                // ignore
              }
              dispatchCommand(pendingFinalRef.current);
            }
          }
        }
      };

      rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === 'no-speech' || event.error === 'aborted') {
          return;
        }
        if (event.error === 'network') {
          sttOfflineRef.current = true;
          setIsSttOfflineUnavailable(true);
          if (!isPassiveWakeStart) {
            setError(
              'Speech recognition needs internet in this browser. Type your command below — local voice replies still work offline.'
            );
          }
          return;
        }
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          permissionDeniedRef.current = true;
          alwaysListenRef.current = false;
          setAlwaysListenState(false);
          setWakeWordEnabledState(false);
          wakeWordActiveRef.current = false;
          manuallyStoppedRef.current = true;
          setError('Microphone permission is blocked. Allow microphone access or use text input.');
          return;
        }
        if (!isPassiveWakeStart) {
          setError(`Voice input error: ${event.error}`);
        }
      };

      rec.onend = () => {
        isListeningRef.current = false;
        setIsListening(false);

        if (pendingFinalRef.current.trim()) {
          dispatchCommand(pendingFinalRef.current);
        }

        const shouldKeepListening =
          (alwaysListenRef.current || wakeWordActiveRef.current) &&
          !manuallyStoppedRef.current &&
          !permissionDeniedRef.current &&
          !sttOfflineRef.current &&
          isOnlineRef.current;

        if (shouldKeepListening) {
          clearRestartTimer();
          restartTimerRef.current = window.setTimeout(() => {
            if (
              (alwaysListenRef.current || wakeWordActiveRef.current) &&
              !manuallyStoppedRef.current &&
              !permissionDeniedRef.current &&
              !sttOfflineRef.current &&
              isOnlineRef.current
            ) {
              startListening(wakeWordActiveRef.current && !alwaysListenRef.current);
            }
          }, 320);
        }
      };

      try {
        rec.start();
      } catch {
        clearRestartTimer();
        restartTimerRef.current = window.setTimeout(() => {
          try {
            rec?.start();
          } catch {
            if (!isPassiveWakeStart) {
              setError('Could not start microphone. Please try again or type below.');
            }
          }
        }, 220);
      }
    },
    [
      armWakeWindow,
      clearRestartTimer,
      dispatchCommand,
      lang,
      recognitionCtor,
      stopSpeaking,
    ]
  );

  // Automatically start passive "Hey Bytes" listening once awake (when enabled & online)
  useEffect(() => {
    if (!isSttSupported) return;
    if (enableWakeWord && wakeWordEnabled && !permissionDeniedRef.current && isOnline && !sttOfflineRef.current) {
      startListening(true);
    } else if (!alwaysListenRef.current && !spaceHeldRef.current && isListeningRef.current) {
      stopListening();
    }
  }, [enableWakeWord, isOnline, isSttSupported, startListening, stopListening, wakeWordEnabled]);

  const toggleListening = useCallback(() => {
    if (isWakeArmedRef.current) {
      clearWakeTimeout();
      setWakeArmed(false);
      setInterimTranscript('');
      return;
    }
    if (isListeningRef.current && !wakeWordActiveRef.current) {
      stopListening();
    } else if (isListeningRef.current && wakeWordActiveRef.current) {
      // Already running passive wake listener — immediately arm the command window!
      armWakeWindow();
    } else {
      startListening(false);
    }
  }, [armWakeWindow, clearWakeTimeout, setWakeArmed, startListening, stopListening]);

  const setAlwaysListen = useCallback(
    (value: boolean) => {
      alwaysListenRef.current = value;
      setAlwaysListenState(value);
      if (value) {
        permissionDeniedRef.current = false;
        startListening(false);
      } else if (!wakeWordActiveRef.current) {
        stopListening();
      }
    },
    [startListening, stopListening]
  );

  const toggleAlwaysListen = useCallback(() => {
    setAlwaysListen(!alwaysListenRef.current);
  }, [setAlwaysListen]);

  const setWakeWordEnabled = useCallback(
    (value: boolean) => {
      wakeWordActiveRef.current = value && enableWakeWord;
      setWakeWordEnabledState(value);
      if (value) {
        permissionDeniedRef.current = false;
        setError(null);
        if (enableWakeWord) {
          startListening(true);
        }
      } else {
        clearWakeTimeout();
        setWakeArmed(false);
        if (!alwaysListenRef.current) {
          stopListening();
        }
      }
    },
    [clearWakeTimeout, enableWakeWord, setWakeArmed, startListening, stopListening]
  );

  const toggleWakeWord = useCallback(() => {
    setWakeWordEnabled(!wakeWordEnabled);
  }, [setWakeWordEnabled, wakeWordEnabled]);

  const setMuted = useCallback(
    (value: boolean) => {
      isMutedRef.current = value;
      setIsMuted(value);
      if (value) stopSpeaking();
    },
    [stopSpeaking]
  );

  const toggleMute = useCallback(() => {
    setMuted(!isMutedRef.current);
  }, [setMuted]);

  const clearError = useCallback(() => setError(null), []);

  // Push-to-talk: hold Spacebar (ignored when typing inside inputs/buttons)
  useEffect(() => {
    if (!enableSpacebarPtt || !isSttSupported) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableElement(event.target)) return;
      if (
        event.target instanceof HTMLButtonElement ||
        event.target instanceof HTMLAnchorElement
      ) {
        return;
      }

      event.preventDefault();
      spaceHeldRef.current = true;
      if (isListeningRef.current && wakeWordActiveRef.current) {
        armWakeWindow();
      } else if (!isListeningRef.current) {
        startListening(false);
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || !spaceHeldRef.current) return;
      event.preventDefault();
      spaceHeldRef.current = false;
      if (!alwaysListenRef.current && !wakeWordActiveRef.current && isListeningRef.current) {
        stopListening();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [armWakeWindow, enableSpacebarPtt, isSttSupported, startListening, stopListening]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearRestartTimer();
      clearWakeTimeout();
      manuallyStoppedRef.current = true;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (isTtsSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [clearRestartTimer, clearWakeTimeout, isTtsSupported]);

  const wakeStatus: ByteWakeStatus = useMemo(() => {
    if (!wakeWordEnabled || !enableWakeWord || !isSttSupported) return 'off';
    if (isWakeArmed) return 'armed';
    return 'standby';
  }, [enableWakeWord, isSttSupported, isWakeArmed, wakeWordEnabled]);

  // Derive ByteAvatar visual state automatically
  const byteState: ByteState = useMemo(() => {
    if (isWakeArmed) return 'listening';
    if (isListening && (alwaysListen || spaceHeldRef.current || !wakeWordActiveRef.current)) {
      return 'listening';
    }
    if (isSpeaking) return 'speaking';
    if (agentPhase === 'confirm') return 'confirm';
    if (agentPhase === 'thinking') return 'thinking';
    if (agentPhase === 'coding') return 'coding';
    if (!serviceRunning) return 'standby';
    return 'idle';
  }, [agentPhase, alwaysListen, isListening, isSpeaking, isWakeArmed, serviceRunning]);

  return {
    isSttSupported,
    isSttOfflineUnavailable,
    isTtsSupported,
    usingLocalVoice,
    isListening,
    isSpeaking,
    alwaysListen,
    wakeWordEnabled,
    isWakeArmed,
    wakeStatus,
    isMuted,
    interimTranscript,
    lastTranscript,
    lastSpokenText,
    error,
    byteState,
    startListening: () => startListening(false),
    stopListening,
    toggleListening,
    setAlwaysListen,
    toggleAlwaysListen,
    setWakeWordEnabled,
    toggleWakeWord,
    speak,
    stopSpeaking,
    toggleMute,
    setMuted,
    clearError,
  };
}
import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechQueueOptions {
  autoReplyEnabled: boolean;
  onStartSpeaking?: () => void;
  onStopSpeaking?: () => void;
  /** Optional ducking hooks connected to src/utils/lofiAudio.ts */
  duckLofi?: (duck: boolean) => void;
}

export function useProactiveSpeechQueue({
  autoReplyEnabled,
  onStartSpeaking,
  onStopSpeaking,
  duckLofi,
}: SpeechQueueOptions) {
  const queueRef = useRef<string[]>([]);
  const isSpeakingRef = useRef(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const processNext = useCallback(() => {
    if (isSpeakingRef.current) return;
    if (queueRef.current.length === 0) return;

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      queueRef.current = [];
      return;
    }

    const nextText = queueRef.current.shift();
    if (!nextText) return;

    isSpeakingRef.current = true;
    setIsSpeaking(true);
    duckLofi?.(true);
    onStartSpeaking?.();

    const utterance = new SpeechSynthesisUtterance(nextText);
    utterance.rate = 1.02;
    utterance.pitch = 1.0;

    const finalize = () => {
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      duckLofi?.(false);
      onStopSpeaking?.();
      // Small breath before speaking the next queued notice
      setTimeout(() => processNext(), 250);
    };

    utterance.onend = finalize;
    utterance.onerror = finalize;

    window.speechSynthesis.speak(utterance);
  }, [duckLofi, onStartSpeaking, onStopSpeaking]);

  const enqueueSpeech = useCallback(
    (text: string) => {
      if (!autoReplyEnabled || !text.trim()) return;
      queueRef.current.push(text.trim());
      processNext();
    },
    [autoReplyEnabled, processNext]
  );

  const clearSpeechQueue = useCallback(() => {
    queueRef.current = [];
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    duckLofi?.(false);
    onStopSpeaking?.();
  }, [duckLofi, onStopSpeaking]);

  useEffect(() => {
    return () => {
      clearSpeechQueue();
    };
  }, [clearSpeechQueue]);

  return {
    isSpeaking,
    enqueueSpeech,
    clearSpeechQueue,
  };
}
