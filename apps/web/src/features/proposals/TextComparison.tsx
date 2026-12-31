import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { compareTexts, type TextPart } from './compare';

/** The two texts next to each other, or below each other on a phone, with the changes marked. */
export function TextComparison({
  current,
  proposed,
  isAmendment,
}: {
  current: string;
  proposed: string;
  isAmendment: boolean;
}) {
  const { t } = useTranslation();
  const parts = useMemo(
    () => (current ? compareTexts(current, proposed) : null),
    [current, proposed],
  );

  if (!parts) {
    return (
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t('proposals.proposedText')}</h2>
        <p className="max-w-[70ch] text-base leading-relaxed wrap-anywhere whitespace-pre-wrap">
          {proposed}
        </p>
      </section>
    );
  }
  return (
    <div className="grid gap-6 md:grid-cols-2 md:gap-10">
      <section className="min-w-0 space-y-3">
        <h2 className="text-lg font-semibold">
          {t(isAmendment ? 'proposals.originalText' : 'proposals.currentText')}
        </h2>
        <Marked parts={parts.current} as="del" />
      </section>
      <section className="min-w-0 space-y-3">
        <h2 className="text-lg font-semibold">
          {t(isAmendment ? 'proposals.amendedText' : 'proposals.proposedText')}
        </h2>
        {proposed ? (
          <Marked parts={parts.proposed} as="ins" />
        ) : (
          <p className="text-sm">{t('proposals.deletesAll')}</p>
        )}
      </section>
    </div>
  );
}

const STYLES = {
  del: 'bg-danger/15 text-danger-text line-through decoration-danger',
  ins: 'bg-success/15 text-success-text underline decoration-success',
};

function Marked({ parts, as: Tag }: { parts: TextPart[]; as: 'del' | 'ins' }) {
  return (
    <p className="max-w-[70ch] text-base leading-relaxed wrap-anywhere whitespace-pre-wrap">
      {parts.map((part) =>
        part.isChanged ? (
          <Tag key={part.key} className={STYLES[Tag]}>
            {part.text}
          </Tag>
        ) : (
          part.text
        ),
      )}
    </p>
  );
}
