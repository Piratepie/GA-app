import { useState } from 'react';
import { flushSync } from 'react-dom';
import { type TabItem, TabSet } from './tabs';

export type FormSection = Omit<TabItem, 'keepMounted'>;

const INVALID = 'input:invalid, select:invalid, textarea:invalid';

/**
 * The parts of a long form, one at a time, so that it fits on the screen. All parts stay in the
 * page, so nothing that was typed is lost. When the browser finds a field that is not right, its
 * part opens first. A form with one part has no tabs.
 */
export function FormTabs({
  sections,
  value: chosen,
  onValueChange,
}: {
  sections: readonly [FormSection, ...FormSection[]];
  /** Only for a form that opens a part by itself. */
  value?: string;
  onValueChange?: (id: string) => void;
}) {
  const [opened, setOpened] = useState(sections[0].id);
  const value = chosen ?? opened;
  const open = (id: string) => {
    setOpened(id);
    onValueChange?.(id);
  };
  return (
    <div
      onInvalid={(event) => {
        const field = event.currentTarget.querySelector(INVALID);
        const part = field?.closest<HTMLElement>('[data-form-tab]')?.dataset.formTab;
        // At once, because the browser can only focus a field that is visible.
        if (part && part !== value) flushSync(() => open(part));
      }}
    >
      <TabSet
        value={value}
        onValueChange={open}
        tabs={sections.map(({ id, label, content }) => ({
          id,
          label,
          keepMounted: true,
          content: (
            <div data-form-tab={id} className="space-y-3 sm:space-y-4">
              {content}
            </div>
          ),
        }))}
      />
    </div>
  );
}
