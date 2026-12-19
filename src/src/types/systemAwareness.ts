export type SystemEventType =
  | 'resource_alert'
  | 'desktop_file_event'
  | 'task_complete'
  | 'system_notice'
  | 'battery_low'
  | 'battery_charging'
  | 'network_offline'
  | 'network_online'
  | 'focus_return';

export type EventSeverity = 'info' | 'warning' | 'critical' | 'success';

export interface SystemEventPayload {
  id: string;
  type: SystemEventType;
  source: string;
  title: string;
  message: string;
  severity: EventSeverity;
  timestamp: string;
  metadata?: {
    cpuPercent?: number;
    ramPercent?: number;
    batteryPercent?: number;
    isCharging?: boolean;
    filePath?: string;
    taskName?: string;
  };
}

export interface SystemTelemetry {
  cpuPercent: number;
  ramPercent: number;
  batteryPercent: number | null;
  isCharging: boolean | null;
  isOnline: boolean;
  watcherStatus: 'LIVE' | 'RECONNECTING' | 'OFFLINE';
}

export interface AutoReactionResult {
  spokenReply: string;
  avatarState: 'confirm' | 'speaking' | 'idle';
  actionLabel?: 'Open Folder' | 'Check Tasks' | 'Dismiss';
  actionPayload?: string;
}
