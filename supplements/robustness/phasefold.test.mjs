import test from 'node:test';
import assert from 'node:assert/strict';
import {checkDataset,generateBlocks} from './original-experiment.mjs';
import {TAUS,TEMPERATURES,makeSplit,dataConditions,memoryFactor,feature,fitReadout,logits,score,chooseTemperature,remapOnsets} from './phasefold.mjs';

test('predeclared new held-out clean supports and independent split IDs',()=>{
  const tr=makeSplit(11,'train',16),v=makeSplit(11,'validation',16),t=makeSplit(11,'test',16);
  const ids=new Set([...tr,...v,...t].map(r=>r.id));
  assert.equal(ids.size,tr.length+v.length+t.length);
  for(const r of t){assert.ok(Math.min(r.motifs[0].a,r.motifs[0].b)>=41);assert.ok(Math.min(r.motifs[1].a,r.motifs[1].b)>=104);}
  assert.deepEqual(t,makeSplit(11,'test',16));
});
test('fresh remaps preserve exact count and motif marginals at every perturbation',()=>{
  for(const split of ['validation','test']){
    const rows=makeSplit(47,split,32);
    for(const [,r] of dataConditions(rows,47,split))assert.ok(checkDataset(r).marginalsExactlyMatched);
  }
});
test('finite first-memory decay is monotonic, frozen memory factor is one',()=>{
  const m=[{a:24,b:30},{a:90,b:96}];
  const values=TAUS.map(t=>memoryFactor(m,t));
  assert.ok(values.every((v,i)=>i===0||v>values[i-1]));
  assert.equal(values.at(-1),1);
});
test('same feature budget for LIF, analog and controls; finite decay affects only first-context and cross terms',()=>{
  const m=[{a:24,b:30},{a:90,b:96}];
  for(const f of ['lif','analog','count-only','lif-reset']){
    for(const t of TAUS)assert.equal(feature(m,f,t).length,8);
  }
  for(const f of ['lif','analog']){
    const frozen=feature(m,f,'frozen'),decayed=feature(m,f,24);
    assert.deepEqual(frozen.slice(2,4),decayed.slice(2,4));
    assert.ok(decayed[0]<frozen[0]);
  }
});
test('temperature scaling never changes threshold class and calibration chooses only declared grid',()=>{
  const z=[-2,-1,-1e-16,1e-16,.5,2],y=[0,1,0,1,0,1];
  for(const t of TEMPERATURES)assert.equal(score(z,y,t).accuracy,score(z,y,1).accuracy);
  const train=makeSplit(11,'train',8),val=dataConditions(makeSplit(11,'validation',8),11,'validation');
  const f=fitReadout(train,'analog',24),a=chooseTemperature(f,val),b=chooseTemperature(f,val);
  assert.deepEqual(a,b);assert.ok(TEMPERATURES.includes(a.temperature));assert.equal(a.scores.length,TEMPERATURES.length);
});
test('count/reset and order-scramble deny label information under matched construction',()=>{
  const train=makeSplit(11,'train',12),testData=dataConditions(makeSplit(11,'test',12),11,'test');
  for(const f of ['count-only','lif-reset','lif','analog']){
    const model=fitReadout(train,f,'frozen');
    for(const [c,r] of testData){
      const result=score(logits(model,r),r.map(x=>x.label),2);
      if(f==='count-only'||f==='lif-reset'||c==='order-scramble')assert.equal(result.accuracy,.5);
    }
  }
});

