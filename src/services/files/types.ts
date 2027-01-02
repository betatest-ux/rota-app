import type { PageReader } from '@/services/import/read-page';

export type PickedFile = { url: string; name: string };
/** Kinds of file the app can make, with what other apps call them. */
export const fileKinds = {
  pdf: { mime: 'application/pdf', uti: 'com.adobe.pdf' },
  png: { mime: 'image/png', uti: 'public.png' },
  csv: { mime: 'text/csv', uti: 'public.comma-separated-values-text' },
  ics: { mime: 'text/calendar', uti: 'com.apple.ical.ics' },
  txt: { mime: 'text/plain', uti: 'public.plain-text' },
  myshifts: { mime: 'application/json', uti: 'public.json' },
} as const;
export type FileKind = keyof typeof fileKinds;

/** Files and pictures the user chooses, or sends to somebody. */
export type Files = {
  /** Null if the user changes their mind. Throws `NoCamera` if the camera is not allowed. */
  takePicture: () => Promise<PickedFile | null>;
  choosePicture: () => Promise<PickedFile | null>;
  chooseFile: () => Promise<PickedFile | null>;
  bytes: (url: string) => Promise<Uint8Array>;
  /** Deletes the app's own copy. The one the user chose is never touched. */
  forget: (url: string) => void;
  reader: PageReader;
  /** Opens the phone's own share sheet. */
  share: (name: string, kind: FileKind, data: Uint8Array | string) => Promise<void>;
  /** Sends words, for a message. */
  shareText: (text: string) => Promise<void>;
  /** Makes a PDF from a page, or a picture of its first page. */
  print: (
    html: string,
    kind: 'pdf' | 'png',
    size: { width: number; height: number },
  ) => Promise<Uint8Array>;
};
export class NoCamera extends Error {}
