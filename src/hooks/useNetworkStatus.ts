import { useEffect, useState } from 'react';

export interface NetworkStatus {
  isOnline: boolean;
  isOffline: boolean;
  lastChangedAt: number | null;
}

/**
 * Tracks browser online/offline connectivity using navigator.onLine
 * and window online/offline events.
 */
export function useNetworkStatus(): NetworkStatus {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastChangedAt, setLastChangedAt] = useState<number | null>(null);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setLastChangedAt(Date.now());
    };
    const handleOffline = () => {
      setIsOnline(false);
      setLastChangedAt(Date.now());
    };

    // Sync immediately in case status changed before listeners attached
    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine);
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return {
    isOnline,
    isOffline: !isOnline,
    lastChangedAt,
  };
}
