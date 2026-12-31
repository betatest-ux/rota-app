import { openDatabaseSync } from 'expo-sqlite';

/** Lives in the app's files folder, which Android Auto Backup and iCloud backup include. */
export const database = openDatabaseSync('calendar.db');
