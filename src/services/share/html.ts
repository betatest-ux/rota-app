/** Pages for printing. Sizes are in `rem`, and `rem` is the same size on paper on both phones. */
export const esc = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (letter) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[letter]!,
  );

/** A4, in points. */
export const A4 = { width: 595, height: 842 };
/** How many points a `rem` is. */
export const REM = 11;

const styles = `
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; color: #172b2d; background: #fff;
    font-family: -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif; line-height: 1.35; }
  h1 { font-size: 1.7rem; margin: 0; }
  h2 { font-size: 1.15rem; margin: 1.4rem 0 0.4rem; break-after: avoid; }
  p { margin: 0.2rem 0; }
  .soft { color: #47585a; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th, td { text-align: left; padding: 0.3rem 0.45rem; border-bottom: 1px solid #c9d6d7;
    vertical-align: middle; }
  th { font-size: 0.85rem; }
  .number { text-align: right; white-space: nowrap; }
  .whole { white-space: nowrap; }
  .total td { font-weight: 700; border-top: 2px solid #172b2d; }
  .mark { display: inline-block; min-width: 2.6rem; padding: 0.15rem 0.35rem; border-radius: 0.35rem;
    text-align: center; font-weight: 700; margin-right: 0.3rem; }
  .month { table-layout: fixed; }
  .month th { text-align: center; border: 0; }
  .month td { border: 1px solid #c9d6d7; height: 6.4rem; padding: 0.2rem; vertical-align: top; }
  .month .out { background: #f3f7f7; }
  .month .date { font-size: 0.85rem; }
  .month .shift { border-radius: 0.3rem; padding: 0.1rem 0.15rem; margin-top: 0.15rem;
    text-align: center; font-size: 0.72rem; line-height: 1.2; overflow: hidden; }
  .month .shift b { display: block; font-size: 0.95rem; white-space: nowrap; }
  .foot { margin-top: 1rem; font-size: 0.85rem; }
`;

export function page(body: string, options: { margin: string }): string {
  return `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>@page { margin: ${options.margin}; } ${styles}</style></head><body>${body}</body></html>`;
}
