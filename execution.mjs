import {createHash, randomUUID, timingSafeEqual} from 'node:crypto';
import {verify} from './verify.mjs';
import {extractLocally} from './local-extract.mjs';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const approvalLifetime = 30 * 60 * 1000;

export async function configureExecution(env, request = fetch) {
  const {ISSUE_REPOSITORY:repository, ISSUE_TOKEN:token, WORKSPACE_KEY:key, EXECUTION_DB:path} = env;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository || '') || !token || !key || key.length < 24 || !path) return null;
  const {DatabaseSync} = await import('node:sqlite');
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE IF NOT EXISTS approvals (
    id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL UNIQUE, details TEXT NOT NULL,
    state TEXT NOT NULL, receipt TEXT
  )`);
  const read = db.prepare('SELECT * FROM approvals WHERE id = ?');
  const insert = db.prepare('INSERT OR IGNORE INTO approvals VALUES (?, ?, ?, ?, NULL)');
  const readFingerprint = db.prepare('SELECT * FROM approvals WHERE fingerprint = ?');
  const claim = db.prepare("UPDATE approvals SET state = 'creating' WHERE id = ? AND state = 'approved'");
  const revokeApproval = db.prepare("UPDATE approvals SET state = 'revoked' WHERE id = ? AND state = 'approved'");
  const refresh = db.prepare("UPDATE approvals SET id = ?, details = ? WHERE id = ? AND state = 'approved'");
  const record = db.prepare("UPDATE approvals SET state = 'executed', receipt = ? WHERE id = ?");
  const expectedKey = Buffer.from(hash(key),'hex');

  function authorize(req,res,next) {
    const supplied = req.get('X-Workspace-Key') || '';
    if (!timingSafeEqual(Buffer.from(hash(supplied),'hex'), expectedKey)) {
      return res.status(401).json({error:'A workspace operator key is required.'});
    }
    next();
  }

  function approve(req,res) {
    const {notes,quote} = req.body || {};
    if (typeof notes !== 'string' || notes.length > 12000 || typeof quote !== 'string') {
      return res.status(400).json({error:'Supply the exact excerpt and its source notes.'});
    }
    const action = extractLocally(notes).items.find((item) => item.kind === 'action' &&
      item.quote === quote && item.origin !== 'Classifier suggestion');
    const verified = action && verify(notes,[action]).accepted[0];
    if (!verified?.owner || !verified.due || !verified.title || verified.verification.occurrence) {
      return res.status(422).json({error:'Issue creation needs an explicit action, owner, and deadline in one unique excerpt.'});
    }
    const sourceHash = hash(notes);
    const fingerprint = hash(JSON.stringify([repository,sourceHash,verified.start,verified.end]));
    const now = Date.now();
    const details = {repository,sourceHash,approvedAt:new Date(now).toISOString(),
      expiresAt:new Date(now + approvalLifetime).toISOString(),action:verified};
    insert.run(randomUUID(),fingerprint,JSON.stringify(details),'approved');
    let row = readFingerprint.get(fingerprint);
    if (row.state === 'revoked') return res.status(409).json({error:'This source approval was revoked.'});
    if (row.state === 'approved' && expired(JSON.parse(row.details))) {
      refresh.run(randomUUID(),JSON.stringify(details),row.id);
      row = readFingerprint.get(fingerprint);
    }
    return res.json({id:row.id,state:row.state,...JSON.parse(row.details)});
  }

  function expired(details) {
    const end = Date.parse(details.expiresAt || '') || Date.parse(details.approvedAt || '') + approvalLifetime;
    return !(end > Date.now());
  }

  function revoke(req,res) {
    if (!read.get(req.params.id)) return res.status(404).json({error:'Approval was not found.'});
    if (!revokeApproval.run(req.params.id).changes) {
      return res.status(409).json({error:'Only a pending approval can be revoked.'});
    }
    return res.json({state:'revoked'});
  }

  async function execute(req,res) {
    const row = read.get(req.params.id);
    if (!row) return res.status(404).json({error:'Approval was not found.'});
    if (row.receipt) return res.json(JSON.parse(row.receipt));
    const details = JSON.parse(row.details);
    if (details.repository !== repository) return res.status(409).json({error:'The configured repository has changed.'});
    if (row.state === 'revoked') return res.status(409).json({error:'This approval was revoked.'});
    if (row.state === 'approved' && expired(details)) {
      return res.status(410).json({error:'Approval expired. Review the commitment and approve it again.'});
    }
    if (!claim.run(row.id).changes) {
      return res.status(409).json({error:'This approval is already in progress or requires reconciliation in GitHub.'});
    }
    const {action} = details;
    // Render the source as a fenced block and neutralize mentions in generated issue fields.
    const neutral = (value) => value.replaceAll('@','＠');
    const sourceBlock = action.quote.split(/\r?\n/).map((line) => '    ' + line).join('\n');
    try {
      const response = await request('https://api.github.com/repos/' + repository + '/issues',{
        method:'POST',signal:AbortSignal.timeout(12000),
        headers:{Authorization:'Bearer ' + token,Accept:'application/vnd.github+json','Content-Type':'application/json'},
        body:JSON.stringify({title:neutral(action.title).slice(0,180),
          body:'Owner: ' + neutral(action.owner) + '\nDue: ' + neutral(action.due) +
            '\n\nSource evidence\n\n' + sourceBlock + '\n\nTracehandoff approval: ' + row.id})
      });
      if (response.status !== 201) throw new Error('GitHub declined the request');
      const issue = await response.json();
      if (!Number.isSafeInteger(issue.number) || issue.number < 1) throw new Error('Invalid issue response');
      const receipt = {schemaVersion:1,id:row.id,...details,executedAt:new Date().toISOString(),
        issueUrl:'https://github.com/' + repository + '/issues/' + issue.number};
      record.run(JSON.stringify(receipt),row.id);
      return res.status(201).json(receipt);
    } catch {
      // A lost response can follow a successful create. Preserve the claim for manual reconciliation.
      return res.status(502).json({error:'Issue outcome could not be confirmed. Check GitHub for approval ' + row.id + ' before retrying.'});
    }
  }

  return {repository,authorize,approve,execute,revoke};
}
