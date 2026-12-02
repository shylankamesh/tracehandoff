import {randomUUID, timingSafeEqual} from 'node:crypto';
import {sourceHash as hash, statusEvidence, taskKey, traceGuard} from './traceguard.mjs';
import {relatedActions} from './public/history.js';

const approvalLifetime = 30 * 60 * 1000;

export async function configureExecution(env, request = fetch) {
  const {ISSUE_REPOSITORY:repository, ISSUE_TOKEN:token, WORKSPACE_KEY:key, EXECUTION_DB:path} = env;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository || '') || !token || !key || key.length < 24 || !path) return null;
  const {DatabaseSync} = await import('node:sqlite');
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
  CREATE INDEX IF NOT EXISTS commitment_identities_repository ON commitment_identities(repository);
  CREATE INDEX IF NOT EXISTS approvals_commitment ON approvals(json_extract(details,'$.commitmentId'),state)`);
  const read = db.prepare('SELECT * FROM approvals WHERE id = ?');
  const insert = db.prepare('INSERT OR IGNORE INTO approvals VALUES (?, ?, ?, ?, NULL)');
  const readFingerprint = db.prepare('SELECT * FROM approvals WHERE fingerprint = ?');
  const claim = db.prepare("UPDATE approvals SET state = 'creating', details = ? WHERE id = ? AND state = 'approved'");
  const revokeApproval = db.prepare("UPDATE approvals SET state = 'revoked' WHERE id = ? AND state = 'approved'");
  const refresh = db.prepare("UPDATE approvals SET id = ?, details = ? WHERE id = ? AND state = 'approved'");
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
  const readExecutionLink = db.prepare('SELECT commitment_id FROM executed_evidence_links WHERE fingerprint = ?');
  const addIdentity = db.prepare('INSERT INTO commitment_identities VALUES (?, ?, ?, ?)');
  const updateIdentity = db.prepare('UPDATE commitment_identities SET task = ?, action = ? WHERE id = ?');
  const legacy = db.prepare(`SELECT c.id,a.details FROM commitments c JOIN approvals a ON c.id = a.fingerprint
    WHERE NOT EXISTS (SELECT 1 FROM commitment_identities i WHERE i.id = c.id)
      AND json_extract(a.details,'$.repository') = ?`);
  const byCommitmentAndState = db.prepare(`SELECT * FROM approvals
    WHERE json_extract(details,'$.commitmentId') = ? AND state = ? LIMIT 1`);
  const insertCommitment = db.prepare("INSERT OR IGNORE INTO commitments VALUES (?,1,'approved')");
  const transition = db.prepare('UPDATE commitments SET version = version + 1, status = ? WHERE id = ?');
  const events = db.prepare('SELECT version,status,evidence,occurred_at AS occurredAt FROM commitment_events WHERE commitment_id = ? ORDER BY version');
  const addEvent = db.prepare('INSERT INTO commitment_events VALUES (?, ?, ?, ?, ?)');
  const expectedKey = Buffer.from(hash(key),'hex');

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

  function appendEvent(id,version,status,evidence) {
    addEvent.run(id,version,status,JSON.stringify(evidence),new Date().toISOString());
  }

  atomic(() => {
    for (const {id,details} of legacy.all(repository)) {
      const {action} = JSON.parse(details);
      addIdentity.run(id,repository,taskKey(action),JSON.stringify(action));
    }
    db.exec('INSERT OR IGNORE INTO commitment_terms SELECT id,task FROM commitment_identities');
  });

  function matchCommitments(action) {
    const task = taskKey(action);
    const entries = listIdentities.all(repository).map(({action:json,...entry}) => ({...entry,action:JSON.parse(json)}));
    const terms = listTerms.all(repository);
    const history = terms.map(({id,task}) => ({id,items:[{kind:'action',title:task}]}));
    const related = new Set(relatedActions({title:task},history).map(({meeting}) => meeting.id));
    for (const term of terms) if (term.task === task) related.add(term.id);
    const matches = entries.filter(({id}) => related.has(id));
    const revision = hash(JSON.stringify(matches.map(({id,version}) => [id,version])));
    return {revision,candidates:matches.slice(0,8).map(({id,version,status,action:{quote,owner,due}}) =>
      ({id,version,status,quote,owner,due})),candidateCount:matches.length};
  }

  function authorize(req,res,next) {
    const supplied = req.get('X-Workspace-Key') || '';
    if (!timingSafeEqual(Buffer.from(hash(supplied),'hex'), expectedKey)) {
      return res.status(401).json({error:'A workspace operator key is required.'});
    }
    next();
  }

  function approve(req,res) {
    const {notes,quote,identity} = req.body || {};
    if (typeof notes !== 'string' || notes.length > 12000 || typeof quote !== 'string') {
      return res.status(400).json({error:'Supply the exact excerpt and its source notes.'});
    }
    const sourceHash = hash(notes);
    const outcome = traceGuard({notes,quote,integrity:sourceHash,repository,destination:repository,authorized:true,
      status:'approved',version:1,approvedVersion:1,approvalState:'approved',fresh:true});
    if (!outcome.allowed) return res.status(422).json({error:'TraceGuard blocked this evidence.',policy:outcome.checks});
    const verified = outcome.action;
    const fingerprint = hash(JSON.stringify([repository,sourceHash,verified.start,verified.end]));
    const now = Date.now();
    const details = {repository,sourceHash,approvedAt:new Date(now).toISOString(),
      expiresAt:new Date(now + approvalLifetime).toISOString(),action:verified,notes};
    const outcomeRow = atomic(() => {
      const existingLink = readExecutionLink.get(fingerprint);
      if (existingLink) return {row:byCommitmentAndState.get(existingLink.commitment_id,'executed'),linkedReceipt:true};
      const saved = readFingerprint.get(fingerprint);
      if (saved) {
        const existing = JSON.parse(saved.details);
        const commitment = readIdentity.get(existing.commitmentId || saved.fingerprint,repository);
        if (saved.receipt) return {row:saved};
        if (saved.state === 'revoked') return {error:'This source approval was revoked.'};
        if (!commitment) {
          // Approvals predating the original commitment table must be reviewed again on the current source.
          if (existing.commitmentId || saved.state !== 'approved') return {error:'The stored approval cannot be renewed.'};
        } else {
          if (commitment.status !== 'approved' || commitment.version !== (existing.version || 1)) {
            return {error:'This evidence belongs to an earlier or inactive version.'};
          }
          if (saved.state === 'approved' && (expired(existing) || !existing.commitmentId)) {
            refresh.run(randomUUID(),JSON.stringify({...details,commitmentId:commitment.id,version:commitment.version}),saved.id);
          }
          return {row:readFingerprint.get(fingerprint)};
        }
      }
      const choices = matchCommitments(verified);
      let current;
      if (identity?.intent === 'link') {
        if (typeof identity.id !== 'string' || !Number.isInteger(identity.version)) return {error:'Supply the reviewed commitment ID and version.'};
        current = readIdentity.get(identity.id,repository);
        if (!current || current.version !== identity.version) return {error:'The selected commitment changed. Review its latest version.'};
        const executed = byCommitmentAndState.get(current.id,'executed');
        if (executed) {
          if (!saved) addExecutionLink.run(fingerprint,current.id);
          return {row:executed,linkedReceipt:true};
        }
        if (!['approved','suspended','superseded'].includes(current.status) || byCommitmentAndState.get(current.id,'creating')) {
          return {error:'The selected commitment has an unresolved write or is closed.'};
        }
      } else if (choices.candidateCount && !(identity?.intent === 'distinct' && identity.revision === choices.revision)) {
        return {error:'Confirm whether this is an existing commitment or distinct work.',...choices};
      }
      const commitmentId = current?.id || randomUUID();
      const version = current ? current.version + 1 : 1;
      if (current) {
        transition.run('approved',commitmentId);
        updateIdentity.run(taskKey(verified),JSON.stringify(verified),commitmentId);
      } else {
        insertCommitment.run(commitmentId);
        addIdentity.run(commitmentId,repository,taskKey(verified),JSON.stringify(verified));
      }
      addTerm.run(commitmentId,taskKey(verified));
      appendEvent(commitmentId,version,'approved',{sourceHash,quote,start:verified.start,end:verified.end,
        ...(current ? {supersedes:current.version} : {})});
      const payload = JSON.stringify({...details,commitmentId,version});
      if (saved) refresh.run(randomUUID(),payload,saved.id);
      else insert.run(randomUUID(),fingerprint,payload,'approved');
      return {row:readFingerprint.get(fingerprint)};
    });
    const {row,linkedReceipt,...conflict} = outcomeRow;
    if (!row) return res.status(409).json(conflict);
    if (linkedReceipt) return res.json({id:row.id,state:row.state,commitmentId:JSON.parse(row.details).commitmentId,
      receipt:JSON.parse(row.receipt)});
    const {notes:privateNotes,...publicDetails} = JSON.parse(row.details);
    return res.json({id:row.id,state:row.state,...publicDetails,policy:outcome.checks});
  }

  function expired(details) {
    const end = Date.parse(details.expiresAt || '') || Date.parse(details.approvedAt || '') + approvalLifetime;
    return !(end > Date.now());
  }

  function revoke(req,res) {
    const row = read.get(req.params.id);
    if (!row || JSON.parse(row.details).repository !== repository) return res.status(404).json({error:'Approval was not found.'});
    if (!revokeApproval.run(req.params.id).changes) {
      return res.status(409).json({error:'Only a pending approval can be revoked.'});
    }
    return res.json({state:'revoked'});
  }

  function lifecycle(req,res) {
    const {status,notes,quote,version,confirmed} = req.body || {};
    if (typeof notes !== 'string' || notes.length > 12000 || typeof quote !== 'string' || quote.length > 500 ||
        !Number.isInteger(version) || confirmed !== true) {
      return res.status(400).json({error:'Confirm the current version and supply its source notes and exact status excerpt.'});
    }
    const result = atomic(() => {
      const row = readIdentity.get(req.params.id,repository);
      if (!row) return 404;
      if (row.version !== version || !['approved','suspended','executed'].includes(row.status) ||
          byCommitmentAndState.get(row.id,'creating')) return 409;
      const evidence = statusEvidence(status,notes,quote,JSON.parse(row.action));
      if (!evidence) return 422;
      transition.run(status,row.id);
      appendEvent(row.id,row.version + 1,status,evidence);
      return readCommitment.get(row.id);
    });
    if (result === 422) return res.status(422).json({error:'The exact excerpt must explicitly establish this status for the selected commitment.'});
    if (typeof result === 'number') return res.status(result).json({error:'The commitment was not found or its version or state changed.'});
    return res.json(result);
  }

  function timeline(req,res) {
    const commitment = readCommitment.get(req.params.id);
    if (!commitment || !readIdentity.get(req.params.id,repository)) {
      return res.status(404).json({error:'Commitment was not found.'});
    }
    return res.json({...commitment,events:events.all(commitment.id).map(({evidence,...event}) => ({...event,evidence:JSON.parse(evidence)}))});
  }

  const githubHeaders = {Authorization:'Bearer ' + token,Accept:'application/vnd.github+json','Content-Type':'application/json'};
  const issueEndpoint = 'https://api.github.com/repos/' + repository + '/issues';

  function issueContent(action,id) {
    const neutral = (value) => value.replaceAll('@','＠');
    const sourceBlock = action.quote.split(/\r?\n/).map((line) => '    ' + line).join('\n');
    return {title:neutral(action.title).slice(0,180),
      body:'Owner: ' + neutral(action.owner) + '\nDue: ' + neutral(action.due) +
        '\n\nSource evidence\n\n' + sourceBlock + '\n\nTracehandoff approval: ' + id};
  }

  function finish(row, details, number, checks, reconciled = false) {
    const {notes:privateNotes,executionPolicy,...publicDetails} = details;
    const receipt = {schemaVersion:2,id:row.id,...publicDetails,policy:checks,executedAt:new Date().toISOString(),
      issueUrl:'https://github.com/' + repository + '/issues/' + number,...(reconciled ? {reconciled:true} : {})};
    return atomic(() => {
      const current = read.get(row.id);
      if (current.receipt) return JSON.parse(current.receipt);
      if (current.state !== 'creating') throw new Error('Execution claim was lost.');
      record.run(JSON.stringify(receipt),row.id);
      transition.run('executed',details.commitmentId);
      appendEvent(details.commitmentId,details.version + 1,'executed',{issueUrl:receipt.issueUrl,approvalId:row.id});
      return receipt;
    });
  }

  async function reconcile(req,res) {
    const number = req.body?.number;
    if (!Number.isSafeInteger(number) || number < 1) return res.status(400).json({error:'Supply a GitHub issue number.'});
    const row = read.get(req.params.id);
    if (!row) return res.status(404).json({error:'Approval was not found.'});
    const details = JSON.parse(row.details);
    if (details.repository !== repository) return res.status(409).json({error:'The configured repository has changed.'});
    if (row.receipt) return res.json(JSON.parse(row.receipt));
    if (row.state !== 'creating' || !details.commitmentId || details.repository !== repository) {
      return res.status(409).json({error:'This approval does not have a reconcilable execution claim.'});
    }
    try {
      const response = await request(issueEndpoint + '/' + number,{
        method:'GET',headers:githubHeaders,signal:AbortSignal.timeout(12000),redirect:'error'});
      if (response.status !== 200) return res.status(422).json({error:'Could not read that issue in the configured repository.'});
      const issue = await response.json();
      const expected = issueContent(details.action,row.id);
      if (issue.number !== number || issue.pull_request || issue.title !== expected.title || issue.body !== expected.body) {
        return res.status(422).json({error:'The issue does not match the recorded request and approval marker.'});
      }
      return res.json(finish(row,details,number,details.executionPolicy || [],true));
    } catch {
      return res.status(502).json({error:'GitHub reconciliation failed. The existing claim is preserved.'});
    }
  }

  async function execute(req,res) {
    const row = read.get(req.params.id);
    if (!row) return res.status(404).json({error:'Approval was not found.'});
    const details = JSON.parse(row.details);
    if (details.repository !== repository) return res.status(409).json({error:'The configured repository has changed.'});
    if (row.receipt) return res.json(JSON.parse(row.receipt));
    if (row.state === 'revoked') return res.status(409).json({error:'This approval was revoked.'});
    if (row.state === 'approved' && expired(details)) {
      return res.status(410).json({error:'Approval expired. Review the commitment and approve it again.'});
    }
    if (typeof details.notes !== 'string') return res.status(409).json({error:'Review this legacy approval again before execution.'});
    const decision = atomic(() => {
      const current = readCommitment.get(details.commitmentId);
      const approval = read.get(row.id);
      const result = traceGuard({notes:details.notes,quote:details.action.quote,action:details.action,
        integrity:details.sourceHash,repository,destination:details.repository,authorized:true,
        status:current?.status,version:current?.version,approvedVersion:details.version,
        approvalState:approval?.state,fresh:!expired(details),claimed:approval?.state === 'creating'});
      if (result.allowed && !claim.run(JSON.stringify({...details,executionPolicy:result.checks}),row.id).changes) {
        throw new Error('Execution claim changed.');
      }
      return result;
    });
    if (!decision.allowed) return res.status(409).json({error:'TraceGuard blocked execution.',policy:decision.checks});
    const {action} = details;
    try {
      const response = await request(issueEndpoint,{
        method:'POST',signal:AbortSignal.timeout(12000),redirect:'error',
        headers:githubHeaders,body:JSON.stringify(issueContent(action,row.id))
      });
      if (response.status !== 201) throw new Error('GitHub declined the request');
      const issue = await response.json();
      if (!Number.isSafeInteger(issue.number) || issue.number < 1) throw new Error('Invalid issue response');
      return res.status(201).json(finish(row,details,issue.number,decision.checks));
    } catch {
      // A lost response can follow a successful create. Preserve the claim for manual reconciliation.
      return res.status(502).json({error:'Issue outcome could not be confirmed. Check GitHub for approval ' + row.id + ' before retrying.'});
    }
  }

  return {repository,authorize,approve,execute,revoke,lifecycle,timeline,reconcile};
}
