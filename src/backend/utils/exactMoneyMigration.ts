import fs from 'node:fs';
import path from 'node:path';
import { fromMinorUnits, toMinorUnits, toScaledPercent } from '../../shared/moneyCodec.js';

const migrationVersion = '20261222140000_exact_money';

interface RawSqlClient {
  $queryRawUnsafe(query: string): Promise<unknown>;
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<unknown>;
}

interface MoneyField {
  table: string;
  column: string;
  scale: 'money' | 'percent' | 'discount';
  discriminator?: string;
}

const moneyFields: MoneyField[] = [
  { table: 'products', column: 'price_purchase', scale: 'money' },
  { table: 'products', column: 'price_sale', scale: 'money' },
  { table: 'cash_registers', column: 'opening_amount', scale: 'money' },
  { table: 'cash_registers', column: 'total_sales', scale: 'money' },
  { table: 'cash_registers', column: 'closing_amount', scale: 'money' },
  { table: 'cash_registers', column: 'difference', scale: 'money' },
  { table: 'sales', column: 'total', scale: 'money' },
  { table: 'sales', column: 'subtotal', scale: 'money' },
  { table: 'sales', column: 'tax_amount', scale: 'money' },
  { table: 'sales', column: 'discount_total', scale: 'money' },
  { table: 'sale_items', column: 'unit_price', scale: 'money' },
  { table: 'sale_items', column: 'purchase_price', scale: 'money' },
  { table: 'sale_items', column: 'discount_amount', scale: 'money' },
  { table: 'sale_items', column: 'final_unit_price', scale: 'money' },
  { table: 'purchases', column: 'total_amount', scale: 'money' },
  { table: 'purchases', column: 'paid_amount', scale: 'money' },
  { table: 'purchase_items', column: 'unit_cost', scale: 'money' },
  { table: 'supplier_payments', column: 'amount', scale: 'money' },
  { table: 'discounts', column: 'min_purchase_amount', scale: 'money' },
  { table: 'discounts', column: 'value', scale: 'discount', discriminator: 'type' },
  { table: 'sale_items', column: 'discount_value', scale: 'discount', discriminator: 'discount_type' },
];

const tableNames = [...new Set(moneyFields.map(({ table }) => table))];

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inString = false;
  let stringChar = '';

  for (let i = 0; i < sql.length; i++) {
    const character = sql[i];
    const next = sql[i + 1] ?? '';

    if (inString) {
      current += character;
      if (character === stringChar && sql[i - 1] !== '\\') inString = false;
      continue;
    }

    if (character === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      continue;
    }

    if (character === "'" || character === '"') {
      inString = true;
      stringChar = character;
      current += character;
      continue;
    }

    if (character === ';') {
      if (current.trim()) statements.push(current.trim());
      current = '';
      continue;
    }

    current += character;
  }

  if (current.trim()) statements.push(current.trim());
  return statements;
}

async function getRows(client: RawSqlClient, query: string): Promise<Record<string, unknown>[]> {
  const result = await client.$queryRawUnsafe(query);
  return Array.isArray(result) ? result as Record<string, unknown>[] : [];
}

async function getColumnTypes(client: RawSqlClient): Promise<Map<string, string>> {
  const types = new Map<string, string>();
  for (const table of tableNames) {
    const rows = await getRows(client, `PRAGMA table_info(${quoteIdentifier(table)})`);
    for (const row of rows) {
      if (typeof row.name === 'string' && typeof row.type === 'string') {
        types.set(`${table}.${row.name}`, row.type.toUpperCase());
      }
    }
  }
  return types;
}

function fieldValueToInteger(value: number, scale: MoneyField['scale'], type?: unknown): bigint {
  return scale === 'percent' || (scale === 'discount' && type === 'PERCENTAGE')
    ? toScaledPercent(value)
    : toMinorUnits(value);
}

const migrationTables = new Map([
  ['__money_products', 'products'],
  ['__money_cash_registers', 'cash_registers'],
  ['__money_sales', 'sales'],
  ['__money_sale_items', 'sale_items'],
  ['__money_purchases', 'purchases'],
  ['__money_purchase_items', 'purchase_items'],
  ['__money_supplier_payments', 'supplier_payments'],
  ['__money_discounts', 'discounts'],
]);

async function copyTableWithExactMoney(client: RawSqlClient, targetTable: string, sourceTable: string): Promise<void> {
  const rows = await getRows(client, `SELECT * FROM ${quoteIdentifier(sourceTable)}`);
  if (rows.length === 0) return;

  const targetColumns = await getRows(client, `PRAGMA table_info(${quoteIdentifier(targetTable)})`);
  const columns = targetColumns
    .map((column) => column.name)
    .filter((name): name is string => typeof name === 'string');
  const tableFields = new Map(
    moneyFields
      .filter((field) => field.table === sourceTable)
      .map((field) => [field.column, field]),
  );
  const placeholders = `(${columns.map(() => '?').join(', ')})`;
  const batchSize = 20;

  for (let offset = 0; offset < rows.length; offset += batchSize) {
    const batch = rows.slice(offset, offset + batchSize);
    const values = batch.flatMap((row) => columns.map((column) => {
      const original = row[column];
      if (original === null || original === undefined) return null;
      const field = tableFields.get(column);
      if (field && typeof original === 'number') {
        const discriminator = field.discriminator ? row[field.discriminator] : undefined;
        return fieldValueToInteger(original, field.scale, discriminator);
      }
      return original instanceof Date ? original.toISOString() : original;
    }));
    const sql = `INSERT INTO ${quoteIdentifier(targetTable)} (${columns.map(quoteIdentifier).join(', ')}) VALUES ${batch.map(() => placeholders).join(', ')}`;
    await client.$executeRawUnsafe(sql, ...values);
  }
}

async function validateLegacyData(client: RawSqlClient): Promise<{ roundedValues: number; rowCounts: Map<string, number> }> {
  let roundedValues = 0;
  const rowCounts = new Map<string, number>();

  for (const table of tableNames) {
    const rows = await getRows(client, `SELECT COUNT(*) AS count FROM ${quoteIdentifier(table)}`);
    rowCounts.set(table, Number(rows[0]?.count ?? 0));
  }

  for (const field of moneyFields) {
    const discriminatorSelection = field.discriminator
      ? `, ${quoteIdentifier(field.discriminator)} AS discriminator`
      : '';
    const rows = await getRows(
      client,
      `SELECT ${quoteIdentifier(field.column)} AS value${discriminatorSelection} FROM ${quoteIdentifier(field.table)} WHERE ${quoteIdentifier(field.column)} IS NOT NULL`,
    );

    for (const row of rows) {
      const value = row.value;
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new Error(`El valor ${field.table}.${field.column} no es un número finito; la migración fue cancelada.`);
      }

      const minorUnits = fieldValueToInteger(value, field.scale, row.discriminator);
      if (minorUnits > BigInt(Number.MAX_SAFE_INTEGER) || minorUnits < BigInt(Number.MIN_SAFE_INTEGER)) {
        throw new Error(`El valor ${field.table}.${field.column} excede el rango seguro; la migración fue cancelada.`);
      }

      const isPercent = field.scale === 'percent' || (field.scale === 'discount' && row.discriminator === 'PERCENTAGE');
      const reconstructed = isPercent ? Number(minorUnits) / 1_000_000 : fromMinorUnits(minorUnits);
      if (reconstructed !== value) roundedValues++;
    }
  }

  return { roundedValues, rowCounts };
}

async function createConsistentBackup(client: RawSqlClient): Promise<string> {
  const databases = await getRows(client, 'PRAGMA database_list');
  const mainDatabase = databases.find((database) => database.name === 'main');
  const databaseFile = mainDatabase?.file;
  if (typeof databaseFile !== 'string' || !databaseFile) {
    throw new Error('No se pudo determinar la ruta SQLite para crear una copia previa a la migración monetaria.');
  }

  const backupPath = path.join(
    path.dirname(databaseFile),
    `${path.basename(databaseFile)}.pre-money-${Date.now()}.sqlite3`,
  );
  if (fs.existsSync(backupPath)) {
    throw new Error('Ya existe la ruta de respaldo previa a la migración monetaria.');
  }

  const escapedPath = backupPath.replaceAll("'", "''");
  await client.$executeRawUnsafe(`VACUUM INTO '${escapedPath}'`);
  return backupPath;
}

export async function migrateExactMoneyColumns(
  client: RawSqlClient,
  migrationSql: string,
  createBackup: (client: RawSqlClient) => Promise<string> = createConsistentBackup,
): Promise<{ applied: boolean; backupPath?: string; roundedValues?: number }> {
  const migrationTable = await getRows(
    client,
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = '__app_migrations'`,
  );
  if (migrationTable.length > 0) {
    const appliedRows = await getRows(
      client,
      `SELECT version FROM "__app_migrations" WHERE version = '${migrationVersion}'`,
    );
    if (appliedRows.length > 0) return { applied: false };
  }

  const columnTypes = await getColumnTypes(client);
  const expectedColumns = moneyFields.map((field) => `${field.table}.${field.column}`);
  const missingColumns = expectedColumns.filter((column) => !columnTypes.has(column));
  if (missingColumns.length > 0) {
    throw new Error(`La base no tiene todas las columnas requeridas para C-17: ${missingColumns.join(', ')}.`);
  }

  const legacyColumns = expectedColumns.filter((column) => /^(REAL|FLOAT|DOUBLE)/.test(columnTypes.get(column) ?? ''));
  const exactColumns = expectedColumns.filter((column) => /^(INTEGER|BIGINT)/.test(columnTypes.get(column) ?? ''));
  if (legacyColumns.length === 0 && exactColumns.length === expectedColumns.length) {
    await client.$executeRawUnsafe(
      `CREATE TABLE IF NOT EXISTS "__app_migrations" ("version" TEXT NOT NULL PRIMARY KEY, "applied_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`,
    );
    await client.$executeRawUnsafe(
      `INSERT OR IGNORE INTO "__app_migrations" ("version") VALUES ('${migrationVersion}')`,
    );
    return { applied: false };
  }
  if (legacyColumns.length !== expectedColumns.length) {
    throw new Error('La base tiene tipos monetarios mixtos o no reconocidos; C-17 no modificó los datos.');
  }

  const validation = await validateLegacyData(client);
  const backupPath = await createBackup(client);
  const statements = splitSqlStatements(migrationSql);
  if (statements.length === 0) throw new Error('La migración C-17 no contiene sentencias SQL.');

  let transactionStarted = false;
  await client.$executeRawUnsafe('PRAGMA foreign_keys = OFF');
  try {
    await client.$executeRawUnsafe('BEGIN IMMEDIATE');
    transactionStarted = true;

    for (const statement of statements) {
      const insertTarget = /^INSERT INTO "([^"]+)"/i.exec(statement)?.[1];
      const sourceTable = insertTarget ? migrationTables.get(insertTarget) : undefined;
      if (insertTarget && sourceTable) {
        await copyTableWithExactMoney(client, insertTarget, sourceTable);
        continue;
      }
      await client.$executeRawUnsafe(statement);
    }

    const foreignKeyViolations = await getRows(client, 'PRAGMA foreign_key_check');
    if (foreignKeyViolations.length > 0) {
      throw new Error(`La migración produciría ${foreignKeyViolations.length} relaciones inválidas.`);
    }

    const updatedTypes = await getColumnTypes(client);
    const invalidColumns = expectedColumns.filter((column) => !/^INTEGER$/.test(updatedTypes.get(column) ?? ''));
    if (invalidColumns.length > 0) {
      throw new Error(`La migración no convirtió estas columnas a INTEGER: ${invalidColumns.join(', ')}.`);
    }

    for (const table of tableNames) {
      const rows = await getRows(client, `SELECT COUNT(*) AS count FROM ${quoteIdentifier(table)}`);
      if (Number(rows[0]?.count ?? 0) !== validation.rowCounts.get(table)) {
        throw new Error(`Cambió el número de filas de ${table} durante la conversión.`);
      }
    }

    await client.$executeRawUnsafe('COMMIT');
    transactionStarted = false;
    return { applied: true, backupPath, roundedValues: validation.roundedValues };
  } catch (error) {
    if (transactionStarted) await client.$executeRawUnsafe('ROLLBACK');
    throw error;
  } finally {
    await client.$executeRawUnsafe('PRAGMA foreign_keys = ON');
  }
}