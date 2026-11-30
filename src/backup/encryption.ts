/*
 * Passwortverschlüsselung mit der Web Crypto API:
 * PBKDF2 (SHA-256) leitet aus dem Passwort einen Schlüssel ab, AES-GCM verschlüsselt und
 * schützt die Daten gegen Veränderung.
 */
import { expectNumber, expectRecord, expectString, ValidationError } from '../lib/validation';

/** Empfehlung der OWASP für PBKDF2-HMAC-SHA256 (Stand 2023). */
export const DEFAULT_ITERATIONS = 600_000;
const MIN_ITERATIONS = 1_000;

export interface EncryptedData {
  readonly kdf: {
    readonly name: 'PBKDF2';
    readonly hash: 'SHA-256';
    readonly iterations: number;
    readonly salt: string;
  };
  readonly cipher: { readonly name: 'AES-GCM'; readonly iv: string };
  readonly data: string;
}

export class WrongPasswordError extends Error {
  constructor() {
    super('Das Passwort ist falsch oder die Datei wurde verändert.');
    this.name = 'WrongPasswordError';
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(text: string, what: string): Uint8Array<ArrayBuffer> {
  try {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    throw new ValidationError(`${what}: ungültige Kodierung`);
  }
}

async function deriveKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptText(
  plaintext: string,
  password: string,
  iterations: number = DEFAULT_ITERATIONS,
): Promise<EncryptedData> {
  if (password === '') throw new Error('Ein Passwort ist erforderlich.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, iterations);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plaintext),
  );
  return {
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: toBase64(salt) },
    cipher: { name: 'AES-GCM', iv: toBase64(iv) },
    data: toBase64(new Uint8Array(ciphertext)),
  };
}

/** Prüft die Struktur verschlüsselter Daten aus einer Datei. */
export function parseEncryptedData(value: unknown): EncryptedData {
  const record = expectRecord(value, 'Verschlüsselung');
  const kdf = expectRecord(record.kdf, 'kdf');
  const cipher = expectRecord(record.cipher, 'cipher');
  if (kdf.name !== 'PBKDF2' || kdf.hash !== 'SHA-256' || cipher.name !== 'AES-GCM') {
    throw new ValidationError('Unbekanntes Verschlüsselungsverfahren');
  }
  const iterations = expectNumber(kdf.iterations, 'kdf.iterations');
  if (!Number.isInteger(iterations) || iterations < MIN_ITERATIONS) {
    throw new ValidationError('kdf.iterations: ungültig');
  }
  return {
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: expectString(kdf.salt, 'kdf.salt') },
    cipher: { name: 'AES-GCM', iv: expectString(cipher.iv, 'cipher.iv') },
    data: expectString(record.data, 'data'),
  };
}

export async function decryptText(encrypted: EncryptedData, password: string): Promise<string> {
  const salt = fromBase64(encrypted.kdf.salt, 'kdf.salt');
  const iv = fromBase64(encrypted.cipher.iv, 'cipher.iv');
  const data = fromBase64(encrypted.data, 'data');
  const key = await deriveKey(password, salt, encrypted.kdf.iterations);
  try {
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new WrongPasswordError();
  }
}
