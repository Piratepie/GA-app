import { config } from 'zod';

// Zod would try to generate code for speed, which our Content-Security-Policy forbids.
// Import this before any schema: Zod checks it when a schema is created.
config({ jitless: true });
