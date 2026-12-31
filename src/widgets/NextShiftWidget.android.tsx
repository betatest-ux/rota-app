import { Column, Text } from '@expo/ui/jetpack-compose';
import { background, fillMaxSize, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

import { emptyNextShift, type NextShiftProps } from './nextShift';

function NextShift({ title, when }: NextShiftProps) {
  'widget';
  return (
    <Column modifiers={[fillMaxSize(), background('#0f5257'), paddingAll(16)]}>
      <Text color="#f4a259">{title}</Text>
      <Text color="#ffffff">{when}</Text>
    </Column>
  );
}

// The name must match app.json.
export default createWidget('NextShiftWidget', NextShift, emptyNextShift);
