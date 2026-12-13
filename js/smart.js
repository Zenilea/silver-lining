import { validLabel, validReply } from './smart-guard.js';

export const MODELS = {
  better: { label: 'Better', mb: 710, f16: 'Llama-3.2-1B-Instruct-q4f16_1-MLC', f32: 'Llama-3.2-1B-Instruct-q4f32_1-MLC' },
};

let webllm = null;
let engine = null;
let lifecycle = 0;
let deleteThrough = 0;
let activeCall = null;
let pendingLoad = null;
const modelIds = Object.values(MODELS).flatMap(({ f16, f32 }) => [f16, f32]);

export async function isSupported() {
  try { return Boolean(globalThis.navigator?.gpu && await navigator.gpu.requestAdapter()); }
  catch { return false; }
}

async function deleteCached(id) {
  if (typeof webllm?.deleteModelAllInfoInCache !== 'function') return false;
  try {
    await webllm.deleteModelAllInfoInCache(id);
    // WebLLM 0.2.89 leaves the tensor manifest after removing the weight shards.
    const modelURL = webllm.prebuiltAppConfig.model_list.find((entry) => entry.model_id === id)?.model;
    if (globalThis.caches && modelURL && await caches.has('webllm/model')) {
      const cache = await caches.open('webllm/model');
      for (const request of await cache.keys()) {
        if (request.url.startsWith(modelURL.replace(/\/$/, '') + '/')
          && new URL(request.url).pathname.endsWith('/tensor-cache.json')) await cache.delete(request);
      }
    }
    return true;
  }
  catch { return false; }
}

export function load(onProgress = () => {}) {
  if (pendingLoad) return Promise.reject(new Error('The previous model load is still finishing.'));
  const pending = loadModel(onProgress);
  pendingLoad = pending;
  const settled = () => { if (pendingLoad === pending) pendingLoad = null; };
  pending.then(settled, settled);
  return pending;
}

async function loadModel(onProgress) {
  const ticket = ++lifecycle;
  const model = MODELS.better;
  const adapter = await globalThis.navigator?.gpu?.requestAdapter();
  if (!adapter) throw new Error('WebGPU is unavailable.');
  if (ticket !== lifecycle) throw new Error('Model loading was canceled.');
  const modelId = adapter.features.has('shader-f16') ? model.f16 : model.f32;
  let loaded = null;
  try {
    // No external library or model is requested until load is explicitly called.
    webllm ??= await import('https://esm.run/@mlc-ai/web-llm@0.2.89');
    if (ticket !== lifecycle) throw new Error('Model loading was canceled.');
    if (!webllm.prebuiltAppConfig.model_list.some((entry) => entry.model_id === modelId)) {
      throw new Error('This model is unavailable.');
    }
    loaded = await webllm.CreateMLCEngine(modelId, {
      initProgressCallback: (progress) => { if (ticket === lifecycle) onProgress(progress); },
    });
    if (ticket !== lifecycle) throw new Error('Model loading was canceled.');
    onProgress({ progress: 1, text: 'Getting ready...' });
    await loaded.chat.completions.create({
      messages: [{ role: 'user', content: 'Hello.' }], temperature: 0, max_tokens: 1,
    });
    if (ticket !== lifecycle) throw new Error('Model loading was canceled.');
    engine = loaded;
  } catch (error) {
    try { await loaded?.unload(); } catch { /* Best effort after a failed or canceled warm-up. */ }
    if (ticket === lifecycle || (ticket <= deleteThrough && lifecycle === deleteThrough)) await deleteCached(modelId);
    throw error;
  }
}

// One inference at a time. Other requests immediately use the normal chat path.
async function infer(task) {
  if (!engine || activeCall) return null;
  const current = engine;
  const ticket = lifecycle;
  const deadline = Date.now() + 20000;
  let cancel;
  let timer;
  const stopped = new Promise((resolve) => { cancel = () => resolve(null); });
  const call = { cancel };
  activeCall = call;
  const expired = () => Date.now() >= deadline || ticket !== lifecycle;
  const work = (async () => {
    try { return await task(current, expired); }
    catch { return null; }
    finally { if (activeCall === call) activeCall = null; }
  })();
  const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(null), 20000); });
  const result = await Promise.race([work, stopped, timeout]);
  clearTimeout(timer);
  return ticket === lifecycle ? result : null;
}

export function parseRequest(text) {
  return infer(async (current, expired) => {
    const examples = [
      ['we only have ten minutes before lunch', 'short'],
      ['he keeps getting up and walking around', 'restless'],
      ['the weather is awful', 'indoor'],
      ['she is tearful and needs to settle', 'calm'],
      ['it is a beautiful day', 'outdoor'],
      ['what do you suggest', 'none'],
      ['she used to love knitting', 'none'],
      ['he will not sit still', 'restless'],
      ['she is worn out tonight', 'calm'],
    ];
    const request = {
      messages: [
        { role: 'system', content: 'Pick the ONE label that best fits what the caregiver needs right now. Labels: short (little time), restless (pacing, fidgeting, bored, agitated, full of energy), calm (upset, anxious, tired, wants quiet), outdoor (wants to go outside, nice weather), indoor (bad weather, must stay in), none (anything else). Answer with JSON only.' },
        ...examples.flatMap(([content, label]) => [
          { role: 'user', content }, { role: 'assistant', content: JSON.stringify({ label }) },
        ]),
        { role: 'user', content: text },
      ],
      temperature: 0,
      max_tokens: 12,
    };
    const schema = JSON.stringify({ type: 'object', properties: { label: {
      type: 'string', enum: ['short', 'restless', 'calm', 'outdoor', 'indoor', 'none'],
    } }, required: ['label'], additionalProperties: false });
    let response;
    try { response = await current.chat.completions.create({ ...request, response_format: { type: 'json_object', schema } }); }
    catch {
      if (expired()) return null;
      response = await current.chat.completions.create({ ...request, response_format: { type: 'json_object' } });
    }
    const label = validLabel(JSON.parse(response.choices?.[0]?.message?.content ?? 'null'));
    return label === null ? null : label ? [label] : [];
  });
}

export function reply(profile, picks, text) {
  return infer(async (current, expired) => {
    const clean = (value, limit) => String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').slice(0, limit);
    const titles = picks.map(({ activity }) => activity.title);
    const messages = [
      { role: 'system', content: "You are Silver Lining, a warm helper speaking to a family caregiver. The person being cared for is an older adult living with Alzheimer's; the caregiver is a relative. Reply in one or two short sentences. First respond kindly to what the caregiver said, then point to the listed ideas by name. Use the person's name. Never use he, she, his, her, or him. Never give medical advice." },
      { role: 'user', content: 'Person: Maria. Ideas: Stir and mix together; Fold towels. Caregiver says: she keeps asking for her mother' },
      { role: 'assistant', content: 'That sounds hard, and Maria may need comfort right now. Stirring a recipe together or folding towels can offer a calm, familiar moment.' },
      { role: 'user', content: 'Person: James. Ideas: Tend the houseplants; Photo album time. Caregiver says: we are stuck inside all day' },
      { role: 'assistant', content: 'A long day indoors can feel slow. Tending the houseplants or looking through a photo album could give James something pleasant to do.' },
      { role: 'user', content: 'Person: Ann. Ideas: Music through the day; Gentle seated stretches. Caregiver says: thank you' },
      { role: 'assistant', content: "You're welcome. Music or a few gentle stretches are there whenever you and Ann want them." },
      { role: 'user', content: 'Person: ' + clean(profile.name, 60) + '. Ideas: ' + titles.join('; ')
        + '. Caregiver says: ' + clean(text, 200) },
    ];
    for (const temperature of [0.2, 0.5]) {
      if (expired()) return null;
      const response = await current.chat.completions.create({ messages, temperature, max_tokens: 70 });
      const result = validReply(response.choices?.[0]?.message?.content, profile.name, titles);
      if (result) return result;
    }
    return null;
  });
}

// Turning off releases memory; the default also removes this app's model files.
export async function unload(removeCached = true) {
  const ticket = ++lifecycle;
  const settling = pendingLoad;
  if (removeCached) deleteThrough = lifecycle;
  activeCall?.cancel();
  activeCall = null;
  const previous = engine;
  engine = null;
  try { await previous?.unload(); } catch { /* Releasing GPU memory is best effort. */ }
  try { await settling; } catch { /* A canceled or failed load still needs cache cleanup. */ }
  if (!removeCached) return true;
  if (ticket !== lifecycle) return false;
  if (webllm) await Promise.all(modelIds.map(deleteCached));
  if (ticket !== lifecycle) return false;
  return clearModelCaches();
}

async function clearModelCaches() {
  try {
    const storage = globalThis.caches;
    if (!storage) return true;
    const names = (await storage.keys()).filter((name) => name.startsWith('webllm/'));
    await Promise.allSettled(names.map((name) => storage.delete(name)));
    return !(await storage.keys()).some((name) => name.startsWith('webllm/'));
  } catch { return false; }
}
