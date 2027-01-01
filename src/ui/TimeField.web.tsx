/* Only for looking at screens in a browser while building them. */
import { Field } from './Field';

type Props = { label: string; value: string; onChange: (value: string) => void };
const Typed = ({ label, value, onChange }: Props) => (
  <Field
    label={label}
    defaultValue={value}
    onChangeText={(text) => /^[\d:-]{5,10}$/.test(text) && onChange(text)}
  />
);
export const TimeField = Typed;
export const DateField = Typed;
