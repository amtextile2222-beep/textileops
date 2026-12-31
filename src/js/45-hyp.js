// ─── 🧾 חשבונית מס / קבלה דרך Hyp (24/12/2026, בקשת המשתמש) ─────────────────────
// מנהל בלבד. הפקה, מספר הקצאה וצירוף ה-PDF — בשרת (functions/hyp.js ⇐ hypDoc); המפתח רק שם.
// adminSettings/hyp = {on, env:'demo'|'live', email} (המאזין ב-05). לא מחובר ⇒ שום כפתור לא מופיע והכל עובד כמו קודם.
// אמיתי ⇒ taxInvs[] עם hyp:true (כל החישובים וה-ZIP לרואה החשבון כרגיל) · קבלה לשיק ⇒ checks[].rc
// 🧪 ניסיון ⇒ hypDemo[] בלבד — לא נספר בשום מקום, ונעלם כשעוברים לאמיתי. hypPend = הפקה שלא קיבלה תשובה.
let _hypCfg={},_hypBusy=false,_hypDlg=null;
const _hypOn=()=>S.user?.role==='manager'&&!!_hypCfg.on;
const _hypDemo=()=>_hypCfg.env!=='live';
const _hypPendOf=d=>d?.hypPend&&(d.hypPend.env==='live'||_hypDemo())?d.hypPend:null;
const _hypDemos=(d,k)=>_hypOn()&&_hypDemo()?(d?.hypDemo||[]).filter(x=>x.kind===k):[];
const _hypLeft=d=>Math.round((taxLeft(d)-_hypDemos(d,'inv').reduce((t,x)=>t+(+x.total||0),0))*100)/100;
const _hypRcOf=(d,c)=>c.rc||_hypDemos(d,'rcpt').find(x=>x.chk===c.id)||null;
// אותה ספרת ביקורת כמו בשרת — ח.פ שגוי ⇒ אין מספר הקצאה
function _hypCrn(v){const n=String(v||'').replace(/\D/g,'');if(n.length<7||n.length>9)return'';const c=n.padStart(9,'0');
  return[...c].reduce((t,x,i)=>{const k=+x*(i%2+1);return t+(k>9?k-9:k);},0)%10===0?c:'';}
async function _hypCall(q){
  const{httpsCallable}=window._fb;
  try{return(await httpsCallable(window._fbFunctions,'hypDoc',{timeout:95000})({env:_hypDemo()?'demo':'live',...q})).data||{err:'net'};}
  catch(e){return{err:/permission/.test(e?.code||'')?'perm':/not-found/.test(e?.code||'')?'setup':'net'};}
}
function _hypErr(r){
  const m={setup:'השרת עוד לא הוגדר (חסר מפתח של Hyp).',off:'החיבור ל-Hyp כבוי.',env:'המצב (ניסיון / אמיתי) השתנה. סגור את החלון ופתח שוב.',perm:'למנהל בלבד.',
    net:'אין תשובה, ולא ידוע אם המסמך הופק.\nחכה דקה ולחץ "🔄 השלם". אם הוא כבר הופק — יתקבל אותו מסמך, לא מסמך שני.',busy:'ההפקה הקודמת עוד רצה. נסה שוב בעוד דקה.',
    pend:'יש הפקה קודמת שלא הסתיימה. לחץ "🔄 השלם".',nopend:'ההפקה כבר הסתיימה.',pendenv:'יש הפקה אמיתית שלא הסתיימה. חזור למצב אמיתי והשלם אותה.',void:'החשבונית מבוטלת.',
    crn:'חשבונית מעל 5,000 ₪ לפני מע"מ צריכה ח.פ / ע.מ תקין של הלקוח (9 ספרות). תקן אותו בחלון "פרטי לקוח".',over:'הסכום גבוה ממה שנשאר בלי חשבונית מס ('+dnMoney(+r.info||0)+').',
    total:'הסכום לא תקין.',vat:'אחוז המע"מ לא תקין.',name:'חסר שם לקוח.',desc:'חסר פירוט.',chk:'השיק השתנה או כבר כלול בחשבונית מס. סגור ופתח שוב.',dup:'כבר הופקה קבלה לשיק הזה.',chkinfo:'חסרים בשיק: מספר, בנק או תאריך פירעון.'}[r.err];
  return r.err==='hyp'?'Hyp לא הפיקה את המסמך:\n'+(r.msg||r.no):m||'הנתונים לא תקינים, לא הופק מסמך.';
}
// מעדכן את החשבונית שבזיכרון ממה שחזר מהשרת, ומצייר — בלי למחוק שיק/רישום שמקלידים עכשיו
function _hypApply(pf,o){
  const d=_pfList.find(x=>x._id===pf);if(!d||!o)return;
  d.taxInvs=o.taxInvs;d.checks=o.checks;d.hypDemo=o.hypDemo;if(o.hypPend)d.hypPend=o.hypPend;else delete d.hypPend;
  const v=i=>!!document.getElementById(i)?.value;
  if(_chkNo===pf&&document.getElementById('chk-box')){
    if(!v('chk-num')&&!v('tx-no')&&!_chkImgs.length&&!_taxImgs.length)renderInvChecks();
    else if(!v('tx-no')&&!_taxImgs.length)renderTaxInvs();
  }
  try{renderProformaList();renderChecksReport();}catch(e){}
}
// ── בחלון השיקים ──
const _hypBtn='class="btn" style="font-size:11px;padding:4px 8px;text-decoration:none"';
function _hypActs(d,x){ // כפתורי מסמך שהופק: פתיחה · וואטסאפ · מצב מספר ההקצאה
  if(!x.uuid)return'';const wait=x.need&&!x.alloc,u=/^https:\/\//.test(x.url||'')?x.url:'';
  if(wait)return `<button ${_hypBtn} title="עדיין אין מספר הקצאה — לא לשלוח ללקוח" onclick="hypCheck('${escj(d._id)}','${escj(x.uuid)}')">⏳ הקצאה · 🔄</button>`;
  return (u?`<a ${_hypBtn} target="_blank" rel="noopener" href="${esc(u)}">📄 פתח</a>`:'')+(x.kind==='inv'&&!x.file?`<button ${_hypBtn} title="צרף את ה-PDF לחשבונית" onclick="hypCheck('${escj(d._id)}','${escj(x.uuid)}')">📎 PDF</button>`:'')
    +(u&&_hypCfg.env==='live'?`<button ${_hypBtn} title="שלח להנהלת החשבונות בוואטסאפ" onclick="hypWa('${escj(d._id)}','${escj(x.uuid)}')">💬</button><button ${_hypBtn} title="שלח במייל להנהלת החשבונות" onclick="hypMail('${escj(d._id)}','${escj(x.uuid)}')">✉</button>`:'');
}
const _hypTag=x=>x.hyp?`<div style="font-size:10px;color:var(--txt3)">Hyp${x.alloc?' · הקצאה '+esc(x.alloc):x.need?' · <span style="color:var(--amber-txt)">עוד אין מספר הקצאה</span>':''}</div>`:'';
function hypRcCell(d,c){ // קבלה לשיק
  const r=_hypRcOf(d,c);
  if(r)return `<div style="margin-top:4px;font-size:11px">${!c.rc?'🧪 ':''}קבלה <b>${esc(String(r.no))}</b> ${_hypOn()||c.rc?_hypActs(d,r):''}</div>`;
  return _hypOn()&&!d.void&&!_hypPendOf(d)?`<div style="margin-top:4px"><button ${_hypBtn} onclick="hypOpen('rcpt','${escj(c.id)}')">🧾 הפק קבלה</button></div>`:'';
}
function hypBox(d){
  if(!_hypOn())return'';
  const p=_hypPendOf(d),dm=_hypDemos(d,'inv'),left=_hypLeft(d);
  return `${dm.length?`<div style="margin-top:8px;border:1px dashed var(--brd);border-radius:8px;padding:7px 9px;font-size:12px"><b>🧪 חשבוניות ניסיון</b> <span style="color:var(--txt3)">(לא אמיתיות, לא נספרות)</span>
      ${dm.map(x=>`<div style="margin-top:5px;display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b>${esc(String(x.no))}</b> ${dnMoney(x.total)} ${_hypTag(x)} ${_hypActs(d,x)}</div>`).join('')}</div>`:''}
    ${p?`<div style="margin-top:8px;background:var(--amber-bg);color:var(--amber-txt);border-radius:8px;padding:9px;font-size:13px">⏳ הפקת ${p.rec?.kind==='rcpt'||p.kind==='rcpt'?'קבלה':'חשבונית מס'} לא הסתיימה — לא ידוע אם Hyp הפיקה אותה. אל תכתוב חשבונית בפנקס לפני שמשלימים.
      <button class="btn" id="hyp-resume" style="font-size:12px;margin-top:6px" onclick="hypResume()">🔄 השלם</button></div>`
    :!d.void&&left>0.009?`<button class="btn primary" style="width:100%;margin-top:10px;font-size:14px" onclick="hypOpen('inv')">🧾 הפק חשבונית מס${_hypDemo()?' (ניסיון)':''}</button>`:''}`;
}
// ── חלון האישור ──
function hypOpen(kind,chk){
  const d=_chkD();if(!d||!_hypOn()||d.void||_hypPendOf(d))return;
  const c=kind==='rcpt'?(d.checks||[]).find(x=>x.id===chk):null;if(kind==='rcpt'&&(!c||_hypRcOf(d,c)))return;
  _hypDlg={pf:d._id,kind,chk};document.getElementById('hyp-wrap')?.remove();
  const ci=(S.customerInfo||{})[d.cust]||{},crn=_hypCrn(ci.taxId),left=_hypLeft(d),demo=_hypDemo(),hd=x=>x?String(x).slice(8,10)+'/'+String(x).slice(5,7)+'/'+String(x).slice(0,4):'—';
  const used=_hypDemos(d,'inv'),open=(d.checks||[]).filter(x=>!chkTaxOf(d,x)&&!used.some(t=>(t.chkIds||[]).includes(x.id))),due=x=>(x.due||'')<=todayStr();
  const units=+d.units||0,mo=/^\d{4}-\d{2}/.test(d.month||'')?' · '+d.month.slice(5,7)+'/'+d.month.slice(0,4):'';
  const inp='font-size:14px;padding:8px;border-radius:8px;border:1px solid var(--brd);background:var(--card);color:var(--txt);width:100%';
  const w=document.createElement('div');w.id='hyp-wrap';w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:flex-start;justify-content:center;z-index:10004;padding:16px;overflow-y:auto';
  w.innerHTML=`<div style="background:var(--card);border-radius:14px;padding:18px;max-width:460px;width:100%;margin:auto;box-shadow:0 10px 40px rgba(0,0,0,.3)">
    <div style="font-size:16px;font-weight:800;margin-bottom:8px">🧾 ${kind==='inv'?'חשבונית מס':'קבלה'} — ${esc(d.custName||'')}</div>
    <div style="background:${demo?'var(--amber-bg)':'var(--red-bg)'};color:${demo?'var(--amber-txt)':'var(--red-txt)'};font-size:13px;font-weight:600;border-radius:8px;padding:8px 10px;margin-bottom:10px">${demo?'🧪 מצב ניסיון — המסמך לא אמיתי ולא נשלח לרשות המסים':'⚠ מסמך אמיתי. אי אפשר למחוק אותו, רק לזכות ב-Hyp. ודא שלא כתבת אותו כבר בפנקס.'}</div>
    ${kind==='inv'?`${open.length?`<div style="font-size:12px;font-weight:600">על אילו שיקים?</div>${open.map(x=>`<label style="display:flex;align-items:center;gap:7px;font-size:13px;margin-top:5px;cursor:pointer"><input type="checkbox" class="hyp-chk" value="${esc(x.id)}" data-amt="${+x.amount||0}" ${due(x)?'checked':''} onchange="hypSum(1)" style="width:auto"/> שיק ${esc(x.chk)} · ${hd(x.due)} · ${dnMoney(x.amount)}${due(x)?'':' <span style="color:var(--txt3)">(עוד לא נפרע)</span>'}</label>`).join('')}`:''}
      <div class="field" style="margin:10px 0 0"><label>סה"כ כולל מע"מ (נשאר ${dnMoney(left)})</label><input id="hyp-total" type="number" step="0.01" inputmode="decimal" oninput="hypSum()" style="${inp}"/></div>
      <div class="field" style="margin:8px 0 0"><label>פירוט בחשבונית</label><input id="hyp-desc" maxlength="200" data-b="${esc('ייצור בגדים לפי חשבונית עסקה '+d.no+mo+(units?' · '+units+" יח'":''))}" oninput="this.dataset.ed=1" style="${inp}"/></div>`
    :`<div style="font-size:14px;line-height:1.8">שיק <b>${esc(c.chk)}</b> · ${esc(c.bank||'—')} ${esc(c.branch||'')} ${esc(c.acct||'')}<br>פירעון ${hd(c.due)} · <b>${dnMoney(c.amount)}</b></div>`}
    <div id="hyp-sum" style="font-size:13px;line-height:1.7;background:var(--bg);border-radius:8px;padding:8px 10px;margin-top:10px"></div>
    <div style="font-size:12px;color:var(--txt3);margin-top:6px">ח.פ / ע.מ: ${crn||'<span style="color:var(--red-txt)">'+(ci.taxId?'שגוי ('+esc(ci.taxId)+')':'חסר')+'</span>'} · תאריך המסמך: היום</div>
    <div style="display:flex;gap:8px;margin-top:14px"><button class="btn primary" id="hyp-go" style="flex:1" onclick="hypGo()">הפק עכשיו</button><button class="btn" style="flex:1" onclick="if(!_hypBusy)document.getElementById('hyp-wrap').remove()">ביטול</button></div></div>`;
  document.body.appendChild(w);
  if(kind==='inv')hypSum(1);else{document.getElementById('hyp-sum').remove();if(!c.chk||!c.bank||!c.due){const b=document.getElementById('hyp-go');b.disabled=true;b.textContent='חסר בשיק בנק או מספר';}}
}
// הפירוט כולל את השיקים שסומנו (מספר + תאריך השיק); תיקון ידני של הפירוט נשמר
function _hypDesc(b,cs){
  if(!cs.length)return b;const hd=x=>/^\d{4}-\d{2}-\d{2}/.test(x||'')?x.slice(8,10)+'/'+x.slice(5,7)+'/'+x.slice(0,4):'';
  const one=c=>[c.chk,hd(c.due)&&'לתאריך '+hd(c.due)].filter(Boolean).join(' ');
  const s=b+(cs.length===1?' · עבור שיק '+one(cs[0]):' · עבור שיקים: '+cs.map(one).join(', '));
  return s.length<=200?s:b+' · עבור '+cs.length+' שיקים';
}
function hypSum(fromChk){
  const d=_hypDlg&&_pfList.find(x=>x._id===_hypDlg.pf),el=document.getElementById('hyp-total');if(!d||!el)return;const left=_hypLeft(d);
  if(fromChk){const s=[...document.querySelectorAll('.hyp-chk:checked')].reduce((t,x)=>t+(+x.dataset.amt||0),0);el.value=Math.min(left,s>0?s:left).toFixed(2);
    const de=document.getElementById('hyp-desc');if(de&&!de.dataset.ed)de.value=_hypDesc(de.dataset.b,(d.checks||[]).filter(c=>[...document.querySelectorAll('.hyp-chk:checked')].some(x=>x.value===String(c.id))));}
  const tot=Math.round((parseFloat(el.value)||0)*100)/100,v=+(d.vatPct??S.settings?.vatPct??18)||0,net=Math.round(tot/(1+v/100)*100)/100,crn=_hypCrn((S.customerInfo||{})[d.cust]?.taxId);
  const bad=!(tot>0)?'יש להזין סכום':tot>left+0.009?'הסכום גבוה ממה שנשאר ('+dnMoney(left)+')':net>5000&&!crn?'מעל 5,000 ₪ לפני מע"מ חייבים ח.פ / ע.מ תקין של הלקוח (למספר הקצאה). תקן אותו ב"פרטי לקוח".':'';
  document.getElementById('hyp-sum').innerHTML=`לפני מע"מ ${dnMoney(net)} · מע"מ ${v}% ${dnMoney(tot-net)} · <b>סה"כ ${dnMoney(tot)}</b>${net>5000&&!bad?'<br>🔢 '+(_hypDemo()?'בניסיון אין מספר הקצאה, ולכן ה-PDF לא ייפתח. לראות מסמך לדוגמה — נסה סכום קטן יותר.':'יתבקש מספר הקצאה מרשות המסים')+'':''}${bad?'<br><b style="color:var(--red-txt)">⚠ '+bad+'</b>':''}`;
  document.getElementById('hyp-go').disabled=!!bad;
}
async function hypGo(){
  if(_hypBusy||!_hypDlg)return;if(!db||!S.fbConnected){showToast('⚠ אין חיבור','var(--red-txt)');return;}
  const{pf,kind,chk}=_hypDlg,q={a:'issue',pf,kind};
  if(kind==='rcpt')q.chk=chk;else{q.total=Math.round((parseFloat(document.getElementById('hyp-total').value)||0)*100)/100;q.desc=document.getElementById('hyp-desc').value.trim();q.chkIds=[...document.querySelectorAll('.hyp-chk:checked')].map(x=>x.value);
    if(!q.desc){alert('יש להזין פירוט');return;}}
  const b=document.getElementById('hyp-go');b.disabled=true;b.textContent='⏳ מפיק…';
  await _hypIssue(pf,q);
}
function hypResume(){const b=document.getElementById('hyp-resume');if(_hypBusy||!_chkNo)return;if(b){b.disabled=true;b.textContent='⏳ בודק…';}return _hypIssue(_chkNo,{a:'issue',pf:_chkNo,resume:1});}
async function _hypIssue(pf,q){
  _hypBusy=true;let r;try{r=await _hypCall(q);}finally{_hypBusy=false;}
  document.getElementById('hyp-wrap')?.remove();
  if(!r.ok){
    // לא ידוע מה קרה ⇒ קוראים את המצב מהשרת (הפקה פתוחה / כבר נרשמה)
    try{const f=await fbGet('proformaInvoices',pf);if(f)_hypApply(pf,{taxInvs:f.taxInvs||[],checks:f.checks||[],hypDemo:f.hypDemo||[],hypPend:f.hypPend||null});}catch(e){}
    alert(_hypErr(r));return;
  }
  _hypApply(pf,r.d);showToast('✅ המסמך הופק — מס\' '+r.no,'var(--green-txt)',5000);
  if(r.diff!=null)alert('⚠ הסכום במסמך ('+dnMoney(r.diff)+') שונה מהסכום שאושר. בדוק ב-Hyp.');
  if(!r.tax&&!_hypDemo()&&_hypNeed(pf,r.uuid))alert('⚠ החשבון ב-Hyp לא מחובר לרשות המסים, ולכן לא יתקבל מספר הקצאה. חבר אותו בהגדרות של Hyp.');
  _hypFollow(pf,r.uuid);
}
const _hypFind=(pf,u)=>{const d=_pfList.find(x=>x._id===pf);return(d?.taxInvs||[]).concat(d?.hypDemo||[],(d?.checks||[]).map(c=>c.rc).filter(Boolean)).find(x=>x.uuid===u);};
const _hypNeed=(pf,u)=>!!_hypFind(pf,u)?.need;
// ה-PDF מוכן ב-Hyp אחרי כמה שניות, ומספר הקצאה עד דקה-שתיים
async function _hypFollow(pf,u){for(const s of[5,10,25,60]){await new Promise(r=>setTimeout(r,s*1000));if(await hypCheck(pf,u,true))return;}}
async function hypCheck(pf,u,quiet){
  if(!quiet)showToast('⏳ בודק ב-Hyp…');
  const r=await _hypCall({a:'check',pf,uuid:u});
  if(!r.ok){if(!quiet)showToast('⚠ '+(r.err==='net'?'אין תשובה — נסה שוב':_hypErr(r)),'var(--red-txt)',5000);return false;}
  _hypApply(pf,r.d);
  if(!quiet)r.done&&!r.msg?showToast('✅ המסמך מוכן ומצורף'):alert(r.msg?'אין מספר הקצאה:\n'+r.msg:r.wait?'רשות המסים עוד לא החזירה מספר הקצאה. נסה שוב בעוד כמה דקות.':'ה-PDF עוד לא מוכן. נסה שוב בעוד דקה.');
  return r.done;
}
// פתיחת חלון השיקים ⇒ בדיקה שקטה אחת למסמכים שעוד חסר להם PDF / מספר הקצאה
function hypOnOpen(d){
  if(!_hypOn()||!S.fbConnected)return;
  (d.taxInvs||[]).filter(x=>x.uuid&&!x.file).slice(0,3).forEach(x=>{if(!_hypDemo())hypCheck(d._id,x.uuid,true);});
}
// (31/12/2026, בקשת המשתמש) חשבוניות וקבלות — להנהלת החשבונות של הלקוח (accPhone/accMail), לא לטלפון של המחסן.
// לא הוגדר ⇒ נפתח בלי נמען, ולא נשלח בטעות לאיש הקשר של התעודות.
const _hypMsg=x=>(x.kind==='rcpt'?'קבלה':'חשבונית מס')+' מס\' '+x.no+' על סך '+dnMoney(x.total);
const _hypNoAcc=k=>showToast('⚠ לא הוגדר '+k+' של הנהלת חשבונות ב"פרטי לקוח" — בחר נמען בעצמך','var(--amber-txt)',7000);
const _hypMob=()=>/Android|iPhone|iPad/i.test(navigator.userAgent)||_isIOS();
const _hypFn=x=>(x.kind==='rcpt'?'Receipt_':'Tax_Invoice_')+x.no+'.pdf';
async function _hypPdf(pf,x){ // הקובץ החתום כמו שהתקבל מ-Hyp (null = עוד לא צורף)
  if(x.file!==1)return null;const f=await fbGet('checkImages',pf+'_'+x.id),b=(f?.imgs||[]).find(z=>/^data:application\/pdf;base64,/.test(z));
  return b?new Blob([Uint8Array.from(atob(b.split(',')[1]),c=>c.charCodeAt(0))],{type:'application/pdf'}):null;
}
// 💬 הקובץ עצמו (31/12/2026, בקשת המשתמש): טלפון ⇒ חלון השיתוף עם ה-PDF · מחשב ⇒ השיחה נפתחת וה-PDF יורד לגרירה
// (קישור של וואטסאפ לא יכול לצרף קובץ). אין PDF ⇒ קישור, כמו קודם.
async function hypWa(pf,u){
  const d=_pfList.find(x=>x._id===pf),x=_hypFind(pf,u);if(!x)return;const ph=_waPhone((S.customerInfo||{})[d.cust]?.accPhone);
  let pdf=null;try{pdf=await _hypPdf(pf,x);}catch(e){}
  const al=x.alloc?' (הקצאה '+String(x.alloc).slice(-9)+')':'',text=pdf?'שלום, מצורפת '+_hypMsg(x)+al:'שלום, מצורף קישור ל'+_hypMsg(x)+al+':\n'+x.url;
  if(pdf&&_hypMob()){if(!ph)_hypNoAcc('טלפון');return _waSharePdf(pdf,_hypFn(x),text,ph);}
  window.open('https://wa.me/'+ph+'?text='+encodeURIComponent(text),'_blank','noopener');
  if(pdf)await _dlFile(pdf,_hypFn(x));
  if(!ph)_hypNoAcc('טלפון');else if(pdf)showToast('📎 ה-PDF ירד — גרור אותו לשיחת הוואטסאפ','var(--green-txt)',8000);
}
// ✉ מחשב ⇒ חלון כתיבה ב-Gmail + ה-PDF יורד לגרירה למייל · טלפון ⇒ אפליקציית המייל עם הקישור
async function hypMail(pf,u){
  const d=_pfList.find(x=>x._id===pf),x=_hypFind(pf,u);if(!x)return;
  const to=(S.customerInfo||{})[d.cust]?.accMail||'',co=S.settings?.company?.name||'',mob=_hypMob(),e=encodeURIComponent;
  const su=(x.kind==='rcpt'?'קבלה ':'חשבונית מס ')+x.no+(co?' - '+co:''),chk=(d.checks||[]).filter(c=>x.kind==='rcpt'?c.id===x.chk:(x.chkIds||[]).includes(c.id)).map(c=>c.chk).filter(Boolean);
  const body='שלום רב,\nמצורפת '+_hypMsg(x)+(x.kind==='rcpt'?'':' כולל מע"מ')+(chk.length?', עבור '+(chk.length>1?'שיקים ':'שיק ')+chk.join(', '):'')+'.'+(x.alloc?'\nמספר הקצאה: '+String(x.alloc).slice(-9):'')
    +'\nהמסמך ממוחשב וחתום דיגיטלית: '+x.url+'\nנא לאשר קבלה.\nתודה'+(co?', '+co:'');
  if(mob)location.href='mailto:'+to+'?subject='+e(su)+'&body='+e(body);
  else window.open('https://mail.google.com/mail/?'+(_hypCfg.email?'authuser='+e(_hypCfg.email)+'&':'')+'view=cm&fs=1&to='+e(to)+'&su='+e(su)+'&body='+e(body),'_blank','noopener');
  if(!to)_hypNoAcc('מייל');
  if(!mob)try{const pdf=await _hypPdf(pf,x);if(!pdf)return;
    await _dlFile(pdf,_hypFn(x));
    if(to)showToast('📎 ה-PDF ירד — גרור אותו למייל','var(--green-txt)',8000);
  }catch(err){showToast('⚠ ה-PDF לא ירד — במייל יש קישור','var(--amber-txt)',6000);}
}
// ── ⚙ הגדרות: בכרטיס "פרטי העסק" ──
function hypCard(){
  const el=document.getElementById('hyp-card');if(!el||S.user?.role!=='manager'||el.contains(document.activeElement))return;
  const on=!!_hypCfg.on,demo=_hypDemo();
  el.innerHTML=`<div style="font-size:12px;font-weight:700">🧾 חשבוניות מס דרך Hyp</div>
    <div style="font-size:11px;margin:3px 0 7px;color:${on&&!demo?'var(--green-txt)':on?'var(--amber-txt)':'var(--txt3)'}">${!on?'לא מחובר — חשבוניות המס נרשמות מהפנקס, כמו היום.':demo?'🧪 מצב ניסיון — המסמכים לא אמיתיים.':'✅ מחובר — מסמכים אמיתיים.'}</div>
    ${on?'':`<input type="email" id="hyp-email" dir="ltr" placeholder="אימייל ליצירת קשר (Hyp דורשת)" value="${esc(_hypCfg.email||S.settings?.company?.email||'')}" style="width:100%;font-size:13px;margin-bottom:6px"/>`}
    <div style="display:flex;gap:6px;flex-wrap:wrap">${!on?`<button class="btn" style="font-size:12px" onclick="hypSet('demo')">🧪 הפעל במצב ניסיון</button>`
      :`${demo?`<button class="btn" style="font-size:12px" onclick="hypSet('live')">✅ עבור למסמכים אמיתיים</button>`:`<button class="btn" style="font-size:12px" onclick="hypSet('demo')">🧪 חזור לניסיון</button>`}<button class="btn" style="font-size:12px;color:var(--red-txt)" onclick="hypSet('off')">כבה</button>`}</div>`;
}
async function hypSet(m){
  if(S.user?.role!=='manager')return;if(!S.fbConnected){showToast('⚠ אין חיבור','var(--red-txt)');return;}
  const email=(document.getElementById('hyp-email')?.value||_hypCfg.email||'').trim();
  if(m!=='off'){
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){alert('יש להזין אימייל תקין');return;}
    if(m==='live'&&!await showConfirm('מעבר למסמכים אמיתיים','מעכשיו כל הפקה היא חשבונית אמיתית שמדווחת.\nודא ש:\n• בשרת הוחלף המפתח למפתח האמיתי\n• החשבון ב-Hyp מחובר לרשות המסים\n• המספור ב-Hyp ממשיך את הפנקס, באישור רואה החשבון','עבור לאמיתי','ביטול'))return;
    const r=await _hypCall({a:'ping'});if(!r.ok){alert(_hypErr(r.err==='net'?{err:'setup'}:r));return;}
  }
  const c={on:m!=='off',env:m==='off'?_hypCfg.env||'demo':m,email,by:S.user?.name||'',at:Date.now()};
  document.activeElement?.blur?.();
  try{await fbSet('adminSettings','hyp',c);_hypCfg={..._hypCfg,...c};hypCard();showToast('✅ נשמר');}catch(e){showToast('⚠ לא נשמר: '+(e.message||''),'var(--red-txt)');}
}
