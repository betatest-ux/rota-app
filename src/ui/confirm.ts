import { Alert } from 'react-native';

import { t } from '@/i18n/en-GB';

/** Only for things undo cannot put right, or that are bigger than they look. */
export function confirm(question: string, detail: string, action: string, onYes: () => void) {
  Alert.alert(question, detail, [
    { text: t.edit.cancel, style: 'cancel' },
    { text: action, style: 'destructive', onPress: onYes },
  ]);
}
