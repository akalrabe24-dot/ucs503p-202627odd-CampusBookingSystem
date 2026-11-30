import { createBackend } from './backend.mjs';

const env = (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env;
const url = env.VITE_SUPABASE_URL;
const key = env.VITE_SUPABASE_ANON_KEY;
export const backend = url && key ? createBackend({ url, key }) : null;
export const configurationMessage = 'Connect the booking service by setting VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then rebuild the app.';
