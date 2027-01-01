import { Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxSize,
  height,
  openURL,
  padding,
  paddingAll,
  width,
} from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

import { type NextShiftProps, emptyNextShift } from './props';

function NextShift({ label, when, name, code, colour, ink }: NextShiftProps) {
  'widget';
  return (
    <Column
      modifiers={[
        fillMaxSize(),
        background('#0f5257'),
        cornerRadius(20),
        openURL('myshiftworkcalendar://'),
        paddingAll(16),
      ]}
    >
      <Row verticalAlignment="center">
        {code === '' ? null : (
          <Text
            color={ink}
            style={{ fontSize: 14, fontWeight: 'bold' }}
            modifiers={[background(colour), cornerRadius(6), padding(8, 3, 8, 3)]}
          >
            {code}
          </Text>
        )}
        {code === '' ? null : <Spacer modifiers={[width(8)]} />}
        <Text color="#f4a259" style={{ fontSize: 14, fontWeight: 'bold' }}>
          {label}
        </Text>
      </Row>
      <Spacer modifiers={[height(6)]} />
      <Text color="#ffffff" maxLines={2} style={{ fontSize: 20, fontWeight: 'bold' }}>
        {name}
      </Text>
      <Text color="#ffffff" maxLines={3} style={{ fontSize: 16 }}>
        {when}
      </Text>
    </Column>
  );
}

// The name must match app.json.
export default createWidget('NextShiftWidget', NextShift, emptyNextShift);
