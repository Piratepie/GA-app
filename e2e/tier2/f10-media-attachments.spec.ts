import {
  assertCanonicalError,
  createPdfBuffer,
  createPngBuffer,
  expect,
  test,
} from '../fixtures/index.js';

test.describe('Tier 2 — F10: Media & Attachments Negative & Security', () => {
  test('T2-F10-01: Oversized file (> 50 MB) is rejected with 413 FILE_TOO_LARGE @m1 @security', async ({
    adminClient,
  }) => {
    const fiftyOneMb = Buffer.alloc(51 * 1024 * 1024, 0x41);
    fiftyOneMb.write('%PDF-1.4\n', 0, 'ascii');

    const res = await adminClient.uploadMultipart('/api/v1/media/attachments', {
      kind: 'PUBLIC_ATTACHMENT',
      file: {
        name: 'oversized-51mb.pdf',
        mimeType: 'application/pdf',
        buffer: fiftyOneMb,
      },
    });
    expect(res.status).toBe(413);
    expect(assertCanonicalError(res).error.code).toBe('FILE_TOO_LARGE');
  });

  test('T2-F10-02: Disallowed MIME types and dangerous extensions (.html, .sh, .svg XSS) are rejected with 400 @m1 @security', async ({
    adminClient,
  }) => {
    const payloads = [
      {
        name: 'evil.html',
        mimeType: 'text/html',
        content: '<html><script>alert(1)</script></html>',
      },
      { name: 'shell.sh', mimeType: 'application/x-sh', content: '#!/bin/sh\necho pwn' },
      {
        name: 'xss.svg',
        mimeType: 'image/svg+xml',
        content: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      },
    ];

    for (const item of payloads) {
      const imgRes = await adminClient.uploadMultipart('/api/v1/media/images', {
        file: {
          name: item.name,
          mimeType: item.mimeType,
          buffer: Buffer.from(item.content, 'utf8'),
        },
      });
      expect(imgRes.status).toBe(400);
      assertCanonicalError(imgRes);

      const attRes = await adminClient.uploadMultipart('/api/v1/media/attachments', {
        kind: 'PUBLIC_ATTACHMENT',
        file: {
          name: item.name,
          mimeType: item.mimeType,
          buffer: Buffer.from(item.content, 'utf8'),
        },
      });
      expect(attRes.status).toBe(400);
      assertCanonicalError(attRes);
    }
  });

  test('T2-F10-03: Magic-byte spoofing (HTML disguised as fake.png with image/png) is rejected with 400 @m1 @security', async ({
    adminClient,
  }) => {
    const spoofed = await adminClient.uploadMultipart('/api/v1/media/images', {
      file: {
        name: 'fake.png',
        mimeType: 'image/png',
        buffer: Buffer.from('<html><script>alert(1)</script></html>', 'utf8'),
      },
    });
    expect(spoofed.status).toBe(400);
    expect(assertCanonicalError(spoofed).error.code).toBe('INVALID_FILE_TYPE');

    const spoofedPdf = await adminClient.uploadMultipart('/api/v1/media/attachments', {
      kind: 'PUBLIC_ATTACHMENT',
      file: {
        name: 'fake.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('NOT_A_REAL_PDF_HEADER', 'utf8'),
      },
    });
    expect(spoofedPdf.status).toBe(400);
    expect(assertCanonicalError(spoofedPdf).error.code).toBe('INVALID_FILE_TYPE');
  });

  test('T2-F10-04: Path traversal filename and encoded traversal GET cannot escape local storage root @m1 @security', async ({
    adminClient,
    anonClient,
  }) => {
    const png = createPngBuffer(32, 32);
    const upload = await adminClient.uploadMultipart<{ id: string; url: string }>(
      '/api/v1/media/images',
      {
        file: {
          name: '../../evil/../../avatar.png',
          mimeType: 'image/png',
          buffer: png,
        },
      },
    );
    expect([201, 400]).toContain(upload.status);
    if (upload.status === 201) {
      expect(upload.body.url).not.toContain('..');
    }

    const traversal = await anonClient.get('/api/v1/media/images/..%2F..%2Fetc%2Fpasswd');
    expect([400, 404]).toContain(traversal.status);
    expect(traversal.rawText).not.toContain('root:x:');
  });

  test('T2-F10-05: Permission matrix — image upload restricted to DashMgr/Admin and private attachment isolated to owner/OppMgr/Admin @m1 @security @invariant', async ({
    adminClient,
    anonClient,
    clientAs,
  }) => {
    const del1 = await clientAs('delegateNL');
    const del2 = await clientAs('delegateIT');
    const oppMgr = await clientAs('oppMgr');
    const png = createPngBuffer(20, 20);

    // Image upload forbidden for regular delegate & oppMgr; 401 for anon
    const anonImg = await anonClient.uploadMultipart('/api/v1/media/images', {
      file: { name: 'a.png', mimeType: 'image/png', buffer: png },
    });
    expect(anonImg.status).toBe(401);

    for (const forbidden of [del1, oppMgr]) {
      const res = await forbidden.uploadMultipart('/api/v1/media/images', {
        file: { name: 'a.png', mimeType: 'image/png', buffer: png },
      });
      expect(res.status).toBe(403);
      assertCanonicalError(res);
    }

    // Private attachment created by delegate_nl
    const privUpload = await del1.uploadMultipart<{ id: string; url: string }>(
      '/api/v1/media/attachments',
      {
        kind: 'PRIVATE_ATTACHMENT',
        file: {
          name: 'secret.pdf',
          mimeType: 'application/pdf',
          buffer: createPdfBuffer('secret'),
        },
      },
    );
    expect(privUpload.status).toBe(201);

    // Other delegate gets 403; anon gets 401
    const otherDl = await del2.get(privUpload.body.url);
    expect(otherDl.status).toBe(403);
    assertCanonicalError(otherDl);

    const anonPrivDl = await anonClient.get(privUpload.body.url);
    expect(anonPrivDl.status).toBe(401);

    // Public attachment requires auth (anon gets 401)
    const pubUpload = await adminClient.uploadMultipart<{ id: string; url: string }>(
      '/api/v1/media/attachments',
      {
        kind: 'PUBLIC_ATTACHMENT',
        file: { name: 'pub.pdf', mimeType: 'application/pdf', buffer: createPdfBuffer('public') },
      },
    );
    expect(pubUpload.status).toBe(201);
    const anonPubDl = await anonClient.get(pubUpload.body.url);
    expect(anonPubDl.status).toBe(401);
  });

  test('T2-F10-06: Requesting non-existent image or attachment ID returns 404 MEDIA_NOT_FOUND @m1', async ({
    clientAs,
  }) => {
    const delClient = await clientAs('delegateNL');

    const imgRes = await delClient.get('/api/v1/media/images/nonexistent-id-000');
    expect(imgRes.status).toBe(404);
    expect(assertCanonicalError(imgRes).error.code).toBe('MEDIA_NOT_FOUND');

    const attRes = await delClient.get('/api/v1/media/attachments/nonexistent-id-000');
    expect(attRes.status).toBe(404);
    expect(assertCanonicalError(attRes).error.code).toBe('MEDIA_NOT_FOUND');
  });
});
