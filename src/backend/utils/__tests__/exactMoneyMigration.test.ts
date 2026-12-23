import { existsSync, readFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { migrateExactMoneyColumns } from '../exactMoneyMigration.js';

const migrationSql = readFileSync(
  path.join(process.cwd(), 'prisma', 'migrations', '20261222140000_exact_money', 'migration.sql'),
  'utf8',
);
const schemaSql = readFileSync(path.join(process.cwd(), 'prisma', 'schema.sql'), 'utf8');
const temporaryFiles: string[] = [];

const createLegacyDatabase = (databasePath?: string) => {
  const database = new DatabaseSync(databasePath ?? ':memory:');
  let legacySchema = schemaSql.replace(/-- Track incremental application migrations[\s\S]*$/, '');
  const moneyColumns = [
    'price_purchase', 'price_sale', 'opening_amount', 'total_sales', 'closing_amount', 'difference',
    'total', 'subtotal', 'tax_amount', 'discount_total', 'unit_price', 'purchase_price',
    'discount_value', 'discount_amount', 'final_unit_price', 'total_amount', 'paid_amount', 'amount', 'unit_cost',
    'min_purchase_amount', 'value',
  ];
  for (const column of moneyColumns) {
    legacySchema = legacySchema.replaceAll(`"${column}" INTEGER`, `"${column}" REAL`);
  }
  database.exec(legacySchema);
  database.exec(`
    PRAGMA foreign_keys = ON;
    INSERT INTO categories (id, name, created_at, updated_at) VALUES (1, 'Cat', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    INSERT INTO suppliers (id, name, created_at, updated_at) VALUES (1, 'Prov', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    INSERT INTO clients (id, dni, name, code, created_at, updated_at) VALUES (1, '1', 'Cli', 'CLI-1', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    INSERT INTO products (id, sku, name, category_id, price_purchase, price_sale, stock, created_at, updated_at, supplier_id)
      VALUES (1, 'SKU-1', 'Prod', 1, 0.05, 1.005, 5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 1);
    INSERT INTO cash_registers (id, opening_amount, total_sales, closing_amount, difference, created_at, updated_at)
      VALUES (1, 10.1, 5.2, 20, -0.3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    INSERT INTO sales (id, cash_register_id, client_id, total, subtotal, tax_amount, discount_total, exchange_rate, created_at, updated_at)
      VALUES (1, 1, 1, 0.3, 0.3, 0, NULL, 36.5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    INSERT INTO sale_items (id, sale_id, product_id, quantity, unit_price, purchase_price, discount_type, discount_value, discount_amount, final_unit_price, created_at, updated_at)
      VALUES (1, 1, 1, 3, 0.1, 0.05, 'PERCENTAGE', 10.5, 0.03, 0.07, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    INSERT INTO purchases (id, supplier_id, total_amount, paid_amount, created_at, updated_at)
      VALUES (1, 1, 3.98, 1.005, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    INSERT INTO purchase_items (id, purchase_id, product_id, quantity, unit_cost)
      VALUES (1, 1, 1, 4, 0.995);
    INSERT INTO supplier_payments (id, supplier_id, purchase_id, amount, note, created_at, updated_at)
      VALUES (1, 1, 1, 2.005, 'Pago', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    INSERT INTO discounts (id, name, type, value, min_purchase_amount, created_at, updated_at)
      VALUES (1, 'Fijo', 'FIXED_AMOUNT', 2.25, 4.01, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    INSERT INTO discounts (id, name, type, value, created_at, updated_at)
      VALUES (2, 'Porcentaje', 'PERCENTAGE', 10.5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    INSERT INTO inventory_movements (product_id, type, quantity, reason, created_at, updated_at)
      VALUES (1, 'ENTRADA', 2, 'TEST', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
    INSERT INTO product_discounts (product_id, discount_id) VALUES (1, 1);
    UPDATE sqlite_sequence SET seq = 17 WHERE name = 'products';
  `);

  const client = {
    $queryRawUnsafe: async (query: string) => database.prepare(query).all(),
    $executeRawUnsafe: async (query: string, ...values: unknown[]) => {
      if (values.length > 0) database.prepare(query).run(...values as any[]);
      else database.exec(query);
      return 1;
    },
  };

  return { database, client };
};

describe('exact money migration', () => {
  let database: DatabaseSync | undefined;

  afterEach(() => {
    database?.close();
    database = undefined;
    for (const filePath of temporaryFiles) {
      if (existsSync(filePath)) unlinkSync(filePath);
    }
    temporaryFiles.length = 0;
  });

  it('converts legacy rows, keeps relations and sequences, and does not scale exchange rates', async () => {
    const fixture = createLegacyDatabase();
    database = fixture.database;
    const backup = vi.fn(async () => 'isolated-test-backup.sqlite3');

    const result = await migrateExactMoneyColumns(fixture.client, migrationSql, backup);

    expect(result).toEqual({ applied: true, backupPath: 'isolated-test-backup.sqlite3', roundedValues: 4 });
    expect(backup).toHaveBeenCalledOnce();
    expect(database.prepare('SELECT price_purchase, price_sale FROM products').get()).toEqual({
      price_purchase: 5,
      price_sale: 101,
    });
    expect(database.prepare('SELECT opening_amount, total_sales, difference FROM cash_registers').get()).toEqual({
      opening_amount: 1010,
      total_sales: 520,
      difference: -30,
    });
    expect(database.prepare('SELECT total, subtotal, discount_total FROM sales').get()).toEqual({
      total: 30,
      subtotal: 30,
      discount_total: null,
    });
    expect(database.prepare('SELECT exchange_rate FROM sales').get()).toEqual({ exchange_rate: 36.5 });
    expect(database.prepare('SELECT discount_value FROM sale_items').get()).toEqual({
      discount_value: 10_500_000,
    });
    expect(database.prepare('SELECT value FROM discounts WHERE id = 1').get()).toEqual({ value: 225 });
    expect(database.prepare('SELECT value FROM discounts WHERE id = 2').get()).toEqual({ value: 10_500_000 });
    expect(database.prepare('SELECT unit_cost FROM purchase_items').get()).toEqual({ unit_cost: 100 });
    expect(database.prepare('SELECT total_amount, paid_amount FROM purchases').get()).toEqual({
      total_amount: 398,
      paid_amount: 101,
    });
    expect(database.prepare('SELECT amount FROM supplier_payments').get()).toEqual({ amount: 201 });
    expect(database.prepare('SELECT COUNT(*) AS count FROM inventory_movements').get()).toEqual({ count: 1 });
    expect(database.prepare('SELECT COUNT(*) AS count FROM product_discounts').get()).toEqual({ count: 1 });
    expect(database.prepare('SELECT seq FROM sqlite_sequence WHERE name = \'products\'').get()).toEqual({ seq: 17 });
    expect(database.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(database.prepare('SELECT version FROM __app_migrations').get()).toEqual({
      version: '20261222140000_exact_money',
    });
  });

  it('rolls back the schema and data when a migration statement fails', async () => {
    const fixture = createLegacyDatabase();
    database = fixture.database;
    const brokenSql = migrationSql.replace('CREATE INDEX "sales_payment_method_idx"', 'INVALID MIGRATION; CREATE INDEX "sales_payment_method_idx"');

    await expect(migrateExactMoneyColumns(fixture.client, brokenSql, async () => 'isolated-test-backup.sqlite3'))
      .rejects.toThrow();

    expect(database.prepare('PRAGMA table_info("products")').all().find((column) => column.name === 'price_sale')?.type).toBe('REAL');
    expect(database.prepare('SELECT price_sale FROM products').get()).toEqual({ price_sale: 1.005 });
    expect(database.prepare('PRAGMA foreign_keys').get()).toEqual({ foreign_keys: 1 });
    expect(database.prepare('SELECT name FROM sqlite_master WHERE name = \'__app_migrations\'').all()).toEqual([]);
  });

  it('remains a valid SQLite migration script for offline migration runners', () => {
    const fixture = createLegacyDatabase();
    database = fixture.database;

    database.exec('PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE;');
    database.exec(migrationSql);
    database.exec('COMMIT; PRAGMA foreign_keys = ON;');

    expect(database.prepare('SELECT price_sale FROM products').get()).toEqual({ price_sale: 101 });
    expect(database.prepare('SELECT discount_value FROM sale_items').get()).toEqual({ discount_value: 10_500_000 });
    expect(database.prepare('SELECT paid_amount FROM purchases').get()).toEqual({ paid_amount: 101 });
    expect(database.prepare('SELECT amount FROM supplier_payments').get()).toEqual({ amount: 201 });
    expect(database.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
  });

  it('creates a consistent on-disk backup containing the untouched legacy data', async () => {
    const databasePath = path.join(process.cwd(), `.c17-test-${process.pid}-${Date.now()}.sqlite3`);
    temporaryFiles.push(databasePath);
    const fixture = createLegacyDatabase(databasePath);
    database = fixture.database;

    const result = await migrateExactMoneyColumns(fixture.client, migrationSql);
    if (!result.backupPath) throw new Error('Expected the migration to create a backup');
    temporaryFiles.push(result.backupPath);

    const backupDatabase = new DatabaseSync(result.backupPath);
    try {
      expect(backupDatabase.prepare('PRAGMA table_info("products")').all()
        .find((column) => column.name === 'price_sale')?.type).toBe('REAL');
      expect(backupDatabase.prepare('SELECT price_sale FROM products').get()).toEqual({ price_sale: 1.005 });
    } finally {
      backupDatabase.close();
    }
  }, 15_000);
});