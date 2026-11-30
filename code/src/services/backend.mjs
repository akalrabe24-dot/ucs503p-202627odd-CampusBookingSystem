// Supabase REST client. Only the public project key belongs in browser config.
export function createBackend({ url, key, fetcher = fetch, storage = sessionStorage }) {
  const base = url.replace(/\/$/, '');
  const sessionKey = 'campus-reserve-session';
  let session;
  try { session = JSON.parse(storage.getItem(sessionKey) || 'null'); } catch { session = null; }
  let refreshing;
  function save(value) {
    session = value;
    if (value) storage.setItem(sessionKey, JSON.stringify(value));
    else storage.removeItem(sessionKey);
  }
  async function request(path, { method = 'POST', body, authenticated = true, retry = true } = {}) {
    if (authenticated && !session?.access_token) throw new Error('Please sign in to continue.');
    if (authenticated && session.expires_at && session.expires_at * 1000 < Date.now() + 30000) await refresh();
    let response;
    try {
      response = await fetcher(`${base}${path}`, {
        method, headers: { apikey: key, 'Content-Type': 'application/json', ...(authenticated ? { Authorization: `Bearer ${session.access_token}` } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(20000),
      });
    } catch { throw new Error('Unable to reach the booking service. Check your connection and try again.'); }
    let data;
    try { data = await response.json(); } catch { data = null; }
    if (response.status === 401 && authenticated && retry && session?.refresh_token) {
      await refresh(); return request(path, { method, body, authenticated, retry: false });
    }
    if (!response.ok) throw new Error(data?.msg || data?.message || data?.error_description || data?.error || `Request failed (${response.status}).`);
    return data;
  }
  async function refresh() {
    if (!refreshing) refreshing = (async () => {
      try {
        if (!session?.refresh_token) throw new Error('Your session expired. Please sign in again.');
        const data = await request('/auth/v1/token?grant_type=refresh_token', { authenticated: false, body: { refresh_token: session.refresh_token } });
        save({ ...data, expires_at: data.expires_at || Math.floor(Date.now() / 1000) + data.expires_in });
      } catch (error) { save(null); throw error; }
      finally { refreshing = undefined; }
    })();
    return refreshing;
  }
  return {
    hasSession: () => !!session?.access_token,
    clearSession: () => save(null),
    async signIn(email, password) {
      const data = await request('/auth/v1/token?grant_type=password', { authenticated: false, body: { email: email.trim(), password } });
      save({ ...data, expires_at: data.expires_at || Math.floor(Date.now() / 1000) + data.expires_in });
    },
    async signUp(email, password, name, requestedLocationIds = []) {
      const data = await request('/auth/v1/signup', { authenticated: false, body: { email: email.trim(), password, data: { name, ...(requestedLocationIds.length ? { requested_location_ids: requestedLocationIds } : {}) } } });
      if (data?.access_token) save({ ...data, expires_at: data.expires_at || Math.floor(Date.now() / 1000) + data.expires_in });
      return !!data?.access_token;
    },
    async signOut() {
      try { if (session?.access_token) await request('/auth/v1/logout', { body: {} }); }
      finally { save(null); }
    },
    signupLocations: () => request('/rest/v1/rpc/campus_signup_locations', { authenticated: false, body: {} }),
    rpc: (name, body = {}) => request(`/rest/v1/rpc/${name}`, { body }),
  };
}
