import {Wllama} from './wllama.js';
import {taskFor,parsePlan} from './plan.mjs';

const revision='657e078c94084481950a2d555a941481f715536b';
const url='https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/resolve/'+revision+'/LFM2.5-350M-Q4_K_M.gguf';
const integrity='sha256-fm9yZDyq/JpoJWaGY4xNeRbyzsdtHfR41MPdzZWmrtQ=';
const bytes=229312224;
let loaded;
const asset=name=>new URL(name,import.meta.url).href;

async function weights(signal,progress) {
  let store;
  const key=asset(revision+'.gguf');
  try {
    store=await caches.open('petrable-browser-weights-v1');
    const previous=await store.match(key);
    if(previous) {
      progress('Reading the saved model');
      const blob=await previous.blob();
      if(blob.size===bytes) return blob;
    }
  } catch { /* Private browsing may disallow storage. */ }
  signal.throwIfAborted();
  progress('Loading 229 MB of model data');
  const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',integrity});
  if(!response.ok) throw Error('Model not available');
  const blob=await response.blob();
  if(blob.size!==bytes) throw Error('Model download incomplete');
  signal.throwIfAborted();
  try { await store?.put(key,new Response(blob)); } catch { /* Continue in memory. */ }
  return blob;
}

async function open(signal,progress) {
  if(loaded) return loaded;
  const blob=await weights(signal,progress);
  signal.throwIfAborted();
  progress('Starting the model');
  const engine=new Wllama({default:asset('wllama.wasm')},{suppressNativeLog:true});
  engine.setCompat({wasm:asset('compat.wasm')});
  try {
    await engine.loadModel([blob],{n_ctx:2048,n_batch:128,n_ubatch:128,n_threads:1,n_gpu_layers:0});
    signal.throwIfAborted();
    loaded=engine;
    return engine;
  } catch(error) {
    await engine.exit().catch(()=>{});
    throw error;
  }
}

export async function generate(request,previous,signal,progress) {
  const engine=await open(signal,progress);
  signal.throwIfAborted();
  progress(previous?'Rewriting your page':'Designing your website');
  const answer=await engine.createChatCompletion({...taskFor(request,previous),abortSignal:signal});
  signal.throwIfAborted();
  const plan=parsePlan(answer,previous);
  return {plan,tokens:answer.usage?.completion_tokens};
}
