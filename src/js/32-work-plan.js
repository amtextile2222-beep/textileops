// 🗓 תוכנית עבודה (02/12/2026, בקשת המשתמש) — כמה זמן נשאר לכל הזמנה, כמה עובדים יש בכל מחלקה,
// ומתי כל הזמנה צפויה להסתיים מול תאריך האספקה (products.dueDate).
// • זמן = הדקות שהוזנו לשלב (manualMin — "דק' ידני" בחלון המוצר) × היחידות שעוד לא בוצעו בשלב
//   (הכמות / הכמות המשוערת פחות done של pipeCore). שלב בלי דקות ⇒ לא נספר, ומסומן "חסרות דקות".
// • קיבולת = מהנוכחות בפועל (S.attHistory, 28 יום): ממוצע עובדות ביום עבודה × שעות נטו ממוצעות, לכל משפחה
//   (קבלה/גזירה · תפירה · אריזה — pipeFamOfDept על המחלקה של רשומת הנוכחות). ימי עבודה = ימי השבוע שהייתה בהם נוכחות.
// • סימולציה: ההזמנות לפי סדר העדיפות (אספקה ← כניסה), כל משפחה עובדת על אחת אחרי השנייה;
//   תפירה לא מסתיימת לפני הגזירה של אותה הזמנה, אריזה — לא לפני התפירה. הערכה גסה, לא לוח זמנים מדויק.
// מנהל/אחראי בלבד — אצל עובד הנוכחות נטענת רק שלו (_attScope), אז הקיבולת הייתה יוצאת שגויה.
// 🌐 (02/12/2026) עברית/ערבית — גם תגי האספקה בלוח (11) והשדה בחלון המוצר (24) לוקחים מכאן
// ✅ (16/12/2026, בקשת המשתמש) טבלת "הושלמו" — מוכן ליציאה + יצא ב-WP_DONE_DAYS ימים, בזמן/באיחור מול dueDate (כמו התג בלוח)
const WP_DONE_DAYS=30;
// 🧰 (16/12/2026) סוג תחנה = שם התחנה בלי מספרים ("درزه 4" ⇒ "درزه", "حبكي 5خيطان 6" ⇒ "حبكي خيطان"); מחלקה בלי המספר (الخياطة 1/2 ⇒ الخياطة)
function stTypeOf(key){
  const k=String(key||''),i=k.indexOf('::'),dep=i<0?'':k.slice(0,i),st=i<0?k:k.slice(i+2);
  return{dept:dep.replace(/\s*\d+\s*$/,'').trim(),type:st.replace(/\d+/g,' ').replace(/\s+/g,' ').trim()};
}
// כמה תחנות (מכונות) מכל סוג מוגדרות בניהול — S.deptStations
// 🧰 (16/12/2026, בקשת המשתמש) שעות עבודה **בפועל** לכל סוג תחנה ביום — מהמשימות שנסגרו (S.histTasks, החלון שנטען ~14 יום):
// duration (בצביר כבר מחולק ע"י closeBatchProportional) לפי dept::station של המשימה ÷ ימים שהייתה בהם עבודה. בלי זה — מספר המכונות
// הניח שכל תחנה מאוישת (16 תחנות תפירה מול 6 עובדות ⇒ צפי אופטימי מדי).
function _stTypeActual(){
  const sec={},days=new Set(),tyD={};
  for(const t of(S.histTasks||[])){
    const d=String(t.startTime||'').slice(0,10),dur=+t.duration||0;if(!d||dur<=0||dur>16*3600||t.isSample)continue;
    days.add(d);if(!t.station)continue;
    const y=stTypeOf((t.dept||'')+'::'+t.station),k=y.dept+'|'+y.type;sec[k]=(sec[k]||0)+dur;(tyD[k]||(tyD[k]=new Set())).add(d);
  }
  // (16/12/2026, החלטת המשתמש) ÷ הימים שעבדו **בסוג הזה** (לא כל ימי המפעל) = כמה עושים ביום כשהתחנה מאוישת; wd = באיזה חלק מהימים אוישה
  const n=days.size,h={},wd={};for(const k in sec){wd[k]=tyD[k].size;h[k]=sec[k]/3600/wd[k];}
  return{h,wd,days:n};
}
function _stTypeCount(){const c={};for(const[d,a]of Object.entries(S.deptStations||{}))for(const st of(a||[])){const t=stTypeOf(d+'::'+st),k=t.dept+'|'+t.type;c[k]=(c[k]||0)+1;}return c;}
const WP_TX={
  he:{title:'🗓 תוכנית עבודה',print:'🖨 הדפס',close:'✕ סגור',cap:'👥 עובדות וקיבולת לפי מחלקה',avg:n=>'— ממוצע '+n+' ימי עבודה אחרונים (נוכחות בפועל)',wdays:'ימי עבודה',
    dept:'מחלקה',wpd:'עובדות ביום',hpw:'שעות נטו לעובדת',mpd:'זמן עבודה ביום',need:'עבודה שנותרה',days:'ימי עבודה',
    f:{recv:'✂ קבלה וגזירה',sew:'🧵 תפירה',pack:'📦 אריזה'},fs:{recv:'✂ גזירה',sew:'🧵 תפירה',pack:'📦 אריזה'},
    orders:'🗓 הזמנות פתוחות — לפי סדר העדיפות (אספקה ← כניסה)',lateN:n=>'⏰ '+n+' צפויות לאחר',
    ord:'הזמנה',qty:'כמות',tot:'סה"כ נותר',due:'אספקה',end:'צפי סיום',deliv:'צפי אצל הלקוח',st:'מצב',none:'אין הזמנות פתוחות',
    noCap:'אין עובדות במחלקה',miss:'חסרות דקות',noWork:'אין עבודה שנותרה',late:n=>'⏰ צפוי איחור '+n+' ימים',ok:'✓ בזמן',noDue:'אין תאריך אספקה',
    missSteps:(a,b)=>a+'/'+b+' שלבים בלי דקות',
    n1:m=>'⏱ הזמן = הדקות שהוזנו לכל שלב בחלון המוצר × היחידות שעוד לא נסרקו בשלב. שלב בלי דקות לא נספר'+(m?' ('+m+' הזמנות עם שלבים כאלה — הצפי שלהן קצר מהאמת)':'')+'.',
    n2:'📅 צפי הסיום מניח שכל מחלקה עובדת על ההזמנות לפי הסדר בטבלה, בקיבולת הממוצעת. הערכה — לא לוח זמנים מדויק.',
    n3:'🚚 צפי אצל הלקוח = יום הסיום + ימי הרזרבה של הלקוח (בפרטי הלקוח), והמוביל מוסר למחרת — הלקוח מקבל א׳–ה׳ (סיום בה׳/ו׳/ש׳ ⇒ א׳). האיחור נמדד מול התאריך הזה.',
    onlyMgr:'⚠ תוכנית העבודה — למנהל/אחראי',loading:'⏳ הלוח עוד נטען',dow:['א','ב','ג','ד','ה','ו','ש'],h:"שע'",m:"דק'",
    btn:'🗓 תוכנית עבודה',btn_t:'זמן שנותר לכל הזמנה, עובדות לפי מחלקה וצפי סיום מול תאריך האספקה',
    bDue:'📅 אספקה',bToday:' — היום',bIn:n=>' — עוד '+n+' ימים',bLate:n=>'⏰ באיחור '+n+' ימים',bShipLate:n=>'⏰ יצא באיחור '+n+' ימים',bOk:'✓ בזמן',colLate:n=>'⏰ '+n+' באיחור',
    fDue:'📅 תאריך אספקה',fDueH:'מה שהלקוח ביקש — בלוח מצב הזמנות: מיון לפי הדחיפות וסימון ⏰ באיחור',
    tyT:'🧰 עבודה שנותרה לפי סוג תחנה — כל ההזמנות הפתוחות',ty:'סוג תחנה',tyN:'תחנות',tyOrd:'הזמנות',tyDays:'ימי עבודה',tyHpd:"שע' ביום (בפועל)",tyWdH:'עבדו בה',tyWd:(a,b)=>a+' מתוך '+b+' ימים',tyNone:'ללא תחנה',
    tyNote:n=>"שע' ביום = שעות העבודה שנרשמו במשימות בסוג התחנה הזה ב-"+n+" ימי העבודה האחרונים ÷ הימים שעבדו בו (\"עבדו בה\"). ימי עבודה = העבודה שנותרה ÷ שע' ביום — אם מאיישים את התחנה כמו בימים שעבדו בה. ~ = לא עבדו בסוג הזה בתקופה ⇒ לפי מספר התחנות (כל תחנה מאוישת). מעט ימים = חסרה עבודה מהסוג הזה — כדאי לבקש מהלקוחות הזמנות שצריכות אותו. השעות מחוברות (לא הימים) — התחנות עובדות במקביל.",
    dT:'✅ הושלמו — מוכנות ליציאה ושיצאו ב-'+WP_DONE_DAYS+' הימים האחרונים',dSum:(a,b)=>a+' מתוך '+b+' יצאו בזמן',dReady:'🚚 מוכן ליציאה',dShip:'✅ יצא',
    dWait:'ממתין ליציאה',dLateNow:n=>'⏰ באיחור '+n+' ימים (עדיין במפעל)',dNone:'אין הזמנות שהושלמו בתקופה'},
  ar:{title:'🗓 خطة العمل',print:'🖨 طباعة',close:'✕ إغلاق',cap:'👥 العاملات والقدرة حسب القسم',avg:n=>'— معدل آخر '+n+' أيام عمل (الحضور الفعلي)',wdays:'أيام العمل',
    dept:'القسم',wpd:'عاملات في اليوم',hpw:'ساعات صافية للعاملة',mpd:'وقت العمل في اليوم',need:'العمل المتبقي',days:'أيام عمل',
    f:{recv:'✂ استقبال وقص',sew:'🧵 خياطة',pack:'📦 تغليف'},fs:{recv:'✂ قص',sew:'🧵 خياطة',pack:'📦 تغليف'},
    orders:'🗓 الطلبيات المفتوحة — حسب الأولوية (التسليم ← الدخول)',lateN:n=>'⏰ '+n+' متوقع تأخيرها',
    ord:'طلبية',qty:'الكمية',tot:'المجموع المتبقي',due:'التسليم',end:'الانتهاء المتوقع',deliv:'الوصول للزبون',st:'الحالة',none:'لا توجد طلبيات مفتوحة',
    noCap:'لا عاملات في القسم',miss:'دقائق ناقصة',noWork:'لا عمل متبقٍ',late:n=>'⏰ تأخير متوقع '+n+' أيام',ok:'✓ في الموعد',noDue:'بدون تاريخ تسليم',
    missSteps:(a,b)=>a+'/'+b+' مراحل بدون دقائق',
    n1:m=>'⏱ الوقت = الدقائق المدخلة لكل مرحلة في نافذة المنتج × القطع التي لم تُمسح بعد في المرحلة. مرحلة بدون دقائق لا تُحسب'+(m?' ('+m+' طلبيات فيها مراحل كهذه — توقعها أقصر من الحقيقة)':'')+'.',
    n2:'📅 الانتهاء المتوقع يفترض أن كل قسم يعمل على الطلبيات حسب ترتيب الجدول، بالقدرة المتوسطة. تقدير — ليس جدولاً دقيقاً.',
    n3:'🚚 الوصول للزبون = يوم الانتهاء + أيام الاحتياط للزبون (في تفاصيل الزبون)، والناقل يسلّم في اليوم التالي — الزبون يستلم من الأحد للخميس (انتهاء الخميس/الجمعة/السبت ⇒ الأحد). التأخير يُقاس مقابل هذا التاريخ.',
    onlyMgr:'⚠ خطة العمل — للمدير/المسؤول',loading:'⏳ اللوحة ما زالت تُحمَّل',dow:['أحد','إثن','ثلا','أرب','خمي','جمع','سبت'],h:'س',m:'د',
    btn:'🗓 خطة العمل',btn_t:'الوقت المتبقي لكل طلبية، العاملات حسب القسم والانتهاء المتوقع مقابل تاريخ التسليم',
    bDue:'📅 تسليم',bToday:' — اليوم',bIn:n=>' — بعد '+n+' أيام',bLate:n=>'⏰ متأخرة '+n+' أيام',bShipLate:n=>'⏰ خرجت متأخرة '+n+' أيام',bOk:'✓ في الموعد',colLate:n=>'⏰ '+n+' متأخرة',
    fDue:'📅 تاريخ التسليم',fDueH:'ما طلبه الزبون — في لوحة حالة الطلبيات: ترتيب حسب الأولوية وإشارة ⏰ للمتأخرة',
    tyT:'🧰 العمل المتبقي حسب نوع المحطة — كل الطلبيات المفتوحة',ty:'نوع المحطة',tyN:'محطات',tyOrd:'طلبيات',tyDays:'أيام عمل',tyHpd:'ساعات باليوم (فعلي)',tyWdH:'عُمل فيها',tyWd:(a,b)=>a+' من '+b+' أيام',tyNone:'بدون محطة',
    tyNote:n=>'ساعات باليوم = ساعات العمل المسجلة في المهام في هذا النوع من المحطات في آخر '+n+' أيام عمل ÷ الأيام التي عُمل فيها ("عُمل فيها"). أيام عمل = العمل المتبقي ÷ ساعات باليوم — إذا شُغّلت المحطة كما في الأيام التي عُمل فيها. ~ = لم يُعمل في هذا النوع في الفترة ⇒ حسب عدد المحطات (كل محطة مشغولة). أيام قليلة = ينقص عمل من هذا النوع — يُفضّل طلب طلبيات تحتاجه من الزبائن. تُجمع الساعات (لا الأيام) — المحطات تعمل بالتوازي.',
    dT:'✅ المنتهية — جاهزة للخروج وخرجت في آخر '+WP_DONE_DAYS+' يومًا',dSum:(a,b)=>a+' من '+b+' خرجت في الموعد',dReady:'🚚 جاهز للخروج',dShip:'✅ خرج',
    dWait:'بانتظار الخروج',dLateNow:n=>'⏰ متأخرة '+n+' أيام (ما زالت في المصنع)',dNone:'لا توجد طلبيات منتهية في الفترة'}
};
const _wpT=k=>{const L=WP_TX[typeof currentLang!=='undefined'&&WP_TX[currentLang]?currentLang:'he'];return L[k]??WP_TX.he[k];};
const _wpMin=min=>{const h=_wpT('h'),m=_wpT('m');return min>=60?Math.floor(min/60)+' '+h+' '+Math.round(min%60)+' '+m:Math.round(min)+' '+m;};
const WP_FAM=['recv','sew','pack'].map(f=>({f,get l(){return _wpT('f')[f];}}));
function _wpCapacity(){
  const today=todayStr(),cut=new Date(Date.now()-28*86400000).toISOString().slice(0,10);
  const days={},dow={};
  for(const r of (S.attHistory||[])){
    if(!r||!r.date||r.date<cut||r.date>=today||!(r.netMs>0))continue;
    const f=pipeFamOfDept(r.dept);
    const d=days[r.date]||(days[r.date]={recv:new Set(),sew:new Set(),pack:new Set(),ms:{recv:0,sew:0,pack:0}});
    if(f){d[f].add(r.workerId);d.ms[f]+=r.netMs;}
  }
  const dl=Object.keys(days).filter(k=>WP_FAM.some(x=>days[k][x.f].size));
  dl.forEach(k=>{const w=new Date(k+'T12:00:00').getDay();dow[w]=(dow[w]||0)+1;});
  // יום בשבוע = יום עבודה אם הייתה בו נוכחות לפחות בשליש מהשבועות
  const wd=new Set(Object.keys(dow).filter(w=>dow[w]>=2).map(Number));
  const cap={};
  for(const x of WP_FAM){
    const n=dl.length||1;
    const workers=dl.reduce((t,k)=>t+days[k][x.f].size,0)/n;
    const ms=dl.reduce((t,k)=>t+days[k].ms[x.f],0)/n;
    cap[x.f]={workers,hours:workers?ms/3600000/workers:0,minDay:ms/60000};
  }
  return{cap,days:dl.length,wd:wd.size?wd:new Set([0,1,2,3,4])};
}
// 🚚 (02/12/2026, החלטת המשתמש) הגעה ללקוח: יום הסיום במפעל + ימי רזרבה (ימי עבודה של המפעל, customerInfo.etaRes),
// המוביל אוסף בסוף היום ומוסר למחרת. הלקוחות מקבלים א׳–ה׳ ⇒ סיום בה׳ (או ו׳/ש׳) ⇒ א׳
const WP_CUST_DAYS=new Set([0,1,2,3,4]);
function _wpDeliv(end,res,wd){
  if(!end)return '';
  const d=new Date(end+'T12:00:00');let left=Math.max(0,parseInt(res,10)||0);
  while(left>0){d.setDate(d.getDate()+1);if(wd.has(d.getDay()))left--;}
  do d.setDate(d.getDate()+1);while(!WP_CUST_DAYS.has(d.getDay()));
  return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());
}
// 🚚 הצפי נשמר על ההזמנה (products.eta={d,at}) — דף המעקב של הלקוח מציג אותו אם המנהל סימן (customerInfo.showEta).
// נכתב רק כשהתאריך השתנה או שעברו 20 שעות (השרת מציג רק צפי מ-3 הימים האחרונים). מנהל/אחראי בלבד
function _wpSaveEta(rows){
  if(!_attAll()||!S.fbConnected)return;
  const now=Date.now();
  for(const r of rows){
    const p=r.o.p,cur=p.eta&&p.eta.d?p.eta:null,d=r.deliv||'';
    if(d?(cur&&cur.d===d&&now-(+cur.at||0)<20*3600000):!cur)continue;
    p.eta=d?{d,at:now}:null;
    fbUpdateOnly('products',String(p.id),{eta:p.eta});
  }
}
// N ימי עבודה מהיום (0 = היום) ⇒ תאריך
function _wpDate(n,wd){
  const d=new Date();d.setHours(12,0,0,0);let left=Math.ceil(n);
  if(!wd.has(d.getDay()))left++;
  while(left>0){d.setDate(d.getDate()+1);if(wd.has(d.getDay()))left--;}
  return d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());
}
function _wpOrders(){
  const out=[];
  for(const r of (_pipeRows||[])){
    const p=r.p,st=r.st;
    if(['ready_ship','shipped'].includes(st.id)||p.isSample)continue;
    const qty=st.qty||estQtyOf(p),done=st.done||{};
    const o={p,st,qty,est:!st.qty&&qty>0,entry:r.entry,min:{recv:0,sew:0,pack:0},ty:{},miss:0,steps:0};
    for(const s of (p.workSteps||[])){
      const nm=stepName(s);if(!nm)continue;const f=pipeFamOfStep(s);if(!f)continue;
      const left=Math.max(0,qty-(done[nm]||0));if(!left)continue;
      o.steps++;const m=stepManualMin(s);
      if(m>0){o.min[f]+=m*left;const t=stTypeOf(stepStation(s)),k=t.dept+'|'+t.type;(o.ty[k]||(o.ty[k]={...t,f,min:0})).min+=m*left;}else o.miss++;
    }
    out.push(o);
  }
  out.sort((a,b)=>String(a.p.dueDate||'9999').localeCompare(String(b.p.dueDate||'9999'))||String(a.entry||'9999').localeCompare(String(b.entry||'9999')));
  return out;
}
function openWorkPlan(){
  if(!_attAll()){showToast(_wpT('onlyMgr'),'var(--red-txt)');return;}
  document.getElementById('wp-wrap')?.remove();
  const wrap=document.createElement('div');wrap.id='wp-wrap';
  wrap.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:flex-start;justify-content:center;z-index:9999;padding:16px;overflow-y:auto';
  wrap.onclick=e=>{if(e.target===wrap)wrap.remove();};
  document.body.appendChild(wrap);
  if(_pipeRows)renderWorkPlan(true);else wrap.innerHTML=`<div style="background:var(--card);color:var(--txt);border-radius:12px;padding:14px">${_wpT('loading')}</div>`;
  // 🔄 הלוח לא מתעדכן לבד ⇒ בכל פתיחה מחשבים מחדש (משימות שנסגרו מאז) ומרעננים את החלון
  _pipeCompute().then(()=>renderWorkPlan()).catch(()=>{});
}
// 🗓 דף משלו (לשונית "תוכנית עבודה" — הרשאה workplan, 02/12/2026): לאחראים שאין להם דף הדוחות, גם בטלפון
async function renderWorkPlanPage(){
  const el=document.getElementById('wp-page');if(!el)return;
  if(!_attAll()){el.innerHTML=`<div style="color:var(--red-txt)">${_wpT('onlyMgr')}</div>`;return;}
  const head=`<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
      <b style="font-size:15px;flex:1">${_wpT('title')}</b>
      <button class="btn" style="font-size:12px" onclick="renderWorkPlanPage()">🔄</button>
      <button class="btn" style="font-size:12px" onclick="printWorkPlan()">${_wpT('print')}</button></div>`;
  el.innerHTML=head+`<div style="color:var(--txt3);font-size:13px">${_wpT('loading')}</div>`;
  try{await _pipeCompute();}catch(e){el.innerHTML=head+`<div style="color:var(--red-txt)">⚠ ${esc(e?.message||e)}</div>`;return;}
  if(!document.getElementById('page-workplan')?.classList.contains('active'))return;
  el.innerHTML=head+`<div style="overflow-x:auto">${_wpHtml(false)}</div>`;
  _wpSaveEta(_wpLastRows);
}
let _wpLastRows=[];
function _wpHtml(forPrint){
  const{cap,days,wd}=_wpCapacity(),list=_wpOrders(),today=todayStr();
  const dm=d=>d?d.slice(8,10)+'/'+d.slice(5,7):'—',h=m=>m>0?_wpMin(m):'—',T=_wpT;
  // סימולציה: מצטבר לכל משפחה, בימי עבודה
  const acc={recv:0,sew:0,pack:0};
  const rows=list.map(o=>{
    let fin=0;
    for(const x of WP_FAM){
      acc[x.f]+=o.min[x.f];
      const c=cap[x.f].minDay;
      if(o.min[x.f]>0)fin=Math.max(fin,c>0?acc[x.f]/c:Infinity);
    }
    const tot=o.min.recv+o.min.sew+o.min.pack;
    const end=tot>0&&isFinite(fin)?_wpDate(fin,wd):'';
    const due=o.p.dueDate||'';
    const deliv=_wpDeliv(end,((S.customerInfo||{})[o.p.cust]||{}).etaRes,wd);
    const late=due&&deliv&&deliv>due?Math.round((Date.parse(deliv)-Date.parse(due))/864e5):0;
    return{o,tot,end,deliv,due,late,noCap:tot>0&&!isFinite(fin)};
  });
  _wpLastRows=rows;
  const capRows=WP_FAM.map(x=>{const c=cap[x.f],need=list.reduce((t,o)=>t+o.min[x.f],0);
    const d=c.minDay>0?need/c.minDay:0;
    return`<tr><td><b>${x.l}</b></td><td class="n">${c.workers?c.workers.toFixed(1):'—'}</td><td class="n">${c.hours?c.hours.toFixed(1):'—'}</td><td class="n">${c.minDay?_wpMin(c.minDay):'—'}</td><td class="n"><b>${h(need)}</b></td><td class="n">${need>0?(c.minDay>0?d.toFixed(1):'∞'):'—'}</td></tr>`;}).join('');
  const st=r=>r.noCap?`<span class="wp-b red">${T('noCap')}</span>`
    :!r.tot?(r.o.miss?`<span class="wp-b amber">${T('miss')}</span>`:`<span class="wp-b gray">${T('noWork')}</span>`)
    :r.late?`<span class="wp-b red">${T('late')(r.late)}</span>`
    :r.due?`<span class="wp-b green">${T('ok')}</span>`:`<span class="wp-b gray">${T('noDue')}</span>`;
  const ordRows=rows.map((r,i)=>{const p=r.o.p;return`<tr${r.late?' class="late"':''}><td class="n">${i+1}</td>
    <td><b>${esc(p.cust+'-'+p.prod)}</b>${(parseInt(p.orderNo,10)||0)?' #'+String(p.orderNo).padStart(3,'0'):''}<div class="s">${esc(p.name||'')}</div></td>
    <td class="n">${r.o.qty?(r.o.est?'~':'')+r.o.qty:'—'}</td>
    <td class="n">${h(r.o.min.recv)}</td><td class="n">${h(r.o.min.sew)}</td><td class="n">${h(r.o.min.pack)}</td>
    <td class="n"><b>${h(r.tot)}</b>${r.o.miss?`<div class="s" style="color:#b45309">${T('missSteps')(r.o.miss,r.o.steps)}</div>`:''}</td>
    <td class="n">${r.due?dm(r.due):'—'}</td><td class="n">${r.end?dm(r.end):'—'}</td><td class="n"><b>${r.deliv?dm(r.deliv):'—'}</b></td><td>${st(r)}</td></tr>`;}).join('');
  const lateN=rows.filter(r=>r.late).length,missN=rows.filter(r=>r.o.miss).length;
  const wdN=T('dow').filter((_,i)=>wd.has(i)).join(' ');
  return`<style>
    #wp-box table{width:100%;border-collapse:collapse;font-size:12px}#wp-box th,#wp-box td{border:1px solid ${forPrint?'#999':'var(--brd)'};padding:5px 6px;text-align:right;vertical-align:top}
    #wp-box th{background:${forPrint?'#eef2f7':'var(--bg2)'}}#wp-box td.n,#wp-box th.n{text-align:center;white-space:nowrap}#wp-box .s{font-size:10px;color:${forPrint?'#555':'var(--txt3)'}}
    #wp-box tr.late td{background:${forPrint?'#fde8e8':'var(--red-bg)'}}#wp-box h3{font-size:14px;margin:14px 0 6px}
    .wp-b{display:inline-block;font-size:10px;padding:1px 6px;border-radius:8px;white-space:nowrap}.wp-b.red{background:#fde8e8;color:#b91c1c}.wp-b.amber{background:#fef3c7;color:#b45309}.wp-b.green{background:#dcfce7;color:#15803d}.wp-b.gray{background:#eee;color:#555}
    #wp-box tr{break-inside:avoid}</style>
  <div id="wp-box">
    <h3 style="margin-top:0">${T('cap')} <span class="s">${T('avg')(days)} · ${T('wdays')}: ${wdN}</span></h3>
    <table><thead><tr><th>${T('dept')}</th><th class="n">${T('wpd')}</th><th class="n">${T('hpw')}</th><th class="n">${T('mpd')}</th><th class="n">${T('need')}</th><th class="n">${T('days')}</th></tr></thead><tbody>${capRows}</tbody></table>
    <h3>${T('orders')}${lateN?` · <span style="color:#b91c1c">${T('lateN')(lateN)}</span>`:''}</h3>
    <table><thead><tr><th class="n">#</th><th>${T('ord')}</th><th class="n">${T('qty')}</th><th class="n">${T('fs').recv}</th><th class="n">${T('fs').sew}</th><th class="n">${T('fs').pack}</th><th class="n">${T('tot')}</th><th class="n">${T('due')}</th><th class="n">${T('end')}</th><th class="n">${T('deliv')}</th><th>${T('st')}</th></tr></thead><tbody>${ordRows||`<tr><td colspan="11" style="text-align:center">${T('none')}</td></tr>`}</tbody></table>
    <div class="s" style="margin-top:8px;line-height:1.7">
      ${esc(T('n1')(missN))}
      <br>${esc(T('n2'))}
      <br>${esc(T('n3'))}
    </div>
    ${_wpTypeHtml(list,cap)}
    ${_wpDoneHtml()}
  </div>`;
}
function _wpTypeHtml(list,cap){
  const T=_wpT,by={},cnt=_stTypeCount(),act=_stTypeActual();
  for(const o of list)for(const[k,v]of Object.entries(o.ty)){const b=by[k]||(by[k]={...v,min:0,n:0});b.min+=v.min;b.n++;}
  const ks=Object.keys(by).sort((a,b)=>WP_FAM.findIndex(x=>x.f===by[a].f)-WP_FAM.findIndex(x=>x.f===by[b].f)||by[b].min-by[a].min);
  if(!ks.length)return'';
  // ימים = העבודה שנותרה ÷ שעות העבודה בפועל בסוג הזה ביום. לא עבדו בו בחלון ⇒ "~" לפי מספר התחנות (כל מכונה מאוישת — אופטימי)
  const tr=ks.map(k=>{const b=by[k],n=cnt[k]||0,hpd=act.h[k]||0,hpw=cap[b.f]?.hours||0,fb=!hpd&&n&&hpw?b.min/n/(hpw*60):0,d=hpd?b.min/60/hpd:fb;
    return`<tr><td><b>${esc(b.type||T('tyNone'))}</b></td><td class="s">${esc(b.dept||'—')}</td><td class="n">${n||'—'}</td><td class="n">${b.n}</td><td class="n"><b>${_wpMin(b.min)}</b></td><td class="n">${hpd?hpd.toFixed(1):'—'}</td><td class="n">${act.wd[k]?T('tyWd')(act.wd[k],act.days):'—'}</td><td class="n">${d?(fb?'~':'')+d.toFixed(1):'—'}</td></tr>`;}).join('');
  return`<h3>${T('tyT')}</h3><table><thead><tr><th>${T('ty')}</th><th>${T('dept')}</th><th class="n">${T('tyN')}</th><th class="n">${T('tyOrd')}</th><th class="n">${T('need')}</th><th class="n">${T('tyHpd')}</th><th class="n">${T('tyWdH')}</th><th class="n">${T('tyDays')}</th></tr></thead><tbody>${tr}</tbody></table>
    <div class="s" style="margin-top:6px">${esc(T('tyNote')(act.days))}</div>`;
}
function _wpDoneHtml(){
  const T=_wpT,today=todayStr(),from=new Date(Date.now()-WP_DONE_DAYS*864e5).toISOString().slice(0,10);
  const dd=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/864e5),dm=d=>d?d.slice(8,10)+'/'+d.slice(5,7):'—';
  const rows=(_pipeRows||[]).filter(r=>!r.p.isSample&&(r.st.id==='ready_ship'||(r.st.id==='shipped'&&r.ship&&r.ship>=from)))
    .map(r=>{const sh=r.st.id==='shipped',due=r.p.dueDate||'',late=due?(sh?dd(r.ship,due):dd(today,due)):0;return{r,sh,due,late};})
    .sort((a,b)=>(a.sh-b.sh)||(a.sh?String(b.r.ship).localeCompare(String(a.r.ship)):String(a.due||'9999').localeCompare(String(b.due||'9999')))); // מוכן ליציאה (לפי אספקה) ⇐ יצא (החדש קודם)
  const shD=rows.filter(x=>x.sh&&x.due),okN=shD.filter(x=>x.late<=0).length;
  const st=x=>!x.due?`<span class="wp-b gray">${T('noDue')}</span>`
    :x.sh?(x.late>0?`<span class="wp-b red">${T('bShipLate')(x.late)}</span>`:`<span class="wp-b green">${T('bOk')}</span>`)
    :(x.late>0?`<span class="wp-b red">${T('dLateNow')(x.late)}</span>`:`<span class="wp-b amber">${T('dWait')}</span>`);
  const tr=rows.map((x,i)=>{const p=x.r.p;return`<tr${x.late>0?' class="late"':''}><td class="n">${i+1}</td>
    <td><b>${esc(p.cust+'-'+p.prod)}</b>${(parseInt(p.orderNo,10)||0)?' #'+String(p.orderNo).padStart(3,'0'):''}<div class="s">${esc(p.name||'')}</div></td>
    <td class="n">${x.r.st.qty||'—'}</td><td class="n">${dm(x.due)}</td><td class="n">${x.sh?T('dShip')+' '+dm(x.r.ship):T('dReady')}</td><td>${st(x)}</td></tr>`;}).join('');
  return`<h3>${T('dT')}${shD.length?` · <span style="color:${okN===shD.length?'#15803d':'#b45309'}">${T('dSum')(okN,shD.length)}</span>`:''}</h3>
    <table><thead><tr><th class="n">#</th><th>${T('ord')}</th><th class="n">${T('qty')}</th><th class="n">${T('due')}</th><th class="n">${T('st')}</th><th></th></tr></thead>
    <tbody>${tr||`<tr><td colspan="6" style="text-align:center">${T('dNone')}</td></tr>`}</tbody></table>`;
}
function renderWorkPlan(noSave){
  const wrap=document.getElementById('wp-wrap');if(!wrap)return;
  wrap.innerHTML=`<div style="background:var(--card);color:var(--txt);border-radius:12px;padding:14px;max-width:1100px;width:100%">
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
      <b style="font-size:15px;flex:1">${_wpT('title')}</b>
      <button class="btn" style="font-size:12px" onclick="printWorkPlan()">${_wpT('print')}</button>
      <button class="btn" style="font-size:12px" onclick="document.getElementById('wp-wrap')?.remove()">${_wpT('close')}</button>
    </div>
    <div style="overflow-x:auto">${_wpHtml(false)}</div></div>`;
  if(!noSave)_wpSaveEta(_wpLastRows);
}
function printWorkPlan(){
  const co=S.settings?.company||{};
  printViaIframe(`<!DOCTYPE html><html dir="rtl" lang="${currentLang==='ar'?'ar':'he'}"><head><meta charset="UTF-8"/><title>${_wpT('title').replace('🗓 ','')}</title><style>
    *{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff;font-size:12px;margin:0;padding:10mm}
    h1{font-size:18px;margin:0 0 4px}@page{size:A4 landscape;margin:8mm}@media print{body{padding:0}}</style></head><body>
    <h1>${_wpT('title')}${co.name?' — '+esc(co.name):''}</h1><div style="color:#555;margin-bottom:6px">${new Date().toLocaleDateString('he-IL')}</div>
    ${_wpHtml(true)}</body></html>`);
}
