/* Kleine Hilfsfunktionen, um Daten unbekannter Herkunft (Speicher, Dateien) zu prüfen. */

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function expectRecord(value: unknown, what: string): Record<string, unknown> {
  if (!isRecord(value)) throw new ValidationError(`${what}: Objekt erwartet`);
  return value;
}

export function expectArray(value: unknown, what: string): unknown[] {
  if (!Array.isArray(value)) throw new ValidationError(`${what}: Liste erwartet`);
  return value;
}

export function expectString(value: unknown, what: string): string {
  if (typeof value !== 'string') throw new ValidationError(`${what}: Text erwartet`);
  return value;
}

export function expectNumber(value: unknown, what: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ValidationError(`${what}: Zahl erwartet`);
  }
  return value;
}

export function expectBoolean(value: unknown, what: string): boolean {
  if (typeof value !== 'boolean') throw new ValidationError(`${what}: Wahrheitswert erwartet`);
  return value;
}

export function expectOneOf<T extends string>(
  value: unknown,
  options: readonly T[],
  what: string,
): T {
  if (typeof value !== 'string' || !(options as readonly string[]).includes(value)) {
    throw new ValidationError(`${what}: ungültiger Wert`);
  }
  return value as T;
}
