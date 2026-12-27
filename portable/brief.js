// A small nearest-centroid text classifier for layout selection. The training
// examples are part of the app. No model files, providers or user data needed.
const Brief = (() => {
  const examples = {
    bakery: 'bakery baker patisserie bakeshop baking pastries patissier bread brioche sourdough bagels cupcakes cakes croissants dough buns biscuits pies bakehouse loaves cookies confectionery wedding cakes',
    restaurant: 'restaurant bistro trattoria pizzeria takeaway catering supper club fine dining sushi burgers tacos pizza curry noodle steakhouse kitchen food truck pasta vegan chef diner brunch tapas seafood ramen pub eatery',
    cafe: 'coffee roastery espresso cafe café tea tearoom latte beans roasters matcha barista cappuccino chai brew coffeehouse café coffee shop',
    portfolio: 'photography photographer designer design studio creative portfolio wedding portraits artist illustration illustrator filmmaker cinematographer videographer architect artwork gallery paintings painter graphic designer visual work projects freelancer ceramics exhibition showreel prints',
    fitness: 'gym yoga pilates personal training wellness fitness classes boxing workout cycling running studio trainer strength coach stretching crossfit martial arts meditation exercise spin sports club',
    service: 'plumber plumbing professional roofing repairs electrician gardener landscaping agency cleaning consultant accountants legal lawyers construction landscaping window washing barber hair salon tattoo spa massage dentist therapist clinic tutoring freelance services dog grooming pet sitter dog walker car detailing decorating mechanic handyman contractor removals boiler repairs get a quote',
    event: 'conference festival meetup wedding invitation event tickets gathering speaker talks workshops fair convention market party anniversary rsvp birthday ceremony conference summit venue fundraiser programme lineup concert weekend',
    travel: 'travel hotel stays cottage getaway destination camping tours accommodation lodge coastal retreat cabins holiday resort beach trip hostel adventure mountain rental guesthouse tourism glamping rooms',
    store: 'shop ecommerce store online shopping products selling sell catalogue boutique clothing brand sneakers checkout cart jewellery candles furniture fashion merch gifts apparel order bags florist flowers pottery skateboard sneakers trainers skincare baskets watches tshirts handmade',
    music: 'band musician singer songwriter dj music album records vinyl gig songs artist sound producer tour band rehearsal concert studio recording podcast audio radio tracks sessions jazz listening releases',
    tech: 'app software launch SaaS productivity developer startup digital AI platform newsletter analytics tool technology tools dashboard automation developer waitlist cloud mobile API tracker teams plugin early access beta calendar code open source',
  };
  const words = s => s.normalize('NFKC').toLowerCase().match(/\p{L}{2,}/gu) || [];
  function features(text) {
    const counts = new Map();
    for (const w of words(text)) {
      const stem = w.length>4 ? w.replace(/s$/,'') : w;
      const add = (k,v) => counts.set(k, (counts.get(k)||0)+v);
      add(stem,1);
      const padded = '^'+stem+'$';
      for (let i=0;i+3<=padded.length;i++) add('~'+padded.slice(i,i+3),.18);
    }
    return counts;
  }
  const docs = Object.entries(examples).map(([label,text])=>[label,features(text)]);
  const weights = new Map();
  for (const [,doc] of docs) for (const term of doc.keys()) weights.set(term,1+(weights.get(term)||0));
  const idf = k => Math.log(1+docs.length/weights.get(k));
  function vector(doc) {
    const v = new Map();
    for (const [k,n] of doc) if (weights.has(k)) v.set(k, Math.sqrt(n)*idf(k));
    const norm = Math.hypot(...v.values()) || 1;
    for (const [k,n] of v) v.set(k,n/norm);
    return v;
  }
  const centers = docs.map(([k,d])=>[k,vector(d)]);
  function category(text) {
    text = text.replace(/^(?:(?:please|can you|could you)\s+)?(?:design|build|make|create|generate)\s+/i,'');
    // Give the primary subject more weight than incidental details or names.
    const subject = text.split(/\s+(?:called|named|with|featuring|including)\s+|[.,!]/i)[0];
    const q = features(subject+' '+text);
    if (![...q.keys()].some(k=>!k.startsWith('~') && weights.has(k))) return;
    const v = vector(q);
    const scores = centers.map(([k,d])=>[k, [...v].reduce((sum,[term,n])=>sum+n*(d.get(term)||0),0)])
      .sort((a,b)=>b[1]-a[1]);
    if (scores[0][1]>.085 && scores[0][1]-scores[1][1]>.012) return scores[0][0];
  }
  // A new brief and a follow-up edit should never replace each other silently.
  function startsSite(text, sample) {
    if (/^(?:please\s+)?(?:change|replace|update|add|remove|set|switch|turn|rename|delete|rework|edit|swap|show|hide|use|move|increase|reduce|put|adjust|give (?:it|this)|make (?:it|this|the|that|everything)|can you (?:add|change|set|remove|make it))\b/i.test(text)) return false;
    if (/^(?:(?:please|can you|could you|i(?:'d|’d) like (?:you )?to)\s+)*(?:build|create|design|generate|make|start|invent|i want|i need|new (?:site|website))\b/i.test(text)) return true;
    return /^(?:an? |my |our )?.{0,68}\b(?:website|web site|landing page|homepage|site for|portfolio for|called|named)\b/i.test(text) ||
      (sample && !/^(?:the |more |less |bigger|smaller|dark|light|background|headline|price|colou?r|title|accent)/i.test(text));
  }
  return {category,startsSite};
})();
