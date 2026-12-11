/**
 * One quoted CSV text cell. A cell that starts like a formula (= + - @, or a
 * tab or carriage return that some spreadsheets strip before reading one)
 * is prefixed with ' so a name can't run as a spreadsheet formula.
 */
export function csvText(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}
