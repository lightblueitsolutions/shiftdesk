export function canaryLabel(input: string): string {
  const parts = input.split(":");
  // Without a ":" separator there is no second part; fall back to the whole input.
  const label = parts.length > 1 ? parts[1] : parts[0];
  return label.trim().toUpperCase();
}
