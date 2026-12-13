import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Smartphone, Wifi, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'menu';
  onStatus?: (msg: string) => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  onStatus,
}) => {
  const { isInstallable, isInstalled, isIOS, platform, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copiedAppUrl, setCopiedAppUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  // Header only displays when browser native prompt is ready or on iOS Safari
  if (variant === 'header' && !isInstallable && !isIOS) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onStatus?.('Aether Audio installed on your device');
      }
      return;
    }
    setShowGuideModal(true);
  };

  const handleCopyAppLink = async () => {
    const appUrl = typeof window !== 'undefined' ? window.location.origin : '';
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedAppUrl(true);
      onStatus?.('Copied app link for Android Chrome install');
      window.setTimeout(() => setCopiedAppUrl(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  const buttonLabel = isIOS
    ? 'Install on iPhone / iPad'
    : platform === 'android' || variant === 'menu'
      ? 'Install Android App'
      : 'Install App';

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          id="installHeaderBtn"
          className="tactile-btn btn-top"
          aria-label="Install app"
          title="Install Aether Audio App"
          onClick={handleClick}
        >
          <Download size={16} strokeWidth={2.4} />
        </button>
      ) : (
        <button
          type="button"
          id="installAppBtn"
          className="tactile-btn py-2 px-3 text-xs font-bold gap-2 text-blue-700"
          aria-label={buttonLabel}
          onClick={handleClick}
        >
          <Smartphone size={14} />
          <span>{buttonLabel}</span>
        </button>
      )}

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="neumorphic-popover w-full max-w-sm p-5 flex flex-col gap-3"
            role="dialog"
            aria-modal="true"
            aria-label="Install Aether Audio mobile app"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div>
                  <h3 className="text-sm font-bold text-[#2A3444]">
                    {isIOS ? 'Install on iPhone / iPad' : 'Install Android App'}
                  </h3>
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Runs standalone with home screen icon & offline UI
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="tactile-btn w-8 h-8 rounded-lg shrink-0"
                aria-label="Close install guide"
                onClick={() => setShowGuideModal(false)}
              >
                <X size={15} />
              </button>
            </div>

            {isIOS ? (
              <div className="rounded-xl p-3 bg-white/55 border border-white/80 text-xs text-[#334155] space-y-1.5 leading-relaxed">
                <div>1. Open this app in <strong>Safari</strong>.</div>
                <div>2. Tap the <strong>Share</strong> icon in the toolbar.</div>
                <div>3. Scroll down and tap <strong>Add to Home Screen</strong>.</div>
              </div>
            ) : (
              <div className="rounded-xl p-3 bg-white/55 border border-white/80 text-xs text-[#334155] space-y-1.5 leading-relaxed">
                <div>1. Open this app URL in <strong>Chrome on Android</strong>.</div>
                <div>2. Tap the <strong>⋮ Menu</strong> button at top-right.</div>
                <div>3. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</div>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                className="tactile-btn flex-1 py-2 text-xs font-bold gap-1.5"
                onClick={handleCopyAppLink}
              >
                {copiedAppUrl ? (
                  <>
                    <Check size={13} className="text-emerald-600" />
                    <span>App Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={13} />
                    <span>Copy App URL</span>
                  </>
                )}
              </button>
              <button
                type="button"
                className="tactile-btn px-4 py-2 text-xs font-bold"
                onClick={() => setShowGuideModal(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const prevOnlineRef = useRef<boolean>(isOnline);
  const [notice, setNotice] = useState<'offline' | 'online' | null>(() => (isOnline ? null : 'offline'));

  useEffect(() => {
    const prev = prevOnlineRef.current;
    prevOnlineRef.current = isOnline;
    if (prev !== isOnline) {
      setNotice(isOnline ? 'online' : 'offline');
    }
  }, [isOnline]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => {
      setNotice(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [notice, isOnline]);

  if (!notice) return null;

  const isOfflineNotice = notice === 'offline';

  return (
    <div
      className={`fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-bold text-white shadow-lg border ${
        isOfflineNotice
          ? 'bg-amber-600/95 border-amber-300/40'
          : 'bg-emerald-600/95 border-emerald-300/40'
      }`}
      role="status"
      aria-live="polite"
    >
      {isOfflineNotice ? <WifiOff size={13} /> : <Wifi size={13} />}
      <span>
        {isOfflineNotice
          ? 'Offline Mode — Local playback & cached player active'
          : 'Online Mode — Streaming & sync ready'}
      </span>
    </div>
  );
};
