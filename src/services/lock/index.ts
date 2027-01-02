import * as Authentication from 'expo-local-authentication';

import { t } from '@/i18n/en-GB';

import type { LockPort } from './lock';

const cannot = new Set(['not_enrolled', 'passcode_not_set', 'not_available']);

export const lockPort: LockPort = {
  async ask() {
    const level = await Authentication.getEnrolledLevelAsync();
    if (level === Authentication.SecurityLevel.NONE) return 'impossible';
    // The phone's PIN always works too, for anyone with gloves on or a broken sensor.
    const result = await Authentication.authenticateAsync({ promptMessage: t.lock.ask });
    if (result.success) return 'yes';
    return cannot.has(result.error) ? 'impossible' : 'no';
  },
};
