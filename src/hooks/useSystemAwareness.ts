import { useCallback, useEffect, useRef, useState } from 'react';

export type SystemEventType =
  | 'resource_alert'
  | 'desktop_file_event'
  | 'task_complete'
  | 'system_notice'
  | 'battery_event'
  | 'network_event'
  | 'visibility_event';

export type SystemSeverity = 'info' | 'warning' | 'critical';

export interface SystemAwarenessEvent {
  id: string;
  type: SystemEventType;
  severity: SystemSeverity;
  title: string;
  message: string;
  source: string;
  timestamp: string;
  meta?: Record<string, string | number | boolean | null>;
}

export interface SystemStatusSnapshot {
  timestamp: string;
  platform: string;
  arch: string;
  hostname: string;
  uptimeSec: number;
  cpuPercent: number;
  cpuCores: number;
  loadAvg1m: number;
  ramUsedPercent: number;
  freeRamMB: number;
  totalRamMB: number;
  diskFreeGB: number | null;
  watchedPaths: Array<{ scope: 'desktop' | 'workspace'; path: string; active: boolean }>;
  activeClients: number;
  thresholds: { cpuPercent: number; ramUsedPercent: number };
}

export interface BatteryState {
  supported: boolean;
  levelPercent: number | null;
  charging: boolean | null;
}

export type StreamConnectionState = 'connecting' | 'live' | 'polling' | 'offline';

export interface UseSystemAwarenessOptions {
  /** Called for unmuted, non-throttled alerts (useful for Byte voice/subtitle surfacing). */
  onAlert?: (event: SystemAwarenessEvent) => void;
  /** Minimum milliseconds between identical alert types/keys (default 60s). */
  cooldownMs?: number;
  /** Maximum rolling events kept in memory (default 40). */
  maxEvents?: number;
}

export interface UseSystemAwarenessReturn {
  events: SystemAwarenessEvent[];
  status: SystemStatusSnapshot | null;
  connectionState: StreamConnectionState;
  battery: BatteryState;
  isOnline: boolean;
  isTabVisible: boolean;
  isWindowFocused: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  muteAlerts: boolean;
  setMuteAlerts: (muted: boolean) => void;
  toggleMuteAlerts: () => void;
  requestNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
  clearEvents: () => void;
  refreshStatus: () => Promise<void>;
  sendNotice: (
    title: string,
    message: string,
    severity?: SystemSeverity
  ) => Promise<boolean>;
}

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

interface NavigatorWithBattery extends Navigator {
  getBattery?: () => Promise<BatteryManagerLike>;
}

const MUTE_STORAGE_KEY = 'byte_system_alerts_muted_v1';
const DEFAULT_COOLDOWN_MS = 60_000;
const DEFAULT_MAX_EVENTS = 40;
const IDLE_RETURN_THRESHOLD_MS = 60_000;
const MAX_RECONNECT_MS = 15_000;
const POLL_FALLBACK_INTERVAL_MS = 12_000;

function readInitialMute(): boolean {
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

function makeClientEventId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function throttleKeyForEvent(event: SystemAwarenessEvent): string {
  const metric = event.meta?.metric;
  if (event.type === 'resource_alert' && typeof metric === 'string') {
    return `${event.type}:${metric}`;
  }
  if (event.type === 'desktop_file_event') {
    const scope = typeof event.meta?.scope === 'string' ? event.meta.scope : 'fs';
    const name = typeof event.meta?.name === 'string' ? event.meta.name : event.title;
    return `${event.type}:${scope}:${name}`;
  }
  return `${event.type}:${event.title.toLowerCase()}`;
}

export function useSystemAwareness(
  options: UseSystemAwarenessOptions = {}
): UseSystemAwarenessReturn {
  const {
    onAlert,
    cooldownMs = DEFAULT_COOLDOWN_MS,
    maxEvents = DEFAULT_MAX_EVENTS,
  } = options;

  const [events, setEvents] = useState<SystemAwarenessEvent[]>([]);
  const [status, setStatus] = useState<SystemStatusSnapshot | null>(null);
  const [connectionState, setConnectionState] = useState<StreamConnectionState>('connecting');
  const [battery, setBattery] = useState<BatteryState>({
    supported: false,
    levelPercent: null,
    charging: null,
  });
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isTabVisible, setIsTabVisible] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true
  );
  const [isWindowFocused, setIsWindowFocused] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hasFocus() : true
  );
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getNotificationPermission());
  const [muteAlerts, setMuteAlertsState] = useState<boolean>(() => readInitialMute());

  const seenIdsRef = useRef<Set<string>>(new Set());
  const throttleMapRef = useRef<Map<string, number>>(new Map());
  const onAlertRef = useRef(onAlert);
  const muteAlertsRef = useRef(muteAlerts);
  const notificationPermissionRef = useRef(notificationPermission);
  const awaySinceRef = useRef<number | null>(null);

  useEffect(() => {
    onAlertRef.current = onAlert;
  }, [onAlert]);

  useEffect(() => {
    muteAlertsRef.current = muteAlerts;
  }, [muteAlerts]);

  useEffect(() => {
    notificationPermissionRef.current = notificationPermission;
  }, [notificationPermission]);

  const setMuteAlerts = useCallback((muted: boolean) => {
    setMuteAlertsState(muted);
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, String(muted));
    } catch {
      // Ignore storage quota / privacy mode failures
    }
  }, []);

  const toggleMuteAlerts = useCallback(() => {
    setMuteAlerts(!muteAlertsRef.current);
  }, [setMuteAlerts]);

  const clearEvents = useCallback(() => {
    setEvents([]);
  }, []);

  const maybeNotify = useCallback(
    (event: SystemAwarenessEvent) => {
      if (muteAlertsRef.current) return;
      const now = Date.now();
      const key = throttleKeyForEvent(event);
      const last = throttleMapRef.current.get(key) ?? 0;
      if (now - last < cooldownMs) return;
      throttleMapRef.current.set(key, now);

      onAlertRef.current?.(event);

      // Surface browser-native Notification for critical/warning alerts when permitted
      if (
        (event.severity === 'critical' || event.severity === 'warning') &&
        notificationPermissionRef.current === 'granted' &&
        typeof Notification !== 'undefined'
      ) {
        try {
          new Notification(event.title, {
            body: event.message,
            tag: key,
            silent: false,
          });
        } catch {
          // Ignore browser restrictions on Notification constructor
        }
      }
    },
    [cooldownMs]
  );

  const pushEvent = useCallback(
    (event: SystemAwarenessEvent, notify: boolean) => {
      if (!event?.id || seenIdsRef.current.has(event.id)) return;
      seenIdsRef.current.add(event.id);
      if (seenIdsRef.current.size > maxEvents * 4) {
        const recentIds = Array.from(seenIdsRef.current).slice(-maxEvents * 2);
        seenIdsRef.current = new Set(recentIds);
      }

      setEvents((prev) => {
        if (prev.some((e) => e.id === event.id)) return prev;
        return [event, ...prev].slice(0, maxEvents);
      });

      if (notify) {
        maybeNotify(event);
      }
    },
    [maxEvents, maybeNotify]
  );

  const ingestInitialPayload = useCallback(
    (payload: { status?: SystemStatusSnapshot; recentEvents?: SystemAwarenessEvent[] }) => {
      if (payload.status) {
        setStatus(payload.status);
      }
      if (Array.isArray(payload.recentEvents) && payload.recentEvents.length > 0) {
        const ordered = [...payload.recentEvents].reverse();
        for (const ev of ordered) {
          pushEvent(ev, false);
        }
      }
    },
    [pushEvent]
  );

  const refreshStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/system/status', { cache: 'no-store' });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        status?: SystemStatusSnapshot;
        recentEvents?: SystemAwarenessEvent[];
      };
      ingestInitialPayload(data);
    } catch {
      // Backend unreachable or offline
    }
  }, [ingestInitialPayload]);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return 'unsupported';
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      return result;
    } catch {
      return Notification.permission;
    }
  }, []);

  const sendNotice = useCallback(
    async (
      title: string,
      message: string,
      severity: SystemSeverity = 'info'
    ): Promise<boolean> => {
      try {
        const resp = await fetch('/api/system/notify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title,
            message,
            severity,
            source: 'byte-workspace',
          }),
        });
        return resp.ok;
      } catch {
        return false;
      }
    },
    []
  );

  // 1. Server-Sent Events stream with auto-reconnect & polling fallback
  useEffect(() => {
    let disposed = false;
    let source: EventSource | null = null;
    let reconnectTimer: number | null = null;
    let pollTimer: number | null = null;
    let reconnectAttempt = 0;

    const clearTimers = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const startPollingFallback = () => {
      if (pollTimer !== null || disposed) return;
      setConnectionState(navigator.onLine ? 'polling' : 'offline');
      void refreshStatus();
      pollTimer = window.setInterval(() => {
        if (!disposed) {
          void refreshStatus();
        }
      }, POLL_FALLBACK_INTERVAL_MS);
    };

    const stopPollingFallback = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const handleServerEvent = (e: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(e.data) as SystemAwarenessEvent;
        if (parsed && parsed.id) {
          pushEvent(parsed, true);
        }
      } catch {
        // Ignore malformed SSE payload
      }
    };

    const connect = () => {
      if (disposed) return;
      if (typeof EventSource === 'undefined') {
        startPollingFallback();
        return;
      }

      setConnectionState((prev) => (prev === 'live' ? 'live' : 'connecting'));

      const es = new EventSource('/api/system/events');
      source = es;

      es.addEventListener('init', (e) => {
        if (disposed) return;
        reconnectAttempt = 0;
        stopPollingFallback();
        setConnectionState('live');
        try {
          const parsed = JSON.parse((e as MessageEvent<string>).data) as {
            status?: SystemStatusSnapshot;
            recentEvents?: SystemAwarenessEvent[];
          };
          ingestInitialPayload(parsed);
        } catch {
          // Ignore malformed init payload
        }
      });

      es.addEventListener('heartbeat', (e) => {
        if (disposed) return;
        setConnectionState('live');
        try {
          const snap = JSON.parse((e as MessageEvent<string>).data) as SystemStatusSnapshot;
          setStatus(snap);
        } catch {
          // Ignore malformed heartbeat payload
        }
      });

      es.addEventListener('resource_alert', (e) => handleServerEvent(e as MessageEvent<string>));
      es.addEventListener('desktop_file_event', (e) => handleServerEvent(e as MessageEvent<string>));
      es.addEventListener('task_complete', (e) => handleServerEvent(e as MessageEvent<string>));
      es.addEventListener('system_notice', (e) => handleServerEvent(e as MessageEvent<string>));

      es.onerror = () => {
        if (disposed) return;
        es.close();
        if (source === es) source = null;
        startPollingFallback();
        const delay = Math.min(MAX_RECONNECT_MS, 2000 * 2 ** reconnectAttempt);
        reconnectAttempt += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      disposed = true;
      clearTimers();
      source?.close();
    };
  }, [ingestInitialPayload, pushEvent, refreshStatus]);

  // 2. Browser-native Online / Offline monitoring
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      pushEvent(
        {
          id: makeClientEventId('net-on'),
          type: 'network_event',
          severity: 'info',
          title: 'Back online',
          message: 'Internet connection restored. Online search and cloud tools are available.',
          source: 'browser',
          timestamp: new Date().toISOString(),
        },
        true
      );
      void refreshStatus();
    };

    const onOffline = () => {
      setIsOnline(false);
      setConnectionState('offline');
      pushEvent(
        {
          id: makeClientEventId('net-off'),
          type: 'network_event',
          severity: 'warning',
          title: 'Offline mode active',
          message: 'Connection lost. Byte switched to local offline tools and memory.',
          source: 'browser',
          timestamp: new Date().toISOString(),
        },
        true
      );
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [pushEvent, refreshStatus]);

  // 3. Browser-native Battery monitoring (when supported)
  useEffect(() => {
    const nav = navigator as NavigatorWithBattery;
    if (typeof nav.getBattery !== 'function') return;

    let cancelled = false;
    let manager: BatteryManagerLike | null = null;
    let lowBatteryWarned = false;

    const syncBattery = (emitChangeEvent: boolean) => {
      if (!manager || cancelled) return;
      const levelPercent = Math.round(manager.level * 100);
      const charging = Boolean(manager.charging);
      setBattery({ supported: true, levelPercent, charging });

      if (emitChangeEvent && !charging && levelPercent <= 20 && !lowBatteryWarned) {
        lowBatteryWarned = true;
        pushEvent(
          {
            id: makeClientEventId('bat-low'),
            type: 'battery_event',
            severity: levelPercent <= 10 ? 'critical' : 'warning',
            title: `Low battery (${levelPercent}%)`,
            message: 'Consider plugging in your charger soon.',
            source: 'browser-battery',
            timestamp: new Date().toISOString(),
            meta: { levelPercent, charging },
          },
          true
        );
      } else if (charging || levelPercent > 25) {
        lowBatteryWarned = false;
      }
    };

    const handleChargingChange = () => {
      if (!manager || cancelled) return;
      syncBattery(false);
      pushEvent(
        {
          id: makeClientEventId('bat-chg'),
          type: 'battery_event',
          severity: 'info',
          title: manager.charging ? 'Charger connected' : 'Running on battery',
          message: `Battery is at ${Math.round(manager.level * 100)}%.`,
          source: 'browser-battery',
          timestamp: new Date().toISOString(),
          meta: {
            levelPercent: Math.round(manager.level * 100),
            charging: Boolean(manager.charging),
          },
        },
        false
      );
    };

    const handleLevelChange = () => syncBattery(true);

    nav
      .getBattery()
      .then((bat) => {
        if (cancelled) return;
        manager = bat;
        syncBattery(false);
        bat.addEventListener('chargingchange', handleChargingChange);
        bat.addEventListener('levelchange', handleLevelChange);
      })
      .catch(() => {
        // Battery API denied or unavailable
      });

    return () => {
      cancelled = true;
      if (manager) {
        manager.removeEventListener('chargingchange', handleChargingChange);
        manager.removeEventListener('levelchange', handleLevelChange);
      }
    };
  }, [pushEvent]);

  // 4. Visibility, Focus, Blur, and Idle/Return detection
  useEffect(() => {
    const handleVisibility = () => {
      const visible = document.visibilityState === 'visible';
      setIsTabVisible(visible);
      if (!visible) {
        awaySinceRef.current = Date.now();
        return;
      }
      if (awaySinceRef.current !== null) {
        const awayMs = Date.now() - awaySinceRef.current;
        awaySinceRef.current = null;
        if (awayMs >= IDLE_RETURN_THRESHOLD_MS) {
          const awayMins = Math.max(1, Math.round(awayMs / 60_000));
          pushEvent(
            {
              id: makeClientEventId('return'),
              type: 'visibility_event',
              severity: 'info',
              title: 'Welcome back',
              message: `Returned after ${awayMins} minute${awayMins === 1 ? '' : 's'} away.`,
              source: 'browser-visibility',
              timestamp: new Date().toISOString(),
              meta: { awayMinutes: awayMins },
            },
            true
          );
          void refreshStatus();
        }
      }
    };

    const handleFocus = () => setIsWindowFocused(true);
    const handleBlur = () => setIsWindowFocused(false);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('blur', handleBlur);
    };
  }, [pushEvent, refreshStatus]);

  return {
    events,
    status,
    connectionState,
    battery,
    isOnline,
    isTabVisible,
    isWindowFocused,
    notificationPermission,
    muteAlerts,
    setMuteAlerts,
    toggleMuteAlerts,
    requestNotificationPermission,
    clearEvents,
    refreshStatus,
    sendNotice,
  };
}
import React from 'react';
import {
  Activity,
  Battery,
  Bell,
  Cpu,
  FolderCheck,
  HardDrive,
  Radio,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { SystemEventPayload, SystemTelemetry } from '../types/systemAwareness';

interface SystemAwarenessHUDProps {
  telemetry: SystemTelemetry;
  events: SystemEventPayload[];
  autoReplyEnabled: boolean;
  onToggleAutoReply: () => void;
  onSendTestNotice: () => void;
  onEventAction?: (event: SystemEventPayload, actionLabel: string) => void;
}

export const SystemAwarenessHUD: React.FC<SystemAwarenessHUDProps> = ({
  telemetry,
  events,
  autoReplyEnabled,
  onToggleAutoReply,
  onSendTestNotice,
  onEventAction,
}) => {
  const getSourceIcon = (event: SystemEventPayload) => {
    switch (event.type) {
      case 'desktop_file_event':
        return <FolderCheck className="w-3.5 h-3.5 text-cyan-400" />;
      case 'task_complete':
        return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />;
      case 'resource_alert':
      case 'battery_low':
        return <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />;
      default:
        return <Bell className="w-3.5 h-3.5 text-fuchsia-400" />;
    }
  };

  return (
    <div className="rounded-xl border border-cyan-500/30 bg-[#0b0d17]/90 backdrop-blur-md p-4 shadow-[0_0_24px_rgba(0,240,255,0.08)]">
      {/* Header + Auto-Reply Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-cyan-500/20">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-cyan-400 animate-pulse" />
          <h3 className="text-xs font-mono font-bold tracking-wider uppercase text-cyan-300">
            System Awareness HUD
          </h3>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleAutoReply}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono border transition ${
              autoReplyEnabled
                ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                : 'border-slate-600 bg-slate-800/60 text-slate-400 hover:text-slate-200'
            }`}
          >
            {autoReplyEnabled ? (
              <>
                <Volume2 className="w-3 h-3 text-cyan-300" />
                Auto-Reply: ON
              </>
            ) : (
              <>
                <VolumeX className="w-3 h-3 text-slate-400" />
                Auto-Reply: Quiet
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onSendTestNotice}
            className="px-2.5 py-1 rounded-full text-[11px] font-mono border border-fuchsia-500/50 bg-fuchsia-500/15 text-fuchsia-200 hover:bg-fuchsia-500/25 transition"
          >
            Send Test Notice
          </button>
        </div>
      </div>

      {/* Live Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 py-3">
        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700/60">
          <Cpu className="w-3.5 h-3.5 text-cyan-400" />
          <span className="text-[11px] font-mono text-slate-300">
            CPU {Math.round(telemetry.cpuPercent)}%
          </span>
        </div>

        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700/60">
          <HardDrive className="w-3.5 h-3.5 text-purple-400" />
          <span className="text-[11px] font-mono text-slate-300">
            RAM {Math.round(telemetry.ramPercent)}%
          </span>
        </div>

        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700/60">
          <Battery
            className={`w-3.5 h-3.5 ${
              telemetry.batteryPercent !== null && telemetry.batteryPercent < 20
                ? 'text-amber-400'
                : 'text-emerald-400'
            }`}
          />
          <span className="text-[11px] font-mono text-slate-300">
            {telemetry.batteryPercent !== null
              ? `${Math.round(telemetry.batteryPercent)}%${telemetry.isCharging ? ' ⚡' : ''}`
              : 'AC'}
          </span>
        </div>

        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700/60">
          {telemetry.isOnline ? (
            <Wifi className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-rose-400" />
          )}
          <span className="text-[11px] font-mono text-slate-300">
            {telemetry.isOnline ? 'ONLINE' : 'OFFLINE'}
          </span>
        </div>

        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-cyan-500/30 col-span-2 sm:col-span-1">
          <Radio
            className={`w-3.5 h-3.5 ${
              telemetry.watcherStatus === 'LIVE'
                ? 'text-emerald-400 animate-pulse'
                : 'text-amber-400'
            }`}
          />
          <span className="text-[11px] font-mono text-cyan-200">
            {telemetry.watcherStatus}
          </span>
        </div>
      </div>

      {/* Incoming Notices & Activity Stream */}
      <div className="mt-1">
        <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-2">
          Incoming Notices & Activity Stream
        </div>
        <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
          {events.length === 0 ? (
            <div className="text-xs font-mono text-slate-500 py-4 text-center border border-dashed border-slate-700/60 rounded-lg">
              Watching PC events… Click &ldquo;Send Test Notice&rdquo; to verify voice alerts.
            </div>
          ) : (
            events.map((event) => (
              <div
                key={event.id}
                className="flex items-start justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-900/70 border border-slate-800 hover:border-cyan-500/30 transition"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <div className="mt-0.5 shrink-0">{getSourceIcon(event)}</div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-100 truncate">
                        {event.title}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 shrink-0">
                        {new Date(event.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">
                      {event.message}
                    </p>
                  </div>
                </div>

                {onEventAction && (
                  <button
                    type="button"
                    onClick={() =>
                      onEventAction(
                        event,
                        event.type === 'desktop_file_event' ? 'Open Folder' : 'Dismiss'
                      )
                    }
                    className="shrink-0 text-[10px] font-mono px-2 py-0.5 rounded border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/15 transition"
                  >
                    {event.type === 'desktop_file_event' ? 'Open' : 'OK'}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
