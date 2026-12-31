import { Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';

import { emptyNextShift, type NextShiftProps } from './nextShift';

function NextShift({ title, when }: NextShiftProps) {
  'widget';
  return (
    <VStack alignment="leading" modifiers={[containerBackground('#0f5257', 'widget')]}>
      <Text modifiers={[foregroundStyle('#f4a259')]}>{title}</Text>
      <Text modifiers={[foregroundStyle('#ffffff')]}>{when}</Text>
    </VStack>
  );
}

// The name must match app.json.
export default createWidget('NextShiftWidget', NextShift, emptyNextShift);
