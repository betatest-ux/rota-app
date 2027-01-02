import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

import { newId } from '@/services/calendar/phone';
import { REM } from '@/services/share/html';

import ReadRota from '../../../modules/read-rota';
import { type Files, NoCamera, type PickedFile, fileKinds } from './types';

/* Everything here talks to the phone, and is replaced by a stand-in when testing. */

/** Its own folder each time, so that two files with the same name never meet. */
function temporary(name: string): File {
  const folder = new Directory(Paths.cache, 'sharing', newId());
  folder.create({ intermediates: true });
  return new File(folder, name);
}
/** Other apps may still be reading the last file when the share sheet closes, so it goes next time. */
function clear() {
  const folder = new Directory(Paths.cache, 'sharing');
  if (folder.exists) folder.delete();
}
// An iPhone puts the files you pick in `tmp`, beside `Library`, and sometimes adds `/private`.
const plain = (url: string) => url.replace('file:///private/', 'file:///');
const places = [Paths.cache.uri, Paths.cache.uri.replace(/Library\/Caches\/?$/, 'tmp/')].map(plain);
/** A copy made for this app. A file in Google Drive or iCloud is the user's own. */
const isOurs = (url: string) => places.some((place) => plain(url).startsWith(place));
const BIGGEST = 100_000_000;
const picked = (result: ImagePicker.ImagePickerResult): PickedFile | null => {
  const asset = result.assets?.[0];
  return result.canceled || !asset ? null : { url: asset.uri, name: asset.fileName ?? '' };
};
// A pixel on a printed page is a point on an iPhone, and three quarters of one on Android.
const base = `<style>html { font-size: ${Platform.OS === 'ios' ? REM : (REM * 4) / 3}px }</style>`;
// As sharp as possible, because small writing has to be read.
const options = { mediaTypes: 'images', quality: 1, exif: false } as const;

export const files: Files = {
  async takePicture() {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) throw new NoCamera();
    return picked(await ImagePicker.launchCameraAsync(options));
  },
  choosePicture: async () => picked(await ImagePicker.launchImageLibraryAsync(options)),
  async chooseFile() {
    const chosen = await File.pickFileAsync({ mimeTypes: '*/*' });
    return chosen.canceled ? null : { url: chosen.result.uri, name: chosen.result.name };
  },
  async bytes(url) {
    const file = new File(url);
    // A video chosen by mistake would use up the phone's memory and close the app.
    if ((file.size ?? 0) > BIGGEST) throw new RangeError('Too big');
    return file.bytes();
  },
  forget(url) {
    try {
      if (isOurs(url)) new File(url).delete();
    } catch {
      // The phone clears this folder by itself in the end.
    }
  },
  reader: ReadRota,
  async share(name, kind, data) {
    clear();
    const file = temporary(name);
    await file.write(data);
    const { mime, uti } = fileKinds[kind];
    await Sharing.shareAsync(file.uri, { mimeType: mime, UTI: uti, dialogTitle: name });
  },
  shareText: async (text) => void (await Share.share({ message: text })),
  async print(html, kind, size) {
    const { uri } = await Print.printToFileAsync({
      ...{ html: html.replace('</head>', `${base}</head>`), ...size },
      margins: { left: 0, top: 0, right: 0, bottom: 0 },
    });
    const pdf = new File(uri);
    try {
      if (kind === 'pdf') return await pdf.bytes();
      const picture = temporary('rota.png');
      // Sharp on any phone, and small enough to send.
      await ReadRota.savePictureAsync(pdf.uri, picture.uri, Math.min(2400, size.width * 2));
      return await picture.bytes();
    } finally {
      pdf.delete();
    }
  },
};
