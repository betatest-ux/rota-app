import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { wallClock } from '@/domain/time/london';

const minute = () => Math.floor(Date.now() / 60_000);

/** The time in whole minutes since 1970. Moves on by itself, and when the app is opened again. */
export function useNow(): number {
  const [now, setNow] = useState(minute);
  useEffect(() => {
    const update = () => setNow(minute());
    const timer = setInterval(update, 10_000);
    const subscription = AppState.addEventListener('change', update);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);
  return now;
}
export const useToday = () => wallClock(useNow()).date;
