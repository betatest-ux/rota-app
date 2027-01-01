import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/** While it is open it covers the phone's own buttons, so nothing needs to leave room for them. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const listeners = [
      Keyboard.addListener('keyboardDidShow', () => setOpen(true)),
      Keyboard.addListener('keyboardDidHide', () => setOpen(false)),
    ];
    return () => listeners.forEach((listener) => listener.remove());
  }, []);
  return open;
}
