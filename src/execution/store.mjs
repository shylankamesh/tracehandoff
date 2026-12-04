// @ts-check
import { openDatabase } from './database.mjs';
import { sqliteJudgeQuotaSchema } from '../judge-sandbox.mjs';

/** @typedef {import('node:sqlite').SQLInputValue} SQLInput */
/** @typedef {{id: string, fingerprint: string, details: string, state: string, receipt: string | null}} Approval */
/** @typedef {{id: string, version: number, status: string}} Commitment */
/** @typedef {{id: string, evidence: string, resolution: string | null, resolved_at: string | null}} Hold */
/** @template Row @typedef {{get: (...args: SQLInput[]) => Promise<Row | undefined>, all: (...args: SQLInput[]) => Promise<Row[]>}} Rows */

/** @template Row @param {ReturnType<Awaited<ReturnType<typeof openDatabase>>['prepare']>} statement @returns {Rows<Row>} */
const rows = (statement) => /** @type {Rows<Row>} */ (/** @type {unknown} */ (statement));

export const approvalLifetime = 30 * 60 * 1000;

/** @param {Record<string, string>} details */
export function expired(details) {
  const end =
    Date.parse(details.expiresAt || '') || Date.parse(details.approvedAt || '') + approvalLifetime;
  return !(end > Date.now());
}

/** @param {Parameters<typeof openDatabase>[0]} path */
export async function openStore(path) {
  const postgres = typeof path !== 'string';
  /** @param {string} field @param {string} key */
  const json = (field, key) => {
    if (postgres) return key === 'action.quote'
      ? `(${field}::jsonb -> 'action' ->> 'quote')`
      : `(${field}::jsonb ->> '${key}')`;
    return `json_extract(${field},'$.${key}')`;
  };
  const db = await openDatabase(path, `PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS approvals (
    id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL UNIQUE, details TEXT NOT NULL,
    state TEXT NOT NULL, receipt TEXT
  );
  CREATE TABLE IF NOT EXISTS commitments (
    id TEXT PRIMARY KEY, version INTEGER NOT NULL, status TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS commitment_events (
    commitment_id TEXT NOT NULL, version INTEGER NOT NULL, status TEXT NOT NULL,
    evidence TEXT NOT NULL, occurred_at TEXT NOT NULL, PRIMARY KEY (commitment_id,version)
  );
  CREATE TABLE IF NOT EXISTS commitment_identities (
    id TEXT PRIMARY KEY REFERENCES commitments(id), repository TEXT NOT NULL,
    task TEXT NOT NULL, action TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS commitment_terms (
    commitment_id TEXT NOT NULL, task TEXT NOT NULL, PRIMARY KEY (commitment_id,task)
  );
  CREATE TABLE IF NOT EXISTS executed_evidence_links (
    fingerprint TEXT PRIMARY KEY, commitment_id TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS commitment_holds (
    id TEXT PRIMARY KEY, commitment_id TEXT NOT NULL REFERENCES commitments(id), reason TEXT NOT NULL,
    evidence TEXT NOT NULL, created_at TEXT NOT NULL, resolved_by TEXT, resolution TEXT, resolved_at TEXT,
    UNIQUE(commitment_id,reason,evidence)
  );
  ${sqliteJudgeQuotaSchema}
  CREATE INDEX IF NOT EXISTS commitment_holds_pending ON commitment_holds(commitment_id,resolved_at);
  CREATE INDEX IF NOT EXISTS commitment_identities_repository ON commitment_identities(repository);
  CREATE INDEX IF NOT EXISTS approvals_commitment ON approvals(json_extract(details,'$.commitmentId'),state)`);
  /** @type {Rows<Approval>} */
  const read = rows(db.prepare('SELECT * FROM approvals WHERE id = ?'));
  const insert = db.prepare('INSERT OR IGNORE INTO approvals VALUES (?, ?, ?, ?, NULL)');
  /** @type {Rows<Approval>} */
  const readFingerprint = rows(db.prepare('SELECT * FROM approvals WHERE fingerprint = ?'));
  const claim = db.prepare(
    "UPDATE approvals SET state = 'creating', details = ? WHERE id = ? AND state = 'approved'",
  );
  const revokeApproval = db.prepare(
    "UPDATE approvals SET state = 'revoked' WHERE id = ? AND state = 'approved'",
  );
  const revokePendingApprovals = db.prepare(
    `UPDATE approvals SET state = 'revoked' WHERE ${json('details', 'commitmentId')} = ? AND state = 'approved'`,
  );
  const refresh = db.prepare("UPDATE approvals SET id = ?, details = ? WHERE id = ? AND state = 'approved'");
  const replaceWithdrawn = db.prepare(
    "UPDATE approvals SET id = ?, details = ?, state = 'approved' WHERE id = ? AND state IN ('held', 'revoked')",
  );
  const suspendApprovals = db.prepare(
    `UPDATE approvals SET state = 'held' WHERE ${json('details', 'commitmentId')} = ? AND state = 'approved'`,
  );
  const record = db.prepare("UPDATE approvals SET state = 'executed', receipt = ? WHERE id = ?");
  /** @type {Rows<Commitment>} */
  const readCommitment = rows(db.prepare('SELECT * FROM commitments WHERE id = ?'));
  /** @type {Rows<Commitment & {action:string}>} */
  const readIdentity = rows(db.prepare(`SELECT c.*, i.action FROM commitments c
    JOIN commitment_identities i USING (id) WHERE c.id = ? AND i.repository = ?`));
  /** @type {Rows<Commitment & {task:string, action:string}>} */
  const listIdentities = rows(db.prepare(`SELECT c.*, i.task, i.action FROM commitments c
    JOIN commitment_identities i USING (id) WHERE i.repository = ? ORDER BY c.id`));
  /** @type {Rows<{id:string, task:string}>} */
  const listTerms = rows(db.prepare(`SELECT commitment_id AS id,t.task FROM commitment_terms t
    JOIN commitment_identities i ON i.id = t.commitment_id WHERE i.repository = ?`));
  const addTerm = db.prepare('INSERT OR IGNORE INTO commitment_terms VALUES (?, ?)');
  const addExecutionLink = db.prepare('INSERT INTO executed_evidence_links VALUES (?, ?)');
  /** @type {Rows<{commitment_id:string}>} */
  const readExecutionLink = rows(db.prepare(
    'SELECT commitment_id FROM executed_evidence_links WHERE fingerprint = ?',
  ));
  const addIdentity = db.prepare('INSERT INTO commitment_identities VALUES (?, ?, ?, ?)');
  const updateIdentity = db.prepare('UPDATE commitment_identities SET task = ?, action = ? WHERE id = ?');
  /** @type {Rows<{id:string, details:string}>} */
  const legacy = rows(db.prepare(`SELECT c.id,a.details FROM commitments c JOIN approvals a ON c.id = a.fingerprint
    WHERE NOT EXISTS (SELECT 1 FROM commitment_identities i WHERE i.id = c.id)
      AND ${json('a.details', 'repository')} = ?`));
  /** @type {Rows<Approval>} */
  const byCommitmentAndState = rows(db.prepare(`SELECT * FROM approvals
    WHERE ${json('details', 'commitmentId')} = ? AND state = ? LIMIT 1`));
  const insertCommitment = db.prepare("INSERT OR IGNORE INTO commitments VALUES (?,1,'approved')");
  const transition = db.prepare('UPDATE commitments SET version = version + 1, status = ? WHERE id = ?');
  /** @type {Rows<{version:number, status:string, evidence:string, occurredAt:string}>} */
  const events = rows(db.prepare(
    'SELECT version,status,evidence,occurred_at AS "occurredAt" FROM commitment_events WHERE commitment_id = ? ORDER BY version',
  ));
  const addEvent = db.prepare('INSERT INTO commitment_events VALUES (?, ?, ?, ?, ?)');
  const storeHold = db.prepare(
    'INSERT OR IGNORE INTO commitment_holds(id,commitment_id,reason,evidence,created_at) VALUES (?,?,?,?,?)',
  );
  /** @type {Rows<Hold>} */
  const readHolds = rows(db.prepare(
    'SELECT * FROM commitment_holds WHERE commitment_id = ? ORDER BY created_at,id',
  ));
  const pendingHolds = db.prepare(
    'SELECT id FROM commitment_holds WHERE commitment_id = ? AND resolved_at IS NULL',
  );
  /** @type {Rows<{commitment_id:string}>} */
  const pendingForSource = rows(db.prepare(`SELECT h.commitment_id FROM commitment_holds h JOIN commitment_identities i ON i.id = h.commitment_id
    WHERE i.repository = ? AND h.resolved_at IS NULL AND ${json('h.evidence', 'sourceHash')} = ?
      AND ${json('h.evidence', 'quote')} = ? AND h.id <> ? LIMIT 1`));
  const closeHold = db.prepare(
    'UPDATE commitment_holds SET resolved_by = ?, resolution = ?, resolved_at = ? WHERE commitment_id = ? AND id = ? AND resolved_at IS NULL',
  );
  /** @type {Rows<{id:string}>} */
  const sameExcerpt = rows(db.prepare(`SELECT DISTINCT c.id FROM commitments c JOIN commitment_identities i USING(id)
    JOIN approvals a ON c.id = ${json('a.details', 'commitmentId')}
    WHERE i.repository = ? AND a.state = 'approved' AND ${json('a.details', 'action.quote')} = ?
    AND ${json('a.details', 'sourceHash')} <> ?`));
  const backfillTerms = db.prepare('INSERT OR IGNORE INTO commitment_terms SELECT id,task FROM commitment_identities');

  /** @param {string} id @param {number} version @param {string} status @param {object} evidence */
  function appendEvent(id, version, status, evidence) {
    return addEvent.run(id, version, status, JSON.stringify(evidence), new Date().toISOString());
  }

  return { db, atomic: db.atomic, appendEvent, postgres, backfillTerms,
    read, insert, readFingerprint, claim, revokeApproval, revokePendingApprovals, refresh, replaceWithdrawn, suspendApprovals, record, readCommitment, readIdentity, listIdentities, listTerms, addTerm, addExecutionLink,
    readExecutionLink, addIdentity, updateIdentity, legacy, byCommitmentAndState, insertCommitment, transition, events, storeHold, readHolds, pendingHolds, pendingForSource, closeHold, sameExcerpt,
  };
}
