import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n/en-GB';

import { IconButton } from './Button';
import { Window } from './Covered';
import { PageText, Text } from './Text';
import { corner, space, useTheme } from './theme';

/** Slides up from the bottom, where a thumb can reach it. */
export function Sheet(props: { title: string; onClose: () => void; children: ReactNode }) {
  const theme = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <Window transparent animationType="slide" onRequestClose={props.onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={styles.back}>
        {/* Tapping outside closes it. Screen readers have the close button instead. */}
        <Pressable accessible={false} style={styles.outside} onPress={props.onClose} />
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: theme.background }]}
        >
          <View style={styles.top}>
            <Text kind="heading" style={styles.grow}>
              {props.title}
            </Text>
            <IconButton icon="close" label={t.edit.close} onPress={props.onClose} />
          </View>
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: space.l + bottom }]}
            keyboardShouldPersistTaps="handled"
          >
            <PageText>{props.children}</PageText>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Window>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#00000080' },
  outside: { flex: 1, minHeight: 64 },
  sheet: {
    borderTopLeftRadius: corner.l,
    borderTopRightRadius: corner.l,
    flexShrink: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  top: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.m, paddingTop: space.s },
  grow: { flex: 1 },
  content: { paddingHorizontal: space.m, gap: space.m },
});
