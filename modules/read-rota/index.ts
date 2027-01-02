import { requireNativeModule } from 'expo';

/**
 * Reads the writing in a picture or PDF, all on the phone: Apple Vision on iPhone and Tesseract on
 * Android (docs/decisions/0018). One page is open at a time. Errors have the code ERR_CANNOT_OPEN.
 */
type ReadRotaModule = {
  /** Opens a picture, or a page of a PDF counting from 0, and gives a small grey copy. */
  openAsync(
    url: string,
    page: number,
    longest: number,
  ): Promise<{
    pages: number;
    width: number;
    height: number;
    small: { width: number; height: number; grey: Uint8Array };
  }>;
  /** Reads lines of writing, given their corners on the full-size page. */
  readAsync(lines: { quad: number[]; light: boolean }[]): Promise<string[]>;
  /** Finds every word on the page, and where it is. */
  wordsAsync(): Promise<{ text: string; x0: number; y0: number; x1: number; y1: number }[]>;
  /** What a QR code on the page says, if there is one. */
  codeAsync(): Promise<string | null>;
  close(): void;
  /** Saves the first page of a PDF as a PNG picture, this many pixels wide. */
  savePictureAsync(pdf: string, picture: string, width: number): Promise<void>;
};

export default requireNativeModule<ReadRotaModule>('ReadRota');
