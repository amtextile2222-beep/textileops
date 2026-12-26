// 🏛 הערכת ביטוח לאומי ומס הכנסה לפי הרווח — לשונית רואה חשבון (25/12/2026, בקשת המשתמש). עוסק עצמאי בגיל עבודה, הערכה בלבד.
// רווח = הכנסות לפני מע"מ − (הוצאות פחות המע"מ שמוחזר) × האחוז המוכר − שכר עובדים והוצאות אחרות שמוזנים לכל חודש.
// החישוב על ממוצע חודשי של התקופה (מדרגות מס = ממוצע×12). ביטוח לאומי: הבסיס = רווח − 52% מהביטוח הלאומי (בלי בריאות) — הנוסחה הרשמית;
//   נבדק מול הדוגמה באתר ביטוח לאומי (ינואר 2026, 12,000 בחודש ⇒ 3,864 לרבעון).
// נשמר: adminSettings/acct_YYYY-MM.tax={w: שכר, o: אחר, pn: ביטוח לאומי ששולם, pt: מקדמות מס ששולמו} · adminSettings/acct.tx={pts: נקודות זיכוי, ded: ניכויים לשנה}
// 📄 כל השנה (26/12/2026, בקשת המשתמש): adminSettings/acct.base={שנה:{m: עד חודש, inc, exp, pn, pt}} = דוח רווח והפסד של רואה החשבון מינואר עד m (בלי מע"מ).
//   _txYear = הדוח שלו + החודשים שאחרי m מהאפליקציה. חודשים שכבר בדוח שלו לא נספרים שוב; תקופה פתוחה שמתחילה אחרי m+1 ⇒ בקשה לפתוח מ-m+1.
// ⚠ בינואר לעדכן את _TX (מדרגות המס מוקפאות עד סוף 2027; ביטוח לאומי משתנה כל שנה).
const _TX={
  2026:{br:[[84120,10],[120720,14],[228000,20],[301200,31],[560280,35],[721560,47],[Infinity,50]],pt:2904,ni:{red:7703,max:51910,min:3442,n1:4.47,h1:3.23,n2:12.83,h2:5.17}}
};
// 📅 הוצאה שנתית (ביטוח רכב, טסט): בדוח — פעם אחת, מלאה, בתאריך שלה; בחישוב המס — 1/12 לכל חודש, 12 חודשים מ-f, גם כשהתקופה הפתוחה היא אחרת.
//   adminSettings/acct.yr={מפתח שורה:{f: חודש התחלה, n: פירוט, a: סכום, b: הבסיס המוכר בלי מע"מ}} · null = לא שנתית.
let _acYr={};
const _yrN=mo=>{const[y,m]=String(mo).split('-').map(Number);return y*12+m;};
function _acYrFld(id,o,date){
  return `<div style="flex:1;min-width:230px;align-self:center"><label style="display:flex;gap:6px;align-items:center;font-size:13px;cursor:pointer"><input type="checkbox" id="${id}" ${o?'checked':''} onchange="document.getElementById('${id}-w').style.display=this.checked?'flex':'none'" style="width:17px;height:17px;margin:0">📅 הוצאה שנתית (ביטוח, טסט)</label>
    <div id="${id}-w" style="display:${o?'flex':'none'};gap:6px;align-items:center;font-size:12px;margin-top:6px">מתחילה בחודש <input type="month" id="${id}-f" value="${esc(o?.f||String(date||'').slice(0,7))}" style="font-size:13px;flex:1"/></div></div>`;
}
function _acYrFill(id,o){const c=document.getElementById(id);if(!c)return;c.checked=!!o;document.getElementById(id+'-f').value=o?.f||'';document.getElementById(id+'-w').style.display=o?'flex':'none';}
const _acYrRead=(id,date)=>document.getElementById(id)?.checked?{f:document.getElementById(id+'-f').value||String(date).slice(0,7)}:null;
const _yrBase=e=>_acPart(e.amount-e.rv,e.pct);
// rec = הרשומה שנשמרה (לחודש שמחוץ לתקופה הפתוחה, שאינו ב-_acExpAll)
async function _acYrSave(key,o,rec){
  if(!o&&!_acYr[key])return;
  let v=null;
  if(o){const e=_acExpAll().find(x=>x.key===key)||(()=>{const p=_acPcOf({e:rec.pct,v:rec.vpct});return{desc:rec.desc,amount:rec.amount,pct:p.e,rv:_acPart(rec.vat,p.v)};})();v={f:o.f,n:e.desc,a:e.amount,b:_yrBase(e)};}
  await fbSet('adminSettings','acct',{yr:{[key]:v}});if(v)_acYr[key]=v;else delete _acYr[key];
}
// החלק של ההוצאות השנתיות בתקופה הפתוחה
function _yrPart(months=_acD.months){
  const live=new Map(_acExpAll().map(e=>[e.key,e])),out=[];
  Object.entries(_acYr).forEach(([k,o])=>{if(!o?.f||!k.startsWith('m:')||_acCfg.xitems.includes(k))return;
    const e=live.get(k),st=_yrN(o.f),n=months.filter(m=>_yrN(m)>=st&&_yrN(m)<st+12).length;if(!n)return;
    out.push({n:e?e.desc:o.n,a:e?e.amount:o.a,f:o.f,k:n,v:_acR2((e?_yrBase(e):o.b)*n/12)});});
  return out;
}
let _acTx={pts:2.25,ded:0},_txOpen=false;
function _txRates(y){const ys=Object.keys(_TX).map(Number).sort((a,b)=>a-b),u=ys.filter(k=>k<=y).pop()||ys[0];return{..._TX[u],y:u};}
// ביטוח לאומי לחודש לפי רווח חודשי
function _txNi(p,R){
  const k=R.ni,f=(x)=>{const a=Math.min(x,k.red),b=Math.max(0,Math.min(x,k.max)-k.red);return{n:a*k.n1/100+b*k.n2/100,h:a*k.h1/100+b*k.h2/100};};
  p=Math.max(0,p);let x=p;for(let i=0;i<40;i++)x=Math.max(0,p-0.52*f(x).n);
  const base=Math.min(Math.max(x,k.min),k.max),r=f(base);return{base,n:r.n,h:r.h,t:r.n+r.h,min:x<k.min};
}
function _txInc(y,R,pts){let t=0,from=0;y=Math.max(0,y);for(const[to,p]of R.br){if(y>from)t+=(Math.min(y,to)-from)*p/100;from=to;}return Math.max(0,t-(+pts||0)*R.pt);}
function _txCalc(profit,n,o,y){
  const R=_txRates(y),pm=profit/n,ni=_txNi(pm,R),ya=Math.max(0,(pm-0.52*ni.n)*12-(+o.ded||0)),ty=_txInc(ya,R,o.pts);
  return{R,pm,ni,ya,ty,n,nT:_acR2(ni.t*n),nN:_acR2(ni.n*n),nH:_acR2(ni.h*n),nD:_acR2(0.52*ni.n*n),tT:_acR2(ty*n/12)};
}
let _acBase={};
function _txSum(months=_acD.months){
  const sum=(l,f)=>l.reduce((t,x)=>t+(+f(x)||0),0),n=months.length,T=_acD.tx||{},inM=d=>months.includes(String(d||'').slice(0,7)),m=k=>sum(months,mo=>T[mo]?.[k]);
  const inc=_acR2(sum(_acInc().filter(x=>inM(x.date)),x=>x.net)),exp=_acR2(sum(_acExp().filter(e=>!e.yr&&inM(e.date)),_yrBase)),yl=_yrPart(months),yv=_acR2(sum(yl,x=>x.v)),w=m('w'),o=m('o'),profit=_acR2(inc-exp-yv-w-o);
  return{inc,exp,yl,yv,w,o,pn:m('pn'),pt:m('pt'),profit,noW:months.filter(mo=>T[mo]?.w==null),..._txCalc(profit,n,_acTx,+_acD.to.slice(0,4))};
}
// null = לא הוזן דוח · {need} = צריך לפתוח תקופה מ-need · אחרת הסיכום לכל השנה
function _txYear(){
  const y=+_acD.to.slice(0,4),b=_acBase[y];if(!b||!(b.m>=1&&b.m<=12)||b.inc==null||b.exp==null)return null;
  const mo=_acD.months.filter(k=>k.slice(0,4)===String(y)&&+k.slice(5)>b.m),end=+_acD.to.slice(5),first=y+'-'+pad2(b.m+1);
  if(end>b.m&&mo[0]!==first)return{y,b,need:first};
  const a=mo.length?_txSum(mo):null,n=Math.max(end,b.m),aE=a?_acR2(a.exp+a.yv+a.w+a.o):0,inc=_acR2(b.inc+(a?.inc||0)),exp=_acR2(b.exp+aE),profit=_acR2(inc-exp);
  return{y,b,a,aE,mo,inc,exp,profit,pn:_acR2((+b.pn||0)+(a?.pn||0)),pt:_acR2((+b.pt||0)+(a?.pt||0)),noW:a?.noW||[],..._txCalc(profit,n,_acTx,y)};
}
function _txYearHtml(q,row,due){
  const y=+_acD.to.slice(0,4),b=_acBase[y]||{},f=(k,l,ph)=>`<div class="field" style="margin:0;flex:1;min-width:130px"><label>${l}</label><input type="number" id="tb-${k}" step="0.01" placeholder="${ph||''}" value="${esc(String(b[k]??''))}" style="font-size:13px"/></div>`;
  const form=`<details style="margin-top:10px" ${b.m?'':'open'}><summary style="font-size:13px;font-weight:600;cursor:pointer">📄 דוח רווח והפסד של רואה החשבון, מינואר ${y}</summary>
    <div style="font-size:12px;color:var(--txt3);margin:6px 0">סכומים בלי מע"מ, כמו בדוח שלו. האפליקציה תוסיף רק את החודשים שאחרי.</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end"><div class="field" style="margin:0;flex:1;min-width:110px"><label>הדוח עד חודש</label><select id="tb-m" style="font-size:13px"><option value="">—</option>${Array.from({length:12},(_,i)=>`<option value="${i+1}" ${b.m===i+1?'selected':''}>${pad2(i+1)}/${y}</option>`).join('')}</select></div>
    ${f('inc','סה"כ הכנסות')}${f('exp','סה"כ הוצאות')}${f('pn','ביטוח לאומי ששולם','לא חובה')}${f('pt','מקדמות מס ששולמו','לא חובה')}</div>
    <div style="display:flex;gap:8px;margin-top:8px"><button class="btn primary" style="font-size:13px" onclick="_txBaseSave()">💾 שמור</button>${b.m?'<button class="btn" style="font-size:13px" onclick="_txBaseSave(true)">🗑 נקה</button>':''}</div></details>`;
  const box=!q?'':q.need?`<div style="font-size:13px;color:var(--amber-txt);font-weight:600">⚠ לחישוב כל השנה צריך לפתוח את התקופה מ-${q.need}. <button class="btn" style="font-size:12px" onclick="_txOpenFrom('${q.need}')">📅 פתח</button></div>`
    :`<div style="font-size:14px;font-weight:700;margin-bottom:6px">📆 שנת ${q.y} — ${q.n===12?'כל השנה':'ינואר עד '+pad2(q.n)}</div><div style="display:flex;gap:18px;flex-wrap:wrap">
      <div style="flex:1;min-width:240px">${row('רווח לפי רואה החשבון (01–'+pad2(q.b.m)+')',dnMoney(q.b.inc-q.b.exp))}${q.a?row((q.a.profit<0?'הפסד':'רווח')+' לפי האפליקציה ('+q.mo.map(x=>x.slice(5)).join(', ')+')',(q.a.profit<0?'− ':'')+dnMoney(Math.abs(q.a.profit))):''}${row('סה"כ הכנסות',dnMoney(q.inc))}${row('סה"כ הוצאות','− '+dnMoney(q.exp))}${row(q.profit<0?'הפסד לשנה':'רווח לשנה',dnMoney(Math.abs(q.profit)),1)}</div>
      <div style="flex:1;min-width:240px">${row('ביטוח לאומי ובריאות',dnMoney(q.nT))}${row('מס הכנסה (אחרי נקודות זיכוי)',dnMoney(q.tT))}${row('סה"כ',dnMoney(q.nT+q.tT),1)}${row('נשאר לביטוח לאומי',due(_acR2(q.nT-q.pn)))}${row('נשאר למס הכנסה',due(_acR2(q.tT-q.pt)))}${q.b.pn==null||q.b.pt==null?'<div style="font-size:11px;color:var(--amber-txt)">⚠ לא הוזן מה שולם עד '+pad2(q.b.m)+' — "נשאר" גבוה מדי.</div>':''}</div></div>`;
  return `<div id="tx-year" style="border:1px solid var(--brd);border-radius:10px;padding:10px;margin-top:10px">${box}${form}</div>`;
}
function _txOpenFrom(k){const f=document.getElementById('ac-from');if(f){f.value=k;acLoad();}}
async function _txBaseSave(clear){
  if(S.user?.role!=='manager'||!_acD)return;
  const y=+_acD.to.slice(0,4),g=k=>{const v=document.getElementById('tb-'+k)?.value;return v===''||v==null?null:_acR2(parseFloat(v));};
  const v=clear?{m:null,inc:null,exp:null,pn:null,pt:null}:{m:g('m'),inc:g('inc'),exp:g('exp'),pn:g('pn'),pt:g('pt')};
  if(clear){if(!await showConfirm('ניקוי דוח רואה החשבון','למחוק את הסכומים של '+y+' מהחישוב?','נקה','חזור'))return;}
  else{if(!v.m){alert('בחר עד איזה חודש הדוח');return;}if(v.inc==null||v.exp==null){alert('יש להזין הכנסות והוצאות');return;}if([v.inc,v.exp,v.pn,v.pt].some(x=>x!=null&&!(x>=0))){alert('הסכומים צריכים להיות חיוביים, בלי מינוס וסוגריים');return;}}
  try{await fbSet('adminSettings','acct',{base:{[y]:v}});_acBase={..._acBase,[y]:v};_acDraw();showToast('✅ נשמר');}catch(e){showToast('⚠ לא נשמר: '+(e.message||''),'var(--red-txt)',6000);}
}
function _txHtml(){
  if(!_acD)return'';
  const r=_txSum(),y=+_acD.to.slice(0,4),row=(l,v,b)=>`<div style="display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:3px 0${b?';font-weight:700;border-top:1px solid var(--brd);margin-top:3px;padding-top:6px':''}"><span>${l}</span><span style="white-space:nowrap">${v}</span></div>`;
  const inp=(mo,k)=>`<input type="number" min="0" step="0.01" value="${esc(String(_acD.tx?.[mo]?.[k]??''))}" onchange="_txSet('${mo}','${k}',this.value)" style="font-size:13px;width:100%;min-width:84px"/>`;
  const th='style="padding:4px;text-align:right;font-size:11px;color:var(--txt2);font-weight:600"',tot=_acR2(r.nT+r.tT),due=(v)=>v<0?'שולם ביתר '+dnMoney(-v):dnMoney(v);
  const q=_txYear(),qy=q&&!q.need;
  return `<details class="card" style="margin-bottom:12px" ${_txOpen?'open':''} ontoggle="_txOpen=this.open"><summary class="sec" style="cursor:pointer;margin:0">🏛 ביטוח לאומי ומס הכנסה לפי הרווח (הערכה${qy?', שנת '+q.y:''}): <span id="tx-tot">${dnMoney(qy?q.nT+q.tT:tot)}</span></summary>
    ${_txYearHtml(q,row,due)}
    <div style="font-size:14px;font-weight:700;margin-top:12px">רק התקופה הפתוחה (${esc(_acPerTxt())})</div>
    ${r.noW.length?`<div id="tx-now" style="font-size:12px;color:var(--red-txt);font-weight:600;margin-top:8px">⚠ לא הוזן שכר עובדים ל-${r.noW.join(', ')} — הרווח והמס כאן גבוהים מדי. אם אין שכר, הקלד 0.</div>`:''}
    <div style="display:flex;gap:18px;flex-wrap:wrap;margin-top:10px">
      <div style="flex:1;min-width:240px">${row('הכנסות לפני מע"מ',dnMoney(r.inc))}${row('הוצאות מוכרות (בלי מע"מ שמוחזר)','− '+dnMoney(r.exp))}${r.yl.length?row('הוצאות שנתיות — החלק לתקופה','− '+dnMoney(r.yv))+r.yl.map(x=>`<div style="font-size:11px;color:var(--txt3);padding-right:10px">📅 ${esc(x.n)}: ${dnMoney(x.a)} לשנה · ${x.k}/12 · ${dnMoney(x.v)}</div>`).join(''):''}${row('שכר עובדים','− '+dnMoney(r.w))}${row('הוצאות אחרות','− '+dnMoney(r.o))}${row(r.profit<0?'הפסד בתקופה':'רווח בתקופה',dnMoney(Math.abs(r.profit)),1)}${r.n>1?row('ממוצע לחודש',dnMoney(r.pm)):''}</div>
      <div style="flex:1;min-width:240px">${row('ביטוח לאומי',dnMoney(r.nN))}${row('ביטוח בריאות',dnMoney(r.nH))}${r.profit>0?row('רווח בתקופה',dnMoney(r.profit),1)+row('פחות 52% מהביטוח הלאומי','− '+dnMoney(r.nD))+(+_acTx.ded?row('פחות ניכויים (פנסיה וכו׳)','− '+dnMoney(_acTx.ded*r.n/12)):'')+row('הכנסה חייבת במס',dnMoney(r.ya*r.n/12)):''}${row('מס הכנסה (אחרי נקודות זיכוי)',dnMoney(r.tT))}${row('סה"כ לתקופה',dnMoney(tot),1)}${row('נשאר לביטוח לאומי',due(_acR2(r.nT-r.pn)))}${row('נשאר למס הכנסה',due(_acR2(r.tT-r.pt)))}</div>
    </div>
    ${r.ni.min?`<div style="font-size:11px;color:var(--txt3)">ביטוח לאומי לפי הכנסה מזערית (${dnMoney(r.R.ni.min)} לחודש).</div>`:''}
    <div style="overflow-x:auto;margin-top:12px"><table style="width:100%;border-collapse:collapse"><thead><tr><th ${th}>חודש</th><th ${th}>שכר עובדים (עלות מעסיק, לפי התלושים)</th><th ${th}>הוצאות אחרות שאין להן חשבונית בדוח</th><th ${th}>ביטוח לאומי ששילמת</th><th ${th}>מקדמות מס ששילמת</th></tr></thead><tbody>
    ${_acD.months.map(mo=>`<tr><td style="padding:4px;font-size:12px;white-space:nowrap">${mo}</td>${['w','o','pn','pt'].map(k=>`<td style="padding:4px">${inp(mo,k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><div class="field" style="margin:0;flex:1;min-width:140px"><label>נקודות זיכוי של בעל/ת העסק</label><input type="number" id="tx-pts" min="0" max="30" step="0.25" value="${esc(String(_acTx.pts))}" onchange="_txCfg('pts',this.value)" style="font-size:13px"/></div>
      <div class="field" style="margin:0;flex:1;min-width:140px"><label>ניכויים לשנה (פנסיה, קרן השתלמות) ₪</label><input type="number" id="tx-ded" min="0" step="1" value="${esc(String(_acTx.ded||''))}" onchange="_txCfg('ded',this.value)" style="font-size:13px"/></div></div>
    <div style="font-size:11px;color:var(--txt3);margin-top:8px">הערכה לעצמאי בגיל עבודה לפי שיעורי ${r.R.y}${r.R.y!==y?' <b style="color:var(--amber-txt)">(השיעורים של '+y+' עוד לא עודכנו באפליקציה)</b>':''}, כאילו כל השנה דומה לתקופה הזו — ככל שבוחרים יותר חודשים, ההערכה מדויקת יותר. לא כולל הכנסות אחרות, פחת, הפסדים קודמים והטבות נוספות. התשלום בפועל הוא לפי המקדמות שנקבעו לך, וההפרש נסגר בדוח השנתי.</div>
  </details>`;
}
async function _txSet(mo,k,v){
  if(S.user?.role!=='manager'||!_acD)return;
  const x=v===''?null:_acR2(parseFloat(v));if(x!=null&&!(x>=0)){alert('הסכום לא תקין');_acDraw();return;}
  _acD.tx={..._acD.tx,[mo]:{...(_acD.tx?.[mo]||{}),[k]:x}};_acDraw();
  try{await fbSet('adminSettings','acct_'+mo,{tax:{[k]:x}});}catch(e){showToast('⚠ לא נשמר: '+(e.message||''),'var(--red-txt)',6000);}
}
async function _txCfg(k,v){
  if(S.user?.role!=='manager')return;
  const x=Math.max(0,parseFloat(v)||0);_acTx={..._acTx,[k]:x};_acDraw();
  try{await fbSet('adminSettings','acct',{tx:{[k]:x}});}catch(e){showToast('⚠ לא נשמר: '+(e.message||''),'var(--red-txt)',6000);}
}
