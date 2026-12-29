import type { Permission } from '@ga-app/shared';

interface Section {
  /** Also the address: /configurations?tab=events. Links in texts and mails use it, so keep it. */
  key: string;
  /** Without one, only administrators see the section. */
  permission?: Permission;
}

/** Grouped by what somebody comes to do. App basics are the default for administrators. */
export const SECTION_GROUPS = [
  {
    key: 'app',
    sections: [
      { key: 'modules' },
      { key: 'general' },
      { key: 'emails', permission: 'emails.manage' },
    ],
  },
  {
    key: 'assembly',
    sections: [
      { key: 'events', permission: 'categories.manage' },
      { key: 'organisations', permission: 'organisations.manage' },
      { key: 'regions' },
      { key: 'assembly' },
      { key: 'rehearsal', permission: 'rehearsal.manage' },
      { key: 'categories', permission: 'categories.manage' },
    ],
  },
  {
    key: 'people',
    sections: [{ key: 'access' }, { key: 'roles' }, { key: 'badges', permission: 'badges.manage' }],
  },
  {
    key: 'data',
    sections: [{ key: 'privacy' }, { key: 'activity', permission: 'activity.view' }],
  },
] as const satisfies readonly { key: string; sections: readonly Section[] }[];

export type SectionGroup = (typeof SECTION_GROUPS)[number];
export type SectionKey = SectionGroup['sections'][number]['key'];
