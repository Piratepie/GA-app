import { lazyPage } from '@/lib/lazyPage';

export const PracticePeoplePage = lazyPage(
  () => import('./PracticePeoplePage'),
  'PracticePeoplePage',
);
export const RehearsalBar = lazyPage(() => import('./RehearsalBar'), 'RehearsalBar');
export { RehearsalInvitation } from './RehearsalInvitation';
export const RehearsalSettings = lazyPage(() => import('./RehearsalSettings'), 'RehearsalSettings');
