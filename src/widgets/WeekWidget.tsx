import { HStack, Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  cornerRadius,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';

import { type WeekProps, emptyWeek } from './props';

function Week({ label, days }: WeekProps) {
  'widget';
  return (
    <VStack alignment="leading" spacing={8} modifiers={[containerBackground('#0f5257', 'widget')]}>
      <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle('#f4a259')]}>
        {label}
      </Text>
      <HStack spacing={5}>
        {days.map(({ day, number, today, code, colour, ink }, i) => (
          <VStack key={i} spacing={4} modifiers={[frame({ maxWidth: 999 })]}>
            <Text
              modifiers={[
                font({ size: 12, weight: today ? 'bold' : 'regular' }),
                foregroundStyle(today ? '#f4a259' : '#ffffff'),
              ]}
            >
              {day}
            </Text>
            <Text
              modifiers={[
                font({ size: 15, weight: today ? 'bold' : 'regular' }),
                foregroundStyle(today ? '#f4a259' : '#ffffff'),
              ]}
            >
              {number}
            </Text>
            <Text
              modifiers={[
                font({ size: 13, weight: 'bold' }),
                foregroundStyle(ink),
                lineLimit(1),
                minimumScaleFactor(0.5),
                frame({ maxWidth: 999, minHeight: 30, maxHeight: 30 }),
                background(colour),
                cornerRadius(6),
              ]}
            >
              {code === '' ? '–' : code}
            </Text>
          </VStack>
        ))}
      </HStack>
    </VStack>
  );
}

// The name must match app.json.
export default createWidget('WeekWidget', Week, emptyWeek);
