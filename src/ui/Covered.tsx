import { type ReactNode, useEffect } from 'react';
import { BackHandler, Keyboard, StyleSheet, View } from 'react-native';

/** Hides the app behind something else, without closing it, so nothing being typed is lost. */
export function Covered(props: { children: ReactNode; cover: ReactNode; show: boolean }) {
  const { show } = props;
  useEffect(() => {
    if (!show) return;
    Keyboard.dismiss();
    // Back would move the screens that are hidden.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [show]);
  return (
    <View style={styles.all}>
      <View style={show ? styles.hidden : styles.all}>{props.children}</View>
      {show ? props.cover : null}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { flex: 1 },
  // Out of sight for screen readers as well.
  hidden: { display: 'none' },
});
