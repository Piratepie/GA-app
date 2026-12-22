export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kilobytes = bytes / 1024;
  return kilobytes < 1024
    ? `${Math.round(kilobytes)} kB`
    : `${(kilobytes / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB`;
}
