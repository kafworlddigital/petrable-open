// Small offline compiler for Petrable. The optional plan supplies text, never markup.
const Instant = (() => {
  const clean = (x,n=120) => typeof x === 'string' ? x.replace(/\s+/g,' ').trim().slice(0,n) : '';
  const esc = x => String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const label = x => x.trim().replace(/^[“"‘']|[”"’.']$/g,'').trim();
  const cap = x => x.charAt(0).toUpperCase()+x.slice(1);
  const colours = {terracotta:'#b6573c',navy:'#273797',blue:'#2456ef',ocean:'#1167ae',sky:'#7bceff',pink:'#f29cc5',coral:'#ff7767',purple:'#9259dc',lavender:'#bca8f9',violet:'#794bdd',teal:'#008784',turquoise:'#3bd8c7',mint:'#80efbd',sage:'#98ac7d',green:'#228253',lime:'#c9ed5b',red:'#d73324',burgundy:'#8c223e',maroon:'#822322',yellow:'#ffdd4c',gold:'#f3b442',orange:'#ff832e',brown:'#864323',cream:'#fff2cf',white:'#ffffff',black:'#141417',grey:'#767676',gray:'#767676'};
  function colour(text) {
    const hex=text.match(/#[a-f\d]{6}\b/i);
    if (hex) return hex[0];
    if (/\bforest green\b/i.test(text)) return '#17543c';
    for (const word of text.toLowerCase().split(/[^a-z]+/)) if (Object.hasOwn(colours,word)) return colours[word];
  }
  // pattern, accent, headline, standfirst, section, sample items
  const styles = {
    bakery:[/\b(baker(?:y|ies|s)?|pastr(?:y|ies)|bread|cakes?|croissants?|sourdough|patisserie)\b/i,'#ff922e','Fresh from the oven.','Slow-fermented loaves, golden croissants and a little something sweet.','On the menu',['Butter croissant|Flaky layers, golden tips and a soft centre.|3.5','Country sourdough|Stoneground flour and a dark, caramelised crust.|5','Cardamom bun|Freshly ground spice and a twist of orange zest.|4']],
    cafe:[/\b(caf[eé]s?|coffee|espresso|roaster[s y]?|tea shop)\b/i,'#efa059','One more cup.','Small-batch coffee, loose-leaf teas and something sweet to go with them.','At the counter',['Flat white|Double espresso and silky steamed milk.|3','Cold brew|Slow steeped, poured over ice.|4','Chai|Black tea, ginger and cinnamon.|3.5']],
    restaurant:[/\b(restaurants?|bistros?|diner|pizza|burgers?|sushi|food|kitchen|brunch|bar|pub|tacos?|menu|dining)\b/i,'#fa5534','Pull up a chair.','Share a few plates, stay for dessert.','Menu',['To start|A small plate to share.|6','The main event|Our pick of the day with seasonal sides.|14','Something sweet|A little extra for the table.|7']],
    store:[/\b(stores?|shops?|shopfront|sell\w*|buy|boutique|products?|e-?commerce|merch\w*|clothing|jewell?ery|pottery|ceramics|cart)\b/i,'#f3714b','The collection.','Choose a favourite or put a set together.','Shop the range',['Original|The classic edition.|24','Mini|A smaller version for the road.|15','The duo|Two favourites in one set.|35']],
    fitness:[/\b(yoga|fitness|gym|pilates|training|trainer|boxing|wellness|dance|workout|running)\b/i,'#d5fa46','Find your pace.','Start slow, build strength and make time for movement.','Classes',['Foundations|Start with the essential movements.','Flow|Link the movements into a continuous sequence.','Reset|Slow stretches and a little breathing space.']],
    music:[/\b(music\w*|dj|band|vinyl|concerts?|albums?|records?)\b/i,'#fa6839','Turn it up.','From the first soundcheck to the final encore.','On rotation',['Side A|The opening set.','Side B|Late night selections.','Encore|One more for the road.']],
    travel:[/\b(travel|tours?|holiday|hotel|adventures?|hiking|airbnb|villa|cabin|retreat|stay|surf|camping)\b/i,'#ffb23d','Out of office.','Plan a few days away from the everyday.','Plan your trip',['Morning|Head out before the crowds.','Afternoon|Take the scenic route back.','Evening|Settle in and watch the sun go down.']],
    portfolio:[/\b(portfolio|creative|artists?|illustrat\w+|architect\w*|design\w*|photograph\w*|freelance\w*|developer|videograph\w*)\b/i,'#ef6338','Selected work.','A collection of independent projects, commissions and experiments.','Projects',['01 / Personal|An ongoing study in light and shadow.','02 / Commissions|Work made in collaboration.','03 / Studies|Small experiments in form and colour.']],
    event:[/\b(events?|conference|festivals?|meetup|workshop|tickets?|wedding|party|rsvp)\b/i,'#aa81f9','See you there.','Join us for a day of conversation and good company.','Programme',['Gather|Arrive, settle in and say hello.','Main session|The centrepiece of the day.','Afterwards|Stay for an informal get-together.']],
    tech:[/\b(app|software|startup|saas|platform|tool|tech\w*|ai)\b/i,'#5799ff','Make it click.','Bring your ideas together in one workspace.','How it works',['Collect|Keep your notes together.','Organise|Turn loose ideas into a plan.','Share|Show your team what comes next.']],
    service:[/\b(services?|consult\w*|plumb\w*|electric\w*|carpent\w*|salon|barber\w*|hair\w*|clean\w*|agency|landscap\w*|garden\w*|repair\w*|detail\w*|groom\w*|mechanic|dental|dentist|lawyer|coach\w*|dog walk\w*|business)\b/i,'#ffc541','Let’s get started.','Tell us what you need and choose the right service for you.','Services',['Consultation|Talk through the options.','Individual visit|Arrange a one-off appointment.','Regular care|Plan a series of visits.']],
    general:[/.*/,'#46bfab','Welcome.','Take a closer look.','Explore',['About|A short introduction.','Highlights|Discover what’s happening.','Get involved|Send us your questions or ideas.']]
  };
  function field(text, key) {
    return label(text.match(new RegExp('\\b(?:'+key+')\\b\\s*(?:(?:is|to|that says|saying|of)\\s+|[:=]\\s*)?(?:["“]([^"”]+)["”]|(.+?)(?=\\s+(?:in|on a|on an|with|and|using|for|based|featuring|selling|offering|that|located|called|named|including|serving|from|speciali[sz]ing)\\b|[,.!;]|$))','i'))?.slice(1).find(Boolean)||'');
  }
  function sectionsOf(text) {
    return [...new Set(Array.from(text.toLowerCase().matchAll(/\b(faqs?|about(?: us)?|gallery|pricing|contact(?: us)?|testimonials|our story|opening hours|services|features|menu|products|team|portfolio|events|newsletter|(?:weekly )?(?:schedule|timetable))\b/g),m=>m[1].replace(/ us$/,'').replace(/^faqs$/,'faq').replace(/^(?:weekly )?(?:schedule|timetable)$/,'schedule')))];
  }
  function build(brief, plan={}) {
    const b=clean(brief,1600);
    if (!b) return null;
    plan=plan||{};
    const category=Object.hasOwn(styles,plan.category)?plan.category:Object.keys(styles).find(k=>styles[k][0].test(b));
    let [,accent,headline,standfirst,section,samples]=styles[category];
    const given=field(b,'called|named|titled|brand name|site name|name it');
    const intro=b.split(/\s+(?:with|called|named|located|featuring|using|selling|offering|in|that|based|including|serving)\b|[.,;!]/i)[0];
    const subject=label(intro.replace(/^.*\b(?:for|about)\s+/i,'').replace(/^(?:please |can you |i (?:need|want) |build |make |create |design |me |a |an |the |my )+/i,'')
      .replace(/\s+(?:landing page|web ?site|home ?page|page|site)$/i,''));
    const pottery=/\b(pottery|ceramics?|stoneware)\b/i.test(b);
    const chess=/\bchess\b/i.test(b);
    const mono=/\b(black and white|black & white|monochrome)\b/i.test(b);
    const shopName=b.match(/^([A-Z][^.,!?]{0,28}?)\s+for\s+(?:hand[- ]thrown )?(?:ceramics|pottery)\b/)?.[1];
    const name=clean(given || clean(plan.name) || shopName || cap(subject) || 'Home',58);
    const location=clean(field(b,'in|based in|located in')||plan.location,45);
    const shopping=category==='store'||/\b(cart|basket|bag|add to (?:order|cart)|online shop)\b/i.test(b);
    const booking=/\b(book(?:ing|ings)?|reserve|reservation|rsvp|tickets?|appointment)\b/i.test(b);
    const food=['bakery','cafe','restaurant'].includes(category);
    if (pottery && shopping) {
      headline='From the wheel.';
      standfirst='Hand-thrown pottery for everyday rituals, from the first coffee to the last plate.';
      samples=['Stoneware mug|A wide handle and a satin glaze.|24','Breakfast bowl|Speckled clay with a soft rolled rim.|32','Bud vase|A narrow neck for a single stem.|39'];
    }
    if (chess) {
      headline='Your move.';
      standfirst='Bring a board or find a partner. Play a friendly game, learn a new opening or take on a puzzle.';
      section='At the club';
      samples=['Open play|Sit down for a casual game.','Study group|Work through an opening or a tricky endgame together.','Blitz|Short games against the clock.'];
    }
    if (category==='portfolio' && /\b(photo\w*|portraits?)\b/i.test(b)) {
      standfirst='Portraits, street photography and quiet studies of light.';
      samples=['01 / Portraits|Faces in natural light.','02 / Streets|Small moments between the crowds.','03 / Still life|Light and shadow in everyday objects.'];
    }
    const offering=field(b,'selling|featuring|serving|to sell|offering');
    if (shopping && !pottery && offering && !/\b(?:cart|contact|book|menu|button|section|page)\b/i.test(offering)) {
      const product=cap(offering.split(/[£$€]/)[0].trim()).slice(0,52);
      if (product) {
        headline=product;
        standfirst='Explore '+name+' and choose a favourite.';
        samples=[product+'|The original edition.|24',product+' · Duo|A matching pair.|42',product+' · Gift set|A selection to share.|58'];
      }
    }
    const prices=[...b.matchAll(/([£$€])\s*(\d{1,6}(?:\.\d{1,2})?)/g)];
    const supplied=Array.isArray(plan.items)?plan.items.filter(item=>clean(item?.title)).slice(0,6):[];
    let items=supplied.length?supplied.map(i=>[clean(i.title,68),clean(i.description,160),Number(i.price)||0]):samples.map(s=>s.split('|'));
    if (!supplied.length && prices.length>1) {
      const priced=prices.map((match,i)=>{
        const prefix=b.slice(i?prices[i-1].index+prices[i-1][0].length:0,match.index);
        return label(prefix.split(/[,.:;]|\b(?:menu|featuring|includes?|with|and|serving|selling|offers?)\b/i).at(-1).replace(/(?:\s+(?:for|at)|[–-])?\s*$/i,''));
      });
      if (priced.every(x=>x && x.length<54)) items=priced.slice(0,8).map(x=>[cap(x),'']);
    }
    items.forEach((row,i)=>{row[2]=Number(prices[i]?.[2]??row[2])||(shopping?24:0)});
    const description=clean(field(b,'description|subheading|tagline')||clean(plan.description,220)||standfirst,220);
    const custom=clean(field(b,'headline|heading')||clean(plan.headline),92);
    const cta=clean(field(b,'(?:cta|button) (?:text|label|saying|that says)')||clean(plan.cta),36);
    const extra=sectionsOf(b).filter(x=>!section.toLowerCase().includes(x)&&!(food&&x==='menu')&&!(shopping&&x==='products')&&!(category==='portfolio'&&x==='portfolio'));
    const state={category, name, location, shopping, booking, food, mono,
      headline:custom || (!chess && (category==='general'||category==='service') ? cap(subject)||name : headline),
      description, cta:cta || (shopping?'Shop now':food?'View menu':category==='event'?'See programme':category==='portfolio'?'View work':'Explore'),
      section, items, currency:prices[0]?.[1]||'£', extra, color:colour(b)||colour(clean(plan.color))||accent,
      dark:/\bdark\b|\bblack background\b/i.test(b), email:b.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0]||''};
    return render(state);
  }
  function isSite(html) {return typeof html==='string' && html.includes('id="site-data"')}
  function edit(html, request) {
    const s=current(html);
    if (!s) return null;
    const b=clean(request,1600);
    try {
      const update=colour(b);
      const change=b.match(/^(?:please )?(?:change |set |update |make |rename |replace )?(?:the |my )?(headline|heading|name|(?:site|brand|business) name|title|button(?: text)?|cta|description|tagline|subheading|location|rename)(?: to| is| as|:)?\s+(.+)$/i);
      const remove=/\b(remove|delete|hide|drop)\b/i.test(b);
      if (change&&!/^(?:colou?r|background)\b/i.test(change[2])) {
        const key=change[1].toLowerCase();
        const prop=/headline|heading$/.test(key)&&key!=='subheading'?'headline':/name|title/.test(key)?'name':/button|cta/.test(key)?'cta':key==='location'?key:'description';
        s[prop]=label(change[2]).slice(0,prop==='description'?220:92);
      } else {
        if (update) {s.color=update;s.mono=false;}
        if (/\bdark\b|black background/i.test(b)) s.dark=true;
        if (/\blight (?:theme|mode|background)|white background/i.test(b)) s.dark=false;
        if (/\b(book(?:ing|ings)?|reserve|reservation|rsvp|tickets?)\b/i.test(b)) s.booking=!remove;
        if (/\b(cart|basket|bag|shop)\b/i.test(b)) s.shopping=!remove;
        const price=b.match(/([£$€])\s*(\d{1,6}(?:\.\d{1,2})?)/);
        if (price) {
          s.currency=price[1];
          const row=s.items.find(r=>b.toLowerCase().includes(r[0].toLowerCase()))||s.items[0];
          row[2]=Number(price[2]);
        }
        for(const x of sectionsOf(b)) {
          if (remove) s.extra=s.extra.filter(y=>y!==x);
          else if(!s.extra.includes(x)&&!s.section.toLowerCase().includes(x)) s.extra.push(x);
        }
        const email=b.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i);
        if(email) s.email=email[0];
      }
      const next=render(s);
      return next===html?null:next;
    } catch {return null}
  }

  // Hand edits take priority over stale structured data.
  function current(html) {
    const data=html?.match(/<script type="application\/json" id="site-data">([^<]+)<\/script>/);
    if (!data) return null;
    try {
      const s=JSON.parse(data[1]);
      return render(s)===html?s:null;
    } catch {return null}
  }
  function read(html) {
    const s=current(html);
    if (!s) return null;
    return {...s,items:s.items.map(([title,description,price])=>({title,description,price}))};
  }
  function update(html, changes) {
    const s=current(html);
    if (!s || !changes) return null;
    for (const k of ['name','headline','description','cta','location','section']) {
      if (clean(changes[k])) s[k]=clean(changes[k],k==='description'?220:92);
    }
    const color=colour(clean(changes.color));
    if (color) s.color=color;
    if (typeof changes.layout==='string' && Object.hasOwn(layouts,changes.layout)) s.layout=changes.layout;
    if (Array.isArray(changes.items)) {
      const items=changes.items.filter(i=>clean(i?.title)).slice(0,6);
      if (items.length) s.items=items.map((i,n)=>[clean(i.title,68),clean(i.description,160),Number(i.price)||s.items[n]?.[2]||0]);
    }
    return render(s);
  }
  const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const burst=(n,r,R)=>repeat(n,(i)=>{
    const angle=i*Math.PI*2/n, radius=i%2===0?r:R;
    return `${Math.round(200+radius*Math.sin(angle))},${Math.round(200+radius*Math.cos(angle))} `;
  });
  function bakery() {
    // Laminated layers repeat on each side of a curved croissant.
    const half=`<path fill="#c96317" d="M91 153Q29 192 40 258Q43 286 76 313Q100 330 128 311Q80 299 109 264Z"/>
<path d="M58 219Q28 250 79 291Q91 306 128 311Q96 293 100 254Z" fill="#f69024"/>
<path d="M107 135Q45 156 49 216Q49 231 61 246Q82 270 112 270Q133 253 149 222Z" fill="#ed8726"/>
<path d="M80 181Q51 208 60 243Q92 241 109 257L135 222Z" fill="#ffc154" stroke="none"/>
<path d="M91 178Q47 181 53 221Q92 219 108 250L136 213Z" fill="#ffbd4c"/>
<path d="M157 106Q84 107 71 177Q70 187 78 194Q107 202 121 237Q128 252 145 250L180 215Z" fill="#ee8124"/>
<path d="M87 184Q95 138 143 132L159 217L129 234Q113 194 87 184" fill="#ffc352" stroke="none"/>
<path d="M139 216Q118 173 94 176Q92 151 124 139M126 226Q106 188 82 189M103 258Q79 236 61 237M134 234Q112 197 97 193M61 257Q74 276 93 277M79 287L99 298M101 307L111 311" fill="none" stroke-width="2.5"/>
<path d="M109 167L111 158M88 209L80 206M77 224L71 223M126 182L121 174M114 211L112 209" stroke="#fff1ac" stroke-width="6"/>`;
    return `<polygon points="${burst(84,159,181)}" fill="var(--accent)"/>
<g transform="rotate(-13 200 200)" stroke="#3f2213" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round">
${half}<g transform="translate(400) scale(-1 1)">${half}</g>
<path d="M118 123C137 84 257 82 282 123Q267 211 239 235Q200 223 161 235Q126 193 118 123Z" fill="#e8771e"/>
<path d="M128 120Q201 87 271 123Q259 196 234 223Q191 214 167 225Q145 202 128 120" stroke="none" fill="#ffbf49"/>
<path d="M153 193Q197 159 247 193M162 207Q193 188 235 202M137 151Q193 103 265 150M141 166Q160 148 192 146M210 145Q236 145 256 159M178 215L188 212M230 211L236 213" fill="none" stroke-width="2.7"/>
<path d="M155 129L167 123M185 117L192 116M176 168L181 166M211 162L216 163M237 126L242 128" stroke="#fff4ae" stroke-width="7"/>
</g>`;
  }
  function artwork(k) {
    switch (k) {
      case 'bakery': return bakery();
      case 'cafe': return `<circle cx="200" cy="200" r="174" fill="var(--accent)"/><g transform="rotate(-19 200 200)" stroke="#321d18" stroke-width="7"><ellipse cx="200" cy="206" rx="130" ry="127" fill="#ffeccd"/><rect x="277" y="187" width="82" height="37" rx="17" fill="#fff6ed"/><circle cx="200" cy="200" r="103" fill="#fff6ed"/><circle cx="200" cy="200" r="86" fill="#9b4921"/><path fill="#ffe3b8" stroke="none" d="M200 266C178 218 127 243 133 181Q149 212 186 209Q134 179 158 157Q165 182 196 191C136 128 223 116 200 163C186 116 245 134 209 190Q231 183 245 153Q262 192 215 210Q253 204 269 181C276 233 224 215 200 266Z"/></g>`;
      case 'restaurant': return `<circle cx="200" cy="200" r="177" fill="var(--accent)"/><g fill="#fff0cb" stroke="#30261e" stroke-width="5"><circle cx="200" cy="200" r="141"/><circle cx="200" cy="200" r="109"/><g transform="rotate(-20 200 200)"><ellipse cx="198" cy="203" rx="93" ry="82" fill="#e94f2b"/>${repeat(8,i=>`<path d="M200 197Q144 134 211 127Q242 155 200 197" fill="none" stroke="#ffd659" stroke-width="9" transform="rotate(${i*45} 200 199)"/>`)}<path fill="#498466" d="M200 200Q120 178 145 135Q189 130 200 200M200 200Q205 146 265 169Q260 210 200 200"/></g></g>`;
      case 'portfolio': return `<rect x="31" y="28" width="337" height="344" fill="var(--accent)"/><circle cx="151" cy="141" r="82" fill="#ffe37d"/><path d="M31 372V215Q236 202 246 372" fill="#1638af"/><path d="M368 61Q189 70 185 372H368" fill="currentColor"/>${repeat(12,i=>`<path d="M206 ${160+i*16}L368 ${44+i*23}" stroke="var(--paper)" stroke-width="4"/>`)}`;
      case 'music': return `<rect x="36" y="36" width="328" height="328" fill="var(--accent)"/><circle cx="218" cy="203" r="169" fill="#171618"/>${repeat(24,i=>`<circle cx="218" cy="203" r="${74+i*4}" fill="none" stroke="#414145"/>`)}<circle cx="218" cy="203" r="65" fill="#fff3d0"/><circle cx="218" cy="203" r="7" fill="#15161a"/>`;
      case 'travel': return `<clipPath id="view"><rect x="43" y="8" width="314" height="384" rx="156"/></clipPath><g clip-path="url(#view)"><path fill="#89cdd9" d="M0 0H400V400H0Z"/><circle cx="213" cy="148" r="84" fill="var(--accent)"/><path d="M0 236L95 142L195 216L330 166L400 220V400H0" fill="#276059"/><path d="M0 242L400 219V400H0" fill="#efce8d"/><path d="M0 245L400 224Q93 258 195 282Q400 334 208 400H42Q313 337 154 298Q29 261 0 245" fill="#28889e"/><path d="M0 222L98 291L191 305L0 400M400 249L238 289L319 319L400 343" fill="#123f36"/></g>`;
      case 'store': return `<polygon points="${burst(36,145,187)}" fill="var(--accent)"/><g stroke="#23201c" stroke-width="5" stroke-linejoin="round" transform="rotate(-15 200 200)"><path d="M144 177Q137 53 200 53T252 177" fill="none"/><path d="M95 143L153 168L161 335L76 303Z" fill="#e88635"/><path d="M95 143L235 124L302 146L153 168Z" fill="#422710"/><path d="M153 168L302 146L321 314L161 335Z" fill="#ffecbf"/><path d="M180 181Q169 77 219 77T267 172" fill="none"/><path d="M229 200L240 236L280 239L248 261L261 299L229 275L195 302L205 263L178 244L219 238Z" fill="var(--accent)"/></g>`;
      case 'tech':
      case 'service': return `${repeat(4,i=>`<g transform="translate(0,${51*i})"><path d="M29 132L201 46L370 132L201 216Z" stroke="currentColor" stroke-width="4" fill="${i%2?'var(--accent)':'var(--paper)'}"/></g>`)}`;
      default: return `${repeat(18,i=>`<ellipse cx="200" cy="200" rx="82" ry="176" transform="rotate(${i*10} 200 200)" fill="var(--accent)" stroke="currentColor" stroke-width="2"/>`)}<circle cx="200" cy="200" r="47" fill="var(--paper)"/>`;
    }
  }
  const icon=`<svg aria-hidden="true" viewBox="0 0 400 400"><polygon points="${burst(32,126,200)}" fill="var(--accent)"/><circle cx="200" cy="200" r="69" fill="currentColor"/></svg>`;
  // AI may select from these surfaces. All CSS stays in the trusted renderer.
  const layouts = {
    editorial:'',
    cards:`
@media(min-width:721px){
  #listing{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px}
  #listing .tops{grid-column:1/-1}
  #listing .row{align-items:flex-start;flex-direction:column;border-top:6px solid var(--accent);padding:1.3em .25em}
}
#listing strong{font-size:clamp(24px,2.9vw,44px)}`,
    poster:`
@media(min-width:711px){
  .hero{grid-template-columns:1fr 1.2fr;gap:4vw}
  .art{grid-column:1;grid-row:1}
  .hero>div{grid-column:2}
}
.hero{padding-block:4vw}
h1{letter-spacing:-.065em}
#listing .row{border-top:2px solid var(--accent)}`
  };
  const css=`
*{box-sizing:border-box}
body{margin:0;padding:0 5vw;background:var(--paper);color:var(--ink);font:16px Arial,sans-serif;overflow-wrap:anywhere}
header,footer,.actions,.row,.tops{display:flex;align-items:center;justify-content:space-between;gap:1em}
header,footer{padding:1.6em 0;border-bottom:2px solid}
footer{border:0}
h1,h2,.brand{margin:0;font:var(--type);letter-spacing:-.052em;text-wrap:balance}
.brand{display:flex;align-items:center;font-size:clamp(24px,3.2vw,44px);gap:.28em;line-height:1}
.brand svg{width:1.08em;flex:none}
button,input,textarea,select{font:inherit;color:inherit;max-width:100%}
button{cursor:pointer;border:1.7px solid var(--ink);padding:.8em 1.35em;font-weight:700;border-radius:2em;background:none;line-height:1.1}
button:hover,summary:hover{color:var(--paper);background:var(--ink)}
button.main{background:var(--ink);color:var(--paper)}
button.main:hover{background:var(--accent);color:var(--contrast)}
header button{flex-shrink:0}
.hero{display:grid;grid-template-columns:1.04fr 1fr;gap:1vw;align-items:center;padding:2vw 0 2.7vw}
.hero>div{padding:1.5em 0;min-width:0}
h1{font-size:clamp(44px,var(--size),165px);line-height:.9}
h2{font-size:clamp(32px,5vw,80px);line-height:1}
p{font-size:clamp(16px,1.85vw,25px);max-width:38ch;line-height:1.36;margin:1.25em 0}
.art{width:100%;max-height:610px}
.actions{justify-content:flex-start;flex-wrap:wrap}
section{border-block:2px solid;padding:2.5em 0}
section+section{border-top:0}
.tops{padding-bottom:1.25em}
.row,details{padding:1.25em 0;border-top:1px solid}
.row p,dialog p,details p{font-size:1em;line-height:1.4;margin:.5em 0 0;max-width:64ch}
strong,summary{font-size:clamp(18px,2.1vw,32px);letter-spacing:-.035em}
.row>span:last-child,.row button{white-space:nowrap}
summary{cursor:pointer}
dialog{background:var(--paper);color:inherit;border:2px solid;padding:1.5em;width:min(92vw,450px);max-height:90dvh}
dialog::backdrop{background:#16142288}
dialog h2{font-size:34px}
input,select,textarea{display:block;width:100%;border:1px solid;border-radius:0;background:var(--paper);padding:.6em;margin:.33em 0 1em}
label{display:block;font-weight:700}
textarea{min-height:6em}
.artset{display:grid;grid-template-columns:repeat(3,1fr);gap:2vw}
.artset svg{width:100%}
@media(max-width:630px){
header{padding:1.1em 0;gap:.5em}header button{padding:.7em 1em;font-size:14px}
.hero{grid-template-columns:1fr;padding:1em 0}.hero>div{padding:.75em 0 0}
.art{width:74%;margin:auto}
h1{font-size:clamp(36px,calc(var(--size) * 1.7),86px)}p{margin:1em 0}section{padding:1.5em 0}
button{padding:.7em 1.1em}.row button{padding:.65em;font-size:14px}
}
`;

  function extraBlock(x,s) {
    const title=x==='faq'?'FAQ':cap(x);
    const contact=`<button data-contact>Write a message</button>`;
    const column=`<p>${esc(s.description)}</p>`;
    const blocks={
      faq:`<details><summary>How do I get started?</summary><p>Explore ${esc(s.section.toLowerCase())} and choose what interests you.</p></details>
<details><summary>Can I ask a question?</summary><p>Prepare a message here with any questions for ${esc(s.name)}.</p>${contact}</details>`,
      gallery:`<div class="artset">${['portfolio','store','service'].map(k=>`<svg viewBox="0 0 400 400" aria-hidden="true">${artwork(k)}</svg>`).join('')}</div>`,
      contact:`<p>${esc(s.email||'Have a question? Get in touch.')}</p>${contact}`,
      schedule:s.items.map(([title,text],i)=>`<div class="row"><strong>${['Monday','Wednesday','Saturday','Sunday','Tuesday','Thursday','Friday'][i%7]}</strong><span>${esc(title)} · ${i%2?'18:00':'10:00'}</span></div>`).join(''),
      newsletter:`<p>Interested in updates from ${esc(s.name)}? Ask to join our mailing list.</p>${contact}`,
      pricing:`<p>Tell us what you have in mind for a tailored quote.</p>${contact}`,
      testimonials:`<p>Want to share your experience?</p>${contact}`,
      'opening hours':`<p>Check the hours for your visit with ${esc(s.name)}.</p>${contact}`
    };
    return `<section><div class="tops"><h2>${esc(title)}</h2></div>${Object.hasOwn(blocks,x)?blocks[x]:column}</section>`;
  }
  const cartScript=`
const state=JSON.parse($('site-data').textContent);
const bag=[];
function refresh() {
  $('bag').textContent='Bag ('+bag.length+')';
  $('lines').replaceChildren();
  let total=0;
  bag.forEach((i,n)=>{
    const [title,,price]=state.items[i];
    total+=Math.round(price*100);
    const row=document.createElement('div');
    row.className='row';
    row.textContent=title+' · '+state.currency+price.toFixed(2);
    const remove=document.createElement('button');
    remove.textContent='Remove';
    remove.onclick=()=>{bag.splice(n,1);refresh()};
    row.append(remove);
    $('lines').append(row);
  });
  $('total').textContent=bag.length?'Total '+state.currency+(total/100).toFixed(2):'Your bag is empty.';
}
$('bag').onclick=()=>{refresh();$('basket').showModal()};
document.querySelectorAll('[data-add]').forEach(el=>el.onclick=()=>{bag.push(Number(el.dataset.add));refresh()});
`;
  const script=`
const $=id=>document.getElementById(id);
const open=id=>$(id).showModal();
const book=() => open('booking');
if ($('book')) $('book').onclick=book;
document.querySelectorAll('[data-contact]').forEach(el=>el.onclick=()=>open('message'));
document.querySelectorAll('[data-close]').forEach(el=>el.onclick=()=>el.closest('dialog').close());
$('top').onclick=()=>window.scrollTo(0,0);
if ($('prepare')) $('prepare').onclick=()=>{
  if (!$('date').reportValidity() || !$('party').reportValidity()) return;
  $('draft').value='I would like to book for '+$('party').value+' on '+$('date').value+'. Is that possible?';
  $('booking').close(); open('message');
};
$('select').onclick=() => {$('draft').focus();$('draft').select()};
`;
  function render(s) {
    const {category:k,color,items,headline,shopping,booking,food}=s;
    if (!Object.hasOwn(styles,k)||!/^#[a-f\d]{6}$/i.test(color)) throw Error('Invalid site palette');
    const [r,g,b]=color.slice(1).match(/../g).map(x=>parseInt(x,16));
    const contrast=r*.299+g*.587+b*.114>150?'#111':'#fff';
    const ink=s.dark?'#fff7e9':food?'#331e16':'#181820';
    const paper=s.dark?'#171717':food?'#fff5df':'#f7f6f0';
    const type=food||k==='travel'?'bold 1em Georgia,serif':'bold 1em Arial,sans-serif';
    const size=Math.min(headline.length>40?6:headline.length>25?7.6:8.60,85/Math.max(...headline.split(' ').map(w=>w.length)));
    const action=shopping?'<button id="bag" aria-live="polite">Bag (0)</button>':booking?`<button id="book">${food?'Book a table':'Book now'}</button>`:'<button data-contact>Get in touch</button>';
    const close='<button data-close>Close</button>';
    const rows=items.map(([title,text,price],i)=>{
      const amount=price?esc(s.currency)+Number(price).toFixed(2):'';
      return `<div class="row"><div><strong>${esc(title)}</strong><p>${esc(text)}</p></div>${shopping?`<button data-add="${i}">Add ${amount}</button>`:`<span>${amount}</span>`}</div>`;
    }).join('\n');
    const primary=booking&&/book|reserve|appointment|rsvp/i.test(s.cta)?'book':/contact|quote|message|enquir/i.test(s.cta)?"()=>open('message')":"()=>$('listing').scrollIntoView()";
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(s.name)}</title>
<style>
:root{
  --ink:${ink};
  --paper:${paper};
  --accent:${color};
  --contrast:${contrast};
  --type:${type};
  --size:${size.toFixed(2)}vw;
}
${css}${Object.hasOwn(layouts,s.layout)?layouts[s.layout]:''}${s.mono?'body{filter:grayscale(1)}':''}</style>
</head>
<body>
<header><div class="brand">${icon}${esc(s.name)}</div>${action}</header>
<main>
<div class="hero">
  <div>
    <h1>${esc(headline)}</h1>
    <p>${esc(s.description)}</p>
    <div class="actions"><button id="primary" class="main">${esc(s.cta)} &nbsp;↘</button>${s.location?`<b>${esc(s.location)}</b>`:''}</div>
  </div>
  <svg class="art" viewBox="0 0 400 400" aria-hidden="true">${artwork(k)}</svg>
</div>
<section id="listing">
<div class="tops"><h2>${esc(s.section)}</h2>${booking&&shopping?'<button id="book">Book now</button>':''}</div>
${rows}
</section>
${s.extra.map(x=>extraBlock(x,s)).join('\n')}
</main>
<footer><b>${esc(s.name)}</b><button id="top">Back to top ↑</button></footer>

<dialog id="message" aria-labelledby="messageTitle">
<div class="tops"><h2 id="messageTitle">Get in touch</h2>${close}</div>
<label>Message<textarea id="draft"></textarea></label>
<button id="select">Select to copy</button>
<p>${s.email?`Copy and send to ${esc(s.email)}.`:'Copy this draft into your preferred messaging app.'} Nothing is sent here.</p>
</dialog>
${booking?`<dialog id="booking" aria-labelledby="bookingTitle">
<div class="tops"><h2 id="bookingTitle">Booking request</h2>${close}</div>
<label>Preferred date<input type="date" id="date" required></label>
<label>People<input type="number" id="party" value="2" min="1" required></label>
<button id="prepare" class="main">Prepare message</button><p>Draft only. No booking is made here.</p>
</dialog>`:''}
${shopping?`<dialog id="basket" aria-labelledby="basketTitle">
<div class="tops"><h2 id="basketTitle">Your bag</h2>${close}</div>
<div id="lines"></div>
<p id="total" aria-live="polite"></p>
</dialog>`:''}
<script type="application/json" id="site-data">${JSON.stringify(s).replaceAll('<','\\u003c')}<\/script>
<script>
${script}
$('primary').onclick=${primary};
${shopping?cartScript:''}<\/script>
</body>
</html>`;
  }
  return {build,edit,isSite,read,update};
})();
