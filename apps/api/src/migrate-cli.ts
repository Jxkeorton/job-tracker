import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';

const { pool, db } = createDb(loadConfig().DATABASE_URL);
await runMigrations(db);
await pool.end();
