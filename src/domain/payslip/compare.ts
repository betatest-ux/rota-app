/** Payslips round in different places, so a few pence is not worth a phone call. */
export const A_FEW_PENCE = 500;

export type Payslip = {
  minutes: number | null;
  gross: number;
  deductions: { name: string; amount: number }[];
  net: number | null;
};
export type Comparison = {
  /** More than nothing when the payslip says more than the estimate. */
  gross: number;
  minutes: number | null;
  result: 'same' | 'rounding' | 'less' | 'more';
  /** What is left after the deductions, and how far the payslip's own total is from it. */
  takeHome: number;
  addsUp: boolean | null;
};

export function comparePayslip(
  payslip: Payslip,
  estimate: { total: number; paidMinutes: number },
): Comparison {
  const gross = payslip.gross - estimate.total;
  const takeHome =
    payslip.gross - payslip.deductions.reduce((total, { amount }) => total + amount, 0);
  return {
    gross,
    minutes: payslip.minutes === null ? null : payslip.minutes - estimate.paidMinutes,
    result:
      gross === 0
        ? 'same'
        : Math.abs(gross) <= A_FEW_PENCE
          ? 'rounding'
          : gross < 0
            ? 'less'
            : 'more',
    takeHome,
    addsUp: payslip.net === null ? null : payslip.net === takeHome,
  };
}
