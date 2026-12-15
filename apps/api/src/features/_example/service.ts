import type { ExampleRepository } from './repository.js';

export class ExampleService {
  constructor(private readonly repo: ExampleRepository) {}

  async getSummary(): Promise<{ activeCategories: number }> {
    const activeCategories = await this.repo.countCategories();
    return { activeCategories };
  }
}
