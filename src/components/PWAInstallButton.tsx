import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="Install Byte OS app"
        title="Install Byte OS"
        className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3 py-2 border border-[#a855f7]/45 bg-[#a855f7]/[0.12] hover:bg-[#a855f7]/[0.22] hover:border-[#a855f7]/80 text-[#f0e2ff] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 shrink-0 text-[#c084fc]" />
        <span className="hidden sm:inline">Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install Byte OS on iOS"
          className="cyber-chamfer-sm inline-flex items-center gap-1.5 px-3 py-2 border border-[#a855f7]/45 bg-[#a855f7]/[0.12] hover:bg-[#a855f7]/[0.22] text-[#f0e2ff] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0 text-[#c084fc]" />
          <span className="hidden sm:inline">Install</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Install Byte OS on iPhone or iPad"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          >
            <div className="cyber-panel cyber-chamfer w-full max-w-sm p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-display font-semibold text-[#eef6ff]">
                  Install Byte OS on iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close install instructions"
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
                <br />
                3. Launch <strong>Byte OS</strong> standalone—even offline.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="cyber-chamfer-sm w-full py-2 border border-[#00f0ff]/45 bg-[#00f0ff]/12 hover:bg-[#00f0ff]/22 text-xs font-medium text-[#e6fcff] cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
