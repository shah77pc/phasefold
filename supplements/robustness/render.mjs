import fs from 'node:fs';
import path from 'node:path';
const out=process.argv[2]||'artifacts';
const r=JSON.parse(fs.readFileSync(path.join(out,'test-results.json'),'utf8'));
const W=1200,H=760,fg='#f0f4fb',bg='#101a29',grid='#324454';
const parts=[`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title desc"><title id="title">Phasefold memory-decay robustness extension</title><desc id="desc">Five seed test accuracy and calibrated log loss by predeclared context time constant. Frozen context was selected by validation for all seeds and both families.</desc><rect width="100%" height="100%" fill="${bg}"/>`];
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;');
const txt=(x,y,s,extra='')=>parts.push(`<text x="${x}" y="${y}" fill="${fg}" font-family="system-ui,Arial" ${extra}>${esc(s)}</text>`);
txt(55,58,'Phasefold: memory decay vs held-out jitter','font-size="30" font-weight="700"');
txt(55,88,'Five fresh seeds · matched 9-coefficient readouts · all 5 time constants reported, not selected on test','font-size="14" opacity=".8"');
const taus=[12,24,48,96,'frozen'];
const lines=[['lif','jitter-4','#f3aa4d','LIF ±4 ms'],['lif','jitter-10','#f3aa4d','LIF ±10 ms'],
  ['analog','jitter-4','#52d7c7','Analog ±4 ms'],['analog','jitter-10','#52d7c7','Analog ±10 ms']];
function panel(x,y,w,h,key,title,max,ticks,format){
  txt(x,y-18,title,'font-size="20" font-weight="650"');
  const left=x+55,right=x+w-15,top=y,bottom=y+h;
  const px=i=>left+i*(right-left)/4, py=v=>bottom-(v/max)*(bottom-top);
  for(const tick of ticks){
    parts.push(`<line x1="${left}" x2="${right}" y1="${py(tick)}" y2="${py(tick)}" stroke="${grid}" />`);
    txt(left-8,py(tick)+5,format(tick),'font-size="12" text-anchor="end" opacity=".8"');
  }
  parts.push(`<rect x="${px(4)-20}" y="${top}" width="40" height="${h}" fill="#7294bf" opacity=".12"/>`);
  for(let i=0;i<taus.length;i++)txt(px(i),bottom+24,String(taus[i]),'font-size="13" text-anchor="middle"');
  txt((left+right)/2,bottom+48,'Memory time constant (ms)','font-size="13" text-anchor="middle" opacity=".8"');
  for(const [family,condition,color] of lines){
    const points=taus.map((tau,i)=>[px(i),py(r.summary.find(s=>s.group==='grid'&&s.family===family&&s.condition===condition&&s.tau===tau)[key])]);
    const dash=condition==='jitter-10'?'stroke-dasharray="6 5"':'';
    parts.push(`<polyline fill="none" stroke="${color}" stroke-width="3" ${dash} points="${points.map(p=>p.join(',')).join(' ')}"/>`);
    points.forEach(([cx,cy],i)=>parts.push(`<circle cx="${cx}" cy="${cy}" r="${i===4?6:4}" fill="${color}"/>`));
  }
}
panel(45,160,540,360,'meanAccuracy','Accuracy under jitter',1,[0,.25,.5,.75,1],v=>Math.round(v*100)+'%');
panel(635,160,520,360,'meanCalLogLoss','Validation-calibrated log loss',1.1,[0,.25,.5,.75,1],v=>v.toFixed(2));
lines.forEach((m,i)=>{const x=55+(i%2)*565,y=620+Math.floor(i/2)*29,dash=m[1]==='jitter-10'?'stroke-dasharray="6 5"':'';
  parts.push(`<line x1="${x}" x2="${x+33}" y1="${y-4}" y2="${y-4}" stroke="${m[2]}" stroke-width="3" ${dash}/>`);txt(x+42,y,m[3],'font-size="15"');});
txt(55,696,'Validation chose frozen memory + temperature 2 for every LIF and analog seed. Analog remains more accurate under both jitters.','font-size="14" opacity=".9"');
txt(55,722,'Finite memory can reduce severe-jitter loss descriptively for both families; that does not establish a selected or spiking-specific improvement.','font-size="13" opacity=".75"');
parts.push('</svg>');
fs.writeFileSync(path.join(out,'phasefold-robustness.svg'),parts.join('\n')+'\n');

