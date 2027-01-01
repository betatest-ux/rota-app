import { Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose';
import {
  background,
  cornerRadius,
  fillMaxSize,
  fillMaxWidth,
  height,
  openURL,
  padding,
  paddingAll,
  width,
} from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

import { type WeekProps, emptyWeek } from './props';

function Week({ label, days }: WeekProps) {
  'widget';
  return (
    <Column
      modifiers={[
        fillMaxSize(),
        background('#0f5257'),
        cornerRadius(20),
        openURL('myshiftworkcalendar://'),
        paddingAll(14),
      ]}
    >
      <Text color="#f4a259" style={{ fontSize: 14, fontWeight: 'bold' }}>
        {label}
      </Text>
      <Spacer modifiers={[height(8)]} />
      <Row modifiers={[fillMaxWidth()]}>
        {days.map(({ day, number, today, code, colour, ink }, i) => (
          <Column key={i} horizontalAlignment="center" modifiers={[width(38)]}>
            <Text
              color={today ? '#f4a259' : '#ffffff'}
              style={{ fontSize: 13, fontWeight: today ? 'bold' : 'normal' }}
            >
              {day}
            </Text>
            <Text
              color={today ? '#f4a259' : '#ffffff'}
              style={{ fontSize: 16, fontWeight: today ? 'bold' : 'normal' }}
            >
              {number}
            </Text>
            <Text
              color={ink}
              maxLines={1}
              style={{ fontSize: 13, fontWeight: 'bold' }}
              modifiers={[background(colour), cornerRadius(6), padding(5, 4, 5, 4)]}
            >
              {code === '' ? '–' : code}
            </Text>
          </Column>
        ))}
      </Row>
    </Column>
  );
}

// The name must match app.json.
export default createWidget('WeekWidget', Week, emptyWeek);
