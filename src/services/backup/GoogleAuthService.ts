/**
 * Connexion Drive pour l'application statique. Google délivre uniquement un
 * jeton d'accès court. Le consentement et le compte survivent à son expiration.
 */
import { GoogleAuthState, BackupError, BackupErrorCode } from './types';
import {
  beginAuthorization,
  cancelAuthorization,
  consumeAuthorization,
  renewInBackground,
  type GoogleToken,
} from './googleOAuth';

const STORAGE_KEYS = {
  ACCESS_TOKEN: 'google_drive_access_token',
  EXPIRES_AT: 'google_drive_expires_at',
  USER_EMAIL: 'google_drive_user_email',
  USER_NAME: 'google_drive_user_name',
  HAS_GRANTED_CONSENT: 'google_drive_has_granted_consent',
  LAST_REDIRECT: 'google_drive_last_redirect',
};

const REFRESH_MARGIN_MS = 5 * 60 * 1000;
const REDIRECT_COOLDOWN_MS = 15 * 60 * 1000;

function readSession() {
  const expiresAt = Number(localStorage.getItem(STORAGE_KEYS.EXPIRES_AT));
  const accessToken = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
  const valid = accessToken && Number.isSafeInteger(expiresAt) && expiresAt > Date.now();
  return {
    accessToken: valid ? accessToken : null,
    expiresAt: valid ? expiresAt : null,
    userEmail: localStorage.getItem(STORAGE_KEYS.USER_EMAIL),
    userName: localStorage.getItem(STORAGE_KEYS.USER_NAME),
    hasGrantedConsent: localStorage.getItem(STORAGE_KEYS.HAS_GRANTED_CONSENT) === 'true',
  };
}

export class GoogleAuthService {
  private static instance: GoogleAuthService;
  private session = readSession();
  private listeners: Array<(state: GoogleAuthState) => void> = [];
  private refreshing: Promise<void> | null = null;
  private retryAfter = 0;
  private redirecting = false;
  private error: string | null = null;

  private constructor() {}

  public static getInstance(): GoogleAuthService {
    if (!GoogleAuthService.instance) {
      GoogleAuthService.instance = new GoogleAuthService();
    }
    return GoogleAuthService.instance;
  }

  /**
   * Seul le démarrage autorise une navigation automatique vers Google.
   * Un retour OAuth, même en erreur, ne doit jamais provoquer une nouvelle boucle.
   */
  public initialize(): void {
    window.addEventListener('storage', (event) => {
      if (event.storageArea !== localStorage || event.key === STORAGE_KEYS.LAST_REDIRECT ||
          (event.key && !Object.values(STORAGE_KEYS).includes(event.key))) return;
      this.session = readSession();
      if (!this.session.hasGrantedConsent) cancelAuthorization();
      this.error = null;
      this.notifyListeners();
    });
    window.addEventListener('online', this.checkExpiration);
    window.addEventListener('pageshow', this.checkExpiration);
    document.addEventListener('visibilitychange', this.checkExpiration);
    window.setInterval(this.checkExpiration, 60000);

    try {
      const response = consumeAuthorization();
      if (response) {
        if (!response.silent || this.session.hasGrantedConsent) {
          void this.refresh(response.token);
        }
        return;
      }

      if (window.self !== window.top || this.isAuthenticated() ||
          !this.canRefresh() || document.hidden) return;
      const lastRedirect = Number(localStorage.getItem(STORAGE_KEYS.LAST_REDIRECT));
      if (Date.now() - lastRedirect < REDIRECT_COOLDOWN_MS) return;

      // En navigation principale, Google peut lire sa session même si le
      // navigateur bloque les popups et les cookies tiers.
      localStorage.setItem(STORAGE_KEYS.LAST_REDIRECT, String(Date.now()));
      beginAuthorization(true, this.session.userEmail);
      this.redirecting = true;
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Connexion Google indisponible.';
      this.notifyListeners();
    }
  }

  public addAuthStateListener(listener: (state: GoogleAuthState) => void): void {
    this.listeners.push(listener);
  }

  public removeAuthStateListener(listener: (state: GoogleAuthState) => void): void {
    this.listeners = this.listeners.filter((l) => l !== listener);
  }

  private notifyListeners(): void {
    const state = this.getAuthState();
    this.listeners.forEach((listener) => listener(state));
  }

  public getAuthState(): GoogleAuthState {
    return {
      ...this.session,
      isAuthenticated: this.isAuthenticated(),
      isRestoring: this.redirecting || (!!this.refreshing && !this.isAuthenticated()),
      error: this.error,
    };
  }

  public isAuthenticated(): boolean {
    return !!this.session.accessToken && Date.now() < (this.session.expiresAt ?? 0);
  }

  public getAccessToken(): string {
    if (!this.isAuthenticated() || !this.session.accessToken) {
      throw new BackupError(BackupErrorCode.TOKEN_EXPIRED, 'Reprenez la connexion à Google Drive.');
    }
    return this.session.accessToken;
  }

  public signIn(): void {
    beginAuthorization(false, this.session.userEmail);
    this.redirecting = true;
    this.notifyListeners();
  }

  private checkExpiration = (): void => {
    if (this.redirecting || this.refreshing) return;
    if (this.session.accessToken && !this.isAuthenticated()) {
      this.invalidateToken(this.session.accessToken);
    }
    if (document.hidden || !navigator.onLine || this.error || Date.now() < this.retryAfter) return;

    // Les anciennes versions demandaient le profil avec une permission absente.
    // Si l'ancien jeton est utilisable, récupérer l'adresse sans nouvelle connexion.
    const { userEmail, accessToken, expiresAt } = this.session;
    if (!userEmail && accessToken && expiresAt) {
      void this.refresh({ accessToken, expiresAt });
    } else if ((expiresAt ?? 0) - Date.now() <= REFRESH_MARGIN_MS && this.canRefresh()) {
      void this.refresh();
    }
  };

  private canRefresh(): boolean {
    return !this.redirecting && this.session.hasGrantedConsent && !!this.session.userEmail &&
      navigator.onLine && !this.error && Date.now() >= this.retryAfter;
  }

  // Une réponse 401 tardive ne doit pas invalider un jeton plus récent.
  public invalidateToken(token: string): void {
    if (token !== this.session.accessToken) return;
    if (localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN) === token) {
      localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.EXPIRES_AT);
    }
    this.session = readSession();
    this.notifyListeners();
  }

  private refresh(token?: GoogleToken): Promise<void> {
    if (this.refreshing) return this.refreshing;

    const current = this.session;
    this.refreshing = this.restoreSession(current, token)
      .catch(() => {
        if (this.session !== current) return;
        // Un échec en iframe ne révoque ni le compte ni un jeton encore valide.
        this.retryAfter = Date.now() + REFRESH_MARGIN_MS;
        if (token) {
          this.error = 'Impossible de vérifier le compte Google. Relancez la connexion avec le même compte.';
        }
      })
      .finally(() => {
        this.refreshing = null;
        this.notifyListeners();
      });
    this.notifyListeners();
    return this.refreshing;
  }

  private async restoreSession(current: typeof this.session, token?: GoogleToken): Promise<void> {
    token ??= await renewInBackground(current.userEmail);
    if (this.session !== current) return;

    // about.get fonctionne avec drive.file, sans accès supplémentaire au profil.
    const response = await fetch(
      'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)',
      {
        headers: { Authorization: `Bearer ${token.accessToken}` },
        signal: AbortSignal.timeout?.(10000),
      }
    );
    if (!response.ok) throw new Error('Compte Google indisponible');
    const { user } = await response.json();
    if (!user?.emailAddress ||
        (current.userEmail && user.emailAddress !== current.userEmail)) {
      throw new BackupError(BackupErrorCode.AUTH_FAILED, 'Compte Google différent.');
    }

    // Une déconnexion ou un changement de session dans un autre onglet prime.
    if (this.session !== current) return;
    localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, token.accessToken);
    localStorage.setItem(STORAGE_KEYS.EXPIRES_AT, String(token.expiresAt));
    localStorage.setItem(STORAGE_KEYS.USER_EMAIL, user.emailAddress);
    localStorage.setItem(STORAGE_KEYS.USER_NAME, user.displayName || '');
    localStorage.setItem(STORAGE_KEYS.HAS_GRANTED_CONSENT, 'true');
    localStorage.removeItem(STORAGE_KEYS.LAST_REDIRECT);
    this.session = readSession();
    this.retryAfter = 0;
    this.error = null;
  }

  public async ensureValidToken(): Promise<void> {
    if (this.isAuthenticated()) return;
    if (this.refreshing || this.canRefresh()) await this.refresh();
    this.getAccessToken();
  }

  public async signOut(): Promise<void> {
    const token = this.session.accessToken;
    cancelAuthorization();
    Object.values(STORAGE_KEYS).forEach(key => localStorage.removeItem(key));
    this.session = readSession();
    this.error = null;
    this.retryAfter = 0;
    this.notifyListeners();

    if (token) {
      try {
        await fetch('https://oauth2.googleapis.com/revoke', {
          method: 'POST',
          body: new URLSearchParams({ token }),
          signal: AbortSignal.timeout?.(10000),
        });
      } catch {
        // La déconnexion locale fonctionne aussi hors ligne.
      }
    }
  }
}

export const googleAuthService = GoogleAuthService.getInstance();
