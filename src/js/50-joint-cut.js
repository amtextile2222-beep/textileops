// ─── 🔗 גזירה משותפת (27/12/2026, בקשת המשתמש): ציור אחד לכמה הזמנות של אותו לקוח (למשל חולצה 14830 + גופיה 14764) ───
// הדוח המלא נשמר **רק** בהזמנה הראשית: cutReport.joint=[{k:'b',pid,prod,pct}] (עד 3 הזמנות נוספות, k = b/c/d), ומידה של
// הזמנה נוספת = מפתח עם קידומת ("b3") — בכל מקום שיש מידה: markers[].sz, need. בלי קידומת = ההזמנה הראשית. כך הגלילים,
// הפרסות והמטרים נרשמים פעם אחת, ותוכנית הפריסה/החישובים עובדים על כל המידות יחד.
// בהזמנה הנוספת: cutReport={jh:מזהה הראשית, jp, need, rolls:[], markers:[], at, pAt} — פתיחה ממנה פותחת את הראשית (_crHost).
// שמירה = טרנזקציה אחת לכל ההזמנות (_crJSave); כל אחת מקבלת את הכמויות שלה. strips[].o = סרט של הזמנה אחת בלבד ('a' = הראשית).
// חלוקת הבד (תצוגה והדפסה): אחוז ידני (joint[].pct) ⇐ שטח החלקים מ-MRK (cutReport.ar=[{s,a}]) ⇐ לפי יחידות.
const CR_JK=['b','c','d'];
const _crOK=s=>String(s).length>1?String(s)[0]:'',_crDg=s=>String(s).slice(-1);
const _crPr=id=>(S.products||[]).find(x=>String(x.id)===String(id));
// ההזמנה הראשית של p (כשהוא נוסף לציור של אחרת), או null. קישור שבור (הראשית נמחקה / הוסר ממנה) ⇒ null
function _crHost(p){const h=p?.cutReport?.jh&&_crPr(p.cutReport.jh);return h&&(h.cutReport?.joint||[]).some(j=>String(j.pid)===String(p.id))?h:null;}
const _crJ=()=>_cr?.joint||[];
const _crJClean=l=>(Array.isArray(l)?l:[]).filter(j=>j&&CR_JK.includes(j.k)&&j.pid).map(j=>({k:j.k,pid:String(j.pid),prod:String(j.prod||''),pct:j.pct===''||j.pct==null?'':+j.pct||0}));
// כל ההזמנות שבציור: [{k:'',prod}] + הנוספות
function _crOrds(){const p=_crPr(_cr?.pid),l=[{k:'',pid:String(p?.id||''),prod:String(p?.prod||'')},..._crJ()];
  return l.map(o=>{const q=_crPr(o.pid),n=parseInt(q?.orderNo,10)||0;return{...o,q,n:o.prod+(n&&l.some(x=>x!==o&&x.prod===o.prod)?' #'+String(n).padStart(3,'0'):'')};});}
const _crON=k=>_crOrds().find(o=>o.k===k)?.n||'?';
// 👕 (30/12/2026) המידה כמו בכרטיס של אותה הזמנה — M/L כשמסומן "מידות באותיות". תצוגה בלבד: המפתחות והכמויות נשארים ספרות
const _crSzL=s=>szLbl(_crDg(s),_crPr(_crOK(s)?_crJ().find(j=>j.k===_crOK(s))?.pid:_cr?.pid));
// כותרת עמודה בטבלה לכל ההזמנות: השמות של הספרה בהזמנות שיש בהן את המידה ("M", או "2/M" כששונה ביניהן)
const _crSzH=d=>{const u=k=>_cr.need.some(x=>String(x.s)===k&&+x.n>0)||_cr.markers.some(m=>_crSzN(m,k)>0),O=_crOrds(),l=O.filter(o=>u(o.k+d));return[...new Set((l.length?l:O).map(o=>_crSzL(o.k+d)))].join('/');};
// שם מידה להצגה (מנוקה ל-HTML): "3", ובגזירה משותפת "14764 · 3"
const _crSL=s=>_crJ().length?'<bdi>'+esc(_crON(_crOK(s)))+' / '+esc(_crSzL(s))+'</bdi>':esc(_crSzL(s));
// יחידות לפי הזמנה מ-{מידה:יחידות}: {all,a,b…}
function _crUG(u){const g={all:0};Object.entries(u||{}).forEach(([s,n])=>{const k=_crOK(s)||'a';g[k]=(g[k]||0)+n;g.all+=n;});return g;}
// מטר סרט לכל הזמנה: סרט של הזמנה אחת — אליה; סרט משותף — לפי היחידות
function _crStripO(ts,fw,g){const r={};(ts||[]).forEach(t=>{const m=_crStripM([t],fw,g);if(!m)return;if(t.o){r[t.o]=(r[t.o]||0)+m;return;}
  Object.keys(g).forEach(k=>{if(k!=='all')r[k]=(r[k]||0)+m*g[k]/g.all;});});return r;}
// חלוקת הבד שנוצל: [{k,n,u,m}] + איך חולק
function _crShare(c){const O=_crOrds(),u={},w={},own={};let lay=0,by='u';
  Object.entries(c.units).forEach(([k,n])=>{const o=_crOK(k.split('|')[0]);u[o]=(u[o]||0)+n;});
  c.rolls.forEach(x=>{lay+=x.used-x.strip;Object.entries(x.so||{}).forEach(([k,m])=>{own[k]=(own[k]||0)+m;});});
  const ar={};(_cr.ar||[]).forEach(x=>ar[x.s]=+x.a||0);
  const set=_crJ().some(j=>j.pct!==''&&j.pct!=null);
  if(set){by='p';let r=100;_crJ().forEach(j=>{w[j.k]=Math.max(0,+j.pct||0);r-=w[j.k];});w['']=Math.max(0,r);}
  else{const ks=Object.entries(c.units).filter(([,n])=>n>0);
    if(ks.length&&ks.every(([k])=>ar[k.split('|')[0]]>0)){by='a';ks.forEach(([k,n])=>{const s=k.split('|')[0],o=_crOK(s);w[o]=(w[o]||0)+n*ar[s];});}
    else O.forEach(o=>w[o.k]=u[o.k]||0);}
  const W=O.reduce((a,o)=>a+(w[o.k]||0),0);
  return{by,rows:O.map(o=>({k:o.k,n:o.n,u:u[o.k]||0,pc:W?100*(w[o.k]||0)/W:0,m:(W?lay*(w[o.k]||0)/W:0)+(own[o.k||'a']||0)}))};}
const CR_JBY={p:'לפי האחוז שנקבע',a:'לפי שטח החלקים (MRK)',u:'לפי מספר היחידות'};
function _crShareHtml(c,pr){if(!_crJ().length)return'';const s=_crShare(c);if(!s.rows.some(r=>r.u))return'';
  if(pr)return`<h3>חלוקה בין ההזמנות (${CR_JBY[s.by]})</h3><table><tr><th>הזמנה</th><th>יח'</th><th>% מהבד</th><th>בד (מ')</th><th>מ' ליח'</th></tr>${s.rows.map(r=>`<tr><td><b>${esc(r.n)}</b></td><td>${r.u}</td><td>${r.pc.toFixed(1)}%</td><td>${_crM(r.m)}</td><td>${r.u?_crM(r.m/r.u):''}</td></tr>`).join('')}</table>`;
  return`<div style="font-size:13px;margin-top:8px;border-top:1px solid var(--brd);padding-top:6px"><b>🔗 חלוקת הבד · توزيع القماش</b> <span style="font-size:12px;color:var(--txt3)">${CR_JBY[s.by]}</span>${s.rows.map(r=>`<div><b>${esc(r.n)}</b>: ${r.u} יח' · <b>${_crM(r.m)} מ'</b> (${r.pc.toFixed(1)}%)${r.u?' · '+_crM(r.m/r.u)+" מ' ליח'":''}</div>`).join('')}</div>`;}
// ההזמנה כבר עברה את הגזירה ⇒ לא מוצעת לצירוף לציור
const CR_PASTCUT=['sewing','buttons','clean','iron','pack'];
// חלון הדוח: מי בציור, הוספה/הסרה, אחוז בד
function _crJPanel(p,box,inp){const J=_crJ(),L=J.length<CR_JK.length?_crDstOrders(p).filter(q=>!_crHost(q)&&!(q.cutReport?.joint||[]).length&&!(q.cutReport?.rolls||[]).length&&!(q.stageLog||[]).some(e=>CR_PASTCUT.includes(e.id))):[];
  if(!J.length&&!L.length)return'';
  const add=L.length?`<select onchange="crJoin(this.value);this.value=''" style="${inp};width:100%;box-sizing:border-box"><option value="">🔗 ➕ הוסף הזמנה לאותו ציור · أضف طلبية لنفس الرسمة</option>${L.map(q=>`<option value="${esc(String(q.id))}">${esc(_crOrdLbl(q))}</option>`).join('')}</select>`:'';
  if(!J.length)return`<div style="margin-bottom:12px">${add}</div>`;
  const nm=o=>`<b style="flex:1;min-width:120px;font-size:13px">${esc(o.q?_crOrdLbl(o.q):o.prod+' (ההזמנה נמחקה)')}</b>`;
  return`<div style="${box};border-color:var(--blue-txt)"><div style="font-size:14px;font-weight:700;margin-bottom:4px">🔗 גזירה משותפת · قص مشترك</div>
    <div style="font-size:12px;color:var(--txt3);margin-bottom:6px">הגלילים והפרסות נרשמים פעם אחת. בשמירה כל הזמנה מקבלת את הכמויות שלה. · الرولات تُسجّل مرة واحدة وكل طلبية تأخذ كمياتها.</div>
    ${_crOrds().map(o=>`<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:4px 0;border-top:1px solid var(--brd)">${nm(o)}${o.k?`<label style="font-size:12px;color:var(--txt3)">% מהבד <input type="number" min="0" max="100" step="0.1" inputmode="decimal" value="${o.pct===''?'':+o.pct}" placeholder="אוטו'" oninput="crJPct('${o.k}',this.value)" style="${inp};width:70px"/></label><button class="btn" style="font-size:12px" onclick="crUnjoin('${o.k}')">✕ הסר</button>`:'<span style="font-size:12px;color:var(--txt3)">ראשית · رئيسية</span>'}</div>`).join('')}
    <div style="font-size:12px;color:var(--txt3);margin:4px 0 6px">אחוז ריק = חלוקה לפי שטח החלקים אם נטען קובץ MRK, אחרת לפי מספר היחידות.</div>
    <label class="btn" style="font-size:12px;cursor:pointer;display:inline-block;margin-bottom:6px">📂 ${(_cr.ar||[]).length?'שטח החלקים נטען ✓ — החלף MRK':'טען MRK לחלוקת הבד'}<input type="file" accept=".mrk,.MRK" style="display:none" onchange="crJMrk(this)"/></label>
    ${add}</div>`;}
function crJPct(k,v){const j=_crJ().find(x=>x.k===k);if(!j)return;j.pct=v===''?'':Math.min(100,Math.max(0,+v||0));crCalcView();}
function crJoin(pid){const q=_crPr(pid);if(!q||!_cr)return;const r=q.cutReport||{};
  if(_crHost(q)||(r.joint||[]).length){alert('ההזמנה כבר נמצאת בגזירה משותפת אחרת · الطلبية ضمن قص مشترك آخر');return;}
  if((r.rolls||[]).length){alert('להזמנה '+q.prod+' כבר יש דוח גזירה עם גלילים. מחק שם את הגלילים ושמור, ואז הוסף — אחרת הבד ייספר פעמיים.\nللطلبية تقرير قص مع رولات — احذفها أولاً');return;}
  const k=CR_JK.find(x=>!_crJ().some(j=>j.k===x));if(!k)return;
  const qs=(q.quantities||[]).filter(x=>/^\d$/.test(String(x.size)));
  const nd=(Array.isArray(r.need)&&r.need.length?r.need:qs.filter(x=>+x.qty>0&&x.color).map(x=>({c:String(x.color),s:String(x.size),n:+x.qty}))).filter(x=>/^\d$/.test(String(x.s)));
  _cr.joint=[..._crJ(),{k,pid:String(q.id),prod:String(q.prod||''),pct:''}];
  _cr.need=[..._cr.need,...nd.map(x=>({c:x.c,s:k+x.s,n:+x.n}))];
  let sz=[...new Set([...qs.map(x=>String(x.size)),...nd.map(x=>String(x.s))])];if(!sz.length)sz=_cr.sizes.filter(s=>!_crOK(s));
  _cr.sizes=[...new Set([..._cr.sizes,...sz.map(s=>k+s)])].sort();
  _cr.pcols=[...new Set([..._cr.pcols,...(q.quantities||[]).map(x=>String(x.color||'')).filter(Boolean),...nd.map(x=>x.c)])];
  renderCutReport();showToast('🔗 '+esc(q.prod)+' נוספה לציור — סמן את המידות שלה בכל מדרגה','var(--blue-txt)',5000);}
function crUnjoin(k){const o=_crOrds().find(x=>x.k===k);if(!k||!o)return;
  const cut=_cr.markers.some(m=>(m.sz||[]).some(z=>_crOK(z.s)===k)&&_cr.rolls.some(r=>_crLayN(r,m.id)));
  if(!confirm('להסיר את '+o.n+' מהציור?'+(cut?'\n⚠ כבר נרשמו פרסות עם המידות שלה — היחידות שלה יימחקו מהדוח, מדרגה שיש בה רק מידות שלה תימחק, ושאר הבד ייזקף להזמנות שנשארו.':'')+'\nفي حال الحذف تُزال مقاساتها من الدرجات'))return;
  const not=s=>_crOK(s)!==k;
  _cr.joint=_crJ().filter(j=>j.k!==k);const gone=_cr.markers.filter(m=>(m.sz||[]).length&&m.sz.every(z=>!not(z.s))).map(m=>m.id);
  _cr.markers=_cr.markers.filter(m=>!gone.includes(m.id));_cr.rolls.forEach(o=>o.lay=(o.lay||[]).filter(x=>!gone.includes(x.k)));if(!_cr.markers.length)_cr.markers.push({id:_crId(),len:'',sz:[]});
  _cr.markers.forEach(m=>m.sz=(m.sz||[]).filter(z=>not(z.s)));_cr.need=_cr.need.filter(x=>not(x.s));
  _cr.sizes=_cr.sizes.filter(not);_cr.ar=(_cr.ar||[]).filter(x=>not(x.s));_cr.strips=(_cr.strips||[]).filter(t=>t.o!==k);
  if(!_crJ().length){_cr.ar=[];_cr.strips.forEach(t=>delete t.o);}
  renderCutReport();}
// שטח החלקים לכל מידה בכל הזמנה (מ"ר ליחידה) מקובץ MRK של אופטקס. ההזמנה מזוהה לפי מספר הדגם ב-CODE של החלק / בקובץ הדגם
function _mrkAreas(buf,ords){
  const u=new Uint8Array(buf);let t='';for(let i=0;i<u.length&&i<900000;i++)t+=String.fromCharCode(u[i]);
  const a=t.indexOf('<MARKER>'),b=t.indexOf('</MARKER>');if(a<0||b<0)throw new Error('זה לא קובץ MRK של Optitex · ليس ملف MRK');
  const x=new DOMParser().parseFromString(t.slice(a,b+9),'text/xml');if(x.querySelector('parsererror'))throw new Error('הקובץ פגום · الملف تالف');
  const kid=(el,n)=>{for(const c of el.children)if(c.tagName===n)return c.textContent.trim();return'';},r={};
  const own=v=>{const l=ords.filter(o=>o.prod&&new RegExp('(^|\\D)'+o.prod.replace(/\D/g,'')+'(\\D|$)').test(v));return l.length===1?l[0]:null;};
  x.querySelectorAll('STYLE').forEach(st=>{const so=own(kid(st,'NAME')+' '+(kid(st,'FILENAME').split(/[\\/]/).pop()||''));
    st.querySelectorAll('SIZE').forEach(sz=>{const s=szDigit(kid(sz,'NAME')),sets=Math.max(1,+kid(sz,'NB_OF_SETS')||1);if(!/^\d$/.test(s))return;
      sz.querySelectorAll('PIECE').forEach(pc=>{const o=own(kid(pc,'CODE'))||so;if(!o)return;const g=pc.querySelector('GEOM_INFO'),ar=+g?.getAttribute('AREA')||0;
        // כמה מהחלק בכל יחידה = TOTAL (לסט). לא לפי מה שהונח: רצועות נוספות שמשלימות מדרגות אחרות מנפחות את היחידה
        const q=+pc.querySelector('ORDER_INFO')?.getAttribute('TOTAL')||pc.querySelectorAll('PLACED > POSITION').length/sets;
        r[o.k+s]=(r[o.k+s]||0)+ar*q;});});});
  return Object.entries(r).filter(([,v])=>v>0).map(([s,v])=>({s,a:Math.round(v*1e4)/1e4}));}
function crJMrk(inp){const f=inp.files?.[0];inp.value='';if(!f||!_cr)return;
  f.arrayBuffer().then(b=>{try{const O=_crOrds(),r=_mrkAreas(b,O),no=O.filter(o=>!r.some(x=>_crOK(x.s)===o.k));
    if(no.length){alert('⚠ לא נמצאו בקובץ חלקים של '+no.map(o=>o.n).join(', ')+' — מזהים לפי מספר הדגם שרשום בחלקים. אפשר לקבוע אחוז ידנית.');return;}
    _cr.ar=r;renderCutReport();showToast('✅ שטח החלקים נטען','var(--green-txt)');}catch(e){alert('⚠ '+e.message);}});}
// טבלת כמויות אחרי גזירה: צבע שנגזר — לפי הדוח (מידה שלא נגזרה = 0), צבע אחר — כמו שהיה; k = איזו הזמנה בציור
function _crQtys(q,c,k){const u={};Object.entries(c.units).forEach(([x,n])=>{const[s,col]=x.split('|');if(_crOK(s)===k)u[_crDg(s)+'|'+col]=n;});
  const cut=new Set(Object.keys(u).map(x=>x.split('|')[1]));
  const l=(q.quantities||[]).map(r=>{const s=String(r.size||''),col=String(r.color||'');return{size:s,color:col,qty:cut.has(col)?(u[s+'|'+col]||0):(parseInt(r.qty)||0)};});
  Object.entries(u).forEach(([x,n])=>{const[s,col]=x.split('|');if(!l.some(r=>r.size===s&&r.color===col))l.push({size:s,color:col,qty:n});});return l;}
// שמירה של כל ההזמנות שבציור בטרנזקציה אחת. upd = העדכון של הראשית. מחזיר true / הודעת שגיאה
async function _crJSave(p,upd,c,srvAt){
  const at=upd.cutReport.at,J=upd.cutReport.joint||[],pid=String(p.id),upds={[pid]:upd};
  for(const j of J){const q=_crPr(j.pid);if(!q)return'ההזמנה '+j.prod+' לא נמצאה — הסר אותה מהציור';
    upds[j.pid]={cutReport:{jh:pid,jp:String(p.prod||''),markers:[],rolls:[],strips:[],extra:[],need:upd.cutReport.need.filter(x=>_crOK(x.s)===j.k).map(x=>({...x,s:_crDg(x.s)})),by:upd.cutReport.by,byName:upd.cutReport.byName,at},quantities:_crQtys(q,c,j.k)};
    if(upd.cutReport.pAt&&await _crPublish({...q,...upds[j.pid]},_cr,{...p,...upd}))upds[j.pid].cutReport.pAt=at;}
  // הוסרה מהציור ⇒ הקישור נמחק, והכמויות חוזרות למה שהיה צריך
  for(const j of _crJClean(p.cutReport?.joint)){const q=_crPr(j.pid);if(upds[j.pid]||!q||String(q.cutReport?.jh)!==pid)continue;
    const nd=q.cutReport.need||[];upds[j.pid]={cutReport:null,...(nd.length?{quantities:nd.map(x=>({size:String(x.s),color:String(x.c),qty:+x.n}))}:{})};}
  const{runTransaction,doc}=window._fb;
  try{await _pw(runTransaction(db,async tx=>{
    const ids=Object.keys(upds),sn=await Promise.all(ids.map(i=>tx.get(doc(db,'products',i))));
    ids.forEach((id,i)=>{if(!sn[i].exists())throw new Error('אחת ההזמנות נמחקה');const r=sn[i].data().cutReport||{};
      if(id===pid){if((+r.at||0)!==srvAt)throw new Error('הדוח נשמר בינתיים במכשיר אחר — סגור ופתח מחדש');}
      else if(upds[id].cutReport&&((r.jh&&String(r.jh)!==pid&&_crHost({id,cutReport:r}))||(r.rolls||[]).length||(r.joint||[]).length))throw new Error('להזמנה '+(sn[i].data().prod||'')+' יש כבר דוח גזירה אחר');});
    ids.forEach(id=>tx.update(doc(db,'products',id),upds[id]));}),'products/joint-cut');
  }catch(e){return(e&&e.message)||'אין חיבור';}
  Object.keys(upds).forEach(id=>{if(id!==pid)Object.assign(_crPr(id)||{},upds[id]);});
  return true;}
