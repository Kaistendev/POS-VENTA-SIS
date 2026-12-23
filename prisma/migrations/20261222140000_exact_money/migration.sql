PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TEMP TABLE "__money_migration_sequences" (
    "name" TEXT NOT NULL PRIMARY KEY,
    "seq" INTEGER NOT NULL
);

INSERT INTO "__money_migration_sequences" ("name", "seq")
SELECT "name", "seq" FROM "sqlite_sequence"
WHERE "name" IN ('products', 'cash_registers', 'sales', 'sale_items', 'purchases', 'purchase_items', 'supplier_payments', 'discounts');

CREATE TABLE "__money_products" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category_id" INTEGER,
    "price_purchase" INTEGER NOT NULL,
    "price_sale" INTEGER NOT NULL,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "min_stock" INTEGER DEFAULT 5,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    "supplier_id" INTEGER,
    CONSTRAINT "products_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "products_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

INSERT INTO "__money_products" (
    "id", "sku", "name", "description", "category_id", "price_purchase", "price_sale",
    "stock", "min_stock", "created_at", "updated_at", "supplier_id"
)
SELECT
    "id", "sku", "name", "description", "category_id",
    CAST(ROUND("price_purchase" * 100.0 + CASE WHEN "price_purchase" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER),
    CAST(ROUND("price_sale" * 100.0 + CASE WHEN "price_sale" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER),
    "stock", "min_stock", "created_at", "updated_at", "supplier_id"
FROM "products";

CREATE TABLE "__money_cash_registers" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "opened_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "opening_amount" INTEGER NOT NULL,
    "total_sales" INTEGER NOT NULL DEFAULT 0,
    "closed_at" DATETIME,
    "closing_amount" INTEGER,
    "difference" INTEGER,
    "status" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

INSERT INTO "__money_cash_registers" (
    "id", "opened_at", "opening_amount", "total_sales", "closed_at", "closing_amount",
    "difference", "status", "created_at", "updated_at"
)
SELECT
    "id", "opened_at", CAST(ROUND("opening_amount" * 100.0 + CASE WHEN "opening_amount" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER),
    CAST(ROUND("total_sales" * 100.0 + CASE WHEN "total_sales" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER), "closed_at",
    CASE WHEN "closing_amount" IS NULL THEN NULL ELSE CAST(ROUND("closing_amount" * 100.0 + CASE WHEN "closing_amount" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER) END,
    CASE WHEN "difference" IS NULL THEN NULL ELSE CAST(ROUND("difference" * 100.0 + CASE WHEN "difference" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER) END,
    "status", "created_at", "updated_at"
FROM "cash_registers";

CREATE TABLE "__money_sales" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "cash_register_id" INTEGER NOT NULL,
    "client_id" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "subtotal" INTEGER NOT NULL DEFAULT 0,
    "tax_amount" INTEGER NOT NULL DEFAULT 0,
    "discount_total" INTEGER DEFAULT 0,
    "payment_method" TEXT DEFAULT 'CASH',
    "exchange_rate" REAL NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "sales_cash_register_id_fkey" FOREIGN KEY ("cash_register_id") REFERENCES "cash_registers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "sales_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "__money_sales" (
    "id", "cash_register_id", "client_id", "total", "subtotal", "tax_amount", "discount_total",
    "payment_method", "exchange_rate", "created_at", "updated_at"
)
SELECT
    "id", "cash_register_id", "client_id", CAST(ROUND("total" * 100.0 + CASE WHEN "total" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER),
    CAST(ROUND("subtotal" * 100.0 + CASE WHEN "subtotal" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER),
    CAST(ROUND("tax_amount" * 100.0 + CASE WHEN "tax_amount" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER),
    CASE WHEN "discount_total" IS NULL THEN NULL ELSE CAST(ROUND("discount_total" * 100.0 + CASE WHEN "discount_total" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER) END,
    "payment_method", "exchange_rate", "created_at", "updated_at"
FROM "sales";

CREATE TABLE "__money_sale_items" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "sale_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price" INTEGER NOT NULL,
    "purchase_price" INTEGER NOT NULL,
    "discount_name" TEXT,
    "discount_type" TEXT,
    "discount_value" INTEGER,
    "discount_amount" INTEGER DEFAULT 0,
    "final_unit_price" INTEGER,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "sale_items_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "sale_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "__money_sale_items" (
    "id", "sale_id", "product_id", "quantity", "unit_price", "purchase_price", "discount_name",
    "discount_type", "discount_value", "discount_amount", "final_unit_price", "created_at", "updated_at"
)
SELECT
    "id", "sale_id", "product_id", "quantity", CAST(ROUND("unit_price" * 100.0 + CASE WHEN "unit_price" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER),
    CAST(ROUND("purchase_price" * 100.0 + CASE WHEN "purchase_price" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER), "discount_name", "discount_type",
    CASE
        WHEN "discount_value" IS NULL THEN NULL
        WHEN "discount_type" = 'PERCENTAGE' THEN CAST(ROUND("discount_value" * 1000000.0 + CASE WHEN "discount_value" >= 0 THEN 0.000001 ELSE -0.000001 END, 0) AS INTEGER)
        ELSE CAST(ROUND("discount_value" * 100.0 + CASE WHEN "discount_value" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER)
    END,
    CASE WHEN "discount_amount" IS NULL THEN NULL ELSE CAST(ROUND("discount_amount" * 100.0 + CASE WHEN "discount_amount" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER) END,
    CASE WHEN "final_unit_price" IS NULL THEN NULL ELSE CAST(ROUND("final_unit_price" * 100.0 + CASE WHEN "final_unit_price" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER) END,
    "created_at", "updated_at"
FROM "sale_items";

CREATE TABLE "__money_purchases" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "supplier_id" INTEGER NOT NULL,
    "total_amount" INTEGER NOT NULL,
    "paid_amount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "payment_status" TEXT NOT NULL DEFAULT 'UNPAID',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "purchases_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "__money_purchases" (
    "id", "supplier_id", "total_amount", "paid_amount", "status", "payment_status", "created_at", "updated_at"
)
SELECT
    "id", "supplier_id", CAST(ROUND("total_amount" * 100.0 + CASE WHEN "total_amount" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER),
    CAST(ROUND("paid_amount" * 100.0 + CASE WHEN "paid_amount" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER),
    "status", "payment_status", "created_at", "updated_at"
FROM "purchases";

CREATE TABLE "__money_purchase_items" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "purchase_id" INTEGER NOT NULL,
    "product_id" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_cost" INTEGER NOT NULL,
    CONSTRAINT "purchase_items_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "purchase_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "__money_purchase_items" ("id", "purchase_id", "product_id", "quantity", "unit_cost")
SELECT "id", "purchase_id", "product_id", "quantity", CAST(ROUND("unit_cost" * 100.0 + CASE WHEN "unit_cost" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER)
FROM "purchase_items";

CREATE TABLE "__money_supplier_payments" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "supplier_id" INTEGER NOT NULL,
    "purchase_id" INTEGER,
    "amount" INTEGER NOT NULL,
    "note" TEXT,
    "created_by" INTEGER,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "supplier_payments_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "supplier_payments_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "purchases" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

INSERT INTO "__money_supplier_payments" (
    "id", "supplier_id", "purchase_id", "amount", "note", "created_by", "created_at", "updated_at"
)
SELECT
    "id", "supplier_id", "purchase_id",
    CAST(ROUND("amount" * 100.0 + CASE WHEN "amount" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER),
    "note", "created_by", "created_at", "updated_at"
FROM "supplier_payments";

CREATE TABLE "__money_discounts" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "applicable_to" TEXT NOT NULL DEFAULT 'ALL',
    "category_id" INTEGER,
    "min_purchase_amount" INTEGER,
    "expires_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "discounts_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

INSERT INTO "__money_discounts" (
    "id", "name", "type", "value", "is_active", "applicable_to", "category_id",
    "min_purchase_amount", "expires_at", "created_at", "updated_at"
)
SELECT
    "id", "name", "type",
    CASE
        WHEN "type" = 'PERCENTAGE' THEN CAST(ROUND("value" * 1000000.0 + CASE WHEN "value" >= 0 THEN 0.000001 ELSE -0.000001 END, 0) AS INTEGER)
        ELSE CAST(ROUND("value" * 100.0 + CASE WHEN "value" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER)
    END,
    "is_active", "applicable_to", "category_id",
    CASE WHEN "min_purchase_amount" IS NULL THEN NULL ELSE CAST(ROUND("min_purchase_amount" * 100.0 + CASE WHEN "min_purchase_amount" >= 0 THEN 0.000000001 ELSE -0.000000001 END, 0) AS INTEGER) END,
    "expires_at", "created_at", "updated_at"
FROM "discounts";

DROP TABLE "sale_items";
DROP TABLE "sales";
DROP TABLE "purchase_items";
DROP TABLE "supplier_payments";
DROP TABLE "purchases";
DROP TABLE "products";
DROP TABLE "cash_registers";
DROP TABLE "discounts";

ALTER TABLE "__money_products" RENAME TO "products";
ALTER TABLE "__money_cash_registers" RENAME TO "cash_registers";
ALTER TABLE "__money_sales" RENAME TO "sales";
ALTER TABLE "__money_sale_items" RENAME TO "sale_items";
ALTER TABLE "__money_purchases" RENAME TO "purchases";
ALTER TABLE "__money_purchase_items" RENAME TO "purchase_items";
ALTER TABLE "__money_supplier_payments" RENAME TO "supplier_payments";
ALTER TABLE "__money_discounts" RENAME TO "discounts";

CREATE UNIQUE INDEX "products_sku_key" ON "products"("sku");
CREATE INDEX "products_category_id_idx" ON "products"("category_id");
CREATE INDEX "products_stock_min_stock_idx" ON "products"("stock", "min_stock");
CREATE INDEX "products_name_idx" ON "products"("name");
CREATE INDEX "products_sku_idx" ON "products"("sku");
CREATE INDEX "products_supplier_id_idx" ON "products"("supplier_id");
CREATE INDEX "sales_cash_register_id_idx" ON "sales"("cash_register_id");
CREATE INDEX "sales_client_id_idx" ON "sales"("client_id");
CREATE INDEX "sales_created_at_idx" ON "sales"("created_at");
CREATE INDEX "sales_cash_register_id_created_at_idx" ON "sales"("cash_register_id", "created_at");
CREATE INDEX "sales_client_id_created_at_idx" ON "sales"("client_id", "created_at");
CREATE INDEX "sales_payment_method_idx" ON "sales"("payment_method");
CREATE INDEX "sale_items_sale_id_idx" ON "sale_items"("sale_id");
CREATE INDEX "sale_items_product_id_idx" ON "sale_items"("product_id");
CREATE INDEX "purchases_supplier_id_idx" ON "purchases"("supplier_id");
CREATE INDEX "purchases_status_idx" ON "purchases"("status");
CREATE INDEX "purchases_payment_status_idx" ON "purchases"("payment_status");
CREATE INDEX "purchases_created_at_idx" ON "purchases"("created_at");
CREATE INDEX "purchase_items_purchase_id_idx" ON "purchase_items"("purchase_id");
CREATE INDEX "purchase_items_product_id_idx" ON "purchase_items"("product_id");
CREATE INDEX "supplier_payments_supplier_id_idx" ON "supplier_payments"("supplier_id");
CREATE INDEX "supplier_payments_purchase_id_idx" ON "supplier_payments"("purchase_id");
CREATE INDEX "supplier_payments_created_at_idx" ON "supplier_payments"("created_at");

UPDATE "sqlite_sequence"
SET "seq" = MAX("seq", COALESCE((SELECT "seq" FROM "__money_migration_sequences" WHERE "name" = "sqlite_sequence"."name"), 0))
WHERE "name" IN ('products', 'cash_registers', 'sales', 'sale_items', 'purchases', 'purchase_items', 'supplier_payments', 'discounts');

INSERT INTO "sqlite_sequence" ("name", "seq")
SELECT "name", "seq" FROM "__money_migration_sequences"
WHERE "name" NOT IN (SELECT "name" FROM "sqlite_sequence");

DROP TABLE "__money_migration_sequences";

CREATE TABLE IF NOT EXISTS "__app_migrations" (
    "version" TEXT NOT NULL PRIMARY KEY,
    "applied_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT OR IGNORE INTO "__app_migrations" ("version") VALUES ('20261222140000_exact_money');

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;