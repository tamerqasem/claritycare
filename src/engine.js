/**
 * ClarityCare: conservative educational note transformation.
 * All nonempty source lines are represented in each audience view.
 * Exact protection is a software invariant, not a clinical validation.
 */
export const MAX_CHARS = 12000;
export const MAX_ROWS = 100;
const RISK_RULES = [
  ['Number or measurement', /[\p{N}<>≤≥±%]|\b(?:mg|mcg|μg|ug|kg|ml|mL|mmHg|bpm|mmol|units?|milligrams?|micrograms?|milliliters?)\b/iu],
  ['Medication or treatment', /\b(?:med(?:s|ication|ications)?|medicine|drug|prescription|prescribed|rx|dose|dosage|dosing|tablet|capsule|pill|injection|infusion|antibiotic|therapy|treatment|inhaler|insulin|acetaminophen|ibuprofen|aspirin|warfarin|administer\w*|take|give|apply|start|stop|continue|hold|avoid|resume|discontinue)\b/i],
  ['Warning or follow-up', /\b(?:warning|precaution|emergency|urgent|return|seek|call|contact|follow[- ]?up|appointment|monitor|report|if|unless|allerg(?:y|ies|ic)|contraindication|side effect|adverse|worsen\w*|difficulty breathing|instructions?|plan|recommended|recommendation|should|must|need to)\b/i],
  ['Negation or uncertainty', /\b(?:no|not|never|none|without|denies|denied|negative|positive|possible|possibly|suspected|concern|rule out|cannot|can't|could|may|might|pending|unconfirmed|uncertain|normal|abnormal|elevated|reduced|decreased|increased|low|high|stable|unstable|resolved)\b/i],
  ['Frequency or time', /\b(?:daily|weekly|nightly|hourly|each|every|single|half|quarter|morning|evening|bedtime|every|twice|once|thrice|hours?|days?|weeks?|months?|years?|as needed|before|after|until|prn|bid|tid|qid|qhs|po|iv|im|stat)\b/i],
];
const PROTECTED_HEADING = /^(?:[-*•]\s*)?(?:discharge (?:instructions?|medications?|plan)|medications?|meds|prescriptions?|medication reconciliation|allergies|dose|treatment|assessment and plan|plan|follow[- ]?up|return precautions?|precautions?|warnings?|instructions?|disposition|results?|laboratory results?|labs|diagnosis|diagnoses|prescription directions)\s*:/i;
const DESCRIPTIVE_HEADING = /^(?:[-*•]\s*)?(?:background|history|examination|description|overview|visit summary|clinical summary|reason for visit)\s*:/i;

// Rules explain terminology, not diagnoses or treatment decisions.
export const GLOSSARY = [
  {term:'viral upper respiratory infection',parent:'a virus infection in the upper airways',kid:'a virus infection in the nose or throat',visual:'☁️',metaphor:'Airways are like little tunnels that air travels through.'},
  {term:'nasal congestion',parent:'a stuffy nose',kid:'a stuffy nose',visual:'🌬️',metaphor:'A stuffy nose can feel like a tunnel that is partly blocked.'},
  {term:'rhinorrhea',parent:'a runny nose',kid:'a runny nose',visual:'💧',metaphor:'A runny nose can feel like a little leaky faucet.'},
  {term:'tolerating oral intake',parent:'able to eat or drink',kid:'able to eat or drink'},
  {term:'oral intake',parent:'eating and drinking',kid:'food and drinks'},
  {term:'complete blood count (CBC)',parent:'a blood test that counts blood cells',kid:'a test that counts cells in the blood',visual:'🔬',metaphor:'Imagine counting different kinds of tiny helpers in a team.'},
  {term:'complete blood count',parent:'a blood test that counts blood cells',kid:'a test that counts cells in the blood'},
  {term:'white blood cells',parent:'white blood cells (cells that help defend the body)',kid:'white blood cells (the body’s tiny guards)',visual:'🏰',metaphor:'Think of white blood cells as castle guards that help protect your body.'},
  {term:'red blood cells',parent:'red blood cells (cells that carry oxygen)',kid:'red blood cells (tiny oxygen carriers)',visual:'🚚',metaphor:'Think of red blood cells as delivery trucks carrying oxygen.'},
  {term:'platelets',parent:'platelets (tiny blood parts that help form clots)',kid:'platelets (tiny helpers that form clots)',visual:'🩹',metaphor:'Think of platelets as a repair team that helps plug a leak.'},
  {term:'hemoglobin concentration',parent:'the amount of hemoglobin in a given volume',kid:'the amount of hemoglobin in the sample',visual:'🎒',metaphor:'Hemoglobin is like a tiny backpack for oxygen.'},
  {term:'hemoglobin',parent:'hemoglobin (the oxygen-carrying protein in red blood cells)',kid:'hemoglobin (the part of blood cells that holds oxygen)',visual:'🎒',metaphor:'Hemoglobin is like a tiny backpack for oxygen.'},
  {term:'pulmonary assessment',parent:'lung examination',kid:'a check of the lungs'},
  {term:'respiratory function',parent:'how the breathing system works',kid:'how breathing works',visual:'🎈',metaphor:'Think of the lungs like soft balloons that fill with air.'},
  {term:'intermittent dyspnea',parent:'shortness of breath that comes and goes',kid:'feeling out of breath at times'},
  {term:'dyspnea',parent:'shortness of breath',kid:'feeling out of breath'},
  {term:'intermittent',parent:'off-and-on',kid:'on-and-off'},
  {term:'erythema',parent:'redness',kid:'red skin'},
  {term:'edema',parent:'swelling',kid:'swelling'},
  {term:'abdomen',parent:'belly',kid:'belly'},
  {term:'hematoma',parent:'a collection of blood outside a blood vessel',kid:'a pool of blood under tissue'},
  {term:'ecchymosis',parent:'bruising',kid:'a bruise'},
  {term:'pruritus',parent:'itching',kid:'itching'},
  {term:'emesis',parent:'vomiting',kid:'throwing up'},
  {term:'nausea',parent:'feeling sick to the stomach',kid:'feeling like throwing up'},
  {term:'myalgia',parent:'muscle pain',kid:'sore muscles'},
  {term:'cephalgia',parent:'headache',kid:'headache'},
  {term:'fatigue',parent:'tiredness',kid:'feeling tired'},
  {term:'auscultation',parent:'listening with a stethoscope',kid:'listening with a special tool'},
  {term:'radiograph',parent:'X-ray image',kid:'X-ray picture'},
  {term:'physical examination',parent:'physical checkup',kid:'checkup'},
  {term:'laboratory',parent:'lab',kid:'lab'},
  {term:'patient',parent:'patient',kid:'person'},
  {term:'underwent',parent:'had',kid:'had'},
  {term:'evaluated',parent:'checked',kid:'checked'},
  {term:'assessed',parent:'checked',kid:'checked'},
  {term:'experienced',parent:'had',kid:'had'},
  {term:'performed',parent:'done',kid:'done'},
  {term:'clinician',parent:'healthcare professional',kid:'care team member'},
  {term:'utilized',parent:'used',kid:'used'},
  {term:'approximately',parent:'about',kid:'about'}
];

const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const termMap = new Map(GLOSSARY.map(g => [g.term.toLowerCase(), g]));
const termPattern = GLOSSARY.map(g => g.term).sort((a,b)=>b.length-a.length).map(escapeRegex).join('|');
function termRegex() { return new RegExp('(?<![\\p{L}\\p{N}])(?:' + termPattern + ')(?![\\p{L}\\p{N}])', 'giu'); }
function matchingTerms(source) {
  const seen = new Set();
  return [...source.matchAll(termRegex())].map(m=>termMap.get(m[0].toLowerCase())).filter(g=>g && !seen.has(g.term) && seen.add(g.term));
}
export function protectReasons(text, inProtectedSection=false) {
  const reasons = RISK_RULES.filter(([,re])=>re.test(text)).map(([name])=>name);
  if (inProtectedSection || PROTECTED_HEADING.test(text.trim())) reasons.unshift('Protected clinical section');
  return [...new Set(reasons)];
}
export function segment(note) {
  if (typeof note !== 'string' || !note.trim()) throw new Error('Enter a medical note or choose a sample first.');
  if (note.length > MAX_CHARS) throw new Error('Please use a note of 12,000 characters or fewer.');
  const lines = note.split(/\r\n|\n|\r/).filter(line=>line.trim());
  if (lines.length > MAX_ROWS) throw new Error('Please use a note with 100 nonempty lines or fewer.');
  let protectedSection = false;
  return lines.map((source,index)=>{
    if (DESCRIPTIVE_HEADING.test(source.trim())) protectedSection = false;
    if (PROTECTED_HEADING.test(source.trim())) protectedSection = true;
    const reasons = protectReasons(source, protectedSection);
    return { id:index+1, source, protected:reasons.length>0, reasons, terms:matchingTerms(source).map(g=>g.term) };
  });
}
function adaptCase(original,replacement) {
  return /^[A-Z]/.test(original) ? replacement.charAt(0).toUpperCase()+replacement.slice(1) : replacement;
}
function rewrite(source,audience) {
  // Include an immediately preceding article when matching a glossary term.
  // Negative lookbehind avoids changing a word inside a larger token.
  const pattern=new RegExp('(?<![\\p{L}\\p{N}])(?:(a|an|the)\\s+)?(' + termPattern + ')(?![\\p{L}\\p{N}])','giu');
  return source.replace(pattern,(match,article,term)=>{
    const replacement=termMap.get(term.toLowerCase())[audience];
    if(!article)return adaptCase(term,replacement);
    if(replacement===termMap.get(term.toLowerCase()).term)return match;
    const introduced=replacement.match(/^(a|an|the)\s+(.+)$/i);
    let phrase;
    if(article.toLowerCase()==='the')phrase='the '+(introduced?introduced[2]:replacement);
    else if(introduced)phrase=replacement;
    else {
      const indefinite=/^(?:[aeiou]|x-ray)/i.test(replacement)?'an':'a';
      phrase=indefinite+' '+replacement;
    }
    return adaptCase(match,phrase);
  });
}
export function words(text) { return text.match(/[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu) || []; }
const SYLLABLE_EXCEPTIONS = {the:1,our:1,are:1,blood:1,white:1,one:1,two:1,three:1,people:2,patient:2,patients:2,medicine:3,fire:1,every:2,table:2,little:2,oxygen:3,pulmonary:4,hemoglobin:4,platelets:2,clinician:3};
export function syllableCount(input) {
  const word=input.toLowerCase().replace(/[^a-z]/g,'');
  if (!word) return 1;
  if (word in SYLLABLE_EXCEPTIONS) return SYLLABLE_EXCEPTIONS[word];
  if (word.length<=3) return 1;
  let stripped=word.replace(/(?:[^aeiouy]es|[^aeiouy]ed|[^aeiouy]e)$/,'').replace(/^y/,'');
  if (/[bcdfghjklmnpqrstvwxyz]le$/.test(word) && !/[aeiouy]le$/.test(stripped)) stripped+='e';
  return Math.max(1,(stripped.match(/[aeiouy]+/g)||[]).length);
}
export function readability(text) {
  const tokens=words(text);
  if (!tokens.length) return {words:0,sentences:0,syllables:0,grade:null,ease:null};
  // Approximate sentences, accounting for each nonempty line and decimal numbers.
  const nonempty=text.split(/\r\n|\n|\r/).filter(l=>words(l).length);
  const sentences=nonempty.reduce((n,s)=>n+Math.max(1,s.split(/(?<=[.!?])\s+(?=[\p{L}\p{N}])/u).filter(x=>words(x).length).length),0);
  const syllables=tokens.reduce((sum,w)=>sum+syllableCount(w),0);
  const asl=tokens.length/sentences, asw=syllables/tokens.length;
  return {words:tokens.length,sentences,syllables,grade:Math.round((0.39*asl+11.8*asw-15.59)*10)/10,ease:Math.round((206.835-1.015*asl-84.6*asw)*10)/10};
}
const numericTokens = s=>s.match(/[<>≤≥±+-]?\d+(?:[.,:/-]\d+)*(?:\s?%)?/g)||[];
function equalList(a,b){return JSON.stringify(a)===JSON.stringify(b);}
export function audit(rows,sourceRows) {
  const noDuplicate = new Set(rows.map(r=>r.id)).size===rows.length;
  const complete=rows.length===sourceRows.length && noDuplicate && sourceRows.every((s,i)=>rows[i]?.id===s.id && rows[i]?.source===s.source && typeof rows[i]?.parent==='string' && rows[i].parent.trim() && typeof rows[i]?.kid==='string' && rows[i].kid.trim());
  const protectedRows=sourceRows.filter(s=>s.protected);
  const preserved=protectedRows.filter(s=>{const r=rows.find(x=>x.id===s.id);return r?.parent===s.source && r?.kid===s.source;}).length;
  const numeric=sourceRows.filter(s=>numericTokens(s.source).length);
  const numericPreserved=numeric.filter(s=>{const r=rows.find(x=>x.id===s.id);return r && equalList(numericTokens(s.source),numericTokens(r.parent)) && equalList(numericTokens(s.source),numericTokens(r.kid));}).length;
  return {complete:Boolean(complete),rows:sourceRows.length,protected:protectedRows.length,preserved,numeric:numeric.length,numericPreserved,
    passed:Boolean(complete && preserved===protectedRows.length && numericPreserved===numeric.length)};
}
export function createLocalResult(note) {
  const sourceRows=segment(note);
  const rows=sourceRows.map(row=>({...row,parent:row.protected?row.source:rewrite(row.source,'parent'),kid:row.protected?row.source:rewrite(row.source,'kid'),ai:false}));
  return finalize(note,sourceRows,rows,'Local glossary',0);
}
function finalize(note,sourceRows,rows,mode,rejected) {
  const report=audit(rows,sourceRows);
  if(!report.passed) throw new Error('Structural checks failed. The original note has not been changed.');
  return {
    note,rows,mode,rejected,audit:report,
    changed:rows.filter(r=>r.parent!==r.source||r.kid!==r.source).length,
    metrics:{source:readability(note),parent:readability(rows.map(r=>r.parent).join('\n')),kid:readability(rows.map(r=>r.kid).join('\n'))},
    analogies:matchingTerms(note).filter(g=>g.metaphor).map(({term,visual,metaphor})=>({term,visual,metaphor})),
    glossary:matchingTerms(note).filter(g=>g.term!==g.parent).map(({term,parent})=>({term,meaning:parent}))
  };
}
// Only non-protected lines with recognized descriptive terms are submitted to AI.
// All outputs are still drafts and shown with the corresponding source.
export function eligibleForAI(result) {
  return result.rows.filter(r=>!r.protected && r.terms.length && r.source.length<=1000).slice(0,40).map(({id,source})=>({id,source}));
}
function validCandidate(text,source) {
  return typeof text==='string' && text.trim().length>0 && text.length<=Math.max(500,source.length*4)
    && !/[\r\n\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)
    && equalList(numericTokens(source),numericTokens(text))
    && !protectReasons(text).length;
}
export function applyAICandidates(local,candidates) {
  const eligible=new Set(eligibleForAI(local).map(r=>r.id));
  if(!Array.isArray(candidates)) throw new Error('The AI response did not match the expected format.');
  const byId=new Map(); const duplicates=new Set();
  for(const c of candidates) {
    if(!c || !Number.isInteger(c.id) || !eligible.has(c.id)) continue;
    if(byId.has(c.id)) duplicates.add(c.id);
    byId.set(c.id,c);
  }
  let rejected=0,accepted=0;
  const rows=local.rows.map(r=>{
    if(!eligible.has(r.id)) return r;
    const c=byId.get(r.id);
    if(!c || duplicates.has(r.id) || !validCandidate(c.parent,r.source) || !validCandidate(c.kid,r.source)) {rejected++;return r;}
    accepted++;
    return {...r,parent:c.parent.trim(),kid:c.kid.trim(),ai:true};
  });
  return finalize(local.note,segment(local.note),rows,accepted?'AI-assisted draft':'Local glossary',rejected);
}
export function exportReport(result) {
  const lines=['CLARITYCARE — EDUCATIONAL DRAFT','Not medical advice. Use the original note and review all wording with a clinician. Automated checks are structural, not medical fact-checking.','', 'MODE: '+result.mode, 'SOURCE NOTE (verbatim)',result.note,''];
  for(const key of ['parent','kid']){
    lines.push(key==='parent'?'FOR PARENTS':'FOR KIDS — ADULTS SHOULD READ PROTECTED LINES');
    for(const r of result.rows) {
      lines.push('['+r.id+'] '+(r.protected?'[Original wording] ':r.ai?'[AI draft] ':'')+r[key]);
      if(!r.protected && r[key]!==r.source) lines.push('  Source: '+r.source);
    }
    lines.push('Estimated grade: '+(result.metrics[key].grade??'N/A')+' | Reading ease: '+(result.metrics[key].ease??'N/A'),'');
  }
  const a=result.audit;
  lines.push('STRUCTURAL CHECKS', 'Source rows represented: '+a.rows, 'Flagged rows copied exactly in both views: '+a.preserved+'/'+a.protected,'Numeric rows preserved: '+a.numericPreserved+'/'+a.numeric,'', 'ILLUSTRATIVE METAPHORS (not literal medical facts)',...result.analogies.map(a=>a.term+': '+a.metaphor),'');
  return lines.join('\n');
}
