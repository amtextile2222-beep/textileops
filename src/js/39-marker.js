// 🧩 בניית שולחן (20/12/2026, בקשת המשתמש): מהחלקים הסרוקים (_ps.pcs, מ"מ) ⇒ שולחן על רוחב הבד.
// אוטומטי: שמאל-למעלה על רשת (R מ"מ לתא), מהגדול לקטן, 0°/180° (ומראה אם מותר) — הקצה הימני הקטן ביותר. ידני: גרירה, 180°, מראה, הטיה ±3°, הצמדה בשחרור, התנגשות באדום, "דחוף שמאלה".
// x = אורך השולחן, y = רוחב הבד (0 = שפה עליונה), כיוון החוט = לאורך x. מרווח = הרחבת החלקים שכבר הונחו (_mkDil). פלט: HPGL לפלוטר (40 יח' למ"מ, X=אורך — כמו הקובץ של אופטקס), PDF 1:1, DXF.
// שמירה ב-localStorage (txops_mk_<pid>) — כמו טיוטת הסריקה, מיקומים במ"מ.
// 📏 (22/12/2026, בקשת המשתמש) קווי עזר m.gd=[{a:'x'|'y',v מ"מ}] — גרירה, חלק נצמד אליהם (_mkGSnap), לא מודפסים. 🖱 ימני = 180° / מחיקת קו · אמצעי = הזזת התצוגה · גלגל = זום, Shift = הצידה, תוך כדי גרירת חלק = הטיה 1°.
let _mk=null;
const _mkKey=pid=>'txops_mk_'+pid;
const MK_COL=['#8ecae6','#ffb703','#90be6d','#f4a3c4','#b197fc','#c89f7b','#4dd0c1','#fff176','#a0aec0','#d8e2a0'];
// 🎨 (22/12/2026, בקשת המשתמש) צבע לפי מידה: המידה = המילה האחרונה בשם ("FR 4" ⇒ 4, "BK XL" ⇒ XL). חלק בלי מידה — צבע משלו
const _mkSz=n=>(String(n||'').trim().match(/\s(\d{1,3}|X{0,4}[SL]|M|\dXL)$/i)||[])[1]?.toUpperCase()||'';
const MK_SZO=['XXXS','XXS','XS','S','M','L','XL','XXL','XXXL','XXXXL','2XL','3XL','4XL','5XL'];
const _mkSzCmp=(a,b)=>{const o=v=>/^\d+$/.test(v)?+v:1000+MK_SZO.indexOf(v);return o(a)-o(b);};
function openMarker(){
  if(!_ps?.pcs.length)return;
  let d=null;try{d=JSON.parse(localStorage.getItem(_mkKey(_ps.pid))||'null');}catch(e){}
  _mk={W:d?.W||1500,gap:d?.gap??3,sets:d?.sets||1,ss:d?.ss||{},pl:d?.pl||null,sp:d?.sp||null,un:[],re:[],last:'',rot:d?.rot??true,mir:!!d?.mir,items:d?.items||[],gd:d?.gd||[],clr:!!d?.clr,sel:null,z:0,cache:{}};
  _mkSetR();_mkSync();_mk.last=_mkSnap();
  document.getElementById('mk-wrap')?.remove();
  const w=document.createElement('div');w.id='mk-wrap';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:flex-start;justify-content:center;z-index:10002;padding:8px;overflow-y:auto';
  // כפתור/שדה בזמן סידור משופר: קודם שומרים את התוצאה (שלב נפרד ב-↶), ואז הפעולה
  const nq=e=>{const t=e.target.closest?.('button,input');if(_mk?.nest&&t&&!t.closest('#mk-nb')&&!/mkZoom/.test(t.getAttribute('onclick')||''))mkNestStop();};w.addEventListener('click',nq,true);w.addEventListener('change',nq,true);
  document.body.appendChild(w);renderMarker();
  if(!_mk.clr&&!_mk.items.some(i=>i.on))mkAuto(true);
}
function mkClose(){const q=_mk?.qch;_mkNestKill();_mkSave();document.getElementById('mk-wrap')?.remove();_mk=null;if(q&&_ps)renderPatScan();}
function _mkSetR(){const m=_mk;m.R=Math.max(1.5,m.W/800);m.NR=Math.floor(m.W/m.R);m.cache={};}
// חלקים ⇒ צורת בסיס (כיוון החוט לאורך x) + עותקים לפי כמות × סטים (עותק קיים נשמר)
function _mkSync(){
  const m=_mk;m.base={};m.cache={};
  _ps.pcs.forEach((q,i)=>{const a=q.gr?Math.atan2(q.gr[1][1]-q.gr[0][1],q.gr[1][0]-q.gr[0][0]):0,c=Math.cos(a),s=Math.sin(a),T=v=>[v[0]*c+v[1]*s,-v[0]*s+v[1]*c];
    const P=_psWithNt(q).map(T),[a0,,b0]=_psBB(P),N=v=>[v[0]-a0,v[1]-b0],pts=P.map(N);
    const ar=Math.abs(pts.reduce((t,v,k)=>{const u=pts[(k+1)%pts.length];return t+v[0]*u[1]-u[0]*v[1];},0))/2;
    m.base[q.id]={n:q.n,i,pts,nt:(q.nt||[]).map(v=>N(T(v))),ar};});
  const szs=[...new Set(Object.values(m.base).map(b=>b.sz=_mkSz(b.n)).filter(Boolean))].sort(_mkSzCmp);let nx=szs.length;
  Object.values(m.base).forEach(b=>{b.col=MK_COL[(b.sz?szs.indexOf(b.sz):nx++)%MK_COL.length];});
  const old={};m.items.forEach(it=>{old[it.p+'#'+it.k]=it;});const R=m.R;
  m.items=[];_ps.pcs.forEach(q=>{for(let k=0;k<(q.q||1)*_mkSetsOf(m.base[q.id].sz);k++){const o=old[q.id+'#'+k];
    m.items.push(o?Object.assign(o,{ix:o.ix??Math.round((o.x||0)/R),iy:o.iy??Math.round((o.y||0)/R)}):{p:q.id,k,on:0,ix:0,iy:0,r:0,f:0,t:0});}});
  if(m.sel&&!m.items.includes(m.sel))m.sel=null;
}
function _mkSave(){const m=_mk;if(!m)return;_mkNestKill();const t=_mkSnap();_mkHist(t); // עריכה בזמן סידור משופר עוצרת אותו; ↶ ב-42-nest.js
  try{localStorage.setItem(_mkKey(_ps.pid),t);}catch(e){}}
// צורה של עותק לפי סיבוב/מראה/הטיה — מנורמלת ל-0, עם רשת (ra) ורשת מורחבת במרווח (di, שורה 0 = ra שורה -g)
function _mkShape(it){
  const m=_mk,key=it.p+'|'+it.r+'|'+it.f+'|'+it.t;if(m.cache[key])return m.cache[key];
  const b=m.base[it.p];if(!b)return null;const[,w0,,h0]=_psBB(b.pts),ca=Math.cos((it.t||0)*Math.PI/180),sa=Math.sin((it.t||0)*Math.PI/180);
  const tr=v=>{let x=v[0],y=v[1];if(it.f)y=h0-y;if(it.r){x=w0-x;y=h0-y;}if(it.t){const dx=x-w0/2,dy=y-h0/2;x=w0/2+dx*ca-dy*sa;y=h0/2+dx*sa+dy*ca;}return[x,y];};
  let P=b.pts.map(tr);const[a0,a1,b0,b1]=_psBB(P),N=v=>[v[0]-a0,v[1]-b0];P=P.map(N);
  const ra=_mkRas(P,m.R),g=Math.ceil(m.gap/m.R-1e-9);
  return m.cache[key]={pts:P,nt:b.nt.map(tr).map(N).map(p=>_mkTick(P,p)),gr:[N(tr([w0*.2,h0/2])),N(tr([w0*.8,h0/2]))],w:a1-a0,h:b1-b0,ra,g,di:_mkDil(ra,g),cw:ra.cw,ch:ra.rows.length};
}
// ✂ חיתוך סימון ⇒ קו של 5 מ"מ פנימה, ניצב למתאר (כמו באופטקס) — מסך, A4 ופלט
function _mkTick(P,p){let A=0;P.forEach((v,k)=>{const u=P[(k+1)%P.length];A+=v[0]*u[1]-u[0]*v[1];});const sg=A>0?1:-1,n=P.length,sn=_psSnap(P,p[0],p[1]),k=sn.p?sn.p[2]:0;
  const at=v=>Math.hypot(v[0]-p[0],v[1]-p[1])<.3,k1=(k+1)%n,a=at(P[k])?P[(k-1+n)%n]:P[k],b=at(P[k1])?P[(k1+1)%n]:P[k1],u=(q,w)=>{const l=Math.hypot(w[0]-q[0],w[1]-q[1])||1;return[(w[0]-q[0])/l,(w[1]-q[1])/l];};
  const d1=u(a,p),d2=u(p,b),dx=d1[0]+d2[0],dy=d1[1]+d2[1],l=Math.hypot(dx,dy)||1;return[p,[p[0]-sg*dy/l*5,p[1]+sg*dx/l*5]];}
function _mkMerge(iv){iv.sort((a,b)=>a[0]-b[0]);const o=[];iv.forEach(v=>{const l=o[o.length-1];if(l&&v[0]<=l[1]+1)l[1]=Math.max(l[1],v[1]);else o.push(v.slice());});return o;}
// רשת שמרנית: 3 קווי סריקה לכל שורה + קודקודים בשורה (קוצים דקים)
function _mkRas(P,R){
  const h=_psBB(P)[3],nr=Math.max(1,Math.ceil(h/R-1e-9)),rows=[];let cw=1;
  for(let j=0;j<nr;j++){const iv=[];
    [0.02,0.5,0.98].forEach(f=>{const y=Math.min(h-1e-6,(j+f)*R),xs=[];
      for(let i=0,k=P.length-1;i<P.length;k=i++){const[x1,y1]=P[k],[x2,y2]=P[i];if((y1>y)!==(y2>y))xs.push(x1+(y-y1)*(x2-x1)/(y2-y1));}
      xs.sort((a,b)=>a-b);for(let i=0;i+1<xs.length;i+=2){const c0=Math.floor(xs[i]/R);iv.push([c0,Math.max(c0,Math.ceil(xs[i+1]/R)-1)]);}});
    P.forEach(([x,y])=>{if(y>=j*R&&y<(j+1)*R){const c=Math.floor(x/R);iv.push([c,c]);}});
    const mr=_mkMerge(iv);mr.forEach(v=>{if(v[1]+1>cw)cw=v[1]+1;});rows.push(mr);}
  return{rows,cw};
}
function _mkDil(ra,g){if(!g)return ra.rows;const n=ra.rows.length,o=[];
  for(let j=-g;j<n+g;j++){const iv=[];for(let k=Math.max(0,j-g);k<=Math.min(n-1,j+g);k++)ra.rows[k].forEach(v=>iv.push([v[0]-g,v[1]+g]));o.push(_mkMerge(iv));}return o;}
const _mkLen=()=>_mk.items.reduce((L,it)=>{if(!it.on)return L;const s=_mkShape(it);return s?Math.max(L,it.ix*_mk.R+s.w):L;},0);
// רשת תפוסה: occ + ne (התא הפנוי הבא) + no (התא התפוס הבא) לכל שורה
function _mkGrid(list,C){
  const m=_mk,NR=m.NR;
  if(!C){let ext=0,ar=0,mw=0;list.forEach(it=>{const s=_mkShape(it);ext=Math.max(ext,it.ix+s.cw+s.g+1);});
    m.items.forEach(it=>{if(it.on)return;const s=_mkShape(it);ar+=m.base[it.p].ar;mw=Math.max(mw,s.cw,s.ch);});
    C=ext+Math.ceil((2.2*ar/m.W)/m.R)+mw*2+40;}
  C=Math.min(65000,Math.max(64,C));
  const G={C,NR,occ:new Uint8Array(NR*C),ne:new Uint16Array(NR*C),no:new Uint16Array(NR*C)};
  list.forEach(it=>_mkMark(G,it,true));for(let y=0;y<NR;y++)_mkRow(G,y);return G;
}
function _mkRow(G,y){const{C,occ,ne,no}=G,o=y*C;let e=C,q=C;for(let c=C-1;c>=0;c--){if(occ[o+c])q=c;else e=c;ne[o+c]=e;no[o+c]=q;}}
function _mkMark(G,it,noRow){const s=_mkShape(it),y0=it.iy-s.g;
  s.di.forEach((r,j)=>{const y=y0+j;if(y<0||y>=G.NR)return;const o=y*G.C;
    r.forEach(([c0,c1])=>{for(let c=Math.max(0,it.ix+c0);c<=Math.min(G.C-1,it.ix+c1);c++)G.occ[o+c]=1;});if(!noRow)_mkRow(G,y);});}
function _mkFits(G,s,x,y){if(x<0||y<0||y+s.ch>G.NR||x+s.cw>G.C)return false;
  for(let j=0;j<s.ch;j++){const o=(y+j)*G.C;for(const[c0,c1]of s.ra.rows[j]){if(G.no[o+x+c0]<=x+c1)return false;}}return true;}
// המיקום השמאלי ביותר (ואז העליון) לצורה; קפיצות לפי רצפי תאים תפוסים
function _mkFind(G,s,xMax,al){ // al(x) = התא הקרוב ≥x שעל הפס (44-stripes)
  const{C,NR,ne,no}=G,rows=s.ra.rows,ch=rows.length;let best=null;if(ch>NR)return null;
  for(let y=0;y+ch<=NR;y++){let x=0;
    for(let it=0;it<200000;it++){if(x+s.cw>C||x>xMax||(best&&x>=best[0]))break;let jump=-1;
      for(let j=0;j<ch&&jump<0;j++){const o=(y+j)*C;
        for(const[c0,c1]of rows[j]){const a=x+c0,b=Math.min(C-1,x+c1);if(a>=C){jump=C;break;}
          if(ne[o+a]!==a){jump=ne[o+a]-c0;break;}const q=no[o+a];if(q<=b){jump=ne[o+q]-c0;break;}}}
      if(jump<0){const n=al?al(x):x;if(n>x){x=n;continue;}best=[x,y];break;}x=Math.max(x+1,jump);}}
  return best;
}
function _mkPlace(G,it){const m=_mk;let best=null;
  for(let tries=0;tries<3&&!best;tries++){
    for(const r of(m.rot?[0,1]:[it.r||0]))for(const f of(m.mir?[0,1]:[0])){const v={r,f,t:0},s=_mkShape({...it,...v});if(!s)continue;const a=_spAl(it,s);if(a&&!a.ok&&tries<2&&m.rot)continue; // 🦓 כיוון הפוך לשאר הקבוצה
      const p=_mkFind(G,s,best?best.e-s.cw-1:1e9,a?.al);if(p&&(!best||p[0]+s.cw<best.e||(p[0]+s.cw===best.e&&p[1]<best.y)))best={x:p[0],y:p[1],e:p[0]+s.cw,v};}
    if(!best){if(G.C>=65000&&!_sp())break;G=_mkGrid(m.items.filter(i=>i.on),G.C*2);}}
  if(!best)return{G,ok:false};
  Object.assign(it,best.v,{ix:best.x,iy:best.y,on:1});_mkMark(G,it);return{G,ok:true};
}
function mkAuto(all){
  const m=_mk;if(!m)return;if(m.nest)mkNestStop();
  if(all&&m.items.some(i=>i.on)&&m.items.some(i=>i.on&&(i.t||i.man))&&!confirm('סידור מחדש יזיז גם חלקים שסידרת ידנית. להמשיך? · إعادة الترتيب ستحرّك القطع المرتّبة يدوياً. متابعة؟'))return;
  if(all)m.items.forEach(i=>{i.on=0;i.man=0;});m.clr=false;m.vl=0;
  const P=_stp(),todo=m.items.filter(i=>!i.on).sort((a,b)=>(P?_stGrp(a,P)-_stGrp(b,P):0)||m.base[b.p].ar-m.base[a.p].ar);if(!todo.length)return;
  const st=document.getElementById('mk-st');if(st)st.textContent='⏳ מסדר… · جاري الترتيب…';
  setTimeout(()=>{todo.forEach(i=>{i.on=0;});let G=_mkGrid(m.items.filter(i=>i.on)),fail=0; // on=0: לחיצה כפולה לא מניחה את החלקים פעמיים
    todo.forEach(it=>{const r=_mkPlace(G,it);G=r.G;if(!r.ok)fail++;});
    m.z=0;_mkSave();_mkDraw();_mkSide();
    if(fail)showToast('⚠ '+fail+' חלקים לא נכנסים ברוחב הבד · قطع لا تدخل في عرض القماش','var(--amber-txt)');},30);
}
// ➕ (22/12/2026, בקשת המשתמש) עוד עותק של החלק / של כל חלקי המידה — מעלה את הכמות (q.q, כמו בחלון הסריקה) ומניח במקום פנוי. d=-1 מוריד
function mkCopy(d,all){const m=_mk,it=m?.sel;if(!it)return;const sz=m.base[it.p].sz;if(all&&sz&&d<0){if(_mkSetsOf(sz)>1)mkSizeSet(sz,_mkSetsOf(sz)-1);else showToast('נשאר סט אחד — אפשר לשנות ל-0 בשורת הסטים · بقي طقم واحد','var(--amber-txt)');return;}
  const ps=_ps.pcs.filter(q=>all&&sz?m.base[q.id].sz===sz:q.id===it.p).filter(q=>d>0||(q.q||1)>1);
  if(!ps.length){showToast('נשאר עותק אחד — אפשר להעביר למגש · بقيت نسخة واحدة','var(--amber-txt)');return;}
  if(d<0)ps.forEach(q=>{ // _mkSync מוריד את האחרונים: קודם מה שבמגש; בחלק בודד — זה שנבחר
    const w=i=>!all&&i===it?2:i.on?0:1;m.items.filter(i=>i.p===q.id).sort((a,b)=>w(a)-w(b)||a.k-b.k).forEach((i,k)=>{i.k=k;});});
  const was=new Set(m.items);if(all&&sz)m.ss={...m.ss,[sz]:_mkSetsOf(sz)+1};else{ps.forEach(q=>{q.q=(q.q||1)+d;});m.qch=true;_psSave();}_mkSync();
  if(d>0){const nw=m.items.filter(i=>!was.has(i)).sort((a,b)=>m.base[b.p].ar-m.base[a.p].ar);let G=_mkGrid(m.items.filter(i=>i.on)),fail=0;
    nw.forEach(i=>{const src=i.p===it.p?it:m.items.find(x=>x.p===i.p&&x.on);if(src){i.r=src.r;i.f=src.f;}const o=_mkPlace(G,i);G=o.G;if(o.ok)i.man=1;else fail++;});if(!all&&nw[0]?.on)m.sel=nw[0];
    if(fail)showToast('⚠ '+fail+' חלקים לא נכנסים ברוחב הבד · قطع لا تدخل في عرض القماش','var(--amber-txt)');}
  _mkSave();_mkDraw();_mkSide();}
// 👕 כמה בגדים בשולחן = הכמות של סוג החלק שיש ממנו הכי מעט (FR×5, BK×5, SL×10 ⇒ 5) — למטר ליחידה בדף A4
function _mkGar(){const m=_mk,by={};m.items.forEach(i=>{const b=m.base[i.p],n=_mkType(b);by[n]=(by[n]||0)+1;});return Math.max(1,Math.min(...Object.values(by)));}
// 📥 שולחן ריק לסידור ידני. clr נשמר — פתיחה מחדש לא מסדרת לבד; vl — אורך התצוגה לא מתכווץ
function mkClear(){const m=_mk;if(!m||!m.items.some(i=>i.on))return;
  if(!confirm('להוריד את כל החלקים למגש ולהתחיל משולחן ריק? · إنزال كل القطع والبدء من طاولة فارغة؟'))return;
  m.vl=_mkLen()+300;m.items.forEach(i=>{i.on=0;i.man=0;i.t=0;});m.sel=null;m.clr=true;_mkSave();_mkDraw();_mkSide();}
function mkPlaceOne(p){const m=_mk,it=m.items.find(i=>i.p===p&&!i.on);if(!it)return;
  const r=_mkPlace(_mkGrid(m.items.filter(i=>i.on)),it);
  if(!r.ok)showToast('⚠ החלק לא נכנס ברוחב הבד · القطعة لا تدخل في عرض القماش','var(--amber-txt)');else{it.man=1;m.sel=it;}
  _mkSave();_mkDraw();_mkSide();}
// ⇤ כל חלק זז שמאלה עד שנוגע (לפי סדר הקצה השמאלי)
function mkPush(){const m=_mk,its=m.items.filter(i=>i.on).sort((a,b)=>a.ix-b.ix||a.iy-b.iy),G=_mkGrid([],_mkGrid(its).C),dn=[];
  its.forEach(it=>{const s=_mkShape(it);if(_mkFits(G,s,it.ix,it.iy)){const a=_spAl(it,s,dn),o=it.ix;let x=o;while(x>0&&_mkFits(G,s,x-1,it.iy))x--;if(a){x=a.al(x);while(x<o&&!_mkFits(G,s,x,it.iy))x=a.al(x+1);if(x>o)x=o;}it.ix=x;}_mkMark(G,it);dn.push(it);});
  _mkSave();_mkDraw();_mkSide();}
// התנגשויות: חלק שעולה על אחר (כולל המרווח) או יוצא מרוחב הבד
function _mkHit(A,B){const a=_mkShape(A),b=_mkShape(B),g=b.g;
  if(A.ix+a.cw<=B.ix-g||B.ix+b.cw+g<=A.ix||A.iy+a.ch<=B.iy-g||B.iy+b.ch+g<=A.iy)return false;
  for(let j=0;j<a.ch;j++){const k=A.iy+j-(B.iy-g);if(k<0||k>=b.di.length)continue;
    for(const[p0,p1]of a.ra.rows[j])for(const[q0,q1]of b.di[k])if(A.ix+p0<=B.ix+q1&&B.ix+q0<=A.ix+p1)return true;}
  return false;}
function _mkBad(){const m=_mk,on=m.items.filter(i=>i.on),bad=new Set();
  on.forEach(it=>{const s=_mkShape(it);if(it.ix<0||it.iy<0||it.iy+s.ch>m.NR)bad.add(it);});
  for(let i=0;i<on.length;i++)for(let j=i+1;j<on.length;j++)if(_mkHit(on[i],on[j])){bad.add(on[i]);bad.add(on[j]);}
  return bad;}
function renderMarker(){
  const w=document.getElementById('mk-wrap'),m=_mk;if(!w||!m)return;
  const inp='font-size:14px;padding:5px;border-radius:8px;border:1px solid var(--brd);background:var(--bg);color:var(--txt)',lbl='font-size:11px;color:var(--txt3);display:flex;flex-direction:column;gap:2px',b='class="btn" style="font-size:12px"';
  w.innerHTML='<div style="background:var(--card);border-radius:14px;padding:12px;max-width:1400px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.3);margin:auto">'
    +'<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px">'
    +'<div style="font-size:16px;font-weight:800;flex:1;min-width:180px">🧩 בניית שולחן · بناء الماركر · '+esc(_ps.style)+(_ps.size?' · '+esc(_ps.size):'')+'</div><button class="btn" aria-label="סגור · إغلاق" title="סגור · إغلاق" style="font-size:18px;padding:4px 14px" onclick="mkClose()">✕</button><span style="flex-basis:100%"></span>'
    +'<button '+b+' onclick="mkA4()">🖨 דף A4 · ورقة A4</button><button '+b+' onclick="mkHpgl()">🖨 פלוטר HPGL · للبلوتر</button><button '+b+' onclick="mkPdf()">📄 PDF 1:1</button><button '+b+' onclick="mkDxf()">💾 DXF</button>'
    +'</div>'
    +'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin-bottom:8px">'
    +'<label style="'+lbl+'">רוחב בד (ס"מ) · عرض القماش (سم)<input type="number" min="20" step="0.5" value="'+(m.W/10)+'" onchange="mkSet(\'W\',Math.max(200,(+this.value||150)*10))" style="'+inp+';width:80px"></label>'
    +'<label style="'+lbl+'">מרווח (מ"מ) · المسافة (مم)<input type="number" min="0" max="30" value="'+m.gap+'" onchange="mkSet(\'gap\',Math.max(0,Math.min(30,+this.value||0)))" style="'+inp+';width:64px"></label>'
    +'<label style="'+lbl+'">סטים (כל המידות) · أطقم (الكل)<input type="number" min="1" max="50" value="'+m.sets+'" onchange="mkSet(\'sets\',Math.max(1,Math.min(50,parseInt(this.value)||1)))" style="'+inp+';width:56px"></label>'
    +'<label style="font-size:12px;display:flex;align-items:center;gap:4px"><input type="checkbox"'+(m.rot?' checked':'')+' onchange="mkSet(\'rot\',this.checked)">סיבוב 180° · تدوير</label>'
    +'<label style="font-size:12px;display:flex;align-items:center;gap:4px"><input type="checkbox"'+(m.mir?' checked':'')+' onchange="mkSet(\'mir\',this.checked)">היפוך מראה · قلب</label>'
    +'<label style="'+lbl+'">🖨 רוחב נייר בפלוטר (ס"מ, 0=רחב) · عرض ورق البلوتر<input type="number" min="0" step="1" value="'+(_mkPl().pw||0)+'" onchange="mkPlSet(\'pw\',Math.max(0,+this.value||0))" style="'+inp+';width:70px"></label>'
    +'<label style="'+lbl+'">חפיפה (ס"מ) · تداخل<input type="number" min="0" max="10" step="0.5" value="'+(_mkPl().ov/10)+'" onchange="mkPlSet(\'ov\',Math.max(0,Math.min(100,(+this.value||0)*10)))" style="'+inp+';width:56px"></label>'
    +'<span style="flex:1"></span><button id="mk-un" title="Ctrl+Z" '+b+' onclick="mkUndo(-1)">↶ בטל · تراجع</button><button id="mk-re" title="Ctrl+Y" '+b+' onclick="mkUndo(1)">↷ שחזר · إعادة</button>'
    +'<span id="mk-ng" style="display:inline-flex;gap:4px;align-items:center"><button class="btn primary" style="font-size:12px" onclick="mkNest()">🔁 סידור משופר · ترتيب محسّن</button><select id="mk-nt" style="'+inp+';font-size:12px">'+[1,3,10,30].map(v=>'<option value="'+v+'"'+(v===(+localStorage.getItem('txops_mk_nt')||1)?' selected':'')+'>'+v+' דק\' · د</option>').join('')+'</select></span>'
    +'<button '+b+' onclick="mkSpOpen()">🦓 פסים · خطوط</button><button '+b+' onclick="mkStOpen()">📐 מדרגות מההזמנה · درجات من الطلبية</button><button '+b+' onclick="mkAuto(true)">⚙ סידור מהיר · ترتيب سريع</button>'
    +'<button '+b+' onclick="mkAuto(false)">➕ מלא את השאר · املأ الباقي</button><button '+b+' onclick="mkPush()">⇤ דחוף שמאלה · ادفع يساراً</button>'
    +'<button '+b+' onclick="mkClear()">📥 הכל למגש · الكل للصينية</button>'
    +'<button '+b+' onclick="mkGAdd(\'x\')">┃ קו לרוחב · خط عرضي</button><button '+b+' onclick="mkGAdd(\'y\')">━ קו לאורך · خط طولي</button>'
    +'<button '+b+' onclick="mkZoom(1/1.4)">−</button><button '+b+' onclick="mkZoom(0)">⤢</button><button '+b+' onclick="mkZoom(1.4)">+</button></div>'+_spPanel(inp)+_stPanel(inp)+_mkSzRow(inp)+'<div id="mk-spt"></div><div id="mk-stt"></div>'
    +(_plOld(_ps.pcs)?'<div style="font-size:14px;font-weight:700;padding:8px;margin-bottom:8px;border-radius:8px;background:var(--amber-bg);color:var(--amber-txt)">⚠ '+PL_OLD+' <button class="btn" style="font-size:12px" onclick="mkClose()">חזור לחלקים · رجوع للقطع</button></div>':'')
    +'<div id="mk-nb" style="display:none;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px"></div>'
    +'<div id="mk-st" style="font-size:14px;font-weight:700;margin-bottom:6px"></div><div id="mk-sel" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;min-height:32px;margin-bottom:6px"></div>'
    +'<div id="mk-box" style="overflow:auto;border:1px solid var(--brd);border-radius:8px;background:#ddd;max-height:70vh" dir="ltr">'
    +'<canvas id="mk-cv" onpointerdown="_mkDown(event)" onpointermove="_mkMove(event)" onpointerup="_mkUp(event)" onpointercancel="_mkUp(event)" onmousedown="_mkBtn(event)" oncontextmenu="return false" onwheel="_mkWheel(event)" style="display:block;touch-action:none;cursor:grab"></canvas></div>'
    +'<div style="font-size:12px;color:var(--txt3);margin:6px 0">גוררים חלק כדי להזיז אותו · כיוון החוט לאורך השולחן · אדום = עולה על חלק אחר או יוצא מהבד. · اسحب القطعة لتحريكها · الأحمر = تداخل أو خارج القماش.<br>'
    +'🖱 כפתור ימני על חלק = סיבוב 180° · גלגלת = הגדלה/הקטנה · גלגלת תוך כדי גרירת חלק = הטיה 1° · Shift+גלגלת או כפתור אמצעי = הזזת התצוגה · כפתור ימני על קו = מחיקה.<br>'
    +'الزر الأيمن على قطعة = تدوير 180° · العجلة = تكبير/تصغير · العجلة أثناء سحب قطعة = إمالة 1° · Shift+العجلة أو الزر الأوسط = تحريك العرض · الزر الأيمن على خط = حذف.</div>'
    +'<div id="mk-tray"></div></div>';
  _mkDraw();_mkSide();_mkHBtn();_mkNestBar();
}
function mkSet(k,v){const m=_mk;if(!m)return;_mkNestKill();const R0=m.R;if(k==='sets'){_mkOrdK(_ps.pcs);m.ss={};}m[k]=v;
  if(k==='W'||k==='gap'){const its=m.items.map(i=>[i,i.ix*R0,i.iy*R0]);_mkSetR();its.forEach(([i,x,y])=>{i.ix=Math.round(x/m.R);i.iy=Math.round(y/m.R);});}
  if(k==='sets')_mkSync();if(k==='mir'&&!v)m.items.forEach(i=>{i.f=0;});m.cache={};
  _mkSave();renderMarker();}
const _mkLv=()=>Math.max(_mkLen()+300,1000,_mk.vl||0,..._mk.gd.map(g=>g.a==='x'?g.v+100:0));
// תקרת זום לפי שטח ה-canvas (40M פיקסלים) — מעבר לזה הדפדפן מציג לבן
const _mkZMax=()=>Math.min(8,Math.sqrt(40e6/(_mkLv()*_mk.W))/(window.devicePixelRatio||1));
function mkZoom(f){const m=_mk;if(!m)return;m.z=f?Math.max(0.05,Math.min(_mkZMax(),m.z*f)):0;_mkDraw();}
// ── קווי עזר ──
function mkGAdd(a){const m=_mk,bx=document.getElementById('mk-box');if(!m)return;
  const v=a==='x'?Math.min(_mkLv()-50,(bx.scrollLeft+bx.clientWidth/2)/m.z):Math.min(m.W-10,(bx.scrollTop+Math.min(bx.clientHeight,m.W*m.z)/2)/m.z),g={a,v:Math.round(v)};
  while(m.gd.some(o=>o.a===a&&Math.abs(o.v-g.v)<20))g.v+=30;if(a==='y')g.v=Math.min(m.W,g.v);
  m.gd.push(g);m.sel=null;m.gs=g;_mkSave();_mkDraw();_mkSide();}
function mkGDel(){const m=_mk;if(!m?.gs)return;m.gd=m.gd.filter(g=>g!==m.gs);m.gs=null;_mkSave();_mkDraw();_mkSide();}
function mkGClear(){const m=_mk;m.gd=[];m.gs=null;_mkSave();_mkDraw();_mkSide();}
function mkGSet(v){const m=_mk,g=m?.gs;if(!g||!(v>=0))return;g.v=Math.min(g.a==='y'?m.W:60000,Math.round(v*10));_mkSave();_mkDraw();_mkSide();}
const _mkGHit=(mx,my,px)=>{const m=_mk;let b=null,bd=px/m.z;m.gd.forEach(g=>{const d=Math.abs((g.a==='x'?mx:my)-g.v);if(d<=bd){bd=d;b=g;}});return b;};
// הצמדת חלק לקו: הקצה הקרוב (שמאל/ימין לקו לרוחב, עליון/תחתון לקו לאורך) עד 10 מ"מ או 8 פיקסלים
function _mkGSnap(s,x,y){const m=_mk,o={x,y,gx:null,gy:null};let dx=Math.max(10,8/m.z),dy=dx;
  m.gd.forEach(g=>{const p=g.a==='x'?x:y,l=g.a==='x'?s.w:s.h;[g.v,g.v-l].forEach(t=>{const d=Math.abs(p-t);if(t<-0.5)return;
    if(g.a==='x'){if(d<dx){dx=d;o.x=t;o.gx=g;}}else if(d<dy){dy=d;o.y=t;o.gy=g;}});});return o;}
function _mkSide(){
  const m=_mk;if(!m)return;const L=_mkLen(),on=m.items.filter(i=>i.on),bad=_mkBad(),ar=on.reduce((t,i)=>t+m.base[i.p].ar,0),off=m.items.length-on.length;
  const st=document.getElementById('mk-st');
  if(st)st.innerHTML='אורך · الطول: <b dir="ltr">'+(L/1000).toFixed(3)+' m</b> · ניצול · الاستغلال: <b>'+(L?(ar/(L*m.W)*100).toFixed(1):0)+'%</b> · '+on.length+'/'+m.items.length+' חלקים · قطع'
    +(off?' · <span style="color:var(--amber-txt)">'+off+' לא הונחו · لم توضع</span>':'')+(bad.size?' · <span style="color:#c0392b">⚠ '+bad.size+' באדום · بالأحمر</span>':'')
    +(_mkStrips().length>1?' · <span style="color:#0060df">🖨 '+_mkStrips().length+' פסים בפלוטר · أجزاء</span>':'');
  const se=document.getElementById('mk-sel'),it=m.sel,gs=m.gs,b='class="btn" style="font-size:12px"';
  if(se)se.innerHTML=it?'<b style="font-size:13px">'+esc(m.base[it.p]?.n||'')+'</b>'
    +'<button '+b+' onclick="mkTr(\'r\')">↻ 180°</button>'+(m.mir?'<button '+b+' onclick="mkTr(\'f\')">⇋ מראה · قلب</button>':'')
    +'<button '+b+' onclick="mkTr(\'t\',-1)">⤺ 1°</button><button '+b+' onclick="mkTr(\'t\',1)">⤻ 1°</button>'+(it.t?'<span style="font-size:12px" dir="ltr">'+it.t+'°</span>':'')
    +'<button '+b+' onclick="mkTr(\'off\')">📥 למגש · للصينية</button>'
    +'<button '+b+' onclick="mkCopy(1)">➕ עוד עותק · نسخة أخرى</button><button '+b+' onclick="mkCopy(-1)">➖ הורד עותק · إزالة نسخة</button>'
    +(m.base[it.p]?.sz?'<button '+b+' onclick="mkCopy(1,true)">➕ כל מידה '+esc(m.base[it.p].sz)+' · كل المقاس</button><button '+b+' onclick="mkCopy(-1,true)">➖ מידה '+esc(m.base[it.p].sz)+'</button>':'')
    :gs?'<b style="font-size:13px">'+(gs.a==='x'?'┃ קו לרוחב · خط عرضي':'━ קו לאורך · خط طولي')+'</b><label style="font-size:12px;display:flex;align-items:center;gap:4px"><input type="number" min="0" step="0.5" value="'+(gs.v/10)+'" onchange="mkGSet(+this.value)" style="width:80px;font-size:14px;padding:4px"> ס"מ · سم</label>'
      +'<button '+b+' onclick="mkGDel()">🗑 מחק קו · حذف</button>'+(m.gd.length>1?'<button '+b+' onclick="mkGClear()">🗑 כל הקווים · كل الخطوط</button>':'')
    :'<span style="font-size:12px;color:var(--txt3)">בחר חלק בשולחן לפעולות · اختر قطعة للتحكم بها</span>';
  const pt=document.getElementById('mk-spt');if(pt)pt.innerHTML=_spHtml();
  const sx=document.getElementById('mk-stt');if(sx)sx.innerHTML=_stTable();
  const tr=document.getElementById('mk-tray');if(!tr)return;
  const cnt={};m.items.forEach(i=>{if(!i.on)cnt[i.p]=(cnt[i.p]||0)+1;});
  tr.innerHTML=(Object.keys(cnt).length?'<div style="font-size:13px;font-weight:700;margin-bottom:4px">📥 לא הונחו — לחץ להנחה · لم توضع — اضغط لوضعها</div><div style="display:flex;gap:6px;flex-wrap:wrap">'
    +Object.keys(cnt).sort((a,b)=>_mkSzCmp(m.base[a].sz,m.base[b].sz)||m.base[a].i-m.base[b].i).map(p=>{const bs=m.base[p],[,w,,h]=_psBB(bs.pts);
      return '<button class="btn" style="display:flex;align-items:center;gap:6px;font-size:12px" onclick="mkPlaceOne(\''+p+'\')"><svg viewBox="-2 -2 '+(w+4)+' '+(h+4)+'" style="width:44px;height:30px;background:#fff;border-radius:4px"><polygon points="'+bs.pts.map(v=>v[0].toFixed(1)+','+v[1].toFixed(1)).join(' ')+'" fill="'+bs.col+'" stroke="#333" stroke-width="'+Math.max(w,h)/60+'"/></svg>'+esc(bs.n)+' ×'+cnt[p]+'</button>';}).join('')+'</div>':'')+_mkCntHtml();
}
function mkTr(k,d){const m=_mk,it=m?.sel;if(!it)return;
  if(k==='off'){it.on=0;m.sel=null;}
  else{if(k==='r')it.r=it.r?0:1;else if(k==='f')it.f=it.f?0:1;else it.t=Math.max(-3,Math.min(3,(it.t||0)+d));it.man=1;
    const s=_mkShape(it);it.iy=Math.max(0,Math.min(it.iy,m.NR-s.ch));}
  _mkSave();_mkDraw();_mkSide();}
function _mkPt(e){const r=e.currentTarget.getBoundingClientRect();return[(e.clientX-r.left)/_mk.z,(e.clientY-r.top)/_mk.z];}
const _mkAt=(mx,my)=>{const R=_mk.R;return _mk.items.slice().reverse().find(it=>it.on&&_psIn(_mkShape(it).pts,mx-it.ix*R,my-it.iy*R));};
function _mkDown(e){const m=_mk;if(!m||e.button===2)return;const[mx,my]=_mkPt(e),R=m.R,c=e.currentTarget,mid=e.button===1||!!m.nest; // בזמן סידור משופר — רק הזזת התצוגה
  const g=mid?null:_mkGHit(mx,my,e.pointerType==='mouse'?5:12),hit=mid||g?null:_mkAt(mx,my);
  try{c.setPointerCapture(e.pointerId);}catch(er){}
  if(g){m.sel=null;m.gs=g;m.gdr=g;c.style.cursor='move';}
  else if(hit){m.sel=hit;m.gs=null;m.drag={it:hit,dx:mx-hit.ix*R,dy:my-hit.iy*R,x:hit.ix*R,y:hit.iy*R,cx:e.clientX,cy:e.clientY,mv:false};c.style.cursor='grabbing';}
  else{if(!mid){m.sel=null;m.gs=null;}const bx=document.getElementById('mk-box');m.pan={x:e.clientX,y:e.clientY,sl:bx.scrollLeft,st:bx.scrollTop};c.style.cursor='grabbing';}
  _mkDraw();_mkSide();}
function _mkMove(e){const m=_mk;if(!m)return;
  if(m.gdr){const[mx,my]=_mkPt(e);m.gdr.v=Math.round(m.gdr.a==='x'?mx:my);_mkDraw();}
  else if(m.drag){const d=m.drag;if(!d.mv&&Math.hypot(e.clientX-d.cx,e.clientY-d.cy)<3)return;d.mv=true;const[mx,my]=_mkPt(e);d.x=mx-d.dx;d.y=my-d.dy;_mkDraw();}
  else if(m.pan){const bx=document.getElementById('mk-box');bx.scrollLeft=m.pan.sl-(e.clientX-m.pan.x);bx.scrollTop=m.pan.st-(e.clientY-m.pan.y);}
  else if(e.pointerType==='mouse'){const[mx,my]=_mkPt(e),g=_mkGHit(mx,my,5);e.currentTarget.style.cursor=g?(g.a==='x'?'ew-resize':'ns-resize'):'grab';}}
// 🖱 ימני: על חלק (גם תוך כדי גרירה) = 180° · על קו = מחיקה. mousedown ולא pointerdown — לחיצה שנייה בזמן גרירה לא שולחת pointerdown
function _mkBtn(e){const m=_mk;if(!m)return;if(e.button===1){e.preventDefault();return;}if(e.button!==2)return;e.preventDefault();if(m.gdr||m.pan||m.nest)return;
  const[mx,my]=_mkPt(e),g=m.drag?null:_mkGHit(mx,my,5);if(g){m.sel=null;m.gs=g;mkGDel();return;}
  const it=m.drag?.it||_mkAt(mx,my);if(!it)return;m.sel=it;m.gs=null;mkTr('r');
  if(!m.rot)showToast('↻ סובב 180° — "סיבוב 180°" כבוי בהזמנה הזאת, לבדוק שהבד לא כיווני · تم التدوير — تأكد أن القماش بلا اتجاه','var(--amber-txt)');}
let _mkWA=0;
function _mkWheel(e){const m=_mk;if(!m)return;e.preventDefault();const k=e.deltaMode===1?33:e.deltaMode===2?400:1,dy=(e.deltaY||e.deltaX)*k,bx=document.getElementById('mk-box');
  if(m.drag){_mkWA+=dy;if(Math.abs(_mkWA)>=50){const s=_mkWA>0?1:-1;_mkWA=0;mkTr('t',s);}return;}
  if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)){bx.scrollLeft+=dy;return;}
  const[mx,my]=_mkPt(e),q=bx.getBoundingClientRect(),z=Math.max(0.05,Math.min(_mkZMax(),m.z*Math.exp(-Math.max(-150,Math.min(150,dy))*0.0018)));if(z===m.z)return;
  m.z=z;_mkDraw();bx.scrollLeft=mx*z-(e.clientX-q.left);bx.scrollTop=my*z-(e.clientY-q.top);}
// שחרור: לתא הקרוב, בתוך רוחב הבד; ליד קו עזר — נצמד אליו; אחרת, אם פנוי — שמאלה ולמעלה עד 10 מ"מ. לחיצה בלי תזוזה רק בוחרת
function _mkUp(e){const m=_mk;if(!m)return;m.pan=null;e.currentTarget.style.cursor='grab';
  if(m.gdr){const g=m.gdr;m.gdr=null;if(g.v<-5||(g.a==='y'&&g.v>m.W+5))mkGDel();else{g.v=Math.max(0,g.v);_mkSave();_mkDraw();_mkSide();}return;}
  const d=m.drag;if(!d)return;m.drag=null;if(!d.mv){_mkDraw();_mkSide();return;}
  const it=d.it,s=_mkShape(it),R=m.R,put=(x,y)=>[Math.max(0,Math.round(x/R)),Math.max(0,Math.min(Math.round(y/R),m.NR-s.ch))];it.man=1;
  const G=_mkGrid(m.items.filter(i=>i.on&&i!==it)),S=Math.ceil(10/R),q=_mkGSnap(s,d.x,d.y),a=put(q.x,q.y),b=put(d.x,d.y);let gx=q.gx,gy=q.gy;
  if((gx||gy)&&!_mkFits(G,s,a[0],a[1])&&_mkFits(G,s,b[0],b[1])){[it.ix,it.iy]=b;gx=gy=null;}else[it.ix,it.iy]=a;
  const sa=gx?null:_spAl(it,s);if(sa){let bx=null;for(let x=sa.al(Math.max(0,it.ix-Math.ceil(m.sp.F/R)*2)),n=0;n<6;n++,x=sa.al(x+Math.ceil(m.sp.F/R/2)))if(_mkFits(G,s,x,it.iy)&&(bx==null||Math.abs(x-it.ix)<Math.abs(bx-it.ix)))bx=x;if(bx!=null)it.ix=bx;} // 🦓 קופץ לפס הקרוב
  else if(_mkFits(G,s,it.ix,it.iy)){if(!gx)for(let n=0;n<S&&it.ix>0&&_mkFits(G,s,it.ix-1,it.iy);n++)it.ix--;if(!gy)for(let n=0;n<S&&it.iy>0&&_mkFits(G,s,it.ix,it.iy-1);n++)it.iy--;}
  _mkSave();_mkDraw();_mkSide();}
function _mkDraw(){
  const c=document.getElementById('mk-cv'),m=_mk;if(!c||!m)return;const R=m.R,L=_mkLen(),Lv=_mkLv(),bx=document.getElementById('mk-box');
  if(!m.z)m.z=Math.max(0.05,Math.min(((bx?.clientWidth||800)-20)/Lv,(window.innerHeight*.7-20)/m.W));const z=m.z,dpr=window.devicePixelRatio||1;
  c.style.width=Math.round(Lv*z)+'px';c.style.height=Math.round(m.W*z)+'px';c.width=Math.round(Lv*z*dpr);c.height=Math.round(m.W*z*dpr);
  const x=c.getContext('2d');x.setTransform(z*dpr,0,0,z*dpr,0,0);x.fillStyle='#f6f1e4';x.fillRect(0,0,Lv,m.W);
  x.strokeStyle='#bbb';x.lineWidth=1/z;x.fillStyle='#888';x.font=(11/z)+'px Arial';
  for(let t=100;t<Lv;t+=100){x.beginPath();x.moveTo(t,0);x.lineTo(t,t%500?6/z:12/z);x.stroke();if(!(t%500))x.fillText((t/1000)+'m',t+2/z,22/z);}
  x.strokeStyle='#c0392b';x.lineWidth=2/z;x.beginPath();x.moveTo(L,0);x.lineTo(L,m.W);x.stroke();
  const bad=m.drag||m.gdr?new Set():_mkBad(),sn=m.drag?.mv?_mkGSnap(_mkShape(m.drag.it),m.drag.x,m.drag.y):null;
  m.items.forEach(it=>{if(!it.on)return;const s=_mkShape(it),d=m.drag?.it===it?m.drag:null,ox=d&&sn?sn.x:it.ix*R,oy=d&&sn?sn.y:it.iy*R,b=m.base[it.p],sel=it===m.sel;
    x.beginPath();s.pts.forEach((v,k)=>k?x.lineTo(ox+v[0],oy+v[1]):x.moveTo(ox+v[0],oy+v[1]));x.closePath();
    x.fillStyle=bad.has(it)?'rgba(231,76,60,.75)':b.col+(d?'aa':'');x.fill();
    x.strokeStyle=sel?'#0060df':'#333';x.lineWidth=(sel?2.5:1)/z;x.stroke();
    x.strokeStyle='#1d3557';x.lineWidth=1/z;x.beginPath();x.moveTo(ox+s.gr[0][0],oy+s.gr[0][1]);x.lineTo(ox+s.gr[1][0],oy+s.gr[1][1]);x.stroke();
    x.strokeStyle='#c00';x.lineWidth=2.5/z;s.nt.forEach(([a,b])=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,k=Math.max(1,Math.min(30,10/z)/l);x.beginPath();x.moveTo(ox+a[0],oy+a[1]);x.lineTo(ox+a[0]+(b[0]-a[0])*k,oy+a[1]+(b[1]-a[1])*k);x.stroke();}); // פיק: לפחות 10 פיקסלים על המסך (בפלוטר 5 מ"מ)
    const fs=Math.max(10/z,Math.min(s.w/6,s.h/3,40));x.font='bold '+fs+'px Arial';x.textAlign='center';x.textBaseline='middle';x.fillStyle='#111';
    x.fillText(b.n+(it.t?' '+it.t+'°':''),ox+s.w/2,oy+s.h/2);x.textAlign='start';x.textBaseline='alphabetic';});
  _spDraw(x,z,Lv);
  if(!m.drag)_stMarks().forEach((g,i)=>{x.strokeStyle=x.fillStyle='#0b7a3e';x.lineWidth=2.5/z;x.beginPath();x.moveTo(g.x,0);x.lineTo(g.x,m.W);x.stroke();x.font='bold '+(13/z)+'px Arial';x.textAlign='right';x.fillText((g.x/1000).toFixed(2)+'m · '+g.t+' · ×'+g.n,g.x-4/z,m.W-(8+i*16)/z);x.textAlign='start';}); // 📐 סוף מדרגה
  m.gd.forEach(g=>{const on=g===m.gs||g===sn?.gx||g===sn?.gy;x.strokeStyle=x.fillStyle=on?'#e8590c':'#7048e8';x.lineWidth=(on?2.5:1.5)/z;x.setLineDash([8/z,5/z]);x.beginPath();
    if(g.a==='x'){x.moveTo(g.v,0);x.lineTo(g.v,m.W);}else{x.moveTo(0,g.v);x.lineTo(Lv,g.v);}x.stroke();x.setLineDash([]);
    x.font='bold '+(12/z)+'px Arial';const t=(g.v/10).toFixed(1)+' cm',sl=(bx?.scrollLeft||0)/z;if(g.a==='x')x.fillText(t,g.v+4/z,36/z);else x.fillText(t,sl+4/z,g.v+(g.v>20/z?-4/z:14/z));});
}
// ── פלט ──
const _mkAsc=s=>String(s||'').normalize('NFKD').replace(/[^\x20-\x7e]/g,'').trim();
const _mkName=()=>(_mkAsc(_ps.style)||'MARKER').replace(/[^\w-]/g,'_')+(_mkAsc(_ps.size)?'_'+_mkAsc(_ps.size):'')+'_marker';
// כל החלקים במ"מ (y למטה) — משותף ל-HPGL/PDF/DXF
function _mkOut(){const m=_mk,R=m.R;if(_mkBad().size&&!confirm('יש חלקים באדום (חפיפה או מחוץ לבד). להמשיך בכל זאת? · توجد قطع بالأحمر. متابعة؟'))return null;
  const on=m.items.filter(i=>i.on),mw=_mkCount().w;if(!on.length){showToast('אין חלקים בשולחן · لا توجد قطع','var(--amber-txt)');return null;}
  if(_plOld(_ps.pcs))mw.push(PL_OLD);
  _spChk().rows.filter(r=>r.er).forEach(r=>mw.push('🦓 '+_spTx(r)));
  if((on.length<m.items.length||mw.length)&&!confirm((on.length<m.items.length?'⚠ הונחו '+on.length+' חלקים מתוך '+m.items.length+' · وُضعت '+on.length+' من '+m.items.length+'\n':'')+(mw.length?'⚠ '+mw.join('\n⚠ ')+'\n':'')+'להמשיך בכל זאת? · متابعة؟'))return null;
  return on.map((it,i)=>{const s=_mkShape(it),ox=it.ix*R,oy=it.iy*R,T=v=>[ox+v[0],oy+v[1]],P=s.pts.map(T);
    const nt=s.nt.map(t=>t.map(T));
    return{P,nt,gr:s.gr.map(T),c:[ox+s.w/2,oy+s.h/2],n:_mkAsc(m.base[it.p].n)||('P'+(i+1))};});}
// 🖨 פלוטר (20/12/2026): רוחב נייר (ס"מ, 0 = רחב מספיק) + חפיפה — נשמר במכשיר (txops_plotter). בד רחב מהנייר ⇒ פסים לאורך השולחן, כל פס קובץ HPGL / עמוד PDF משלו, עם קו חיבור וסימני ✕ כל 50 ס"מ באזור החפיפה.
const _mkPl=()=>{let p=null;try{p=JSON.parse(localStorage.getItem('txops_plotter')||'null');}catch(e){}return{pw:p?.pw||0,ov:p?.ov??20};};
function mkPlSet(k,v){const p=_mkPl();p[k]=v;try{localStorage.setItem('txops_plotter',JSON.stringify(p));}catch(e){}_mkSide();}
function _mkStrips(){const m=_mk,p=_mkPl(),U=p.pw?p.pw*10-20:0;if(!U||U>=m.W)return[[0,m.W]];const ov=Math.min(p.ov||0,U/3),n=Math.ceil((m.W-ov)/(U-ov)),s=[];
  for(let k=0;k<n;k++){const a=k*(U-ov);s.push([a,Math.min(m.W,a+U)]);}return s;}
function _mkGeom(o){const m=_mk,L=_mkLen(),ln=[[[0,0],[0,m.W]],[[L,0],[L,m.W]]],tx=[];
  o.forEach(q=>{ln.push(q.P.concat([q.P[0]]));q.nt.forEach(s=>ln.push(s));const[a,b]=q.gr,an=Math.atan2(b[1]-a[1],b[0]-a[0]);ln.push([a,b]);
    [[b,an],[a,an+Math.PI]].forEach(([p,t])=>ln.push([[p[0]-8*Math.cos(t-.4),p[1]-8*Math.sin(t-.4)],p,[p[0]-8*Math.cos(t+.4),p[1]-8*Math.sin(t+.4)]]));
    tx.push({x:q.c[0]-q.n.length*3,y:q.c[1]+3,s:q.n});});
  _spTick(L).forEach(v=>ln.push(v));
  _stMarks().forEach((g,i)=>{for(let y=0;y<m.W;y+=60)ln.push([[g.x,y],[g.x,Math.min(m.W,y+35)]]);const s='STEP '+(g.x/1000).toFixed(2)+'m '+g.t.replace(/×/g,'x')+' LAYERS '+g.n;tx.push({x:Math.max(5,g.x-s.length*6-5),y:m.W-10-i*12,s});}); // קו מקווקו — לא קו חיתוך
  return{ln,tx,L};}
// חיתוך קו שבור לפס y∈[a,b]
function _mkClip(pl,a,b){const out=[];let cur=null;
  for(let i=0;i+1<pl.length;i++){const p=pl[i],q=pl[i+1],dy=q[1]-p[1];let t0=0,t1=1;
    if(Math.abs(dy)<1e-9){if(p[1]<a||p[1]>b){cur=null;continue;}}
    else{let ta=(a-p[1])/dy,tb=(b-p[1])/dy;if(ta>tb)[ta,tb]=[tb,ta];t0=Math.max(0,ta);t1=Math.min(1,tb);if(t0>t1){cur=null;continue;}}
    const P=t=>[p[0]+(q[0]-p[0])*t,p[1]+dy*t];if(cur&&t0===0)cur.push(P(t1));else{cur=[P(t0),P(t1)];out.push(cur);}if(t1<1)cur=null;}
  return out;}
// פס ⇒ קווים + טקסטים בקואורדינטות הפס (y מ-a), כולל קווי החיבור לפסים השכנים
function _mkStripGeo(g,st,k){const m=_mk,[a,b]=st[k],n=st.length,ln=[],tx=[];
  g.ln.forEach(pl=>_mkClip(pl,a,b).forEach(c=>ln.push(c)));
  const join=y=>{ln.push([[0,y],[g.L,y]]);for(let x=0;x<=g.L;x+=500)ln.push([[x-6,y-6],[x+6,y+6]],[[x-6,y+6],[x+6,y-6]]);};
  if(k>0)join(st[k-1][1]);if(k<n-1)join(st[k+1][0]);
  g.tx.forEach(t=>{if(t.y>=a&&t.y<=b)tx.push(t);});
  const hd=_mkAsc(_ps.style)+' '+_mkAsc(_ps.size)+'  L='+(g.L/1000).toFixed(3)+'m  W='+(m.W/10)+'cm'+(_sp()?'  STRIPE '+m.sp.F/10+'cm':'')+(n>1?'  PART '+(k+1)+'/'+n:'');
  tx.push({x:10,y:Math.min(b,a+15),s:hd});
  return{ln,tx,a,b};}
function mkHpgl(){const m=_mk,o=_mkOut();if(!o)return;const g=_mkGeom(o),st=_mkStrips(),U=v=>Math.round(v*40);
  st.forEach((s,k)=>{const sg=_mkStripGeo(g,st,k),XY=(x,y)=>U(x)+','+U(sg.b-y),h=['PU;','SP2;','LT;'];
    sg.ln.forEach(pl=>{h.push('PU'+XY(...pl[0])+';');pl.slice(1).forEach(v=>h.push('PD'+XY(...v)+';'));});
    h.push('SP3;','SI0.25,0.35;','DI1,0;');sg.tx.forEach(t=>h.push('PU'+XY(t.x,t.y)+';','LB'+t.s+'\x03'));h.push('PU;','SP0;','PG;');
    setTimeout(()=>_dlFile(new Blob([h.join('\r\n')+'\r\n'],{type:'application/octet-stream'}),_mkName()+(st.length>1?'_'+(k+1)+'of'+st.length:'')+'.hpg'),k*700);});
  showToast(st.length>1?'✅ HPGL · '+st.length+' חלקים לפלוטר — חפיפה '+(_mkPl().ov/10)+' ס"מ · '+st.length+' أجزاء للبلوتر':'✅ HPGL');}
// PDF וקטורי בגודל אמיתי (בלי ספרייה): עמוד לכל פס; עמוד ארוך מ-~5 מ' ⇒ UserUnit
function mkPdf(){const m=_mk,o=_mkOut();if(!o)return;const g=_mkGeom(o),st=_mkStrips(),M=10,pt=v=>v*72/25.4,pe=t=>t.replace(/[\\()]/g,'\\$&'),ob=[],kids=[];
  ob.push('<< /Type /Catalog /Pages 2 0 R >>',null,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  st.forEach((s,k)=>{const sg=_mkStripGeo(g,st,k),Wm=g.L+2*M,Hm=sg.b-sg.a+2*M,u=Math.max(1,Math.ceil(pt(Math.max(Wm,Hm))/14000)),P=v=>(pt(v)/u).toFixed(2),XY=(x,y)=>P(M+x)+' '+P(M+sg.b-y);
    const c=[(0.4/u).toFixed(3)+' w'];sg.ln.forEach(pl=>c.push(pl.map((v,i)=>XY(...v)+(i?' l':' m')).join(' ')+' S'));
    sg.tx.forEach(t=>c.push('BT /F1 '+(pt(5)/u).toFixed(2)+' Tf '+XY(t.x,t.y)+' Td ('+pe(t.s)+') Tj ET'));const cs=c.join('\n'),pi=ob.length+1;
    ob.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+P(Wm)+' '+P(Hm)+']'+(u>1?' /UserUnit '+u:'')+' /Contents '+(pi+1)+' 0 R /Resources << /Font << /F1 3 0 R >> >> >>','<< /Length '+cs.length+' >>\nstream\n'+cs+'\nendstream');kids.push(pi+' 0 R');});
  ob[1]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+kids.length+' >>';
  let pdf='%PDF-1.6\n';const off=[];ob.forEach((b,i)=>{off.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+b+'\nendobj\n';});
  const xr=pdf.length;pdf+='xref\n0 '+(ob.length+1)+'\n0000000000 65535 f \n'+off.map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(ob.length+1)+' /Root 1 0 R >>\nstartxref\n'+xr+'\n%%EOF\n';
  _dlFile(new Blob([pdf],{type:'application/pdf'}),_mkName()+'.pdf');showToast('✅ PDF 1:1'+(st.length>1?' · '+st.length+' עמודים · صفحات':'')+' · הדפס ב-100% · اطبع بالحجم الفعلي');}
function mkDxf(){const m=_mk,o=_mkOut();if(!o)return;const L=_mkLen(),D=[],g=(c,v)=>D.push(String(c),typeof v==='number'?String(Math.round(v*1000)/1000):String(v)),Y=y=>m.W-y;
  const ln=(l,a,b)=>{g(0,'LINE');g(8,l);g(10,a[0]);g(20,Y(a[1]));g(30,0);g(11,b[0]);g(21,Y(b[1]));g(31,0);};
  g(0,'SECTION');g(2,'HEADER');g(9,'$ACADVER');g(1,'AC1009');g(9,'$INSUNITS');g(70,4);g(0,'ENDSEC');g(0,'SECTION');g(2,'ENTITIES');
  [[[0,0],[L,0]],[[L,0],[L,m.W]],[[L,m.W],[0,m.W]],[[0,m.W],[0,0]]].forEach(([a,b])=>ln(0,a,b));
  o.forEach(q=>{g(0,'POLYLINE');g(8,1);g(66,1);g(70,1);g(10,0);g(20,0);g(30,0);q.P.forEach(v=>{g(0,'VERTEX');g(8,1);g(10,v[0]);g(20,Y(v[1]));g(30,0);});g(0,'SEQEND');g(8,1);
    q.nt.forEach(([a,b])=>ln(4,a,b));ln(7,q.gr[0],q.gr[1]);g(0,'TEXT');g(8,1);g(10,q.c[0]);g(20,Y(q.c[1]));g(30,0);g(40,6);g(1,q.n);});
  g(0,'ENDSEC');g(0,'EOF');_dlFile(new Blob([D.join('\r\n')+'\r\n'],{type:'application/dxf'}),_mkName()+'.dxf');showToast('✅ DXF');}
// 🖨 דף A4 לרוחב (20/12/2026, בקשת המשתמש): השולחן מוקטן (SVG) + נתונים + טבלת חלקים + צריכת בד (מטר לסט × כמות ההזמנה — quantities, אחרת estQty)
function mkA4(){
  const m=_mk;if(!m)return;const on=m.items.filter(i=>i.on);if(!on.length){showToast('אין חלקים בשולחן · لا توجد قطع','var(--amber-txt)');return;}
  const R=m.R,L=_mkLen(),ar=on.reduce((t,i)=>t+m.base[i.p].ar,0),p=(S.products||[]).find(x=>String(x.id)===String(_ps.pid))||{};
  const oq=(p.quantities||[]).reduce((t,q)=>t+(parseInt(q.qty)||0),0),qty=oq||(+p.estQty||0),gar=_mkGar(),perSet=L/1000/gar,bad=_mkBad().size,off=m.items.length-on.length;
  const spE=_spChk().rows.filter(r=>r.er),sR=_stRows(),sT=sR.length&&sR.every(r=>r.dn)?{t:sR.reduce((a,r)=>a+r.n*r.len,0)/1000,u:Object.values(m.pl.lay).flat().reduce((a,b)=>a+b,0)}:null,mw=_mkCount().w.concat(spE.map(r=>'🦓 '+_spTx(r))),f=v=>v.toFixed(1),svg='<svg viewBox="-4 -4 '+(L+8)+' '+(m.W+8)+'" style="width:100%;max-height:105mm;display:block;margin:auto;direction:ltr" preserveAspectRatio="xMidYMid meet">'
    +'<rect x="0" y="0" width="'+L+'" height="'+m.W+'" fill="#faf6ec" stroke="#999" stroke-width="'+(L/600)+'"/>'
    +on.map(it=>{const s=_mkShape(it),ox=it.ix*R,oy=it.iy*R,b=m.base[it.p],fs=Math.max(m.W/45,Math.min(s.w/6,s.h/3,60));
      return '<polygon points="'+s.pts.map(v=>f(ox+v[0])+','+f(oy+v[1])).join(' ')+'" fill="'+(bad&&_mkBad().has(it)?'#f08080':b.col)+'" stroke="#222" stroke-width="'+(L/900)+'"/>'
        +s.nt.map(([a,b])=>'<line x1="'+f(ox+a[0])+'" y1="'+f(oy+a[1])+'" x2="'+f(ox+b[0])+'" y2="'+f(oy+b[1])+'" stroke="#111" stroke-width="'+(L/900)+'"/>').join('')
        +'<line x1="'+f(ox+s.gr[0][0])+'" y1="'+f(oy+s.gr[0][1])+'" x2="'+f(ox+s.gr[1][0])+'" y2="'+f(oy+s.gr[1][1])+'" stroke="#1d3557" stroke-width="'+(L/1200)+'"/>'
        +'<text x="'+f(ox+s.w/2)+'" y="'+f(oy+s.h/2)+'" font-size="'+f(fs)+'" text-anchor="middle" dominant-baseline="middle" font-family="Arial" font-weight="bold">'+esc(b.n)+'</text>';}).join('')+_spSvg(L)+_stMarks().map((g,i)=>'<line x1="'+f(g.x)+'" y1="0" x2="'+f(g.x)+'" y2="'+m.W+'" stroke="#0b7a3e" stroke-width="'+(L/350)+'" stroke-dasharray="'+(L/80)+' '+(L/160)+'"/><text x="'+f(g.x-L/200)+'" y="'+f(m.W-m.W/60-i*m.W/28)+'" font-size="'+f(m.W/36)+'" text-anchor="end" fill="#0b7a3e" font-weight="bold" font-family="Arial">'+(g.x/1000).toFixed(2)+' m ×'+g.n+'</text>').join('')+'</svg>';
  const cnt={};on.forEach(i=>{cnt[i.p]=(cnt[i.p]||0)+1;});
  const rows=_ps.pcs.filter(q=>cnt[q.id]||m.items.some(i=>i.p===q.id)).map(q=>{const b=m.base[q.id],[,w,,h]=_psBB(b.pts),n=m.items.filter(i=>i.p===q.id).length;
    return '<tr><td><span style="display:inline-block;width:10px;height:10px;background:'+b.col+';border:1px solid #333"></span> '+esc(q.n)+'</td><td>'+(q.q||1)+(_mkSetsOf(b.sz)!==1?' × '+_mkSetsOf(b.sz):'')+'</td><td>'+n+(cnt[q.id]!==n?' <span style="color:#b45309">('+(cnt[q.id]||0)+' בשולחן)</span>':'')+'</td>'
      +'<td dir="ltr">'+(w/10).toFixed(1)+' × '+(h/10).toFixed(1)+'</td><td>'+(b.ar/100).toFixed(0)+'</td><td>'+(b.ar*n/100).toFixed(0)+'</td></tr>';}).join('');
  const d=new Date(),dt=String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear();
  const kv=(k,v)=>'<div style="border:1px solid #ccc;border-radius:6px;padding:4px 8px"><div style="font-size:9pt;color:#666">'+k+'</div><div style="font-size:12pt;font-weight:700">'+v+'</div></div>';
  const html='<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8"><title>'+esc(_mkName())+'</title><style>@page{size:A4 landscape;margin:8mm}body{font-family:Arial,sans-serif;margin:0;color:#111}'
    +'table{border-collapse:collapse;width:100%;font-size:10pt}td,th{border:1px solid #bbb;padding:3px 6px;text-align:right}th{background:#eee}</style></head><body>'
    +'<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px"><div style="font-size:16pt;font-weight:800">🧩 שולחן גזירה · ماركر القص — '+esc(_ps.style)+(_ps.size?' · מידה '+esc(_ps.size):'')+'</div>'
    +'<div style="font-size:10pt">'+(p.cust?'לקוח '+esc(p.cust)+' · ':'')+(p.orderNo?'הזמנה '+esc(p.orderNo)+' · ':'')+dt+'</div></div>'
    +'<div style="display:grid;grid-template-columns:repeat(8,1fr);gap:4px;margin-bottom:6px">'
    +kv('רוחב בד · عرض القماش',(m.W/10)+' ס"מ')+kv('אורך שולחן · طول الماركر','<span dir="ltr">'+(L/1000).toFixed(3)+' m</span>')+kv('ניצול · الاستغلال',(ar/(L*m.W)*100).toFixed(1)+'%')
    +kv('יחידות בשולחן · عدد القطع',gar)+kv('מרווח · المسافة',m.gap+' מ"מ'+(_sp()?' · 🦓 '+m.sp.F/10+' ס"מ':''))+kv('מטר ליחידה · متر للقطعة','<span dir="ltr">'+(sT?(sT.t/sT.u):perSet).toFixed(3)+' m</span>')
    +kv('כמות הזמנה · كمية',qty?qty+(oq?'':' (משוער)'):'—')+kv('בד להזמנה · قماش للطلبية',sT?'<span dir="ltr">'+sT.t.toFixed(1)+' m</span>':qty?'<span dir="ltr">'+(perSet*qty).toFixed(1)+' m</span>':'—')+'</div>'
    +(bad||off||mw.length?'<div style="color:#b91c1c;font-size:10pt;margin-bottom:4px">⚠ '+(bad?bad+' חלקים חופפים · ':'')+(off?off+' חלקים לא הונחו · ':'')+mw.map(esc).join(' · ')+'</div>':'')
    +svg
    +'<div style="font-size:9pt;color:#666;margin:2px 0 6px">החץ לאורך השולחן = כיוון החוט · ציור מוקטן — לא לגזירה · رسم مصغّر — ليس للقص</div>'
    +_stTable(true)+'<table><tr><th>חלק · القطعة</th><th>לסט · للطقم</th><th>בשולחן · في الماركر</th><th>מידות (ס"מ)</th><th>שטח (סמ"ר)</th><th>סה"כ (סמ"ר)</th></tr>'+rows+'</table>'
    +'</body></html>';
  _printViaIframe(html);
}
