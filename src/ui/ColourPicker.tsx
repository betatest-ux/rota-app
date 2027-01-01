import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { type Hsv, fromHsv, inkOn, toHsv } from '@/domain/calendar/colour';
import { t } from '@/i18n/en-GB';
import { colourNames } from '@/i18n/en-GB/colours';

import { Button } from './Button';
import { Labelled } from './Field';
import { Icon } from './Icon';
import { Slider } from './Slider';
import { minimumTarget, space, useTheme } from './theme';

const steps = (number: number) => Array.from({ length: number }, (_, i) => i / (number - 1));

/** Twenty-four to tap, or any colour at all with the sliders. */
export function ColourPicker(props: { value: string; onChange: (colour: string) => void }) {
  const theme = useTheme();
  const { value, onChange } = props;
  // Kept apart from the colour, because grey has no hue and the slider would jump to red.
  const [mix, setMix] = useState<Hsv | null>(null);
  const change = (part: Partial<Hsv>) => {
    const next = { ...mix!, ...part };
    setMix(next);
    onChange(fromHsv(next));
  };
  return (
    <Labelled label={t.edit.colour}>
      <View accessibilityRole="radiogroup" accessibilityLabel={t.edit.colour} style={styles.grid}>
        {Object.entries(colourNames).map(([colour, name]) => (
          <Pressable
            key={colour}
            accessibilityRole="radio"
            accessibilityState={{ checked: colour === value }}
            accessibilityLabel={name}
            onPress={() => {
              setMix(null);
              onChange(colour);
            }}
            style={[
              styles.swatch,
              { backgroundColor: colour, borderColor: colour === value ? theme.text : theme.line },
            ]}
          >
            {colour === value ? <Icon name="check" color={inkOn(colour)} /> : null}
          </Pressable>
        ))}
      </View>
      {mix ? (
        <>
          <Slider
            label={t.edit.hue}
            value={mix.hue / 360}
            track={steps(13).map((at) => fromHsv({ hue: at * 360, strength: 1, brightness: 1 }))}
            onChange={(at) => change({ hue: Math.min(359, at * 360) })}
          />
          <Slider
            label={t.edit.strength}
            value={mix.strength}
            track={steps(9).map((strength) => fromHsv({ ...mix, strength }))}
            onChange={(strength) => change({ strength })}
          />
          <Slider
            label={t.edit.brightness}
            value={mix.brightness}
            track={steps(9).map((brightness) => fromHsv({ ...mix, brightness }))}
            onChange={(brightness) => change({ brightness })}
          />
        </>
      ) : (
        <Button
          kind="quiet"
          icon="settings"
          label={t.edit.ownColour}
          onPress={() => setMix(toHsv(value))}
        />
      )}
    </Labelled>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  swatch: {
    width: minimumTarget,
    height: minimumTarget,
    borderRadius: 24,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
