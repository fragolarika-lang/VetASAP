// "Install as an app": Android/desktop Chrome and Edge fire beforeinstallprompt,
// which we keep so a button can show the native install dialog later.
// iPhone/iPad Safari has no such event: users add it from the Share menu.
import { create } from 'zustand';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallState = 'installed' | 'available' | 'ios' | 'unsupported';

interface InstallStore {
  state: InstallState;
  event: BeforeInstallPromptEvent | null;
  bannerDismissed: boolean;
}

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const DISMISS_KEY = 'vetasap-install-banner-dismissed';

export const useInstall = create<InstallStore>(() => ({
  state: 'unsupported',
  event: null,
  bannerDismissed: false,
}));

export function initInstall() {
  let dismissed = false;
  try {
    dismissed = localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    /* ignore */
  }
  useInstall.setState({ state: isStandalone() ? 'installed' : isIos() ? 'ios' : 'unsupported', bannerDismissed: dismissed });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // keep it for our own button instead of the mini-infobar
    useInstall.setState({ state: 'available', event: e as BeforeInstallPromptEvent });
  });
  window.addEventListener('appinstalled', () => useInstall.setState({ state: 'installed', event: null }));

  // Service worker: offline app shell + installability. Production only, so
  // it never serves stale files while developing.
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => undefined);
  }
}

/** Shows the browser's install dialog. Returns true if the user installed. */
export async function promptInstall(): Promise<boolean> {
  const { event } = useInstall.getState();
  if (!event) return false;
  await event.prompt();
  const { outcome } = await event.userChoice;
  useInstall.setState({ event: null, state: outcome === 'accepted' ? 'installed' : 'unsupported' });
  return outcome === 'accepted';
}

export function dismissInstallBanner() {
  try {
    localStorage.setItem(DISMISS_KEY, '1');
  } catch {
    /* ignore */
  }
  useInstall.setState({ bannerDismissed: true });
}
