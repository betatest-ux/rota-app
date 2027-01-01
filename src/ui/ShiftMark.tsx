import { StyleSheet, View } from 'react-native';

import { inkOn } from '@/domain/calendar/colour';
import { t } from '@/i18n/en-GB';
import type { ShiftStatus } from '@/db/schema';
import type { Row } from '@/db/store';

import { Icon } from './Icon';
import { Text } from './Text';
import { fonts, useTheme } from './theme';

export type Look = { name: string; code: string; colour: string; icon: string | null };
/** How a shift looks. One whose type has been deleted takes its job's colour. */
export function lookOf(type: Row<'shift_type'> | undefined, job: Row<'job'> | undefined): Look {
  return {
    name: type?.name ?? t.calendar.shift,
    code: type?.shortCode ?? t.calendar.shift.slice(0, 2),
    colour: type?.colour ?? job?.colour ?? '#47585a',
    icon: type?.icon ?? null,
  };
}

/**
 * The coloured block for a shift. One you are not working is only an outline, and crossed out if
 * it was cancelled or swapped, so it never depends on the colour.
 */
export function ShiftMark(props: {
  look: Pick<Look, 'code' | 'colour' | 'icon'>;
  status?: ShiftStatus;
  size?: 'cell' | 'small' | 'large';
}) {
  const theme = useTheme();
  const { look, status = 'planned', size = 'small' } = props;
  const solid = status === 'planned' || status === 'worked';
  const ink = solid ? inkOn(look.colour) : theme.text;
  const crossed = status === 'cancelled' || status === 'swapped';
  const withIcon = look.icon !== null && size !== 'cell';
  return (
    <View
      style={[
        styles.mark,
        styles[size],
        solid
          ? { backgroundColor: look.colour, borderColor: look.colour }
          : { backgroundColor: theme.surface, borderColor: look.colour },
      ]}
    >
      {withIcon ? <Icon name={look.icon!} size={size === 'large' ? 24 : 18} color={ink} /> : null}
      <Text
        color={ink}
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
        style={[styles.code, crossed && styles.crossed]}
      >
        {look.code}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    borderWidth: 2,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cell: { alignSelf: 'stretch', flexGrow: 1, flexBasis: 0, maxHeight: 34 },
  small: { minWidth: 44, minHeight: 40, paddingHorizontal: 4 },
  large: { minWidth: 56, minHeight: 56, paddingHorizontal: 6 },
  code: { fontFamily: fonts.strong, fontSize: 13, lineHeight: 17 },
  crossed: { textDecorationLine: 'line-through' },
});
