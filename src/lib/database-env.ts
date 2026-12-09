export function getDatabaseUrl(): string | undefined {
  return (
    process.env.APLICATION01_DATABASE_URL ||
    process.env.DATABASE_URL ||
    process.env.APLICATION01_POSTGRES_URL ||
    process.env.POSTGRES_URL
  );
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getDatabaseUrl());
}
