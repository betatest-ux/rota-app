import { useState } from 'react';

/** Runs one thing at a time, and remembers if it did not work. */
export function useSend() {
  const [state, setState] = useState<'ready' | 'working' | 'failed'>('ready');
  const send = (work: () => Promise<void>) => {
    if (state === 'working') return;
    setState('working');
    work().then(
      () => setState('ready'),
      () => setState('failed'),
    );
  };
  return { state, send };
}
