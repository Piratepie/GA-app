import { lazyPage } from '@/lib/lazyPage';

export const PracticePeoplePage = lazyPage(
  () => import('./PracticePeoplePage'),
  'PracticePeoplePage',
);
// Not on demand: it says that this is a practice GA, so it has to be there from the start
export { RehearsalBar } from './RehearsalBar';
export { RehearsalInvitation } from './RehearsalInvitation';
export const RehearsalSettings = lazyPage(() => import('./RehearsalSettings'), 'RehearsalSettings');
