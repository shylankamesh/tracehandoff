import { randomUUID, timingSafeEqual } from 'node:crypto';
import { sourceHash as hash, statusEvidence, taskKey, traceGuard } from './traceguard.mjs';
import { relatedActions } from './public/history.js';
import { groundedAction, laterContext, laterContextMatches, relatedMentions, mentionsMatch } from './grounded-action.mjs';
import { judgeQuota, judgeRepository, judgeSandboxConfig, publicJudgeReceipt } from './judge-sandbox.mjs';

const approvalLifetime = 30 * 60 * 1000;

export async function configureExecution(env, request = fetch, evaluateChallenge) {
  const { ISSUE_REPOSITORY: repository, ISSUE_TOKEN: token, WORKSPACE_KEY: key, EXECUTION_DB: path } = env;
  const sandbox = judgeSandboxConfig(env);
  const accessKey = sandbox ? env.JUDGE_KEY : key;
  if ((env.JUDGE_SANDBOX === 'true' || repository === judgeRepository) && !sandbox) return null;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository || '') || !token || !accessKey || accessKey.length < 24 || !path) return null;
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout = 5000;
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
  CREATE INDEX IF NOT EXISTS commitment_holds_pending ON commitment_holds(commitment_id,resolved_at);
  CREATE INDEX IF NOT EXISTS commitment_identities_repository ON commitment_identities(repository);
  CREATE INDEX IF NOT EXISTS approvals_commitment ON approvals(json_extract(details,'$.commitmentId'),state)`);
  const read = db.prepare('SELECT * FROM approvals WHERE id = ?');
  const insert = db.prepare('INSERT OR IGNORE INTO approvals VALUES (?, ?, ?, ?, NULL)');
  const readFingerprint = db.prepare('SELECT * FROM approvals WHERE fingerprint = ?');
  const claim = db.prepare(
    "UPDATE approvals SET state = 'creating', details = ? WHERE id = ? AND state = 'approved'",
  );
  const revokeApproval = db.prepare(
    "UPDATE approvals SET state = 'revoked' WHERE id = ? AND state = 'approved'",
  );
  const refresh = db.prepare("UPDATE approvals SET id = ?, details = ? WHERE id = ? AND state = 'approved'");
  const replaceHeld = db.prepare(
    "UPDATE approvals SET id = ?, details = ?, state = 'approved' WHERE id = ? AND state = 'held'",
  );
  const suspendApprovals = db.prepare(
    "UPDATE approvals SET state = 'held' WHERE json_extract(details,'$.commitmentId') = ? AND state = 'approved'",
  );
  const record = db.prepare("UPDATE approvals SET state = 'executed', receipt = ? WHERE id = ?");
  const readCommitment = db.prepare('SELECT * FROM commitments WHERE id = ?');
  const readIdentity = db.prepare(`SELECT c.*, i.action FROM commitments c
    JOIN commitment_identities i USING (id) WHERE c.id = ? AND i.repository = ?`);
  const listIdentities = db.prepare(`SELECT c.*, i.task, i.action FROM commitments c
    JOIN commitment_identities i USING (id) WHERE i.repository = ? ORDER BY c.id`);
  const listTerms = db.prepare(`SELECT commitment_id AS id,t.task FROM commitment_terms t
    JOIN commitment_identities i ON i.id = t.commitment_id WHERE i.repository = ?`);
  const addTerm = db.prepare('INSERT OR IGNORE INTO commitment_terms VALUES (?, ?)');
  const addExecutionLink = db.prepare('INSERT INTO executed_evidence_links VALUES (?, ?)');
  const readExecutionLink = db.prepare(
    'SELECT commitment_id FROM executed_evidence_links WHERE fingerprint = ?',
  );
  const addIdentity = db.prepare('INSERT INTO commitment_identities VALUES (?, ?, ?, ?)');
  const updateIdentity = db.prepare('UPDATE commitment_identities SET task = ?, action = ? WHERE id = ?');
  const legacy = db.prepare(`SELECT c.id,a.details FROM commitments c JOIN approvals a ON c.id = a.fingerprint
    WHERE NOT EXISTS (SELECT 1 FROM commitment_identities i WHERE i.id = c.id)
      AND json_extract(a.details,'$.repository') = ?`);
  const byCommitmentAndState = db.prepare(`SELECT * FROM approvals
    WHERE json_extract(details,'$.commitmentId') = ? AND state = ? LIMIT 1`);
  const insertCommitment = db.prepare("INSERT OR IGNORE INTO commitments VALUES (?,1,'approved')");
  const transition = db.prepare('UPDATE commitments SET version = version + 1, status = ? WHERE id = ?');
  const events = db.prepare(
    'SELECT version,status,evidence,occurred_at AS occurredAt FROM commitment_events WHERE commitment_id = ? ORDER BY version',
  );
  const addEvent = db.prepare('INSERT INTO commitment_events VALUES (?, ?, ?, ?, ?)');
  const storeHold = db.prepare(
    'INSERT OR IGNORE INTO commitment_holds(id,commitment_id,reason,evidence,created_at) VALUES (?,?,?,?,?)',
  );
  const readHolds = db.prepare(
    'SELECT * FROM commitment_holds WHERE commitment_id = ? ORDER BY created_at,id',
  );
  const pendingHolds = db.prepare(
    'SELECT id FROM commitment_holds WHERE commitment_id = ? AND resolved_at IS NULL',
  );
  const pendingForSource =
    db.prepare(`SELECT h.commitment_id FROM commitment_holds h JOIN commitment_identities i ON i.id = h.commitment_id
    WHERE i.repository = ? AND h.resolved_at IS NULL AND json_extract(h.evidence,'$.sourceHash') = ?
      AND json_extract(h.evidence,'$.quote') = ? LIMIT 1`);
  const closeHold = db.prepare(
    'UPDATE commitment_holds SET resolved_by = ?, resolution = ?, resolved_at = ? WHERE commitment_id = ? AND id = ? AND resolved_at IS NULL',
  );
  const sameExcerpt =
    db.prepare(`SELECT DISTINCT c.id FROM commitments c JOIN commitment_identities i USING(id)
    JOIN approvals a ON c.id = json_extract(a.details,'$.commitmentId')
    WHERE i.repository = ? AND a.state = 'approved' AND json_extract(a.details,'$.action.quote') = ?
    AND json_extract(a.details,'$.sourceHash') <> ?`);
  const expectedKey = Buffer.from(hash(accessKey), 'hex');
  const reserveJudgeWrite = sandbox ? judgeQuota(db) : null;

  function atomic(operation) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function appendEvent(id, version, status, evidence) {
    addEvent.run(id, version, status, JSON.stringify(evidence), new Date().toISOString());
  }

  const holdDetails = (id) =>
    readHolds
      .all(id)
      .map(({ evidence, resolution, ...row }) => ({
        ...row,
        evidence: JSON.parse(evidence),
        resolution: resolution && JSON.parse(resolution),
      }));

  function addHold(id, reason, evidence) {
    const row = readIdentity.get(id, repository);
    if (!row || byCommitmentAndState.get(id, 'creating')) return false;
    const stored = storeHold.run(
      randomUUID(),
      id,
      reason,
      JSON.stringify(evidence),
      new Date().toISOString(),
    );
    if (stored.changes) {
      suspendApprovals.run(id);
      transition.run('hold', id);
      appendEvent(id, row.version + 1, 'hold', { reason, ...evidence });
    }
    return true;
  }

  atomic(() => {
    for (const { id, details } of legacy.all(repository)) {
      const { action } = JSON.parse(details);
      addIdentity.run(id, repository, taskKey(action), JSON.stringify(action));
    }
    db.exec('INSERT OR IGNORE INTO commitment_terms SELECT id,task FROM commitment_identities');
  });

  function matchCommitments(action) {
    const task = taskKey(action);
    const entries = listIdentities
      .all(repository)
      .map(({ action: json, ...entry }) => ({ ...entry, action: JSON.parse(json) }));
    const terms = listTerms.all(repository);
    const history = terms.map(({ id, task }) => ({ id, items: [{ kind: 'action', title: task }] }));
    const related = new Set(relatedActions({ title: task }, history).map(({ meeting }) => meeting.id));
    for (const term of terms) if (term.task === task) related.add(term.id);
    const matches = entries.filter(({ id }) => related.has(id));
    const revision = hash(JSON.stringify(matches.map(({ id, version }) => [id, version])));
    return {
      revision,
      candidates: matches
        .slice(0, 8)
        .map(({ id, version, status, action: { quote, owner, due } }) => ({
          id,
          version,
          status,
          quote,
          owner,
          due,
        })),
      candidateCount: matches.length,
    };
  }

  function authorize(req, res, next) {
    const supplied = req.get(sandbox ? 'X-Judge-Key' : 'X-Workspace-Key') || '';
    if (!timingSafeEqual(Buffer.from(hash(supplied), 'hex'), expectedKey)) {
      return res.status(401).json({ error: 'A workspace operator key is required.' });
    }
    const operator = req.get('X-Operator')?.trim();
    if (sandbox && operator !== 'Judge') {
      return res.status(400).json({ error: 'Judge sandbox execution requires the operator name Judge.' });
    }
    if (!operator || operator.length > 60 || [...operator].some((value) => value.charCodeAt(0) < 32)) {
      return res.status(400).json({ error: 'A named operator is required in X-Operator.' });
    }
    req.operator = operator;
    next();
  }

  async function approve(req, res) {
    if (sandbox && req.body?.confirmed === true && req.body?.publishEvidence !== true) {
      return res.status(400).json({ error: 'Confirm that the selected excerpt, owner, and deadline can appear publicly.' });
    }
    const {
      notes,
      quote,
      start,
      taskSpan,
      ownerSpan,
      dueSpan,
      participants,
      meetingDate,
      identity,
      acknowledged,
      laterContextHash,
      confirmed,
    } = req.body || {};
    if (
      typeof notes !== 'string' ||
      !notes.trim() ||
      notes.length > 12000 ||
      typeof quote !== 'string' ||
      quote.length > 500
    ) {
      return res.status(400).json({ error: 'Supply the exact excerpt and its source notes.' });
    }
    const grounding = { quote, start, taskSpan, ownerSpan, dueSpan, participants, meetingDate };
    const sourceHash = hash(notes);
    // A named operator has supplied a changed source for an already-approved
    // exact excerpt. Withdraw pending approvals while that source is reviewed.
    atomic(() => {
      for (const { id } of sameExcerpt.all(repository, quote, sourceHash)) {
        addHold(id, 'changed-source', { sourceHash, quote });
      }
    });
    const { action, reasons } = groundedAction(notes, grounding);
    if (!action || reasons.length)
      return res
        .status(422)
        .json({
          error: 'Verify the exact task, owner and deadline before approval.',
          hold: true,
          reasons,
          action,
        });
    const mentions = relatedMentions(notes, action);
    const later = laterContext(notes, action);
    if (confirmed !== true || !mentionsMatch(acknowledged, mentions) || !laterContextMatches(laterContextHash, later)) {
      return res
        .status(409)
        .json({ error: 'Review the exact evidence, related mentions and later notes before approval.', mentions, laterContext: later });
    }
    const pending = pendingForSource.get(repository, sourceHash, quote);
    if (pending)
      return res
        .status(409)
        .json({
          error: 'This source excerpt has an unresolved hold.',
          commitmentId: pending.commitment_id,
          holds: holdDetails(pending.commitment_id),
          ...matchCommitments(action),
        });
    const fingerprint = hash(JSON.stringify([repository, sourceHash, action.start, action.end]));
    const previous = readFingerprint.get(fingerprint);
    if (previous?.receipt) {
      const { notes: privateNotes, ...detail } = JSON.parse(previous.details);
      return res.json({
        id: previous.id,
        state: previous.state,
        ...detail,
        receipt: JSON.parse(previous.receipt),
      });
    }
    if (previous?.state === 'revoked') return res.status(409).json({ error: 'This approval was revoked.' });
    if (previous?.state === 'creating')
      return res.status(409).json({ error: 'An execution claim is already in progress.' });
    if (!identity && previous?.state === 'approved') {
      const saved = JSON.parse(previous.details);
      const current = readIdentity.get(saved.commitmentId, repository);
      if (
        current?.status === 'approved' &&
        current.version === saved.version &&
        saved.operator === req.operator &&
        !expired(saved) &&
        saved.laterContextHash === later.hash &&
        JSON.stringify(saved.grounding) === JSON.stringify(grounding) &&
        !pendingHolds.all(current.id).length
      ) {
        return res.json({
          id: previous.id,
          state: previous.state,
          action,
          commitmentId: current.id,
          version: current.version,
          challenge: saved.challenge,
        });
      }
    }
    const choices = matchCommitments(action);
    let selected;
    if (identity?.intent === 'link') {
      selected = choices.candidates.find(
        ({ id, version }) => id === identity.id && version === identity.version,
      );
      if (!selected || identity.revision !== choices.revision) {
        return res
          .status(409)
          .json({ error: 'The proposed link is unrelated or its review is stale.', ...choices });
      }
    } else if (
      choices.candidateCount &&
      !(
        identity?.intent === 'distinct' &&
        identity.revision === choices.revision &&
        choices.candidateCount === choices.candidates.length
      )
    ) {
      return res
        .status(409)
        .json({ error: 'Confirm whether this is an existing commitment or distinct work.', ...choices });
    }
    const assigned = selected && readIdentity.get(selected.id, repository);
    if (assigned && pendingHolds.all(assigned.id).length) {
      return res
        .status(409)
        .json({
          error: 'Resolve the existing holds before requesting a fresh challenge.',
          commitmentId: assigned.id,
          version: assigned.version,
          holds: holdDetails(assigned.id),
          ...choices,
        });
    }
    const challenge = (await evaluateChallenge?.({ notes, claim: action })) || {
      status: 'unavailable',
      calls: [],
    };
    const now = Date.now();
    const result = atomic(() => {
      const latest = matchCommitments(action);
      if (latest.revision !== choices.revision)
        return { error: 'The identity review changed while the challenge was running.', ...latest };
      const current = selected && readIdentity.get(selected.id, repository);
      const newerHold = pendingForSource.get(repository, sourceHash, quote);
      if (newerHold)
        return {
          error: 'A hold appeared during review.',
          commitmentId: newerHold.commitment_id,
          holds: holdDetails(newerHold.commitment_id),
        };
      if (current && byCommitmentAndState.get(current.id, 'creating'))
        return { error: 'An execution claim is already in progress.' };
      const executed = current && byCommitmentAndState.get(current.id, 'executed');
      if (executed) {
        if (challenge.status !== 'clear') return { error: 'The cited evidence remains held.', challenge };
        if (!readExecutionLink.get(fingerprint)) addExecutionLink.run(fingerprint, current.id);
        return { receipt: JSON.parse(executed.receipt), state: 'executed', commitmentId: current.id };
      }
      const id = current?.id || randomUUID();
      if (!current) {
        insertCommitment.run(id);
        addIdentity.run(id, repository, taskKey(action), JSON.stringify(action));
        addTerm.run(id, taskKey(action));
      }
      if (challenge.status !== 'clear') {
        const counterEvidence = challenge.calls.flatMap((call) => call.counterEvidence || []);
        const reason = challenge.status === 'hold' ? 'counter-evidence' : 'challenge-unavailable';
        addHold(id, reason, { sourceHash, quote, counterEvidence });
        return {
          error: 'The challenger held this action.',
          commitmentId: id,
          version: readCommitment.get(id).version,
          holds: holdDetails(id),
          challenge,
          ...matchCommitments(action),
        };
      }
      if (pendingHolds.all(id).length)
        return { error: 'A hold appeared during review.', commitmentId: id, holds: holdDetails(id) };
      const saved = readFingerprint.get(fingerprint);
      if (saved) {
        const previousDetails = JSON.parse(saved.details);
        if (previousDetails.commitmentId !== id || !['held', 'approved'].includes(saved.state)) {
          return { error: 'This evidence is already bound to another approval.' };
        }
        if (
          saved.state === 'approved' &&
          previousDetails.version === current?.version &&
          previousDetails.operator === req.operator &&
          current.status === 'approved' &&
          !expired(previousDetails) &&
          previousDetails.laterContextHash === later.hash &&
          JSON.stringify(previousDetails.grounding) === JSON.stringify(grounding)
        ) {
          return {
            id: saved.id,
            state: saved.state,
            action,
            commitmentId: id,
            version: current.version,
            challenge,
          };
        }
      }
      const version = current ? current.version + 1 : 1;
      const policyInput = {
        notes,
        grounding,
        integrity: sourceHash,
        repository,
        destination: repository,
        authorized: true,
        operator: req.operator,
        status: 'approved',
        version,
        approvedVersion: version,
        approvalState: 'approved',
        fresh: true,
        claimed: false,
        holds: [],
        challenge,
        acknowledged,
        laterContextHash,
        confirmed,
      };
      const policy = traceGuard(policyInput);
      if (!policy.allowed) return { error: 'TraceGuard blocked approval.', policy: policy.checks, challenge };
      if (current) {
        transition.run('approved', id);
        updateIdentity.run(taskKey(action), JSON.stringify(action), id);
        addTerm.run(id, taskKey(action));
      }
      appendEvent(id, version, 'approved', {
        sourceHash,
        quote,
        start: action.start,
        end: action.end,
        operator: req.operator,
        identity: identity || { intent: 'new' },
        ...(current ? { supersedes: current.version } : {}),
      });
      const details = {
        repository,
        sourceHash,
        approvedAt: new Date(now).toISOString(),
        expiresAt: new Date(now + approvalLifetime).toISOString(),
        notes,
        action,
        grounding,
        commitmentId: id,
        version,
        operator: req.operator,
        challenge,
        acknowledged,
        laterContextHash: later.hash,
        laterContextCount: later.count,
        relatedMentions: mentions,
        holdResolutions: holdDetails(id),
        identity: identity || { intent: 'new' },
        confirmed: true,
        ...(sandbox ? { publishEvidence: true } : {}),
      };
      const approvalId = randomUUID(),
        payload = JSON.stringify(details);
      if (saved) (saved.state === 'held' ? replaceHeld : refresh).run(approvalId, payload, saved.id);
      else insert.run(approvalId, fingerprint, payload, 'approved');
      return {
        id: approvalId,
        state: 'approved',
        action,
        commitmentId: id,
        version,
        policy: policy.checks,
        challenge,
      };
    });
    return res.status(result.error ? 409 : 200).json(result);
  }

  function expired(details) {
    const end =
      Date.parse(details.expiresAt || '') || Date.parse(details.approvedAt || '') + approvalLifetime;
    return !(end > Date.now());
  }

  function revoke(req, res) {
    const row = read.get(req.params.id);
    if (!row || JSON.parse(row.details).repository !== repository)
      return res.status(404).json({ error: 'Approval was not found.' });
    if (!revokeApproval.run(req.params.id).changes) {
      return res.status(409).json({ error: 'Only a pending approval can be revoked.' });
    }
    return res.json({ state: 'revoked' });
  }

  function lifecycle(req, res) {
    const { status, notes, quote, version, confirmed } = req.body || {};
    const inputValid =
      typeof notes === 'string' &&
      notes.length <= 12000 &&
      typeof quote === 'string' &&
      quote.length <= 500 &&
      Number.isInteger(version) &&
      confirmed === true;
    const result = atomic(() => {
      const row = readIdentity.get(req.params.id, repository);
      if (!row) return { code: 404, error: 'Commitment was not found.' };
      if (byCommitmentAndState.get(row.id, 'creating'))
        return { code: 409, error: 'An execution claim is already in progress.' };
      const exact =
        inputValid && row.version === version && statusEvidence(status, notes, quote, JSON.parse(row.action));
      const evidence = {
        reportedBy: req.operator,
        requestedStatus: typeof status === 'string' ? status.slice(0, 40) : null,
        quote: typeof quote === 'string' ? quote.slice(0, 500) : null,
        sourceHash: typeof notes === 'string' && notes.length <= 12000 ? hash(notes) : null,
        ...(exact ? { start: exact.start, end: exact.end, observedStatus: status } : {}),
      };
      const reason = exact ? 'status-change' : 'unverified-status-claim';
      addHold(row.id, reason, evidence);
      return {
        code: exact ? 200 : 422,
        ...readCommitment.get(row.id),
        holds: holdDetails(row.id),
        ...(exact
          ? {}
          : { error: 'Pending approvals were withdrawn. The requested status requires clarification.' }),
      };
    });
    const { code, ...body } = result;
    return res.status(code).json(body);
  }

  function resolveHold(req, res) {
    const { resolution, note } = req.body || {};
    if (
      !['not-applicable', 'confirmed-still-valid'].includes(resolution) ||
      typeof note !== 'string' ||
      !note.trim() ||
      note.length > 280
    ) {
      return res.status(400).json({ error: 'Select a resolution and describe it in 1–280 characters.' });
    }
    const result = atomic(() => {
      const row = readIdentity.get(req.params.id, repository);
      if (!row) return null;
      if (
        !closeHold.run(
          req.operator,
          JSON.stringify({ resolution, note: note.trim() }),
          new Date().toISOString(),
          row.id,
          req.params.holdId,
        ).changes
      )
        return false;
      return { ...readCommitment.get(row.id), holds: holdDetails(row.id) };
    });
    if (!result) return res.status(result === null ? 404 : 409).json({ error: 'No pending hold was found.' });
    return res.json(result);
  }

  function timeline(req, res) {
    const commitment = readCommitment.get(req.params.id);
    if (!commitment || !readIdentity.get(req.params.id, repository)) {
      return res.status(404).json({ error: 'Commitment was not found.' });
    }
    return res.json({
      ...commitment,
      holds: holdDetails(commitment.id),
      events: events
        .all(commitment.id)
        .map(({ evidence, ...event }) => ({ ...event, evidence: JSON.parse(evidence) })),
    });
  }

  const githubHeaders = {
    Authorization: 'Bearer ' + token,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
  const issueEndpoint = 'https://api.github.com/repos/' + repository + '/issues';

  function issueContent(action, id) {
    const neutral = (value) => value.replaceAll('@', '＠');
    const sourceBlock = action.quote
      .split(/\r?\n/)
      .map((line) => '    ' + line)
      .join('\n');
    return {
      title: ((sandbox ? '[TraceHandoff judge sandbox] ' : '') + neutral(action.title)).slice(0, 180),
      body:
        'Owner: ' +
        neutral(action.owner) +
        '\nDue: ' +
        neutral(action.due) +
        '\n\nSource evidence\n\n' +
        sourceBlock +
        '\n\nTracehandoff approval: ' +
        id +
        (sandbox ? '\n\nPublic audit receipt: ' + sandbox.origin + '/api/execution/receipt/' + id : ''),
    };
  }

  function receipt(req, res) {
    if (!sandbox) return res.sendStatus(404);
    const saved = read.get(req.params.id);
    if (!saved?.receipt || JSON.parse(saved.details).repository !== repository) return res.sendStatus(404);
    return res.json(publicJudgeReceipt(JSON.parse(saved.receipt), sandbox.evaluation));
  }

  function finish(row, details, number, checks, reconciled = false) {
    const { notes: privateNotes, grounding, executionPolicy, ...publicDetails } = details;
    const receipt = {
      schemaVersion: grounding ? 3 : 2,
      id: row.id,
      ...publicDetails,
      policy: checks,
      executedAt: new Date().toISOString(),
      issueUrl: 'https://github.com/' + repository + '/issues/' + number,
      ...(reconciled ? { reconciled: true } : {}),
    };
    return atomic(() => {
      const current = read.get(row.id);
      if (current.receipt) return JSON.parse(current.receipt);
      if (current.state !== 'creating') throw new Error('Execution claim was lost.');
      record.run(JSON.stringify(receipt), row.id);
      transition.run('executed', details.commitmentId);
      appendEvent(details.commitmentId, details.version + 1, 'executed', {
        issueUrl: receipt.issueUrl,
        approvalId: row.id,
      });
      return receipt;
    });
  }

  async function reconcile(req, res) {
    const number = req.body?.number;
    if (!Number.isSafeInteger(number) || number < 1)
      return res.status(400).json({ error: 'Supply a GitHub issue number.' });
    const row = read.get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Approval was not found.' });
    const details = JSON.parse(row.details);
    if (details.repository !== repository)
      return res.status(409).json({ error: 'The configured repository has changed.' });
    if (row.receipt) return res.json(JSON.parse(row.receipt));
    if (sandbox && details.publishEvidence !== true)
      return res.status(409).json({ error: 'Review and approve public evidence before execution.' });
    if (row.state !== 'creating' || !details.commitmentId || details.repository !== repository) {
      return res.status(409).json({ error: 'This approval does not have a reconcilable execution claim.' });
    }
    try {
      const response = await request(issueEndpoint + '/' + number, {
        method: 'GET',
        headers: githubHeaders,
        signal: AbortSignal.timeout(12000),
        redirect: 'error',
      });
      if (response.status !== 200)
        return res.status(422).json({ error: 'Could not read that issue in the configured repository.' });
      const issue = await response.json();
      const expected = issueContent(details.action, row.id);
      if (
        issue.number !== number ||
        issue.pull_request ||
        issue.title !== expected.title ||
        issue.body !== expected.body
      ) {
        return res
          .status(422)
          .json({ error: 'The issue does not match the recorded request and approval marker.' });
      }
      return res.json(finish(row, details, number, details.executionPolicy || [], true));
    } catch {
      return res
        .status(502)
        .json({ error: 'GitHub reconciliation failed. The existing claim is preserved.' });
    }
  }

  async function execute(req, res) {
    const row = read.get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Approval was not found.' });
    const details = JSON.parse(row.details);
    if (details.repository !== repository)
      return res.status(409).json({ error: 'The configured repository has changed.' });
    if (row.receipt) return res.json(JSON.parse(row.receipt));
    if (sandbox && details.publishEvidence !== true)
      return res.status(409).json({ error: 'Review and approve public evidence before execution.' });
    if (row.state === 'revoked') return res.status(409).json({ error: 'This approval was revoked.' });
    if (row.state === 'approved' && expired(details)) {
      return res.status(410).json({ error: 'Approval expired. Review the commitment and approve it again.' });
    }
    if (typeof details.notes !== 'string')
      return res.status(409).json({ error: 'Review this legacy approval again before execution.' });
    const decision = atomic(() => {
      const current = readCommitment.get(details.commitmentId);
      const approval = read.get(row.id);
      if (approval?.receipt) return { receipt: JSON.parse(approval.receipt) };
      const result = traceGuard({
        notes: details.notes,
        grounding: details.grounding,
        integrity: details.sourceHash,
        repository,
        destination: details.repository,
        authorized: true,
        operator: details.operator,
        confirmed: details.confirmed,
        challenge: details.challenge,
        acknowledged: details.acknowledged,
        laterContextHash: details.laterContextHash,
        holds: current ? pendingHolds.all(current.id) : undefined,
        status: current?.status,
        version: current?.version,
        approvedVersion: details.version,
        approvalState: approval?.state,
        fresh: !expired(details),
        claimed: approval ? approval.state === 'creating' : undefined,
      });
      if (result.allowed && reserveJudgeWrite && !reserveJudgeWrite(row.id, req.ip)) return { quota: true };
      if (
        result.allowed &&
        !claim.run(
          JSON.stringify({ ...details, executor: req.operator, executionPolicy: result.checks }),
          row.id,
        ).changes
      ) {
        throw new Error('Execution claim changed.');
      }
      return result;
    });
    if (decision.receipt) return res.json(decision.receipt);
    if (decision.quota) return res.status(429).json({ error: 'Judge sandbox write limit reached.' });
    if (!decision.allowed)
      return res.status(409).json({ error: 'TraceGuard blocked execution.', policy: decision.checks });
    const { action } = decision;
    try {
      const response = await request(issueEndpoint, {
        method: 'POST',
        signal: AbortSignal.timeout(12000),
        redirect: 'error',
        headers: githubHeaders,
        body: JSON.stringify(issueContent(action, row.id)),
      });
      if (response.status !== 201) throw new Error('GitHub declined the request');
      const issue = await response.json();
      if (!Number.isSafeInteger(issue.number) || issue.number < 1) throw new Error('Invalid issue response');
      return res
        .status(201)
        .json(finish(row, { ...details, action, executor: req.operator }, issue.number, decision.checks));
    } catch {
      // A lost response can follow a successful create. Preserve the claim for manual reconciliation.
      return res
        .status(502)
        .json({
          error:
            'Issue outcome could not be confirmed. Check GitHub for approval ' + row.id + ' before retrying.',
        });
    }
  }

  return { repository, sandbox: Boolean(sandbox), authorize, approve, execute, revoke, lifecycle, timeline, reconcile, resolveHold, receipt };
}
