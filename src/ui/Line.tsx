import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { space } from './theme';

/** A name with an amount at the end of the line. Read out together. */
export function Line({
  label,
  detail,
  amount,
}: {
  label: string;
  detail?: string;
  amount: string;
}) {
  return (
    <View accessible style={styles.line}>
      <View style={styles.grow}>
        <Text>{label}</Text>
        {detail ? (
          <Text kind="small" soft>
            {detail}
          </Text>
        ) : null}
      </View>
      <Text kind="strong" style={styles.amount}>
        {amount}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // With large text the amount moves below instead of squeezing the words.
  line: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m },
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: '55%' },
  amount: { marginLeft: 'auto' },
});
