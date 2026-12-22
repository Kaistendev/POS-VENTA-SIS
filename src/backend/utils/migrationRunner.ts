import { app } from 'electron';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { logger } from '../../shared/logger.js';
import { addDiscountExpiryColumn } from './discountExpirationMigration.js';
import { migrateExactMoneyColumns } from './exactMoneyMigration.js';

const exactMoneyMigrationName = '20261222140000_exact_money';

/**
 * Split a SQL script into individual statements.
 * Handles multi-line CREATE TABLE, comments, and trailing semicolons.
 */
function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inString = false;
  let stringChar = '';

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1] || '';

    if (inString) {
      current += ch;
      if (ch === stringChar && sql[i - 1] !== '\\') {
        inString = false;
      }
      continue;
    }

    if (ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i += 2;
      continue;
    }

    if (ch === "'" || ch === '"') {
      inString = true;
      stringChar = ch;
      current += ch;
      continue;
    }

    if (ch === ';') {
      const trimmed = current.trim();
      if (trimmed) {
        statements.push(trimmed);
      }
      current = '';
      continue;
    }

    current += ch;
  }

  const trimmed = current.trim();
  if (trimmed) {
    statements.push(trimmed);
  }

  return statements;
}

/**
 * Locate the schema.sql file.
 */
function findSchemaSql(): string | null {
  const candidates: string[] = [];

  if (app.isPackaged) {
    candidates.push(path.join(process.resourcesPath, 'prisma', 'schema.sql'));
    candidates.push(path.join(process.resourcesPath, 'schema.sql'));
  }

  // Dev / fallback paths
  try {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    // dist-electron/backend/utils/ -> ../../.. -> project root -> prisma/schema.sql
    candidates.push(path.join(currentDir, '..', '..', '..', 'prisma', 'schema.sql'));
    // Also check relative to cwd (e.g. when running via tsx directly)
    candidates.push(path.join(process.cwd(), 'prisma', 'schema.sql'));
  } catch { /* ignore */ }

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function findExactMoneyMigrationSql(): string | null {
  const candidates: string[] = [];

  if (app.isPackaged) {
    candidates.push(path.join(process.resourcesPath, 'prisma', 'migrations', exactMoneyMigrationName, 'migration.sql'));
  }

  try {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    candidates.push(path.join(currentDir, '..', '..', '..', 'prisma', 'migrations', exactMoneyMigrationName, 'migration.sql'));
    candidates.push(path.join(process.cwd(), 'prisma', 'migrations', exactMoneyMigrationName, 'migration.sql'));
  } catch { /* ignore */ }

  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

/**
 * Check if the database appears to have been initialized
 * by checking for the existence of core tables.
 */
async function isDatabaseInitialized(prisma: any): Promise<boolean> {
  try {
    const result = await prisma.$queryRawUnsafe(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='users'`
    );
    return Array.isArray(result) && result.length > 0;
  } catch {
    return false;
  }
}

/**
 * Run the full schema DDL against the database.
 * Creates all tables, indexes, and constraints from schema.sql.
 */
export async function runMigrations(prisma: any): Promise<{ applied: boolean; error?: string }> {
  const alreadyInitialized = await isDatabaseInitialized(prisma);
  if (alreadyInitialized) {
    try {
      let applied = await addDiscountExpiryColumn(prisma);
      if (applied) logger.info('Applied discount expiration migration');

      const migrationPath = findExactMoneyMigrationSql();
      if (!migrationPath) throw new Error('Exact-money migration SQL not found');
      const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
      const moneyMigration = await migrateExactMoneyColumns(prisma, migrationSql);
      if (moneyMigration.applied) {
        applied = true;
        logger.info({
          backupPath: moneyMigration.backupPath,
          roundedValues: moneyMigration.roundedValues,
        }, 'Applied exact-money migration');
      }

      return { applied };
    } catch (err: any) {
      const msg = `Incremental migration failed: ${err.message || err}`;
      logger.error(msg);
      return { applied: false, error: msg };
    }
  }

  const schemaPath = findSchemaSql();
  if (!schemaPath) {
    const msg = 'schema.sql not found in any expected location';
    logger.error(msg);
    return { applied: false, error: msg };
  }

  logger.info(`Loading schema from ${schemaPath}`);
  const sqlContent = fs.readFileSync(schemaPath, 'utf-8');
  const statements = splitSqlStatements(sqlContent);
  logger.info(`Found ${statements.length} SQL statements to execute`);

  for (let i = 0; i < statements.length; i++) {
    const stmt = statements[i];
    try {
      await prisma.$executeRawUnsafe(stmt);
    } catch (err: any) {
      if (err.message && err.message.includes('already exists')) {
        logger.info(`Skipping statement ${i + 1} (already exists): ${stmt.slice(0, 60)}...`);
        continue;
      }
      const msg = `Migration failed at statement ${i + 1}: ${err.message || err}`;
      logger.error(msg);
      logger.error(`SQL: ${stmt.slice(0, 200)}`);
      return { applied: false, error: msg };
    }
  }

  logger.info('Schema applied successfully!');

  // Refresh Prisma's schema cache by cycling the connection
  try {
    await prisma.$disconnect();
    await prisma.$connect();
    logger.info('Prisma connection refreshed');
  } catch (e) {
    logger.error({ err: e }, 'Failed to refresh Prisma connection');
    return { applied: true, error: 'Migrations applied but failed to refresh connection' };
  }

  return { applied: true };
}
