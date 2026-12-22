import type { Page, Request } from '@playwright/test';
import { expect } from '@playwright/test';
import { e2eEnv } from './env.js';

export interface ThirdPartyViolation {
  readonly url: string;
  readonly resourceType: string;
}

export interface NetworkGuardHandle {
  readonly violations: ThirdPartyViolation[];
  assertNoThirdPartyRequests(): void;
  detach(): void;
}

const ALLOWED_LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function attachZeroThirdPartyGuard(
  page: Page,
  options?: { allowFakeCas?: boolean },
): NetworkGuardHandle {
  const allowedOrigins = new Set<string>([
    new URL(e2eEnv.baseUrl).origin,
    new URL(e2eEnv.apiUrl).origin,
  ]);
  if (options?.allowFakeCas ?? true) {
    allowedOrigins.add(new URL(e2eEnv.fakeCasUrl).origin);
  }

  const violations: ThirdPartyViolation[] = [];

  const onRequest = (req: Request): void => {
    const urlStr = req.url();
    if (
      urlStr.startsWith('data:') ||
      urlStr.startsWith('blob:') ||
      urlStr.startsWith('about:') ||
      urlStr.startsWith('chrome-extension:')
    ) {
      return;
    }
    try {
      const parsed = new URL(urlStr);
      if (allowedOrigins.has(parsed.origin) || ALLOWED_LOCAL_HOSTNAMES.has(parsed.hostname)) {
        return;
      }
      violations.push({
        url: urlStr,
        resourceType: req.resourceType(),
      });
    } catch {
      violations.push({
        url: urlStr,
        resourceType: req.resourceType(),
      });
    }
  };

  page.on('request', onRequest);

  return {
    violations,
    assertNoThirdPartyRequests(): void {
      expect(
        violations,
        `Detected ${violations.length} forbidden third-party browser request(s):\n${JSON.stringify(violations, null, 2)}`,
      ).toEqual([]);
    },
    detach(): void {
      page.off('request', onRequest);
    },
  };
}
