// ─── 📊 אובליגו לקוחות (02/01/2027, בקשת המשתמש) ─────────────────────
// כמה הלקוח חייב כרגע = 🚚 תעודות שעוד לא בחשבונית (+מע"מ) + 🧾 יתרת חשבוניות בלי שיק + 💳 שיקים שמועד הפירעון שלהם לא עבר.
// הכל נגזר (תעודות, proformaInvoices, checks) — לא נשמר כלום. שיק "נפרע" = התאריך עבר; אין באפליקציה סימון של שיק שחזר.
let _obOpen='';
function _obData(){
  const vat=+(S.settings?.vatPct??18)||0,today=todayStr(),M={},r2=v=>Math.round(v*100)/100;
  const G=c=>M[c]||(M[c]={c,name:S.customerNames?.[c]||(c?'לקוח '+c:'בלי לקוח'),notes:[],invs:[],chks:[],net:0,miss:0});
  allDeliveryNotes().forEach(r=>{
    if(isSmpSh(r.s)||dnInvOf(r))return;
    const pr=dnUnitPrice(r.p),qty=+r.s.total||0,amt=(pr.missing?0:pr.unit*qty)+shipPackCost(r.s),g=G(r.p.cust||'');
    if(pr.missing)g.miss++;
    g.net+=amt;g.notes.push({no:r.s.no,date:r.s.date||'',name:r.p.prod+' '+(r.p.name||''),qty,amt,miss:pr.missing});
  });
  // חשבונית מבוטלת — לא נספרת (התעודות שלה חוזרות ל"טרם"). יתרה שלילית = הלקוח שילם יותר
  _pfList.forEach(d=>{
    if(d.void)return;
    const left=pfLeft(d),ch=(d.checks||[]).filter(c=>!c.due||c.due>=today);
    if(Math.abs(left)>0.009)G(d.cust||'').invs.push({id:d._id,no:d.no,man:!!d.manual,date:d.date||'',month:pfMonthLbl(d),total:+d.total||0,left});
    ch.forEach(c=>G(d.cust||'').chks.push({id:d._id,inv:d.no,no:c.chk,due:c.due||'',amt:+c.amount||0}));
  });
  return Object.values(M).map(g=>{
    g.net=r2(g.net);g.vat=r2(g.net*vat/100);g.a=r2(g.net+g.vat);
    g.b=r2(g.invs.reduce((t,x)=>t+x.left,0));g.k=r2(g.chks.reduce((t,x)=>t+x.amt,0));g.tot=r2(g.a+g.b+g.k);
    g.chks.sort((a,b)=>a.due.localeCompare(b.due));g.invs.sort((a,b)=>a.date.localeCompare(b.date));
    return g;
  }).filter(g=>g.notes.length||g.invs.length||g.chks.length).sort((a,b)=>b.tot-a.tot);
}
const _obD=x=>x?x.slice(8,10)+'/'+x.slice(5,7)+'/'+x.slice(0,4):'—';
async function openObligo(){
  if(!_canPricing()){showToast('⚠ אין הרשאה לאובליגו','var(--red-txt)');return;}
  if(!db||!S.fbConnected){showToast('⚠ אין חיבור','var(--red-txt)');return;}
  document.getElementById('ob-wrap')?.remove();_obOpen='';
  const w=document.createElement('div');w.id='ob-wrap';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:flex-start;justify-content:center;z-index:10001;padding:16px;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch';
  w.innerHTML=`<div style="background:var(--card);border-radius:14px;padding:18px;max-width:900px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.3);margin:auto">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap">
      <div style="font-size:16px;font-weight:800">📊 אובליגו — כמה כל לקוח חייב</div>
      <div style="display:flex;gap:6px">
        <button class="btn" style="font-size:12px" onclick="obReload()">🔄 רענן</button>
        <button class="btn" style="font-size:12px" onclick="obPrint('')">🖨 הדפס</button>
        <button class="btn" style="font-size:12px" onclick="document.getElementById('ob-wrap').remove()">סגור</button>
      </div>
    </div>
    <div id="ob-body" style="font-size:13px;color:var(--txt3)">טוען…</div>
  </div>`;
  document.body.appendChild(w);
  await obReload();
}
async function obReload(){
  const b=document.getElementById('ob-body');if(!b)return;
  try{await _pfLoad();_pfAt=Date.now();}
  catch(e){b.innerHTML='<span style="color:var(--red-txt)">⚠ טעינת החשבוניות נכשלה: '+esc(e.message||'')+'</span>';return;}
  obRender();
}
function obToggle(c){_obOpen=_obOpen===c?'':c;obRender();}
// נקרא גם מ-renderDNotes — החלון מתעדכן כשנוספת תעודה או נרשם שיק
function obRender(){
  const b=document.getElementById('ob-body');if(!b||!_pfOk)return;
  if(!_pricingOk){b.innerHTML='⏳ המחירים עוד נטענים — לחץ 🔄 רענן בעוד רגע.';return;}
  const L=_obData();if(!L.length){b.innerHTML='אין חובות פתוחים.';return;}
  const s=k=>L.reduce((t,g)=>t+g[k],0),n='text-align:center;white-space:nowrap';
  b.innerHTML=`<div class="tbl-wrap"><table>
    <thead><tr><th>לקוח</th><th style="text-align:center">סה"כ אובליגו</th><th style="text-align:center">🚚 נשלח, טרם חויב</th><th style="text-align:center">🧾 חשבונות פתוחים</th><th style="text-align:center">💳 שיקים שלא נפרעו</th></tr></thead>
    <tbody>${L.map(g=>`<tr style="cursor:pointer" onclick="obToggle('${escj(g.c)}')">
      <td><b>${_obOpen===g.c?'▾':'◂'} ${esc(g.name)}</b>${g.miss?`<div style="font-size:11px;color:var(--red-txt);font-weight:700">⚠ ${g.miss} תעודות בלי מחיר — לא בסכום</div>`:''}</td>
      <td style="${n};font-weight:800;font-size:15px">${dnMoney(g.tot)}</td><td style="${n}">${dnMoney(g.a)}</td><td style="${n}">${dnMoney(g.b)}</td><td style="${n}">${dnMoney(g.k)}</td></tr>${_obOpen===g.c?`<tr><td colspan="5" style="background:var(--bg)">${_obDet(g)}
        <button class="btn" style="font-size:12px;margin-top:8px" onclick="obPrint('${escj(g.c)}')">🖨 הדפס ${esc(g.name)}</button></td></tr>`:''}`).join('')}</tbody>
    <tfoot><tr><td><b>סה"כ</b></td>${['tot','a','b','k'].map(k=>`<td style="${n};font-weight:800">${dnMoney(s(k))}</td>`).join('')}</tr></tfoot>
  </table></div>
  <div style="font-size:11px;color:var(--txt3);margin-top:8px">לחיצה על לקוח מציגה פירוט. הסכומים כוללים מע"מ. שיק יורד מהאובליגו יום אחרי תאריך הפירעון שלו; אם שיק חזר — זה לא מופיע כאן.</div>`;
}
function _obDet(g,pr){
  const c='text-align:center;white-space:nowrap',h=t=>`<div style="font-weight:800;margin:10px 0 4px">${t}</div>`;
  const T=(hd,rows)=>`<table style="width:100%"><thead><tr>${hd.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  const inv=(id,t)=>pr?esc(String(t)):`<a href="#" onclick="event.preventDefault();event.stopPropagation();openInvChecks('${escj(id)}')" style="color:var(--blue-txt,#1d4ed8);font-weight:700">${esc(String(t))}</a>`;
  return (g.notes.length?h(`🚚 נשלח, טרם חויב — ${g.notes.length} תעודות`)+T(['תעודה','תאריך','דגם',"יח'",'לפני מע"מ'],g.notes.map(x=>`<tr><td>${x.no?esc(String(x.no).padStart(4,'0')):'—'}</td><td>${_obD(x.date)}</td><td>${esc(x.name)}</td><td style="${c}">${x.qty}</td><td style="${c}">${x.miss?'⚠ בלי מחיר':''} ${!x.miss||x.amt?dnMoney(x.amt):''}</td></tr>`))
      +`<div style="margin-top:4px">${dnMoney(g.net)} + מע"מ ${dnMoney(g.vat)} = <b>${dnMoney(g.a)}</b></div>`:'')
    +(g.invs.length?h('🧾 חשבונות פתוחים (בלי שיק)')+T(['חשבונית','חודש','סה"כ','יתרה'],g.invs.map(x=>`<tr><td>${x.man?'📒 ':''}${inv(x.id,x.no)}</td><td>${esc(x.month)}</td><td style="${c}">${dnMoney(x.total)}</td><td style="${c}"><b>${dnMoney(x.left)}</b>${x.left<0?' (עודף)':''}</td></tr>`)):'')
    +(g.chks.length?h('💳 שיקים שלא נפרעו')+T(['פירעון',"מס' שיק",'חשבונית','סכום'],g.chks.map(x=>`<tr><td>${_obD(x.due)}</td><td>${esc(String(x.no||''))}</td><td>${inv(x.id,x.inv)}</td><td style="${c}"><b>${dnMoney(x.amt)}</b></td></tr>`)):'');
}
function obPrint(c){
  if(!_pfOk||!_pricingOk){showToast('⚠ הנתונים עוד נטענים','var(--amber-txt)');return;}
  const L=_obData().filter(g=>!c||g.c===c);if(!L.length){showToast('⚠ אין מה להדפיס','var(--amber-txt)');return;}
  const co=S.settings?.company||{},t='אובליגו'+(c?' — '+L[0].name:' לקוחות'),s=k=>L.reduce((a,g)=>a+g[k],0);
  printViaIframe(`<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="UTF-8"/><title>${esc(t)}</title><style>
@page{size:A4;margin:0}*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff;font-size:12.5px;margin:0;padding:12mm}
h1{font-size:18px;margin:0 0 4px}.sub{color:#444;margin-bottom:12px}table{width:100%;border-collapse:collapse}th{background:#eee;padding:5px;border:1px solid #bbb;text-align:right}td{padding:5px;border:1px solid #ddd}tr{page-break-inside:avoid}.t td{font-weight:800;background:#eee}
</style></head><body><h1>${esc(co.name||'')} — ${esc(t)}</h1><div class="sub">נכון ל-${_obD(todayStr())} · הסכומים כוללים מע"מ</div>
<table><thead><tr><th>לקוח</th><th>נשלח, טרם חויב</th><th>חשבונות פתוחים</th><th>שיקים שלא נפרעו</th><th>סה"כ</th></tr></thead><tbody>${L.map(g=>`<tr><td>${esc(g.name)}${g.miss?' (⚠ '+g.miss+' תעודות בלי מחיר)':''}</td><td>${dnMoney(g.a)}</td><td>${dnMoney(g.b)}</td><td>${dnMoney(g.k)}</td><td><b>${dnMoney(g.tot)}</b></td></tr>`).join('')}${L.length>1?`<tr class="t"><td>סה"כ</td><td>${dnMoney(s('a'))}</td><td>${dnMoney(s('b'))}</td><td>${dnMoney(s('k'))}</td><td>${dnMoney(s('tot'))}</td></tr>`:''}</tbody></table>
${c?_obDet(L[0],1):''}</body></html>`);
}
