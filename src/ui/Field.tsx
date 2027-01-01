import { type ReactNode, useRef } from 'react';
import {
  Pressable,
  StyleSheet,
  Switch,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  View,
} from 'react-native';

import { t } from '@/i18n/en-GB';

import { Icon } from './Icon';
import { Text } from './Text';
import { corner, fonts, minimumTarget, space, useTheme } from './theme';

export function Labelled({ label, help, children, onLabel }: LabelledProps) {
  return (
    <View style={styles.field}>
      <Text kind="label" onPress={onLabel}>
        {label}
      </Text>
      {children}
      {help ? (
        <Text kind="small" soft>
          {help}
        </Text>
      ) : null}
    </View>
  );
}
type LabelledProps = {
  label: string;
  help?: string;
  children: ReactNode;
  /** Tapping the words above a box opens the keyboard for it, as on a web page. */
  onLabel?: () => void;
};

export function Field({
  label,
  help,
  ...input
}: TextInputProps & { label: string; help?: string }) {
  const theme = useTheme();
  const box = useRef<TextInputInstance>(null);
  return (
    <Labelled label={label} help={help} onLabel={() => box.current?.focus()}>
      <TextInput
        ref={box}
        accessibilityLabel={label}
        placeholderTextColor={theme.textSoft}
        {...input}
        style={[
          styles.input,
          input.multiline && styles.tall,
          { backgroundColor: theme.surface, borderColor: theme.edge, color: theme.text },
        ]}
      />
    </Labelled>
  );
}

/** Every notes field in the app is this one, so none can miss the reminder (PLAN.md section 7). */
export const NotesField = (props: { value: string; onChangeText: (text: string) => void }) => (
  <Field label={t.edit.notes} help={t.edit.confidential} multiline maxLength={4000} {...props} />
);

export type Choice<T> = { value: T; label: string; detail?: string; mark?: ReactNode };
/** Pick one of a few. They wrap, so large text never cuts one off. */
export function Choices<T extends string | number | boolean>(props: {
  label: string;
  hideLabel?: boolean;
  options: readonly Choice<T>[];
  value: T | null;
  onChange: (value: T) => void;
  help?: string;
}) {
  const theme = useTheme();
  const { label, options, value, onChange, help } = props;
  const buttons = (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.choices}>
      {options.map((option) => {
        const checked = option.value === value;
        const ink = checked ? theme.onPrimary : theme.text;
        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked }}
            accessibilityLabel={option.detail ? `${option.label}, ${option.detail}` : option.label}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [
              styles.choice,
              { opacity: pressed ? 0.7 : 1 },
              checked
                ? { backgroundColor: theme.primary, borderColor: theme.primary }
                : { backgroundColor: theme.surface, borderColor: theme.edge },
            ]}
          >
            {option.mark}
            <View style={styles.shrink}>
              <Text kind="label" color={ink}>
                {option.label}
              </Text>
              {option.detail ? (
                <Text kind="small" color={ink}>
                  {option.detail}
                </Text>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
  if (props.hideLabel) return buttons;
  return (
    <Labelled label={label} help={help}>
      {buttons}
    </Labelled>
  );
}

export function SwitchRow(props: {
  label: string;
  help?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  const { label, help, value, onChange } = props;
  return (
    <View style={styles.row}>
      <View style={styles.grow}>
        <Text kind="label">{label}</Text>
        {help ? (
          <Text kind="small" soft>
            {help}
          </Text>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: theme.primary, false: theme.edge }}
      />
    </View>
  );
}

export function CheckRow(props: {
  label: string;
  detail?: string;
  mark?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const theme = useTheme();
  const { label, detail, mark, checked, onChange } = props;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      onPress={() => onChange(!checked)}
      style={styles.row}
    >
      <View
        style={[
          styles.box,
          { borderColor: checked ? theme.primary : theme.edge },
          checked && { backgroundColor: theme.primary },
        ]}
      >
        {checked ? <Icon name="check" size={20} color={theme.onPrimary} /> : null}
      </View>
      {mark}
      <View style={styles.grow}>
        <Text kind="strong">{label}</Text>
        {detail ? (
          <Text kind="small" soft>
            {detail}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs + 2 },
  input: {
    minHeight: minimumTarget,
    borderWidth: 1,
    borderRadius: corner.s,
    paddingHorizontal: space.m - 4,
    paddingVertical: space.s,
    fontFamily: fonts.body,
    fontSize: 17,
  },
  tall: { minHeight: 96, textAlignVertical: 'top' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  choice: {
    minHeight: minimumTarget,
    minWidth: minimumTarget,
    maxWidth: '100%',
    borderWidth: 1,
    borderRadius: corner.m,
    paddingHorizontal: space.m - 4,
    paddingVertical: space.s,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.s,
  },
  row: { minHeight: minimumTarget, flexDirection: 'row', alignItems: 'center', gap: space.m },
  box: {
    width: 28,
    height: 28,
    borderWidth: 2,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1 },
  shrink: { flexShrink: 1 },
});
