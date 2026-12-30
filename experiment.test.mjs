import test from 'node:test';
import assert from 'node:assert/strict';
import {CONFIG,MODELS,CONDITIONS,generateBlocks,perturb,checkDataset,motifBank,features,
  oracleLabel,fit,probability,evaluate,fxDemo,summarize,runSeed,toCsv} from './experiment.mjs';

test('factorial generator is deterministic with exact balanced counts and matched motif marginals',()=>{
  const opts={seed:112,blocks:12,split:'test'};
  const a=generateBlocks(opts),b=generateBlocks(opts);
  assert.deepEqual(a,b);
  assert.equal(a.length,48);
  assert.deepEqual(checkDataset(a).classCounts,[24,24]);
  assert.equal(checkDataset(a).spikesPerTrial,4);
  assert.ok(a.every(r=>r.label===Number(r.directions[0]===r.directions[1])));
  assert.notDeepEqual(a,generateBlocks({...opts,seed:113}));
});
test('all perturbations preserve counts, per-label motif marginals, identity and bounds',()=>{
  const clean=generateBlocks({seed:23,blocks:40,split:'test'});
  for(const condition of CONDITIONS){
    const a=perturb(clean,condition,7),b=perturb(clean,condition,7);
    assert.deepEqual(a,b);
    assert.ok(checkDataset(a).marginalsExactlyMatched);
    assert.deepEqual(a.map(r=>[r.id,r.label]),clean.map(r=>[r.id,r.label]));
  }
});
test('independent phase translations preserve order and stationary coincidence features',()=>{
  const rows=generateBlocks({seed:7,blocks:20,split:'test'});
  const shifted=perturb(rows,'phase-shift',90);
  rows.forEach((r,i)=>{
    assert.equal(oracleLabel(r.motifs),oracleLabel(shifted[i].motifs));
    assert.deepEqual(features(r.motifs,'lif-context'),features(shifted[i].motifs,'lif-context'));
    assert.deepEqual(features(r.motifs,'leaky-context'),features(shifted[i].motifs,'leaky-context'));
  });
});
test('motif bank encodes order, not absolute time; simultaneous event is ambiguous',()=>{
  assert.deepEqual(motifBank({a:12,b:20}).spikes,[1,0]);
  assert.deepEqual(motifBank({a:20,b:12}).spikes,[0,1]);
  assert.deepEqual(motifBank({a:12,b:12}).spikes,[0,0]);
  assert.deepEqual(motifBank({a:12,b:20}),motifBank({a:47,b:55}));
  assert.equal(oracleLabel([{a:12,b:12},{a:80,b:90}]),null);
});
test('count/reset controls cannot identify relational label and all readouts match parameter size',()=>{
  const rows=generateBlocks({seed:16,blocks:32,split:'train'});
  for(const model of MODELS){
    const f=fit(rows,model);
    assert.equal(f.w.length,CONFIG.features+1);
    assert.ok(f.w.every(Number.isFinite));
    assert.equal(features(rows[0].motifs,model).length,CONFIG.features);
    assert.deepEqual(f,fit(rows,model));
    if(model==='count-only'||model==='lif-reset')assert.equal(evaluate(rows,m=>probability(f,m)).accuracy,0.5);
  }
});
test('order scramble yields exactly chance for any deterministic fitted readout',()=>{
  const clean=generateBlocks({seed:2,blocks:20,split:'test'});
  const train=generateBlocks({seed:3,blocks:20,split:'train'});
  const scrambled=perturb(clean,'order-scramble',9);
  for(const model of MODELS){
    const f=fit(train,model);
    assert.equal(evaluate(scrambled,m=>probability(f,m)).accuracy,0.5);
  }
});
test('intentional motif marginal leak is rejected',()=>{
  const rows=generateBlocks({seed:16,blocks:4,split:'test'});
  rows[0].motifs[0].a++;
  assert.throws(()=>checkDataset(rows),/marginal/);
});
test('synthetic FX mapping uses four quote events per trial with positive spread and no price forecast',()=>{
  const rows=generateBlocks({seed:22,blocks:4,split:'test'});
  const f=fit(generateBlocks({seed:23,blocks:4,split:'train'}),'lif-context');
  const demo=fxDemo(rows,f);
  assert.equal(demo.length,32);
  assert.ok(demo.every(r=>r.spread_pips>0&&['ASK_UPDATE','BID_UPDATE'].includes(r.event)));
  assert.deepEqual(new Set(demo.map(r=>r.trial)).size,8);
  assert.ok(!Object.keys(demo[0]).some(k=>/return|pnl|trade/.test(k)));
});
test('summary reports actual sample means and sample SD without forced positive result',()=>{
  const rows=[{model:'x',condition:'x',accuracy:0.25,logLoss:0.9,oracleTouchedTie:0,oracleOrderAgreement:1},
    {model:'x',condition:'x',accuracy:0.75,logLoss:0.4,oracleTouchedTie:0,oracleOrderAgreement:1}];
  const s=summarize(rows)[0];
  assert.equal(s.meanAccuracy,0.5);assert.equal(s.meanLogLoss,0.65);
  assert.ok(Math.abs(s.accuracySampleSd-Math.sqrt(0.125))<1e-10);
});

