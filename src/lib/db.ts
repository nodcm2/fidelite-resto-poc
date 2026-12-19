import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

export type QueryFn = <T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;

type LocalDb = {
  query: <T>(text: string, params?: unknown[]) => Promise<{ rows: T[] }>;
  exec: (sql: string) => Promise<unknown>;
  transaction: <T>(fn: (tx: LocalDb) => Promise<T>) => Promise<T>;
  close: () => Promise<void>;
};

const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbLocal?: Promise<LocalDb>;
  dbReady?: Promise<void>;
};

function databaseUrl(): string {
  return process.env.DATABASE_URL?.trim() ?? "";
}

function isLocalDatabase(url: string): boolean {
  try {
    const hostname = new URL(url).hostname;
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  } catch {
    return false;
  }
}

function createPool(url: string): pg.Pool {
  return new pg.Pool({
    connectionString: url,
    max: process.env.VERCEL ? 1 : 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    ssl: isLocalDatabase(url) ? undefined : { rejectUnauthorized: false },
  });
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  await ready();
  return query<T>(text, params);
}

export async function withTransaction<T>(fn: (query: QueryFn) => Promise<T>): Promise<T> {
  await ready();
  const url = databaseUrl();
  if (url !== "") {
    cache.dbPool ??= createPool(url);
    const client = await cache.dbPool.connect();
    try {
      await client.query("begin");
      const txQuery: QueryFn = async (text, params = []) =>
        (await client.query(text, params)).rows as never;
      const result = await fn(txQuery);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
  }

  const db = await startLocal();
  return db.transaction(async (tx) => {
    const txQuery: QueryFn = async (text, params = []) => (await tx.query(text, params)).rows as never;
    return fn(txQuery);
  });
}

async function query<T>(text: string, params: unknown[] = []): Promise<T[]> {
  const url = databaseUrl();
  if (url !== "") {
    cache.dbPool ??= createPool(url);
    return (await cache.dbPool.query(text, params)).rows as T[];
  }
  return (await (await startLocal()).query<T>(text, params)).rows;
}

async function execSql(text: string): Promise<void> {
  const url = databaseUrl();
  if (url !== "") {
    cache.dbPool ??= createPool(url);
    await cache.dbPool.query(text);
    return;
  }
  await (await startLocal()).exec(text);
}

async function ready(): Promise<void> {
  cache.dbReady ??= init().catch((error: unknown) => {
    cache.dbReady = undefined;
    throw error;
  });
  await cache.dbReady;
}

async function init(): Promise<void> {
  if (databaseUrl() === "") {
    if (process.env.VERCEL) {
      throw new Error("DATABASE_URL is required on Vercel. Add the Supabase connection string in project settings.");
    }
    await startLocal();
  }
  await applyMigrations();
  const { seedIfEmpty } = await import("./seed");
  await seedIfEmpty(query);
}

async function applyMigrations(): Promise<void> {
  await execSql("create table if not exists schema_migrations (name text primary key)");
  const done = new Set((await query<{ name: string }>("select name from schema_migrations")).map((row) => row.name));
  const files = (await readdir(path.join(process.cwd(), "migrations")).catch(() => []))
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const file of files.filter((name) => !done.has(name))) {
    const migration = await readFile(path.join(process.cwd(), "migrations", file), "utf8");
    await execSql(migration);
    await query("insert into schema_migrations (name) values ($1) on conflict (name) do nothing", [file]);
  }
}

async function startLocal(): Promise<LocalDb> {
  cache.dbLocal ??= openLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return cache.dbLocal;
}

async function openLocal(): Promise<LocalDb> {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite(".pglite");
  try {
    await db.exec("select 1");
    return db as unknown as LocalDb;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
