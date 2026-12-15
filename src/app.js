import {createLocalResult, eligibleForAI, applyAICandidates, exportReport, MAX_CHARS} from './engine.js?v=1.0.1';
import {samples} from './samples.js?v=1.0.1';

const $=id=>document.getElementById(id);
const note=$('note'), formError=$('input-error'), translate=$('translate');
const tabs=['parent','kid','audit'];
let result=null, selected='parent', sampleId='', controller=null, generation=0, aiConfigured=false;

function el(tag,cls,text) {
  const n=document.createElement(tag);
  if(cls) n.className=cls;
  if(text!==undefined) n.textContent=text;
  return n;
}
function append(parent,...nodes){parent.append(...nodes);return parent;}
function error(message='') {formError.textContent=message;formError.hidden=!message;}
function status(message,neutral=false) {
  const span=el('span','tiny-dot');
  $('result-status').replaceChildren(span,document.createTextNode(' '+message));
  $('result-status').classList.toggle('neutral',neutral);
}
function updateCount() {$('char-count').textContent=note.value.length.toLocaleString()+' / '+MAX_CHARS.toLocaleString();}
function mode(){return document.querySelector('input[name="mode"]:checked').value;}
function setBusy(busy){
  translate.disabled=busy;
  translate.textContent=busy?'Generating draft…':'✦  Simplify note  →';
  $('results').setAttribute('aria-busy',String(busy));
}
function invalidate(){
  generation++;
  if(controller) controller.abort();
  controller=null;
  result=null;
  setBusy(false); error();
  $('results').hidden=true;$('empty-state').hidden=false;
  $('action-status').textContent='';
  status('Ready',true);
}
function selectSample(id){
  const sample=samples.find(s=>s.id===id);
  if(!sample)return;
  invalidate();sampleId=sample.id;note.value=sample.text;$('examples').value=sample.id;updateCount();
  // A selected sample is immediately explorable locally, without a network request.
  result=createLocalResult(note.value);render(result);
}
function sourceDetails(row){
  const d=el('details');
  d.append(el('summary',null,'View original line'),el('p',null,row.source));
  return d;
}
function rowView(row,audience){
  const item=el('li','translation-row'+(row.protected?' protected':''));
  if(row.protected) item.append(el('div','row-label',audience==='kid'?'Ask an adult · Original wording':'Preserved clinical wording'));
  else if(row.ai) item.append(el('div','row-label ai','AI draft · review source'));
  const content=el('div','row-top');
  append(content,el('span','source-id',String(row.id).padStart(2,'0')),el('p',null,row[audience]));
  item.append(content);
  if(row[audience]!==row.source) item.append(sourceDetails(row));
  return item;
}
function viewIntro(title,subtitle) {return append(el('div','view-intro'),el('h3',null,title),el('p',null,subtitle));}
function renderAudience(audience){
  const view=$('view-'+audience);
  const kid=audience==='kid';
  view.replaceChildren(viewIntro(kid?'An explanation for kids':'A plain-English explanation',
    kid?'Read this together with an adult. The comparisons below are illustrations, not diagnoses.':'Recognized medical terms are simplified. Flagged lines keep the clinician’s exact wording.'));
  const list=el('ol','translation-list');
  result.rows.forEach(r=>list.append(rowView(r,audience)));
  view.append(list);
  if(kid && result.analogies.length){
    view.append(el('h4','section-subtitle','Imagine it like this'));
    const grid=el('div','analogy-grid');
    for(const g of result.analogies) {
      const icon=el('span','analogy-icon',g.visual);icon.setAttribute('aria-hidden','true');
      grid.append(append(el('article','analogy-card'),icon,append(el('div'),el('strong',null,g.term),el('p',null,g.metaphor))));
    }
    view.append(grid);
  }
  if(!kid && result.glossary.length){
    view.append(el('h4','section-subtitle','Medical words in this note'));
    const glossary=el('dl','glossary');
    for(const g of result.glossary)glossary.append(el('dt',null,g.term),el('dd',null,g.meaning));
    view.append(glossary);
  }
  if(!result.changed) view.append(el('p','metric-note','No safe glossary substitutions were made. The original wording remains visible; ask your care team to explain unfamiliar terms.'));
}
function renderAudit(){
  const view=$('view-audit'), a=result.audit;
  view.replaceChildren(viewIntro('Review the source checks','These are deterministic structural checks, not medical fact-checking or clinical approval.'));
  const banner=el('div','audit-banner');
  append(banner,el('strong',null,a.passed?'✓  Structural checks passed':'Review required'),
    el('p',null,'Every source line is represented. All lines flagged by the heuristic are copied exactly in both versions. Unrecognized warnings are possible.'));
  view.append(banner);
  const stats=el('div','audit-table');
  const data=[['Source lines represented',a.complete?a.rows+' / '+a.rows:'Incomplete'],['Flagged lines retained exactly',a.protected?a.preserved+' / '+a.protected:'None flagged'],['Lines with numeric tokens retained',a.numeric?a.numericPreserved+' / '+a.numeric:'None detected'],['Lines with wording changed',result.changed+' / '+a.rows]];
  if(result.mode==='AI-assisted draft'||result.rejected)data.push(['AI lines falling back to local wording',String(result.rejected)]);
  for(const [label,val] of data)stats.append(append(el('div','audit-line'),el('span',null,label),el('strong',null,val)));
  view.append(stats,el('h4','section-subtitle','Line-by-line comparison'));
  for(const r of result.rows){
    const d=el('details','audit-row');
    const label='Line '+r.id+' · '+(r.protected?'Exact copy':r.ai?'AI draft':r.parent!==r.source||r.kid!==r.source?'Glossary rewrite':'Unchanged');
    d.append(el('summary',null,label));
    if(r.reasons.length)d.append(el('p',null,'Flagged for: '+r.reasons.join('; ')));
    d.append(el('p',null,'Original: '+r.source),el('p',null,'Parent: '+r.parent),el('p',null,'Kid: '+r.kid));
    view.append(d);
  }
  view.append(el('h4','section-subtitle','Complete original note'),el('pre','source-text',result.note));
}
function fmt(n){return n===null?'—':Math.max(0,n).toFixed(1);}
function updateMetrics(){
  if(!result)return;
  const target=selected==='kid'?'kid':'parent';
  $('source-grade').textContent=fmt(result.metrics.source.grade);
  $('target-grade-label').textContent=target==='kid'?'Kid grade':'Parent grade';
  $('target-grade').textContent=fmt(result.metrics[target].grade);
  const ease=result.metrics[target].ease;
  $('reading-ease').textContent='Reading ease '+(ease===null?'—':ease.toFixed(1));
  const a=result.audit;
  $('retained').textContent=a.protected?a.preserved+'/'+a.protected:'None';
}
function showTab(key,focus=false){
  selected=key;
  for(const t of tabs){
    const active=t===key, tab=$('tab-'+t);
    tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
    $('view-'+t).hidden=!active;
  }
  if(focus)$('tab-'+key).focus();
  $('copy').hidden=key==='audit';$('action-status').textContent='';
  updateMetrics();
}
function render(r){
  result=r;
  $('empty-state').hidden=true;$('results').hidden=false;
  renderAudience('parent');renderAudience('kid');renderAudit();
  showTab(selected);
  status(sampleId?(r.mode==='AI-assisted draft'?'AI sample draft':'Fictional sample'):(r.mode==='AI-assisted draft'?'AI draft':'Local result'));
}
async function run(){
  const snapshot=note.value;
  let local;
  try{local=createLocalResult(snapshot);}catch(e){error(e.message);return;}
  error();
  const token=++generation;
  if(controller)controller.abort();
  controller=null;
  if(mode()==='local'){render(local);return;}
  if(!aiConfigured){error('AI is not configured. Select Local glossary.');return;}
  if(!$('consent').checked){error('Please confirm that the text is fictional or de-identified before using AI.');return;}
  const eligible=eligibleForAI(local);
  if(!eligible.length){render(local);$('action-status').textContent='No eligible lines were found; local wording was used.';return;}
  controller=new AbortController();
  setBusy(true);status('Generating…',true);
  try{
    const response=await fetch('./api/explain',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({consent:true,rows:eligible}),signal:controller.signal,cache:'no-store'});
    if(!response.ok) throw new Error('AI provider unavailable or request rejected.');
    const data=await response.json();
    const output=applyAICandidates(local,data.rows);
    if(token!==generation)return;
    render(output);
    if(output.rejected)$('action-status').textContent=output.rejected+' AI line(s) did not pass checks; local wording was retained.';
  }catch(e){
    if(token!==generation)return;
    render(local);
    $('action-status').textContent='AI could not complete the request. The local explanation is shown instead.';
  }finally{if(token===generation){controller=null;setBusy(false);}}
}
function audienceText(){
  if(!result)return '';
  return ['ClarityCare — educational draft, not medical advice.', 'Review the original clinical instructions with a healthcare professional.','',
    ...result.rows.map(r=>'['+r.id+'] '+(r.protected?'[Original wording] ':r.ai?'[AI draft] ':'')+r[selected]+(r[selected]!==r.source?'\nSource: '+r.source:''))].join('\n');
}
async function copy(){
  if(!result || selected==='audit')return;
  try{
    await navigator.clipboard.writeText(audienceText());
    $('action-status').textContent='Explanation copied.';
  }catch{
    const box=el('textarea','clipboard-fallback',audienceText());
    box.value=audienceText();document.body.append(box);box.select();
    try{if(!document.execCommand('copy'))throw new Error();$('action-status').textContent='Explanation copied.';}
    catch{$('action-status').textContent='Copy is unavailable in this browser. Download the report instead.';}
    finally{box.remove();}
  }
}
function download(){
  if(!result)return;
  const blob=new Blob([exportReport(result)],{type:'text/plain;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=el('a');
  a.href=url;a.download='claritycare-report.txt';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  $('action-status').textContent='Report prepared for download. It contains the original note; store it carefully.';
}
async function loadFile(file){
  if(!file)return;
  if(!/\.txt$/i.test(file.name)||file.size>MAX_CHARS*4){error('Choose a .txt file no larger than 48 KB.');return;}
  const previous=generation;
  try{
    const contents=await file.text();
    if(generation!==previous)return;
    if(contents.includes('\u0000')||contents.length>MAX_CHARS||!contents.trim()){
      error('Choose a nonempty UTF-8 text file with at most 12,000 characters.');return;
    }
    invalidate();sampleId='';$('examples').value='';note.value=contents;updateCount();note.focus();
  }catch{error('The selected text file could not be read.');}
}
note.addEventListener('input',()=>{invalidate();sampleId='';$('examples').value='';updateCount();});
$('examples').addEventListener('change',e=>{if(e.target.value)selectSample(e.target.value);});
$('clear').addEventListener('click',()=>{invalidate();note.value='';sampleId='';$('examples').value='';$('consent').checked=false;updateCount();note.focus();});
$('file').addEventListener('change',async e=>{await loadFile(e.target.files[0]);e.target.value='';});
$('file').addEventListener('focus',()=>$('file').previousElementSibling.classList.add('focused'));
$('file').addEventListener('blur',()=>$('file').previousElementSibling.classList.remove('focused'));
document.querySelectorAll('input[name=mode]').forEach(input=>input.addEventListener('change',()=>{
  if(controller)invalidate();
  $('consent-row').hidden=mode()!=='ai';
  $('consent').checked=false;error();
}));
translate.addEventListener('click',run);
$('copy').addEventListener('click',copy);$('download').addEventListener('click',download);
tabs.forEach(t=>{
  const tab=$('tab-'+t);
  tab.addEventListener('click',()=>showTab(t));
  tab.addEventListener('keydown',e=>{
    const i=tabs.indexOf(t);
    const target=e.key==='ArrowRight'?tabs[(i+1)%tabs.length]:e.key==='ArrowLeft'?tabs[(i+tabs.length-1)%tabs.length]:e.key==='Home'?tabs[0]:e.key==='End'?tabs[tabs.length-1]:null;
    if(target){e.preventDefault();showTab(target,true);}
  });
});
$('about-button').addEventListener('click',()=>$('about').showModal());
$('close-about').addEventListener('click',()=>$('about').close());
$('done-about').addEventListener('click',()=>$('about').close());
$('about').addEventListener('click',e=>{if(e.target===$('about'))$('about').close();});
async function checkAI(){
  // A Pages/static deployment has no backend. Local mode never transmits notes.
  if(!['127.0.0.1','localhost','[::1]'].includes(location.hostname))return;
  try{
    const r=await fetch('./api/config',{cache:'no-store',signal:AbortSignal.timeout(4000)});
    if(!r.ok)return;
    const cfg=await r.json();
    if(cfg.aiEnabled===true){aiConfigured=true;$('ai-radio').disabled=false;$('ai-status').textContent='Optional OpenAI model · consent required';}
  }catch{ /* The local glossary still works. */ }
}
selectSample('discharge');checkAI();
