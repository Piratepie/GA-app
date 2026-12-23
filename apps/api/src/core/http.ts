export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** RFC 6266 attachment header with an ASCII fallback and a UTF-8 file name. */
export function buildAttachmentContentDisposition(name: string): string {
  const wellFormedName = name.toWellFormed();
  let asciiFallback = '';
  let utf8Clean = '';

  for (let i = 0; i < wellFormedName.length; i += 1) {
    const ch = wellFormedName[i] ?? '';
    const code = wellFormedName.charCodeAt(i);
    const isControl = code <= 0x1f || code === 0x7f;
    if (!isControl) {
      utf8Clean += ch;
    }
    const isPrintableAscii = code >= 0x20 && code <= 0x7e;
    if (!isPrintableAscii || ch === '"' || ch === '\\' || ch === ';') {
      asciiFallback += '_';
    } else {
      asciiFallback += ch;
    }
  }

  const safeAscii = asciiFallback.length > 0 ? asciiFallback : 'download';
  const safeUtf8 = utf8Clean.length > 0 ? utf8Clean : 'download';
  const encodedUtf8 = encodeURIComponent(safeUtf8.toWellFormed()).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `attachment; filename="${safeAscii}"; filename*=UTF-8''${encodedUtf8}`;
}

export function xlsxResponse(buffer: Buffer, fileName: string): Response {
  return downloadResponse(buffer, fileName, XLSX_MIME);
}

export function docxResponse(buffer: Buffer, fileName: string): Response {
  return downloadResponse(buffer, fileName, DOCX_MIME);
}

export function markdownResponse(text: string, fileName: string): Response {
  return downloadResponse(Buffer.from(text), fileName, 'text/markdown; charset=utf-8');
}

export function jsonFileResponse(data: unknown, fileName: string): Response {
  return downloadResponse(Buffer.from(JSON.stringify(data, null, 2)), fileName, 'application/json');
}

function downloadResponse(buffer: Buffer, fileName: string, mimeType: string): Response {
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': mimeType,
      'Content-Disposition': buildAttachmentContentDisposition(fileName),
      'Cache-Control': 'no-store',
    },
  });
}
