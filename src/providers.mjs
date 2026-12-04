// @ts-check
import {Ollama} from 'ollama';
import {setTimeout as delay} from 'node:timers/promises';

export const challengerModelIds = (env = process.env) => [
  env.GEMINI_MODEL || 'gemini-3.5-flash-lite', env.CHALLENGER_MODEL_B || 'gemini-3.8-flash',
];

// Model providers. Each returns {name, label, generate({system,user,schema})}
// and generate resolves to parsed JSON. The agent validates that JSON itself.
const transientStatus = new Set([408,429,500,502,503,504]);

function failureKind(error) {
  if (['AbortError','TimeoutError'].includes(error?.name)) return 'timeout';
  if (transientStatus.has(error?.status)) return 'http-' + error.status;
  if (['ECONNRESET','ETIMEDOUT','EAI_AGAIN','UND_ERR_CONNECT_TIMEOUT'].includes(error?.cause?.code)) return 'network';
  return error instanceof SyntaxError ? 'invalid-json' : 'provider-error';
}

// Gemini accepts a subset of JSON Schema, so send a plain shape and let the
// agent enforce the strict schema with Ajv afterwards.
function plain(schema) {
  if (Array.isArray(schema)) return schema.map(plain);
  if (!schema || typeof schema !== 'object') return schema;
  const out = {};
  for (const [key,value] of Object.entries(schema)) {
    if (['additionalProperties','minLength','maxLength','maxItems','minimum','maximum'].includes(key)) continue;
    out[key] = key === 'required' || key === 'enum' ? value : plain(value);
  }
  return out;
}

/** @param {{model?: string, client?: Pick<import('@google/genai').GoogleGenAI,'models'>, wait?: (ms: number) => Promise<unknown>, proposalTimeouts?: number[]}} [options] */
export async function geminiModel({model = 'gemini-3.8-flash', client, wait = delay,
  proposalTimeouts = [18000,12000]} = {}) {
  if (!client) {
    const {GoogleGenAI} = await import('@google/genai');
    client = new GoogleGenAI({});
  }
  return {name:model,label:'Gemini',async generate({system,user,schema,retry = true,observe,timeoutMs = 10000,signal: requestSignal = undefined}) {
    const timeouts = retry ? proposalTimeouts : [timeoutMs];
    for (const [index,timeout] of timeouts.entries()) {
      const started = performance.now();
      const signal = requestSignal ?? AbortSignal.timeout(timeout);
      try {
        const response = await client.models.generateContent({model,contents:user,config:{
          systemInstruction:system,temperature:0,responseMimeType:'application/json',
          responseJsonSchema:plain(schema),abortSignal:signal,
          httpOptions:{timeout,retryOptions:{attempts:1}}}});
        const parsed = JSON.parse(response.text);
        observe?.({
          attempt:index + 1,outcome:'ok',ms:Math.round(performance.now() - started),
          inputTokens:response.usageMetadata?.promptTokenCount,
          outputTokens:response.usageMetadata?.candidatesTokenCount === undefined
            ? undefined
            : response.usageMetadata.candidatesTokenCount + (response.usageMetadata.thoughtsTokenCount ?? 0),
        });
        return parsed;
      } catch (error) {
        const outcome = signal.aborted ? 'timeout' : failureKind(error);
        observe?.({attempt:index + 1,outcome,ms:Math.round(performance.now() - started)});
        if (index + 1 === timeouts.length || !['timeout','network'].includes(outcome) && !outcome.startsWith('http-')) throw error;
      }
      await wait(350 + Math.random() * 450);
    }
  }};
}

export function ollamaModel({model, host, request = fetch}) {
  const client = new Ollama({host,fetch:(url,options) => request(new URL(url),{...options,signal:AbortSignal.timeout(45000)})});
  return {name:model,label:'Ollama',async generate({system,user,schema}) {
    const response = await client.chat({model,stream:false,format:schema,options:{temperature:0},
      messages:[{role:'system',content:system},{role:'user',content:user}]});
    return JSON.parse(response.message.content);
  }};
}

// Gemini is selected by Google Cloud credentials or an API key in the environment.
export function geminiConfigured(env = process.env) {
  return Boolean(env.GEMINI_API_KEY || env.GOOGLE_API_KEY ||
    ((env.GOOGLE_GENAI_USE_ENTERPRISE === 'true' || env.GOOGLE_GENAI_USE_VERTEXAI === 'true') && env.GOOGLE_CLOUD_PROJECT));
}
