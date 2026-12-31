import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { SettingChoice } from './SettingChoice';
import type { SectionGroup, SectionKey } from './sections';

export type Tool = SectionKey | 'basics';
export interface SettingsArea {
  key: SectionGroup['key'];
  tools: readonly Tool[];
}

export const settingsPath = (tool: Tool) =>
  tool === 'basics' ? '/configurations' : `/configurations?tab=${tool}`;

/** Every section somebody may open, always in sight: a menu beside the page, or a choice on a phone. */
export function SettingsNavigation({
  areas,
  active,
  onLink,
}: {
  areas: readonly SettingsArea[];
  active: Tool;
  onLink: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const nameOf = (tool: Tool) =>
    tool === 'basics'
      ? t('configurations.basics')
      : t(`configurations.tools.${tool}`, {
          defaultValue: t(`configurations.sections.${tool}.title`),
        });
  return (
    <>
      <div className="xl:hidden">
        <label htmlFor="settings-section" className="sr-only">
          {t('configurations.toolNavigation')}
        </label>
        <SettingChoice
          id="settings-section"
          value={active}
          options={areas.flatMap(({ key, tools }) =>
            tools.map((tool) => ({
              value: tool,
              label: `${t(`configurations.areas.${key}`)}: ${nameOf(tool)}`,
            })),
          )}
          onChange={(tool) => {
            onLink();
            navigate(settingsPath(tool));
          }}
        />
      </div>
      <nav aria-label={t('configurations.toolNavigation')} className="hidden space-y-4 xl:block">
        {areas.map(({ key, tools }) => (
          <section key={key} aria-labelledby={`settings-${key}`}>
            <h2
              id={`settings-${key}`}
              className="px-2.5 pb-1 font-sans text-xs font-semibold text-muted-foreground"
            >
              {t(`configurations.areas.${key}`)}
            </h2>
            <ul>
              {tools.map((tool) => (
                <li key={tool}>
                  <Link
                    to={settingsPath(tool)}
                    onClick={onLink}
                    aria-current={active === tool ? 'page' : undefined}
                    className="flex min-h-9 items-center rounded-control px-2.5 text-sm font-semibold hover:bg-workspace aria-[current=page]:bg-accent-surface aria-[current=page]:text-accent-foreground"
                  >
                    {nameOf(tool)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </nav>
    </>
  );
}
