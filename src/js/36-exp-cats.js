// ─── 🏷 סוגי הוצאות (17/12/2026, בקשת המשתמש) ──────────────────────────────
// המנהל מגדיר רשימה (appSettings/expCats.list=[{k,n,off?}]); ברישום הוצאה בוחרים סוג (`workerExpenses.cat`=k).
// בלשונית: סינון לפי סוג, סיכום לכל סוג, הדפסה של מה שמסונן. הסרה = off (השם נשאר להוצאות ישנות).
// הוצאה בלי cat = "ללא סוג" — המנהל משייך מהכרטיס.
const EXPC_TX={
  he:{lbl:'סוג ההוצאה',pick:'— בחר סוג —',none:'ללא סוג',all:'כל הסוגים',err:'בחר סוג הוצאה',edit:'⚙ סוגי הוצאות',
    add:'➕ סוג חדש',save:'💾 שמור',close:'סגור',ph:'שם הסוג (למשל: חשמל, חוטים, ניקיון)',print:'🖨 הדפסה',
    title:'דוח הוצאות',date:'תאריך',worker:'רשם',desc:'פירוט',amt:'סכום',st:'סטטוס',total:'סה"כ',bycat:'לפי סוג',
    paid:'שולם',open:'לתשלום',old:'לפני השינוי',saved:'✅ נשמר',range:'תקופה',empty:'אין הוצאות להדפסה',
    bulk:'💳 תשלום מרוכז',bulkT:'💳 תשלום מרוכז — סימון כל ההוצאות הפתוחות',from:'מ-',to:'עד-',how:'איך שולם?',
    mCash:'💵 מהקופה',mChk:'🧾 שיק / העברה',chkNo:'מספר שיק / אסמכתא',chkD:'תאריך פירעון',go:'✅ סמן כשולם',
    cnt:'הוצאות פתוחות',none0:'אין הוצאות פתוחות בבחירה הזו',chk:'שיק',xfer:'תשלום',done:'✅ סומנו',bulkDesc:'תשלום מרוכז',
    undo:'↩ בטל תשלום',undoT:'↩ ביטול תשלום',undoOne:'↩ רק ההוצאה הזו',undoAll:'↩ כל ההוצאות בתשלום',undoGo:'↩ בטל',
    undoCash:'התשלום נרשם בקופה כלקיחה אחת. הביטול מוחק את הלקיחה מהקופה, וההוצאות חוזרות ל"לתשלום".',
    undoGrp:'ההוצאה שולמה בתשלום מרוכז יחד עם הוצאות נוספות.',undoPre:'ההוצאה תחזור ל"לפני השינוי".',undoOk:'↩ התשלום בוטל',
    chks:'שיקים',chkAdd:'➕ שיק נוסף',chkSum:'סה"כ השיקים',chkOk:'✔ תואם להוצאות',chkOff:'הפרש מההוצאות',chkBad:'חסר סכום באחד השיקים',chkDup:'אותו מספר שיק מופיע פעמיים',chkDiff:'סכום השיקים שונה מסכום ההוצאות. לשמור בכל זאת?'},
  ar:{lbl:'نوع المصروف',pick:'— اختر النوع —',none:'بدون نوع',all:'كل الأنواع',err:'اختر نوع المصروف',edit:'⚙ أنواع المصروفات',
    add:'➕ نوع جديد',save:'💾 حفظ',close:'إغلاق',ph:'اسم النوع (مثلاً: كهرباء، خيوط، تنظيف)',print:'🖨 طباعة',
    title:'تقرير المصروفات',date:'التاريخ',worker:'سجّل',desc:'التفاصيل',amt:'المبلغ',st:'الحالة',total:'الإجمالي',bycat:'حسب النوع',
    paid:'مدفوع',open:'للدفع',old:'قبل التغيير',saved:'✅ تم الحفظ',range:'الفترة',empty:'لا توجد مصروفات للطباعة',
    bulk:'💳 دفع جماعي',bulkT:'💳 دفع جماعي — تعليم كل المصروفات المفتوحة',from:'من',to:'إلى',how:'كيف تم الدفع؟',
    mCash:'💵 من الصندوق',mChk:'🧾 شيك / تحويل',chkNo:'رقم الشيك / المرجع',chkD:'تاريخ الاستحقاق',go:'✅ علّم كمدفوع',
    cnt:'مصروفات مفتوحة',none0:'لا توجد مصروفات مفتوحة في هذا الاختيار',chk:'شيك',xfer:'دفع',done:'✅ تم التعليم',bulkDesc:'دفع جماعي',
    undo:'↩ إلغاء الدفع',undoT:'↩ إلغاء الدفع',undoOne:'↩ هذا المصروف فقط',undoAll:'↩ كل المصروفات في الدفعة',undoGo:'↩ إلغاء',
    undoCash:'سُجّل الدفع في الصندوق كسحب واحد. الإلغاء يحذف السحب من الصندوق، وتعود المصروفات إلى "للدفع".',
    undoGrp:'دُفع هذا المصروف ضمن دفعة جماعية مع مصروفات أخرى.',undoPre:'سيعود المصروف إلى "قبل التغيير".',undoOk:'↩ تم إلغاء الدفع',
    chks:'شيكات',chkAdd:'➕ شيك إضافي',chkSum:'مجموع الشيكات',chkOk:'✔ مطابق للمصروفات',chkOff:'الفرق عن المصروفات',chkBad:'ينقص مبلغ في أحد الشيكات',chkDup:'رقم الشيك نفسه مكرر',chkDiff:'مجموع الشيكات يختلف عن مجموع المصروفات. الحفظ رغم ذلك؟'}
};
const _ecT=()=>EXPC_TX[currentLang==='ar'?'ar':'he'];
function expCatsAll(){return Array.isArray(S.expCats)?S.expCats:[];}
function expCats(){return expCatsAll().filter(c=>!c.off);}
function expCatName(k){if(!k)return _ecT().none;const c=expCatsAll().find(x=>x.k===k);return c?c.n:k;}
const _ecOpts=(list,sel)=>list.map(c=>`<option value="${esc(c.k)}"${c.k===sel?' selected':''}>${esc(c.n)}</option>`).join('');
// ממלא את הבחירה בטופס ואת הסינון; נקרא מ-renderExpenses
function expCatsFill(){
  const T=_ecT(),act=expCats();
  const f=document.getElementById('exp-cat');
  if(f){const v=f.value;f.innerHTML=`<option value="">${esc(T.pick)}</option>`+_ecOpts(act,v);f.value=act.some(c=>c.k===v)?v:'';}
  const w=document.getElementById('exp-cat-wrap');if(w)w.style.display=act.length?'':'none';
  const l=document.getElementById('exp-cat-lbl');if(l)l.textContent=T.lbl;
  const ff=document.getElementById('exp-cat-f');
  if(ff){const v=ff.value;ff.innerHTML=`<option value="">${esc(T.all)}</option>`+_ecOpts(expCatsAll(),v)+`<option value="-">${esc(T.none)}</option>`;
    ff.value=v;ff.style.display=expCatsAll().length?'':'none';}
  const e=document.getElementById('exp-cat-edit');if(e){e.textContent=T.edit;e.style.display=S.user?.role==='manager'?'':'none';}
  const p=document.getElementById('exp-print');if(p)p.textContent=T.print;
  const b=document.getElementById('exp-bulk');if(b){b.textContent=T.bulk;b.style.display=S.user?.role==='manager'?'':'none';}
}
function expCatFilter(exps){
  const v=document.getElementById('exp-cat-f')?.value||'';
  if(!v)return exps;
  return v==='-'?exps.filter(e=>!e.cat):exps.filter(e=>e.cat===v);
}
// סיכום לכל סוג (מעל הרשימה) — לחיצה = סינון
function expCatSumHtml(exps){
  if(!expCatsAll().length||!exps.length)return '';
  const m=_ecSums(exps),T=_ecT();
  // שורה שנייה בכל סוג: ✅ שולם · ⏳ לתשלום (17/12/2026)
  return Object.entries(m).sort((a,b)=>b[1].a-a[1].a).map(([k,v])=>
    `<button class="btn" style="font-size:11px;padding:3px 8px;margin:2px;line-height:1.5;text-align:center" onclick="expCatPick('${escj(k)}')"><b>${esc(k==='-'?T.none:expCatName(k))}: ₪${v.a.toFixed(2)} (${v.n})</b><br><span style="color:var(--green-txt)">✅ ${esc(T.paid)} ₪${v.p.toFixed(2)}</span> · <span style="color:var(--red-txt)">⏳ ${esc(T.open)} ₪${v.o.toFixed(2)}</span></button>`).join('');
}
// סכום / שולם / לתשלום לכל סוג
function _ecSums(exps){
  const m={};exps.forEach(e=>{const k=e.cat||'-',a=Number(e.amount||0);(m[k]=m[k]||{a:0,n:0,p:0,o:0});m[k].a+=a;m[k].n++;
    if(_expPaid(e))m[k].p+=a;else if(e.pay==='open')m[k].o+=a;});
  return m;
}
function expCatPick(k){const ff=document.getElementById('exp-cat-f');if(ff){ff.value=ff.value===k?'':k;renderExpenses();}}
// מנהל משייך סוג להוצאה קיימת
async function expSetCat(id,k){
  if(S.user?.role!=='manager')return;
  const e=(S.workerExpenses||[]).find(x=>x.id===id);if(!e)return;
  e.cat=k||null;
  if(S.fbConnected&&db)await fbUpdateOnly('workerExpenses',id,{cat:k||null});
  renderExpenses();
}
function expCatCardSel(e){
  if(S.user?.role!=='manager'||!expCatsAll().length)return e.cat?`<div style="font-size:11px;color:var(--txt2);margin-top:2px">🏷 ${esc(expCatName(e.cat))}</div>`:'';
  const list=expCats().concat(e.cat&&!expCats().some(c=>c.k===e.cat)?expCatsAll().filter(c=>c.k===e.cat):[]);
  return `<select onchange="expSetCat('${escj(e.id)}',this.value)" style="font-size:11px;margin-top:4px;padding:2px 4px;max-width:180px">
    <option value="">🏷 ${esc(_ecT().none)}</option>${_ecOpts(list,e.cat||'')}</select>`;
}
// ⚙ עריכת הרשימה (מנהל)
function _ecRow(c){return `<div class="ec-row" data-k="${esc(c.k||'')}" style="display:flex;gap:6px;margin-bottom:6px;align-items:center">
  <input type="text" value="${esc(c.n||'')}" placeholder="${esc(_ecT().ph)}" style="flex:1;font-size:14px"${c.off?' disabled':''}/>
  <button class="btn" style="font-size:12px;padding:4px 8px" onclick="const r=this.parentNode,i=r.querySelector('input');r.dataset.off=r.dataset.off?'':'1';i.disabled=!!r.dataset.off;this.textContent=r.dataset.off?'↩':'✕'">${c.off?'↩':'✕'}</button></div>`;}
function expCatsEdit(){
  if(S.user?.role!=='manager')return;
  document.getElementById('ec-wrap')?.remove();
  const T=_ecT(),w=document.createElement('div');w.id='ec-wrap';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;z-index:10001;padding:16px';
  w.innerHTML=`<div class="card" style="width:100%;max-width:420px;max-height:85vh;overflow:auto">
    <div class="sec">${esc(T.edit)}</div>
    <div id="ec-list">${expCatsAll().map(_ecRow).join('')}</div>
    <button class="btn" style="width:100%;font-size:13px" onclick="document.getElementById('ec-list').insertAdjacentHTML('beforeend',_ecRow({}))">${esc(T.add)}</button>
    <div style="display:flex;gap:8px;margin-top:12px"><button class="btn primary" style="flex:1" onclick="expCatsSave()">${esc(T.save)}</button>
    <button class="btn" style="flex:1" onclick="document.getElementById('ec-wrap').remove()">${esc(T.close)}</button></div></div>`;
  document.body.appendChild(w);
  w.querySelectorAll('.ec-row').forEach((r,i)=>{if(expCatsAll()[i]?.off)r.dataset.off='1';});
  if(!expCatsAll().length)document.getElementById('ec-list').insertAdjacentHTML('beforeend',_ecRow({}));
}
async function expCatsSave(){
  const list=[],seen=new Set();
  document.querySelectorAll('#ec-list .ec-row').forEach(r=>{
    const n=(r.querySelector('input').value||'').trim();if(!n)return;
    const k=r.dataset.k||('c'+Date.now().toString(36)+list.length);
    if(seen.has(k))return;seen.add(k);
    list.push(r.dataset.off?{k,n,off:true}:{k,n});
  });
  // סוג ישן שהשורה שלו רוקנה — נשאר כמוסר (השם נחוץ להוצאות שכבר משויכות אליו)
  expCatsAll().forEach(c=>{if(!seen.has(c.k))list.push({...c,off:true});});
  S.expCats=list;
  if(S.fbConnected&&db)await fbSet('appSettings','expCats',{list});
  document.getElementById('ec-wrap')?.remove();
  showToast(_ecT().saved);renderExpenses();
}
// 🖨 הדפסה של מה שמסונן כרגע (תאריכים · סטטוס · סוג), עם סיכום לפי סוג
function expPrint(){
  const T=_ecT(),exps=_expFiltered();
  if(!exps.length){showToast(T.empty,'var(--red-txt)');return;}
  const from=document.getElementById('exp-from')?.value||'',to=document.getElementById('exp-to')?.value||'';
  const cf=document.getElementById('exp-cat-f')?.value||'';
  const st=e=>_expPaid(e)?T.paid+(e.pay==='check'?' · '+_expChkTxt(e,true):''):e.pay==='open'?T.open:T.old;
  const tot=exps.reduce((s,e)=>s+Number(e.amount||0),0);
  const m=_ecSums(exps),sp=exps.filter(_expPaid).reduce((s,e)=>s+Number(e.amount||0),0),so=exps.filter(e=>e.pay==='open').reduce((s,e)=>s+Number(e.amount||0),0);
  const sub=[cf?(cf==='-'?T.none:expCatName(cf)):'',(from||to)?T.range+': '+(from||'…')+' — '+(to||'…'):'',
    document.getElementById('exp-pay-f')?.value==='open'?T.open:''].filter(Boolean).join(' · ');
  const rows=[...exps].sort((a,b)=>a.ts-b.ts).map(e=>`<tr><td>${esc(e.date||'')} ${esc(e.time||'')}</td><td>${esc(expCatName(e.cat))}</td><td>${esc(e.desc||'')}</td><td>${esc(e.workerName||'')}</td><td>${esc(st(e))}</td><td class="n">₪${Number(e.amount||0).toFixed(2)}</td></tr>`).join('');
  const cats=Object.entries(m).sort((a,b)=>b[1].a-a[1].a).map(([k,v])=>`<tr><td>${esc(k==='-'?T.none:expCatName(k))}</td><td class="n">₪${v.a.toFixed(2)}</td><td class="n">₪${v.p.toFixed(2)}</td><td class="n">₪${v.o.toFixed(2)}</td></tr>`).join('');
  const dir=currentLang==='ar'||currentLang==='he'||!currentLang?'rtl':'ltr';
  const html=`<!DOCTYPE html><html dir="${dir}"><head><meta charset="utf-8"><title>${esc(T.title)}</title><style>
    body{font-family:Arial,sans-serif;font-size:12px;margin:14px;color:#111}h1{font-size:18px;margin:0 0 4px}.sub{color:#555;margin-bottom:10px}
    table{width:100%;border-collapse:collapse;margin-bottom:12px}th,td{border:1px solid #bbb;padding:4px 6px;text-align:start}th{background:#eee}
    .n{text-align:end;white-space:nowrap}tfoot td{font-weight:700;background:#f5f5f5}table.c{width:auto;min-width:260px}
    tr{break-inside:avoid}</style></head><body>
    <h1>🧾 ${esc(T.title)}</h1><div class="sub">${esc(sub)}${sub?' · ':''}${exps.length} · ${esc(todayStr())}</div>
    ${expCatsAll().length?`<table class="c"><thead><tr><th>${esc(T.bycat)}</th><th class="n">${esc(T.amt)}</th><th class="n">${esc(T.paid)}</th><th class="n">${esc(T.open)}</th></tr></thead><tbody>${cats}</tbody><tfoot><tr><td>${esc(T.total)}</td><td class="n">₪${tot.toFixed(2)}</td><td class="n">₪${sp.toFixed(2)}</td><td class="n">₪${so.toFixed(2)}</td></tr></tfoot></table>`:''}
    <table><thead><tr><th>${esc(T.date)}</th><th>${esc(_ecT().lbl)}</th><th>${esc(T.desc)}</th><th>${esc(T.worker)}</th><th>${esc(T.st)}</th><th class="n">${esc(T.amt)}</th></tr></thead>
    <tbody>${rows}</tbody><tfoot><tr><td colspan="5">${esc(T.total)}</td><td class="n">₪${tot.toFixed(2)}</td></tr></tfoot></table></body></html>`;
  _printViaIframe(html);
}

// ─── 💳 תשלום מרוכז (17/12/2026, בקשת המשתמש) ─────────────────────────────
// מנהל בוחר סוג + תקופה ⇒ כל ההוצאות הפתוחות (pay:'open') שבבחירה מסומנות שולם בפעם אחת:
// 💵 מהקופה = לקיחה אחת בקופה על הסכום כולו (`cashbox.expIds`, כל הוצאה `cashId`) · 🧾 שיק/העברה = `pay:'check'` + `chk={no,d}`, בלי קופה.
// הכל בטרנזקציה אחת (עד 450 הוצאות). מחיקת הלקיחה בקופה ⇒ כולן חוזרות לפתוחות.
function _expPaid(e){return e.pay==='cash'||e.pay==='check';}
// 🧾 כמה שיקים לתשלום אחד (26/12/2026): chk.list=[{no,d,a}] (רק כשיש יותר מאחד); chk.no = כל המספרים ביחד. short = בלי סכומים (הדפסה)
function _expChkTxt(e,short){const T=_ecT(),k=e.chk||{};
  if(Array.isArray(k.list)&&k.list.length>1)return '🧾 '+k.list.length+' '+T.chks+': '+k.list.map(c=>short?(c.no||'—'):[c.no||'—','₪'+Number(c.a||0).toFixed(2),c.d].filter(Boolean).join(' · ')).join(short?', ':' | ');
  return '🧾 '+(k.no?T.chk+' '+k.no:T.xfer)+(k.d?' · '+k.d:'');}
function _ebSel(){
  const cat=document.getElementById('eb-cat')?.value||'',f=document.getElementById('eb-from')?.value||'',t=document.getElementById('eb-to')?.value||'';
  return (S.workerExpenses||[]).filter(e=>e.pay==='open'&&(!cat||(cat==='-'?!e.cat:e.cat===cat))&&(!f||(e.date||'')>=f)&&(!t||(e.date||'')<=t));
}
function _ebUpd(){
  const T=_ecT(),L=_ebSel(),s=L.reduce((a,e)=>a+Number(e.amount||0),0);
  const el=document.getElementById('eb-sum');if(el)el.innerHTML=L.length?`<b>${L.length}</b> ${esc(T.cnt)} · <b>₪${s.toFixed(2)}</b>`:esc(T.none0);
  const chk=document.querySelector('input[name="eb-m"]:checked')?.value==='check';
  const cw=document.getElementById('eb-chk');if(cw)cw.style.display=chk?'':'none';
  const g=document.getElementById('eb-go');if(g)g.disabled=!L.length;
  _ebSplit();
}
const _ebSum=()=>Math.round(_ebSel().slice(0,450).reduce((a,e)=>a+Number(e.amount||0),0)*100);
// שורות השיקים: שיק אחד = על כל הסכום (בלי שדה סכום); יותר ⇒ חלוקה שווה, עד שמקלידים סכום ביד
function _ebChkRow(){
  const T=_ecT(),i='width:100%;min-width:0;font-size:14px';
  return `<div class="eb-ck" style="display:flex;flex-wrap:wrap;gap:6px;align-items:flex-end;margin-bottom:6px">
    <div class="field" style="flex:1 1 105px;min-width:0;margin:0"><label>${esc(T.chkNo)}</label><input type="text" class="eb-no" style="${i}"/></div>
    <div class="field eb-aw" style="flex:1 1 80px;min-width:0;margin:0"><label>${esc(T.amt)} ₪</label><input type="number" class="eb-a" step="0.01" min="0" inputmode="decimal" oninput="document.getElementById('eb-rows').dataset.ed='1';_ebSplit()" style="${i}"/></div>
    <div class="field" style="flex:1 1 135px;min-width:0;margin:0"><label>${esc(T.chkD)}</label><input type="date" class="eb-d" style="${i}"/></div>
    <button class="btn sm eb-x" onclick="this.closest('.eb-ck').remove();_ebSplit()" aria-label="✕">✕</button></div>`;
}
function _ebAddChk(){const b=document.getElementById('eb-rows');if(!b||b.children.length>=24)return;b.insertAdjacentHTML('beforeend',_ebChkRow());_ebSplit();}
function _ebSplit(){
  const b=document.getElementById('eb-rows');if(!b)return;
  const T=_ecT(),R=[...b.querySelectorAll('.eb-ck')],n=R.length,tot=_ebSum(),many=n>1;
  if(!many)delete b.dataset.ed;
  R.forEach((r,i)=>{r.querySelector('.eb-aw').style.display=r.querySelector('.eb-x').style.display=many?'':'none';
    if(!b.dataset.ed){const q=Math.floor(tot/n);r.querySelector('.eb-a').value=((i===n-1?tot-q*(n-1):q)/100).toFixed(2);}});
  const el=document.getElementById('eb-csum');if(!el)return;
  el.style.display=many?'':'none';if(!many)return;
  const s=R.reduce((a,r)=>a+Math.round((parseFloat(r.querySelector('.eb-a').value)||0)*100),0),df=s-tot;
  el.style.color=df?'var(--red-txt)':'var(--green-txt)';
  el.textContent=T.chkSum+': ₪'+(s/100).toFixed(2)+' · '+(df?T.chkOff+': ₪'+(Math.abs(df)/100).toFixed(2)+(df>0?' +':' −'):T.chkOk);
}
function expBulkPay(){
  if(S.user?.role!=='manager')return;
  document.getElementById('eb-wrap')?.remove();
  const T=_ecT(),w=document.createElement('div');w.id='eb-wrap';
  const cf=document.getElementById('exp-cat-f')?.value||'',ff=document.getElementById('exp-from')?.value||'',tf=document.getElementById('exp-to')?.value||'';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;z-index:10001;padding:16px';
  w.innerHTML=`<div class="card" style="width:100%;max-width:440px;max-height:90vh;overflow:auto">
    <div class="sec">${esc(T.bulkT)}</div>
    <div class="field"><label>${esc(T.lbl)}</label><select id="eb-cat" onchange="_ebUpd()" style="width:100%;font-size:14px">
      <option value="">${esc(T.all)}</option>${_ecOpts(expCatsAll(),cf)}<option value="-"${cf==='-'?' selected':''}>${esc(T.none)}</option></select></div>
    <div style="display:flex;gap:8px"><div class="field" style="flex:1"><label>${esc(T.from)}</label><input type="date" id="eb-from" value="${esc(ff)}" onchange="_ebUpd()"/></div>
      <div class="field" style="flex:1"><label>${esc(T.to)}</label><input type="date" id="eb-to" value="${esc(tf)}" onchange="_ebUpd()"/></div></div>
    <div id="eb-sum" style="text-align:center;font-size:14px;padding:8px;background:var(--bg2,#f4f6f7);border-radius:8px;margin:4px 0 10px"></div>
    <div class="field"><label>${esc(T.how)}</label>
      <label style="display:block;font-size:14px;margin:4px 0"><input type="radio" name="eb-m" value="check" checked style="width:auto;vertical-align:middle" onchange="_ebUpd()"/> ${esc(T.mChk)}</label>
      <label style="display:block;font-size:14px;margin:4px 0"><input type="radio" name="eb-m" value="cash" style="width:auto;vertical-align:middle" onchange="_ebUpd()"/> ${esc(T.mCash)}</label></div>
    <div id="eb-chk"><div id="eb-rows">${_ebChkRow()}</div>
      <button class="btn sm" onclick="_ebAddChk()">${esc(T.chkAdd)}</button>
      <div id="eb-csum" style="font-size:13px;font-weight:600;margin-top:6px"></div></div>
    <div style="display:flex;gap:8px;margin-top:12px"><button class="btn primary" id="eb-go" style="flex:1" onclick="expBulkGo()">${esc(T.go)}</button>
      <button class="btn" style="flex:1" onclick="document.getElementById('eb-wrap').remove()">${esc(T.close)}</button></div></div>`;
  document.body.appendChild(w);
  _ebUpd();
}
async function expBulkGo(){
  if(S.user?.role!=='manager')return;
  const T=_ecT(),L=_ebSel().slice(0,450);
  if(!L.length)return;
  if(!S.fbConnected||!db){showToast(LANGS[currentLang]?.exp_offline||'אין חיבור לשרת','var(--red-txt)');return;}
  const m=document.querySelector('input[name="eb-m"]:checked')?.value||'check';
  const cks=[...document.querySelectorAll('#eb-rows .eb-ck')].map(r=>({no:r.querySelector('.eb-no').value.trim(),d:r.querySelector('.eb-d').value||'',a:Math.round((parseFloat(r.querySelector('.eb-a').value)||0)*100)/100}));
  const many=m==='check'&&cks.length>1,no=many?cks.map(c=>c.no).filter(Boolean).join(', '):cks[0]?.no||'',d=many?'':cks[0]?.d||'';
  const cat=document.getElementById('eb-cat')?.value||'',f=document.getElementById('eb-from')?.value||'',t=document.getElementById('eb-to')?.value||'';
  const sum=L.reduce((a,e)=>a+Number(e.amount||0),0);
  const catN=cat?(cat==='-'?T.none:expCatName(cat)):T.all;
  const ckL=many?cks.map((c,i)=>(i+1)+'. '+(c.no||'—')+' · ₪'+c.a.toFixed(2)+(c.d?' · '+c.d:'')).join('\n'):'';
  if(many){
    if(cks.some(c=>!(c.a>0))){showToast(T.chkBad,'var(--red-txt)');return;}
    const ns=cks.map(c=>c.no).filter(Boolean);if(new Set(ns).size!==ns.length){showToast(T.chkDup,'var(--red-txt)');return;}
    if(Math.round(cks.reduce((a,c)=>a+c.a,0)*100)!==Math.round(sum*100)&&!confirm('⚠ '+T.chkDiff+'\n'+(document.getElementById('eb-csum')?.textContent||'')))return;
  }
  if(!confirm(`${T.go}?\n${catN} · ${L.length} · ₪${sum.toFixed(2)}\n${m==='cash'?T.mCash:many?ckL:T.mChk+(no?' '+no:'')}`))return;
  const g=document.getElementById('eb-go');if(g)g.disabled=true;
  const now=new Date(),ts=Date.now(),payId='pay_'+ts;
  const base={paidAt:ts,paidBy:S.user.id,paidByName:S.user.name,payId};
  let rec=null,upd;
  if(m==='cash'){
    const cid='cash_'+ts+'_'+S.user.id;
    rec={id:cid,type:'out',workerId:S.user.id,workerName:S.user.name,dept:S.user.dept||'',amount:Math.round(sum*100)/100,
      desc:T.bulkDesc+': '+catN+' ('+L.length+')'+((f||t)?' '+(f||'…')+' — '+(t||'…'):''),photo:'',
      date:todayStr(),time:pad2(now.getHours())+':'+pad2(now.getMinutes()),ts,expIds:L.map(e=>e.id)};
    upd={...base,pay:'cash',cashId:cid};
  }else upd={...base,pay:'check',chk:many?{no,d,list:cks}:{no,d}};
  const{runTransaction,doc}=window._fb;
  try{
    await _pw(runTransaction(db,async tx=>{
      const snaps=await Promise.all(L.map(e=>tx.get(doc(db,'workerExpenses',e.id))));
      // מכשיר אחר סימן בינתיים ⇒ לא משלמים פעמיים
      if(snaps.some(sn=>!sn.exists()||sn.data().pay!=='open'))throw new Error('changed');
      if(rec)tx.set(doc(db,'cashbox',rec.id),rec);
      L.forEach(e=>tx.update(doc(db,'workerExpenses',e.id),upd));
    }),'workerExpenses/bulk');
  }catch(err){
    showToast(err&&err.message==='changed'?(LANGS[currentLang]?.exp_already||'changed'):'❌ '+(err&&err.message||''),'var(--red-txt)',5000);
    if(g)g.disabled=false;_ebUpd();return;
  }
  L.forEach(e=>Object.assign(e,upd));
  if(rec){if(Array.isArray(S.cashbox)&&!S.cashbox.some(x=>x.id===rec.id))S.cashbox.unshift(rec);_cashTg(rec);}
  else sendTelegram('🧾 תשלום מרוכז בשיק/העברה — ₪'+sum.toFixed(2)+'\n🏷 '+catN+' · '+L.length+' הוצאות'+((f||t)?'\n📅 '+(f||'…')+' — '+(t||'…'):'')
    +(many?'\n🧾 '+cks.length+' שיקים:\n'+ckL:no?'\n🧾 '+no:'')+(d?'\n📆 פירעון '+d:'')+'\n👤 '+S.user.name).catch(()=>{});
  document.getElementById('eb-wrap')?.remove();
  showToast(T.done+' '+L.length+' · ₪'+sum.toFixed(2));
  renderExpenses();try{renderCashbox();}catch(_){}
}

// ↩ ביטול תשלום (17/12/2026) — מנהל. מהקופה ⇒ מחיקת הלקיחה (כל ההוצאות שלה חוזרות לפתוחות, _cashDelete);
// שיק/העברה ⇒ "רק זו" או כל התשלום המרוכז (payId); "שולם (כבר בקופה)" ⇒ חוזרת ל"לפני השינוי".
async function expUndoPay(id){
  if(S.user?.role!=='manager')return;
  const T=_ecT(),e=(S.workerExpenses||[]).find(x=>x.id===id);
  if(!e||!_expPaid(e))return;
  const amt=L=>'₪'+L.reduce((a,x)=>a+Number(x.amount||0),0).toFixed(2);
  if(e.pay==='cash'&&e.cashId){
    const cr=(S.cashbox||[]).find(x=>x.id===e.cashId);
    if(cr){
      const ids=Array.isArray(cr.expIds)?cr.expIds:[e.id];
      const ch=await showConfirm3(T.undoT,T.undoCash+' ('+ids.length+' · ₪'+Number(cr.amount||0).toFixed(2)+')',T.undoGo,T.close);
      if(ch!==0)return;
      await _cashDelete(cr.id);
      showToast(T.undoOk);renderExpenses();try{renderCashbox();}catch(_){}
      return;
    }
  }
  let L=[e];
  if(e.preCash){
    if(await showConfirm3(T.undoT,T.undoPre,T.undoGo,T.close)!==0)return;
  }else{
    const grp=e.payId?(S.workerExpenses||[]).filter(x=>x.payId===e.payId&&_expPaid(x)):[e];
    if(grp.length>1){
      const ch=await showConfirm3(T.undoT,T.undoGrp,T.undoOne+' ('+amt([e])+')',T.undoAll+' ('+grp.length+' · '+amt(grp)+')',T.close);
      if(ch===1)L=grp;else if(ch!==0)return;
    }else if(await showConfirm3(T.undoT,(e.pay==='check'?_expChkTxt(e)+' · ':'')+amt([e]),T.undoGo,T.close)!==0)return;
  }
  const wasPre=!!e.preCash;
  const clr={paidAt:null,paidBy:null,paidByName:null,payId:null,chk:null,cashId:null,preCash:null};
  for(const x of L){
    const upd={...clr,pay:x.preCash?null:'open'};
    Object.assign(x,upd);
    if(S.fbConnected&&db)await fbUpdateOnly('workerExpenses',x.id,upd);
  }
  if(!wasPre)sendTelegram('↩ בוטל תשלום הוצאות — '+amt(L)+' ('+L.length+')\n👤 '+S.user.name).catch(()=>{});
  showToast(T.undoOk);renderExpenses();
}
