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
process.stdout.write('/* 일본어 사다리(자동 생성: gen_ladder_ja.js). 단원 번호(0부터) → 항목 id → 바로 아래 단계 */\nwindow.__JA_LAD='+JSON.stringify(out)+';\n');
process.stderr.write(`문장 ${nS}, 대화 줄 ${nD}\n`);
// 말 틀·섞기 문장(ja_mix_src.json): 묶음(g)은 아래 단계 중 가장 늦게 배우는 것에 맞춘다
const MX=JSON.parse(fs.readFileSync('ja_mix_src.json','utf8'));const mix={};
for(const [u,m] of Object.entries(MX)){const U=c.UN[+u];const by=id=>[...U.W,...U.S].find(x=>x.id===id)||(m.W||[]).find(x=>x.id===id);
  Object.keys(m.gn||{}).forEach(id=>{if(!by(id))throw new Error('gn '+u+' '+id);});
  const W=(m.W||[]).map(w=>{const a=by(w.after);if(!a)throw new Error('after '+w.after);const x={...w,g:a.g};delete x.after;return x;});
  const S=(m.S||[]).map(s=>{const gs=s.dn.map(d=>{const x=by(d)||W.find(w=>w.id===d);if(!x)throw new Error('dn '+u+' '+s.id+' '+d);return x.g;});return {...s,g:Math.max(...gs)};});
  mix[u]={gn:m.gn||{},W,S};}
process.stdout.write('/* 일본어 말 틀 설명(gn)과 섞기 문장: ja_mix_src.json에서 생성 */\nwindow.__JA_MIX='+JSON.stringify(mix)+';\n');
