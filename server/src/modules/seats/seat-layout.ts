/**
 * Row labels are generated rather than stored as an order field. The event
 * section already caps rows at 50, so A..Z and then AA..AX cover the UI.
 */
export function rowLabel(index: number): string {
  let value = index;
  let label = '';

  do {
    label = String.fromCharCode(65 + (value % 26)) + label;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);

  return label;
}
