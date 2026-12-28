import crypto from 'node:crypto';
import { CryptoKeySigner } from '@libpdf/core';
import * as asn1js from 'asn1js';
import { AttributeTypeAndValue, Certificate } from 'pkijs';
import type { DocumentSeal } from '../../generated/prisma/client.js';
import type { AppDeps } from '../../types.js';

type Deps = Pick<AppDeps, 'prisma' | 'env'>;

const CURVE = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const COMMON_NAME = '2.5.4.3';
const YEARS = 20;

/**
 * What the app seals its PDF files with. It makes the key and the certificate itself, so a PDF
 * reader sees if somebody changed the file, but says that it does not know who made the seal.
 */
export async function loadSeal({ prisma, env }: Deps): Promise<CryptoKeySigner> {
  const stored = await prisma.documentSeal.findUnique({ where: { id: 1 } });
  const seal = stored && (await open(stored, env.SESSION_SECRET));
  if (seal) return seal;

  const made = await make(env.SESSION_SECRET, new URL(env.APP_ORIGIN).hostname);
  if (stored) {
    // Somebody changed SESSION_SECRET. The seals on earlier files stay valid without the old key.
    await prisma.documentSeal.update({ where: { id: 1 }, data: made });
  } else {
    // Two people can sign first at the same time. Then the first key stays.
    await prisma.documentSeal.createMany({ data: made, skipDuplicates: true });
  }
  const current = await prisma.documentSeal.findUniqueOrThrow({ where: { id: 1 } });
  const opened = await open(current, env.SESSION_SECRET);
  if (!opened) throw new Error('Cannot open the key of the document seal');
  return opened;
}

/** Null when the key was encrypted with another secret. */
async function open(
  { privateKey, certificate }: Pick<DocumentSeal, 'privateKey' | 'certificate'>,
  passphrase: string,
): Promise<CryptoKeySigner | null> {
  let der: Buffer;
  try {
    der = crypto
      .createPrivateKey({ key: privateKey, passphrase })
      .export({ type: 'pkcs8', format: 'der' });
  } catch {
    return null;
  }
  const key = await crypto.webcrypto.subtle.importKey('pkcs8', der, CURVE, false, ['sign']);
  return new CryptoKeySigner(key, new crypto.X509Certificate(certificate).raw, 'EC', 'ECDSA');
}

async function make(passphrase: string, host: string) {
  const { privateKey, publicKey } = await crypto.webcrypto.subtle.generateKey(CURVE, true, [
    'sign',
    'verify',
  ]);
  const certificate = new Certificate();
  certificate.version = 2; // Counted from 0, so this is X.509 version 3
  certificate.serialNumber = new asn1js.Integer({ value: crypto.randomInt(1, 2 ** 47) });
  for (const name of [certificate.issuer, certificate.subject]) {
    name.typesAndValues.push(
      new AttributeTypeAndValue({
        type: COMMON_NAME,
        value: new asn1js.Utf8String({ value: `GA app, ${host}` }),
      }),
    );
  }
  certificate.notBefore.value = new Date();
  certificate.notAfter.value = new Date();
  certificate.notAfter.value.setFullYear(certificate.notAfter.value.getFullYear() + YEARS);
  await certificate.subjectPublicKeyInfo.importKey(publicKey);
  await certificate.sign(privateKey, 'SHA-256');

  return {
    privateKey: crypto.KeyObject.from(privateKey)
      .export({ type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase })
      .toString(),
    certificate: new crypto.X509Certificate(
      Buffer.from(certificate.toSchema(true).toBER(false)),
    ).toString(),
  };
}
