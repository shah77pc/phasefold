import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SEEDS = [11, 23, 47, 71, 97];
export const MODELS = ['lif-context','lif-reset','leaky-context','count-only','absolute-bin'];
export const CONDITIONS = ['heldout-clean','phase-shift','jitter-4','jitter-10','order-scramble'];
export const CONFIG = Object.freeze({
  timelineMs:128, boundaryMs:64, trainBlocks:256, validationBlocks:64, testBlocks:128,
  trainOnsets:[[12,22],[68,78]], heldoutOnsets:[[34,40],[94,100]], gapMs:[4,10],
  features:8, epochs:300, learningRate:0.25, l2:0.001, threshold:0.9,
  eligibilityTauMs:10, membraneTauMs:3, seeds:SEEDS
});

export function rng(seed) {
  let x = seed >>> 0;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = x;
    t = Math.imul(t ^ t>>>15, t|1);
    t ^= t + Math.imul(t ^ t>>>7,t|61);
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
const int = (r,a,b) => a + Math.floor(r()*(b-a+1));
const average = x => x.reduce((a,b)=>a+b,0)/x.length;
const clone = x => structuredClone(x);
const same = (a,b) => a===b ? 1 : 0;

export function generateBlocks({seed,blocks,split}) {
  const random=rng(seed), onsets=split==='test'?CONFIG.heldoutOnsets:CONFIG.trainOnsets;
  const rows=[];
  for(let block=0;block<blocks;block++){
    const t=[int(random,...onsets[0]),int(random,...onsets[1])];
    const gaps=[int(random,...CONFIG.gapMs),int(random,...CONFIG.gapMs)];
    for(const first of [0,1]) for(const second of [0,1]){
      const directions=[first,second];
      const motifs=directions.map((d,i)=>d===0?{a:t[i],b:t[i]+gaps[i]}:{a:t[i]+gaps[i],b:t[i]});
      rows.push({id:`${split}-${seed}-${block}-${first}${second}`,
        block,directions,label:same(first,second),motifs});
    }
  }
  checkDataset(rows);
  return rows;
}

// Reuse exactly one nuisance vector per block. The four latent combinations
// therefore retain identical *entire motif time-pair marginals* by label.
export function perturb(rows, condition, seed) {
  const out=clone(rows), random=rng(seed), nuisance=new Map();
  for(const r of out){
    if(!nuisance.has(r.block)){
      if(condition==='phase-shift') nuisance.set(r.block,[int(random,-6,6),int(random,-6,6)]);
      else if(condition==='jitter-4'||condition==='jitter-10'){
        const range=condition==='jitter-4'?4:10;
        nuisance.set(r.block,Array.from({length:4},()=>int(random,-range,range)));
      } else if(condition==='order-scramble') nuisance.set(r.block,[int(random,0,1),int(random,0,1)]);
      else if(condition==='heldout-clean') nuisance.set(r.block,[]);
      else throw Error('unknown condition');
    }
    const n=nuisance.get(r.block);
    if(condition==='phase-shift') r.motifs.forEach((m,i)=>{m.a+=n[i];m.b+=n[i];});
    else if(condition.startsWith('jitter-')) r.motifs.forEach((m,i)=>{m.a+=n[2*i];m.b+=n[2*i+1];});
    else if(condition==='order-scramble') r.motifs.forEach((m,i)=>{
      const lo=Math.min(m.a,m.b),hi=Math.max(m.a,m.b);
      m.a=n[i]===0?lo:hi;m.b=n[i]===0?hi:lo;
    });
  }
  checkDataset(out);
  return out;
}

export function checkDataset(rows) {
  if(!rows.length||rows.length%4!==0) throw Error('expected nonempty balanced blocks');
  const ids=new Set();
  let balance=[0,0], marginal=[new Map(),new Map()];
  const byBlock=new Map();
  for(const r of rows){
    if(ids.has(r.id)) throw Error('duplicate row ID'); ids.add(r.id);
    if(![0,1].includes(r.label)) throw Error('invalid label');
    balance[r.label]++;
    if(r.motifs.length!==2) throw Error('two motifs required');
    if(!byBlock.has(r.block)) byBlock.set(r.block,[]);
    byBlock.get(r.block).push(r);
    for(let i=0;i<2;i++){
      const m=r.motifs[i],low=i*CONFIG.boundaryMs,high=(i+1)*CONFIG.boundaryMs;
      if(m.a<low||m.b<low||m.a>=high||m.b>=high||!Number.isInteger(m.a)||!Number.isInteger(m.b)) throw Error('event left slot');
      const key=`${i}/${m.a}/${m.b}`;
      marginal[r.label].set(key,(marginal[r.label].get(key)||0)+1);
    }
  }
  if(balance[0]!==balance[1]) throw Error('class imbalance');
  let count=0;
  for(const block of byBlock.values()){
    if(block.length!==4||new Set(block.map(r=>r.directions.join(','))).size!==4||
      block.filter(r=>r.label===0).length!==2) throw Error('broken factorial block');
    count+=block.length;
  }
  if(count!==rows.length||marginal[0].size!==marginal[1].size) throw Error('marginal mismatch');
  for(const [k,v] of marginal[0]) if(marginal[1].get(k)!==v) throw Error('label leakage in motif marginal');
  return {rows:rows.length,blocks:byBlock.size,classCounts:balance,marginalsExactlyMatched:true,
    spikesPerTrial:4,perChannelPerSlot:1};
}

// A fixed, event-driven coincidence bank: two opposing LIF units per motif.
// Continuous leaky presynaptic eligibility traces keep relative timing, not
// absolute onset. A direct event adds 0.65, plus 0.8 times the other trace.
// The leaky analog comparator uses the identical subthreshold drive, without
// spike/reset, and records normalized excess above the direct-event baseline.
// No gate or feature is fit using experimental outcomes.
export function motifBank(m) {
  let xA=0,xB=0,uAB=0,uBA=0,vAB=0,vBA=0,spAB=0,spBA=0,peakAB=0,peakBA=0;
  const e=Math.exp(-1/CONFIG.eligibilityTauMs), leak=Math.exp(-1/CONFIG.membraneTauMs);
  const lo=Math.min(m.a,m.b),hi=Math.max(m.a,m.b);
  for(let t=lo;t<=hi;t++){
    xA*=e;xB*=e;uAB*=leak;uBA*=leak;vAB*=leak;vBA*=leak;
    const a=t===m.a,b=t===m.b;
    const driveAB=b?0.65+0.8*xA:0, driveBA=a?0.65+0.8*xB:0;
    uAB+=driveAB;uBA+=driveBA;vAB+=driveAB;vBA+=driveBA;
    peakAB=Math.max(peakAB,vAB);peakBA=Math.max(peakBA,vBA);
    if(uAB>=CONFIG.threshold){spAB++;uAB=0;}
    if(uBA>=CONFIG.threshold){spBA++;uBA=0;}
    if(a)xA+=1;if(b)xB+=1; // simultaneous events do not establish an order
  }
  return {spikes:[spAB,spBA], leaky:[Math.max(0,peakAB-0.65)/0.8,Math.max(0,peakBA-0.65)/0.8]};
}
const tensorFeatures=(a,b)=>[...a,...b,a[0]*b[0],a[0]*b[1],a[1]*b[0],a[1]*b[1]];
export function features(motifs,model) {
  const a=motifBank(motifs[0]), b=motifBank(motifs[1]);
  let first,second;
  if(model==='lif-context'||model==='lif-reset'){first=model==='lif-reset'?[0,0]:a.spikes;second=b.spikes;}
  else if(model==='leaky-context'){first=a.leaky;second=b.leaky;}
  else if(model==='count-only'){first=[1,1];second=[1,1];}
  else if(model==='absolute-bin'){
    // Quantized absolute clock times, not event-aligned. Same 8 coefficients
    // and explicit second-order cross terms as all other readout feature sets.
    const v=m=>[Math.floor(m.a/4)/32,Math.floor(m.b/4)/32];
    first=v(motifs[0]);second=v(motifs[1]);
  } else throw Error('unknown model');
  return tensorFeatures(first,second);
}
export const observedOrder=m=>m.a===m.b?null:m.a<m.b?0:1;
export function oracleLabel(motifs) {
  const a=observedOrder(motifs[0]), b=observedOrder(motifs[1]);
  return a===null||b===null?null:same(a,b);
}
export const absoluteExactOracle=oracleLabel;
const sigmoid=z=>z>=0?1/(1+Math.exp(-z)):Math.exp(z)/(1+Math.exp(z));
export function fit(rows,model) {
  const raw=rows.map(r=>features(r.motifs,model));
  const mu=Array.from({length:CONFIG.features},(_,j)=>average(raw.map(v=>v[j])));
  const scale=mu.map((m,j)=>Math.sqrt(average(raw.map(v=>(v[j]-m)**2)))||1);
  const transform=f=>f.map((v,j)=>(v-mu[j])/scale[j]);
  const x=raw.map(transform), y=rows.map(r=>r.label);
  const w=Array(CONFIG.features+1).fill(0);
  for(let epoch=0;epoch<CONFIG.epochs;epoch++){
    const grad=Array(w.length).fill(0);
    for(let i=0;i<x.length;i++){
      const z=w[0]+x[i].reduce((s,v,j)=>s+v*w[j+1],0);
      const error=sigmoid(z)-y[i];grad[0]+=error;
      for(let j=0;j<x[i].length;j++)grad[j+1]+=error*x[i][j];
    }
    for(let j=0;j<w.length;j++){
      w[j]-=CONFIG.learningRate*(grad[j]/x.length+(j?CONFIG.l2*w[j]:0));
      if(!Number.isFinite(w[j]))throw Error('nonfinite trained parameter');
    }
  }
  return {model,mu,scale,w};
}
export function probability(model,motifs) {
  const f=features(motifs,model.model).map((v,j)=>(v-model.mu[j])/model.scale[j]);
  return sigmoid(model.w[0]+f.reduce((s,v,j)=>s+v*model.w[j+1],0));
}
export function evaluate(rows,predict) {
  let correct=0,loss=0,ambiguous=0,orderAgreement=0;
  const confusion=[[0,0],[0,0]];
  for(const r of rows){
    const p=predict(r.motifs);
    if(!Number.isFinite(p)||p<0||p>1)throw Error('invalid probability');
    const pred=p>=0.5?1:0; correct+=pred===r.label?1:0;confusion[r.label][pred]++;
    const q=Math.min(1-1e-12,Math.max(1e-12,p));
    loss-=r.label*Math.log(q)+(1-r.label)*Math.log(1-q);
    const observed=oracleLabel(r.motifs);
    ambiguous+=observed===null?1:0;orderAgreement+=observed!==null&&observed===r.label?1:0;
  }
  return {n:rows.length,accuracy:correct/rows.length,logLoss:loss/rows.length,
    confusion,oracleTouchedTie:ambiguous/rows.length,oracleOrderAgreement:orderAgreement/rows.length};
}
export function runSeed(seed) {
  const train=generateBlocks({seed:seed*100+1,blocks:CONFIG.trainBlocks,split:'train'});
  const validation=generateBlocks({seed:seed*100+2,blocks:CONFIG.validationBlocks,split:'validation'});
  const clean=generateBlocks({seed:seed*100+3,blocks:CONFIG.testBlocks,split:'test'});
  // Validate disjoint ID namespaces and clean onset support; no validation
  // or test features are used to fit weights or standardization.
  const ids=new Set();
  for(const split of [train,validation,clean])for(const r of split){
    if(ids.has(r.id))throw Error('split collision');ids.add(r.id);
  }
  for(const [split,ranges] of [[train,CONFIG.trainOnsets],[validation,CONFIG.trainOnsets],[clean,CONFIG.heldoutOnsets]]){
    for(const r of split)r.motifs.forEach((m,i)=>{
      const onset=Math.min(m.a,m.b);
      if(onset<ranges[i][0]||onset>ranges[i][1])throw Error('clean onset outside split support');
    });
  }
  if(CONFIG.heldoutOnsets.some((range,i)=>range[0]<=CONFIG.trainOnsets[i][1]))throw Error('overlapping onset support');
  const fitted=MODELS.map(m=>fit(train,m));
  const data=[['validation',validation],...CONDITIONS.map((c,i)=>[c,perturb(clean,c,seed*1000+i+41)])];
  const metrics=[];
  for(const [condition,rows] of data){
    const dataset=checkDataset(rows);
    for(const model of fitted){
      const m=evaluate(rows,motifs=>probability(model,motifs));
      if(model.model==='count-only'&&m.accuracy!==0.5)throw Error('count leakage');
      if(condition==='order-scramble'&&m.accuracy!==0.5)throw Error('scramble control leaked');
      metrics.push({seed,model:model.model,condition,...m});
    }
    // Oracle has no learned parameters. Ties predict 0.5. Use clipped 0.01/0.99
    // confidence for finite descriptive loss; not a calibrated predictor.
    const oracle=evaluate(rows,motifs=>{const y=oracleLabel(motifs);return y===null?0.5:y===1?0.99:0.01;});
    metrics.push({seed,model:'relative-order-oracle',condition,...oracle});
  }
  return {seed,metrics,fitted,clean};
}

export function summarize(rows) {
  const groups=new Map();
  for(const r of rows){
    const k=r.model+'|'+r.condition;
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(r);
  }
  return [...groups.values()].map(g=>{
    const a=average(g.map(r=>r.accuracy)),l=average(g.map(r=>r.logLoss));
    const sd=Math.sqrt(g.reduce((s,r)=>s+(r.accuracy-a)**2,0)/(g.length-1));
    return {model:g[0].model,condition:g[0].condition,seeds:g.length,
      meanAccuracy:a,accuracySampleSd:sd,meanLogLoss:l,
      meanOracleTouchedTie:average(g.map(r=>r.oracleTouchedTie)),
      meanOracleOrderAgreement:average(g.map(r=>r.oracleOrderAgreement))};
  });
}
export function fxDemo(rows,model) {
  // Completely artificial quote-event mapping. Every event changes just one
  // quote by one pip; labels describe relative event order, never future return.
  const out=[];
  for(const r of rows.slice(0,8)){
    let bid=11000,ask=11004;
    const events=r.motifs.flatMap((m,i)=>[{at:m.a,slot:i,event:'BID_UPDATE'},{at:m.b,slot:i,event:'ASK_UPDATE'}])
      .sort((a,b)=>a.at-b.at||a.event.localeCompare(b.event));
    const p=probability(model,r.motifs);
    for(const e of events){
      if(e.event==='BID_UPDATE')bid++;else ask++;
      out.push({trial:r.id,slot:e.slot,event_ms:e.at,event:e.event,
        bid:(bid/10000).toFixed(4),ask:(ask/10000).toFixed(4),spread_pips:ask-bid,
        known_same_order_label:r.label,post_trial_same_order_probability:p});
    }
  }
  return out;
}
const csvEscape=v=>String(v).includes(',')?'"'+String(v).replaceAll('"','""')+'"':String(v);
export function toCsv(rows) {
  const keys=Object.keys(rows[0]);
  return keys.join(',')+'\n'+rows.map(r=>keys.map(k=>csvEscape(Array.isArray(r[k])?JSON.stringify(r[k]):r[k])).join(',')).join('\n')+'\n';
}

export function run(outDir='artifacts') {
  const all=[],allFits=[];
  let fx;
  for(const seed of SEEDS){
    const r=runSeed(seed);all.push(...r.metrics);
    allFits.push(...r.fitted.map(f=>({seed,...f})));
    if(!fx)fx=fxDemo(r.clean,r.fitted.find(f=>f.model==='lif-context'));
  }
  const summary=summarize(all);
  fs.mkdirSync(outDir,{recursive:true});
  const result={schemaVersion:1,experiment:'phase-relational-spike-code',config:CONFIG,
    evidence:'Five deterministic seeds; readouts trained only on synthetic clean train sets',
    limitations:['No biological recording or physiology validation','Fixed designed motif circuit and eight-feature readouts, not learned spiking representation','Held-out onset ranges do not establish generalization beyond this artificial generator','FX event example is synthetic ordering classification only; no returns or trading predictions'],
    seedMetrics:all,summary,readoutParameters:allFits};
  fs.writeFileSync(path.join(outDir,'results.json'),JSON.stringify(result,null,2)+'\n');
  fs.writeFileSync(path.join(outDir,'metrics.csv'),toCsv(all));
  fs.writeFileSync(path.join(outDir,'summary.csv'),toCsv(summary));
  fs.writeFileSync(path.join(outDir,'synthetic-fx-events.csv'),toCsv(fx));
  return result;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const out=process.argv[2]||'artifacts';const result=run(out);
  for(const c of CONDITIONS){
    console.log(c,result.summary.filter(r=>r.condition===c).map(r=>`${r.model}=${(r.meanAccuracy*100).toFixed(2)}%`).join(' '));
  }
}

