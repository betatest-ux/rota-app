import { usePreventRemove } from 'expo-router';
import { useState } from 'react';

import { t } from '@/i18n/en-GB';

import { confirm } from './confirm';

/**
 * Asks before throwing away changes. Returns what to call before leaving on purpose, after saving
 * or deleting.
 */
export function useLeaveCheck(changed: boolean): () => void {
  const [finished, setFinished] = useState(false);
  const stop = usePreventRemove(changed && !finished, ({ repeat }) =>
    confirm(t.edit.leaveTitle, t.edit.leaveDetail, t.edit.leave, () => {
      setFinished(true);
      repeat();
    }),
  );
  return () => {
    setFinished(true);
    stop();
  };
}
