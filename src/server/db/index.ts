import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { migrate } from '@/server/db/migrations';
import { env } from '@/server/env';

/*
 * One SQLite database (node:sqlite, no native build) shared by the web server and the worker.
 * WAL mode lets both processes read while one writes; busy_timeout covers short write overlaps.
 */
const holder = globalThis as unknown as { __rampearDb?: DatabaseSync };

export function openDatabase(path: string): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const database = new DatabaseSync(path);
  database.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migrate(database);
  return database;
}

export function db(): DatabaseSync {
  holder.__rampearDb ??= openDatabase(env.DATABASE_PATH);
  return holder.__rampearDb;
}

/** Tests swap in an in-memory database. */
export function useDatabase(database: DatabaseSync): void {
  holder.__rampearDb = database;
}

export type Params = SQLInputValue[];

export function one<T>(sql: string, ...params: Params): T | undefined {
  return db().prepare(sql).get(...params) as T | undefined;
}

export function all<T>(sql: string, ...params: Params): T[] {
  return db().prepare(sql).all(...params) as T[];
}

export function run(sql: string, ...params: Params): { changes: number } {
  const result = db().prepare(sql).run(...params);
  return { changes: Number(result.changes) };
}

let depth = 0;

/** Runs fn in one write transaction (nested calls join the outer one). */
export function transaction<T>(fn: () => T): T {
  if (depth > 0) return fn();
  const database = db();
  database.exec('BEGIN IMMEDIATE');
  depth++;
  try {
    const result = fn();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  } finally {
    depth--;
  }
}

export const now = (): number => Date.now();
