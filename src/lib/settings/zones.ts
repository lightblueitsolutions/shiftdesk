/**
 * Time zones offered in Settings. ICU in some runtimes still lists India
 * under its old name, Asia/Calcutta, and omits Asia/Kolkata, which is what
 * every tenant stores; a select missing the stored value silently falls
 * back to its first option and would save the wrong zone.
 */
export function timeZones(current?: string): string[] {
  const all = new Set<string>(Intl.supportedValuesOf("timeZone"));
  all.add("Asia/Kolkata");
  all.add("UTC");
  if (current) all.add(current);
  return [...all].sort();
}
