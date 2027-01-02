import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n/en-GB';
import { keepPicture, pictureUri } from '@/services/calendar/phone';

import { Button, IconButton } from './Button';
import { Card, Notice } from './Card';
import { Window } from './Covered';
import { Text } from './Text';
import { corner, space, useTheme } from './theme';

export type Picture = { id: string; file: string; addedAt: number };

/** The phone's own picker, so the app only ever sees the pictures that are chosen. */
export function Pictures(props: {
  pictures: Picture[];
  newId: () => string;
  onChange: (pictures: Picture[]) => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { pictures, newId, onChange } = props;
  const [problem, setProblem] = useState<string | null>(null);
  const [shown, setShown] = useState<Picture | null>(null);

  const add = async (from: 'camera' | 'library') => {
    setProblem(null);
    try {
      if (from === 'camera') {
        const { granted } = await ImagePicker.requestCameraPermissionsAsync();
        if (!granted) return setProblem(t.edit.noCamera);
      }
      // Smaller files, still sharp enough to read a printed rota.
      const options = { mediaTypes: 'images', quality: 0.7, exif: false } as const;
      const result =
        from === 'camera'
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);
      const uri = result.assets?.[0]?.uri;
      if (result.canceled || !uri) return;
      const file = await keepPicture(uri);
      onChange([...pictures, { id: newId(), file, addedAt: Date.now() }]);
    } catch {
      setProblem(t.edit.pictureFailed);
    }
  };

  return (
    <Card title={t.edit.pictures}>
      {pictures.length > 0 ? (
        <View style={styles.row}>
          {pictures.map((picture, i) => (
            <Pressable
              key={picture.id}
              accessibilityRole="imagebutton"
              accessibilityLabel={t.edit.picture(i + 1)}
              onPress={() => setShown(picture)}
            >
              <Image
                source={{ uri: pictureUri(picture.file) }}
                style={[styles.small, { backgroundColor: theme.line }]}
              />
            </Pressable>
          ))}
        </View>
      ) : null}
      {problem ? <Notice>{problem}</Notice> : null}
      <View style={styles.row}>
        <Button
          kind="secondary"
          icon="camera"
          label={t.edit.takePicture}
          onPress={() => void add('camera')}
        />
        <Button
          kind="secondary"
          icon="picture"
          label={t.edit.choosePicture}
          onPress={() => void add('library')}
        />
      </View>
      <Text kind="small" soft>
        {t.edit.confidential}
      </Text>
      <Text kind="small" soft>
        {t.edit.picturesHelp}
      </Text>
      {shown ? (
        <Window animationType="fade" onRequestClose={() => setShown(null)}>
          <View
            accessibilityViewIsModal
            style={[styles.full, { paddingTop: insets.top, paddingBottom: insets.bottom }]}
          >
            <View style={[styles.fullTop, { backgroundColor: theme.surface }]}>
              <Button
                kind="danger"
                icon="bin"
                label={t.edit.removePicture}
                onPress={() => {
                  onChange(pictures.filter(({ id }) => id !== shown.id));
                  setShown(null);
                }}
              />
              <IconButton icon="close" label={t.edit.close} onPress={() => setShown(null)} />
            </View>
            <Image
              accessibilityLabel={t.edit.picture(pictures.indexOf(shown) + 1)}
              source={{ uri: pictureUri(shown.file) }}
              resizeMode="contain"
              style={styles.picture}
            />
          </View>
        </Window>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  small: { width: 88, height: 88, borderRadius: corner.s },
  full: { flex: 1, backgroundColor: '#000000' },
  fullTop: { flexDirection: 'row', justifyContent: 'space-between' },
  picture: { flex: 1 },
});
