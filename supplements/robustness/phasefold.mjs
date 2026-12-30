import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {CONFIG as ORIGINAL, SEEDS, MODELS, CONDITIONS, generateBlocks,rng,perturb,checkDataset,motifBank,toCsv} from './original-experiment.mjs';

export const TAUS=[12,24,48,96,'frozen'];
export const TEMPERATURES=[0.5,1,2,4,8];
export const FAMILIES=['lif','analog'];
export const CONTROLS=['count-only','lif-reset'];
export const VALIDATION_CONDITIONS=CONDITIONS.filter(c=>c!=='order-scramble');
export const EXTENSION={seeds:SEEDS,tausMs:TAUS,temperatures:TEMPERATURES,validationOnsets:[[24,30],[80,86]],testOnsets:[[41,43],[104,106]],trainOnsets:ORIGINAL.trainOnsets,nTrain:1024,nValidation:256,nTest:512,features:8,steps:300,learningRate:0.25,l2:.001,calibration:'minimum mean log loss on equally weighted clean/phase/jitter4/jitter10 validation conditions; ties by declared order'};
const PROTOCOL_SHA='ad3d8f817ac2f23303a917a1666de50c7c1dc08fcac8a8294016501a0830830d';
const SOURCE_SHA='2d3c7e7bbf8e9a87bab07a03bfd9e8444a0bb720bce7bd7117d77ae4a84ed984';
const here=path.dirname(fileURLToPath(import.meta.url));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function assertProvenance(){
  for(const [p,expected] of [['PROTOCOL.md',PROTOCOL_SHA],['original-experiment.mjs',SOURCE_SHA]])if(sha(fs.readFileSync(path.join(here,p)))!==expected)throw Error('frozen protocol/source hash changed: '+p);
}
function mean(a){return a.reduce((x,y)=>x+y,0)/a.length;}
function sd(a){const m=mean(a);return a.length>1?Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/(a.length-1)):0;}
const int=(r,a,b)=>a+Math.floor(r()*(b-a+1));
const sigmoid=z=>z>=0?1/(1+Math.exp(-z)):Math.exp(z)/(1+Math.exp(z));

export function remapOnsets(rows,ranges,seed){
  const random=rng(seed),blocks=new Map(),out=structuredClone(rows);
  for(const r of out){
    if(!blocks.has(r.block))blocks.set(r.block,ranges.map(([a,b])=>int(random,a,b)));
    r.motifs.forEach((m,i)=>{
      const delta=blocks.get(r.block)[i]-Math.min(m.a,m.b);m.a+=delta;m.b+=delta;
      if(Math.min(m.a,m.b)<ranges[i][0]||Math.min(m.a,m.b)>ranges[i][1])throw Error('onset remap invalid');
    });
  }
  checkDataset(out);return out;
}
export function makeSplit(seed,split,blocks){
  const offset={train:1,validation:2,test:3}[split];
  if(!offset)throw Error('invalid split');
  const dataSeed=400000+seed*100+offset;
  const base=generateBlocks({seed:dataSeed,blocks,split});
  if(split==='train')return base;
  return remapOnsets(base,split==='validation'?EXTENSION.validationOnsets:EXTENSION.testOnsets,700000+seed*100+offset);
}
export function dataConditions(rows,seed,split){
  const conditions=split==='validation'?VALIDATION_CONDITIONS:CONDITIONS;
  const salt=split==='validation'?800000:900000;
  return conditions.map((c,i)=>[c,perturb(rows,c,salt+seed*100+i)]);
}
export function memoryFactor(motifs,tau){
  if(tau==='frozen')return 1;
  const elapsed=Math.max(motifs[1].a,motifs[1].b)-Math.max(motifs[0].a,motifs[0].b);
  if(!Number.isFinite(elapsed)||elapsed<=0||!Number.isFinite(tau)||tau<=0)throw Error('invalid elapsed or tau');
  return Math.exp(-elapsed/tau);
}
export function feature(motifs,family,tau){
  const a=motifBank(motifs[0]),b=motifBank(motifs[1]);
  let first,second;
  if(family==='lif'||family==='lif-reset'){first=family==='lif-reset'?[0,0]:a.spikes;second=b.spikes;}
  else if(family==='analog'){first=a.leaky;second=b.leaky;}
  else if(family==='count-only'){first=[1,1];second=[1,1];}
  else throw Error('invalid family');
  if(FAMILIES.includes(family))first=first.map(x=>x*memoryFactor(motifs,tau));
  return [...first,...second,first[0]*second[0],first[0]*second[1],first[1]*second[0],first[1]*second[1]];
}
export function fitReadout(rows,family,tau){
  const raw=rows.map(r=>feature(r.motifs,family,tau));
  const mu=Array.from({length:8},(_,j)=>mean(raw.map(v=>v[j])));
  const scale=mu.map((m,j)=>Math.sqrt(mean(raw.map(v=>(v[j]-m)**2)))||1);
  const x=raw.map(f=>f.map((v,j)=>(v-mu[j])/scale[j]));
  const w=Array(9).fill(0);
  for(let epoch=0;epoch<EXTENSION.steps;epoch++){
    const grad=Array(9).fill(0);
    for(let i=0;i<x.length;i++){
      const z=w[0]+x[i].reduce((s,v,j)=>s+v*w[j+1],0);
      const err=sigmoid(z)-rows[i].label;grad[0]+=err;
      for(let j=0;j<8;j++)grad[j+1]+=err*x[i][j];
    }
    for(let j=0;j<9;j++)w[j]-=EXTENSION.learningRate*(grad[j]/x.length+(j?EXTENSION.l2*w[j]:0));
  }
  if(!w.every(Number.isFinite))throw Error('nonfinite weights');
  return {family,tau,w,mu,scale};
}
export function logits(model,rows){return rows.map(r=>{
  const f=feature(r.motifs,model.family,model.tau);
  return model.w[0]+f.reduce((s,v,j)=>s+(v-model.mu[j])/model.scale[j]*model.w[j+1],0);
});}
// ECE for positive-class probability; ten equal-width bins; no calibrated
// parameters are fit in this function.
export function score(logit,labels,temperature=1){
  if(!(temperature>0)||logit.length!==labels.length||!labels.length)throw Error('invalid score args');
  let acc=0,loss=0;const bins=Array.from({length:10},()=>({n:0,p:0,y:0}));
  for(let i=0;i<logit.length;i++){
    const p=sigmoid(logit[i]/temperature),y=labels[i];
    if(!Number.isFinite(p))throw Error('non-finite probability');
    // A positive temperature cannot change the mathematical decision boundary.
    // Use raw-logit sign to avoid floating-point rounding of sigmoid to .5.
    acc+=Number(Number(logit[i]>=0)===y);
    const q=Math.min(1-1e-12,Math.max(1e-12,p));
    loss-=y*Math.log(q)+(1-y)*Math.log(1-q);
    const b=bins[Math.min(9,Math.floor(10*p))];b.n++;b.p+=p;b.y+=y;
  }
  const ece=bins.reduce((s,b)=>s+Math.abs(b.p-b.y),0)/labels.length;
  return {accuracy:acc/labels.length,logLoss:loss/labels.length,ece};
}
export function chooseTemperature(model,validation){
  const prepared=validation.map(([condition,rows])=>({condition,z:logits(model,rows),y:rows.map(r=>r.label)}));
  const scores=TEMPERATURES.map(temperature=>{
    const perCondition=prepared.map(r=>({condition:r.condition,...score(r.z,r.y,temperature)}));
    return {temperature,meanLogLoss:mean(perCondition.map(r=>r.logLoss)),perCondition};
  });
  let selected=scores[0];
  for(const r of scores.slice(1))if(r.meanLogLoss<selected.meanLogLoss)selected=r;
  return {temperature:selected.temperature,validationMeanLoss:selected.meanLogLoss,scores};
}
export function prepare(){
  assertProvenance();const seedLocks=[];
  for(const seed of SEEDS){
    const train=makeSplit(seed,'train',EXTENSION.nTrain/4);
    const val=makeSplit(seed,'validation',EXTENSION.nValidation/4);
    const trainingIds=new Set(train.map(r=>r.id));
    if(val.some(r=>trainingIds.has(r.id)))throw Error('train/validation split ID collision');
    const validation=dataConditions(val,seed,'validation');
    const models=[];const selected={};
    for(const family of FAMILIES){
      for(const tau of TAUS){
        const model=fitReadout(train,family,tau),choice=chooseTemperature(model,validation);
        const item={...model,...choice};models.push(item);
        if(!selected[family]||item.validationMeanLoss<selected[family].validationMeanLoss)
          selected[family]={tau,temperature:item.temperature,validationMeanLoss:item.validationMeanLoss};
      }
    }
    for(const family of CONTROLS)models.push({...fitReadout(train,family,'frozen'),temperature:1,validationMeanLoss:null,scores:[]});
    seedLocks.push({seed,selected,models});
  }
  return {schemaVersion:1,protocolSha:PROTOCOL_SHA,originalSourceSha:SOURCE_SHA,
    stage:'validation-only-lock',extension:EXTENSION,seedLocks};
}
export function evaluateLock(lock,lockSha){
  assertProvenance();
  if(lock.stage!=='validation-only-lock'||lock.protocolSha!==PROTOCOL_SHA||lock.originalSourceSha!==SOURCE_SHA)throw Error('invalid validation lock');
  const results=[];
  for(const entry of lock.seedLocks){
    const seed=entry.seed;
    const test=makeSplit(seed,'test',EXTENSION.nTest/4);
    const datasets=dataConditions(test,seed,'test');
    for(const [condition,rows] of datasets){
      const controls=checkDataset(rows);if(!controls.marginalsExactlyMatched)throw Error('invalid test margins');
      const y=rows.map(r=>r.label);
      for(const model of entry.models){
        const z=logits(model,rows);
        const raw=score(z,y,1),cal=score(z,y,model.temperature);
        if(raw.accuracy!==cal.accuracy)throw Error('temperature altered classification');
        if((CONTROLS.includes(model.family)||condition==='order-scramble')&&cal.accuracy!==.5)throw Error('negative control leaked label');
        const selected=FAMILIES.includes(model.family)&&entry.selected[model.family].tau===model.tau;
        results.push({seed,family:model.family,tau:model.tau,condition,selectedByValidation:selected,temperature:model.temperature,n:rows.length,
          accuracy:cal.accuracy,rawLogLoss:raw.logLoss,calLogLoss:cal.logLoss,rawECE:raw.ece,calECE:cal.ece,
          meanMemoryFactor:FAMILIES.includes(model.family)?mean(rows.map(r=>memoryFactor(r.motifs,model.tau))):null});
      }
    }
  }
  const summary=[];
  const add=(group,family,tau,condition,g)=>{
    if(g.length!==SEEDS.length)throw Error('summary group missing runs');
    summary.push({group,family,tau,condition,seeds:g.length,meanAccuracy:mean(g.map(r=>r.accuracy)),accuracySampleSD:sd(g.map(r=>r.accuracy)),
      meanRawLogLoss:mean(g.map(r=>r.rawLogLoss)),meanCalLogLoss:mean(g.map(r=>r.calLogLoss)),meanRawECE:mean(g.map(r=>r.rawECE)),meanCalECE:mean(g.map(r=>r.calECE))});
  };
  for(const condition of CONDITIONS){
    for(const family of FAMILIES){
      for(const tau of TAUS)add('grid',family,tau,condition,results.filter(r=>r.condition===condition&&r.family===family&&r.tau===tau));
      add('selected',family,'validation-selected',condition,results.filter(r=>r.condition===condition&&r.family===family&&r.selectedByValidation));
    }
    for(const family of CONTROLS)add('control',family,'frozen',condition,results.filter(r=>r.condition===condition&&r.family===family));
  }
  const paired=[];
  for(const seed of SEEDS)for(const condition of CONDITIONS){
    const r=results.filter(x=>x.seed===seed&&x.condition===condition);
    const a=r.find(x=>x.family==='lif'&&x.selectedByValidation),b=r.find(x=>x.family==='analog'&&x.selectedByValidation),f=r.find(x=>x.family==='lif'&&x.tau==='frozen');
    for(const [contrast,x,y] of [['selected-lif_minus_selected-analog',a,b],['selected-lif_minus_frozen-lif',a,f]]){
      paired.push({seed,condition,contrast,accuracyDelta:x.accuracy-y.accuracy,calLogLossDelta:x.calLogLoss-y.calLogLoss,calECEDelta:x.calECE-y.calECE});
    }
  }
  return {stage:'heldout-evaluation',protocolSha:PROTOCOL_SHA,validationLockSha:lockSha,extension:EXTENSION,results,summary,paired};
}
function main(){
  const [mode,out='artifacts']=process.argv.slice(2);
  fs.mkdirSync(out,{recursive:true});
  const lockPath=path.join(out,'validation-lock.json');
  if(mode==='prepare'){
    if(fs.existsSync(lockPath))throw Error('validation lock exists; use fresh directory, never overwrite selection');
    const lock=prepare();const bytes=JSON.stringify(lock,null,2)+'\n';
    fs.writeFileSync(lockPath,bytes,{flag:'wx'});
    console.log('Validation lock SHA256',sha(bytes));
    for(const e of lock.seedLocks)console.log(e.seed,JSON.stringify(e.selected));
  }else if(mode==='test'){
    const bytes=fs.readFileSync(lockPath),lockSha=sha(bytes),lock=JSON.parse(bytes);
    const r=evaluateLock(lock,lockSha);
    if(sha(fs.readFileSync(lockPath))!==lockSha)throw Error('validation lock mutated');
    fs.writeFileSync(path.join(out,'test-results.json'),JSON.stringify(r,null,2)+'\n');
    fs.writeFileSync(path.join(out,'metrics.csv'),toCsv(r.results));
    fs.writeFileSync(path.join(out,'summary.csv'),toCsv(r.summary));
    fs.writeFileSync(path.join(out,'paired.csv'),toCsv(r.paired));
    for(const row of r.summary.filter(x=>x.group==='selected'||(x.group==='grid'&&x.tau==='frozen')))console.log(row.family,row.tau,row.condition,(row.meanAccuracy*100).toFixed(2),row.meanCalLogLoss.toFixed(5),row.meanCalECE.toFixed(5));
  }else throw Error('usage: node phasefold.mjs prepare|test [artifacts]');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main();

