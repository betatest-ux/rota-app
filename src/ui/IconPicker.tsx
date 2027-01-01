import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { t } from '@/i18n/en-GB';

import { Button } from './Button';
import { Field, Labelled } from './Field';
import { Icon, shiftIcons } from './Icon';
import { Sheet } from './Sheet';
import { corner, minimumTarget, space, useTheme } from './theme';

export function IconPicker(props: {
  value: string | null;
  onChange: (icon: string | null) => void;
}) {
  const theme = useTheme();
  const { value, onChange } = props;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const name = value && value in t.icons ? t.icons[value as keyof typeof t.icons] : t.edit.noIcon;
  const wanted = text.trim().toLowerCase();
  const choose = (icon: string | null) => {
    onChange(icon);
    setOpen(false);
    setText('');
  };
  return (
    <Labelled label={t.edit.icon}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t.edit.icon}, ${name}`}
        onPress={() => setOpen(true)}
        style={[styles.box, { backgroundColor: theme.surface, borderColor: theme.edge }]}
      >
        <Icon name={value ?? 'add'} size={28} color={value ? theme.text : theme.textSoft} />
      </Pressable>
      {open ? (
        <Sheet title={t.edit.icon} onClose={() => setOpen(false)}>
          <Field label={t.edit.findIcon} value={text} onChangeText={setText} autoCorrect={false} />
          <View style={styles.grid}>
            {shiftIcons
              .filter((icon) => t.icons[icon].toLowerCase().includes(wanted))
              .map((icon) => (
                <Pressable
                  key={icon}
                  accessibilityRole="button"
                  accessibilityLabel={t.icons[icon]}
                  accessibilityState={{ selected: icon === value }}
                  onPress={() => choose(icon)}
                  style={[
                    styles.box,
                    { backgroundColor: theme.surface },
                    { borderColor: icon === value ? theme.primary : theme.line },
                  ]}
                >
                  <Icon name={icon} size={28} color={theme.text} />
                </Pressable>
              ))}
          </View>
          <Button kind="quiet" label={t.edit.noIcon} onPress={() => choose(null)} />
        </Sheet>
      ) : null}
    </Labelled>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  box: {
    width: minimumTarget + 8,
    height: minimumTarget + 8,
    borderWidth: 2,
    borderRadius: corner.m,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
