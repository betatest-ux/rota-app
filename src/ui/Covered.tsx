import { type ReactNode, createContext, useContext, useEffect } from 'react';
import { BackHandler, Keyboard, Modal, type ModalProps, StyleSheet, View } from 'react-native';

/** What is hiding the app at the moment, if anything. */
const Cover = createContext<ReactNode>(null);

/** Hides the app behind something else, without closing it, so nothing being typed is lost. */
export function Covered(props: { children: ReactNode; cover: ReactNode; show: boolean }) {
  const { show } = props;
  const above = useContext(Cover);
  useEffect(() => {
    if (!show) return;
    Keyboard.dismiss();
    // Back would move the screens that are hidden.
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => subscription.remove();
  }, [show]);
  return (
    <View style={styles.all}>
      <View style={show ? styles.hidden : styles.all}>
        <Cover value={above ?? (show ? props.cover : null)}>{props.children}</Cover>
      </View>
      {show ? props.cover : null}
    </View>
  );
}

/** A window of its own, which the cover would not reach. So it is hidden in the same way. */
export function Window({ children, onRequestClose, ...props }: ModalProps) {
  const cover = useContext(Cover);
  return (
    <Modal {...props} onRequestClose={(event) => (cover ? undefined : onRequestClose?.(event))}>
      <View style={cover ? styles.hidden : styles.all}>{children}</View>
      {cover}
    </Modal>
  );
}

const styles = StyleSheet.create({
  all: { flex: 1 },
  // Out of sight for screen readers as well.
  hidden: { display: 'none' },
});
