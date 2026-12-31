// ─── 🚛 הובלות (16/11/2026) ─────────────────────────────────────────────
// התחשבנות עם המובילים: מחיר לקולב תלייה, לשק, לקרטון ולגליל — לכל מוביל מחירון משלו.
// יוצא: מתעודות המשלוח — קולבים = חומר האריזה "קולב"/"קולב קליפס" שנרשם בתעודה (גם 👤 של הלקוח),
//   שקים/קרטונים = "אריזה חיצונית" (shipments[].outer). המוביל = shipments[].car (נבחר בחלון המשלוח).
// נכנס: יומן קליטה — אוסף intake/{id} = {id,date,cust,car,hang,sack,carton,roll,note,by,byName,at}
//   (Rules: אחראי/מנהל קוראים ורושמים, מחיקה — מנהל). נטען לפי דרישה לטווח התאריכים — לא מאזין קבוע.
// שמות המובילים: appSettings/carriers.list=[{id,name}] (כולם קוראים — לבחירה בחלון המשלוח; מנהל כותב).
// המחירון: adminSettings/transport.p={מוביל:{מפתח סוג:מחיר}} — מנהל בלבד, כמו שאר העלויות. הסוגים — trKinds().
// אותו מחיר ליחידה ביציאה ובכניסה.
// 🧩 סוגי ההובלה ניתנים לעריכה (30/11/2026, בקשת המשתמש) — appSettings/carriers.kinds=[{k,s,p,off?}]
// (k=מפתח קבוע בנתונים, s=יחיד, p=רבים). ברירת מחדל = הארבעה המקוריים. הסרה = off:true ולא מחיקה —
// תעודות/קליטות ישנות עם הסוג ממשיכות להציג את שמו, אבל הוא יוצא מהטבלאות, מהקליטה ומהחיוב.
// 'hang' נספר מחומר האריזה (קולב/קליפס) בתעודה; כל השאר — מ"אריזה חיצונית" בתעודה (outer) ומהקליטה.
const TR_DEF=[{k:'hang',s:'קולב תלייה',p:'קולבים'},{k:'sack',s:'שק',p:'שקים'},{k:'carton',s:'קרטון',p:'קרטונים'},{k:'roll',s:'גליל',p:'גלילים'}];
function trKindsAll(){const l=Array.isArray(S.trKinds)&&S.trKinds.length?S.trKinds.filter(x=>x&&x.k&&x.s):[];
  return [...l,...TR_DEF.filter(d=>!l.some(x=>x.k===d.k))];} // סוג ברירת מחדל שלא נשמר ⇒ פעיל
const trKinds=()=>trKindsAll().filter(x=>!x.off);
const trK=()=>trKinds().map(x=>[x.k,x.p||x.s,x.s]); // [מפתח, רבים, יחיד] — הצורה הישנה של הרשימה הקבועה
const trKName=(k,pl)=>{const x=trKindsAll().find(y=>y.k===k);return x?(pl?x.p||x.s:x.s):k;};
let _trPrices={}; // מ-adminSettings/transport (מנהל)
// 📍 תוספת לכל הגעה ללקוח (16/11/2026) — למשל חמודי: +₪60 בכל פעם שהוא מגיע לרעומה. adminSettings/transport.trip=[{car,cust,a}].
// "הגעה" = יום: כל התעודות של אותו לקוח עם אותו מוביל באותו יום + קליטה ממנו באותו יום (מסר ואסף) = הגעה אחת
let _trTrips=[];
// 🚫 (22/11/2026, החלטת המשתמש) יום שבו המוביל לא הגיע ללקוח בפועל (כמות קטנה — מסר במקום אחר) ⇒ בלי תוספת.
// adminSettings/transport.noTrip=['מוביל|לקוח|YYYY-MM-DD'] — סימון ידני של המנהל בחלון ההובלות.
let _trNoTrip=[];
const _trNoKey=(car,cust,day)=>car+'|'+cust+'|'+day;
let _trIntake=[],_trIntakeKey=''; // הקליטה שנטענה לטווח הנוכחי
const _trMgr=()=>S.user?.role==='manager';
const _trCan=()=>_trMgr()||S.user?.role==='supervisor';
const trCarriers=()=>(Array.isArray(S.carriers)?S.carriers:[]).filter(c=>c&&c.id);
function trCarName(id){if(!id)return 'לא נבחר מוביל';const c=trCarriers().find(x=>x.id===id);return c?c.name:'מוביל שנמחק';}
// כמויות ההובלה של תעודה אחת
function trShipQty(s){
  const q=_trZero();
  if('hang' in q)(s?.mats||[]).forEach(m=>{if(m.k==='hanger'||m.k==='clip')q.hang+=+m.n||0;});
  (s?.outer||[]).forEach(o=>{if(q[o.k]!=null)q[o.k]+=+o.n||0;});
  return q;
}
// 🚚 היום שבו התעודה יצאה מהמפעל (16/11/2026) — התעודה מופקת בסיום ההזמנה ולא מעידה על השליחה.
// s.dep = נכתב ב"🚚 יצא ללקוח" (pipeDepart) מ-16/11. ישנות: departedAt של ההזמנה כשהתעודה הופקה עד אליו.
// דגם לאישור (לא עובר בלוח) / תעודה מלפני PIPE_DEPART_FROM ⇒ תאריך התעודה. '' = עוד לא יצאה — לא בהובלות
function trShipDay(p,s){
  if(s.dep)return String(s.dep).slice(0,10);
  const d=String(s.date||'').slice(0,10);
  if(s.smp||(d&&d<PIPE_DEPART_FROM))return d;
  const depT=p.departedAt?Date.parse(p.departedAt):NaN;
  if(isNaN(depT)||_shipAtMs(s)>depT)return '';
  const x=new Date(depT),ld=x.getFullYear()+'-'+pad2(x.getMonth()+1)+'-'+pad2(x.getDate());
  return ld<d?d:ld;
}
const _trSum=(a,b)=>{trK().forEach(([k])=>a[k]=(a[k]||0)+(+b[k]||0));return a;};
const _trZero=()=>Object.fromEntries(trK().map(([k])=>[k,0]));
function _trCost(car,q){const p=_trPrices[car]||{};return trK().reduce((t,[k])=>t+(+q[k]||0)*(+p[k]||0),0);}
const _trQtyTxt=(q,kinds)=>(kinds||trK().map(x=>x[0])).filter(k=>+q[k]>0).map(k=>q[k]+' '+trKName(k,1)).join(' · ');
const _trDM=d=>d?String(d).slice(8,10)+'/'+String(d).slice(5,7):'';

// 🚛🚛 (16/11/2026) לרוב ההובלה עוברת דרך שני מובילים — אחד אוסף מהמפעל ומוסר לשני, השני מוביל ללקוח
// (ובקליטה — הפוך). car = הראשון, car2 = השני (לא חובה). כל מוביל נספר על כל הכמות לפי המחירון שלו —
// מוביל שלא מחייב ישירות ⇒ מחירים 0.
const trCarsOf=x=>{const a=[x?.car||'',x?.car2||''].filter(Boolean);return a.filter((c,i)=>a.indexOf(c)===i);};
// ── בחירת מוביל בחלון המשלוח / עריכת תעודה ──
// ברירת מחדל: הזוג של התעודה האחרונה של אותו לקוח
function trLastCars(cust){
  let best=['',''],bt='';const ok=id=>trCarriers().some(c=>c.id===id)?id:'';
  (S.products||[]).forEach(p=>{if(String(p.cust)!==String(cust))return;prodShipments(p).forEach(s=>{if(s.car&&String(s.at||s.date||'')>bt){bt=String(s.at||s.date||'');best=[s.car,s.car2||''];}});});
  return [ok(best[0]),ok(best[1])];
}
function _trOpts(v,none){const l=trCarriers();return `<option value="">${none}</option>${l.map(c=>`<option value="${esc(c.id)}"${c.id===v?' selected':''}>${esc(c.name)}</option>`).join('')}${v&&!l.some(c=>c.id===v)?`<option value="${esc(v)}" selected>מוביל שנמחק</option>`:''}`;}
function trCarSelHtml(cur,cur2,cust){
  if(!trCarriers().length)return _trMgr()?'<div style="font-size:11px;color:var(--txt3);margin-top:8px">🚛 להתחשבנות עם המובילים — הגדר מובילים ב"תעודות משלוח" ← 🚛 הובלות</div>':'';
  const[d1,d2]=cur!=null?[cur,cur2||'']:trLastCars(cust);
  const ss='flex:1;min-width:0;font-size:13px;padding:7px;border-radius:8px;border:1px solid var(--brd);background:var(--bg);color:var(--txt)';
  return `<div style="margin-top:9px"><div style="font-size:12px;font-weight:600;margin-bottom:4px">🚛 מובילים <span style="font-weight:400;color:var(--txt3)">— אוסף מהמפעל ⇐ מוסר ללקוח (השני לא חובה)</span></div>
    <div style="display:flex;gap:6px"><select id="ship-car" aria-label="מוביל ראשון" style="${ss}">${_trOpts(d1,'— מוביל —')}</select>
    <select id="ship-car2" aria-label="מוביל שני" style="${ss}">${_trOpts(d2,'— בלי מוביל שני —')}</select></div></div>`;
}
// null = אין שדה (אין מובילים) ⇒ לא נוגעים. שני ריקים/זהים ⇒ מנקים
function _shipCarVal(){const a=document.getElementById('ship-car'),b=document.getElementById('ship-car2');if(!a)return null;
  let car=a.value,car2=b?b.value:'';if(!car&&car2){car=car2;car2='';}if(car2===car)car2='';return{car,car2};}
// קובע car/car2 ברשומה (תעודה / קליטה)
function trApplyCars(r,v){if(!v)return r;if(v.car)r.car=v.car;else delete r.car;if(v.car2)r.car2=v.car2;else delete r.car2;return r;}

// ── חלון ההובלות ──
async function openTransport(){
  if(!_trCan())return;
  document.getElementById('tr-wrap')?.remove();
  const w=document.createElement('div');w.id='tr-wrap';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:10000;display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow-y:auto';
  w.onclick=e=>{if(e.target===w)w.remove();};
  const t=todayStr(),from=t.slice(0,8)+'01',fs='font-size:13px;padding:7px;border-radius:8px;border:1px solid var(--brd);background:var(--bg);color:var(--txt)';
  w.innerHTML=`<div style="background:var(--card);border-radius:14px;padding:18px;max-width:860px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.3);margin:auto">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap"><div style="font-size:17px;font-weight:800;flex:1">🚛 הובלות — מה יצא ומה נכנס</div>
      <button class="btn primary" style="font-size:12px" onclick="trIntakeDlg()">➕ קליטת סחורה</button>
      <button class="btn primary" style="font-size:12px" onclick="trDayDlg()">📋 דף יציאה למוביל</button>
      <button class="btn" style="font-size:12px" onclick="trPrintAsk()">🖨 הדפסה</button>
      <button class="btn" style="font-size:12px" onclick="trPrintAsk('wa')">💬 וואטסאפ</button>
      ${_trMgr()?'<button class="btn" style="font-size:12px" onclick="trCarriersDlg()">⚙ מובילים ומחירים</button>':''}
      <button class="btn" style="font-size:12px" onclick="document.getElementById('tr-wrap')?.remove()">✕</button></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
      <label style="font-size:12px">מתאריך<br><input id="tr-from" type="date" value="${from}" onchange="renderTransport()" style="${fs}"></label>
      <label style="font-size:12px">עד<br><input id="tr-to" type="date" value="${t}" onchange="renderTransport()" style="${fs}"></label>
      <label style="font-size:12px">מוביל<br><select id="tr-car" onchange="renderTransport()" style="${fs}"><option value="">כל המובילים</option>${trCarriers().map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}<option value="_none">לא נבחר מוביל</option></select></label>
    </div>
    <div id="tr-body"><div style="color:var(--txt3);font-size:13px">⏳ טוען…</div></div></div>`;
  document.body.appendChild(w);
  if(_trMgr()&&S.fbConnected)try{const d=await fbGet('adminSettings','transport');_trPrices=d?.p||{};_trTrips=Array.isArray(d?.trip)?d.trip:[];_trNoTrip=Array.isArray(d?.noTrip)?d.noTrip:[];await trPayLoad();}catch(e){}
  renderTransport();
}
async function _trLoadIntake(from,to,force){
  const key=from+'|'+to;if(!force&&key===_trIntakeKey)return;
  if(!db){_trIntake=[];return;}
  const{collection,getDocs,query,where}=window._fb;
  const sn=await getDocs(query(collection(db,'intake'),where('date','>=',from),where('date','<=',to)));
  _trIntake=sn.docs.map(d=>d.data()).filter(x=>x&&x.id);_trIntakeKey=key;
}
// 🧮 (19/12/2026) החישוב לפי מוביל — משותף לחלון ההובלות וללשונית רואה החשבון (acLoad). דורש _trLoadIntake(from,to) לפני
function _trCompute(from,to,cf,intake){
  const okCar=x=>{const l=trCarsOf(x);return !cf||(cf==='_none'?!l.length:l.includes(cf));};
  const allR=allDeliveryNotes().map(r=>({...r,day:trShipDay(r.p,r.s)}));
  const waiting=allR.filter(r=>!r.day&&String(r.s.date||'').slice(0,10)>=from&&String(r.s.date||'').slice(0,10)<=to).length; // תעודה בטווח שעוד לא יצאה
  const outs=allR.filter(r=>r.day&&r.day>=from&&r.day<=to&&okCar(r.s))
    .map(r=>({...r,q:trShipQty(r.s)})).sort((a,b)=>b.day.localeCompare(a.day)||(+b.s.no||0)-(+a.s.no||0));
  const ins=(intake||_trIntake).filter(x=>okCar(x)).sort((a,b)=>String(b.date).localeCompare(String(a.date))||(+b.at||0)-(+a.at||0));
  // סיכום לפי מוביל
  const by={};const g=c=>by[c]||(by[c]={out:_trZero(),in:_trZero(),nOut:0,nIn:0});
  // 🚛🚛 הובלה דרך שני מובילים ⇒ נספרת אצל כל אחד מהם (כל אחד לפי המחירון שלו). בסינון מוביל — רק הוא
  const carsIn=x=>{const l=trCarsOf(x);return !l.length?['']:cf&&cf!=='_none'?l.filter(c=>c===cf):l;};
  outs.forEach(r=>carsIn(r.s).forEach(c=>{const x=g(c);_trSum(x.out,r.q);x.nOut++;}));
  ins.forEach(r=>carsIn(r).forEach(c=>{const x=g(c);_trSum(x.in,r);x.nIn++;}));
  const keys=Object.keys(by).sort((a,b)=>(a?0:1)-(b?0:1)||trCarName(a).localeCompare(trCarName(b),'he'));
  // 📍 הגעות ללקוח עם תוספת — ימים שונים שבהם המוביל מסר ללקוח או אסף ממנו
  const visits=c=>_trTrips.filter(x=>x.car===c&&+x.a>0).map(x=>{const d=new Set();
    outs.forEach(r=>{if(String(r.p.cust)===String(x.cust)&&carsIn(r.s).includes(c))d.add(r.day);});
    ins.forEach(r=>{if(String(r.cust)===String(x.cust)&&carsIn(r).includes(c))d.add(String(r.date||'').slice(0,10));});
    const days=[...d].sort(),skip=days.filter(k=>_trNoTrip.includes(_trNoKey(c,x.cust,k)));
    return{cust:x.cust,a:+x.a,n:days.length-skip.length,days,skip};}).filter(v=>v.days.length);
  return {outs,ins,waiting,by,keys,visits,carsIn,allR};
}
// לתשלום למוביל c: מחירון × כמויות (יצא+נכנס) + תוספות הגעה ללקוח
function _trCarCost(c,x,vs){const all=_trSum(_trSum(_trZero(),x.out),x.in);return c?_trCost(c,all)+vs.reduce((s,v)=>s+v.n*v.a,0):0;}
// 💰 (30/12/2026, בקשת המשתמש) ההובלות נכנסות לבד לדף העלויות (19-costs) — אותו סכום כמו "לתשלום" בחלון ההובלות.
// מ-TR_COST_FROM; חודש שהמנהל רשם בו הובלה ב"הוצאות משתנות" (לפי חודש השיוך) ⇒ האוטומטי לא נוסף, שלא ייספר פעמיים.
const TR_COST_FROM='2026-12';
const _trManual=m=>(S.costs.variableExpenses||[]).filter(e=>vexpMonth(e)===m&&/הובל|מוביל|نقل/.test(e.desc||'')).reduce((s,e)=>s+Number(e.amount||0),0);
var _trMoCache={}; // {חודש: תוצאת trCostRange לחודש שלם} — לסגירת חודש (recordedExpenseSum סינכרונית)
// ⇒ [{m,total,by:[{c,cost}],waiting,noCar,noPrice,manual}] לכל חודש בטווח. כשל בקריאה ⇒ זורק (לא 0 בשקט)
async function trCostRange(from,to){
  if(from<TR_COST_FROM+'-01')from=TR_COST_FROM+'-01';
  if(from>to)return [];
  if(!db||!S.fbConnected)throw new Error('offline');
  const d=await fbGet('adminSettings','transport');
  if(d){_trPrices=d.p||{};_trTrips=Array.isArray(d.trip)?d.trip:[];_trNoTrip=Array.isArray(d.noTrip)?d.noTrip:[];}
  const{collection,getDocs,query,where}=window._fb;
  const sn=await getDocs(query(collection(db,'intake'),where('date','>=',from),where('date','<=',to)));
  if(sn.metadata?.fromCache)throw new Error('offline'); // מהמטמון ⇒ אולי חלקי
  const all=sn.docs.map(x=>x.data()).filter(x=>x&&x.id);
  const res=[];
  for(let[y,mo]=from.split('-').map(Number);;){
    const m=y+'-'+pad2(mo);if(m>to.slice(0,7))break;
    const a=from>m+'-01'?from:m+'-01',b=to<m+'-31'?to:m+'-31';
    const r=_trCompute(a,b,'',all.filter(x=>x.date>=a&&x.date<=b));
    const by=r.keys.filter(Boolean).map(c=>({c,cost:_trCarCost(c,r.by[c],r.visits(c))}));
    const noPrice=r.keys.some(c=>c&&trK().some(([k])=>(r.by[c].out[k]||0)+(r.by[c].in[k]||0)>0&&!(+(_trPrices[c]||{})[k])));
    const nc=r.by[''];
    res.push({m,total:by.reduce((s,x)=>s+x.cost,0),by,waiting:r.waiting,noCar:nc?nc.nOut+nc.nIn:0,noPrice,manual:_trManual(m)});
    if(++mo>12){mo=1;y++;}
  }
  return res;
}
// טוען את החודש השלם לסגירת חודש. false = הקריאה נכשלה ⇒ אסור לסגור (הסכום היה חסר בלי שרואים)
async function trLoadMonth(m){
  if(m<TR_COST_FROM||_trManual(m))return true;
  try{_trMoCache[m]=(await trCostRange(m+'-01',m+'-31'))[0]||null;return !!_trMoCache[m];}
  catch(e){delete _trMoCache[m];return false;}
}
async function renderTransport(force){
  const box=document.getElementById('tr-body');if(!box)return;
  const from=document.getElementById('tr-from')?.value||'0000',to=document.getElementById('tr-to')?.value||'9999',cf=document.getElementById('tr-car')?.value||'';
  try{await _trLoadIntake(from,to,force);}catch(e){box.innerHTML='<div style="color:var(--red-txt)">⚠ לא ניתן לטעון את יומן הקליטה: '+esc(e?.code||e?.message||e)+'</div>';return;}
  const {outs,ins,waiting,by,keys,visits,carsIn,allR}=_trCompute(from,to,cf);
  const mg=_trMgr(),th='style="text-align:right;padding:6px 8px;font-size:12px;color:var(--txt3);font-weight:600;border-bottom:1px solid var(--brd)"',td='style="padding:6px 8px;border-bottom:1px solid var(--brd);font-size:13px"';
  let tot=0;const tripRows=[];
  const sumRows=keys.map(c=>{const x=by[c],all=_trSum(_trSum(_trZero(),x.out),x.in),vs=c?visits(c):[],cost=_trCarCost(c,x,vs);
    if(c&&mg)vs.forEach(v=>v.days.forEach(k=>tripRows.push({c,cust:v.cust,a:v.a,day:k,off:v.skip.includes(k)})));tot+=cost;
    const noPrice=mg&&c&&trK().some(([k])=>all[k]>0&&!(+(_trPrices[c]||{})[k]));
    return `<tr><td ${td}><b>${esc(trCarName(c))}</b></td>
      <td ${td}>${_trQtyTxt(x.out)||'—'}<div style="font-size:11px;color:var(--txt3)">${x.nOut} תעודות</div></td>
      <td ${td}>${_trQtyTxt(x.in)||'—'}<div style="font-size:11px;color:var(--txt3)">${x.nIn} קליטות</div></td>
      ${mg?`<td ${td}>${c?'<b>'+dnMoney(cost)+'</b>'+vs.map(v=>`<div style="font-size:11px;color:var(--txt3)">כולל ${v.n} הגעות ל${esc(S.customerNames?.[v.cust]||v.cust)} × ${dnMoney(v.a)}${v.skip.length?` <span style="color:var(--amber-txt)">(${v.skip.length} ימים בלי הגעה)</span>`:''}</div>`).join('')+(noPrice?'<div style="font-size:11px;color:var(--amber-txt)">⚠ חסר מחיר</div>':''):'<span style="font-size:11px;color:var(--txt3)">בחרו מוביל בתעודות</span>'}</td>`:''}</tr>`;}).join('');
  const sum=keys.length?`<table style="width:100%;border-collapse:collapse;margin-bottom:14px"><tr><th ${th}>מוביל</th><th ${th}>יצא ללקוחות</th><th ${th}>נכנס למפעל</th>${mg?`<th ${th}>לתשלום</th>`:''}</tr>${sumRows}
    ${mg&&keys.filter(Boolean).length>1?`<tr><td ${td} colspan="3"><b>סה"כ</b></td><td ${td}><b>${dnMoney(tot)}</b></td></tr>`:''}</table>`
    :'<div style="color:var(--txt3);font-size:13px;margin-bottom:12px">אין הובלות בטווח הזה.</div>';
  // פירוט
  const carSel=(cur,on,none)=>`<select onchange="${on}" style="font-size:12px;padding:3px;border-radius:6px;border:1px solid var(--brd);background:var(--bg);color:var(--txt);max-width:130px;display:block;margin:1px 0">${_trOpts(cur,none)}</select>`;
  const outHtml=outs.map(r=>{const p=r.p,s=r.s,qt=_trQtyTxt(r.q);
    return `<tr><td ${td}>${_trDM(r.day)}${r.day!==String(s.date||'').slice(0,10)?`<div style="font-size:10px;color:var(--txt3)">תעודה ${_trDM(s.date)}</div>`:''}</td><td ${td}>${s.no?String(s.no).padStart(4,'0'):'—'}${s.smp?' <span style="font-size:11px;color:var(--blue-txt)">דגם</span>':''}</td>
      <td ${td}>${esc(custName(p.cust))}<div style="font-size:11px;color:var(--txt3)">${esc(p.name||p.prod||'')} · ${+s.total||0} יח'</div></td>
      <td ${td}>${qt||_trNoQtyHtml(r,allR)}</td>
      <td ${td}>${carSel(s.car||'',`trSetShipCar('${escj(p.id)}',${r.i},'car',this.value)`,'— מוביל —')}${s.car?carSel(s.car2||'',`trSetShipCar('${escj(p.id)}',${r.i},'car2',this.value)`,'+ מוביל שני'):''}</td></tr>`;}).join('');
  const inHtml=ins.map(x=>`<tr><td ${td}>${_trDM(x.date)}</td><td ${td}>${esc(custName(x.cust||''))}${x.note?`<div style="font-size:11px;color:var(--txt3)">${esc(x.note)}</div>`:''}</td>
      <td ${td}>${_trQtyTxt(x)||'—'}</td><td ${td}>${trCarsOf(x).length?trCarsOf(x).map(c=>esc(trCarName(c))).join(' ⇐ '):esc(trCarName(''))}</td>
      <td ${td} style="white-space:nowrap"><button class="btn" style="font-size:11px;padding:3px 7px" onclick="trIntakeDlg('${escj(x.id)}')">✏️</button>${mg?` <button class="btn" style="font-size:11px;padding:3px 7px" onclick="trIntakeDel('${escj(x.id)}')">🗑</button>`:''}</td></tr>`).join('');
  const tripHtml=tripRows.length?`<details style="margin-bottom:10px"><summary style="font-weight:700;cursor:pointer;font-size:14px">📍 הגעות ללקוח — תוספת (${tripRows.filter(t=>!t.off).length}/${tripRows.length})</summary>
    <div style="font-size:11px;color:var(--txt3);margin:4px 0 6px">יום שבו המוביל לא הגיע ללקוח בפועל (למשל כמות קטנה שנמסרה במקום אחר) — הורידו את הסימון ולא תיספר תוספת.</div>
    <table style="width:100%;border-collapse:collapse"><tr><th ${th}>תאריך</th><th ${th}>מוביל</th><th ${th}>לקוח</th><th ${th}>תוספת</th><th ${th}>הגיע</th></tr>
    ${tripRows.sort((a,b)=>b.day.localeCompare(a.day)).map(t=>`<tr${t.off?' style="opacity:.55"':''}><td ${td}>${_trDM(t.day)}</td><td ${td}>${esc(trCarName(t.c))}</td><td ${td}>${esc(custName(t.cust))}</td><td ${td}>${t.off?'—':dnMoney(t.a)}</td>
      <td ${td}><input type="checkbox" ${t.off?'':'checked'} style="width:18px;height:18px;cursor:pointer" onchange="trTripToggle('${escj(t.c)}','${escj(t.cust)}','${t.day}',this.checked)"></td></tr>`).join('')}</table></details>`:'';
  box.innerHTML=sum+(mg?'<div id="tr-pay"></div>':'')+tripHtml
    +(waiting?`<div style="font-size:12px;color:var(--amber-txt);margin-bottom:8px">⏳ ${waiting} תעודות בטווח עוד לא סומנו "🚚 יצא ללקוח" — הן ייכנסו להובלות ביום שיסומנו.</div>`:'')
    +`<details open style="margin-bottom:10px"><summary style="font-weight:700;cursor:pointer;font-size:14px">📤 יצא ללקוחות (${outs.length})</summary>
      ${outs.length?`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;margin-top:6px"><tr><th ${th}>יצא</th><th ${th}>תעודה</th><th ${th}>לקוח / דגם</th><th ${th}>הובלה</th><th ${th}>מוביל</th></tr>${outHtml}</table></div>
      <div style="font-size:11px;color:var(--txt3);margin-top:4px">התאריך = היום שבו סומן "🚚 יצא ללקוח" בלוח מצב הזמנות (לא תאריך התעודה). קולבים — מחומר האריזה שנרשם בתעודה (כולל 👤 של הלקוח). שקים/קרטונים — מ"📦 אריזה" בחלון המשלוח.</div>`:'<div style="font-size:13px;color:var(--txt3)">אין.</div>'}</details>
    <details open><summary style="font-weight:700;cursor:pointer;font-size:14px">📥 נכנס למפעל (${ins.length})</summary>
      ${ins.length?`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;margin-top:6px"><tr><th ${th}>תאריך</th><th ${th}>לקוח</th><th ${th}>מה נכנס</th><th ${th}>מוביל</th><th ${th}></th></tr>${inHtml}</table></div>`:'<div style="font-size:13px;color:var(--txt3)">אין — רשמו ב"➕ קליטת סחורה".</div>'}</details>`;
  if(mg)trPayRender(from,to,cf); // 💳 52-transport-pay.js
}
async function trTripToggle(car,cust,day,arrived){
  if(!_trMgr())return;
  const k=_trNoKey(car,cust,day);
  try{
    const d=S.fbConnected?await fbGet('adminSettings','transport'):null; // רשימה עדכנית מהשרת — לא לדרוס סימון של מכשיר אחר
    let l=Array.isArray(d?.noTrip)?d.noTrip:_trNoTrip.slice();
    l=l.filter(x=>x!==k);if(!arrived)l.push(k);
    await fbSet('adminSettings','transport',{noTrip:l});
    _trNoTrip=l;
    showToast(arrived?'📍 נספרה הגעה · '+_trDM(day):'🚫 בלי תוספת · '+_trDM(day));
  }catch(e){showToast('⚠ השמירה נכשלה: '+(e?.code||e?.message||e),'var(--red-txt)');}
  renderTransport();
}
// 🛍 (28/12/2026, בקשת המשתמש) כמה תעודות שיצאו באותו שק/קרטון: הכמות נרשמת בתעודה אחת, ובאחרות shipments[].inWith = המספר שלה.
// תצוגה בלבד — הכמויות והתשלום לא משתנים. בתוקף רק כשהתעודה השנייה: אותו לקוח, אותו יום יציאה, יש בה כמות; אחרת האזהרה חוזרת
const _trNo4=n=>String(n||0).padStart(4,'0');
const _trHosts=(r,all)=>all.filter(x=>x.s!==r.s&&+x.s.no>0&&x.day===r.day&&String(x.p.cust)===String(r.p.cust)&&_trQtyTxt(trShipQty(x.s)));
function _trNoQtyHtml(r,all){
  const hs=_trHosts(r,all),cur=hs.find(x=>+x.s.no===+r.s.inWith),l=[...new Set(hs.map(x=>+x.s.no))].sort((a,b)=>b-a);
  const top=cur?`<span style="font-size:12px;color:var(--txt2)">🛍 ארוז עם תעודה ${_trNo4(cur.s.no)}</span>`:'<span style="color:var(--amber-txt);font-size:12px">⚠ לא נרשמו קולבים/שקים</span>';
  return top+(l.length?`<select aria-label="ארוז עם תעודה אחרת" onchange="trSetInWith('${escj(r.p.id)}',${r.i},this.value)" style="font-size:12px;padding:3px;border-radius:6px;border:1px solid var(--brd);background:var(--bg);color:var(--txt);max-width:170px;display:block;margin-top:3px"><option value="">${cur?'— בטל סימון —':'🛍 ארוז עם תעודה…'}</option>${l.map(n=>`<option value="${n}"${cur&&+cur.s.no===n?' selected':''}>${_trNo4(n)}</option>`).join('')}</select>`:'');
}
async function trSetInWith(pid,idx,no){
  if(!_trCan())return;
  const p=(S.products||[]).find(x=>x.id===pid);if(!p)return;
  const list=prodShipments(p).map(s=>({...s}));const s=list[idx];if(!s)return;
  if(+no>0)s.inWith=+no;else delete s.inWith;
  const prev=p.shipments;p.shipments=list;
  if(S.fbConnected)try{await fbReplaceFields('products',p.id,{shipments:list});}catch(e){p.shipments=prev;showToast('⚠ השמירה נכשלה','var(--red-txt)');renderTransport();return;}
  saveLS();
  showToast(+no>0?'🛍 תעודה '+_trNo4(s.no)+' ארוזה עם '+_trNo4(no):'הסימון בוטל · תעודה '+_trNo4(s.no));
  renderTransport();
}
// שיוך מוביל לתעודה קיימת (גם בדיעבד) — רק car/car2, בלי לגעת בשאר התעודה. which = 'car' | 'car2'
async function trSetShipCar(pid,idx,which,car){
  if(!_trCan())return;
  const p=(S.products||[]).find(x=>x.id===pid);if(!p)return;
  const list=prodShipments(p).map(s=>({...s}));const s=list[idx];if(!s)return;
  const v={car:s.car||'',car2:s.car2||''};v[which==='car2'?'car2':'car']=car||'';
  if(!v.car&&v.car2){v.car=v.car2;v.car2='';}if(v.car2===v.car)v.car2='';
  trApplyCars(s,v);
  p.shipments=list;saveLS();
  if(S.fbConnected)try{await fbReplaceFields('products',p.id,{shipments:list});}catch(e){showToast('⚠ השמירה נכשלה','var(--red-txt)');return;}
  showToast('🚛 '+(trCarsOf(s).map(trCarName).join(' ⇐ ')||trCarName(''))+' · תעודה '+(s.no?String(s.no).padStart(4,'0'):''));
  renderTransport();
}

// ── קליטת סחורה ──
function trIntakeDlg(id){
  if(!_trCan())return;
  const x=id?_trIntake.find(r=>r.id===id):null;if(id&&!x)return;
  document.getElementById('tri-wrap')?.remove();
  const w=document.createElement('div');w.id='tri-wrap';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:10001;display:flex;align-items:center;justify-content:center;padding:16px';
  w.onclick=e=>{if(e.target===w)w.remove();};
  const fs='width:100%;font-size:14px;padding:8px;border-radius:8px;border:1px solid var(--brd);background:var(--bg);color:var(--txt)';
  const custs=Object.keys(S.customerNames||{}).sort();
  const lc=x||_trIntake.slice().sort((a,b)=>(+b.at||0)-(+a.at||0))[0]||{};
  w.innerHTML=`<div style="background:var(--card);border-radius:14px;padding:18px;max-width:380px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.3)">
    <div style="font-size:16px;font-weight:800;margin-bottom:10px">📥 ${x?'עריכת קליטה':'קליטת סחורה'}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <label style="font-size:12px;font-weight:600">תאריך<input id="tri-d" type="date" value="${esc(x?x.date:todayStr())}" max="${todayStr()}" style="${fs}"></label>
      <label style="font-size:12px;font-weight:600">לקוח<select id="tri-c" style="${fs}"><option value="">—</option>${custs.map(c=>`<option value="${esc(c)}"${x&&x.cust===c?' selected':''}>${esc(custName(c))}</option>`).join('')}</select></label>
      <label style="font-size:12px;font-weight:600">🚛 מוביל<select id="tri-car" style="${fs}">${_trOpts(lc.car||'','— לא נבחר —')}</select></label>
      <label style="font-size:12px;font-weight:600">🚛 מוביל שני<select id="tri-car2" style="${fs}">${_trOpts(lc.car2||'','— בלי —')}</select></label>
      ${trK().map(([k,l])=>`<label style="font-size:12px;font-weight:600">${l}<input id="tri-${k}" type="number" inputmode="numeric" min="0" value="${x&&+x[k]?+x[k]:''}" placeholder="0" style="${fs}"></label>`).join('')}
      <label style="font-size:12px;font-weight:600;grid-column:1/-1">📝 הערה<input id="tri-n" type="text" maxlength="140" value="${esc(x?.note||'')}" placeholder="למשל: בד להזמנה 00085" style="${fs}"></label>
    </div>
    <div style="display:flex;gap:8px;margin-top:12px"><button class="btn primary" style="flex:1;font-size:14px" onclick="trIntakeSave('${x?escj(x.id):''}')">שמור</button>
      <button class="btn" style="flex:1;font-size:14px" onclick="document.getElementById('tri-wrap')?.remove()">ביטול</button></div></div>`;
  document.body.appendChild(w);
}
async function trIntakeSave(id){
  const v=k=>Math.max(0,parseInt(document.getElementById('tri-'+k)?.value)||0);
  const date=document.getElementById('tri-d')?.value||'',cust=document.getElementById('tri-c')?.value||'';let car=document.getElementById('tri-car')?.value||'',car2=document.getElementById('tri-car2')?.value||'';
  if(!car&&car2){car=car2;car2='';}if(car2===car)car2=''; // fbSet = merge ⇒ car2 נשמר כ-'' ולא נמחק
  const q=Object.fromEntries(trK().map(([k])=>[k,v(k)])),note=(document.getElementById('tri-n')?.value||'').trim().slice(0,140);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>todayStr()){alert('תאריך לא תקין');return;}
  if(!Object.values(q).some(n=>n>0)){alert('רשמו כמה '+trK().map(x=>x[1]).join(' / ')+' נכנסו');return;}
  const old=id?_trIntake.find(r=>r.id===id):null;
  const rec={...(old||{}),id:id||('in_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)),date,cust,car,car2,...q,note,
    ...(old?{editAt:Date.now(),editBy:S.user?.name||S.user?.user||''}:{at:Date.now(),by:S.user?.id||'',byName:S.user?.name||S.user?.user||''})};
  try{await fbSet('intake',rec.id,rec);}catch(e){alert('השמירה נכשלה: '+(e?.code||e?.message||e));return;}
  document.getElementById('tri-wrap')?.remove();
  showToast('📥 נקלט: '+_trQtyTxt(q));
  _trIntakeKey='';if(document.getElementById('tr-wrap'))renderTransport(true);
}
async function trIntakeDel(id){
  if(!_trMgr())return;const x=_trIntake.find(r=>r.id===id);if(!x)return;
  if(!await showConfirm('מחיקת קליטה','למחוק את הקליטה מ-'+_trDM(x.date)+' ('+_trQtyTxt(x)+')?','מחק','חזור'))return;
  try{await fbDel('intake',id);}catch(e){alert('המחיקה נכשלה: '+(e?.code||e?.message||e));return;}
  _trIntakeKey='';renderTransport(true);
}

// ── מובילים ומחירים (מנהל) ──
function trCarriersDlg(){
  if(!_trMgr())return;
  document.getElementById('trc-wrap')?.remove();
  const w=document.createElement('div');w.id='trc-wrap';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:10001;display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto';
  w.onclick=e=>{if(e.target===w)w.remove();};
  w.innerHTML=`<div style="background:var(--card);border-radius:14px;padding:18px;max-width:640px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.3);margin:auto">
    <div style="font-size:16px;font-weight:800;margin-bottom:2px">⚙ מובילים ומחירים</div>
    <div style="font-size:12px;color:var(--txt3);margin-bottom:10px">מחיר ליחידה (₪) — אותו מחיר ביציאה ובכניסה. המחירים גלויים למנהל בלבד; שמות המובילים — לכל מי שרושם משלוח.</div>
    <details style="margin-bottom:10px"><summary style="font-size:14px;font-weight:700;cursor:pointer">🧩 סוגי הובלה (${trKinds().length})</summary>
      <div style="font-size:12px;color:var(--txt3);margin:4px 0 6px">שם ביחיד וברבים. סוג חדש מופיע בטבלת המחירים, בקליטת סחורה ובאריזה החיצונית בחלון המשלוח — <b>אחרי שמירה</b>. הסרה לא מוחקת נתונים ישנים, רק מוציאה את הסוג מהחשבון.${trKinds().some(x=>x.k==='hang')?' קולבים נספרים מחומר האריזה בתעודה.':''}</div>
      <div id="trc-kinds">${trKinds().map(x=>_trcKindRow(x)).join('')}</div>
      <button class="btn" style="width:100%;font-size:13px;margin-top:4px" onclick="document.getElementById('trc-kinds').insertAdjacentHTML('beforeend',_trcKindRow({}))">➕ סוג חדש</button></details>
    <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse" id="trc-t"><tr style="font-size:12px;color:var(--txt3)"><th style="text-align:right;padding:4px">שם המוביל</th>${trK().map(([,,s])=>`<th style="text-align:right;padding:4px">${esc(s)}</th>`).join('')}<th></th></tr>
      ${trCarriers().map(c=>_trcRow(c,_trPrices[c.id]||{})).join('')}</table></div>
    <button class="btn" style="width:100%;font-size:13px;margin-top:6px" onclick="document.getElementById('trc-t').insertAdjacentHTML('beforeend',_trcRow({id:'',name:''},{}))">➕ מוביל חדש</button>
    <div style="font-size:14px;font-weight:700;margin-top:16px">📍 תוספת לכל הגעה ללקוח</div>
    <div style="font-size:12px;color:var(--txt3);margin-bottom:6px">סכום קבוע בכל פעם שהמוביל מגיע ללקוח — למסור או לאסוף. כמה תעודות / מסירה ואיסוף באותו יום = הגעה אחת.${trCarriers().length?'':' שמרו קודם את המובילים.'}</div>
    <div id="trc-trips">${_trTrips.map(x=>_trcTripRow(x)).join('')}</div>
    ${trCarriers().length?`<button class="btn" style="width:100%;font-size:13px;margin-top:4px" onclick="document.getElementById('trc-trips').insertAdjacentHTML('beforeend',_trcTripRow({}))">➕ תוספת</button>`:''}
    <div style="display:flex;gap:8px;margin-top:12px"><button class="btn primary" style="flex:1;font-size:14px" onclick="trCarriersSave()">שמור</button>
      <button class="btn" style="flex:1;font-size:14px" onclick="document.getElementById('trc-wrap')?.remove()">ביטול</button></div></div>`;
  document.body.appendChild(w);
}
function _trcRow(c,p){
  const fs='width:100%;min-width:60px;font-size:13px;padding:6px;border-radius:6px;border:1px solid var(--brd);background:var(--bg);color:var(--txt)';
  return `<tr class="trc-r" data-id="${esc(c.id)}"><td style="padding:3px"><input class="trc-n" value="${esc(c.name)}" placeholder="שם" style="${fs};min-width:110px">
    <input class="trc-ph" value="${esc(c.phone||'')}" type="tel" inputmode="tel" dir="ltr" placeholder="📱 טלפון (לוואטסאפ)" style="${fs};min-width:110px;margin-top:3px;font-size:12px"></td>
    ${trK().map(([k])=>`<td style="padding:3px"><input class="trc-p" data-k="${k}" type="number" inputmode="decimal" min="0" step="0.01" value="${+p[k]||''}" placeholder="0" style="${fs}"></td>`).join('')}
    <td style="padding:3px"><button class="btn" style="font-size:12px;padding:4px 8px" title="הסר" onclick="this.closest('tr').remove()">🗑</button></td></tr>`;
}
function _trcKindRow(x){
  const fs='flex:1;min-width:0;font-size:13px;padding:6px;border-radius:6px;border:1px solid var(--brd);background:var(--bg);color:var(--txt)';
  return `<div class="trc-kind" data-k="${esc(x.k||'')}" style="display:flex;gap:6px;align-items:center;margin-bottom:5px">
    <input class="trk-s" value="${esc(x.s||'')}" placeholder="יחיד — למשל: ארגז" style="${fs}"><input class="trk-p" value="${esc(x.p||'')}" placeholder="רבים — ארגזים" style="${fs}">
    <button class="btn" style="font-size:12px;padding:4px 8px" title="הסר" onclick="this.closest('.trc-kind').remove()">🗑</button></div>`;
}
function _trcTripRow(x){
  const fs='font-size:13px;padding:6px;border-radius:6px;border:1px solid var(--brd);background:var(--bg);color:var(--txt)';
  const custs=Object.keys(S.customerNames||{}).sort();
  return `<div class="trc-trip" style="display:flex;gap:6px;align-items:center;margin-bottom:5px"><select class="trt-car" style="flex:1;min-width:0;${fs}">${_trOpts(x.car||'','— מוביל —')}</select>
    <select class="trt-cust" style="flex:1;min-width:0;${fs}"><option value="">— לקוח —</option>${custs.map(c=>`<option value="${esc(c)}"${c===x.cust?' selected':''}>${esc(custName(c))}</option>`).join('')}</select>
    <input class="trt-a" type="number" inputmode="decimal" min="0" step="0.01" value="${+x.a||''}" placeholder="₪" style="width:80px;${fs}">
    <button class="btn" style="font-size:12px;padding:4px 8px" title="הסר" onclick="this.closest('.trc-trip').remove()">🗑</button></div>`;
}
async function trCarriersSave(){
  const rows=[...document.querySelectorAll('#trc-t .trc-r')],list=[],p={};
  for(const r of rows){const name=r.querySelector('.trc-n').value.trim();if(!name)continue;
    const id=r.dataset.id||('car_'+Date.now().toString(36)+Math.random().toString(36).slice(2,5));
    if(list.some(c=>c.name===name)){alert('המוביל "'+name+'" מופיע פעמיים');return;}
    const phone=(r.querySelector('.trc-ph')?.value||'').replace(/[^\d+]/g,'').slice(0,16);
    list.push({id,name,...(phone?{phone}:{})});p[id]={};r.querySelectorAll('.trc-p').forEach(i=>{p[id][i.dataset.k]=Math.max(0,+i.value||0);});}
  // 🧩 סוגי ההובלה — מה שלא ברשימה מסומן off (לא נמחק: נתונים ישנים ממשיכים להציג את שמו)
  const kinds=[],seen=new Set();
  for(const r of document.querySelectorAll('#trc-kinds .trc-kind')){const s=r.querySelector('.trk-s').value.trim().slice(0,30),pl=r.querySelector('.trk-p').value.trim().slice(0,30)||s;
    if(!s)continue;if(seen.has(s)){alert('סוג ההובלה "'+s+'" מופיע פעמיים');return;}seen.add(s);
    kinds.push({k:r.dataset.k||('k_'+Date.now().toString(36)+Math.random().toString(36).slice(2,5)),s,p:pl});}
  if(!kinds.length){alert('צריך לפחות סוג הובלה אחד');return;}
  trKindsAll().forEach(x=>{if(!kinds.some(y=>y.k===x.k))kinds.push({k:x.k,s:x.s,p:x.p||x.s,off:true});});
  const ids=new Set(list.map(c=>c.id)),trip=[];
  for(const r of document.querySelectorAll('#trc-trips .trc-trip')){const car=r.querySelector('.trt-car').value,cust=r.querySelector('.trt-cust').value,a=Math.max(0,+r.querySelector('.trt-a').value||0);
    if(!car&&!cust&&!a)continue;if(!car||!cust||!a){alert('בתוספת להגעה — בחרו מוביל, לקוח וסכום');return;}
    if(!ids.has(car))continue; // המוביל הוסר
    if(trip.some(x=>x.car===car&&x.cust===cust)){alert('אותה תוספת (מוביל + לקוח) מופיעה פעמיים');return;}trip.push({car,cust,a});}
  try{await fbSet('appSettings','carriers',{list,kinds});await fbSet('adminSettings','transport',{p,trip});}catch(e){alert('השמירה נכשלה: '+(e?.code||e?.message||e));return;}
  S.carriers=list;S.trKinds=kinds;_trPrices={..._trPrices,...p};_trTrips=trip;saveLS();
  document.getElementById('trc-wrap')?.remove();showToast('🚛 נשמרו '+list.length+' מובילים');
  if(document.getElementById('tr-wrap'))openTransport();
}

// ── 🖨 דוח הובלות מודפס (16/11/2026) — דף לכל מוביל, לפי הסינון בחלון (תאריכים + מוביל) ──
// מנהל בוחר: עם מחירים (סכום לתשלום) או בלי — עותק למוביל להשוואה מול החשבון שלו. אחראי — תמיד בלי
// 💬 mode='wa' (16/11/2026) — אותו דוח כ-PDF (דף לכל מוביל) לוואטסאפ: חלון השיתוף בנייד / הורדה + שיחה עם המוביל
// (טלפון מחלון המובילים; כמה מובילים ⇒ בלי טלפון). _dnPdfBlob/_waSharePdf — כמו תעודת משלוח ומדבקות
async function trPrintAsk(mode){
  let withPrice=false;const wa=mode==='wa';
  // showConfirm3 = z-index 9999, חלון ההובלות 10000 ⇒ השאלה נפתחה מתחתיו. הרכיב נוסף מיד (סינכרוני) ⇒ מעלים אותו
  if(_trMgr()){const pr=showConfirm3(wa?'💬 דוח הובלות בוואטסאפ':'🖨 הדפסת דוח הובלות','לכלול את המחירים והסכום לתשלום?','💰 עם מחירים','📋 בלי מחירים — עותק למוביל','ביטול');
    const ov=document.body.lastElementChild;if(ov&&ov.querySelector('[onclick*="_c3res"]'))ov.style.zIndex='10005';
    const a=await pr;if(a===2||a==null)return;withPrice=a===0;}
  return trPrint(withPrice,mode);
}
async function trPrint(withPrice,mode){
  const from=document.getElementById('tr-from')?.value||'',to=document.getElementById('tr-to')?.value||'',cf=document.getElementById('tr-car')?.value||'';
  if(cf==='_none'){showToast('⚠ בחרו מוביל או "כל המובילים"','var(--red-txt)');return;}
  const inR=d=>{d=String(d||'').slice(0,10);return(!from||d>=from)&&(!to||d<=to);};
  const allOut=allDeliveryNotes().map(r=>({...r,day:trShipDay(r.p,r.s)})).filter(r=>r.day&&inR(r.day)).map(r=>({...r,q:trShipQty(r.s)}));
  const allIn=_trIntake.filter(x=>inR(x.date));
  const cars=(cf?[cf]:trCarriers().map(c=>c.id)).filter(c=>allOut.some(r=>trCarsOf(r.s).includes(c))||allIn.some(x=>trCarsOf(x).includes(c)));
  if(!cars.length){showToast('⚠ אין הובלות בסינון הנוכחי','var(--red-txt)');return;}
  const hd=d=>d?String(d).slice(8,10)+'/'+String(d).slice(5,7)+'/'+String(d).slice(0,4):'';
  const dm=d=>String(d||'').slice(8,10)+'/'+String(d||'').slice(5,7);
  const cn=c=>S.customerNames?.[c]||(c?'לקוח '+c:'—');
  const co=S.settings?.company||{},period=(from?hd(from):'תחילת הרישום')+' — '+(to?hd(to):'היום');
  const n=v=>+v?String(+v):'—',byDate=(a,b)=>String(a).localeCompare(String(b));
  const secs=cars.map(c=>{
    const outs=allOut.filter(r=>trCarsOf(r.s).includes(c)).sort((a,b)=>byDate(a.day,b.day)||(+a.s.no||0)-(+b.s.no||0));
    // 🗓 (16/11/2026) שורה ליום וללקוח — כל התעודות שיצאו יחד מסוכמות; בלי מספר תעודה ודגם
    const grp=[];outs.forEach(r=>{const k=r.day+'|'+r.p.cust;let g=grp.find(x=>x.k===k);if(!g){g={k,day:r.day,cust:r.p.cust,q:_trZero(),modes:new Set(),others:new Set()};grp.push(g);}
      _trSum(g.q,r.q);if(r.s.packMode)g.modes.add(r.s.packMode);trCarsOf(r.s).forEach(k=>g.others.add(k));});
    const modeTxt=g=>g.modes.has('mixed')||(g.modes.has('hang')&&g.modes.has('fold'))?'תלייה וקיפול':g.modes.has('hang')?'תלייה':g.modes.has('fold')?'קיפול':'—';
    const ins=allIn.filter(x=>trCarsOf(x).includes(c)).sort((a,b)=>byDate(a.date,b.date)||(+a.at||0)-(+b.at||0));
    const qo=outs.reduce((t,r)=>_trSum(t,r.q),_trZero()),qi=ins.reduce((t,x)=>_trSum(t,x),_trZero()),qa=_trSum(_trSum(_trZero(),qo),qi);
    const other=x=>trCarsOf(x).filter(k=>k!==c).map(trCarName).join(', ')||'—';
    const vs=_trTrips.filter(x=>x.car===c&&+x.a>0).map(x=>{const d=new Set();
      outs.forEach(r=>{if(String(r.p.cust)===String(x.cust))d.add(r.day);});
      ins.forEach(r=>{if(String(r.cust)===String(x.cust))d.add(String(r.date||'').slice(0,10));});
      const days=[...d].filter(k=>!_trNoTrip.includes(_trNoKey(c,x.cust,k))).sort();
      return{cust:x.cust,a:+x.a,n:days.length,days};}).filter(v=>v.n);
    const p=_trPrices[c]||{},kO=trK().filter(([k])=>qo[k]>0),kI=trK().filter(([k])=>qi[k]>0);
    let tot=0;
    const priceRows=trK().filter(([k])=>qa[k]>0).map(([k])=>{const s=qa[k]*(+p[k]||0);tot+=s;
      return `<tr><td>${esc(trKName(k))}</td><td class="c">${qo[k]||'—'}</td><td class="c">${qi[k]||'—'}</td><td class="c"><b>${qa[k]}</b></td>${withPrice?`<td class="c">${+p[k]?dnMoney(+p[k]):'<span class="miss">⚠ חסר</span>'}</td><td class="n">${dnMoney(s)}</td>`:''}</tr>`;}).join('')
      +vs.map(v=>{const s=v.n*v.a;tot+=s;return `<tr><td>📍 הגעות ל${esc(cn(v.cust))}<div class="pm">${v.days.map(dm).join(', ')}</div></td><td class="c" colspan="2"></td><td class="c"><b>${v.n}</b></td>${withPrice?`<td class="c">${dnMoney(v.a)}</td><td class="n">${dnMoney(s)}</td>`:''}</tr>`;}).join('');
    return `<section>
    <div class="top"><div><div class="co">${esc(co.name||'')}</div><div class="co-d">${co.phone?'טלפון: '+esc(co.phone):''}</div></div>
      <div class="doc"><h1>דוח הובלות — ${esc(trCarName(c))}</h1><div class="dt">תקופה: ${esc(period)}</div><div class="dt">הופק: ${hd(todayStr())}</div></div></div>
    <h2>📤 יצא ללקוחות</h2>
    ${grp.length?`<table><thead><tr><th class="c">תאריך יציאה</th><th>לקוח</th>${kO.map(([,l])=>`<th class="c">${esc(l)}</th>`).join('')}<th class="c">אריזה</th><th>מובילים</th></tr></thead><tbody>
      ${grp.map(g=>`<tr><td class="c">${dm(g.day)}</td><td>${esc(cn(g.cust))}</td>
        ${kO.map(([k])=>`<td class="c">${n(g.q[k])}</td>`).join('')}<td class="c">${modeTxt(g)}</td><td>${[...g.others].map(k=>esc(trCarName(k))).join(' ⇐ ')}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="2">סה"כ</td>${kO.map(([k])=>`<td class="c">${qo[k]}</td>`).join('')}<td colspan="2"></td></tr></tfoot></table>`:'<div class="none">אין</div>'}
    <h2>📥 נכנס למפעל (${ins.length})</h2>
    ${ins.length?`<table><thead><tr><th class="c">תאריך</th><th>לקוח</th>${kI.map(([,l])=>`<th class="c">${esc(l)}</th>`).join('')}<th>מוביל נוסף</th><th>הערה</th></tr></thead><tbody>
      ${ins.map(x=>`<tr><td class="c">${dm(x.date)}</td><td>${esc(cn(x.cust))}</td>${kI.map(([k])=>`<td class="c">${n(x[k])}</td>`).join('')}<td>${esc(other(x))}</td><td>${esc(x.note||'')}</td></tr>`).join('')}
      </tbody><tfoot><tr><td colspan="2">סה"כ</td>${kI.map(([k])=>`<td class="c">${qi[k]}</td>`).join('')}<td colspan="2"></td></tr></tfoot></table>`:'<div class="none">אין</div>'}
    <h2>סיכום</h2>
    <table class="sum"><thead><tr><th>פריט</th><th class="c">יצא</th><th class="c">נכנס</th><th class="c">סה"כ</th>${withPrice?'<th class="c">מחיר</th><th class="c">סכום</th>':''}</tr></thead><tbody>${priceRows}</tbody>
      ${withPrice?`<tfoot><tr><td colspan="5">לתשלום</td><td class="n">${dnMoney(tot)}</td></tr>${trPayRep(c,from,to,_tpR(tot))}</tfoot>`:''}</table>
    <div class="sign"><div><b>חתימת המפעל</b></div><div><b>חתימת המוביל</b></div></div>
    </section>`;});
  // 🖨 (16/11/2026) בלי כתובת/תאריך של הדפדפן בשולי הדף: @page בלי שוליים (הדפדפן מדפיס אותם בתוך השוליים) —
  // והשוליים עוברים לתוך הדף (ריפוד ה-section)
  const wrap=body=>`<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="UTF-8"/><title>דוח הובלות ${esc(cf?trCarName(cf):'')}</title><style>
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff;font-size:12.5px;padding:14mm 12mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}
section+section{page-break-before:always}
.top{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #185FA5;padding-bottom:8px;margin-bottom:12px}
.co{font-size:18px;font-weight:800;color:#185FA5}.co-d{font-size:11px;color:#444}
.doc{text-align:left}.doc h1{font-size:19px;font-weight:800;margin-bottom:4px}.doc .dt{font-size:11.5px;color:#444}
h2{font-size:13.5px;margin:14px 0 6px;color:#185FA5}
table{width:100%;border-collapse:collapse;font-size:12px}
thead th{background:#eef2ff;padding:6px;text-align:right;font-weight:700;border:1px solid #bbb}
td{padding:5px 6px;border:1px solid #ddd}.c{text-align:center}
td.n{text-align:center;font-weight:800;white-space:nowrap}
tfoot td{background:#eef2ff;font-weight:800;border:1px solid #bbb}
table.sum{width:auto;min-width:60%}
.ord{color:#888;font-size:10px}.pm{font-size:9.5px;color:#666}.miss{color:#b91c1c;font-weight:700}.none{color:#888;font-size:12px}
tr{page-break-inside:avoid}thead{display:table-header-group}
.sign{display:flex;gap:14px;margin-top:28px}.sign div{flex:1;border-top:1px solid #666;padding-top:5px;font-size:11px}
@media print{body{padding:0}section{padding:12mm 12mm 10mm}}
</style></head><body>${body}</body></html>`;
  if(mode!=='wa'&&!_isIOS()){printViaIframe(wrap(secs.join('')));return;}
  showToast('⏳ מכין PDF…','var(--txt3)',4000);
  let blob;try{blob=await _dnPdfBlob(secs.map(wrap));}catch(e){showToast('⚠ הכנת ה-PDF נכשלה: '+(e?.message||e),'var(--red-txt)',6000);return;}
  // 🍎 אייפון (16/11/2026): הדפסה מ-iframe לא עושה כלום ⇒ כמו תעודת משלוח — PDF ⇒ שיתוף ⇒ "הדפסה"
  if(mode!=='wa')return _printPdfBlob(blob,'transport-'+((from||todayStr()).slice(0,7))+'.pdf');
  // 💬 שם קובץ באנגלית (וואטסאפ במחשב מציג עברית כג'יבריש) · מוביל אחד ⇒ השיחה נפתחת אליו
  const one=cars.length===1?trCarriers().find(x=>x.id===cars[0]):null;
  const name='transport-'+((from||todayStr()).slice(0,7))+'.pdf'; // בלי מזהה המוביל (car_xxx — לא אומר כלום למקבל)
  const text='דוח הובלות'+(one?' — '+one.name:'')+' · '+period;
  await _waSharePdf(blob,name,text,one?_waPhone(one.phone):''); // showConfirm = z-index 100000 — מעל חלון ההובלות
}
