import test from 'node:test';
import assert from 'node:assert/strict';
import {segment,createLocalResult,readability,syllableCount,eligibleForAI,applyAICandidates,audit,exportReport,MAX_CHARS} from '../src/engine.js';
import {samples} from '../src/samples.js';
import {fixtures} from './fixtures.js';

for(const fixture of fixtures) {
  test('labeled fixture: '+fixture.name,()=>{
    const r=createLocalResult(fixture.text);
    assert.equal(r.rows[0].protected,fixture.protected);
    assert.equal(r.audit.passed,true);
    if(fixture.protected){
      assert.equal(r.rows[0].parent,fixture.text);
      assert.equal(r.rows[0].kid,fixture.text);
    }
  });
}
test('all sample notes preserve every line and include actual explanations',()=>{
  for(const s of samples){
    const result=createLocalResult(s.text);
    assert.equal(result.note,s.text);
    assert.ok(result.changed>0);
    assert.ok(result.audit.complete);
    assert.ok(result.audit.passed);
    assert.equal(result.rows.length,segment(s.text).length);
    assert.equal(result.audit.preserved,result.audit.protected);
    assert.ok(result.metrics.source.words>0);
  }
});
test('medication section stays protected on following lines',()=>{
  const r=createLocalResult('Medications:\nExampleDrug\nThe patient was evaluated.\nHistory: nasal congestion.');
  assert.deepEqual(r.rows.map(x=>x.protected),[true,true,true,false]);
  assert.equal(r.rows[2].parent,r.rows[2].source);
});
test('complete source including whitespace and blank lines is retained',()=>{
  const source='  The patient had rhinorrhea.  \r\n\r\n  No symptoms.';
  const r=createLocalResult(source);
  assert.equal(r.note,source);
  assert.equal(r.rows[1].source,'  No symptoms.');
  assert.equal(r.rows.length,2);
});
test('nested glossary phrases and capitalization are handled without repeated replacement',()=>{
  const r=createLocalResult('Complete blood count (CBC) was performed.\nWhite blood cells.');
  assert.match(r.rows[0].parent,/^A blood test that counts blood cells was done\./);
  assert.match(r.rows[1].kid,/^White blood cells \(the body’s tiny guards\)/);
  assert.equal(r.analogies.some(g=>g.term==='white blood cells'),true);
});
test('rejects empty, oversized and over-line-limit input',()=>{
  assert.throws(()=>segment('  \n '),/Enter/);
  assert.throws(()=>segment('A'.repeat(MAX_CHARS+1)),/12,000/);
  assert.throws(()=>segment(Array(101).fill('line').join('\n')),/100/);
  assert.throws(()=>segment(null),/Enter/);
});
test('unknown terms are not invented',()=>{
  const source='Unusual acronym XYZZY.';
  const result=createLocalResult(source);
  assert.equal(result.rows[0].parent,source);
  assert.equal(result.rows[0].kid,source);
  assert.equal(result.changed,0);
});
test('readability formula known case',()=>{
  const r=readability('The cat sat.');
  assert.equal(r.words,3);assert.equal(r.sentences,1);assert.equal(r.syllables,3);
  assert.equal(r.grade,-2.6);assert.equal(r.ease,119.2);
  assert.equal(readability('').grade,null);
  assert.equal(syllableCount('hemoglobin'),4);
});
test('multiple sentences and lines are scored',()=>{
  const r=readability('The cat sat. The dog ran.\nThe bird flew.');
  assert.equal(r.sentences,3);assert.equal(r.words,9);
});
test('audit fails on removed, duplicate or modified protected rows',()=>{
  const sourceRows=segment('The patient experienced rhinorrhea.\nDo not change the dose.');
  const r=createLocalResult(sourceRows.map(x=>x.source).join('\n'));
  assert.equal(audit(r.rows.slice(0,1),sourceRows).passed,false);
  assert.equal(audit([r.rows[0],r.rows[0]],sourceRows).passed,false);
  assert.equal(audit([r.rows[0],{...r.rows[1],kid:'Change the dose.'}],sourceRows).passed,false);
});
test('AI eligibility excludes protected and unknown lines',()=>{
  const r=createLocalResult('The patient experienced rhinorrhea.\nDo not change the dose.\nUnknown terminology.');
  assert.deepEqual(eligibleForAI(r),[{id:1,source:'The patient experienced rhinorrhea.'}]);
});
test('AI accepts a well-formed candidate and preserves protected lines',()=>{
  const local=createLocalResult('The patient experienced rhinorrhea.\nDo not change the dose.');
  const r=applyAICandidates(local,[{id:1,parent:'The patient had a runny nose.',kid:'The person had a runny nose.'},{id:2,parent:'Change it.',kid:'Change it.'}]);
  assert.equal(r.mode,'AI-assisted draft');
  assert.equal(r.rows[0].ai,true);
  assert.equal(r.rows[1].parent,local.rows[1].source);
  assert.equal(r.audit.passed,true);
});
test('AI rejects new numbers, instructions, duplicate IDs and missing output',()=>{
  const local=createLocalResult('The patient experienced rhinorrhea.');
  const good={id:1,parent:'The patient had a runny nose.',kid:'A runny nose.'};
  for(const candidates of [[{...good,parent:'The patient had 3 symptoms.'}],[{...good,kid:'Take a pill.'}],[good,good],[],[{...good,parent:'  '}],[{...good,parent:'Line\nTwo'}]]){
    const result=applyAICandidates(local,candidates);
    assert.equal(result.mode,'Local glossary');
    assert.equal(result.rejected,1);
    assert.equal(result.rows[0].parent,local.rows[0].parent);
  }
  assert.throws(()=>applyAICandidates(local,{rows:[]}),/format/);
});
test('report includes both audiences and source, no clinical validation claim',()=>{
  const r=createLocalResult(samples[0].text), report=exportReport(r);
  assert.ok(report.includes('FOR PARENTS'));
  assert.ok(report.includes('FOR KIDS'));
  assert.ok(report.includes(r.note));
  assert.ok(report.includes('structural, not medical fact-checking'));
});
test('article-aware rewrites avoid duplicate articles and retain definite wording',()=>{
  const r=createLocalResult('The patient was evaluated for a viral upper respiratory infection.\nThe patient experienced the nasal congestion.\nA radiograph was performed.');
  assert.equal(r.rows[0].parent,'The patient was checked for a virus infection in the upper airways.');
  assert.equal(r.rows[0].kid,'The person was checked for a virus infection in the nose or throat.');
  assert.equal(r.rows[1].parent,'The patient had the stuffy nose.');
  assert.equal(r.rows[2].parent,'An X-ray image was done.');
});
test('compound clinical terms are rewritten as complete phrases',()=>{
  const r=createLocalResult('The laboratory assessed hemoglobin concentration.\nThe patient described intermittent dyspnea.');
  assert.equal(r.rows[0].kid,'The lab checked the amount of hemoglobin in the sample.');
  assert.equal(r.rows[1].kid,'The person described feeling out of breath at times.');
});
