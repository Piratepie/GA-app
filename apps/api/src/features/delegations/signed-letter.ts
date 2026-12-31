import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import type { UserSummaryDto } from '@ga-app/shared';
import { layoutText, PDF, type Signer } from '@libpdf/core';
import { iso } from '../../core/dates.js';
import { toUserSummary } from '../../core/db/users.js';
import { badRequest } from '../../core/errors.js';
import type { GaEvent } from '../../generated/prisma/client.js';
import { daysOf } from './letter-template.js';
import type { DelegationRow } from './repository.js';

// Has the letters of all languages in Europe, for the names of people
const FONT = createRequire(import.meta.url).resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf');
const PAGE = { width: 595, height: 842, margin: 64 };
const [SIZE, LINE_HEIGHT] = [11, 17];

/** With the username, because two people can have the same name. */
export const personLabel = ({ id, name, section }: UserSummaryDto): string =>
  `${name} (${[id, section].filter(Boolean).join(', ')})`;

/**
 * What the legal representative signs, word for word as they saw it on their screen
 * (Statutes 34.1 and 38.4). It says the same as the letter to sign on paper.
 */
export function statementOf(row: DelegationRow, event: GaEvent, isPractice: boolean): string {
  const country = row.organisation.name;
  const days = daysOf(event);
  return [
    ...(isPractice ? ['PRACTICE. This is not a real document.', ''] : []),
    `Assembly: ${[event.name, event.place, days].filter(Boolean).join(', ')}`,
    `National Organisation: ${country}`,
    '',
    ...(row.delegates.length > 0
      ? [
          `${country} is represented by these delegates:`,
          ...row.delegates.map(({ user }) => `- ${personLabel(toUserSummary(user))}`),
          '',
        ]
      : []),
    voteSentence(row),
    '',
    'I appoint whoever casts this vote as my true and lawful attorney and agent, to act fully for me and in the name of the National Organisation at this assembly or any adjournment thereof, in any business which may legally come before it. I revoke any other proxy given before.',
    '',
    `I sign this as the legal representative of ${country}.`,
  ].join('\n');
}

function voteSentence({ organisation, ...row }: DelegationRow): string {
  if (row.proxyOrganisation) {
    return `${organisation.name} gives a proxy to the National Organisation of ${row.proxyOrganisation.name}. Its Voting Delegate casts the vote of ${organisation.name}.`;
  }
  if (row.proxyPerson) {
    return `${organisation.name} gives a proxy to ${personLabel(toUserSummary(row.proxyPerson))}, who casts its vote.`;
  }
  const delegate = row.votingDelegate && personLabel(toUserSummary(row.votingDelegate));
  return `The Voting Delegate is ${delegate}, who casts the vote of ${organisation.name}.`;
}

export async function makeSignedLetter({
  statement,
  signerName,
  signer,
  signedAt,
  seal,
}: {
  statement: string;
  /** As they typed it. */
  signerName: string;
  /** Their account. */
  signer: UserSummaryDto;
  signedAt: Date;
  seal: Signer;
}): Promise<Buffer> {
  const title = 'Delegates and vote of a National Organisation';
  const text = [
    title,
    '',
    statement,
    '',
    `Signed by: ${signerName}`,
    `Account: ${personLabel(signer)}`,
    `Time: ${iso(signedAt).slice(0, 19).replace('T', ' ')} UTC`,
    '',
    'Signed electronically in the app, by somebody who was signed in with the account above. The app sealed this file. A PDF reader shows if somebody changed it afterwards.',
  ].join('\n');

  const pdf = PDF.create();
  pdf.setTitle(title);
  pdf.setLanguage('en');
  const font = pdf.embedFont(await readFile(FONT));
  const width = PAGE.width - 2 * PAGE.margin;
  // Without this check, letters that the font does not have become empty boxes.
  if (!font.canEncode(text.replace(/\s/g, ''))) {
    throw badRequest('UNKNOWN_LETTERS', 'The PDF cannot show some of the letters or symbols');
  }
  // The layout only breaks lines at spaces, so a very long word would run off the page.
  const breakable = text.replace(/\S{40}(?=\S)/gu, '$& ');
  const { lines } = layoutText(breakable, font, SIZE, width, LINE_HEIGHT);
  const perPage = Math.floor((PAGE.height - 2 * PAGE.margin) / LINE_HEIGHT);
  for (let start = 0; start < lines.length; start += perPage) {
    const page = pdf.addPage({ width: PAGE.width, height: PAGE.height });
    lines.slice(start, start + perPage).forEach((line, index) => {
      const y = PAGE.height - PAGE.margin - index * LINE_HEIGHT;
      page.drawText(line.text, { x: PAGE.margin, y, size: SIZE, font });
    });
  }
  const { bytes } = await pdf.sign({ signer: seal, signingTime: signedAt, reason: title });
  return Buffer.from(bytes);
}
