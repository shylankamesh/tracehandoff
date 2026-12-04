// @ts-check
import { traceGuard } from '../traceguard.mjs';
import { setTimeout as pause } from 'node:timers/promises';
import { judgeQuota, publicJudgeReceipt } from '../judge-sandbox.mjs';
import { expired } from './store.mjs';

/** @typedef {Awaited<ReturnType<typeof import('./store.mjs').openStore>>} Store */
/** @typedef {ReturnType<typeof import('../judge-sandbox.mjs').judgeSandboxConfig>} Sandbox */
/** @typedef {import('express').Request<Record<string, string>> & {operator: string}} OperatorRequest */
/** @typedef {import('express').Response} Response */

/** @param {{store: Store, repository: string, sandbox: Sandbox, token: string, request: typeof fetch}} context */
export function createGitHub(context) {
  const { store, repository, sandbox, token, request } = context;
  const { db, read, atomic, record, transition, appendEvent, readCommitment, pendingHolds, claim } = store;
  const reserveJudgeWrite = sandbox ? judgeQuota(db) : null;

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

  /** @param {OperatorRequest} req @param {Response} res */
  async function receipt(req, res) {
    if (!sandbox) return res.sendStatus(404);
    const saved = await read.get(req.params.id);
    if (!saved?.receipt || JSON.parse(saved.details).repository !== repository) return res.sendStatus(404);
    return res.json(publicJudgeReceipt(JSON.parse(saved.receipt), sandbox.evaluation));
  }

  async function finish(row, details, number, checks, reconciled = false) {
    const { notes: _privateNotes, grounding, executionPolicy: _executionPolicy, ...publicDetails } = details;
    const receipt = {
      schemaVersion: grounding ? 3 : 2,
      id: row.id,
      ...publicDetails,
      policy: checks,
      executedAt: new Date().toISOString(),
      issueUrl: 'https://github.com/' + repository + '/issues/' + number,
      ...(reconciled ? { reconciled: true } : {}),
    };
    return atomic(async () => {
      const current = await read.get(row.id);
      if (current.receipt) return JSON.parse(current.receipt);
      if (current.state !== 'creating') throw new Error('Execution claim was lost.');
      await record.run(JSON.stringify(receipt), row.id);
      await transition.run('executed', details.commitmentId);
      await appendEvent(details.commitmentId, details.version + 1, 'executed', {
        issueUrl: receipt.issueUrl,
        approvalId: row.id,
      });
      return receipt;
    });
  }

  /** @param {OperatorRequest} req @param {Response} res */
  async function reconcile(req, res) {
    const number = req.body?.number;
    if (!Number.isSafeInteger(number) || number < 1)
      return res.status(400).json({ error: 'Supply a GitHub issue number.' });
    const row = await read.get(req.params.id);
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
      return res.json(await finish(row, details, number, details.executionPolicy || [], true));
    } catch {
      return res
        .status(502)
        .json({ error: 'GitHub reconciliation failed. The existing claim is preserved.' });
    }
  }

  /** @param {OperatorRequest} req @param {Response} res */
  async function execute(req, res) {
    const row = await read.get(req.params.id);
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
    const decision = await atomic(async () => {
      const current = await readCommitment.get(details.commitmentId);
      const approval = await read.get(row.id);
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
        holds: current ? await pendingHolds.all(current.id) : undefined,
        status: current?.status,
        version: current?.version,
        approvedVersion: details.version,
        approvalState: approval?.state,
        fresh: !expired(details),
        claimed: approval ? approval.state === 'creating' : undefined,
      });
      if (result.allowed && reserveJudgeWrite && !(await reserveJudgeWrite(row.id, req.ip))) return { quota: true };
      if (store.postgres && approval?.state === 'creating') return { inFlight: true, checks: result.checks };
      if (
        result.allowed &&
        !(await claim.run(
          JSON.stringify({ ...details, executor: req.operator, executionPolicy: result.checks }),
          row.id,
        )).changes
      ) {
        throw new Error('Execution claim changed.');
      }
      return result;
    });
    if ('receipt' in decision) return res.json(decision.receipt);
    if ('quota' in decision) return res.status(429).json({ error: 'Judge sandbox write limit reached.' });
    if ('inFlight' in decision) {
      // A separate process owns the claim. Wait briefly for its persisted receipt.
      for (const interval of [100, 200, 400, 800, 1500, 2000]) {
        await pause(interval);
        const latest = await read.get(row.id);
        if (latest?.receipt) return res.json(JSON.parse(latest.receipt));
        if (latest?.state !== 'creating') break;
      }
      return res.status(409).json({ error: 'An execution claim is already in progress.', policy: decision.checks });
    }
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
        .json(await finish(row, { ...details, action, executor: req.operator }, issue.number, decision.checks));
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

  return { receipt, execute, reconcile };
}
