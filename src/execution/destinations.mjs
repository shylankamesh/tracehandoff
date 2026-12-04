// @ts-check
import { createHmac } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { sourceHash } from '../traceguard.mjs';

/** @typedef {{id:string, kind:'github'|'webhook', label:string, create:(id:string,action:any)=>Promise<string>, find:(id:string,action:any,number?:number)=>Promise<string|null>}} Destination */

/** @returns {Destination} */
export function githubDestination(repository, token, sandbox, request) {
  const endpoint = 'https://api.github.com/repos/' + repository + '/issues';
  const headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' };
  const issueUrl = (number) => 'https://github.com/' + repository + '/issues/' + number;

  function content(action, id) {
    const neutral = (value) => value.replaceAll('@', '＠');
    return {
      title: ((sandbox ? '[TraceHandoff judge sandbox] ' : '') + neutral(action.title)).slice(0, 180),
      body: 'Owner: ' + neutral(action.owner) + '\nDue: ' + neutral(action.due) +
        '\n\nSource evidence\n\n' + action.quote.split(/\r?\n/).map((line) => '    ' + line).join('\n') +
        '\n\nTracehandoff approval: ' + id +
        (sandbox ? '\n\nPublic audit receipt: ' + sandbox.origin + '/api/execution/receipt/' + id : ''),
    };
  }
  return {
    id: repository, kind: 'github', label: repository,
    async create(id, action) {
      const response = await request(endpoint, {
        method: 'POST', signal: AbortSignal.timeout(12000), redirect: 'error', headers,
        body: JSON.stringify(content(action, id)),
      });
      if (response.status !== 201) throw new Error('GitHub declined the request');
      const issue = await response.json();
      if (!Number.isSafeInteger(issue.number) || issue.number < 1) throw new Error('Invalid issue response');
      return issueUrl(issue.number);
    },
    async find(id, action, number) {
      const response = await request(endpoint + '/' + number, {
        method: 'GET', signal: AbortSignal.timeout(12000), redirect: 'error', headers,
      });
      if (response.status !== 200) return null;
      const issue = await response.json();
      const expected = content(action, id);
      return issue.number === number && !issue.pull_request && issue.title === expected.title && issue.body === expected.body
        ? issueUrl(number) : null;
    },
  };
}

/** @param {string} endpoint @param {string} secret @param {typeof fetch} request @returns {Destination | null} */
export function webhookDestination(endpoint, secret, request) {
  let url;
  try { url = new URL(endpoint); } catch { return null; }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || secret?.length < 32 || !secret) return null;

  async function call(method, id, bytes) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signed = [timestamp, method, url.pathname, id, bytes].join('\n');
    const signature = createHmac('sha256', secret).update(signed).digest('hex');
    return request(url.href, {
      method, redirect: 'error', signal: AbortSignal.timeout(4500),
      headers: {
        'Content-Type': 'application/json', 'Idempotency-Key': id,
        'X-TraceHandoff-Timestamp': timestamp, 'X-TraceHandoff-Signature': 'sha256=' + signature,
      },
      ...(method === 'POST' ? { body: bytes } : {}),
    });
  }

  async function readReceipt(response, id) {
    const receipt = await response.json();
    const link = new URL(receipt.url);
    if (response.headers.get('Idempotency-Key') !== id || receipt.id !== id ||
      link.origin !== url.origin || link.username || link.password) throw new Error('Invalid webhook receipt');
    return link.href;
  }

  return {
    id: 'webhook:' + sourceHash(url.href), kind: 'webhook', label: url.origin,
    async create(id, { title, owner, due, quote }) {
      const bytes = JSON.stringify({ id, title, owner, due, quote });
      for (let attempt = 0; attempt < 2; attempt++) {
        let response;
        try { response = await call('POST', id, bytes); } catch (error) {
          if (attempt === 1) throw error;
        }
        if (response && [200, 201].includes(response.status)) return readReceipt(response, id);
        if (response && response.status !== 429 && response.status < 500) break;
        if (attempt === 0) await pause(250);
      }
      throw new Error('Webhook delivery could not be confirmed.');
    },
    async find(id) {
      // GET consults the receiver's idempotency store and cannot request a write.
      const response = await call('GET', id, '');
      return response.status === 200 ? readReceipt(response, id) : null;
    },
  };
}
