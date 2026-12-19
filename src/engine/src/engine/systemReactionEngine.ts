import { AutoReactionResult, SystemEventPayload } from '../types/systemAwareness';

/**
 * Turns a live PC / OS / browser event into a calm, human-like spoken reply,
 * an avatar state transition, and an optional quick-action button.
 */
export function handleSystemEvent(event: SystemEventPayload): AutoReactionResult {
  switch (event.type) {
    case 'battery_low': {
      const pct = event.metadata?.batteryPercent ?? 18;
      return {
        spokenReply: `Sir, battery is at ${Math.round(pct)} percent. Please plug in the charger.`,
        avatarState: 'confirm',
        actionLabel: 'Dismiss',
      };
    }

    case 'battery_charging':
      return {
        spokenReply: 'Charger connected. Power is stabilizing.',
        avatarState: 'speaking',
        actionLabel: 'Dismiss',
      };

    case 'network_offline':
      return {
        spokenReply: "We just went offline, sir. I've switched to local offline mode.",
        avatarState: 'confirm',
        actionLabel: 'Dismiss',
      };

    case 'network_online':
      return {
        spokenReply: 'Internet is back online.',
        avatarState: 'speaking',
        actionLabel: 'Dismiss',
      };

    case 'desktop_file_event':
      return {
        spokenReply: 'New file saved on your Desktop, sir.',
        avatarState: 'speaking',
        actionLabel: 'Open Folder',
        actionPayload: event.metadata?.filePath,
      };

    case 'task_complete':
      return {
        spokenReply: 'Your task is done, sir. Everything is ready for review.',
        avatarState: 'speaking',
        actionLabel: 'Check Tasks',
      };

    case 'resource_alert':
      return {
        spokenReply: 'System memory is running high. Want me to pause heavy tasks?',
        avatarState: 'confirm',
        actionLabel: 'Check Tasks',
      };

    case 'system_notice': {
      const cleanTitle = event.title.trim();
      const shortMsg = event.message.trim().slice(0, 120);
      return {
        spokenReply: shortMsg ? `${cleanTitle}. ${shortMsg}` : cleanTitle,
        avatarState: event.severity === 'warning' || event.severity === 'critical' ? 'confirm' : 'speaking',
        actionLabel: 'Dismiss',
      };
    }

    case 'focus_return':
    default:
      return {
        spokenReply: event.message || 'Welcome back, sir.',
        avatarState: 'speaking',
        actionLabel: 'Dismiss',
      };
  }
}
