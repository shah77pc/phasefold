import fs from 'node:fs';
import path from 'node:path';
const out=process.argv[2]||'artifacts';
const result=JSON.parse(fs.readFileSync(path.join(out,'results.json'),'utf8'));
const labels=[
  ['heldout-clean','Held-out onset'],['phase-shift','Phase shift'],['jitter-4','Jitter ±4 ms'],
  ['jitter-10','Jitter ±10 ms'],['order-scramble','Order scramble']
];
const models=[
  ['lif-context','LIF + context','#e8a132'],['lif-reset','LIF reset','#969ca5'],
  ['leaky-context','Analog leaky','#4bd9c9'],['count-only','Count only','#d0d4da'],
  ['absolute-bin','Absolute bins','#7f9df5'],['relative-order-oracle','Order oracle','#da9ebc']
];
const W=1200,H=680,bg='#101a29',fg='#edf2f7',muted='#a9b2c0',grid='#34465b';
const parts=[`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title desc"><title id="title">Phase-relational spike coding: measured synthetic results</title><desc id="desc">Five seeded runs. Accuracy and log loss for LIF, context reset, leaky analog, count, absolute-bin and oracle baselines.</desc><rect width="100%" height="100%" fill="${bg}"/>`];
const txt=(x,y,s,extra='')=>parts.push(`<text x="${x}" y="${y}" fill="${fg}" font-family="system-ui,Arial" ${extra}>${s.replaceAll('&','&amp;').replaceAll('<','&lt;')}</text>`);
txt(54,56,'Phase-relational spike coding','font-size="30" font-weight="700"');
txt(54,87,'Measured across 5 seeds · synthetic neuron timing only · no market data','font-size="15" opacity=".76"');
function panel(x,y,w,h,key,title,scale,ticks,formatter){
  txt(x,y-19,title,'font-size="21" font-weight="650"');
  const x0=x+52,x1=x+w-10, y0=y,y1=y+h;
  const px=i=>x0+i*(x1-x0)/4, py=v=>y1-(v/scale)*(y1-y0);
  for(const t of ticks){
    parts.push(`<line x1="${x0}" x2="${x1}" y1="${py(t)}" y2="${py(t)}" stroke="${grid}" stroke-width="1"/>`);
    txt(x0-8,py(t)+4,formatter(t),'font-size="12" text-anchor="end" opacity=".75"');
  }
  labels.forEach((l,i)=>{
    txt(px(i),y1+22,l[1],'font-size="12" text-anchor="middle" opacity=".85"');
  });
  for(const [id,,color] of models){
    const rows=labels.map(l=>result.summary.find(r=>r.model===id&&r.condition===l[0]));
    const points=rows.map((r,i)=>`${px(i)},${py(r[key])}`).join(' ');
    const isChance=id==='count-only'||id==='lif-reset',dash=id==='count-only'?'stroke-dasharray="2 4"':id==='lif-reset'?'stroke-dasharray="8 5"':id==='relative-order-oracle'?'stroke-dasharray="5 5"':'';
    parts.push(`<polyline fill="none" stroke="${color}" stroke-width="${isChance?1.8:2.7}" ${dash} points="${points}"/>`);
    for(let i=0;i<rows.length;i++){const r=rows[i];parts.push(`<circle cx="${px(i)}" cy="${py(r[key])}" r="${isChance?3:4}" fill="${color}"/>`);}
  }
}
panel(45,150,540,310,'meanAccuracy','Balanced accuracy',1,[0,.25,.5,.75,1],v=>Math.round(v*100)+'%');
panel(635,150,520,310,'meanLogLoss','Binary log loss (lower is better)',2.5,[0,.5,1,1.5,2,2.5],v=>v.toFixed(1));
models.forEach((m,i)=>{let x=58+(i%3)*384,y=535+Math.floor(i/3)*32;
parts.push(`<line x1="${x}" x2="${x+26}" y1="${y-4}" y2="${y-4}" stroke="${m[2]}" stroke-width="3"/>`);txt(x+35,y,m[1],'font-size="15"');});
txt(54,630,'No LIF-specific accuracy gain: analog and absolute-bin baselines match clean/phase performance; jitter hurts LIF more.','font-size="15" opacity=".85"');
parts.push('</svg>');
fs.writeFileSync(path.join(out,'phase-relational-results.svg'),parts.join('\n')+'\n');

