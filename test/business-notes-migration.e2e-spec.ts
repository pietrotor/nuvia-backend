import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import * as dotenv from 'dotenv';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

dotenv.config();

const MIGRATIONS_FOLDER = join(__dirname, '../drizzle/migrations');
const NOTES_MIGRATION = '0038_migrate_business_notes_to_description';

interface Journal {
  entries: { idx: number; tag: string }[];
}

// Builds a throwaway database, applies every migration before the one that moves the
// notes, writes tenants the way production has them, applies the rest, and checks where
// the data ended up. It never touches the development database.
describe('business notes migration (e2e)', () => {
  const databaseName = `nuvia_migration_${Date.now()}`;
  const connection = {
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '5432', 10),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
  };
  let admin: Pool;
  let pool: Pool;
  let tmpFolder: string;

  const insertTenantWithPolicy = async (
    name: string,
    agentPolicy: Record<string, unknown>,
  ): Promise<string> => {
    const tenant = await pool.query<{ id: string }>(
      `INSERT INTO tenants (name) VALUES ($1) RETURNING id`,
      [name],
    );
    const tenantId = tenant.rows[0].id;
    await pool.query(
      `INSERT INTO business_configs
         (tenant_id, slug, booking_policy, agent_policy, client_reminder_policy)
       VALUES ($1, $2, '{}', $3, '{}')`,
      [tenantId, name, JSON.stringify(agentPolicy)],
    );
    return tenantId;
  };

  const rowOf = async (tenantId: string) => {
    const result = await pool.query<{
      business_description: string | null;
      agent_policy: Record<string, unknown>;
    }>(
      `SELECT business_description, agent_policy
         FROM business_configs WHERE tenant_id = $1`,
      [tenantId],
    );
    return result.rows[0];
  };

  beforeAll(async () => {
    admin = new Pool({ ...connection, database: 'postgres' });
    await admin.query(`CREATE DATABASE "${databaseName}"`);
    pool = new Pool({ ...connection, database: databaseName });

    // A copy of the migrations folder whose journal stops right before the data
    // migration: that is the schema production has when the release starts.
    tmpFolder = mkdtempSync(join(tmpdir(), 'nuvia-migrations-'));
    cpSync(MIGRATIONS_FOLDER, tmpFolder, { recursive: true });
    const journalPath = join(tmpFolder, 'meta', '_journal.json');
    const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as Journal;
    const cut = journal.entries.findIndex(
      (entry) => entry.tag === NOTES_MIGRATION,
    );
    expect(cut).toBeGreaterThan(0);
    writeFileSync(
      journalPath,
      JSON.stringify({ ...journal, entries: journal.entries.slice(0, cut) }),
    );

    await migrate(drizzle(pool), { migrationsFolder: tmpFolder });
  }, 120_000);

  afterAll(async () => {
    await pool?.end();
    await admin?.query(
      `DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`,
    );
    await admin?.end();
    if (tmpFolder) rmSync(tmpFolder, { recursive: true, force: true });
  });

  it('moves the notes into business_description and drops the key from every row', async () => {
    const withNotes = await insertTenantWithPolicy('with-notes', {
      emojiPolicy: 'light',
      businessNotes: 'Parqueo atrás. Trabajamos con L’Oréal.',
    });
    const blankNotes = await insertTenantWithPolicy('blank-notes', {
      emojiPolicy: 'light',
      businessNotes: '   ',
    });
    // Migration 0008 and the default policy wrote an explicit null on every tenant.
    const nullNotes = await insertTenantWithPolicy('null-notes', {
      emojiPolicy: 'none',
      businessNotes: null,
    });
    const noKey = await insertTenantWithPolicy('no-key', {
      emojiPolicy: 'expressive',
    });

    await migrate(drizzle(pool), { migrationsFolder: MIGRATIONS_FOLDER });

    const moved = await rowOf(withNotes);
    expect(moved.business_description).toBe(
      'Parqueo atrás. Trabajamos con L’Oréal.',
    );
    expect(moved.agent_policy).toEqual({ emojiPolicy: 'light' });

    for (const tenantId of [blankNotes, nullNotes, noKey]) {
      const row = await rowOf(tenantId);
      expect(row.business_description).toBeNull();
      expect(row.agent_policy).not.toHaveProperty('businessNotes');
    }
    expect((await rowOf(nullNotes)).agent_policy).toEqual({
      emojiPolicy: 'none',
    });
  }, 120_000);
});
