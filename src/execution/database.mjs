// @ts-check
import { AsyncLocalStorage } from 'node:async_hooks';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';

/** @typedef {import('node:sqlite').SQLInputValue} Binding */
/** @typedef {{get: (sql: string, bindings: Binding[]) => any, all: (sql: string, bindings: Binding[]) => any[], run: (sql: string, bindings: Binding[]) => {changes: number | bigint}, exec: (sql: string) => unknown}} SQLite */
/** @typedef {{connectionString: string, schema: string}} PostgresOptions */

/** @param {string} sql */
function postgresQuery(sql) {
  let binding = 0;
  const positional = sql.replaceAll('?', () => '$' + ++binding);
  return positional.startsWith('INSERT OR IGNORE INTO ')
    ? positional.replace('INSERT OR IGNORE INTO ', 'INSERT INTO ') + ' ON CONFLICT DO NOTHING'
    : positional;
}

/** @param {string} path @param {string} schema */
function sqlite(path, schema) {
  const db = new DatabaseSync(path);
  db.exec(schema);
  const statements = new Map();
  const prepare = (sql) => {
    if (!statements.has(sql)) statements.set(sql, db.prepare(sql));
    return statements.get(sql);
  };
  /** @type {SQLite} */
  const connection = {
    get: (sql, bindings) => prepare(sql).get(...bindings),
    all: (sql, bindings) => prepare(sql).all(...bindings),
    run: (sql, bindings) => prepare(sql).run(...bindings),
    exec: (sql) => db.exec(sql),
  };
  const inside = new AsyncLocalStorage();
  let tail = Promise.resolve();
  /** @template T @param {() => T | Promise<T>} operation */
  function queue(operation) {
    if (inside.getStore()) return Promise.resolve().then(operation);
    const next = tail.then(operation);
    tail = next.then(() => {}, () => {});
    return next;
  }
  return {
    close: () => queue(() => db.close()),
    prepare: (sql) => ({
      get: (...bindings) => queue(() => connection.get(sql, bindings)),
      all: (...bindings) => queue(() => connection.all(sql, bindings)),
      run: (...bindings) => queue(() => connection.run(sql, bindings)),
    }),
    /** @template T @param {() => T | Promise<T>} operation */
    atomic: (operation) => queue(async () => {
      connection.exec('BEGIN IMMEDIATE');
      try {
        const result = await inside.run(true, operation);
        connection.exec('COMMIT');
        return result;
      } catch (error) {
        connection.exec('ROLLBACK');
        throw error;
      }
    }),
  };
}

/** @param {PostgresOptions} options */
async function postgres({ connectionString, schema }) {
  const pool = new pg.Pool({
    connectionString, max: 4, allowExitOnIdle: true,
    connectionTimeoutMillis: 5000, statement_timeout: 10000, lock_timeout: 5000,
  });
  pool.on('error', () => console.error('Idle execution database connection failed.'));
  if (!/^[a-z_][a-z_0-9]{0,62}$/.test(schema)) {
    throw new Error('Invalid PostgreSQL execution schema.');
  }
  /** @type {AsyncLocalStorage<import('pg').PoolClient>} */
  const inside = new AsyncLocalStorage();
  const setSearchPath = 'SET LOCAL search_path TO "' + schema + '"';

  /** @template T @param {boolean} serialize @param {() => T | Promise<T>} operation */
  async function transaction(serialize, operation) {
    const client = await pool.connect();
    let broken = false;
    try {
      await client.query('BEGIN');
      await client.query(setSearchPath);
      if (serialize) {
        // Identity matching scans existing records, including when the store is empty.
        // Serialize mutations per schema so another process cannot insert a phantom.
        await client.query('SELECT pg_advisory_xact_lock(725861239, hashtext($1))', [schema]);
      }
      const result = await inside.run(client, operation);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { broken = true; }
      throw error;
    } finally {
      client.release(broken);
    }
  }
  try {
    const migration = await readFile(new URL('./migrations/001-postgres.sql', import.meta.url), 'utf8');
    await transaction(true, () => inside.getStore().query(migration));
  } catch (error) {
    await pool.end();
    throw error;
  }

  /** @param {string} sql @param {Binding[]} bindings */
  function query(sql, bindings) {
    const execute = () => inside.getStore().query(sql, bindings);
    return inside.getStore() ? execute() : transaction(false, execute);
  }
  return {
    close: () => pool.end(),
    prepare(sql) {
      const statement = postgresQuery(sql);
      return {
        get: async (...bindings) => (await query(statement, bindings)).rows[0],
        all: async (...bindings) => (await query(statement, bindings)).rows,
        run: async (...bindings) => ({ changes: (await query(statement, bindings)).rowCount }),
      };
    },
    /** @template T @param {() => T | Promise<T>} operation */
    atomic: (operation) => transaction(true, operation),
  };
}

/** @param {string | PostgresOptions} storage @param {string} sqliteSchema */
export function openDatabase(storage, sqliteSchema) {
  return typeof storage === 'string' ? sqlite(storage, sqliteSchema) : postgres(storage);
}
