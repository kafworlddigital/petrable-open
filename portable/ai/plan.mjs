// The model generates editorial decisions and content. Its output is data.
// Only the renderer can add executable code, links or styles to a page.
export const modelName = 'LFM2.5 350M';
const text = maxLength=>({type:'string',minLength:1,maxLength});
const layout = {type:'string',enum:['editorial','poster','cards']};
const fields = {
  headline:text(78),
  description:text(190),
  section:text(44),
  items:{type:'array',items:text(52),minItems:3,maxItems:3},
  layout
};
const object = properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});

export function taskFor(request,previous) {
  const rewrite = !!previous;
  const schema = object(rewrite ? {headline:fields.headline,description:fields.description} : fields);
  const system = rewrite ?
    'You are a copywriter. Write a NEW headline and one new sentence in English following the direction below. Return JSON only.' :
    'You are a creative copywriter and website designer. Respond with a JSON object in English. Write concise, vivid copy for a website visitor. Never invent statistics, addresses, reviews or dates.';
  const input = rewrite ?
    'Website: '+previous.name+' — '+previous.description.slice(0,125)+'\nDirection: '+request+'\nWrite two fields: headline (4 words) and description (15 words).' :
    'Brief: '+request+'\nWrite a short slogan as headline. In description invite me to visit in one sentence. Give a section title and list 3 different products, activities or services as items. Pick a layout.';
  return {messages:[{role:'system',content:system},{role:'user',content:input}],
    temperature:0.54,top_p:.9,max_tokens:rewrite?170:235,
    response_format:{type:'json_schema',json_schema:{name:'homepage',schema,strict:true}}};
}

function copy(s,limit) {
  if(typeof s!=='string' || !s.trim() || /[<>]|https?:\/\/|[\u0000-\u0008]/i.test(s)) throw Error('Invalid text');
  const value=s.trim().replace(/_+/g,' ').replace(/^(?:[.,:;·•*–—-]+\s*|\d{1,2}[.)]\s+)/,'').replace(/\s+/g,' ').slice(0,limit);
  if(!value) throw Error('Empty copy');
  return value;
}
function cleanPhrase(s,limit) {
  const phrase=copy(s,limit);
  const first=phrase.match(/^.{20,}?[.!?](?=\s|$)/)?.[0];
  if(first && limit>100) return first;
  if (phrase.length>=limit-1) return phrase.replace(/\s+\S*$/,'').replace(/[,:; -]+$/,'');
  return phrase;
}
export function parsePlan(answer,previous) {
  const choice=answer?.choices?.[0];
  if(choice?.finish_reason!=='stop') throw Error('Incomplete generation');
  const data=JSON.parse(choice.message.content);
  const plan={headline:cleanPhrase(data.headline,78),description:cleanPhrase(data.description,190)};
  if(previous) return plan;
  if(!Array.isArray(data.items)||data.items.length!==3||!layout.enum.includes(data.layout)) throw Error('Invalid page plan');
  plan.section=cleanPhrase(data.section,44);
  plan.items=data.items.map(s=>({title:cleanPhrase(s,52),description:''}));
  plan.layout=data.layout;
  return plan;
}

export function applyPlan(renderer,brief,original,plan,category) {
  const context=brief+' '+(original?JSON.stringify(renderer.read(original)):'');
  const clean=s=>s.replace(/\b(?:in |since |for )?(?:19|20)\d\d\b/gi,(match)=>context.includes(match.slice(-4))?match:'')
    .replace(/\s+([.,!])/g,'$1').replace(/\s+/g,' ').trim();
  const headline=clean(plan.headline).replace(/^(?:create|build|design|make) (?:a |an |me a )?/i,'');
  let description=clean(plan.description).replace(/^(?:established|founded|opened)\s*,?\s+/i,'');
  if(!headline || !description) throw Error('Incomplete copy');
  description=description[0].toUpperCase()+description.slice(1);
  if(!/[.!?…]$/.test(description)) description+='.';
  if(original) {
    // Merge explicit style or section changes with the AI's rewritten text.
    const edited=renderer.edit(original,brief) || original;
    return renderer.update(edited,{headline,description});
  }
  // Keep names, prices, locations and controls extracted from the brief.
  const base=renderer.build(brief,category ? {category}:{});
  const site=renderer.read(base);
  if(!plan.items) return renderer.update(base,{headline,description});
  const changes={...plan,headline,description};
  const titles=plan.items.map(item=>clean(item.title));
  const valid=titles.every(title=>title && !/^(?:item|product|service|section)\s*\d+$/i.test(title)) &&
    new Set(titles.map(t=>t.toLowerCase())).size===titles.length;
  if(/\b(?:headline|heading)\s*(?:[:"“]|that says|to |is )/i.test(brief)) delete changes.headline;
  if(/\b(?:description|tagline|subheading)\s*(?:[:"“]|that says|to |is )/i.test(brief)) delete changes.description;
  if(!valid || (brief.match(/[£$€]\s*\d/g)||[]).length>=2) {
    delete changes.items;
    delete changes.section;
  } else {
    changes.items=titles.map((s,i)=>({title:s[0].toUpperCase()+s.slice(1),description:'',price:site.items[i]?.price||0}));
  }
  if(site.food || plan.section.length>32 || /^section\s*\d*$/i.test(plan.section) || titles.includes(plan.section) ||
     plan.section===site.name || /\d+ different products/i.test(plan.section)) changes.section=site.section;
  if(/\b(?:card grid|cards)\b/i.test(brief)) changes.layout='cards';
  if(/\bposter\b/i.test(brief)) changes.layout='poster';
  return renderer.update(base,changes);
}

// A small model can run out of tokens or produce an invalid item list.
// A single shorter model call can still supply a useful headline and intro.
export async function writeDraft(engine,request,previous,signal,progress) {
  const task=taskFor(request,previous);
  const answer=await engine.createChatCompletion({...task,abortSignal:signal});
  signal.throwIfAborted();
  try {
    return {plan:parsePlan(answer,previous),tokens:answer.usage?.completion_tokens};
  } catch {
    progress('Retrying with a shorter AI brief');
    const short=taskFor(request,previous||{name:'New site',description:'Write original copy for this website brief.'});
    if(!previous) short.messages[1].content='Website brief: '+request+'\nWrite a short headline and one sentence for the homepage.';
    short.temperature=.25;
    const second=await engine.createChatCompletion({...short,abortSignal:signal});
    signal.throwIfAborted();
    return {plan:parsePlan(second,true),tokens:second.usage?.completion_tokens};
  }
}
