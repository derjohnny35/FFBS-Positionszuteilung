/** Zufallsquelle mit Werten im Bereich [0, 1). In Tests wird eine reproduzierbare verwendet. */
export type Random = () => number;

/** Reproduzierbarer Zufallsgenerator (mulberry32) für Tests. */
export function createSeededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Kryptografisch erzeugte Zufallszahlen für die echte Losung. */
export function createSecureRandom(): Random {
  const buffer = new Uint32Array(1);
  return () => {
    crypto.getRandomValues(buffer);
    return (buffer[0] as number) / 4294967296;
  };
}

/** Ganze Zahl im Bereich [0, maxExclusive). */
export function randomInt(maxExclusive: number, random: Random): number {
  return Math.floor(random() * maxExclusive);
}

/** Gibt eine zufällig gemischte Kopie zurück (Fisher-Yates). */
export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1, random);
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}
