/** Saves text that was made in the browser as a Markdown file. */
export function downloadText(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // Safari reads the file only after the click
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
