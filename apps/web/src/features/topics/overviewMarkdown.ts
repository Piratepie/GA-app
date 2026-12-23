import type { QaOverviewTopicDto, UserSummaryDto } from '@ga-app/shared';

export interface OverviewWords {
  title: string;
  /** What is in the file, and from when. */
  summary: string;
  unanswered: string;
  askedBy: (author: UserSummaryDto, date: string) => string;
  answeredBy: (author: UserSummaryDto, date: string) => string;
}

/** Text that somebody typed, so that Markdown shows it as it is instead of as formatting. */
export function escapeMarkdown(text: string): string {
  return text
    .replace(/[\\`*_[\]<>|~&]/g, '\\$&')
    .replace(/^(\s*)([#+=-])/gm, '$1\\$2')
    .replace(/^(\s*\d+)([.)])/gm, '$1\\$2');
}

/** Two spaces at the end of a line keep the line break. */
function paragraphs(text: string): string {
  return escapeMarkdown(text.trim())
    .split(/\n\s*\n/)
    .map((part) =>
      part
        .split('\n')
        .map((line) => line.trim())
        .join('  \n'),
    )
    .join('\n\n');
}

const heading = (level: number, text: string) =>
  `${'#'.repeat(level)} ${escapeMarkdown(text.replace(/\s+/g, ' ').trim())}`;
const quote = (text: string) => text.replace(/^/gm, '> ').replace(/^> $/gm, '>');
const byline = (text: string) => `*${escapeMarkdown(text)}*`;

/** The overview as a Markdown file: topics and questions are headings, answers are quotes. */
export function overviewMarkdown(
  topics: readonly QaOverviewTopicDto[],
  words: OverviewWords,
): string {
  const blocks = [heading(1, words.title), escapeMarkdown(words.summary)];
  for (const topic of topics) {
    blocks.push(heading(2, topic.name));
    blocks.push(
      escapeMarkdown([topic.event.name, topic.category.name, ...topic.subjects].join(', ')),
    );
    for (const question of topic.questions) {
      blocks.push(heading(3, question.summary));
      blocks.push(byline(words.askedBy(question.author, question.createdAt)));
      if (question.text) blocks.push(paragraphs(question.text));
      if (question.answers.length === 0) blocks.push(byline(words.unanswered));
      for (const answer of question.answers) {
        const by = byline(words.answeredBy(answer.author, answer.createdAt));
        blocks.push(quote(`${by}\n\n${paragraphs(answer.text)}`));
      }
    }
  }
  return `${blocks.join('\n\n')}\n`;
}
