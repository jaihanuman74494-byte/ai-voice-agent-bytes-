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
