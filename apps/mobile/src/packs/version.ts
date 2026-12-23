const NUMERIC_VERSION = /^[0-9]+(\.[0-9]+)*$/;

/** Compares two dotted numeric versions (CalVer or major.minor.patch): negative, 0 or positive. */
export function compareVersions(a: string, b: string): number {
  if (!NUMERIC_VERSION.test(a) || !NUMERIC_VERSION.test(b)) {
    throw new Error(`Surum bicimi gecersiz: ${JSON.stringify([a, b])}`);
  }
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}
