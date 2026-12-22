interface RawSqlPrismaClient {
  $queryRawUnsafe(query: string): Promise<unknown>;
  $executeRawUnsafe(query: string): Promise<unknown>;
}

export async function addDiscountExpiryColumn(prisma: RawSqlPrismaClient): Promise<boolean> {
  const columns = await prisma.$queryRawUnsafe('PRAGMA table_info("discounts")');
  if (!Array.isArray(columns) || columns.length === 0) return false;
  const hasExpirationColumn = columns.some((column: unknown) => (
    typeof column === 'object'
    && column !== null
    && 'name' in column
    && column.name === 'expires_at'
  ));
  if (hasExpirationColumn) return false;

  await prisma.$executeRawUnsafe('ALTER TABLE "discounts" ADD COLUMN "expires_at" DATETIME');
  return true;
}