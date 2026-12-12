export function canaryLabel(input: string): string {
  const parts = input.split(":");
  return parts[1].trim().toUpperCase();
}
