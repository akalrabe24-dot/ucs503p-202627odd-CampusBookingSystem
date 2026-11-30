export function createBackend(config: { url: string; key: string; fetcher?: typeof fetch; storage?: Storage }): {
  hasSession(): boolean;
  clearSession(): void;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string, name: string, requestedLocationIds?: string[]): Promise<boolean>;
  signOut(): Promise<void>;
  signupLocations(): Promise<{ id: string; name: string }[]>;
  rpc(name: string, payload?: Record<string, unknown>): Promise<unknown>;
};
