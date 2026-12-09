import { useEffect, useRef, useState } from 'react';

const GITHUB_URL = 'https://github.com/Lion-sudo';
const REPO_URL = 'https://github.com/Lion-sudo/Battleship';

interface SiteFooterProps {
  connected: boolean;
}

export function SiteFooter({ connected }: SiteFooterProps) {
  const [showPrivacy, setShowPrivacy] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!showPrivacy) return;

    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowPrivacy(false);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPrivacy]);

  return (
    <footer className="footer">
      <div className="footer__row">
        <span className="footer__status">
          Server-authoritative ·{' '}
          <span
            className={connected ? 'dot dot--online' : 'dot dot--offline'}
            aria-hidden="true"
          />{' '}
          {connected ? 'connected' : 'offline'}
        </span>
        <span className="footer__links">
          <button
            type="button"
            className="footer__link"
            onClick={() => setShowPrivacy(true)}
            aria-haspopup="dialog"
            aria-expanded={showPrivacy}
          >
            Privacy
          </button>
          <a className="footer__link" href={REPO_URL} target="_blank" rel="noreferrer">
            GitHub Repo
          </a>
          <span>
          By: <a className="footer__link" href={GITHUB_URL} target="_blank" rel="noreferrer">
            Lion Abramov
            </a>
          </span>
        </span>
      </div>

      {showPrivacy ? (
        <div className="privacy-overlay" onClick={() => setShowPrivacy(false)}>
          <div
            className="privacy"
            role="dialog"
            aria-modal="true"
            aria-labelledby="privacy-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="privacy__title" id="privacy-title">
              Privacy
            </h2>
            <p className="privacy__text">
              This game collects nothing about you: no accounts, no names or email addresses, no
              analytics, no tracking cookies, no ads.
            </p>
            <button
              type="button"
              className="btn privacy__close"
              ref={closeRef}
              onClick={() => setShowPrivacy(false)}
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
    </footer>
  );
}
