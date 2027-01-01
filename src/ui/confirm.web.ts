/* Only for looking at screens in a browser while building them. */
export function confirm(question: string, detail: string, _action: string, onYes: () => void) {
  if (window.confirm(`${question}\n\n${detail}`)) onYes();
}
