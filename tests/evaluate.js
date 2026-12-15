import {createLocalResult} from '../src/engine.js';
import {fixtures} from './fixtures.js';
import {samples} from '../src/samples.js';
let tp=0,fp=0,tn=0,fn=0,exact=0,required=0;
for (const f of fixtures) {
  const row=createLocalResult(f.text).rows[0];
  if(f.protected){
    required++;if(row.parent===f.text&&row.kid===f.text)exact++;
    if(row.protected)tp++;else fn++;
  }else if(row.protected)fp++;else tn++;
}
console.log('Synthetic regression suite (not a clinical benchmark)');
console.log(JSON.stringify({cases:fixtures.length,requiredExact:required,exactInBoth:exact,detector:{tp,fp,tn,fn,recall:tp/(tp+fn),precision:tp/(tp+fp)}},null,2));
console.table(samples.map(s=>{
  const r=createLocalResult(s.text);
  return {sample:s.label,sourceGrade:r.metrics.source.grade,parentGrade:r.metrics.parent.grade,kidGrade:r.metrics.kid.grade,flagged:r.audit.protected,retained:r.audit.preserved};
}));
if(fn||exact!==required)process.exitCode=1;
