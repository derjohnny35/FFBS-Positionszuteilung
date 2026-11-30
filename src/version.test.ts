import { describe, expect, it } from 'vitest';
import packageJson from '../package.json';
import { APP_VERSION } from './version';

describe('APP_VERSION', () => {
  it('entspricht der Version in package.json', () => {
    expect(APP_VERSION).toBe(packageJson.version);
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
