// ─── 👕 ברקודי דגם ראשון לכמה דגמים בדף אחד (30/12/2026, בקשת המשתמש) ─────────────
// אותו ברקוד בדיוק כמו "צור" לדגם בודד (bcGenerateSample) וחתום ב-bcQr. A4: 3×6 = 18 בדף, קווי גזירה מקווקווים.
const _ssOpen=()=>(S.products||[]).filter(p=>p.isSample&&!p.departedAt&&!prodShipments(p).length)
  .sort((a,b)=>(+b.createdAt||0)-(+a.createdAt||0)||String(b.id).localeCompare(String(a.id)));
const _ssQty=p=>(p.quantities||[]).reduce((s,x)=>s+(parseInt(x.qty)||0),0);
const _ssCode=p=>p.cust+p.prod+'9'+String(Math.min(999,Math.max(1,_ssQty(p)))).padStart(3,'0')+'88'+bcSuffixFor(p);
// מספר הדגם כמו שהלקוח כותב (A205) — מהשם, רק אם הספרות הן מספר המוצר; אחרת קוד המוצר
function _ssModel(p){const m=String(p.name||'').match(/[A-Z]?\d{2,5}[A-Z]?/gi)||[];return m.find(x=>+x.replace(/\D/g,'')===+p.prod)?.toUpperCase()||p.prod;}
const _ssDay=p=>{const s=(p.stageLog||[]).find(x=>x.id==='receive')?.date||'';return s?s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4):'';};
const _ssSz=p=>(p.quantities||[]).filter(q=>+q.qty>0).map(q=>'מידה '+q.size+' · צבע '+q.color).join(' | ');
function openSampleSheet(){
  document.getElementById('ss-wrap')?.remove();
  const l=_ssOpen();if(!l.length){showToast('אין דגמים ראשונים פתוחים','var(--amber-txt)');return;}
  const d0=_ssDay(l[0]); // מסומנים מראש: הדגמים מהיום האחרון שבו נפתחו דגמים
  const w=document.createElement('div');w.id='ss-wrap';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px';
  w.onclick=e=>{if(e.target===w)w.remove();};
  w.innerHTML=`<div style="background:var(--card);border-radius:14px;padding:18px;max-width:520px;width:100%;max-height:90vh;display:flex;flex-direction:column;box-shadow:0 10px 40px rgba(0,0,0,.3)">
    <div style="font-size:16px;font-weight:800">👕 ברקודי דגם ראשון — דף אחד</div>
    <div style="font-size:12px;color:var(--txt3);margin:4px 0 10px">דגמים שעוד לא נשלחו · 18 ברקודים בכל דף A4</div>
    <div style="display:flex;gap:8px;margin-bottom:8px"><button class="btn" style="font-size:12px" onclick="_ssAll(true)">סמן הכל</button><button class="btn" style="font-size:12px" onclick="_ssAll(false)">נקה</button><span id="ss-n" style="font-size:13px;font-weight:700;align-self:center"></span></div>
    <div style="overflow-y:auto;flex:1">${l.map(p=>`<label style="display:flex;align-items:center;gap:10px;padding:8px 4px;border-bottom:1px solid var(--brd);cursor:pointer;font-size:13px">
      <input type="checkbox" class="ss-c" value="${esc(p.id)}" ${_ssDay(p)===d0?'checked':''} onchange="_ssCount()" style="width:18px;height:18px;flex-shrink:0">
      <span style="flex:1"><b>${esc(_ssModel(p))}</b> · ${esc(custName(p.cust))}<br><span style="font-size:12px;color:var(--txt3)">${esc(_ssDay(p))}${_ssSz(p)?' · '+esc(_ssSz(p)):''}</span>${_ssQty(p)?'':'<br><span style="font-size:12px;color:var(--amber-txt)">⚠ אין כמות בכרטיס — יודפס כמות 1</span>'}</span></label>`).join('')}</div>
    <div style="display:flex;gap:8px;margin-top:12px"><button class="btn primary" style="flex:1;font-size:14px" onclick="printSampleSheet()">🖨 הדפס</button>
      <button class="btn success" style="flex:1;font-size:14px" onclick="printSampleSheet(true)">💬 וואטסאפ</button>
      <button class="btn" style="flex:1;font-size:14px" onclick="document.getElementById('ss-wrap')?.remove()">ביטול</button></div></div>`;
  document.body.appendChild(w);_ssCount();
}
function _ssAll(v){document.querySelectorAll('.ss-c').forEach(c=>{c.checked=v;});_ssCount();}
function _ssCount(){const n=document.querySelectorAll('.ss-c:checked').length,e=document.getElementById('ss-n');if(e)e.textContent=n+' נבחרו'+(n>18?' · '+Math.ceil(n/18)+' דפים':'');}
function _ssQr(code){
  const d=document.createElement('div');new QRCode(d,{text:bcQr(code),width:300,height:300,colorDark:'#000000',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});
  const c=d.querySelector('canvas');return c?c.toDataURL('image/png'):'';
}
function _ssHtml(list){
  const pages=[];for(let i=0;i<list.length;i+=18)pages.push(list.slice(i,i+18));
  return `<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="UTF-8"/><title>ברקודי דגם ראשון</title><style>
@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0}
body{padding:0!important;font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.pg{width:210mm;height:296mm;padding:10mm 9mm;display:grid;grid-template-columns:repeat(3,64mm);grid-template-rows:repeat(6,46mm);overflow:hidden}
.pg+.pg{page-break-before:always}
.c{border:1px dashed #999;padding:3mm;display:flex;align-items:center;gap:3mm;overflow:hidden}
.c img{width:29mm;height:29mm;flex-shrink:0}.t{flex:1;min-width:0;line-height:1.35;font-size:8.5pt;overflow-wrap:anywhere}
.m{font-size:16pt;font-weight:800;line-height:1.15}.k{font-size:7pt;color:#333;direction:ltr;text-align:right}
</style></head><body>${pages.map(pg=>`<div class="pg">${pg.map(p=>{const code=_ssCode(p);return `<div class="c"><img src="${_ssQr(code)}"/><div class="t"><div>👕 דגם ראשון</div><div class="m">${esc(_ssModel(p))}</div><div>${esc(custName(p.cust))}</div>${orderNoOf(code)?`<div>הזמנה #${String(orderNoOf(code)).padStart(3,'0')}</div>`:''}${_ssSz(p)?`<div>${esc(_ssSz(p))}</div>`:''}<div>כמות: <b>${Math.max(1,_ssQty(p))}</b></div><div class="k">${esc(code)}</div></div></div>`;}).join('')}</div>`).join('')}</body></html>`;
}
async function printSampleSheet(share){
  const ids=[...document.querySelectorAll('.ss-c:checked')].map(c=>c.value);
  const list=_ssOpen().filter(p=>ids.includes(String(p.id))).reverse(); // לפי סדר הפתיחה
  if(!list.length){showToast('בחרו לפחות דגם אחד','var(--amber-txt)');return;}
  if(!window.QRCode){alert('רכיב הברקוד לא נטען — בדקו חיבור לאינטרנט ורעננו');return;}
  const h=_ssHtml(list);document.getElementById('ss-wrap')?.remove();
  if(!share){_printViaIframe(h);return;}
  showToast('⏳ מכין PDF…','var(--txt3)',4000);
  let blob;try{blob=await _dnPdfBlob(h);}catch(e){alert('הכנת ה-PDF נכשלה: '+(e?.message||e));return;}
  await _waSharePdf(blob,'sample-barcodes-'+list.length+'.pdf','ברקודי דגם ראשון · '+list.length+' דגמים: '+list.map(_ssModel).join(', '),'');
}
