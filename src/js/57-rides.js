// ─── 🚌 נהגי הסעות (02/01/2027, בקשת המשתמש) ─────────────────────────────────
// נהג מקבל מחיר קבוע ליום — לא משנה כמה נסעו. הרכבים של היום נקבעים לפי **מספר הנוסעים שהגיעו** (מדרגות).
// S.costs.rides (adminSettings/costs, מנהל בלבד):
//   hist=[{from, drv:[{k,n,p}], tiers:[{m: עד כמה נוסעים (0 = כל השאר), d:[k]}], who:[מזהי עובדים]}] — לפי תאריך, כמו workerHist
//   ov=[{d, v:[k]}] — יום שתוקן ידנית. מערכים ולא מפות: fbSet עושה merge, ומפתח שנמחק ממפה היה חוזר.
// נוסע שברשימה ⇒ "הסעה ₪/יום" שלו לא נספר (מ-from והלאה); מי שלא ברשימה (بدل مواصلات) — כמו קודם.
// שורות הנהגים בתשלום משכורות מחושבות (מפתח 'r_'+k) — לא נשמרות; נשמרים רק התשלומים שלהן.
var _rdD={};   // _rdD[YYYY-MM][YYYY-MM-DD]=[עובדים שהגיעו] — ממולא ב-_ensureOhHours
const _rdHere=r=>(+r.netMs||0)>0||!!r.checkin;
function _rdCfg(d){const h=S.costs?.rides?.hist;if(!h||!h.length)return null;d=d||todayStr();let e=null;for(const x of h)if(x.from<=d)e=x;return e;}
// יום אחד: ids = כל מי שהגיע ⇒ {n: נוסעים, d: נהגים, c: עלות, man} או null
function _rdDay(d,ids,rd){
  rd=rd||S.costs?.rides;let e=null;for(const x of rd?.hist||[])if(x.from<=d)e=x;
  if(!e)return null;
  const who=new Set(e.who||[]),n=new Set((ids||[]).filter(i=>who.has(i))).size,o=(rd.ov||[]).find(x=>x.d===d);
  const t=n?(e.tiers||[]).slice().sort((a,b)=>(a.m||1e9)-(b.m||1e9)).find(x=>!x.m||n<=x.m):null;
  const ks=o?o.v||[]:t?t.d||[]:[],drv=(e.drv||[]).filter(x=>ks.includes(x.k));
  return{n,d:drv,c:drv.reduce((s,x)=>s+(+x.p||0),0),man:!!o,all:e.drv||[]};
}
const _rdByDay=recs=>{const o={};(recs||[]).forEach(r=>{if(r.date&&_rdHere(r))(o[r.date]||(o[r.date]=[])).push(r.workerId);});return o;};
// שורות הנהגים לטווח: [{k,n,days,sum,ps}]
function _rdRows(recs,from,to,rd){
  const by=_rdByDay(recs),o={};rd=rd||S.costs?.rides;
  const ds=new Set([...Object.keys(by),...(rd?.ov||[]).map(x=>x.d)]);
  [...ds].sort().forEach(d=>{if(d<from||d>to)return;const r=_rdDay(d,by[d],rd);if(!r)return;
    r.d.forEach(x=>{const a=o[x.k]||(o[x.k]={k:x.k,n:x.n,days:0,sum:0,ps:{}});a.n=x.n;a.days++;a.sum+=+x.p||0;a.ps[+x.p||0]=(a.ps[+x.p||0]||0)+1;});});
  return Object.values(o);
}
const _rdNote=r=>'نقل عمال · '+Object.entries(r.ps).map(([p,n])=>n+' × '+p).join(' + ');
// עלות ההסעות בטווח, לפי הנוכחות שנטענה (_sevEnsure). null = חודש שלא נטען
function _rdCost(from,to){
  let s=0;for(let m=from.slice(0,7);m<=to.slice(0,7);m=_ymAdd(m,1)){
    const by=_rdD[m];if(!by)return null;
    const ds=new Set([...Object.keys(by),...(S.costs?.rides?.ov||[]).map(x=>x.d).filter(d=>d.slice(0,7)===m)]);
    ds.forEach(d=>{if(d>=from&&d<=to)s+=_rdDay(d,by[d])?.c||0;});}
  return s;
}
// 🚶 דמי נסיעה של מי שמגיע לבד — "הסעה ₪/יום" × ימים שהגיע (לא לפי שעות), מהיום שבו הופעלו הנהגים
function _rdSolo(from,to){
  let s=0;for(let m=from.slice(0,7);m<=to.slice(0,7);m=_ymAdd(m,1))Object.entries(_rdD[m]||{}).forEach(([d,ids])=>{
    const e=d>=from&&d<=to&&_rdCfg(d);if(!e)return;
    new Set(ids).forEach(w=>{if(!e.who.includes(w)&&!(+(S.costs.workerUnitRates||{})[w]>0))s+=+wCostAt(w,d).transport||0;});});
  return s;
}
function _rdIsRider(wid,d){return !!_rdCfg(d)?.who?.includes(wid);}
// 🚌 הסעה לשעה של נוסע (תמחור/רווח): העלות בפועל ÷ שעות הנוסעים בחודשי התקורה; אין חודש כזה עדיין ⇒ כל הרשימה, יום של 8 שעות
let _rdHc={};
function _rdHour(d){
  const e=_rdCfg(d);if(!e)return 0;
  const ms=_ohMonths().filter(m=>m+'-01'>=e.from&&_rdD[m]&&_ohW[m]),key=_sevV+'|'+e.from+'|'+ms.join()+'|'+JSON.stringify(S.costs.rides);
  if(_rdHc.key===key)return _rdHc.v;
  let c=0,h=0;ms.forEach(m=>{const x=_rdCost(m+'-01',m+'-31');if(x==null)return;c+=x;e.who.forEach(w=>{h+=_ohW[m][w]?.h||0;});});
  if(!(c>0&&h>0)){const r=_rdDay(d||todayStr(),e.who,{hist:[e],ov:[]});c=r.c;h=e.who.length*8;}
  _rdHc={key,v:h>0?c/h:0};return _rdHc.v;
}
// ── חלון ההגדרות ──
let _rdE=null;
function rideModal(){
  if(S.user?.role!=='manager')return;
  const h=S.costs.rides?.hist||[],l=h[h.length-1],from=document.getElementById('cost-from')?.value||todayStr();
  const a=_payId(),b=_payId();
  _rdE={from:l?.from||from.slice(0,8)+'01',ov:JSON.parse(JSON.stringify(S.costs.rides?.ov||[])),
    ...JSON.parse(JSON.stringify(l?{drv:l.drv,tiers:l.tiers,who:l.who}:{drv:[{k:a,n:'',p:100},{k:b,n:'',p:150}],tiers:[{m:5,d:[a]},{m:8,d:[b]},{m:0,d:[a,b]}],
      who:S.workers.filter(w=>+(S.costs.workerTransport||{})[w.id]>0).map(w=>w.id)}))};
  document.getElementById('rd-wrap')?.remove();
  const wrap=document.createElement('div');wrap.id='rd-wrap';
  wrap.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:flex-start;justify-content:center;z-index:10000;padding:16px;overflow-y:auto';
  wrap.innerHTML='<div id="rd-box" style="background:var(--card);border-radius:14px;padding:18px;max-width:560px;width:100%;margin:auto;box-shadow:0 10px 40px rgba(0,0,0,.3)"></div>';
  document.body.appendChild(wrap);_rdDraw();
}
// הרכב כמו שיישמר: רשומה באותו תאריך מוחלפת, אחרת נוספת
function _rdMerged(){const e={from:_rdE.from,drv:_rdE.drv.map(x=>({k:x.k,n:String(x.n||'').trim(),p:+x.p||0})),tiers:_rdE.tiers.map(t=>({m:+t.m||0,d:t.d.filter(k=>_rdE.drv.some(x=>x.k===k))})),who:_rdE.who};
  return{hist:(S.costs.rides?.hist||[]).filter(x=>x.from!==e.from).concat([e]).sort((a,b)=>a.from.localeCompare(b.from)),ov:_rdE.ov.slice().sort((a,b)=>a.d.localeCompare(b.d))};}
function _rdDraw(){
  const E=_rdE,box=document.getElementById('rd-box');if(!box||!E)return;
  const nm=x=>esc(x.n||'נהג'),chip=(on,t,js)=>`<button class="btn" style="font-size:12px;padding:4px 10px;${on?'background:var(--green);color:#fff':'opacity:.65'}" onclick="${js}">${t}</button>`;
  const H='font-size:13px;font-weight:700;margin:14px 0 6px',hint='font-size:11px;color:var(--txt3)';
  const dm=d=>d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4);
  const srt=E.tiers.map((t,i)=>({t,i})).sort((a,b)=>(a.t.m||1e9)-(b.t.m||1e9));
  const ws=S.workers.filter(w=>w.role!=='manager');
  box.innerHTML=`<div style="font-size:16px;font-weight:800">🚌 נהגי הסעות</div>
    <div style="${hint};line-height:1.6">מחיר קבוע ליום לכל נהג. כל יום האפליקציה סופרת כמה מהנוסעים הגיעו וקובעת לפי זה איזה רכב נסע.</div>
    <div style="${H}">📅 בתוקף מתאריך <span dir="ltr" style="font-weight:400">${dm(E.from)}</span></div>
    <input type="date" value="${esc(E.from)}" onchange="if(this.value){_rdE.from=this.value;_rdDraw()}" style="width:100%;font-size:14px"/>
    <div style="${hint};margin-top:3px">שינוי מחיר מהיום? בחר תאריך חדש — מה שלפניו נשאר כמו שהיה.</div>
    <div style="${H}">נהגים ומחיר ליום</div>
    ${E.drv.map((x,i)=>`<div style="display:flex;gap:6px;margin-bottom:6px;align-items:center"><input type="text" placeholder="שם הנהג" value="${esc(x.n)}" onchange="_rdE.drv[${i}].n=this.value;_rdDraw()" style="flex:1;min-width:0;font-size:14px"/>
      <input type="number" min="0" value="${+x.p||''}" onchange="_rdE.drv[${i}].p=+this.value||0;_rdDraw()" style="width:84px;font-size:14px"/> ₪
      <button class="btn" style="color:var(--red-txt);padding:4px 9px" title="הסר" onclick="_rdE.drv.splice(${i},1);_rdDraw()">✕</button></div>`).join('')}
    <button class="btn" style="font-size:12px" onclick="_rdE.drv.push({k:_payId(),n:'',p:0});_rdDraw()">➕ נהג</button>
    <div style="${H}">איזה רכב נוסע?</div>
    ${srt.map(({t,i})=>`<div style="display:flex;gap:6px;margin-bottom:6px;align-items:center;flex-wrap:wrap">${t.m?`<span style="font-size:13px">עד</span><input type="number" min="1" value="${t.m}" onchange="_rdE.tiers[${i}].m=Math.max(1,parseInt(this.value)||1);_rdDraw()" style="width:64px;font-size:14px"/><span style="font-size:13px">נוסעים</span>`:'<span style="font-size:13px;min-width:120px">יותר מזה</span>'}
      ${E.drv.map(x=>chip(t.d.includes(x.k),nm(x),`_rdTog(_rdE.tiers[${i}].d,'${escj(x.k)}')`)).join('')}
      ${t.m?`<button class="btn" style="color:var(--red-txt);padding:4px 9px" title="הסר" onclick="_rdE.tiers.splice(${i},1);_rdDraw()">✕</button>`:''}</div>`).join('')}
    <button class="btn" style="font-size:12px" onclick="_rdE.tiers.push({m:Math.max(0,..._rdE.tiers.map(t=>t.m))+1,d:[]});_rdDraw()">➕ מדרגה</button>
    <div style="${H}">מי נוסע בהסעה (${E.who.length})</div>
    <div style="display:flex;gap:6px;flex-wrap:wrap">${ws.map(w=>chip(E.who.includes(w.id),esc(w.name),`_rdTog(_rdE.who,'${escj(w.id)}')`)).join('')}</div>
    <div style="${hint};margin-top:3px">למי שמסומן, "הסעה ₪/יום" בכרטיס שלו כבר לא נספר. מי שמקבל דמי נסיעה — לא לסמן.</div>
    <div style="${H}">ימים בטווח שבדוח <span style="font-weight:400;font-size:11px;color:var(--txt3)">לחיצה על נהג = תיקון היום ידנית</span></div>
    <div id="rd-days">${_rdDaysHtml(chip,nm)}</div>
    <div style="display:flex;gap:8px;margin-top:14px"><button class="btn primary" style="flex:1" onclick="_rdSave(this)">💾 שמור</button>
      <button class="btn" style="flex:1" onclick="document.getElementById('rd-wrap').remove()">ביטול</button></div>`;
}
function _rdDaysHtml(chip,nm){
  const from=document.getElementById('cost-from')?.value||'',to=document.getElementById('cost-to')?.value||'',rd=_rdMerged();
  const recs=(_costAtt||[]).filter(r=>r.date>=from&&r.date<=to),by=_rdByDay(recs);
  const ds=[...new Set([...Object.keys(by),...rd.ov.map(x=>x.d).filter(d=>d>=from&&d<=to)])].sort();
  const rows=_rdRows(recs,from,to,rd);
  const sum=rows.length?`<div style="font-size:13px;font-weight:700;margin-bottom:6px">${rows.map(r=>esc(r.n||'נהג')+': '+r.days+' ימים = ₪'+r.sum.toLocaleString()).join(' · ')}</div>`:'';
  return sum+`<div style="max-height:34vh;overflow-y:auto">${ds.map(d=>{const r=_rdDay(d,by[d],rd);if(!r)return'';
    return`<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:4px 0;border-bottom:0.5px solid var(--b);font-size:12px"><b dir="ltr" style="min-width:40px">${d.slice(8,10)}/${d.slice(5,7)}</b><span style="min-width:62px">${r.n} נוסעים</span>
      ${r.all.map(x=>chip(r.d.some(y=>y.k===x.k),nm(x),`_rdOv('${escj(d)}','${escj(x.k)}')`)).join('')}${r.man?`<a href="#" onclick="_rdE.ov=_rdE.ov.filter(x=>x.d!=='${escj(d)}');_rdDraw();return false" style="font-size:11px">↺ לפי הכלל</a>`:''}</div>`;}).join('')||'<div style="font-size:12px;color:var(--txt3)">אין נוכחות בטווח מהתאריך שבתוקף</div>'}</div>`;
}
function _rdTog(l,k){const i=l.indexOf(k);if(i<0)l.push(k);else l.splice(i,1);_rdDraw();}
function _rdOv(d,k){
  const cur=_rdDay(d,_rdByDay(_costAtt||[])[d],_rdMerged());if(!cur)return;
  const v=cur.d.map(x=>x.k),i=v.indexOf(k);if(i<0)v.push(k);else v.splice(i,1);
  _rdE.ov=_rdE.ov.filter(x=>x.d!==d).concat([{d,v}]);_rdDraw();
}
async function _rdSave(btn){
  const E=_rdE;if(!E)return;
  if(E.drv.some(x=>!String(x.n||'').trim()||!(+x.p>0))){alert('לכל נהג צריך שם ומחיר ליום');return;}
  const ms=E.tiers.map(t=>t.m);if(new Set(ms).size!==ms.length){alert('יש שתי מדרגות עם אותו מספר נוסעים');return;}
  if(!E.who.length){alert('סמן מי נוסע בהסעה');return;}
  if(!db||!S.fbConnected){alert('אין חיבור — לא נשמר');return;}
  const rides=_rdMerged();btn.disabled=true;
  try{await fbReplaceFields('adminSettings','costs',{rides});}catch(e){btn.disabled=false;alert('השמירה נכשלה: '+e.message);return;}
  S.costs.rides=rides;saveLS();document.getElementById('rd-wrap')?.remove();showToast('✅ נהגי ההסעות נשמרו');
  try{calcCosts();renderLoadedHourTable();}catch(e){}
}
