/* Only for looking at screens in a browser while building them. Nothing here reaches a phone. */
import type { LockPort } from './lock';

export const lockPort: LockPort = { ask: async () => 'yes' };
