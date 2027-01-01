import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n/en-GB';
import { useLive } from '@/services/calendar/CalendarProvider';
import { Field } from '@/ui/Field';
import { Text } from '@/ui/Text';
import { ShiftRow } from '@/ui/calendar/Entries';
import { useLooks } from '@/ui/calendar/useLooks';
import { space } from '@/ui/theme';

const LIMIT = 200;

export default function SearchScreen() {
  const { bottom } = useSafeAreaInsets();
  const looks = useLooks();
  const [text, setText] = useState('');
  const found = useLive((store) => store.search(text, LIMIT), [text]);
  return (
    <FlatList
      keyboardDismissMode="on-drag"
      data={found}
      keyExtractor={(shift) => shift.id}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingBottom: space.l + bottom }]}
      ListHeaderComponent={
        <View style={styles.header}>
          <Field
            label={t.search.label}
            help={t.search.help}
            value={text}
            onChangeText={setText}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
          />
          {found.length === LIMIT ? <Text soft>{t.search.many(LIMIT)}</Text> : null}
        </View>
      }
      ListEmptyComponent={text.trim() === '' ? undefined : <Text>{t.search.none}</Text>}
      renderItem={({ item }) => <ShiftRow shift={item} looks={looks} withDate />}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.m,
    gap: space.s,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  header: { gap: space.s },
});
