// ─── 📋 דף יציאה יומי למוביל (31/12/2026, בקשת המשתמש) ─────────────────────────────
// ביום שהסחורה יוצאת: לכל לקוח — כמה בתלייה (קולבים), כמה שקים ולאן למסור. הודעת וואטסאפ בערבית למוביל, או דף להדפסה עם חתימה.
// הכמויות מהתעודות (trShipQty) — אותם מספרים שבחשבון ההובלות. תצוגה בלבד, לא נשמר כלום ולא מסמן "יצא ללקוח".
const _TD_AR={hang:'قطعة تعليق',sack:'كيس كبير',carton:'كرتونة',roll:'رول'},_TD_ARN={'שק קטן':'كيس صغير','שקים קטנים':'كيس صغير'};
const _tdAr=k=>_TD_AR[k]||_TD_ARN[trKName(k,1)]||_TD_ARN[trKName(k)]||trKName(k,1);
const _tdQ=(q,ar)=>trK().filter(([k])=>q[k]>0).map(([k])=>q[k]+' '+(ar?_tdAr(k):trKName(k,1))).join(' · ');
const _tdNo=s=>s.no?String(s.no).padStart(4,'0'):'—';
const _tdD=d=>String(d).slice(8,10)+'/'+String(d).slice(5,7)+'/'+String(d).slice(0,4);
const _tdAdr=c=>{const i=(S.customerInfo||{})[c]||{};return[i.addr,i.city].filter(Boolean).join(', ');};
let _tdRows=[];
// ⚠ מה חסר בתעודה לפני ששולחים מספרים למוביל
function _tdWarn(s,q){
  if(s.inWith)return'';
  if(!trK().some(([k])=>q[k]>0))return s.packMode==='fold'?'⚠ קיפול בלי שקים':'⚠ בלי קולבים ושקים';
  const t=+s.total||0;return s.packMode==='hang'&&q.hang!==t&&q.hang!==t+shUnsewn(s)?`⚠ ${q.hang} קולבים, ${t} יחידות`:'';
}
function trDayDlg(){
  if(!_trCan())return;const L=trCarriers();if(!L.length){showToast('⚠ אין מובילים מוגדרים','var(--red-txt)');return;}
  document.getElementById('td-wrap')?.remove();const w=document.createElement('div');w.id='td-wrap';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:flex-start;justify-content:center;z-index:10002;padding:16px;overflow-y:auto';
  w.innerHTML=`<div class="card" style="width:100%;max-width:560px;margin:auto">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><div style="font-size:16px;font-weight:800;flex:1">📋 דף יציאה למוביל</div><button class="btn" onclick="document.getElementById('td-wrap').remove()">✕</button></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><div class="field" style="flex:1;min-width:130px"><label>יום היציאה</label><input id="td-d" type="date" value="${todayStr()}" onchange="_tdLoad()" style="width:100%"/></div>
      <div class="field" style="flex:1;min-width:130px"><label>מוביל</label><select id="td-c" onchange="_tdLoad()" style="width:100%">${L.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></div></div>
    <div id="td-list"></div><div id="td-sum"></div>
    <label style="display:flex;gap:8px;align-items:center;font-size:13px;margin-top:10px;cursor:pointer"><input type="checkbox" id="td-in" checked onchange="_tdSum()" style="width:18px;height:18px;flex:none"/> בהדפסה: טבלה ריקה "מה נאסף מהלקוחות" — המוביל ממלא ביד ומחזיר למתפרה</label>
    <div style="display:flex;gap:8px;margin-top:12px"><button class="btn primary" id="td-wa" style="flex:1" onclick="trDayWa()">💬 וואטסאפ למוביל</button>
      <button class="btn" id="td-pr" style="flex:1" onclick="trDayPrint()">🖨 הדפסה לחתימה</button></div></div>`;
  document.body.appendChild(w);_tdLoad();
}
function _tdLoad(){
  const d=document.getElementById('td-d').value,c=document.getElementById('td-c').value,t0=new Date(d+'T12:00:00');t0.setDate(t0.getDate()-14);
  const lim=isNaN(t0)?'9999':t0.getFullYear()+'-'+pad2(t0.getMonth()+1)+'-'+pad2(t0.getDate());
  _tdRows=allDeliveryNotes().map(r=>({p:r.p,s:r.s,day:trShipDay(r.p,r.s),cars:trCarsOf(r.s)}))
    // יצאה ביום הזה · או עוד לא סומנה "יצא" (תעודה מהשבועיים האחרונים) — לא מסומנת מראש
    .filter(r=>(!r.cars.length||r.cars.includes(c))&&(r.day?r.day===d:String(r.s.date||'').slice(0,10)>=lim&&String(r.s.date||'').slice(0,10)<=d))
    .map(r=>({...r,q:trShipQty(r.s),on:!!r.day&&r.cars.includes(c)}))
    .sort((a,b)=>(b.day?1:0)-(a.day?1:0)||String(a.p.cust).localeCompare(String(b.p.cust))||(+a.s.no||0)-(+b.s.no||0));
  document.getElementById('td-list').innerHTML=_tdRows.length?_tdRows.map((r,i)=>{const w=_tdWarn(r.s,r.q);
    return`<label style="display:flex;gap:8px;align-items:flex-start;padding:7px 2px;border-bottom:1px solid var(--brd);font-size:13px;cursor:pointer"><input type="checkbox" ${r.on?'checked':''} onchange="_tdRows[${i}].on=this.checked;_tdSum()" style="width:18px;height:18px;flex:none"/>
      <span style="flex:1"><b>${esc(S.customerNames?.[r.p.cust]||r.p.cust)}</b> · תעודה ${_tdNo(r.s)} · ${esc(r.p.name||r.p.prod||'')} · ${+r.s.total||0} יח'
      <br><span style="color:var(--txt3)">${r.s.inWith?'ארוזה בשקים של תעודה '+String(r.s.inWith).padStart(4,'0'):esc(_tdQ(r.q))||'—'}</span>${w?` <b style="color:var(--amber-txt)">${w}</b>`:''}
      ${!r.day?'<br><span style="font-size:12px;color:var(--amber-txt)">⏳ עוד לא סומנה "🚚 יצא ללקוח"</span>':''}${!r.cars.length?'<br><span style="font-size:12px;color:var(--amber-txt)">לא נבחר מוביל בתעודה</span>':''}</span></label>`;}).join('')
    :'<div style="font-size:13px;color:var(--txt3);padding:10px 0">אין תעודות שיצאו ביום הזה עם המוביל הזה.</div>';
  _tdSum();
}
// ⇒ [{cust,q,nos,units,next,prev}] — שורה לכל לקוח; next/prev = המוביל השני באותה הובלה
function _tdGroups(){
  const c=document.getElementById('td-c').value,G=[];
  _tdRows.filter(r=>r.on).forEach(r=>{const i=r.cars.indexOf(c),next=i>=0?r.cars[i+1]||'':'',prev=i>0?r.cars[i-1]:'',k=r.p.cust+'|'+next+'|'+prev;
    let g=G.find(x=>x.k===k);if(!g)G.push(g={k,cust:r.p.cust,q:_trZero(),nos:[],units:0,next,prev});
    _trSum(g.q,r.q);g.nos.push(_tdNo(r.s));g.units+=+r.s.total||0;});
  return G;
}
function _tdSum(){
  const G=_tdGroups(),bad=_tdRows.filter(r=>r.on&&_tdWarn(r.s,r.q)).length,el=document.getElementById('td-sum');
  document.getElementById('td-wa').disabled=!G.length;document.getElementById('td-pr').disabled=!G.length&&!document.getElementById('td-in').checked;
  el.innerHTML=G.length?`<div style="background:var(--bg);border-radius:10px;padding:10px;margin-top:10px;font-size:14px">${G.map(g=>`<div style="margin-bottom:5px"><b>${esc(S.customerNames?.[g.cust]||g.cust)}</b>: <b>${esc(_tdQ(g.q))||'—'}</b>${_tdAdr(g.cust)?`<div style="font-size:12px;color:var(--txt3)">📍 ${esc(_tdAdr(g.cust))}</div>`:'<div style="font-size:12px;color:var(--amber-txt)">אין כתובת בפרטי הלקוח</div>'}</div>`).join('')}</div>
    ${bad?`<div style="font-size:13px;color:var(--amber-txt);margin-top:6px">⚠ ב-${bad} תעודות מסומנות הכמות נראית לא נכונה — תקן אותן לפני השליחה.</div>`:''}`:'';
}
function _tdText(){
  const G=_tdGroups(),d=document.getElementById('td-d').value,co=S.settings?.company||{},tot=G.reduce((a,g)=>_trSum(a,g.q),_trZero()),cn=c=>S.customerNames?.[c]||c;
  return ['🚚 *بضاعة خارجة من المصنع — '+_tdD(d)+'*',co.name||'','']
    .concat(...G.map(g=>['*'+cn(g.cust)+'*',...trK().filter(([k])=>g.q[k]>0).map(([k])=>'• '+_tdAr(k)+': '+g.q[k]),
      _tdAdr(g.cust)&&'📍 '+_tdAdr(g.cust),g.prev&&'الاستلام من: '+trCarName(g.prev),g.next&&'التسليم إلى: '+trCarName(g.next)+' ثم إلى الزبون','أرقام الإرساليات: '+g.nos.join(', ')].filter(Boolean).concat('')))
    .concat(G.length>1?['*المجموع:* '+_tdQ(tot,1),'']:[],'من فضلك تأكد من العدد عند الاستلام وابعث "تمام".').filter((x,i,a)=>typeof x==='string'&&(x||(a[i-1]&&i))).join('\n');
}
function trDayWa(){
  if(!_tdGroups().length)return;const c=trCarriers().find(x=>x.id===document.getElementById('td-c').value);
  if(!c?.phone)showToast('אין טלפון למוביל — בחר את השיחה בוואטסאפ','var(--amber-txt)',5000);
  window.open('https://wa.me/'+(c?.phone?_waPhone(c.phone):'')+'?text='+encodeURIComponent(_tdText()),'_blank','noopener');
}
// 📥 טבלה למילוי ביד: מה המוביל אסף מהלקוחות (לקוחות הדף רשומים מראש + שורות ריקות). חוזרת למתפרה ⇒ נרשמת ב"➕ קליטת סחורה"
function _tdInHtml(G){
  const K=trK(),cs=[...new Set(G.map(g=>g.cust))],rows=[...cs.map(c=>S.customerNames?.[c]||c),...Array(Math.max(2,6-cs.length)).fill('')];
  return `<h2>מה נאסף מהלקוחות · بضاعة مستلمة من الزبائن</h2><div style="font-size:12.5px">המוביל ממלא ומחזיר את הדף למתפרה · يعبّئها الناقل بخط اليد ويعيد الورقة إلى المخيطة</div>
<table class="in"><thead><tr><th style="width:24%">לקוח<br>الزبون</th><th style="width:11%">תאריך<br>التاريخ</th>${K.map(([k,l])=>`<th>${esc(l)}<br>${esc(_tdAr(k))}</th>`).join('')}<th style="width:19%">הערות<br>ملاحظات</th></tr></thead><tbody>
${rows.map(n=>`<tr><td><b>${esc(n)}</b></td><td></td>${K.map(()=>'<td></td>').join('')}<td></td></tr>`).join('')}</tbody></table>
<div class="sign"><div>מסר המוביל — שם וחתימה · سلّم الناقل</div><div>קיבל במתפרה · استلم في المخيطة</div><div>תאריך ושעה · التاريخ والساعة</div></div>`;
}
async function trDayPrint(){
  const G=_tdGroups(),inT=document.getElementById('td-in').checked;if(!G.length&&!inT)return;const d=document.getElementById('td-d').value,car=trCarName(document.getElementById('td-c').value),co=S.settings?.company||{};
  const tot=G.reduce((a,g)=>_trSum(a,g.q),_trZero()),K=trK().filter(([k])=>tot[k]>0);
  const html=`<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="UTF-8"/><title>דף יציאה ${esc(car)} ${_tdD(d)}</title><style>
@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff;font-size:15px;padding:14mm 12mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}
h1{font-size:22px}.sub{font-size:14px;margin:4px 0 14px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:9px 8px;text-align:right;vertical-align:top}th{background:#eee;font-size:13px}
.c{text-align:center;font-weight:800;font-size:20px;white-space:nowrap}.m{font-size:12.5px;color:#333;margin-top:3px}tfoot td{background:#eee;font-weight:800}tr{page-break-inside:avoid}
.sign{display:flex;gap:20px;margin-top:${inT?42:60}px}h2{font-size:17px;margin:26px 0 2px;border-top:2px dashed #888;padding-top:16px}.in{table-layout:fixed;margin-top:8px}.in td{height:11mm}.in th{text-align:center;font-size:12px;padding:6px 3px}.sign div{flex:1;border-top:1px solid #000;padding-top:6px;font-size:13px}</style></head><body>
<h1>דף יציאה למוביל · ورقة خروج بضاعة</h1><div class="sub"><b>${esc(co.name||'')}</b> · ${_tdD(d)} · מוביל / الناقل: <b>${esc(car)}</b></div>
${G.length?`<table><thead><tr><th>למי נשלח · إلى</th>${K.map(([k,l])=>`<th style="text-align:center">${esc(l)}<br>${esc(_tdAr(k))}</th>`).join('')}<th>תעודות · إرساليات</th></tr></thead><tbody>
${G.map(g=>`<tr><td><b>${esc(S.customerNames?.[g.cust]||g.cust)}</b>${_tdAdr(g.cust)?`<div class="m">${esc(_tdAdr(g.cust))}</div>`:''}${g.prev?`<div class="m">מתקבל מ / من: ${esc(trCarName(g.prev))}</div>`:''}${g.next?`<div class="m">נמסר ל / إلى: ${esc(trCarName(g.next))}</div>`:''}</td>${K.map(([k])=>`<td class="c">${g.q[k]||'—'}</td>`).join('')}<td>${g.nos.join(', ')}</td></tr>`).join('')}
</tbody>${G.length>1?`<tfoot><tr><td>סה"כ · المجموع</td>${K.map(([k])=>`<td class="c">${tot[k]}</td>`).join('')}<td></td></tr></tfoot>`:''}</table>`:''}
<div class="sign"><div>מסר מהמפעל · سلّم</div><div>קיבל המוביל — שם וחתימה · استلم الناقل</div><div>שעה · الساعة</div></div>${inT?_tdInHtml(G):''}</body></html>`;
  if(!_isIOS()){printViaIframe(html);return;}
  showToast('⏳ מכין PDF…','var(--txt3)',4000);
  try{return _printPdfBlob(await _dnPdfBlob([html]),'carrier-'+d+'.pdf');}catch(e){showToast('⚠ הכנת ה-PDF נכשלה: '+(e?.message||e),'var(--red-txt)',6000);}
}
