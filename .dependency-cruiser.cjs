/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Forbid circular dependencies across apps and packages.',
      from: { pathNot: '^apps/api/src/generated' },
      to: { circular: true },
    },
    {
      name: 'no-api-cross-feature-imports',
      severity: 'error',
      comment:
        'API feature slices may only import from core/ or @ga-app/shared, never another feature.',
      from: { path: '^apps/api/src/features/([^/]+)/' },
      to: {
        path: '^apps/api/src/features/([^/]+)/',
        pathNot: '^apps/api/src/features/$1/',
      },
    },
    {
      name: 'no-api-feature-routes-direct-prisma',
      severity: 'error',
      comment:
        'API feature routes.ts must go through service/repository, never import core/db directly.',
      from: { path: '^apps/api/src/features/[^/]+/routes\\.ts$' },
      to: { path: '^apps/api/src/core/db/' },
    },
    {
      name: 'no-web-cross-feature-internals',
      severity: 'error',
      comment:
        'Web features must not reach into another feature internal files (use index.ts or lib/).',
      from: { path: '^apps/web/src/features/([^/]+)/' },
      to: {
        path: '^apps/web/src/features/([^/]+)/.+',
        pathNot: ['^apps/web/src/features/$1/', '^apps/web/src/features/[^/]+/index\\.tsx?$'],
      },
    },
    {
      name: 'no-web-runtime-import-from-api',
      severity: 'error',
      comment:
        'Frontend may only import TypeScript types (e.g. AppType) from apps/api, never runtime code.',
      from: { path: '^apps/web/src/' },
      to: {
        path: '^apps/api/',
        dependencyTypesNot: ['type-only'],
      },
    },
    {
      name: 'no-shared-importing-apps-or-test-utils',
      severity: 'error',
      comment: 'packages/shared must remain a pure leaf workspace package.',
      from: { path: '^packages/shared/' },
      to: { path: '^(apps/|packages/test-utils/)' },
    },
    {
      name: 'no-api-production-importing-test-utils',
      severity: 'error',
      comment: 'Production API code must not import packages/test-utils.',
      from: {
        path: '^apps/api/src/',
        pathNot: '\\.(test|spec)\\.ts$',
      },
      to: { path: '^packages/test-utils/' },
    },
  ],
  required: [
    {
      name: 'feature-routes-must-use-permissions',
      severity: 'error',
      comment: 'Every feature routes.ts must import permission policies from core/permissions.',
      module: { path: '^apps/api/src/features/[^/]+/routes\\.ts$' },
      to: { path: '^apps/api/src/core/permissions/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: {
      path: [
        '^apps/api/src/generated/',
        '/dist/',
        '/playwright-report/',
        '/test-results/',
        '^e2e/',
      ],
    },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'types', 'default'],
      mainFields: ['module', 'main', 'types'],
    },
  },
};
