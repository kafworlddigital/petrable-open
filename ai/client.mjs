// The AI edition reuses the portable workspace, undo history and sandbox.
// Module loading is deferred until the visitor submits a brief.
import {applyPlan,modelName} from './plan.mjs';

const composer=$('composer');
const instant= composer.onsubmit;
const mode=$('mode');
const info=$('aiInfo');
const help=$('aiHelp');
let enabled=true, ready=false;
const initial = 'Describe your own site below. A small AI model will design the page and write its content here on your device.';
pages[0].reply=initial;
draw(0);
$('activity').replaceChildren();
const alternate=document.createElement('button');
alternate.id='alternate';
$('activity').append(alternate);
const sample='Build a surf school called Blue Fin in Portugal with sunset lessons and a kids camp';
$('exampleAI').onclick=()=>{
  promptBox.value=sample;
  promptBox.focus();
};
function sync(){
  info.hidden=!!running || !enabled;
  alternate.disabled=!!running;
  alternate.textContent=enabled?'Use instant':'Use AI';
  mode.textContent=enabled?'Browser AI':'Instant build';
  mode.title=enabled?'About the on-device language model':'About Instant build';
  help.textContent=ready?'AI ready on this device':'First AI build loads about 247 MB';
  $('exampleAI').hidden=!creating && !pages[index].html.includes('class="vinyl"');
  if(enabled) {
    $('sale').hidden=true;
    $('examples').hidden=true;
    $('polish').hidden=true;
    if(!running) promptBox.placeholder=creating || pages[index].html.includes('class="vinyl"')?'Describe a website for AI…':'Ask for a change…';
  }
}
mode.onclick=()=>note(enabled ?
  'LFM2.5 runs on this device. The model loads from Hugging Face on first use. Your prompt stays here. Use Wi-Fi if data is limited.' :
  'Instant build uses built-in text and layouts without generating AI content.');
alternate.onclick=()=>{
  if(running) return;
  enabled=!enabled;
  pages[0].reply=enabled?initial:'Instant build uses built-in layouts and sample copy. Type an idea or try the £19 edit.';
  // Preserve any code buffer and preview state when switching.
  if(index===0) $('thread').querySelector('.reply').textContent=pages[0].reply;
  buttons();
  promptBox.placeholder=placeholder();
  sync();
  note(enabled?'Your next brief will use the browser model.':'Instant build selected. No model needed.');
  promptBox.focus();
};
const observer=new MutationObserver(sync);
// The portable buttons all pass through buttons() on state transitions.
observer.observe($('submit'),{attributes:true,attributeFilter:['aria-label']});
sync();

composer.onsubmit=async event=>{
  event.preventDefault();
  if(running) return running.abort();
  if(!enabled) return instant.call(composer,event);
  const request=promptBox.value.trim();
  if(!request) return promptBox.focus();
  const current=pages[index].html;
  if($('source').value!==current) return note('Apply your code changes first.',true);
  const sampleOpen=current.includes('class="vinyl"');
  const fresh=creating || Brief.startsSite(request,sampleOpen);
  if(!fresh && sampleOpen) return instant.call(composer,event);
  const previous=fresh?null:Instant.read(current);
  if(!fresh && !previous) return note('This page contains manual edits. Continue in Code or choose New site.',true);
  if(!fresh) {
    const simple=Instant.edit(current,request);
    const copyRequest=/\b(?:rewrite|reword|tone|friendlier|playful|bolder|more professional|punchier|shorter|warmer|sound|copywriting)\b/i.test(request);
    if(simple && !copyRequest) return save(simple,request,'Applied this edit directly. Your other content stays in place.');
    if(/\b(?:payment|checkout|stripe|database|backend|api key|publish|login|log in|authentication)\b/i.test(request)) {
      return note('This builder makes standalone pages. It can’t connect a live service. Your page is unchanged.',true);
    }
  }
  const control=running=new AbortController();
  let timedOut=false;
  const timeout=setTimeout(()=>{timedOut=true;control.abort()},180000);
  const start=performance.now();
  let stage='Preparing AI';
  const seconds=()=>Math.floor((performance.now()-start)/1000);
  const report=()=>note(stage+' · '+seconds()+'s · Press stop to cancel');
  const timer=setInterval(report,500);
  const progress=label=>{stage=label;report()};
  buttons();sync();report();
  try {
    const {generate}=await import('./engine.mjs');
    control.signal.throwIfAborted();
    const {plan,tokens}=await generate(request,previous,control.signal,progress);
    ready=true;
    control.signal.throwIfAborted();
    const result=applyPlan(Instant,request,fresh?null:current,plan,Brief.category(request));
    if(!result || result===current) throw Error('No usable change');
    const reply=(fresh?'Generated your draft':'Rewrote the headline and introduction')+' with '+modelName+' on this device in '+seconds()+'s. Review the details before sharing.';
    save(result,request,reply,fresh);
    if(tokens) $('thread').lastElementChild.dataset.generatedTokens=String(tokens);
  } catch {
    if(control.signal.aborted && !timedOut) note('Stopped. Your last page and prompt are safe.');
    else note((timedOut?'AI timed out. ':stage.includes('model')?'The model could not load. ':'AI couldn’t complete that draft. ')+'Try again or choose Use instant for a built-in layout. Your prompt is still here.',true);
  } finally {
    clearTimeout(timeout);
    clearInterval(timer);
    running=null;
    buttons();sync();
  }
};
