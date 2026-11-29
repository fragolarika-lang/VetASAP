import { dismissInstallBanner, promptInstall, useInstall } from '../lib/install';
import { useStore } from '../store';
import { IconClose, IconShare } from './Icons';

/** Full card for the Account page. */
export function InstallCard() {
  const state = useInstall((s) => s.state);
  const showToast = useStore((s) => s.showToast);

  return (
    <section>
      <h3 className="section-title">App on your phone</h3>
      <div className="card-plain install-card">
        <img src={import.meta.env.BASE_URL + 'icons/icon-192.png'} alt="" width={56} height={56} />
        <div>
          {state === 'installed' && (
            <>
              <strong>Installed ✓</strong>
              <p className="muted small">VetASAP is on your home screen and opens like a normal app.</p>
            </>
          )}
          {state === 'available' && (
            <>
              <strong>Install VetASAP</strong>
              <p className="muted small">Adds the icon to your home screen or app drawer. Opens full screen, no browser bars.</p>
              <button
                className="btn primary"
                onClick={async () => {
                  if (await promptInstall()) showToast('🎉 Installed! Find VetASAP on your home screen.');
                }}
              >
                Install app
              </button>
            </>
          )}
          {state === 'ios' && (
            <>
              <strong>Add to Home Screen</strong>
              <p className="muted small">
                In Safari tap <IconShare size={14} /> <b>Share</b>, then <b>Add to Home Screen</b>.
              </p>
            </>
          )}
          {state === 'unsupported' && (
            <>
              <strong>Install as an app</strong>
              <p className="muted small">
                On Android open this page in <b>Chrome</b> and choose <b>⋮ → Add to Home screen / Install app</b>. On iPhone use Safari → Share → Add to Home
                Screen. On a computer, Chrome and Edge show an install icon in the address bar.
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/** Small dismissible banner at the top of the feed, phones only. */
export function InstallBanner() {
  const state = useInstall((s) => s.state);
  const dismissed = useInstall((s) => s.bannerDismissed);
  const showToast = useStore((s) => s.showToast);
  if (dismissed || (state !== 'available' && state !== 'ios')) return null;

  return (
    <div className="install-banner" role="note">
      <img src={import.meta.env.BASE_URL + 'icons/icon-192.png'} alt="" width={36} height={36} />
      <span className="install-banner-text">
        {state === 'available' ? (
          <>
            <strong>Get the app</strong> — one tap to your home screen
          </>
        ) : (
          <>
            <strong>Get the app:</strong> Share <IconShare size={13} /> → Add to Home Screen
          </>
        )}
      </span>
      {state === 'available' && (
        <button
          className="btn primary small-btn"
          onClick={async () => {
            if (await promptInstall()) showToast('🎉 Installed! Find VetASAP on your home screen.');
          }}
        >
          Install
        </button>
      )}
      <button className="icon-btn" onClick={dismissInstallBanner} aria-label="Dismiss">
        <IconClose size={16} />
      </button>
    </div>
  );
}
