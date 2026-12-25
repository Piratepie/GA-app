import {
  createJpegBuffer,
  createPdfBuffer,
  createPngBuffer,
  createWebpBuffer,
  expect,
  parseImageDimensions,
  test,
} from '../fixtures/index.js';

interface MediaFileDto {
  id: string;
  kind: 'IMAGE' | 'PUBLIC_ATTACHMENT' | 'PRIVATE_ATTACHMENT';
  originalName: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  url: string;
  thumbnailUrl: string | null;
  createdAt: string;
}

test.describe('Tier 1 — F10: Media & Attachments (Local Storage + Inline Sharp)', () => {
  test('T1-F10-01: Admin uploads 1200x900 PNG and immediately receives 600x450 WebP thumbnail with zero wait @m1', async ({
    adminClient,
    anonClient,
  }) => {
    const png1200 = createPngBuffer(1200, 900);
    const upload = await adminClient.uploadMultipart<MediaFileDto>('/api/v1/media/images', {
      file: {
        name: 'banner-1200x900.png',
        mimeType: 'image/png',
        buffer: png1200,
      },
    });
    expect(upload.status).toBe(201);
    expect(upload.body.kind).toBe('IMAGE');
    expect(upload.body.url).toBe(`/api/v1/media/images/${upload.body.id}`);
    expect(upload.body.thumbnailUrl).toBe(`/api/v1/media/images/${upload.body.id}?thumb=true`);

    // Immediate (0ms delay) fetch of inline sharp thumbnail
    const thumbRes = await anonClient.downloadBinary(upload.body.thumbnailUrl ?? '');
    expect(thumbRes.status).toBe(200);
    expect(thumbRes.headers['content-type']).toBe('image/webp');
    const dims = parseImageDimensions(thumbRes.buffer);
    expect(dims.format).toBe('webp');
    expect(dims.width).toBeLessThanOrEqual(600);
    expect(dims.height).toBeLessThanOrEqual(600);
    expect(dims.width).toBe(600);
    expect(dims.height).toBe(450);

    // Original image is also served cleanly
    const origRes = await anonClient.downloadBinary(upload.body.url);
    expect(origRes.status).toBe(200);
    expect(origRes.headers['content-type']).toBe('image/png');
    expect(origRes.headers['x-content-type-options']).toBe('nosniff');
  });

  test('T1-F10-02: Dashboard manager uploads a valid JPEG image cleanly @m1', async ({
    clientAs,
    anonClient,
  }) => {
    const dashClient = await clientAs('dashboardMgr');
    const jpeg = createJpegBuffer();
    const upload = await dashClient.uploadMultipart<MediaFileDto>('/api/v1/media/images', {
      file: {
        name: 'announcement.jpg',
        mimeType: 'image/jpeg',
        buffer: jpeg,
      },
    });
    expect(upload.status).toBe(201);
    expect(upload.body.mimeType).toBe('image/jpeg');

    const dl = await anonClient.downloadBinary(upload.body.url);
    expect(dl.status).toBe(200);
    expect(dl.buffer.length).toBeGreaterThan(0);
    expect(dl.headers['content-type']).toBe('image/jpeg');
  });

  test('T1-F10-03: Admin uploads public PDF attachment and delegate downloads exact bytes @m1', async ({
    adminClient,
    clientAs,
  }) => {
    const pdfBuf = createPdfBuffer('Public Agenda E2E');
    const upload = await adminClient.uploadMultipart<MediaFileDto>('/api/v1/media/attachments', {
      kind: 'PUBLIC_ATTACHMENT',
      file: {
        name: 'test-agenda.pdf',
        mimeType: 'application/pdf',
        buffer: pdfBuf,
      },
    });
    expect(upload.status).toBe(201);
    expect(upload.body.kind).toBe('PUBLIC_ATTACHMENT');
    expect(upload.body.originalName).toBe('test-agenda.pdf');
    expect(upload.body.mimeType).toBe('application/pdf');
    expect(upload.body.sizeBytes).toBe(pdfBuf.length);

    const delClient = await clientAs('delegateNL');
    const dl = await delClient.downloadBinary(upload.body.url);
    expect(dl.status).toBe(200);
    expect(dl.headers['content-type']).toBe('application/pdf');
    expect(dl.headers['content-disposition'] ?? '').toContain('attachment');
    expect(dl.buffer.equals(pdfBuf)).toBe(true);
  });

  test('T1-F10-04: Private PDF attachment uploaded by delegate is downloadable by owner and admin, and by opp_mgr only when attached to an application @m1', async ({
    adminClient,
    clientAs,
  }) => {
    const delClient = await clientAs('delegateNL');
    const oppClient = await clientAs('oppMgr');
    const pdfBuf = createPdfBuffer('Private Candidate CV');

    const upload = await delClient.uploadMultipart<MediaFileDto>('/api/v1/media/attachments', {
      kind: 'PRIVATE_ATTACHMENT',
      file: {
        name: 'candidate-cv.pdf',
        mimeType: 'application/pdf',
        buffer: pdfBuf,
      },
    });
    expect(upload.status).toBe(201);
    expect(upload.body.kind).toBe('PRIVATE_ATTACHMENT');

    for (const authorized of [delClient, adminClient]) {
      const dl = await authorized.downloadBinary(upload.body.url);
      expect(dl.status).toBe(200);
      expect(dl.headers['cache-control']).toContain('private');
      expect(dl.buffer.equals(pdfBuf)).toBe(true);
    }

    // Unattached private file is forbidden for opportunities.manage
    const unattached = await oppClient.downloadBinary(upload.body.url);
    expect(unattached.status).toBe(403);

    // Once attached to an application, opportunities.manage can download it
    const opp = await oppClient.post<{ id: string }>('/api/v1/opportunities', {
      name: `E2E Attachment Opp ${Date.now()}`,
      publishedSince: new Date(Date.now() - 60_000).toISOString(),
    });
    expect(opp.status).toBe(201);
    try {
      const appRes = await delClient.post<{ id: string }>(
        `/api/v1/opportunities/${opp.body.id}/applications`,
        {
          motivation: 'E2E private attachment authorization check',
          attachments: [{ expectedAttachmentName: 'CV', mediaFileId: upload.body.id }],
        },
      );
      expect(appRes.status).toBe(201);

      const attached = await oppClient.downloadBinary(upload.body.url);
      expect(attached.status).toBe(200);
      expect(attached.headers['cache-control']).toContain('private');
      expect(attached.buffer.equals(pdfBuf)).toBe(true);
    } finally {
      await oppClient.delete(`/api/v1/opportunities/${opp.body.id}`);
    }
  });

  test('T1-F10-05: Small 120x80 PNG does not upscale in thumbnail and WebP upload succeeds @m1', async ({
    adminClient,
    anonClient,
  }) => {
    const smallPng = createPngBuffer(120, 80);
    const pngUpload = await adminClient.uploadMultipart<MediaFileDto>('/api/v1/media/images', {
      file: {
        name: 'small-120x80.png',
        mimeType: 'image/png',
        buffer: smallPng,
      },
    });
    expect(pngUpload.status).toBe(201);

    const thumbRes = await anonClient.downloadBinary(pngUpload.body.thumbnailUrl ?? '');
    expect(thumbRes.status).toBe(200);
    const dims = parseImageDimensions(thumbRes.buffer);
    expect(dims.width).toBeLessThanOrEqual(120);
    expect(dims.height).toBeLessThanOrEqual(80);

    const webpBuf = createWebpBuffer();
    const webpUpload = await adminClient.uploadMultipart<MediaFileDto>('/api/v1/media/images', {
      file: {
        name: 'tiny.webp',
        mimeType: 'image/webp',
        buffer: webpBuf,
      },
    });
    expect(webpUpload.status).toBe(201);
    expect(webpUpload.body.mimeType).toBe('image/webp');
  });
});
