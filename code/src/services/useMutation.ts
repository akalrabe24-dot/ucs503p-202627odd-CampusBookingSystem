import { useRef, useState } from 'react';

export function useMutation() {
  const active = useRef(false);
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<void>) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    try { await action(); }
    catch (error) {
      window.dispatchEvent(new CustomEvent('campus:error', {
        detail: error instanceof Error ? error.message : 'Unable to save changes.',
      }));
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  return { busy, run };
}
