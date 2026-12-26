import { createSessionCookie, resetDatabase, seedBaseFixtures } from '@ga-app/test-utils';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestAppBundle, type TestAppBundle } from '../setup/test-app.js';

describe('Media Upload, Inline Sharp 600x600 Thumbnail, Kind Isolation & Private Attachment Auth (PG 18)', () => {
  let bundle: TestAppBundle;

  beforeAll(async () => {
    const dbUrl = process.env.TEST_DATABASE_URL;
    if (!dbUrl) throw new Error('TEST_DATABASE_URL not set');
    bundle = await createTestAppBundle(dbUrl);
  });

  afterAll(async () => {
    await bundle.cleanup();
  });

  beforeEach(async () => {
    await resetDatabase(bundle.prismaHandle.pool);
    await seedBaseFixtures(bundle.prismaHandle.pool);
  });

  it('uploads 1200x900 PNG, serves unauthenticated 600x450 WebP thumbnail, and rejects SVG', async () => {
    const dashMgr = await createSessionCookie(bundle.prismaHandle.pool, 'dashboard_mgr');
    const png1200x900 = await sharp({
      create: {
        width: 1200,
        height: 900,
        channels: 4,
        background: { r: 0, g: 174, b: 239, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const form = new FormData();
    form.append('file', new File([new Uint8Array(png1200x900)], 'hero.png', { type: 'image/png' }));

    const uploadRes = await bundle.app.request('/api/v1/media/images', {
      method: 'POST',
      headers: { Cookie: dashMgr.cookieHeader },
      body: form,
    });
    expect(uploadRes.status).toBe(201);
    const body = (await uploadRes.json()) as { id: string; url: string; thumbnailUrl: string };
    expect(body.thumbnailUrl).toBe(`/api/v1/media/images/${body.id}?thumb=true`);

    // Unauthenticated thumbnail fetch returns 600x450 WebP
    const thumbRes = await bundle.app.request(body.thumbnailUrl);
    expect(thumbRes.status).toBe(200);
    expect(thumbRes.headers.get('content-type')).toBe('image/webp');
    const thumbBuf = Buffer.from(await thumbRes.arrayBuffer());
    const meta = await sharp(thumbBuf).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(600);
    expect(meta.height).toBe(450);

    // SVG upload rejected with 400 INVALID_FILE_TYPE
    const svgForm = new FormData();
    svgForm.append(
      'file',
      new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'], 'xss.svg', {
        type: 'image/svg+xml',
      }),
    );
    const svgRes = await bundle.app.request('/api/v1/media/images', {
      method: 'POST',
      headers: { Cookie: dashMgr.cookieHeader },
      body: svgForm,
    });
    expect(svgRes.status).toBe(400);
  });

  it('enforces strict owner/manager authorization on PRIVATE_ATTACHMENT and kind isolation on /images/:id', async () => {
    const member1 = await createSessionCookie(bundle.prismaHandle.pool, 'delegate_nl');
    const member2 = await createSessionCookie(bundle.prismaHandle.pool, 'delegate_it');
    const oppMgr = await createSessionCookie(bundle.prismaHandle.pool, 'opp_mgr');
    const admin = await createSessionCookie(bundle.prismaHandle.pool, 'admin');

    const form = new FormData();
    form.append(
      'file',
      new File([Buffer.from('%PDF-1.4\nconfidential')], 'motivation.pdf', {
        type: 'application/pdf',
      }),
    );
    form.append('kind', 'PRIVATE_ATTACHMENT');

    const uploadRes = await bundle.app.request('/api/v1/media/attachments', {
      method: 'POST',
      headers: { Cookie: member1.cookieHeader },
      body: form,
    });
    expect(uploadRes.status).toBe(201);
    const { id } = (await uploadRes.json()) as { id: string };

    // Owner -> 200
    expect(
      (
        await bundle.app.request(`/api/v1/media/attachments/${id}`, {
          headers: { Cookie: member1.cookieHeader },
        })
      ).status,
    ).toBe(200);

    // Other member -> 403
    expect(
      (
        await bundle.app.request(`/api/v1/media/attachments/${id}`, {
          headers: { Cookie: member2.cookieHeader },
        })
      ).status,
    ).toBe(403);

    // Unauthenticated -> 401
    expect((await bundle.app.request(`/api/v1/media/attachments/${id}`)).status).toBe(401);

    // Unattached private file: Opportunities manager -> 403, Admin -> 200
    expect(
      (
        await bundle.app.request(`/api/v1/media/attachments/${id}`, {
          headers: { Cookie: oppMgr.cookieHeader },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await bundle.app.request(`/api/v1/media/attachments/${id}`, {
          headers: { Cookie: admin.cookieHeader },
        })
      ).status,
    ).toBe(200);

    // Once attached to an application, Opportunities manager -> 200
    await bundle.deps.prisma.opportunity.create({
      data: {
        name: 'Media Auth Call',
        content: '',
        yearOfCreation: new Date().getUTCFullYear(),
        publishedSince: new Date(Date.now() - 1000),
        applications: {
          create: {
            userId: 'delegate_nl',
            motivation: 'Attached',
            attachments: {
              create: { expectedAttachmentName: 'Motivation', mediaFileId: id },
            },
          },
        },
      },
    });
    expect(
      (
        await bundle.app.request(`/api/v1/media/attachments/${id}`, {
          headers: { Cookie: oppMgr.cookieHeader },
        })
      ).status,
    ).toBe(200);

    // Kind isolation: public /media/images/:id MUST NOT serve private attachment
    expect((await bundle.app.request(`/api/v1/media/images/${id}`)).status).toBe(404);
  });

  it('prevents opportunities.manage from downloading delegation signed letters', async () => {
    const member = await createSessionCookie(bundle.prismaHandle.pool, 'delegate_nl');
    const oppMgr = await createSessionCookie(bundle.prismaHandle.pool, 'opp_mgr');
    const delMgr = await createSessionCookie(bundle.prismaHandle.pool, 'scrutineer');
    const admin = await createSessionCookie(bundle.prismaHandle.pool, 'admin');

    await bundle.deps.prisma.permissionRole.create({
      data: {
        name: 'Delegation Reviewer',
        permissions: ['delegations.manage'],
        members: { create: { userId: 'scrutineer' } },
      },
    });

    const form = new FormData();
    form.append(
      'file',
      new File([Buffer.from('%PDF-1.4\nsigned-delegation')], 'delegation.pdf', {
        type: 'application/pdf',
      }),
    );
    form.append('kind', 'PRIVATE_ATTACHMENT');
    const uploadRes = await bundle.app.request('/api/v1/media/attachments', {
      method: 'POST',
      headers: { Cookie: member.cookieHeader },
      body: form,
    });
    expect(uploadRes.status).toBe(201);
    const { id } = (await uploadRes.json()) as { id: string };

    const event = await bundle.deps.prisma.gaEvent.create({ data: { name: 'GA Delegation Test' } });
    const org = await bundle.deps.prisma.nationalOrganisation.create({
      data: { code: 'NL', name: 'ESN Netherlands' },
    });
    await bundle.deps.prisma.delegation.create({
      data: { eventId: event.id, organisationId: org.id, documentId: id },
    });

    // opportunities.manage must NOT access delegation letters
    expect(
      (
        await bundle.app.request(`/api/v1/media/attachments/${id}`, {
          headers: { Cookie: oppMgr.cookieHeader },
        })
      ).status,
    ).toBe(403);
    // delegations.manage and admin CAN access delegation letters
    expect(
      (
        await bundle.app.request(`/api/v1/media/attachments/${id}`, {
          headers: { Cookie: delMgr.cookieHeader },
        })
      ).status,
    ).toBe(200);
    expect(
      (
        await bundle.app.request(`/api/v1/media/attachments/${id}`, {
          headers: { Cookie: admin.cookieHeader },
        })
      ).status,
    ).toBe(200);
  });

  it('rejects attachment uploads from banned users', async () => {
    const banned = await createSessionCookie(bundle.prismaHandle.pool, 'banned_user');

    const form = new FormData();
    form.append(
      'file',
      new File([Buffer.from('%PDF-1.4\nbanned-upload')], 'spam.pdf', {
        type: 'application/pdf',
      }),
    );
    form.append('kind', 'PRIVATE_ATTACHMENT');

    const uploadRes = await bundle.app.request('/api/v1/media/attachments', {
      method: 'POST',
      headers: { Cookie: banned.cookieHeader },
      body: form,
    });
    expect(uploadRes.status).toBe(403);
  });

  it('downloads non-Latin-1 Unicode attachment filenames cleanly with RFC 5987 Content-Disposition (no 500)', async () => {
    const member = await createSessionCookie(bundle.prismaHandle.pool, 'delegate_nl');
    const unicodeFilename = 'résumé_Ελλάδα—2026.pdf';

    const form = new FormData();
    form.append(
      'file',
      new File([Buffer.from('%PDF-1.4\nunicode-attachment')], unicodeFilename, {
        type: 'application/pdf',
      }),
    );
    form.append('kind', 'PRIVATE_ATTACHMENT');

    const uploadRes = await bundle.app.request('/api/v1/media/attachments', {
      method: 'POST',
      headers: { Cookie: member.cookieHeader },
      body: form,
    });
    expect(uploadRes.status).toBe(201);
    const { id } = (await uploadRes.json()) as { id: string };

    const downloadRes = await bundle.app.request(`/api/v1/media/attachments/${id}`, {
      headers: { Cookie: member.cookieHeader },
    });
    expect(downloadRes.status).toBe(200);
    const disposition = downloadRes.headers.get('content-disposition') ?? '';
    expect(disposition).toContain('attachment; filename="');
    expect(disposition).toContain(`filename*=UTF-8''${encodeURIComponent(unicodeFilename)}`);
    expect((await downloadRes.text()).startsWith('%PDF-1.4')).toBe(true);
  });
});
