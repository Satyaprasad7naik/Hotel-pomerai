// THE SORTING AGENT. Reads a guest's words and answers: good or bad, and about what.
// Plain rules, so it costs nothing and needs no outside service.

// topic: [words that point to it]
const TOPICS = {   // Kannada and Hindi words are at the end of a line
  staff: /\bstaff|\bservice|hospitality|serving|\bmanage(r|ment)|reception|front desk|waiter|waitress|courte|\bpolite|\brude|arrogan|behavio|cordial|\bhelpful|\bhelped us|unprofessional|attentive|humble|\bboys?\b|\bhost|ಸಿಬ್ಬಂದಿ|ಸೇವೆ|स्टाफ|सेवा|सर्विस/,
  clean: /\bclean|\bneat|hygien|washroom|toilet|restroom|smell|stink|stain|\bdirty|\bhairs?\b(?! dryer)|dust|bed ?sheets?|linen|cockroach|insect|housekeeping|ಸ್ವಚ್ಛ|साफ|गंद/,
  pool: /\bpool|swimming/,
  ambience: /ambien|atmosphere|interior|decor|peaceful|\bquiet|\bcalm|\bvibe|luxur|beautiful (hotel|place|property)|lively|\bviews?\b|\bgreat place|\bplace (is|was) (good|great|nice|beautiful)|warm and welcoming/,
  price: /pric(e|ed|es|ing|ey)\b|\bcost|expensive|costly|value for money|\bbudget|\bcheap|affordab|\bworth (the|every) (money|price)|\brates?\b|\btariff|\bbill(ed|ing)?\b/,
  desk: /check[- ]?in|check[- ]?out|\bbooking|\bbooked|\bcancel|\brefund|\breservation/,
  parking: /\bpark(ing|ed)?\b|\bev\b|\bcharg(ing|er)|\bcar charged/,
  drivers: /\bdrivers?\b|dormitory|\b(lost|missing|stolen|theft)\b/,
  wifi: /wi-?fi|internet|\bnetwork/,
  space: /open space|space to walk|garden|\blawn|play ?area/,
  rooms: /(?<!wash|rest|bath|driver'?s? |drivers' )\brooms?\b(?! service| no)|\bbeds?\b(?! ?(sheet|linen))|hot water|\bac\b|air ?con|electric|power cut|\btowel|hair dryer|\blights?\b|bathroom|balcony|geyser|mattress|\btv\b|ಕೊಠಡಿ|ರೂಮ್|कमर/,
  location: /\blocat|\bhighway|\bnh ?-?\d*\b|\broad\b|by road|place to stop|stopover|\bclose (to|from)|easy to reach/,
  food: /\bfoods?\b|\bdish|\blunch|\bdinner|\bmeals?\b|biryani|chicken|\bfish|coffee|\btea\b|curry|pizza|\btast|delicious|yum|main course|starter|pulao|cheese|dessert|pudding|tiramisu|\bcake|tandoor|\bveg(etarian)?\b|paneer|roti|thali|seafood|prawn|cuisine|portion|\bkhana\b|\boota\b|ಊಟ|ಆಹಾರ|ತಿಂಡಿ|खाना|खाने/,
  breakfast: /breakfast/,
  wait: /\bwait(ed|ing)?\b|\bslow|\bdelay|\blate\b|took (so |too )?(long|much time)|\b\d+ ?(minutes?|mins?|hours?|hrs?)\b|till \d/,
};
const GOOD = /\b(good|great|excellent|nice(ly)?|best|awesome|amazing|fantastic|wonderful|super|superb|fab(ulous)?|delicious|tasty|yum(my)?|clean|neat|friendly|helpful|helped us|polite|courteous|kind|humble|comfort(able|y)|cozy|cosy|spacious|perfect|prefect|prime|convenient|beautiful|loved?|enjoy(ed|able)?|quick(ly)?|fast|prompt|attentive|hygienic|fresh(est)?|affordab\w*|reasonable|value for money|peaceful|quiet|luxur\w+|well maintained|very maintained|well managed|recommend(ed)?|appetizing|top (notch|quality)|outstanding|exceptional(ly)?|impress\w+|professional|supportive|cordial|welcoming|pleasant|apt|satisf(ied|ying)|happy|works well|plus|thanks?|ample|lovely|memorable|budget stay|spotless|relax\w*|out of (his|her|their) way|ok|okay|decent|appreciate|mouth ?watering|must (visit|try)|worth|acch?a|achha|badhiya|chennagide)\b|ಚೆನ್ನಾಗಿದೆ|ಉತ್ತಮ|ಅದ್ಭುತ|ಸೂಪರ್|अच्छ|बढ़िया|शानदार/g;
const BAD = /\b(bad|worst|worse|poor(ly)?|pathetic|rude(ly)?|arrogan\w+|dirty|stain(s|ed)?|smell(s|y)?|stink\w*|slow|delay(s|ed)?|cold|bland|overpriced|expensive|costly|high price|cost is (really )?(very )?high|disappoint\w*|letdown|let down|terrible|horrible|awful|unprofessional|careless|indifferent|untrained|broken|missing|stolen|lack(s|ed|ing)?|fix|problems?|issues?|concerns?|hairs?(?! dryer)|noisy?|average|waste|ignor\w+|mixed up|wrong|late|improve(d|ment)?|needs?|shit|dim|failed|forcing|waited|cancelled|uncooked|undercooked|stale|oily|salty|tasteless|unhygienic|crowded|regret|avoid|worthless|cheat\w*|refused?|harass\w*|insult\w*|unacceptable|never again|nobody|no one|could (be|change)|would help|like (plain|fried)|kharab|bekaa?r|gand[ai]|chennagilla)\b|ಚೆನ್ನಾಗಿಲ್ಲ|ಕೆಟ್ಟ|ಸರಿಯಿಲ್ಲ|खराब|बेकार|गंद/g;
const NOT = "(?:not|n't|n’t|no|never|hardly|without|cannot|neither|nothing)";
const FLIP_GOOD = new RegExp(`${NOT} (?:\\w+ ){0,3}?(?:good|great|nice|clean|friendly|helpful|polite|courteous|comfortable|fresh|tasty|trained|maintained|proper(?:ly)?|up to the mark|worth|recommend|receive|respond\\w*|satisf\\w+|enough|available|fixed|happy|working|work|quality|impress\\w+|professional|know how|expected this kind)`, 'g');
const FLIP_BAD = new RegExp(`${NOT} (?:\\w+ ){0,2}?(?:complaints?|problems?|issues?|bad|delay|regrets?|waiting)`, 'g');
const count = (s, re) => (s.match(re) || []).length;

/** 1 good, -1 bad, 0 cannot tell */
function mood(clause) {
  let s = clause.replace(/\bnever expected this kind\b/g, 'excellent'), bad = 0, good = 0;
  s = s.replace(FLIP_BAD, () => { good++; return ' '; }).replace(FLIP_GOOD, () => { bad++; return ' '; });
  // "no covered parking", "no hair dryer": something is not there
  s = s.replace(/\b(no|without any|not any) (?=[a-z])/g, () => { bad++; return ' '; });
  return Math.sign(good + count(s, GOOD) - bad - count(s, BAD));
}

const clauses = t => t.toLowerCase().replace(/’/g, "'")
  .split(/[.!?;:\n,…]+|\b(?:but|however|though|although|except|otherwise|yet)\b/).map(x => x.trim()).filter(Boolean);

/** stars 1 to 5, the guest's words, and their own marks {rooms, staff, location} */
export function sort({ s, t = '', marks = {} }) {
  const good = new Set(), bad = new Set(), likes = s >= 4;
  if (!t) {   // only stars: the guest's own marks are the topics
    for (const [k, v] of Object.entries(marks)) v >= 4 ? good.add(k) : v <= 2 && bad.add(k);
    return { g: [...good], b: [...bad] };
  }
  let any = false, cross = false;
  const put = (k, m) => (m > 0 ? good : bad).add(k);
  for (const c of clauses(t)) {
    const m = mood(c), sign = m || (likes ? 1 : -1), found = Object.keys(TOPICS).filter(k => TOPICS[k].test(c));
    any ||= m > 0; cross ||= m < 0;
    const late = found.includes('wait');
    for (const k of found) {
      if (k === 'wait') { if (m <= 0) bad.add('wait'); continue; }
      if (k === 'desk') { if (m < 0) bad.add('desk'); continue; }             // "booked a room" says nothing by itself
      if (k === 'rooms' && found.includes('desk') && !m) continue;
      if (!m && s === 3) continue;                                            // three stars alone do not say which way
      if (k !== 'price' && m < 0 && /cost|expensive|pric|high/.test(c) && found.includes('price') && !/quality|average|bland|taste/.test(c)) continue; // "costly food" is about the price
      if (k === 'staff' && late && sign < 0 && !/staff|manager|rude/.test(c)) continue; // slow service is waiting
      if (k === 'food' && found.includes('breakfast') && !/food/.test(c)) continue;
      if (k === 'food' && late && sign < 0 && !/cold|tast|bland|stale|quality/.test(c)) continue;
      if (k === 'rooms' && found.includes('clean') && sign < 0) continue;
      if (k === 'drivers' && sign > 0 && !/dormitory|driver/.test(c)) continue;
      put(k, sign);
    }
    if (!found.length && m && /restaurant/.test(c)) put('food', m);
  }
  // one star with only happy words: a finger may have slipped
  return { g: [...good], b: [...bad], ...(s === 1 && any && !cross ? { slip: true } : {}) };
}
