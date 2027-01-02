// node gen_ladder_ja.js > ladder_ja.js
// 일본어 사다리를 기존 단원 구조에서 만든다: 단어 → 문장(그 단어를 포함) → 대화 줄(그 문장을 포함)
const vm=require('vm'),fs=require('fs');
const c={window:{}};vm.createContext(c);
for(const f of ['content.js','units23.js','units47.js','units89.js','units1012.js','units1315.js'])vm.runInContext(fs.readFileSync(f,'utf8'),c);
vm.runInContext('var UN=[{id:"u1",W:WORDS,S:SENTS,D:DIALOG}].concat(window.__EXTRA_UNITS)',c);
const N=t=>t.replace(/[。、！？!?,.\s「」]/g,'');
const out={};let nS=0,nD=0;
c.UN.forEach((U,u)=>{const m={};
  // 끝맺는 말·짧은 지시어는 따로 단계로 두지 않는다(끝맺는 말만 붙는 단계는 합친다는 규칙)
  const STOP=new Set(['です','ください','ます','ました','ません','はい','いいえ','この','その','あの','これ','それ','いい','ですか']);
  const W=U.W.filter(w=>N(w.ja).length>=2&&!STOP.has(N(w.ja))&&!/^[ぁ-ん]{1,2}$/.test(N(w.ja)));
  // 문장: 포함된 단어(먼저 배우는 묶음 이하). 다른 단어 안에 통째로 들어 있는 짧은 단어는 뺀다
  U.S.forEach(s=>{const t=N(s.ja);let ws=W.filter(w=>w.g<=s.g&&t.includes(N(w.ja))&&N(w.ja)!==t);
    ws=ws.filter(w=>!ws.some(v=>v!==w&&N(v.ja).includes(N(w.ja))));
    if(ws.length){m[s.id]=ws.map(w=>w.id);nS++;}});
  // 대화 줄: 들어 있는 문장 + 문장으로 덮이지 않은 부분의 단어
  U.D.forEach(d=>{if(d.r!=='s')return;const t=N(d.ja);
    let ss=U.S.filter(s=>{const x=N(s.ja);return x.length>=3&&t.includes(x);});
    ss=ss.filter(s=>!ss.some(v=>v!==s&&N(v.ja).includes(N(s.ja))));
    let rest=t;ss.forEach(s=>{rest=rest.replace(N(s.ja),'|');});
    let ws=W.filter(w=>rest.includes(N(w.ja)));ws=ws.filter(w=>!ws.some(v=>v!==w&&N(v.ja).includes(N(w.ja))));
    const dn=[...ss.map(s=>s.id),...ws.map(w=>w.id)];
    if(dn.length){m[d.id]=dn;nD++;}});
  out[u]=m;});
// 말 틀·섞기 문장(ja_mix_src.json): 묶음(g)은 아래 단계 중 가장 늦게 배우는 것에 맞춘다
const MX=JSON.parse(fs.readFileSync('ja_mix_src.json','utf8'));const mix={};
for(const [u,m] of Object.entries(MX)){const U=c.UN[+u];const by=id=>[...U.W,...U.S].find(x=>x.id===id)||(m.W||[]).find(x=>x.id===id);
  Object.keys(m.gn||{}).forEach(id=>{if(!by(id))throw new Error('gn '+u+' '+id);});
  const W=(m.W||[]).map(w=>{const a=by(w.after);if(!a)throw new Error('after '+w.after);const x={...w,g:a.g};delete x.after;return x;});
  // after: 묶음(g)만 맞출 말 틀(문장에 그대로 들어 있지 않은 말, 예: 乾燥しやすい의 틀 なりやすい). 아래 단계(dn)에는 넣지 않는다(신고 u7-x1)
  const S=(m.S||[]).map(s=>{const gs=(s.after?[s.after]:s.dn).map(d=>{const x=by(d)||W.find(w=>w.id===d);if(!x)throw new Error('dn '+u+' '+s.id+' '+d);return x.g;});const o={...s,dn:s.dn||[],g:Math.max(...gs)};delete o.after;return o;});
  mix[u]={gn:m.gn||{},W,S};}
// ---- 바닥 단계 채우기(12/28, 사용자 지시: 문장 속 모르는 요소가 없게) ----
// 문장 전체를 카드 사전(지금 아래 단계 + 앞 단원 카드 + 같은 단원의 앞 묶음 카드 + ja_pd.json)으로 나눈다(DP: 모르는 글자 최소, 그다음 조각 수 최소).
// 아래 단계에 없는 조각은 잇고(같은 단원은 id, 앞 단원은 "=전체id"), ja_pd.json 조각은 처음 쓰이는 단원에 새 카드(pt:1)를 만든다.
// 모르는 글자 덩어리 옆의 한 글자 가나는 조사로 잘못 자른 것일 수 있어 잇지 않는다. 남는 덩어리는 stderr로 알린다.
const PD=JSON.parse(fs.readFileSync('ja_pd.json','utf8'));
const PREJ=(U,u)=>u===0?'':U.id+'-';
const N2=t=>t.replace(/[。、！？!?,.\s「」…・]/g,'').replace(/^～/,'');
const card=new Map();const pdMade={};let nLink=0,nNew=0;const left={};const segLog=[];
c.UN.forEach((U,u)=>{if(!mix[u])mix[u]={gn:{},W:[],S:[]};const M=mix[u];const m=out[u]=out[u]||{};
  const allW=[...U.W,...M.W];allW.forEach(w=>{const t=N2(w.ja);if(t&&!card.has(t))card.set(t,{u,id:w.id,g:w.g});});
  const items=[...U.S.map(x=>({...x,k:'s'})),...M.S.map(x=>({...x,k:'s'})),...U.D.filter(d=>d.r==='s').map(x=>({...x,k:'d',g:99}))];
  const by=id=>[...allW,...U.S,...M.S].find(x=>x.id===id);
  const desc=id=>{const x=by(id);const dn=(x&&x.dn)||m[id]||[];return dn.flatMap(d=>d.startsWith('=')?[]:[by(d),...desc(d)]).filter(Boolean);};
  const descAbs=id=>{const x=by(id);const dn=(x&&x.dn)||m[id]||[];return dn.flatMap(d=>d.startsWith('=')?[d.slice(1)]:descAbs(d));};
  let pn=(M.W.filter(w=>/^pt\d+$/.test(w.id)).length);
  for(const it of items){const t=N2(it.ja);const D=new Map();
    for(const [k,v] of card)if((v.u<u||(v.u===u&&(v.g||1)<=(it.g||99))))D.set(k,v);
    for(const d of desc(it.id)){const k=N2(d.ja);if(k&&k!==t)D.set(k,{u,id:d.id,own:1});}
    for(const k of Object.keys(PD))if(!D.has(k)&&k!==t)D.set(k,{pd:1});
    const mx=Math.max(...[...D.keys()].map(x=>x.length));const n=t.length;const best=new Array(n+1).fill(null);best[0]={c:0,s:[]};
    for(let i=0;i<n;i++){if(!best[i])continue;const b=best[i];
      const tryP=(j,seg,cost)=>{const nc=b.c+cost;if(!best[j]||best[j].c>nc)best[j]={c:nc,s:[...b.s,seg]};};
      tryP(i+1,{t:t[i],unk:1},100);for(let L=1;L<=Math.min(mx,n-i);L++){const sg=t.substr(i,L);if(D.has(sg))tryP(i+L,{t:sg},1);}}
    let segs=best[n].s.reduce((a,x)=>{if(x.unk&&a.length&&a[a.length-1].unk)a[a.length-1].t+=x.t;else a.push({...x});return a;},[]);
    // 모르는 덩어리 옆 한 글자 가나는 모르는 덩어리에 합친다
    let ch=true;while(ch){ch=false;for(let i=0;i<segs.length;i++){const x=segs[i];if(!x.unk&&/^[ぁ-ん]$/.test(x.t)&&((segs[i-1]&&segs[i-1].unk)||(segs[i+1]&&segs[i+1].unk))){x.unk=1;ch=true;}}
      segs=segs.reduce((a,x)=>{if(x.unk&&a.length&&a[a.length-1].unk)a[a.length-1].t+=x.t;else a.push({...x});return a;},[]);}
    const ownT=new Set(desc(it.id).map(d=>N2(d.ja)));const absHave=new Set(descAbs(it.id));const add=[];
    for(const sg of segs){if(sg.unk){left[sg.t]=(left[sg.t]||0)+1;continue;}if(ownT.has(sg.t))continue;let v=D.get(sg.t);
      if(v.pd){if(!pdMade[sg.t]){const P=PD[sg.t];const id='pt'+(++pn);const w={id,g:it.k==='s'?it.g:Math.max(1,...U.S.map(x=>x.g)),ja:P[0],rd:P[0],p:P[1],m:P[2],pt:1};if(P[3])w.tip=P[3];M.W.push(w);pdMade[sg.t]={u,id,g:w.g};card.set(sg.t,pdMade[sg.t]);nNew++;}v=pdMade[sg.t];}
      const ref=v.u===u?v.id:'='+PREJ(c.UN[v.u],v.u)+v.id;if(absHave.has(ref.slice(1))||add.includes(ref))continue;add.push(ref);}
    segLog.push(PREJ(U,u)+it.id+'\t'+segs.map(x=>x.unk?'['+x.t+']':x.t).join(' / '));
    if(add.length){const base=it.dn||m[it.id]||[];const nd=[...base,...add.filter(x=>!base.includes(x))];
      const inMix=M.S.find(x=>x.id===it.id);if(inMix)inMix.dn=nd;else m[it.id]=nd;nLink+=add.length;}}});
fs.writeFileSync('/tmp/ja_seglog.txt',segLog.join('\n'));
process.stderr.write(`바닥 단계: 새 카드 ${nNew}, 새 연결 ${nLink}, 못 나눈 덩어리 ${Object.keys(left).length}종\n`+Object.entries(left).sort((a,b)=>b[1]-a[1]).map(([t,n])=>t+(n>1?'×'+n:'')).join(' ')+'\n');
process.stdout.write('/* 일본어 사다리(자동 생성: gen_ladder_ja.js). 단원 번호(0부터) → 항목 id → 바로 아래 단계. "=id"는 앞 단원의 카드 */\nwindow.__JA_LAD='+JSON.stringify(out)+';\n');
process.stdout.write('/* 일본어 말 틀 설명(gn)과 섞기 문장: ja_mix_src.json에서 생성 */\nwindow.__JA_MIX='+JSON.stringify(mix)+';\n');
