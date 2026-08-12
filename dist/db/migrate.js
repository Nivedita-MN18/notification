"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.runMigrations = runMigrations;
const node_postgres_1 = require("drizzle-orm/node-postgres");
const migrator_1 = require("drizzle-orm/node-postgres/migrator");
const pg_1 = __importDefault(require("pg"));
const env_js_1 = require("../config/env.js");
async function runMigrations(connectionString) {
    const client = new pg_1.default.Client({
        connectionString: connectionString || env_js_1.env.DATABASE_URL,
    });
    await client.connect();
    const db = (0, node_postgres_1.drizzle)(client);
    console.log('Running database migrations...');
    await (0, migrator_1.migrate)(db, { migrationsFolder: './drizzle' });
    console.log('Migrations completed successfully.');
    await client.end();
}
if (process.argv[1] && process.argv[1].endsWith('migrate.ts')) {
    runMigrations()
        .then(() => process.exit(0))
        .catch((err) => {
        console.error('Migration failed:', err);
        process.exit(1);
    });
}
