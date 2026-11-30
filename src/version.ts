/** Wird beim Bauen aus `package.json` eingesetzt (siehe `vite.config.ts`). */
declare const __APP_VERSION__: string;

/** Versionsnummer der App, z. B. „1.1.0“. Neue Version: `npm version <x.y.z> --no-git-tag-version`. */
export const APP_VERSION: string = __APP_VERSION__;
