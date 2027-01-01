import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  containerBackground,
  cornerRadius,
  font,
  foregroundStyle,
  lineLimit,
  minimumScaleFactor,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';

import { type NextShiftProps, emptyNextShift } from './props';

function NextShift({ label, when, name, code, colour, ink }: NextShiftProps) {
  'widget';
  return (
    <VStack alignment="leading" spacing={4} modifiers={[containerBackground('#0f5257', 'widget')]}>
      <HStack>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle('#f4a259')]}>
          {label}
        </Text>
        <Spacer />
        {code === '' ? null : (
          <Text
            modifiers={[
              font({ size: 13, weight: 'bold' }),
              foregroundStyle(ink),
              padding({ horizontal: 7, vertical: 3 }),
              background(colour),
              cornerRadius(6),
            ]}
          >
            {code}
          </Text>
        )}
      </HStack>
      <Spacer />
      <Text
        modifiers={[
          font({ size: 19, weight: 'bold' }),
          foregroundStyle('#ffffff'),
          lineLimit(2),
          minimumScaleFactor(0.7),
        ]}
      >
        {name}
      </Text>
      <Text
        modifiers={[
          font({ size: 15 }),
          foregroundStyle('#ffffff'),
          lineLimit(3),
          minimumScaleFactor(0.7),
        ]}
      >
        {when}
      </Text>
    </VStack>
  );
}

// The name must match app.json.
export default createWidget('NextShiftWidget', NextShift, emptyNextShift);
