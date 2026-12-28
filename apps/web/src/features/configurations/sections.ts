import type { Permission } from '@ga-app/shared';

interface Section {
  /** Also the address: /configurations?tab=events. Links in texts and mails use it, so keep it. */
  key: string;
  /** Without one, only administrators see the section. */
  permission?: Permission;
}

/** Grouped by what somebody comes to do. What comes back for every assembly is first. */
export const SECTION_GROUPS = [
  {
    key: 'assembly',
    sections: [
      { key: 'events', permission: 'categories.manage' },
      { key: 'organisations', permission: 'organisations.manage' },
      { key: 'regions' },
      { key: 'assembly' },
      { key: 'categories', permission: 'categories.manage' },
      { key: 'rehearsal', permission: 'rehearsal.manage' },
    ],
  },
  {
    key: 'people',
    sections: [{ key: 'access' }, { key: 'roles' }, { key: 'badges', permission: 'badges.manage' }],
  },
  {
    key: 'app',
    sections: [
      { key: 'general' },
      { key: 'modules' },
      { key: 'emails', permission: 'emails.manage' },
    ],
  },
  {
    key: 'data',
    sections: [{ key: 'privacy' }, { key: 'activity', permission: 'activity.view' }],
  },
] as const satisfies readonly { key: string; sections: readonly Section[] }[];

export type SectionGroup = (typeof SECTION_GROUPS)[number];
export type SectionKey = SectionGroup['sections'][number]['key'];
