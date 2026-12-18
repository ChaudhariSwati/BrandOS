import { useRef, useEffect, useCallback } from 'react';

const GSI_SRC = 'https://accounts.google.com/gsi/client';
let gsiScriptPromise = null; // module-scope: shared across mounts (login ↔ signup)

/**
 * Load the Google Identity Services script exactly once and return a promise
 * that resolves once window.google.accounts.id is available. Reused across
 * component mounts so React StrictMode double-mount and navigating between
 * /login and /signup do not inject/remove the script repeatedly (which caused
 * "Only one element" / flickering issues).
 */
function loadGSI() {
  if (typeof window === 'undefined') return null;
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise((resolve, reject) => {
    let script = document.querySelector(`script[src="${GSI_SRC}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = GSI_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => reject(new Error('Failed to load Google Identity Services')));
  });

  return gsiScriptPromise;
}

export default function GoogleButton({ onSuccess, onError, loading, disabled, text = 'signin_with' }) {
  const buttonRef = useRef(null);
  const callbacksRef = useRef({ onSuccess, onError });
  const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  // Keep callbacks in ref to avoid re-initialization on every render
  callbacksRef.current = { onSuccess, onError };

  const initializeGIS = useCallback(() => {
    if (!window.google?.accounts?.id || !buttonRef.current) return;

    try {
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
          if (response?.credential) {
            callbacksRef.current.onSuccess?.(response.credential);
          } else {
            callbacksRef.current.onError?.(new Error('Google sign-in failed'));
          }
        },
        cancel_on_tap_outside: true,
      });

      // Render is idempotent per container; if already rendered, renderButton
      // on the same div is safe and just re-draws the button.
      window.google.accounts.id.renderButton(buttonRef.current, {
        type: 'standard',
        shape: 'rectangular',
        theme: 'outline',
        text,
        size: 'large',
        width: '320',
        logo_alignment: 'left',
      });
    } catch (err) {
      callbacksRef.current.onError?.(err);
    }
  }, [GOOGLE_CLIENT_ID, text]);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || !buttonRef.current) return;

    loadGSI()
      .then(initializeGIS)
      .catch((err) => callbacksRef.current.onError?.(err));

    // Intentionally NO cleanup that removes the shared script. StrictMode
    // double-mount would otherwise remove GSI between the two effects and
    // cause flicker / re-load. The script is shared app-wide.
  }, [GOOGLE_CLIENT_ID, initializeGIS]);

  if (!GOOGLE_CLIENT_ID) return null;

  return (
    <div className="google-btn-wrapper" style={{ display: 'flex', justifyContent: 'center' }}>
      <div
        ref={buttonRef}
        className={`google-btn ${loading || disabled ? 'google-btn-disabled' : ''}`}
        style={loading || disabled ? { opacity: 0.6, pointerEvents: 'none' } : {}}
      />
      {loading && (
        <p style={{ textAlign: 'center', fontSize: '13px', color: '#888', marginTop: '8px' }}>
          Continuing with Google…
        </p>
      )}
    </div>
  );
}

