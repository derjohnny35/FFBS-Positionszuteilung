/**
 * Gibt eine Datei an den Nutzer. Auf dem iPad öffnet sich das Teilen-Menü („In Dateien
 * sichern“, OneDrive …); sonst wird die Datei heruntergeladen.
 * Gibt `false` zurück, wenn der Nutzer das Teilen abgebrochen hat.
 */
export async function saveFile(name: string, content: string, type: string): Promise<boolean> {
  const file = new File([content], name, { type });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      // Teilen nicht möglich: auf Download ausweichen.
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

export function readFileAsText(file: Blob): Promise<string> {
  return file.text();
}
