import {Ollama} from 'ollama';

// Model providers. Each returns {name, label, generate({system,user,schema})}
// and generate resolves to parsed JSON. The agent validates that JSON itself.
const timeout = 30000;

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

export async function geminiModel({model = 'gemini-3.8-flash', client} = {}) {
  if (!client) {
    const {GoogleGenAI} = await import('@google/genai');
    client = new GoogleGenAI({});
  }
  return {name:model,label:'Gemini',async generate({system,user,schema}) {
    const response = await client.models.generateContent({model,contents:user,config:{
      systemInstruction:system,temperature:0,responseMimeType:'application/json',
      responseJsonSchema:plain(schema),abortSignal:AbortSignal.timeout(timeout)}});
    return JSON.parse(response.text);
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
