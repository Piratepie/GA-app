import type { AppDeps } from '../../types.js';
import { AgendaRepository } from './repository.js';
import { AgendaService } from './service.js';

export async function registerAgendaJobs(deps: AppDeps): Promise<void> {
  const { publications } = new AgendaService(new AgendaRepository(deps.prisma), deps);
  await deps.jobs.schedule('agenda-deadlines', '0 8 * * *', () => publications.remindTeam());
}
