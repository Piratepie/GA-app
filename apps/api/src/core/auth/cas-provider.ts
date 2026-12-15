import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { badGateway, unauthorized } from '../errors.js';
import type { AuthenticatedProfile, AuthProvider } from './provider.js';

export interface CasProviderConfig {
  casUrl: string;
  validatePath: '/serviceValidate' | '/p3/serviceValidate';
  fetchFn?: typeof fetch;
}

const XML_PREDEFINED_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
};

function decodeStandardXmlEntities(value: string): string {
  return value.replace(
    /&(?:amp|lt|gt|quot|apos);/g,
    (entity) => XML_PREDEFINED_ENTITIES[entity] ?? entity,
  );
}

function readAttrString(attrs: Record<string, unknown>, key: string): string {
  const val = attrs[`cas:${key}`] ?? attrs[key];
  if (typeof val === 'string') return decodeStandardXmlEntities(val).trim();
  if (typeof val === 'number') return String(val);
  return '';
}

function readAttrRoles(attrs: Record<string, unknown>): string[] {
  const raw = attrs['cas:roles'] ?? attrs.roles;
  if (Array.isArray(raw)) {
    return raw
      .map((item) =>
        typeof item === 'string'
          ? decodeStandardXmlEntities(item).trim()
          : decodeStandardXmlEntities(String(item ?? '')).trim(),
      )
      .filter((v) => v.length > 0);
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return [decodeStandardXmlEntities(raw).trim()];
  }
  return [];
}

export class CasProvider implements AuthProvider {
  readonly name = 'cas';
  private readonly casBaseUrl: string;
  private readonly validatePath: '/serviceValidate' | '/p3/serviceValidate';
  private readonly fetchFn: typeof fetch;
  private readonly xmlParser: XMLParser;

  constructor(config: CasProviderConfig) {
    this.casBaseUrl = config.casUrl.replace(/\/+$/, '');
    this.validatePath = config.validatePath;
    this.fetchFn = config.fetchFn ?? fetch;
    this.xmlParser = new XMLParser({
      ignoreAttributes: false,
      removeNSPrefix: false,
      parseTagValue: false,
      processEntities: false,
      trimValues: true,
      isArray: (tagName) => tagName === 'cas:roles' || tagName === 'roles',
    });
  }

  getLoginUrl(serviceCallbackUrl: string): string {
    return `${this.casBaseUrl}/login?service=${encodeURIComponent(serviceCallbackUrl)}`;
  }

  async validateCallback(
    params: URLSearchParams,
    serviceCallbackUrl: string,
  ): Promise<AuthenticatedProfile> {
    const ticket = params.get('ticket')?.trim();
    if (!ticket) {
      throw unauthorized('CAS_VALIDATION_FAILED', 'CAS ticket parameter is missing');
    }

    const validateUrl = `${this.casBaseUrl}${this.validatePath}?service=${encodeURIComponent(serviceCallbackUrl)}&ticket=${encodeURIComponent(ticket)}`;

    let response: Response;
    try {
      response = await this.fetchFn(validateUrl, {
        method: 'GET',
        headers: { Accept: 'application/xml, text/xml' },
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw badGateway('CAS_UNAVAILABLE', 'Unable to reach ESN Accounts CAS validation endpoint');
    }

    if (!response.ok) {
      throw badGateway(
        'CAS_UNAVAILABLE',
        `CAS validation endpoint responded with HTTP ${response.status}`,
      );
    }

    const xmlText = await response.text();
    if (/<!\s*(?:doctype|entity)\b/i.test(xmlText)) {
      throw unauthorized(
        'CAS_VALIDATION_FAILED',
        'CAS validation XML contains forbidden DTD/ENTITY declarations',
      );
    }

    if (XMLValidator.validate(xmlText) !== true) {
      throw unauthorized('CAS_VALIDATION_FAILED', 'Invalid XML returned by CAS validation server');
    }

    let parsed: Record<string, unknown>;
    try {
      parsed = this.xmlParser.parse(xmlText) as Record<string, unknown>;
    } catch {
      throw unauthorized('CAS_VALIDATION_FAILED', 'Invalid XML returned by CAS validation server');
    }

    const serviceResponse = (parsed['cas:serviceResponse'] ?? parsed.serviceResponse) as
      | Record<string, unknown>
      | undefined;

    if (!serviceResponse) {
      throw unauthorized('CAS_VALIDATION_FAILED', 'Malformed CAS serviceResponse payload');
    }

    if (
      Object.hasOwn(serviceResponse, 'cas:authenticationFailure') ||
      Object.hasOwn(serviceResponse, 'authenticationFailure')
    ) {
      throw unauthorized('CAS_VALIDATION_FAILED', 'CAS ticket validation failed');
    }

    const success = (serviceResponse['cas:authenticationSuccess'] ??
      serviceResponse.authenticationSuccess) as Record<string, unknown> | undefined;
    if (!success) {
      throw unauthorized('CAS_VALIDATION_FAILED', 'CAS authentication was not successful');
    }

    const rawUser = success['cas:user'] ?? success.user;
    const userId =
      typeof rawUser === 'string' ? decodeStandardXmlEntities(rawUser).trim().toLowerCase() : '';
    if (!userId) {
      throw unauthorized('CAS_VALIDATION_FAILED', 'CAS response did not include a username');
    }

    const attrs =
      ((success['cas:attributes'] ?? success.attributes) as Record<string, unknown> | undefined) ??
      {};
    const picture = readAttrString(attrs, 'picture');

    return {
      userId,
      email: readAttrString(attrs, 'mail'),
      sectionCode: readAttrString(attrs, 'sc'),
      firstName: readAttrString(attrs, 'first'),
      lastName: readAttrString(attrs, 'last'),
      roles: readAttrRoles(attrs),
      section: readAttrString(attrs, 'section'),
      country: readAttrString(attrs, 'country'),
      avatarUrl: picture.length > 0 ? picture : null,
    };
  }
}
