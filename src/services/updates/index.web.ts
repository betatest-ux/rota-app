/* Only for looking at screens in a browser while building them. Nothing here reaches a phone. */
import { type Decision } from '@/domain/updates/updates';

import { createUpdates } from './watcher';

/** Set `previewUpdate` in the browser's console, then switch tab and back. */
const wanted = () => (globalThis as { previewUpdate?: Decision }).previewUpdate;
export const updates = createUpdates({
  store: {
    online: async () => wanted() !== undefined,
    onOnlineChange: () => () => undefined,
    check: async () => ({ decision: wanted() ?? 'none', interrupted: false }),
    start: async () => false,
  },
  now: () => Date.now(),
});
