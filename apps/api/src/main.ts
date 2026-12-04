import { sql } from 'drizzle-orm';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { createStorage } from './storage.js';

const config = loadConfig();
const { db } = createDb(config.DATABASE_URL);

await runMigrations(db);

const app = await buildApp({
  db,
  config,
  storage: createStorage(config),
  pingDb: async () => {
    await db.execute(sql`select 1`);
  },
  corsOrigins: config.CORS_ORIGINS.split(',').filter(Boolean),
});

await app.listen({ port: config.API_PORT, host: '0.0.0.0' });
