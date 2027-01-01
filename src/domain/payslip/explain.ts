import { A_FEW_PENCE } from './compare';

/** Something that could be wrong, or paid at another time, and what it would do to a payslip. */
export type Suspect = {
  /** The same kind of slip, so that several shifts can be listed together. */
  reason:
    | 'shift_missing'
    | 'change_missing'
    | 'payment_missing'
    | 'one_payment_missing'
    | 'shift_extra'
    | 'shift_from_before'
    | 'change_from_before';
  /** A shift, or a line of the estimate. */
  id: string;
  /** Payslip less estimate, if this were the only thing wrong. */
  gross: number;
  minutes: number;
};
/** A payslip shows hours to two decimal places, which is not always a whole minute. */
const A_MINUTE = 1;

/**
 * Which single slip would account for the whole difference. It finds nothing rather than guess at
 * a mix of several. When the payslip shows hours, a slip that fits those as well comes first.
 */
export function explainDifference(
  suspects: Suspect[],
  difference: { gross: number; minutes: number | null },
): Suspect[] {
  if (Math.abs(difference.gross) <= A_FEW_PENCE) return [];
  const fits = suspects.filter(
    ({ gross }) => gross !== 0 && Math.abs(gross - difference.gross) <= A_FEW_PENCE,
  );
  const { minutes } = difference;
  if (minutes === null) return fits;
  const both = fits.filter((suspect) => Math.abs(suspect.minutes - minutes) <= A_MINUTE);
  return both.length > 0 ? both : fits;
}
