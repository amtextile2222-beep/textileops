// 📒 לשונית רואה חשבון (19/12/2026, בקשת המשתמש) — מנהל בלבד.
// תקופה = מחודש עד חודש (דו-חודשי למע"מ) ⇒ חשבוניות הכנסה (חשבוניות המס שנרשמו מהפנקס — taxInvs בחשבוניות העסקה, לפי תאריך חשבונית המס)
// + הוצאות: לשונית ההוצאות (לפי תאריך, רק הסוגים שנבחרו) · הוצאות משתנות מדף העלויות (חודש השיוך) ·
//   הובלות — לתשלום לכל מוביל שנבחר על כל התקופה (_trCompute/_trCarCost מ-30, אותו חישוב כמו בחלון ההובלות) ·
//   הוצאות ידניות עם צילום/קובץ (רק ללשונית הזו).
// ⚙ adminSettings/acct = {xcats:[סוגים שלא נכנסים; '_none' = בלי סוג], novar, cars:[מובילים שנכנסים], xitems:[שורות שהוסרו — _acKey]}
//   — סוג חדש נכנס אוטומטית, מוביל — רק כשסומן; ☑ בכל שורה מוריד/מחזיר אותה (נשמר).
// ✍ ידניות: adminSettings/acct_YYYY-MM.man=[{id,d,desc,amount,vat,n:מס' קבצים,no:מס' חשבונית}] (כמה בבת אחת — 46-inv-import) (החודש = לפי התאריך) · הקבצים: acctFiles/{id}={files:[{n,u}]} (Rules: מנהל).
// 🧮 מע"מ בהוצאות (25/12/2026, בקשת המשתמש): amount = כולל מע"מ, vat = המע"מ שבתוכו. ידנית ⇒ man[].vat · כל שורה אחרת ⇒ adminSettings/acct.vat={_acKey:סכום}
//   (fbSet = merge ⇒ נכתב מפתח אחד בכל פעם; 0 = בלי). הפרש = מע"מ הכנסות פחות מע"מ הוצאות — הערכה בלבד. 16% = חשבונית מקאסה (ספק מהרשות).
// ٪ אחוז מוכר (25/12/2026, בקשת המשתמש): pct = כמה מההוצאה מוכר, vpct = כמה מהמע"מ (חסר = כמו pct; שניהם חסרים = 100). ידנית ⇒ man[].pct/vpct ·
//   שורה אחרת ⇒ adminSettings/acct.pct={_acKey:{e,v}} · נזכר לפי ספק ⇒ acct.supP={ח.פ:{e,v}}. ra/rv = הסכום/המע"מ המוכרים; המע"מ בכרטיס — לפי rv. 66.67 = ⅔ מדויק.
// "⬇ הורד ZIP" = דוח PDF + הכנסות.csv + הוצאות.csv (אקסל) + תיקיות הצילומים · "📄 PDF" = הדוח לבד (_dnPdfBlob מ-22).
let _acD=null,_acCfg={xcats:[],novar:false,cars:[],xitems:[]},_acVatM={},_acPctM={};
const _acR2=v=>Math.round((+v||0)*100)/100;
const _acPc=v=>{v=v===''||v==null||!isFinite(+v)?null:Math.min(100,Math.max(0,+v));return v;};
const _acPart=(a,p)=>_acR2((+a||0)*(Math.abs(p-66.67)<0.011?200/3:p)/100);
// {e,v} ⇒ האחוזים בפועל; v=null ⇒ כמו ההוצאה
const _acPcOf=o=>{const e=_acPc(o?.e)??100;return{e,v:_acPc(o?.v)??e};};
const _acPcTxt=e=>e.pct===100&&e.vpct===100?'100%':e.pct===e.vpct||!e.vat?e.pct+'%':e.pct+'% · מע"מ '+e.vpct+'%';
const _acVatPct=()=>+(S.settings?.vatPct??18)||18;
const _acVatOf=(a,p)=>_acR2((+a||0)*p/(100+p)); // המע"מ שבתוך סכום כולל
// בדיקת מע"מ שהוזן: לא יותר מהשיעור המלא (סובלנות ₪1) — תופס סכום שהוקלד לפני מע"מ או ספרה מיותרת
function _acVatBad(a,v){const m=_acVatOf(a,Math.max(18,_acVatPct()));return v<0?'המע"מ לא יכול להיות שלילי':v>m+1?'המע"מ גבוה מדי: מתוך '+dnMoney(a)+' כולל מע"מ, המקסימום הוא '+dnMoney(m)+'.\nבדוק שהסכום שהוזן הוא הסכום הכולל.':'';}
function _acVatBal(inc,exp){const i=_acR2(inc.reduce((t,x)=>t+(+x.vat||0),0)),e=_acR2(exp.reduce((t,x)=>t+(+(x.rv??x.vat)||0),0));return{i,e,d:_acR2(i-e)};}
const _acMo=d=>d.getFullYear()+'-'+pad2(d.getMonth()+1);
function _acPrevMonth(){const d=new Date();d.setDate(1);d.setMonth(d.getMonth()-1);return _acMo(d);}
function _acMonths(f,t){const out=[];let[y,m]=f.split('-').map(Number);for(let i=0;i<24;i++){const k=y+'-'+pad2(m);out.push(k);if(k>=t)break;if(++m>12){m=1;y++;}}return out;}
const _acPer=()=>_acD?(_acD.from===_acD.to?_acD.from:_acD.from+'_'+_acD.to):'';
const _acPerTxt=()=>_acD?(_acD.from===_acD.to?_acD.from:_acD.from+' עד '+_acD.to):'';
function renderAcct(){
  const f=document.getElementById('ac-from'),t=document.getElementById('ac-to');if(!f||!t)return;
  if(!f.value)f.value=_acPrevMonth();if(!t.value)t.value=f.value;
  if(_acD&&_acD.from===f.value&&_acD.to===t.value)return _acDraw();
  acLoad();
}
// "דו-חודשי": מחודש זוגי-אי-זוגי לפי מע"מ (ינו'–פבר', מרץ–אפר' ...) — התקופה שמכילה את "מחודש"
function acBiMonth(){
  const f=document.getElementById('ac-from'),t=document.getElementById('ac-to');if(!f?.value)return;
  let[y,m]=f.value.split('-').map(Number);if(m%2===0)m--;
  f.value=y+'-'+pad2(m);t.value=y+'-'+pad2(m+1);acLoad();
}
const _acPay=e=>e.pay==='check'?'שיק/העברה'+(e.chk?.no?' '+e.chk.no:''):e.pay==='cash'?'מהקופה':_expPaid(e)?'שולם':e.pay==='open'?'לא שולם':'';
async function acLoad(){
  if(S.user?.role!=='manager')return;
  const fe=document.getElementById('ac-from'),te=document.getElementById('ac-to');
  let from=fe?.value||'',to=te?.value||'';if(!from)return;
  if(!to||to<from){to=from;if(te)te.value=to;}
  const months=_acMonths(from,to);to=months[months.length-1];if(te)te.value=to;
  const box=document.getElementById('ac-body');
  if(!db||!S.fbConnected){box.innerHTML='<div style="color:var(--red-txt)">⚠ אין חיבור</div>';return;}
  box.innerHTML='<div style="color:var(--txt3);padding:12px">⏳ טוען…</div>';
  const[y,mo]=to.split('-').map(Number),d0=from+'-01',d1=to+'-'+pad2(new Date(y,mo,0).getDate());
  let man=[],trans=[];const tx={};
  try{
    const[cfg,tp,mds]=await Promise.all([fbGet('adminSettings','acct'),fbGet('adminSettings','transport'),Promise.all(months.map(k=>fbGet('adminSettings','acct_'+k))),_pfLoad()]);
    _acCfg={xcats:cfg?.xcats||[],novar:!!cfg?.novar,cars:cfg?.cars||[],xitems:cfg?.xitems||[]};_acVatM={...(cfg?.vat||{})};_acSup={...(cfg?.sup||{})};_acPctM={...(cfg?.pct||{})};_acSupP={...(cfg?.supP||{})};_acYr={...(cfg?.yr||{})};_acTx={pts:2.25,ded:0,...(cfg?.tx||{})};mds.forEach((md,i)=>{if(md?.tax)tx[months[i]]=md.tax;});
    mds.forEach((md,i)=>(Array.isArray(md?.man)?md.man:[]).forEach(x=>man.push({...x,mo:months[i]})));
    _trPrices=tp?.p||{};_trTrips=Array.isArray(tp?.trip)?tp.trip:[];_trNoTrip=Array.isArray(tp?.noTrip)?tp.noTrip:[];
    await _trLoadIntake(d0,d1,true);
    const r=_trCompute(d0,d1,'');
    trans=r.keys.filter(Boolean).map(c=>({car:c,cost:Math.round(_trCarCost(c,r.by[c],r.visits(c))*100)/100,nOut:r.by[c].nOut,nIn:r.by[c].nIn}));
  }catch(e){box.innerHTML='<div style="color:var(--red-txt)">⚠ הטעינה נכשלה: '+esc(e.message||e.code||'')+'</div>';return;}
  const inc=[],inR=x=>{x=String(x||'').slice(0,10);return x>=d0&&x<=d1;};
  _pfList.forEach(d=>(d.taxInvs||[]).forEach(t=>{if(inR(t.date))inc.push({...t,key:'i:'+d._id+'_'+t.id,pf:d._id,pfNo:d.no||'',cust:d.custName||S.customerNames?.[d.cust]||d.cust||'',void:!!d.void});}));
  inc.sort((a,b)=>String(a.date).localeCompare(b.date)||String(a.no).localeCompare(String(b.no)));
  const wexp=(S.workerExpenses||[]).filter(e=>inR(e.date)).map(e=>({src:'w',key:'w:'+e.id,id:e.id,ck:e.cat||'_none',date:e.date,desc:e.desc||'',cat:e.cat?expCatName(e.cat):'',amount:+e.amount||0,by:e.workerName||'',pay:_acPay(e),photo:e.photo||''}));
  const vexp=(S.costs?.variableExpenses||[]).filter(e=>months.includes(vexpMonth(e))).map(e=>({src:'v',key:'v:'+(e.date||'')+'|'+(+e.amount||0)+'|'+(e.desc||''),date:e.date||'',desc:e.desc||'',
    cat:'הוצאה משתנה (עלויות)'+(e.month&&e.month!==String(e.date||'').slice(0,7)?' · נזקף ל-'+e.month:''),amount:+e.amount||0,by:'',pay:'',photo:''}));
  _acD={from,to,months,d0,d1,inc,wexp,vexp,trans,man,tx};_acDraw();
}
// כל ההוצאות לפי הבחירה ב-⚙ (כולל שורות שהוסרו ידנית — x=true)
function _acExpAll(){
  const{wexp,vexp,trans,man,d1}=_acD,c=_acCfg,P=_acPer();
  return wexp.filter(e=>!c.xcats.includes(e.ck))
    .concat(c.novar?[]:vexp)
    .concat(trans.filter(t=>c.cars.includes(t.car)&&t.cost>0).map(t=>({src:'t',key:'t:'+t.car+':'+P,date:d1,desc:'הובלות — '+trCarName(t.car)+' ('+t.nOut+' תעודות, '+t.nIn+' קליטות)',cat:'הובלות',amount:t.cost,by:'',pay:'',photo:''})))
    .concat(man.map(x=>({src:'m',key:'m:'+x.id,id:x.id,date:x.d,desc:x.desc||'',cat:'ידני',amount:+x.amount||0,by:'',pay:'',photo:'',n:+x.n||0,vat:+x.vat||0,pc:{e:x.pct,v:x.vpct}})))
    .map(e=>({...e,vat:e.src==='m'?e.vat:+_acVatM[e.key]||0,x:c.xitems.includes(e.key)}))
    .map(e=>{const p=_acPcOf(e.src==='m'?e.pc:_acPctM[e.key]);return{...e,pct:p.e,vpct:p.v,ra:_acPart(e.amount,p.e),rv:_acPart(e.vat,p.v),yr:_acYr[e.key]||null};})
    .sort((a,b)=>String(a.date).localeCompare(b.date));
}
// בלי מסמך (קבלה/חשבונית) — גם הוצאה מהעלויות והובלות, שהן סכום פנימי ולא חשבונית (25/12/2026)
const _acNoDoc=e=>!e.photo&&!e.n;
const _acExp=()=>_acExpAll().filter(e=>!e.x);
const _acInc=()=>_acD.inc.filter(t=>!_acCfg.xitems.includes(t.key));
function _acDraw(){
  const box=document.getElementById('ac-body');if(!box||!_acD)return;
  const expAll=_acExpAll(),exp=expAll.filter(e=>!e.x),inc=_acInc(),sum=(l,k)=>l.reduce((s,x)=>s+(+x[k]||0),0),c=_acCfg;
  const th='style="padding:5px 6px;text-align:right;border-bottom:1px solid var(--brd);font-size:11px;color:var(--txt2)"',td='style="padding:5px 6px;border-bottom:0.5px solid var(--b);font-size:12px"';
  const noImg=exp.filter(_acNoDoc).length,noTax=inc.filter(t=>!+t.imgs).length;
  const chip=(on,lbl,cb)=>`<label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;padding:4px 9px;border:1px solid var(--brd);border-radius:999px;margin:0 0 6px 6px;cursor:pointer;white-space:nowrap;background:${on?'var(--blue-bg,#e0f2fe)':'transparent'}"><input type="checkbox" ${on?'checked':''} onchange="${cb}" style="margin:0">${lbl}</label>`;
  const ck=(key,on)=>`<input type="checkbox" ${on?'checked':''} title="${on?'בדוח — לחץ להוריד':'הוסר מהדוח — לחץ להחזיר'}" onchange="acItem('${escj(key)}',this.checked)" style="width:17px;height:17px;cursor:pointer;margin:0">`;
  const fade=x=>x?' style="opacity:.4;text-decoration:line-through"':'';
  const cats=expCatsAll().filter(x=>!x.off||_acD.wexp.some(e=>e.ck===x.k));
  const xi=_acD.inc.length-inc.length,xe=expAll.length-exp.length,vb=_acVatBal(inc,exp),noVat=exp.filter(e=>!e.vat).length;
  box.innerHTML=`
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
    <div class="card" style="flex:1;min-width:140px;margin:0"><div style="font-size:11px;color:var(--txt3)">🧾 הכנסות (${inc.length})</div><div style="font-size:18px;font-weight:700">${dnMoney(sum(inc,'total'))}</div><div style="font-size:11px;color:var(--txt3)">מע"מ ${dnMoney(sum(inc,'vat'))}</div></div>
    <div class="card" style="flex:1;min-width:140px;margin:0"><div style="font-size:11px;color:var(--txt3)">💸 הוצאות (${exp.length})</div><div style="font-size:18px;font-weight:700">${dnMoney(sum(exp,'amount'))}</div>${sum(exp,'ra')<sum(exp,'amount')-0.004?`<div id="ac-rec" style="font-size:12px;font-weight:600">מוכר ${dnMoney(sum(exp,'ra'))}</div>`:''}<div style="font-size:11px;color:var(--txt3)">מע"מ מוכר ${dnMoney(vb.e)}</div><div style="font-size:11px;color:${noImg?'var(--amber-txt)':'var(--txt3)'}">${noImg?'⚠ '+noImg+' בלי חשבונית / קבלה':'לכולן יש צילום'}</div></div>
    <div class="card" style="flex:1;min-width:140px;margin:0"><div style="font-size:11px;color:var(--txt3)">🧮 מע"מ ${vb.d<0?'להחזר':'לתשלום'} (הערכה)</div><div id="ac-vat-d" style="font-size:18px;font-weight:700">${dnMoney(Math.abs(vb.d))}</div><div style="font-size:11px;color:${noVat?'var(--amber-txt)':'var(--txt3)'}">${noVat?'⚠ '+noVat+' הוצאות בלי מע"מ רשום':'הכנסות פחות הוצאות'}</div></div>
  </div>
  ${_txHtml()}
  <details class="card" style="margin-bottom:12px"><summary class="sec" style="cursor:pointer;margin:0">⚙ מה נכנס לדוח ההוצאות</summary>
    <div style="font-size:12px;font-weight:600;margin:10px 0 6px">סוגי הוצאות (מלשונית ההוצאות)</div>
    <div>${cats.map(x=>chip(!c.xcats.includes(x.k),esc(x.n),`acCfgSet('cat','${escj(x.k)}',this.checked)`)).join('')}${chip(!c.xcats.includes('_none'),'בלי סוג',"acCfgSet('cat','_none',this.checked)")}</div>
    <div style="font-size:12px;font-weight:600;margin:8px 0 6px">🚛 הובלות — לתשלום לנהג/מוביל</div>
    <div>${trCarriers().map(x=>{const t=_acD.trans.find(y=>y.car===x.id);return chip(c.cars.includes(x.id),esc(x.name)+(t?' · '+dnMoney(t.cost):''),`acCfgSet('car','${escj(x.id)}',this.checked)`);}).join('')||'<span style="font-size:11px;color:var(--txt3)">אין מובילים</span>'}</div>
    <div style="font-size:12px;font-weight:600;margin:8px 0 6px">אחר</div>
    <div>${chip(!c.novar,'הוצאות משתנות מדף העלויות',"acCfgSet('var','',this.checked)")}</div>
    <div style="font-size:11px;color:var(--txt3);margin-top:4px">☑ ליד כל שורה בטבלאות — הורדה/החזרה של שורה אחת.</div>
  </details>
  <div class="card" style="margin-bottom:12px"><div class="sec">🧾 חשבוניות הכנסה (חשבוניות מס)</div>
    ${_acD.inc.length?`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th ${th}></th><th ${th}>מס'</th><th ${th}>תאריך</th><th ${th}>לקוח</th><th ${th}>לפני מע"מ</th><th ${th}>מע"מ</th><th ${th}>סה"כ</th><th ${th}>צילום</th></tr></thead><tbody>
    ${_acD.inc.map(t=>{const x=c.xitems.includes(t.key);return `<tr><td ${td}>${ck(t.key,!x)}</td><td ${td}><span${fade(x)}><b>${esc(String(t.no))}</b></span>${t.void?' <span class="badge gray">עסקה בוטלה</span>':''}</td><td ${td}><span${fade(x)}>${esc(t.date)}</span></td><td ${td}><span${fade(x)}>${esc(t.cust)}</span></td><td ${td}><span${fade(x)}>${dnMoney(t.net)}</span></td><td ${td}><span${fade(x)}>${dnMoney(t.vat)}</span></td><td ${td}><span${fade(x)}><b>${dnMoney(t.total)}</b></span></td><td ${td}>${+t.imgs?'📷 '+(+t.imgs):'<span style="color:var(--amber-txt)">—</span>'}</td></tr>`;}).join('')}
    </tbody></table></div>${xi?`<div style="font-size:11px;color:var(--txt3);margin-top:6px">${xi} הוסרו מהדוח</div>`:''}${noTax?`<div style="font-size:11px;color:var(--amber-txt);margin-top:6px">⚠ ${noTax} בלי צילום — אפשר לצרף בחלון השיקים של חשבונית העסקה</div>`:''}`:'<div style="font-size:12px;color:var(--txt3)">לא נרשמו חשבוניות מס בתקופה הזו</div>'}
  </div>
  <div class="card"><div class="sec">💸 חשבוניות וקבלות הוצאה</div>
    <label class="btn primary" style="display:flex;justify-content:center;font-size:13px;margin-bottom:10px;cursor:pointer">📥 הוספת כמה חשבוניות (PDF / תמונות)<input type="file" id="ac-bulk" multiple accept="image/*,application/pdf,.pdf" style="display:none" onchange="acBulk(this)"/></label>
    <div id="ti-box" style="margin-bottom:10px">${_tiHtml()}</div>
    <details id="ac-m-box" style="margin-bottom:10px"><summary style="font-size:13px;font-weight:600;cursor:pointer">➕ הוצאה ידנית (עם צילום או קובץ)</summary>
      <input type="hidden" id="ac-m-id" value=""/>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;align-items:flex-end">
        <div class="field" style="margin:0;flex:1;min-width:120px"><label>תאריך</label><input type="date" id="ac-m-d" value="${_acD.d1}" style="font-size:13px"/></div>
        <div class="field" style="margin:0;flex:2;min-width:160px"><label>פירוט</label><input type="text" id="ac-m-desc" placeholder="לדוגמה: חשבון חשמל" style="font-size:13px"/></div>
        <div class="field" style="margin:0;flex:1;min-width:100px"><label>סכום כולל מע"מ (₪)</label><input type="number" id="ac-m-amt" min="0" step="0.01" style="font-size:13px"/></div>
        <div class="field" style="margin:0;flex:1;min-width:150px"><label>מזה מע"מ (₪)</label><div style="display:flex;gap:4px"><input type="number" id="ac-m-vat" min="0" step="0.01" placeholder="אין" style="font-size:13px;flex:1;min-width:70px"/>${_acVatBtns('ac-m-amt','ac-m-vat')}</div></div>
        ${_acPcFld('ac-m-pc','')}
        ${_acYrFld('ac-m-yr',null)}
      </div>
      <div class="field" style="margin-top:8px"><label id="ac-m-flbl">צילום / קובץ (תמונה או PDF, אפשר כמה)</label><input type="file" id="ac-m-file" multiple accept="image/*,application/pdf,.pdf" style="font-size:13px"/></div>
      <div style="display:flex;gap:8px;margin-top:8px"><button class="btn primary" id="ac-m-save" style="flex:1" onclick="acManSave()">💾 הוסף לדוח</button><button class="btn" id="ac-m-cancel" style="display:none" onclick="acManEdit('')">ביטול</button></div>
    </details>
    ${expAll.length?`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse"><thead><tr><th ${th}></th><th ${th}>תאריך</th><th ${th}>פירוט</th><th ${th}>סוג</th><th ${th}>סכום</th><th ${th}>מזה מע"מ</th><th ${th}>מוכר</th><th ${th}>תשלום</th><th ${th}>קבלה</th></tr></thead><tbody>
    ${expAll.map(e=>`<tr><td ${td}>${ck(e.key,!e.x)}</td><td ${td}><span${fade(e.x)}>${esc(e.date)}</span></td><td ${td}><span${fade(e.x)}>${esc(e.desc)}</span>${e.yr?`<div style="font-size:11px;color:var(--txt2)">📅 שנתית, מ-${esc(e.yr.f)}</div>`:''}${e.by?`<div style="font-size:10px;color:var(--txt3)">👤 ${esc(e.by)}</div>`:''}</td><td ${td}><span${fade(e.x)}>${esc(e.cat)}</span></td><td ${td}><span${fade(e.x)}><b>${dnMoney(e.amount)}</b></span></td><td ${td}><button class="btn" style="font-size:11px;padding:2px 8px;white-space:nowrap${e.vat?'':';opacity:.6'}${e.vat&&_acVatBad(e.amount,e.vat)?';color:var(--red-txt)':''}" title="רישום המע״מ של ההוצאה" onclick="acVatEdit('${escj(e.key)}')">${e.vat?dnMoney(e.vat):'+ מע"מ'}</button></td><td ${td}><button class="btn" style="font-size:11px;padding:2px 8px${e.pct===100&&e.vpct===100?';opacity:.6':''}" title="כמה מההוצאה ומהמע״מ מוכר" onclick="acVatEdit('${escj(e.key)}')">${esc(_acPcTxt(e))}</button>${e.pct<100?`<div style="font-size:11px;color:var(--txt2)">${dnMoney(e.ra)}</div>`:''}</td><td ${td}>${esc(e.pay)}</td>
      <td ${td} style="white-space:nowrap">${e.photo?`<button class="btn" style="font-size:11px;padding:2px 8px" onclick="acViewImg('${escj(e.id)}')">🖼</button>`:e.src==='m'&&e.n?`<button class="btn" style="font-size:11px;padding:2px 8px" onclick="acManView('${escj(e.id)}')">📎 ${e.n}</button>`:e.x?'':'<span style="color:var(--amber-txt);font-size:11px">⚠ חסרה</span>'}${e.src==='m'?` <button class="btn" style="font-size:11px;padding:2px 6px" onclick="acManEdit('${escj(e.id)}')">✏️</button> <button class="btn" style="font-size:11px;padding:2px 6px" onclick="acManDel('${escj(e.id)}')">🗑</button>`:''}</td></tr>`).join('')}
    </tbody></table></div>${exp.some(e=>_acNoDoc(e)&&(e.src==='v'||e.src==='t'))?'<div style="font-size:12px;color:var(--amber-txt);margin-top:6px">⚠ הוצאות מדף העלויות והובלות הן סכום פנימי, לא חשבונית. אחרי שמוסיפים את החשבונית עצמה (📥 למעלה) — הורד את ה-☑ מהשורה, כדי שלא תיספר פעמיים.</div>':''}${xe?`<div style="font-size:11px;color:var(--txt3);margin-top:6px">${xe} הוסרו מהדוח</div>`:''}`:'<div style="font-size:12px;color:var(--txt3)">אין הוצאות בתקופה הזו</div>'}
  </div>`;
}
function acViewImg(id){if(id)viewExpensePhoto(id);}
async function _acCfgSave(){try{await fbSet('adminSettings','acct',{..._acCfg,by:S.user?.name||'',at:Date.now()});}catch(e){showToast('⚠ הבחירה לא נשמרה: '+(e.message||''),'var(--red-txt)');}}
async function acCfgSet(kind,k,on){
  const c={..._acCfg,xcats:[..._acCfg.xcats],cars:[..._acCfg.cars]};
  if(kind==='cat')c.xcats=on?c.xcats.filter(x=>x!==k):[...new Set([...c.xcats,k])];
  if(kind==='car')c.cars=on?[...new Set([...c.cars,k])]:c.cars.filter(x=>x!==k);
  if(kind==='var')c.novar=!on;
  _acCfg=c;_acDraw();await _acCfgSave();
}
// ☑ שורה אחת בדוח / מחוצה לו — נשמר ב-xitems (נשארים 2000 האחרונים)
async function acItem(key,on){
  let l=_acCfg.xitems.filter(x=>x!==key);if(!on)l.push(key);
  _acCfg={..._acCfg,xitems:l.slice(-2000)};_acDraw();await _acCfgSave();
}
// ── 🧮 מע"מ של הוצאה ──
function _acVatBtns(aId,vId){const p=_acVatPct();return [p,...(p===16?[]:[16])].map(x=>`<button type="button" class="btn" style="font-size:11px;padding:2px 8px;white-space:nowrap" title="${x===16?'חשבונית מקאסה (ספק מהרשות)':'המע״מ שבתוך הסכום'}" onclick="_acVatFill('${aId}','${vId}',${x})">${x}%</button>`).join('');}
function _acVatFill(aId,vId,p){const a=parseFloat(document.getElementById(aId)?.value)||0,v=document.getElementById(vId);if(!(a>0)){alert('יש להזין קודם את הסכום הכולל');return;}v.value=_acVatOf(a,p).toFixed(2);}
// שני שדות אחוז (הוצאה / מע"מ) + בחירה מהירה. id = קידומת: <id>-e, <id>-v
function _acPcFld(id,o,cb){
  const f=(k,l,ph)=>`<div class="field" style="margin:0;flex:1;min-width:150px"><label>${l}</label><div style="display:flex;gap:4px"><input type="number" id="${id}-${k}" min="0" max="100" step="0.01" placeholder="${ph}" value="${esc(String((o||{})[k]??''))}" ${cb?`onchange="${cb}"`:''} style="font-size:13px;flex:1;min-width:60px"/>${(k==='e'?[100,45]:[66.67,25]).map(p=>`<button type="button" class="btn" style="font-size:11px;padding:2px 8px;white-space:nowrap" onclick="_acPcSet('${id}-${k}',${p})">${p===66.67?'⅔':p===25?'¼':p+'%'}</button>`).join('')}</div></div>`;
  return f('e','% מוכר מההוצאה','100')+f('v','% מוכר מהמע"מ','כמו ההוצאה');
}
function _acPcSet(id,p){const x=document.getElementById(id);if(!x)return;x.value=p;x.dispatchEvent(new Event('change'));}
function _acPcRead(id){const g=k=>{const v=document.getElementById(id+'-'+k)?.value;return v===''||v==null?null:+v;},e=g('e'),v=g('v');return{e,v,bad:[e,v].some(x=>x!=null&&!(x>=0&&x<=100))?'האחוז חייב להיות בין 0 ל-100':''};}
function acVatEdit(key){
  const e=_acD&&_acExpAll().find(x=>x.key===key);if(!e||S.user?.role!=='manager')return;
  document.getElementById('av-wrap')?.remove();
  const w=document.createElement('div');w.id='av-wrap';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;z-index:10001;padding:16px';
  w.innerHTML=`<div class="card" style="width:100%;max-width:360px"><div class="sec">🧮 מע"מ ואחוז מוכר</div>
    <div style="font-size:13px;margin-bottom:10px">${esc(e.desc)} · ${esc(e.date)}<br>סכום כולל: <b>${dnMoney(e.amount)}</b></div>
    <input type="hidden" id="av-a" value="${e.amount}"/>
    <div class="field"><label>מזה מע"מ (₪)</label><div style="display:flex;gap:4px"><input type="number" id="av-v" min="0" step="0.01" value="${e.vat||''}" placeholder="אין" style="flex:1;min-width:80px"/>${_acVatBtns('av-a','av-v')}</div></div>
    <div style="font-size:11px;color:var(--txt3)">16% — חשבונית מקאסה. ריק = בלי מע"מ.</div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${_acPcFld('av-pc',{e:e.pct===100?'':e.pct,v:e.vpct===e.pct?'':e.vpct})}</div>
    <div style="font-size:11px;color:var(--txt3);margin-top:6px">את האחוז קובע רואה החשבון. ריק = הכול מוכר.</div>
    ${e.src==='t'?'':`<div style="margin-top:10px">${_acYrFld('av-yr',e.yr,e.date)}</div>`}
    <div style="display:flex;gap:8px;margin-top:12px"><button class="btn primary" id="av-go" style="flex:1">💾 שמור</button><button class="btn" style="flex:1" onclick="document.getElementById('av-wrap').remove()">ביטול</button></div></div>`;
  document.body.appendChild(w);document.getElementById('av-go').onclick=()=>_acVatSave(key);document.getElementById('av-v').focus();
}
async function _acVatSave(key){
  const e=_acExpAll().find(x=>x.key===key),v=_acR2(parseFloat(document.getElementById('av-v')?.value)),b=document.getElementById('av-go');if(!e)return;
  const p=_acPcRead('av-pc'),bad=_acVatBad(e.amount,v)||p.bad;if(bad){alert(bad);return;}
  if(b)b.disabled=true;
  try{
    if(e.src==='m'){const m=_acD.man.find(y=>y.id===e.id);await _acManWrite(m.mo,l=>l.map(y=>y.id===e.id?{...y,vat:v,pct:p.e,vpct:p.v}:y));Object.assign(m,{vat:v,pct:p.e,vpct:p.v});}
    else{await fbSet('adminSettings','acct',{vat:{[key]:v},pct:{[key]:{e:p.e,v:p.v}}});_acVatM[key]=v;_acPctM[key]={e:p.e,v:p.v};}
    if(e.src!=='t')await _acYrSave(key,_acYrRead('av-yr',e.date));
    document.getElementById('av-wrap')?.remove();_acDraw();showToast('✅ נשמר');
  }catch(er){if(b)b.disabled=false;showToast('⚠ השמירה נכשלה: '+(er.message||''),'var(--red-txt)',6000);}
}
// ── ✍ הוצאה ידנית ──
const AC_FILE_MAX=950000; // מסמך Firestore עד 1MB
async function _acReadFiles(list){
  const out=[];
  for(const f of list){
    const pdf=/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name);
    if(pdf&&f.size<=AC_FILE_MAX*0.7){ // PDF קטן — כמו שהוא (base64 מגדיל ב-⅓)
      const u=await new Promise(res=>{const r=new FileReader();r.onload=e=>res(e.target.result);r.onerror=()=>res(null);r.readAsDataURL(f);});
      if(u){out.push({n:f.name,u});continue;}
    }
    (await _fileToImgs(f,6)).forEach((u,i,a)=>out.push({n:f.name.replace(/\.[^.]+$/,'')+(a.length>1?'_'+(i+1):'')+'.jpg',u}));
  }
  return out;
}
// כתיבה למסמך החודש של ההוצאה (קורא קודם מהשרת)
async function _acManWrite(mo,fn){
  const d=await fbGet('adminSettings','acct_'+mo),man=fn(Array.isArray(d?.man)?d.man:[]);
  await fbSet('adminSettings','acct_'+mo,{man,by:S.user?.name||'',at:Date.now()});
}
function acManEdit(id){
  const x=id&&(_acD?.man||[]).find(y=>y.id===id),$=k=>document.getElementById(k);
  $('ac-m-id').value=x?id:'';$('ac-m-d').value=x?x.d:_acD.d1;$('ac-m-desc').value=x?x.desc||'':'';$('ac-m-amt').value=x?x.amount:'';$('ac-m-vat').value=x&&+x.vat?x.vat:'';$('ac-m-pc-e').value=x?.pct??'';$('ac-m-pc-v').value=x?.vpct??'';_acYrFill('ac-m-yr',x?_acYr['m:'+x.id]:null);$('ac-m-file').value='';
  $('ac-m-save').textContent=x?'💾 שמור שינויים':'💾 הוסף לדוח';$('ac-m-cancel').style.display=x?'':'none';
  $('ac-m-flbl').textContent=x?'הוספת צילום / קובץ (הקיימים נשארים'+(+x.n?' — '+x.n+' קבצים':'')+')':'צילום / קובץ (תמונה או PDF, אפשר כמה)';
  const b=$('ac-m-box');if(x){b.open=true;b.scrollIntoView({behavior:'smooth',block:'center'});}
}
async function acManSave(){
  if(S.user?.role!=='manager'||!_acD)return;
  const id0=document.getElementById('ac-m-id')?.value||'',old=id0&&_acD.man.find(y=>y.id===id0);
  const d=document.getElementById('ac-m-d')?.value||'',desc=(document.getElementById('ac-m-desc')?.value||'').trim(),amount=Math.round((parseFloat(document.getElementById('ac-m-amt')?.value)||0)*100)/100;
  if(!d){alert('יש לבחור תאריך');return;}
  if(!desc){alert('יש להזין פירוט');return;}
  if(!(amount>0)){alert('יש להזין סכום');return;}
  const vat=_acR2(parseFloat(document.getElementById('ac-m-vat')?.value)),yr=_acYrRead('ac-m-yr',d),pc=_acPcRead('ac-m-pc'),bad=_acVatBad(amount,vat)||pc.bad;if(bad){alert(bad);return;}
  if((d<_acD.d0||d>_acD.d1)&&!confirm('התאריך מחוץ לתקופה שנבחרה — ההוצאה תירשם בחודש '+d.slice(0,7)+' ולא תופיע כאן. להמשיך?'))return;
  const btn=document.getElementById('ac-m-save');if(btn){btn.disabled=true;btn.textContent='⏳ שומר…';}
  try{
    const add=await _acReadFiles([...(document.getElementById('ac-m-file')?.files||[])]),id=old?old.id:'am'+Date.now();
    let n=old?+old.n||0:0;
    if(add.length){
      const cur=n?(await fbGet('acctFiles',id))?.files||[]:[],files=cur.concat(add);
      if(files.reduce((s,x)=>s+x.u.length,0)>AC_FILE_MAX){alert('הקבצים גדולים מדי — פצל לשתי הוצאות או צרף פחות עמודים');return;}
      await fbSet('acctFiles',id,{files,by:S.user?.name||'',at:Date.now()});n=files.length;
    }
    const rec={id,d,desc,amount,vat,n,no:old?.no||'',pct:pc.e,vpct:pc.v},mo=d.slice(0,7);
    if(old&&old.mo!==mo)await _acManWrite(old.mo,l=>l.filter(y=>y.id!==id));
    await _acManWrite(mo,l=>l.some(y=>y.id===id)?l.map(y=>y.id===id?rec:y):[...l,rec]);
    _acD.man=_acD.man.filter(y=>y.id!==id);if(_acD.months.includes(mo))_acD.man.push({...rec,mo});
    await _acYrSave('m:'+id,yr,rec);
    showToast(old?'✅ נשמר':'✅ נוסף לדוח');_acDraw();
  }catch(e){showToast('⚠ השמירה נכשלה: '+(e.message||''),'var(--red-txt)',6000);}
  finally{if(btn){btn.disabled=false;btn.textContent='💾 הוסף לדוח';}}
}
async function acManDel(id){
  const x=(_acD?.man||[]).find(y=>y.id===id);if(!x)return;
  if(!await showConfirm('מחיקת הוצאה ידנית','למחוק את "'+esc(x.desc)+'" ('+dnMoney(x.amount)+') והקבצים שלה?','מחק','חזור'))return;
  try{await _acManWrite(x.mo,l=>l.filter(y=>y.id!==id));_acD.man=_acD.man.filter(y=>y.id!==id);if(+x.n)try{await fbDel('acctFiles',id);}catch(e){}try{await _acYrSave('m:'+id,null);}catch(e){}_acDraw();showToast('🗑 נמחק');}
  catch(e){showToast('⚠ המחיקה נכשלה: '+(e.message||''),'var(--red-txt)');}
}
async function acManView(id){
  try{
    const d=await fbGet('acctFiles',id),fl=d?.files||[];if(!fl.length){showToast('⚠ הקובץ לא נמצא','var(--amber-txt)');return;}
    for(const f of fl){const x=_acDataUrl(f.u);if(x?.ext==='pdf')await _dlFile(new Blob([x.b],{type:'application/pdf'}),f.n||'file.pdf');}
    const im=fl.filter(g=>/^data:image\//.test(g.u));if(!im.length)return;
    closeExpensePhoto();const ov=document.createElement('div');ov.id='exp-photo-overlay';
    ov.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.9);z-index:99999;display:flex;flex-direction:column;align-items:center;gap:10px;padding:16px;overflow-y:auto';
    ov.onclick=closeExpensePhoto;
    ov.innerHTML=im.map(g=>`<img src="${g.u}" style="max-width:96vw;max-height:80vh;border-radius:6px"/>`).join('')+'<button style="background:#fff;color:#111;border:none;border-radius:8px;padding:10px 28px;font-size:15px;font-weight:600;cursor:pointer">✕ סגור</button>';
    document.body.appendChild(ov);
  }catch(e){showToast('⚠ '+(e.message||''),'var(--red-txt)');}
}
// ── 📄 דוח PDF ──
function _acReportHtml(){
  const inc=_acInc(),exp=_acExp(),s=(l,k)=>l.reduce((t,x)=>t+(+x[k]||0),0),biz=S.settings?.bizName||S.settings?.companyName||'',vb=_acVatBal(inc,exp);
  const td='style="padding:4px 6px;border-bottom:1px solid #ddd"',th='style="padding:5px 6px;border-bottom:2px solid #333;text-align:right;background:#f3f4f6"',num='style="padding:4px 6px;border-bottom:1px solid #ddd;white-space:nowrap"';
  const byCat={};exp.forEach(e=>{const k=e.cat.split(' · ')[0]||'בלי סוג';byCat[k]=(byCat[k]||0)+e.amount;});
  return `<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"><style>body{font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#111;margin:0}h1{font-size:20px;margin:0 0 2px}h2{font-size:15px;margin:16px 0 6px}table{width:100%;border-collapse:collapse}.tot td{font-weight:700;border-top:2px solid #333}.sum{display:flex;gap:10px;margin:10px 0}.sum div{flex:1;border:1px solid #ccc;border-radius:6px;padding:8px}.sum b{display:block;font-size:16px}</style></head><body>
  <h1>דוח לרואה החשבון — ${esc(_acPerTxt())}</h1><div style="color:#555">${esc(biz)}${biz?' · ':''}הופק ${esc(todayStr())}</div>
  <div class="sum"><div>הכנסות (${inc.length})<b>${dnMoney(s(inc,'total'))}</b>לפני מע"מ ${dnMoney(s(inc,'net'))} · מע"מ ${dnMoney(s(inc,'vat'))}</div><div>הוצאות (${exp.length})<b>${dnMoney(s(exp,'amount'))}</b>מוכר ${dnMoney(s(exp,'ra'))} · מע"מ מוכר ${dnMoney(vb.e)}<br>${Object.entries(byCat).map(([k,v])=>esc(k)+': '+dnMoney(v)).join(' · ')}</div><div>מע"מ ${vb.d<0?'להחזר':'לתשלום'} (הערכה)<b>${dnMoney(Math.abs(vb.d))}</b>הכנסות פחות הוצאות, לפי מה שנרשם</div></div>
  <h2>חשבוניות הכנסה (חשבוניות מס)</h2>
  <table><tr><th ${th}>מס'</th><th ${th}>תאריך</th><th ${th}>לקוח</th><th ${th}>לפני מע"מ</th><th ${th}>מע"מ</th><th ${th}>סה"כ</th></tr>
  ${inc.map(t=>`<tr><td ${td}>${esc(String(t.no))}</td><td ${num}>${esc(t.date)}</td><td ${td}>${esc(t.cust)}${t.void?' (עסקה בוטלה)':''}</td><td ${num}>${dnMoney(t.net)}</td><td ${num}>${dnMoney(t.vat)}</td><td ${num}>${dnMoney(t.total)}</td></tr>`).join('')||`<tr><td ${td} colspan="6">אין</td></tr>`}
  <tr class="tot"><td ${td} colspan="3">סה"כ</td><td ${num}>${dnMoney(s(inc,'net'))}</td><td ${num}>${dnMoney(s(inc,'vat'))}</td><td ${num}>${dnMoney(s(inc,'total'))}</td></tr></table>
  <h2>הוצאות</h2>
  <table><tr><th ${th}>#</th><th ${th}>תאריך</th><th ${th}>פירוט</th><th ${th}>סוג</th><th ${th}>תשלום</th><th ${th}>קבלה</th><th ${th}>סכום</th><th ${th}>מזה מע"מ</th><th ${th}>% מוכר</th><th ${th}>סכום מוכר</th><th ${th}>מע"מ מוכר</th></tr>
  ${exp.map((e,i)=>`<tr><td ${td}>${i+1}</td><td ${num}>${esc(e.date)}</td><td ${td}>${esc(e.desc)}</td><td ${td}>${esc(e.cat)}</td><td ${td}>${esc(e.pay)}</td><td ${td}>${_acNoDoc(e)?'חסר':'✓'}</td><td ${num}>${dnMoney(e.amount)}</td><td ${num}>${e.vat?dnMoney(e.vat):''}</td><td ${td}>${esc(_acPcTxt(e))}</td><td ${num}>${dnMoney(e.ra)}</td><td ${num}>${e.vat?dnMoney(e.rv):''}</td></tr>`).join('')||`<tr><td ${td} colspan="11">אין</td></tr>`}
  <tr class="tot"><td ${td} colspan="6">סה"כ</td><td ${num}>${dnMoney(s(exp,'amount'))}</td><td ${num}>${dnMoney(s(exp,'vat'))}</td><td></td><td ${num}>${dnMoney(s(exp,'ra'))}</td><td ${num}>${dnMoney(vb.e)}</td></tr></table>
  <div style="font-size:11px;color:#555;margin-top:4px">סכום מוכר = הסכום הכולל × האחוז שהוזן. המע"מ המוכר = המע"מ × האחוז שלו.</div>
  </body></html>`;
}
// 🖼 צילומי החשבוניות של הדוח, לפי הסדר: [{t: כותרת, u: תמונה}] — PDF ⇒ תמונה לכל עמוד. miss = מה שלא נטען
async function _acScans(){
  const out=[];let miss=0;const{doc,getDoc}=window._fb;
  const push=async(t,l)=>{for(const u of l||[]){
    if(!/^data:application\/pdf/.test(u)){out.push({t,u});continue;}
    try{const x=_acDataUrl(u),im=await _fileToImgs(new File([x.b],'x.pdf',{type:'application/pdf'}),30);if(!im.length)miss++;im.forEach(v=>out.push({t,u:v}));}catch(e){miss++;}}};
  for(const t of _acInc())if(+t.imgs)try{await push('חשבונית מס '+t.no+' · '+t.cust+' · '+t.date,(await getDoc(doc(db,'checkImages',t.pf+'_'+t.id))).data()?.imgs);}catch(e){miss++;}
  const exp=_acExp();
  for(let i=0;i<exp.length;i++){const e=exp[i],t='הוצאה '+(i+1)+' · '+e.desc+' · '+e.date+' · '+dnMoney(e.amount);
    if(e.photo)await push(t,[e.photo]);
    if(e.src==='m'&&e.n)try{await push(t,((await fbGet('acctFiles',e.id))?.files||[]).map(f=>f.u));}catch(er){miss++;}}
  return{out,miss};
}
// 📄 הורדה · 🖨 הדפסה · 💬 וואטסאפ (25/12/2026, בקשת המשתמש) — אותו דוח, עם צילומי החשבוניות לפי ה-☑
const _acScanDiv=(x,h)=>`<div class="scan"><div style="font-size:13px;font-weight:700;margin-bottom:8px">${esc(x.t)}</div><img src="${x.u}" style="display:block;margin:0 auto;max-width:100%;max-height:${h}"></div>`;
async function _acOut(id,fn){
  if(S.user?.role!=='manager'||!_acD)return;
  const btn=document.getElementById(id),old=btn?.innerHTML;if(btn){btn.disabled=true;btn.textContent='⏳ מכין…';}
  try{
    let sc=[];
    if(document.getElementById('ac-scans')?.checked){const r=await _acScans();sc=r.out;
      if(r.miss&&!await showConfirm('⚠ חסרים צילומים',r.miss+' קבצים לא נטענו, ולא יהיו בדוח. להמשיך בכל זאת?','המשך','ביטול'))return;}
    await fn(sc,_acReportHtml());
  }catch(e){showToast('⚠ ההכנה נכשלה: '+(e.message||''),'var(--red-txt)',6000);}
  finally{if(btn){btn.disabled=false;btn.innerHTML=old;}}
}
const _acPdfName=()=>'דוח_רואה_חשבון_'+_acPer()+'.pdf';
const _acPdfMake=(sc,rep)=>_dnPdfBlob([rep,...sc.map(x=>'<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"><style>body{font-family:Arial,Helvetica,sans-serif;margin:0;color:#111}</style></head><body>'+_acScanDiv(x,'980px')+'</body></html>')]);
function acPdf(){return _acOut('ac-pdf',async(sc,rep)=>_dlFile(await _acPdfMake(sc,rep),_acPdfName()));}
function acPrint(){return _acOut('ac-print',async(sc,rep)=>{
  if(_isIOS()){await _printPdfBlob(await _acPdfMake(sc,rep),_acPdfName());return;}
  _printViaIframe(rep.replace('</style>','@page{size:A4;margin:10mm}tr{break-inside:avoid}.scan{break-before:page}</style>').replace('</body>',()=>sc.map(x=>_acScanDiv(x,'245mm')).join('')+'</body>'));});}
function acWa(){return _acOut('ac-wa',async(sc,rep)=>_waSharePdf(await _acPdfMake(sc,rep),_acPdfName(),'שלום, מצורף דוח הכנסות והוצאות לתקופה '+_acPerTxt()+(sc.length?', כולל צילומי החשבוניות.':'.'),''));}
// ── ZIP בלי ספרייה (שיטת store — הצילומים כבר דחוסים) ──
let _crcT=null;
function _crc32(b){if(!_crcT){_crcT=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;_crcT[n]=c>>>0;}}
  let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=_crcT[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function _zipBlob(files){
  const enc=new TextEncoder(),parts=[],cen=[];let off=0;
  const u16=v=>[v&255,(v>>8)&255],u32=v=>[v&255,(v>>8)&255,(v>>16)&255,(v>>>24)&255];
  const now=new Date(),dt=((now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1)),dd=(((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate());
  for(const f of files){
    const nm=enc.encode(f.name),data=f.data,crc=_crc32(data);
    const common=[...u16(20),...u16(0x0800),...u16(0),...u16(dt),...u16(dd),...u32(crc),...u32(data.length),...u32(data.length),...u16(nm.length),...u16(0)];
    const lh=new Uint8Array([...u32(0x04034b50),...common]);
    parts.push(lh,nm,data);
    cen.push(new Uint8Array([...u32(0x02014b50),...u16(20),...common,...u16(0),...u16(0),...u16(0),...u32(0),...u32(off)]),nm);
    off+=lh.length+nm.length+data.length;
  }
  const cs=cen.reduce((s,x)=>s+x.length,0);
  const end=new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(files.length),...u16(files.length),...u32(cs),...u32(off),...u16(0)]);
  return new Blob([...parts,...cen,end],{type:'application/zip'});
}
function _acDataUrl(s){const m=/^data:([\w.+\/-]+);base64,(.*)$/.exec(String(s||''));if(!m)return null;
  const bin=atob(m[2]),b=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);
  return {b,ext:({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'})[m[1]]||'bin'};}
const _acFn=s=>String(s||'').replace(/[\\\/:*?"<>|\n\r\t]+/g,'_').trim().slice(0,40);
const _acCsv=rows=>new TextEncoder().encode('\uFEFF'+rows.map(r=>r.map(v=>{v=v==null?'':String(v);return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}).join(',')).join('\r\n'));
const _acN=v=>(Math.round((+v||0)*100)/100).toFixed(2);
async function acZip(){
  if(S.user?.role!=='manager'||!_acD)return;
  const btn=document.getElementById('ac-zip');if(btn){btn.disabled=true;btn.textContent='⏳ מכין…';}
  try{
    const P=_acPer(),inc=_acInc(),exp=_acExp(),files=[],{doc,getDoc}=window._fb;let miss=0;
    const incRows=[['מס\' חשבונית מס','תאריך','לקוח','חשבונית עסקה','לפני מע"מ','מע"מ','סה"כ','צילום']];
    for(const t of inc){
      const names=[];
      if(+t.imgs){try{const s=await getDoc(doc(db,'checkImages',t.pf+'_'+t.id));(s.data()?.imgs||[]).forEach((u,k)=>{const x=_acDataUrl(u);if(!x)return;
        const n='הכנסות/'+_acFn(t.no)+'_'+_acFn(t.cust)+(k?'_'+(k+1):'')+'.'+x.ext;files.push({name:n,data:x.b});names.push(n);});}catch(e){miss++;}}
      incRows.push([t.no,t.date,t.cust+(t.void?' (עסקה בוטלה)':''),t.pfNo,_acN(t.net),_acN(t.vat),_acN(t.total),names.join(' ; ')||'אין צילום']);
    }
    incRows.push([],['סה"כ','','','',_acN(inc.reduce((s,x)=>s+(+x.net||0),0)),_acN(inc.reduce((s,x)=>s+(+x.vat||0),0)),_acN(inc.reduce((s,x)=>s+(+x.total||0),0)),'']);
    const expRows=[['#','תאריך','פירוט','סוג','לפני מע"מ','מע"מ','סכום כולל','% הוצאה','סכום מוכר','% מע"מ','מע"מ מוכר','תשלום','רשם','קבלה']];
    for(let i=0;i<exp.length;i++){const e=exp[i],base='הוצאות/'+String(i+1).padStart(3,'0')+'_'+e.date+'_'+_acFn(e.desc),names=[];
      if(e.photo){const x=_acDataUrl(e.photo);if(x){names.push(base+'.'+x.ext);files.push({name:base+'.'+x.ext,data:x.b});}}
      if(e.src==='m'&&e.n){try{const d=await fbGet('acctFiles',e.id);(d?.files||[]).forEach((f,k)=>{const x=_acDataUrl(f.u);if(!x)return;const n=base+(k?'_'+(k+1):'')+'.'+x.ext;files.push({name:n,data:x.b});names.push(n);});}catch(er){miss++;}}
      expRows.push([i+1,e.date,e.desc,e.cat,e.vat?_acN(e.amount-e.vat):'',e.vat?_acN(e.vat):'',_acN(e.amount),e.pct,_acN(e.ra),e.vat?e.vpct:'',e.vat?_acN(e.rv):'',e.pay,e.by,names.join(' ; ')||'אין קבלה']);}
    expRows.push([],['סה"כ','','','','',_acN(exp.reduce((s,x)=>s+x.vat,0)),_acN(exp.reduce((s,x)=>s+x.amount,0)),'',_acN(exp.reduce((s,x)=>s+x.ra,0)),'',_acN(_acVatBal(inc,exp).e),'','','']);
    files.unshift({name:'הכנסות_'+P+'.csv',data:_acCsv(incRows)},{name:'הוצאות_'+P+'.csv',data:_acCsv(expRows)});
    try{if(btn)btn.textContent='⏳ PDF…';files.unshift({name:'דוח_'+P+'.pdf',data:new Uint8Array(await (await _dnPdfBlob(_acReportHtml())).arrayBuffer())});}
    catch(e){showToast('⚠ ה-PDF לא נוסף לקובץ: '+(e.message||''),'var(--amber-txt)',6000);}
    if(miss)showToast('⚠ '+miss+' צילומים לא נטענו — נסה שוב','var(--amber-txt)',6000);
    await _dlFile(_zipBlob(files),'רואה_חשבון_'+P+'.zip');
  }catch(e){showToast('⚠ ההכנה נכשלה: '+(e.message||''),'var(--red-txt)',6000);}
  finally{if(btn){btn.disabled=false;btn.textContent='⬇ הורד ZIP לרואה החשבון';}}
}
