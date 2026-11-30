import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
  // Tests mit `@vitest-environment node` haben kein Browserfenster.
  if (typeof window !== 'undefined') window.localStorage.clear();
});
