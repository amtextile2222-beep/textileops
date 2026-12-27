// 📐 מדרגות מההזמנה (22/12/2026, בקשת המשתמש): ציור אחד, כל שכבה נפרסת עד סוף המדרגה שלה ⇒ כל מידה יוצאת בכמות שלה בלי עודף.
// m.pl={d:{מידה:כמות},H:מקס' שכבות,K:מקס' מדרגות,c:צבע,lay:{מידה:[שכבות לכל סט, יורד]}}. רמות השכבות (יורד) = קבוצות: 0 = בכל השכבות (בתחילת השולחן) … אחרונה = רק בציור המלא.
// אורך מדרגה g = הקצה הימני של החלקים מקבוצות ≤ g (חלק של מדרגה ארוכה יותר יכול להתחיל לפני הקו). _neCore מקבל gr/wt ומקצר את הבד הכולל: Σ שכבות×אורך.
// לכל מידה: הצירוף של עד c סטים מהרמות V שנותן ≥ d עם הכי פחות עודף
function _stFit(d,V,c){let b=null;const go=(i,l,s)=>{if(s>=d){const o=s-d;if(l.length&&(!b||o<b.o||(o===b.o&&l.length<b.l.length)))b={o,l:l.slice()};return;}if(l.length>=c)return;for(let k=i;k<V.length;k++){l.push(V[k]);go(k,l,s+V[k]);l.pop();}};go(0,[],0);return b;}
function _stPlan(d,H,K){const sz=Object.keys(d).filter(s=>d[s]>0);if(!sz.length)return null;H=Math.max(1,H);
  const cs={},C=new Set([H]);sz.forEach(s=>{const c=cs[s]=Math.ceil(d[s]/H);for(let j=c;j<=c+1;j++)C.add(Math.ceil(d[s]/j));for(let j=1;j<c;j++)C.add(d[s]-j*H);});
  sz.forEach(s=>{[...C].slice(0,40).forEach(v=>{for(let j=1;j<cs[s];j++){const r=d[s]-j*v;if(r>0&&r<=H)C.add(r);}});});
  const L=[...C].filter(v=>v>0&&v<=H).sort((a,b)=>b-a).slice(0,60),memo={};
  const ev=V=>{const k=V.join();if(memo[k])return memo[k];let o=0,n=0;const lay={};for(const s of sz){const f=_stFit(d[s],V,Math.min(8,cs[s]+1));if(!f)return memo[k]={v:1e9};o+=f.o;n+=f.l.length;lay[s]=f.l;}
    const u=[...new Set(Object.values(lay).flat())];return memo[k]={v:o*100+u.length*3+n*4,lay,o,V};};
  let best=null;const srt=V=>[...new Set(V)].sort((a,b)=>b-a),t0=Date.now();
  // התחלות שונות + החלפה/הוספה/הורדה של רמה כל עוד משתפר
  for(let st=0;st<L.length&&Date.now()-t0<1500;st++){let V=K<2?[L[st]]:srt([L[0],L[st]]),c=ev(V),go=true;
    while(go){go=false;let nb=c,nV=V;const tr=W=>{W=srt(W);if(W.length>K||!W.length)return;const r=ev(W);if(r.v<nb.v){nb=r;nV=W;}};
      L.forEach(v=>{if(V.includes(v))return;tr([...V,v]);V.forEach((_,i)=>tr(V.map((x,j)=>j===i?v:x)));});V.forEach((_,i)=>tr(V.filter((x,j)=>j!==i)));
      if(nb.v<c.v){c=nb;V=nV;go=true;}}
    if(c.v<1e9&&(!best||c.v<best.v))best=c;}
  return best&&{lay:best.lay,over:best.o};}
// התוכנית בתוקף רק כשהסטים בשולחן הם הסטים שלה (שינוי ידני של סטים ⇒ null)
function _stp(){const m=_mk,p=m?.pl;if(!p?.lay)return null;const sz=[...new Set(Object.values(m.base).map(b=>b.sz).filter(Boolean))];if(!sz.some(s=>p.lay[s]?.length)||sz.some(s=>_mkSetsOf(s)!==(p.lay[s]?.length||0)))return null;
  const lv=[...new Set(sz.flatMap(s=>p.lay[s]||[]))].sort((a,b)=>b-a);return{lv,wt:lv.map((v,g)=>v-(lv[g+1]||0)),sz:sz.sort(_mkSzCmp)};}
const _stQ=id=>_ps.pcs.find(q=>q.id===id)?.q||1;
function _stGrp(it,P){const s=_mk.base[it.p].sz;if(!s)return 0;return Math.max(0,P.lv.indexOf(_mk.pl.lay[s][Math.floor(it.k/_stQ(it.p))]));}
// אורכי המדרגות (מ"מ), אינדקס = קבוצה; R(it) = קצה ימני או null
function _stLens(P,R){const m=_mk,L=P.lv.map(()=>0);m.items.forEach(it=>{const r=R(it);if(r!=null){const g=_stGrp(it,P);if(r>L[g])L[g]=r;}});for(let g=1;g<L.length;g++)L[g]=Math.max(L[g],L[g-1]);return L;}
const _stR=it=>it.on?it.ix*_mk.R+_mkShape(it).w:null;
// "עלות" הסידור: בלי מדרגות = האורך; עם = סה"כ בד במ"מ (Σ שכבות × אורך)
function _mkCost(R){const P=_stp();if(!P)return _mk.items.reduce((L,i)=>Math.max(L,R(i)||0),0);const L=_stLens(P,R);return P.wt.reduce((a,w,g)=>a+w*L[g],0);}
// מדרגות מהארוכה לקצרה: {g, len מ"מ, n שכבות, sz:{מידה:סטים}, dn = כל החלקים שלה הונחו}
function _stRows(){const P=_stp();if(!P)return[];const m=_mk,L=_stLens(P,_stR);return P.lv.map((v,g)=>({g,len:L[g],n:P.wt[g],sz:Object.fromEntries(P.sz.map(s=>[s,(m.pl.lay[s]||[]).filter(x=>x>=v).length]).filter(x=>x[1])),
  dn:m.items.every(i=>i.on||_stGrp(i,P)>g)})).reverse();}
const _stTxt=sz=>Object.keys(sz).sort(_mkSzCmp).map(s=>s+(sz[s]>1?'×'+sz[s]:'')).join('-');
// ── כמה צריך: דוח הגזירה הפתוח ⇐ הדוח השמור ⇐ טבלת הכמויות. {צבע:{מידה כמו בשם החלק:כמות}} ──
const _stProd=()=>(S.products||[]).find(x=>String(x.id)===String(_ps?.pid));
const _stCrOpen=()=>typeof _cr!=='undefined'&&_cr&&String(document.getElementById('cr-wrap')?.dataset.pid)===String(_ps?.pid);
function _stNeed(){const p=_stProd()||{},have=new Set(Object.values(_mk.base).map(b=>b.sz)),k=s=>{const l=szLbl(s,p);return have.has(l)?l:String(s);},o={};
  const l=_stCrOpen()&&_cr.need?.length?_cr.need:p.cutReport?.need?.length?p.cutReport.need:(p.quantities||[]).filter(q=>+q.qty>0).map(q=>({c:String(q.color||''),s:String(q.size),n:+q.qty}));
  l.forEach(x=>{if(!(+x.n>0)||String(x.s).length>1)return; /* מידה של הזמנה אחרת בגזירה משותפת */const c=o[x.c]=o[x.c]||{},s=k(x.s);c[s]=(c[s]||0)+ +x.n;});return o;}
function _stSum(o,c){const d={};Object.keys(o).filter(x=>c==null||c===''||x===c).forEach(x=>Object.keys(o[x]).forEach(s=>{d[s]=(d[s]||0)+o[x][s];}));return d;}
function mkStOpen(){const m=_mk;if(!m)return;m.stOn=!m.stOn;if(m.stOn&&!m.pl)m.sf={d:_stSum(_stNeed()),H:'',K:5,c:''};else if(m.stOn)m.sf={d:{...m.pl.d},H:m.pl.H,K:m.pl.K,c:m.pl.c||''};renderMarker();}
function mkStCol(c){const f=_mk.sf;f.c=c;f.d=_stSum(_stNeed(),c);f.H='';renderMarker();}
function mkStCalc(){const m=_mk,f=m?.sf;if(!f)return;const have=[...new Set(Object.values(m.base).map(b=>b.sz).filter(Boolean))],d={};have.forEach(s=>{if(+f.d[s]>0)d[s]=Math.round(+f.d[s]);});
  if(!Object.keys(d).length){showToast('צריך כמות לפחות למידה אחת · أدخل كمية لمقاس واحد على الأقل','var(--amber-txt)');return;}
  const mx=Math.max(...Object.values(d)),H=Math.min(mx,Math.max(Math.ceil(mx/6),+f.H>0?Math.round(+f.H):mx)),K=Math.max(1,Math.min(8,parseInt(f.K)||5)),r=_stPlan(d,H,K);if(!r)return;
  _mkOrdK(_ps.pcs);m.pl={d,H,K,c:f.c||'',lay:r.lay};m.ss={};have.forEach(s=>{m.ss[s]=(r.lay[s]||[]).length;});f.H=H;f.K=K;_mkSync();_mkSave();renderMarker();
  if(+f.H>0&&H*6<mx)showToast('עד 6 סטים למידה','var(--amber-txt)');}
function mkStOff(){const m=_mk;m.pl=null;m.stOn=false;_mkSave();renderMarker();}
function _stPanel(inp){const m=_mk,f=m.sf;if(!m.stOn||!f)return'';const have=[...new Set(Object.values(m.base).map(b=>b.sz).filter(Boolean))].sort(_mkSzCmp),nd=_stNeed(),cl=Object.keys(nd),b='class="btn" style="font-size:12px"',lb='font-size:12px;display:flex;flex-direction:column;align-items:center;gap:2px';
  const miss=Object.keys(f.d).filter(s=>f.d[s]>0&&!have.includes(s));
  return'<div style="border:1px solid var(--brd);border-radius:10px;padding:10px;margin-bottom:8px"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end"><b style="font-size:13px;align-self:center">📐 כמה צריך מכל מידה · الكمية لكل مقاس</b>'
    +have.map(s=>'<label style="'+lb+'"><b>'+esc(s)+'</b><input type="number" min="0" value="'+(f.d[s]||0)+'" oninput="_mk.sf.d[\''+s+'\']=Math.max(0,parseInt(this.value)||0)" style="'+inp+';width:64px"></label>').join('')
    +(cl.length>1?'<label style="'+lb+'">צבע · اللون<select onchange="mkStCol(this.value)" style="'+inp+'"><option value="">כל הצבעים · الكل</option>'+cl.map(c=>'<option value="'+esc(c)+'"'+(c===f.c?' selected':'')+'>'+esc(COLORS[c]||c)+'</option>').join('')+'</select></label>':'')
    +'<label style="'+lb+'">מקס\' שכבות · أقصى طبقات<input type="number" min="1" value="'+(f.H||'')+'" placeholder="'+Math.max(0,...Object.values(f.d))+'" oninput="_mk.sf.H=this.value" style="'+inp+';width:70px"></label>'
    +'<label style="'+lb+'">מקס\' מדרגות · أقصى درجات<input type="number" min="1" max="8" value="'+f.K+'" oninput="_mk.sf.K=this.value" style="'+inp+';width:56px"></label>'
    +'<button class="btn primary" style="font-size:12px" onclick="mkStCalc()">חשב מדרגות · احسب الدرجات</button>'+(m.pl?'<button '+b+' onclick="mkStOff()">✕ בטל מדרגות · إلغاء</button>':'')+'</div>'
    +(miss.length?'<div style="font-size:12px;color:var(--amber-txt);margin-top:6px">⚠ אין בציור חלקים למידה · لا توجد قطع للمقاس: '+miss.map(esc).join(', ')+'</div>':'')
    +'<div style="font-size:12px;color:var(--txt3);margin-top:6px">פחות שכבות = יותר סטים וציור ארוך יותר. אחרי החישוב לוחצים "🔁 סידור משופר". · طبقات أقل = أطقم أكثر وماركر أطول. بعد الحساب اضغط "🔁 ترتيب محسّن".</div></div>';}
// טבלה: מדרגה · מידות · שכבות · אורך + יוצא מול צריך. pr = לדף A4
function _stTable(pr){const m=_mk,R=_stRows();if(!m.pl)return'';if(!R.length)return'<div style="font-size:13px;color:var(--amber-txt);font-weight:700;margin-bottom:8px">⚠ הסטים שונו — המדרגות לא בתוקף, חשב שוב · تغيّرت الأطقم — أعد حساب الدرجات</div>';
  const P=_stp(),td='border:1px solid '+(pr?'#bbb':'var(--brd)')+';padding:4px 8px;text-align:center',ok=R.every(r=>r.dn),tot=R.reduce((a,r)=>a+r.n*r.len,0)/1000,out=s=>(m.pl.lay[s]||[]).reduce((a,b)=>a+b,0),un=P.sz.reduce((a,s)=>a+out(s),0),nd=P.sz.reduce((a,s)=>a+(m.pl.d[s]||0),0);
  return'<div style="font-size:13px;font-weight:700;margin:6px 0 4px">📐 מדרגות · الدرجات'+(m.pl.c?' · '+esc(COLORS[m.pl.c]||m.pl.c):'')+'</div><div style="overflow-x:auto;margin-bottom:8px"><table style="border-collapse:collapse;font-size:13px;'+(pr?'':'width:auto')+'"><tr>'
    +['אורך (מ\') · الطول','מידות · المقاسات','שכבות · الطبقات','בד (מ\') · القماش'].map(t=>'<th style="'+td+'">'+t+'</th>').join('')+'</tr>'
    +R.map((r,i)=>'<tr><td style="'+td+'"><b>'+(r.dn?(r.len/1000).toFixed(2):'?')+'</b>'+(i?'':' (מלא · كامل)')+'</td><td style="'+td+'" dir="ltr">'+esc(_stTxt(r.sz))+'</td><td style="'+td+'"><b>'+r.n+'</b></td><td style="'+td+'">'+(r.dn?(r.n*r.len/1000).toFixed(1):'?')+'</td></tr>').join('')
    +'<tr><th style="'+td+'" colspan="2">סה"כ · المجموع</th><th style="'+td+'">'+P.lv[0]+'</th><th style="'+td+'">'+(ok?tot.toFixed(1)+(un?' · '+(tot/un).toFixed(3)+' ליח\'':''):'?')+'</th></tr></table></div>'
    +'<div style="font-size:13px;margin-bottom:8px">יוצא / צריך · الناتج / المطلوب: '+P.sz.map(s=>{const o=out(s),n=m.pl.d[s]||0;return'<span style="white-space:nowrap"><b>'+esc(s)+'</b>: '+o+'/'+n+(o>n?' <b style="color:#b45309">(+'+(o-n)+')</b>':' ✓')+'</span>';}).join(' · ')+' · <b>'+un+'/'+nd+'</b></div>'
    +(pr?'':_stCrOpen()?'<button class="btn" style="font-size:12px;margin-bottom:8px" onclick="mkStToCr()">➡ העבר מדרגות לדוח הגזירה · نقل الدرجات لتقرير القص</button>':'');}
// ➡ דוח הגזירה הפתוח מאחור: מדרגות בלי פרסות מוחלפות; מדרגה שכבר פרסו עליה נשארת. האורך מעוגל למעלה לס"מ. שום דבר לא נשמר עד "שמור" בדוח
function mkStToCr(){if(!_stCrOpen()){showToast('פתח את החלון מתוך דוח הגזירה · افتح النافذة من تقرير القص','var(--amber-txt)');return;}
  if(_crJ().length){showToast('בגזירה משותפת לכמה הזמנות — הזן את המדרגות ידנית בדוח · أدخل الدرجات يدوياً','var(--amber-txt)',5000);return;}
  const R=_stRows();if(!R.length||!R.every(r=>r.dn)){showToast('קודם מסדרים את כל החלקים בשולחן · رتّب كل القطع أولاً','var(--amber-txt)');return;}
  if(_mkBad().size){showToast('⚠ יש חלקים באדום · توجد قطع بالأحمر','var(--red-txt)');return;}
  const dg=s=>szDigit(s),bad=Object.keys(R[0].sz).filter(s=>!/^\d$/.test(dg(s)));if(bad.length){showToast('⚠ מידה '+esc(bad.join(', '))+' לא מוכרת בדוח','var(--amber-txt)');return;}
  const keep=_cr.markers.filter(k=>_cr.rolls.some(o=>_crLayN(o,k.id))),drop=_cr.markers.filter(k=>!keep.includes(k)&&(+k.len>0||k.sz?.length)).length;
  if((drop||keep.length)&&!confirm((drop?drop+' מדרגות קיימות בלי פרסות יוחלפו. ':'')+(keep.length?keep.length+' מדרגות שכבר פרסו עליהן יישארו. ':'')+'להמשיך? · سيتم استبدال الدرجات الفارغة. متابعة؟'))return;
  _cr.markers=[...keep,...R.map(r=>({id:_crId(),len:Math.ceil(r.len/10-.001)/100,sz:Object.keys(r.sz).map(s=>({s:dg(s),n:r.sz[s]})).sort((a,b)=>a.s.localeCompare(b.s))}))];
  R.forEach(r=>Object.keys(r.sz).forEach(s=>{if(!_cr.sizes.includes(dg(s)))_cr.sizes.push(dg(s));}));_cr.sizes.sort();renderCutReport();_crDraftSave();
  showToast('✅ '+R.length+' מדרגות הועברו לדוח — לבדוק ולשמור שם · تم النقل — راجع واحفظ هناك','var(--green-txt)',5000);}
// קווי המדרגות (בלי המלאה — היא קצה השולחן)
const _stMarks=()=>{const R=_stRows();return R.slice(1).filter(r=>r.dn&&r.len>0).map(r=>({x:r.len,n:r.n,t:_stTxt(r.sz)}));};
