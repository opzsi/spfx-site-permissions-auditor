/**
 * Saves text as a file in the browser. Data stays on the user's machine; nothing is uploaded.
 * CSV gets a UTF-8 byte order mark so Excel shows non-ASCII names correctly.
 */
export function downloadText(fileName: string, text: string, mime: 'text/csv' | 'application/json'): void {
  const content = mime === 'text/csv' ? '\ufeff' + text : text;
  const blob = new Blob([content], { type: mime + ';charset=utf-8' });
  const nav = window.navigator as Navigator & { msSaveOrOpenBlob?: (b: Blob, n: string) => boolean };
  if (typeof nav.msSaveOrOpenBlob === 'function') {
    nav.msSaveOrOpenBlob(blob, fileName);
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
