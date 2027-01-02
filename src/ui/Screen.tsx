import { HeaderHeightContext } from 'expo-router/react-navigation';
import { type ReactNode, use } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarText } from './Text';
import { space, useTheme } from './theme';
import { useKeyboardOpen } from './useKeyboardOpen';

/** A page that scrolls, with room for the keyboard and an optional bar of buttons at the bottom. */
export function Screen({ children, footer, top }: Props) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  const header = use(HeaderHeightContext) ?? 0;
  return (
    <KeyboardAvoidingView
      // Android needs this too: the window no longer shrinks when the keyboard opens.
      behavior="padding"
      keyboardVerticalOffset={header}
      style={[
        styles.screen,
        // Outside the part that scrolls, so that words never slide under the phone's clock.
        { backgroundColor: theme.background, paddingTop: top ? insets.top : 0 },
      ]}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: space.m },
          { paddingBottom: space.l + (footer ? 0 : insets.bottom) },
          { paddingLeft: space.m + insets.left, paddingRight: space.m + insets.right },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: theme.surface,
              borderColor: theme.line,
              paddingBottom: space.s + (keyboardOpen ? 0 : insets.bottom),
            },
          ]}
        >
          <BarText>{footer}</BarText>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
type Props = {
  children: ReactNode;
  footer?: ReactNode;
  /** For screens without a header of their own. */
  top?: boolean;
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: space.m, width: '100%', maxWidth: 720, alignSelf: 'center' },
  footer: {
    borderTopWidth: 1,
    paddingTop: space.s,
    paddingHorizontal: space.m,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.s,
  },
});
