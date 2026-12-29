import { DEFAULT_GA_RULES, DEFAULT_MAJORITIES, type GaRules } from '@ga-app/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { SettingRow } from '../SettingRows';

/** Rules that need more words than their default. */
const EXPLAINED = [
  'agendaProvisionalDays',
  'delegationSubmitDays',
  'maxProxies',
  'delegationDocumentRequired',
  'equalVoteShare',
  'speakingSeconds',
  'minutesDays',
] as const satisfies readonly (keyof GaRules)[];

/** What a new app starts with, such as "Default: 30 days". Nothing for a switch or an empty rule. */
function useDefault(name: keyof GaRules): string | null {
  const { t } = useTranslation();
  const value = DEFAULT_GA_RULES[name];
  if (typeof value === 'number') {
    return name.endsWith('Days')
      ? t('configurations.assembly.defaultDays', { count: value })
      : t('configurations.assembly.default', { value });
  }
  if (typeof value === 'string') {
    const name = DEFAULT_MAJORITIES.find(({ id }) => id === value)?.name;
    return name ? t('configurations.assembly.default', { value: name }) : null;
  }
  if (typeof value === 'object' && value !== null) {
    return t('configurations.assembly.default', {
      value: `${value.numerator}/${value.denominator}`,
    });
  }
  return null;
}

export function RuleRow({
  name,
  isWide,
  children,
}: {
  name: keyof GaRules;
  isWide?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const explained = EXPLAINED.find((rule) => rule === name);
  const hint = [useDefault(name), explained && t(`configurations.assembly.hints.${explained}`)]
    .filter(Boolean)
    .join(' ');
  return (
    <SettingRow
      id={name}
      label={t(`configurations.assembly.${name}`)}
      hint={hint}
      isWide={isWide ?? false}
    >
      {children}
    </SettingRow>
  );
}
