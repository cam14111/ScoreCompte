import { BackupError, BackupErrorCode, GOOGLE_DRIVE_SCOPES } from './types';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const REDIRECT_URI = import.meta.env.VITE_GOOGLE_REDIRECT_URI ||
  new URL(import.meta.env.BASE_URL, window.location.origin).href;
const PENDING_KEY = 'google_drive_pending_oauth';
const MAX_AGE_MS = 10 * 60 * 1000;

interface PendingAuthorization {
  state: string;
  returnTo: string;
  startedAt: number;
  silent: boolean;
}

export interface GoogleToken {
  accessToken: string;
  expiresAt: number;
}

function authError(message: string) {
  return new BackupError(BackupErrorCode.AUTH_FAILED, message);
}

function authorizationRequest(silent: boolean, email: string | null) {
  if (!CLIENT_ID) {
    throw authError('Connexion Google indisponible. Vérifiez VITE_GOOGLE_CLIENT_ID.');
  }
  if (new URL(REDIRECT_URI).origin !== window.location.origin) {
    throw authError("L’adresse de retour Google doit être sur le même site que l’application.");
  }

  const state = Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'token',
    scope: GOOGLE_DRIVE_SCOPES.join(' '),
    state,
  });
  // Lors d'une connexion manuelle, Google décide si le consentement est nécessaire.
  if (silent) params.set('prompt', 'none');
  if (email) params.set('login_hint', email);

  return { state, url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` };
}

function readToken(params: URLSearchParams, state: string): GoogleToken {
  if (!state || params.get('state') !== state) {
    throw authError('Réponse Google non reconnue. Relancez la connexion.');
  }
  if (params.has('error')) {
    throw authError('Google demande une confirmation. Reprenez la connexion pour continuer.');
  }
  const accessToken = params.get('access_token');
  const duration = Number(params.get('expires_in'));
  const expiresAt = Date.now() + duration * 1000;
  if (!accessToken || !Number.isInteger(duration) || duration <= 0 || !Number.isSafeInteger(expiresAt)) {
    throw authError('La réponse de Google est incomplète. Relancez la connexion.');
  }
  return { accessToken, expiresAt };
}

// Google renvoie le jeton dans le fragment. Certaines erreurs reviennent en query.
function responseParams(url: URL) {
  const hash = new URLSearchParams(url.hash.slice(1));
  if (hash.has('access_token') || hash.has('error')) return hash;
  if (url.searchParams.has('error') && url.searchParams.has('state')) return url.searchParams;
  return null;
}

export function isBackgroundCallback(): boolean {
  return window.self !== window.top && !!responseParams(new URL(window.location.href));
}

function matchesRedirect(url: URL) {
  const redirect = new URL(REDIRECT_URI);
  return url.origin === redirect.origin && url.pathname === redirect.pathname;
}

export function beginAuthorization(silent: boolean, email: string | null) {
  const { state, url } = authorizationRequest(silent, email);
  const pending: PendingAuthorization = {
    state, silent, startedAt: Date.now(), returnTo: window.location.href,
  };
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  window.location.replace(url);
}

export function cancelAuthorization() {
  sessionStorage.removeItem(PENDING_KEY);
}

// Consommer la réponse une seule fois, avant que le routeur ne lise l'URL.
export function consumeAuthorization() {
  const url = new URL(window.location.href);
  const params = responseParams(url);
  if (!params) return null;

  window.history.replaceState(null, '', url.pathname);
  const stored = sessionStorage.getItem(PENDING_KEY);
  cancelAuthorization();
  const pending: PendingAuthorization | null = stored ? JSON.parse(stored) : null;
  const age = Date.now() - (pending?.startedAt ?? 0);
  if (!pending || !matchesRedirect(url) || params.get('state') !== pending.state ||
      !Number.isFinite(age) || age < 0 || age > MAX_AGE_MS) {
    throw authError('Cette demande de connexion a expiré ou est invalide.');
  }

  const returnTo = new URL(pending.returnTo);
  if (returnTo.origin === window.location.origin &&
      returnTo.pathname.startsWith(import.meta.env.BASE_URL)) {
    window.history.replaceState(null, '', returnTo.href);
  }
  return { token: readToken(params, pending.state), silent: pending.silent };
}

// En cours de partie, ne jamais changer de page. Cette tentative peut échouer
// si le navigateur refuse les cookies tiers. Le prochain démarrage reste indépendant.
export function renewInBackground(email: string | null): Promise<GoogleToken> {
  const { state, url } = authorizationRequest(true, email);
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.title = 'Renouvellement Google Drive';
    const timeout = window.setTimeout(() => {
      frame.remove();
      reject(authError('Google Drive ne répond pas.'));
    }, 10000);

    frame.onload = () => {
      try {
        const response = new URL(frame.contentWindow!.location.href);
        const params = responseParams(response);
        if (!matchesRedirect(response) || !params) {
          throw authError('Réponse Google non reconnue.');
        }
        resolve(readToken(params, state));
      } catch {
        reject(authError('Renouvellement en arrière-plan indisponible.'));
      } finally {
        clearTimeout(timeout);
        frame.remove();
      }
    };
    frame.src = url;
    document.body.appendChild(frame);
  });
}
