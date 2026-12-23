-- Also count who reads the agenda and the proposals.
ALTER TYPE "statistic_entity_type" ADD VALUE 'AGENDA';
ALTER TYPE "statistic_entity_type" ADD VALUE 'PROPOSALS';

-- Countries and sections with fewer readers than this are not named in the statistics.
ALTER TABLE "app_configurations" ADD COLUMN "statistics_smallest_group" INTEGER NOT NULL DEFAULT 3;
