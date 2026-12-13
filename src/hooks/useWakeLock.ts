import { useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

export function useWakeLock(shouldHold: boolean): {
  isSupported: boolean;
  isActive: boolean;
} {
  const isSupported =
    typeof navigator !== 'undefined' &&
    Boolean((navigator as unknown as NavigatorWithWakeLock).wakeLock?.request);

  const [isActive, setIsActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    if (!isSupported) {
      setIsActive(false);
      return;
    }

    let cancelled = false;
    const nav = navigator as unknown as NavigatorWithWakeLock;

    const releaseCurrent = async () => {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current) {
        try {
          await current.release();
        } catch {
          // Ignore release failures when document is inactive
        }
      }
      if (!cancelled) {
        setIsActive(false);
      }
    };

    const acquire = async () => {
      if (!shouldHold || cancelled) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (sentinelRef.current && !sentinelRef.current.released) {
        setIsActive(true);
        return;
      }

      try {
        const sentinel = await nav.wakeLock!.request('screen');
        if (cancelled || !shouldHold) {
          await sentinel.release().catch(() => {});
          return;
        }
        sentinelRef.current = sentinel;
        setIsActive(true);
        const onRelease = () => {
          if (sentinelRef.current === sentinel) {
            sentinelRef.current = null;
            if (!cancelled) setIsActive(false);
          }
        };
        sentinel.addEventListener?.('release', onRelease);
      } catch {
        if (!cancelled) setIsActive(false);
      }
    };

    if (shouldHold) {
      void acquire();
    } else {
      void releaseCurrent();
    }

    const onVisibilityChange = () => {
      if (shouldHold && !document.hidden) {
        void acquire();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void releaseCurrent();
    };
  }, [shouldHold, isSupported]);

  return { isSupported, isActive };
}
