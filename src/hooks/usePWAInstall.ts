import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __tincekovDeferredPrompt?: BeforeInstallPromptEvent | null;
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    typeof window !== 'undefined' ? window.__tincekovDeferredPrompt ?? null : null
  );
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isEmbedded, setIsEmbedded] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIOSDevice);

    try {
      setIsEmbedded(window.self !== window.top);
    } catch {
      setIsEmbedded(true);
    }

    const syncFromWindow = () => {
      if (window.__tincekovDeferredPrompt) {
        setDeferredPrompt(window.__tincekovDeferredPrompt);
      }
    };

    syncFromWindow();

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      window.__tincekovDeferredPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      window.__tincekovDeferredPrompt = null;
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('tincekov-pwa-prompt-ready', syncFromWindow);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('tincekov-pwa-prompt-ready', syncFromWindow);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    const activePrompt =
      (typeof window !== 'undefined' ? window.__tincekovDeferredPrompt : null) ?? deferredPrompt;
    if (!activePrompt) return { prompted: false, accepted: false };
    try {
      await activePrompt.prompt();
      const { outcome } = await activePrompt.userChoice;
      if (typeof window !== 'undefined') {
        window.__tincekovDeferredPrompt = null;
      }
      setDeferredPrompt(null);
      if (outcome === 'accepted') {
        setIsInstalled(true);
        return { prompted: true, accepted: true };
      }
      return { prompted: true, accepted: false };
    } catch {
      if (typeof window !== 'undefined') {
        window.__tincekovDeferredPrompt = null;
      }
      setDeferredPrompt(null);
      return { prompted: false, accepted: false };
    }
  };

  return {
    isInstallable: Boolean(
      deferredPrompt || (typeof window !== 'undefined' && window.__tincekovDeferredPrompt)
    ),
    isInstalled,
    isIOS,
    isEmbedded,
    install,
  };
}
