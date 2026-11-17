/**
 * Pulls a latitude/longitude pair out of whatever an admin pastes: a bare
 * "12.9716, 77.5946", or a full Google Maps address-bar link, which carries
 * the coordinates as "@12.9716,77.5946,17z" or "?q=12.9716,77.5946". A
 * shortened share link (maps.app.goo.gl/...) has no coordinates in the URL
 * itself, so it is not supported — the admin needs the expanded link.
 */
export function parseCoordinates(input: string): { lat: number; lng: number } | null {
  const match = input.match(/(-?\d{1,2}\.\d{3,}),\s*(-?\d{1,3}\.\d{3,})/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}
