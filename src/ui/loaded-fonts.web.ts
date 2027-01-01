/* Only for looking at screens in a browser while building them. */
import { useFonts } from 'expo-font';
import { openDatabaseAsync } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { fonts } from './theme';

export function useLoadedFonts(): boolean {
  // In a browser the database also has to load before it can be opened straight away.
  const [database, setDatabase] = useState(false);
  useEffect(() => {
    void openDatabaseAsync(':memory:').then(() => setDatabase(true));
  }, []);
  const [loaded] = useFonts(files);
  return loaded && database;
}
const files = {
  [fonts.body]: require('../../assets/fonts/Inter-Regular.ttf') as number,
  [fonts.strong]: require('../../assets/fonts/Inter-SemiBold.ttf') as number,
  [fonts.heading]: require('../../assets/fonts/PlusJakartaSans-Bold.ttf') as number,
  [fonts.title]: require('../../assets/fonts/PlusJakartaSans-ExtraBold.ttf') as number,
  [fonts.icons]: require('../../assets/fonts/CalendarIcons.ttf') as number,
};
