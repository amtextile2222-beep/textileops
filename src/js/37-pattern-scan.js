// 📐 סריקת גזרה (19/12/2026, בקשת המשתמש): צילום גזרת נייר ליד דף A4 ⇒ יישור (הומוגרפיה לפי 4 פינות הדף שהמשתמש מסמן)
// ⇒ סף (Otsu) ⇒ קו מתאר לכל חלק (Moore) ⇒ פישוט (Douglas-Peucker) ⇒ עריכה (שם, כמות, חיתוכי סימון, כיוון חוט) ⇒ ייצוא DXF-AAMA לאופטקס.
// יחידות מ"מ, y למטה בזיכרון — הפיכה רק בייצוא. טיוטה ב-localStorage (txops_ps_<pid>) — לא ב-Firestore (מסמך המוצר נטען לכל טלפון).
let _ps=null;
const PS_PAPER={A4:[297,210],A3:[420,297],Letter:[279.4,215.9]};
const PS_DX=[1,1,0,-1,-1,-1,0,1],PS_DY=[0,1,1,1,0,-1,-1,-1];
const _psKey=pid=>'txops_ps_'+pid;
function openPatScan(pid){
  const p=(S.products||[]).find(x=>String(x.id)===String(pid));if(!p)return;
  let d=null;try{d=JSON.parse(localStorage.getItem(_psKey(p.id))||'null');}catch(e){}
  _ps={pid:p.id,style:d?.style||String(p.prod||p.name||'PATTERN'),size:d?.size||'',paper:d?.paper||'A4',tol:d?.tol||0.5,lightBg:!!d?.lightBg,thrAdj:0,
    pcs:(d?.pcs||[]).map(q=>({...q,ph:-1,nt:q.nt||[]})),ph:[],cur:-1,src:null,cor:[],mode:'sel',sel:null,gtmp:null};
  document.getElementById('ps-wrap')?.remove();
  const w=document.createElement('div');w.id='ps-wrap';
  w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.5);display:flex;align-items:flex-start;justify-content:center;z-index:10001;padding:12px;overflow-y:auto';
  document.body.appendChild(w);renderPatScan();_bdLoad();
}
function psClose(){bdCamStop();document.getElementById('ps-wrap')?.remove();_ps=null;}
function _psSave(){if(!_ps)return;const r=v=>Math.round(v*10)/10,rp=l=>l.map(v=>[r(v[0]),r(v[1])]);
  try{localStorage.setItem(_psKey(_ps.pid),JSON.stringify({style:_ps.style,size:_ps.size,paper:_ps.paper,tol:_ps.tol,lightBg:_ps.lightBg,
    pcs:_ps.pcs.map(q=>({id:q.id,n:q.n,q:q.q,pts:rp(q.pts),nt:rp(q.nt),gr:q.gr?rp(q.gr):null,...(q.iv?{iv:1}:{})}))}));}catch(e){}}
function psClearAll(){if(!_ps||!confirm('למחוק את כל החלקים? · حذف كل القطع؟'))return;_ps.pcs=[];_ps.sel=null;localStorage.removeItem(_psKey(_ps.pid));renderPatScan();}
function renderPatScan(){
  const w=document.getElementById('ps-wrap');if(!w||!_ps)return;
  const p=(S.products||[]).find(x=>String(x.id)===String(_ps.pid));
  const inp='font-size:14px;padding:6px;border-radius:8px;border:1px solid var(--brd);background:var(--bg);color:var(--txt)';
  const lbl='font-size:11px;color:var(--txt3);display:flex;flex-direction:column;gap:2px';
  const ph=_ps.ph[_ps.cur],mb=(k,t)=>'<button class="btn'+(_ps.mode===k?' primary':'')+'" style="font-size:12px" onclick="_ps.mode=\''+k+'\';_ps.gtmp=null;renderPatScan()">'+t+'</button>';
  w.innerHTML='<div style="background:var(--card);border-radius:14px;padding:16px;max-width:1100px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.3);margin:auto">'
    +'<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px">'
    +'<div style="font-size:16px;font-weight:800;flex:1;min-width:180px">📐 סריקת גזרה · مسح الباترون'+(p?' · '+esc(p.cust)+'/'+esc(p.prod):'')+'</div><button class="btn" aria-label="סגור · إغلاق" title="סגור · إغلاق" style="font-size:18px;padding:4px 14px" onclick="psClose()">✕</button><span style="flex-basis:100%"></span>'
    +'<label class="btn" style="font-size:12px;cursor:pointer">📷 '+(_ps.ph.length?'תמונה נוספת · صورة أخرى':'צלם / בחר תמונה · صوّر / اختر صورة')+'<input type="file" accept="image/*" capture="environment" style="display:none" onchange="psPick(this)"></label>'
    +'<button class="btn" style="font-size:12px" onclick="bdCam(\'ps\')">🎥 מצלמה מחוברת · كاميرا</button>'
    +(S.user?.role==='manager'?'<button class="btn" style="font-size:12px" onclick="openBoard()">🎯 לוח סריקה</button>':'')
    +'<label class="btn" style="font-size:12px;cursor:pointer">📂 מקובץ פלוטר (+MRK) · من ملف البلوتر<input type="file" accept=".hpg,.plt,.hpgl,.mrk,.HPG,.PLT,.MRK" multiple style="display:none" onchange="psPlt(this)"></label>'
    +(p?.mrkMap?.plt?'<button class="btn" style="font-size:12px" onclick="psFromMrk()">🧵 ממפת הפריסה · من خريطة الفرش</button>':'')
    +(_ps.pcs.length?'<button class="btn primary" style="font-size:12px" onclick="psExport()">💾 DXF לאופטקס · لأوبتكس</button>':'')
    +(_ps.pcs.length?'<button class="btn" style="font-size:12px" onclick="openMarker()">🧩 בניית שולחן · بناء الماركر</button>':'')
    +'</div>'
    +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">'
    +'<label style="'+lbl+'">שם הדגם · اسم الموديل<input value="'+esc(_ps.style)+'" oninput="_ps.style=this.value;_psSave()" style="'+inp+';width:150px" dir="ltr"></label>'
    +'<label style="'+lbl+'">מידה · المقاس<input value="'+esc(_ps.size)+'" oninput="_ps.size=this.value;_psSave()" style="'+inp+';width:70px" dir="ltr"></label>'
    +'<label style="'+lbl+'">דף ייחוס · ورقة المرجع<select onchange="_ps.paper=this.value;_psSave();renderPatScan()" style="'+inp+'">'+Object.keys(PS_PAPER).map(k=>'<option'+(k===_ps.paper?' selected':'')+'>'+k+'</option>').join('')+'<option value="BOARD"'+(_ps.paper==='BOARD'?' selected':'')+'>🎯 לוח סריקה · لوح المسح</option>'+'</select></label>'
    +'<label style="'+lbl+'">החלקה · التنعيم<select onchange="psTol(+this.value)" style="'+inp+'">'+[0.3,0.5,1,2].map(v=>'<option value="'+v+'"'+(v===_ps.tol?' selected':'')+'>'+v+' מ"מ</option>').join('')+'</select></label></div>'
    +(_plOld(_ps.pcs)?'<div style="font-size:14px;font-weight:700;padding:8px;margin-bottom:8px;border-radius:8px;background:var(--amber-bg);color:var(--amber-txt)">⚠ '+PL_OLD+'</div>':'')
    +(_ps.src?'<div style="font-size:14px;font-weight:700;margin-bottom:6px">👆 לחץ על 4 הפינות של דף ה-'+_ps.paper+' ('+_ps.cor.length+'/4) · اضغط على زوايا الورقة الأربع'
        +' <button class="btn" style="font-size:12px;margin-inline-start:6px" onclick="_ps.cor=[];renderPatScan()">↺ מחדש · من جديد</button>'
        +' <button class="btn" style="font-size:12px" onclick="_ps.src=null;renderPatScan()">ביטול · إلغاء</button></div>'
        +'<canvas id="ps-cv" onclick="_psClick(event)" style="width:100%;height:auto;display:block;cursor:crosshair;border-radius:8px;touch-action:manipulation"></canvas>'
      :ph?'<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:6px">'+mb('sel','👆 בחירה · اختيار')+mb('nt','✂ חיתוך סימון · نوتش')+mb('gr','↕ כיוון חוט · اتجاه الخيط')
        +'<span style="flex:1"></span><label style="font-size:12px;display:flex;align-items:center;gap:4px"><input type="checkbox"'+(_ps.lightBg?' checked':'')+' onchange="_ps.lightBg=this.checked;_psSave();psRedetect()">רקע בהיר · خلفية فاتحة</label>'
        +'<button class="btn" style="font-size:12px" onclick="_ps.thrAdj-=8;psRedetect()">סף − · ناقص −</button><button class="btn" style="font-size:12px" onclick="_ps.thrAdj+=8;psRedetect()">סף + · زائد +</button>'
        +'<button class="btn" style="font-size:12px" onclick="_ps.thrAdj=0;psRedetect()">🔄 זהה מחדש · إعادة التعرف</button></div>'
        +(_psWarn(ph)?'<div style="font-size:12px;padding:6px 8px;margin-bottom:6px;border-radius:8px;background:var(--amber-bg);color:var(--amber-txt)">⚠ '+_psWarn(ph)+'</div>':'')
        +'<div style="font-size:12px;color:var(--txt3);margin-bottom:4px">'+({sel:'לחץ על חלק כדי לבחור אותו. · اضغط على قطعة لاختيارها.',nt:'בחר חלק, ולחץ על הקו שלו במקום חיתוך הסימון. לחיצה על סימון קיים מוחקת אותו. · اختر قطعة واضغط على حافتها مكان النوتش. الضغط على نوتش موجود يحذفه.',gr:'בחר חלק, ולחץ על שתי נקודות לאורך כיוון החוט. · اختر قطعة واضغط على نقطتين على طول اتجاه الخيط.'}[_ps.mode])
        +' · '+ph.ppm.toFixed(1)+' פיקסלים למ"מ · بكسل/مم'+(ph.info?' · '+ph.info:'')+'</div>'
        +'<canvas id="ps-cv" onclick="_psClick(event)" style="width:100%;height:auto;display:block;cursor:crosshair;border-radius:8px;touch-action:manipulation"></canvas>'
      :_ps.paper==='BOARD'?'<div style="padding:16px;font-size:14px;line-height:1.8;color:var(--txt2)">'+(_bdGet()?'<b>סריקה מול הלוח · المسح على اللوح</b><br>'
        +'1. מניחים את הגזרה שטוחה בתוך המסגרת של הסימונים, <b>בלי לכסות סימון</b>. · ضع الباترون مسطحاً داخل إطار العلامات دون تغطية أي علامة.<br>'
        +'2. על לוח עומד: מגנטים <b>לבנים בתוך</b> הגזרה, לא על הקצה ולא על חריץ. · مغناطيس أبيض داخل القطعة، ليس على الحافة.<br>'
        +'3. מצלמים את כל הלוח — החלקים מזוהים לבד, בלי לסמן פינות. · صوّر اللوح كله — يتم التعرف على القطع تلقائياً.'
        :'⚠ <b>הלוח עוד לא מכויל · اللوح غير معاير بعد</b><br>'+(S.user?.role==='manager'?'לחץ "🎯 לוח סריקה" למעלה: הדפסת הסימונים, הדבקה וכיול.':'המנהל צריך לכייל את הלוח. · يجب على المدير معايرة اللوح.'))+'</div>'
      :'<div style="padding:16px;font-size:14px;line-height:1.8;color:var(--txt2)"><b>איך מצלמים · كيف نصوّر</b><br>'
        +'1. מניחים את הגזרה שטוחה על משטח <b>כהה</b> (שולחן או בד כהה). · ضع الباترون على سطح غامق.<br>'
        +'2. לידה דף '+_ps.paper+' לבן — <b>לא נוגע</b> בגזרה, והצד הארוך שלו בכיוון החוט. · ورقة A4 بجانبه دون أن تلمسه.<br>'
        +'3. מצלמים <b>מלמעלה</b>, ישר ככל האפשר, כשכל הגזרה בתמונה. · صوّر من الأعلى.<br>'
        +'4. לוחצים על 4 הפינות של הדף — והחלקים מזוהים לבד. · اضغط على زوايا الورقة.<br>'
        +'<span style="font-size:12px;color:var(--txt3)">חלק גדול מתמונה אחת — מצלמים אותו לבד, קרוב יותר, עם הדף. אפשר כמה תמונות לאותו דגם.<br>قطعة أكبر من صورة واحدة — صوّرها وحدها مع الورقة. يمكن عدة صور لنفس الموديل.</span></div>')
    +'<div style="display:flex;align-items:center;gap:6px;margin:12px 0 6px"><b style="font-size:14px;flex:1">חלקים · القطع ('+_ps.pcs.length+')</b>'
    +(_ps.pcs.length?'<button class="btn" style="font-size:11px" onclick="psClearAll()">🗑 נקה הכל · حذف الكل</button>':'')+'</div>'
    +'<div id="ps-list"></div>'
    +'<div style="font-size:11px;color:var(--txt3);margin-top:8px">שמות החלקים באנגלית (FRONT, BACK, SLEEVE) — אופטקס לא תמיד קורא עברית. הקובץ: DXF-AAMA במ"מ, בלי תוספת תפר — את התפר מוסיפים באופטקס.<br>أسماء القطع بالإنجليزية (FRONT, BACK, SLEEVE) — أوبتكس لا يقرأ العبرية دائماً. الملف DXF-AAMA بالمليمتر، بدون إضافة خياطة — تُضاف في أوبتكس.</div>'
    +'</div>';
  _psDraw();_psList();
}
// צילום מוכן (קובץ / מצלמה): לוח ⇒ ישר לזיהוי; דף ⇒ סימון 4 פינות
function _psGot(c){if(_ps.paper==='BOARD'){_bdWarp(c);return;}const k=Math.min(1,2400/Math.max(c.width,c.height));if(k<1){const d=document.createElement('canvas');d.width=Math.round(c.width*k);d.height=Math.round(c.height*k);d.getContext('2d').drawImage(c,0,0,d.width,d.height);c=d;}_ps.src=c;_ps.cor=[];renderPatScan();}
function psPick(inp){const f=inp.files?.[0];inp.value='';if(!f||!_ps)return;
  if(_ps.paper==='BOARD'){_bdFile(f,c=>{if(_ps)_psGot(c);});return;}
  const u=URL.createObjectURL(f),im=new Image();
  im.onload=()=>{const M=2400,k=Math.min(1,M/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);
    c.getContext('2d').drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);_ps.src=c;_ps.cor=[];renderPatScan();};
  im.onerror=()=>{URL.revokeObjectURL(u);alert('⚠ לא ניתן לפתוח את התמונה · تعذر فتح الصورة');};
  im.src=u;}
// הומוגרפיה: 4 נקודות s ⇒ d (גאוס עם pivot), מחזיר 8 מקדמים (h33=1)
function _psH(s,d){
  const A=[],B=[];for(let i=0;i<4;i++){const[x,y]=s[i],[u,v]=d[i];A.push([x,y,1,0,0,0,-u*x,-u*y]);B.push(u);A.push([0,0,0,x,y,1,-v*x,-v*y]);B.push(v);}
  for(let i=0;i<8;i++){let m=i;for(let r=i+1;r<8;r++)if(Math.abs(A[r][i])>Math.abs(A[m][i]))m=r;[A[i],A[m]]=[A[m],A[i]];[B[i],B[m]]=[B[m],B[i]];
    if(Math.abs(A[i][i])<1e-12)return null;
    for(let r=0;r<8;r++)if(r!==i){const f=A[r][i]/A[i][i];if(!f)continue;for(let k=i;k<8;k++)A[r][k]-=f*A[i][k];B[r]-=f*B[i];}}
  return B.map((b,i)=>b/A[i][i]);
}
const _psAp=(h,x,y)=>{const w=h[6]*x+h[7]*y+1;return[(h[0]*x+h[1]*y+h[2])/w,(h[3]*x+h[4]*y+h[5])/w,w];};
// 4 פינות בכל סדר ⇒ שמאל-עליון, ימין-עליון, ימין-תחתון, שמאל-תחתון (בכיוון השעון על המסך)
function _psOrd(c){const mx=c.reduce((a,v)=>a+v[0],0)/4,my=c.reduce((a,v)=>a+v[1],0)/4;
  const s=c.slice().sort((a,b)=>Math.atan2(a[1]-my,a[0]-mx)-Math.atan2(b[1]-my,b[0]-mx));
  let k=0;s.forEach((v,i)=>{if(v[0]+v[1]<s[k][0]+s[k][1])k=i;});return s.slice(k).concat(s.slice(0,k));}
function _psWarp(){
  const src=_ps.src,c=_psOrd(_ps.cor),[Lg,Sh]=PS_PAPER[_ps.paper]||PS_PAPER.A4,D=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const hz=D(c[0],c[1])+D(c[3],c[2])>=D(c[1],c[2])+D(c[0],c[3]),pw=hz?Lg:Sh,phh=hz?Sh:Lg,dst=[[0,0],[pw,0],[pw,phh],[0,phh]];
  const F=_psH(c,dst),I=_psH(dst,c);
  if(!F||!I){alert('⚠ הפינות לא תקינות — סמן שוב · الزوايا غير صحيحة — حدّدها من جديد');_ps.cor=[];_psDraw();return;}
  const W=src.width,H=src.height,LIM=1000;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  // גבולות התמונה במ"מ — דגימה לאורך השוליים (נקודה מעבר לאופק — מדולגת), חסום למטר מכל צד של הדף
  for(let t=0;t<=40;t++){const f=t/40;[[f*W,0],[W,f*H],[f*W,H],[0,f*H]].forEach(([x,y])=>{const[u,v,ww]=_psAp(F,x,y);if(ww<=0)return;
    const uu=Math.max(-LIM,Math.min(pw+LIM,u)),vv=Math.max(-LIM,Math.min(phh+LIM,v));if(uu<x0)x0=uu;if(uu>x1)x1=uu;if(vv<y0)y0=vv;if(vv>y1)y1=vv;});}
  if(!(x1>x0&&y1>y0)){alert('⚠ לא הצלחתי ליישר את התמונה · تعذرت المعالجة');_ps.cor=[];_psDraw();return;}
  const ppm=Math.min(2,Math.sqrt(6e6/((x1-x0)*(y1-y0)))),ow=Math.ceil((x1-x0)*ppm),oh=Math.ceil((y1-y0)*ppm);
  const sd=src.getContext('2d').getImageData(0,0,W,H).data,img=new ImageData(ow,oh),od=img.data,g=new Uint8Array(ow*oh),ins=new Uint8Array(ow*oh);
  for(let j=0;j<oh;j++){const v=y0+(j+.5)/ppm;for(let i=0;i<ow;i++){const u=x0+(i+.5)/ppm,ww=I[6]*u+I[7]*v+1,o=j*ow+i,o4=o*4;
    const sx=Math.floor((I[0]*u+I[1]*v+I[2])/ww),sy=Math.floor((I[3]*u+I[4]*v+I[5])/ww);
    if(ww>0&&sx>=0&&sy>=0&&sx<W&&sy<H){const q=(sy*W+sx)*4,r=sd[q],gg=sd[q+1],b=sd[q+2];od[o4]=r;od[o4+1]=gg;od[o4+2]=b;od[o4+3]=255;g[o]=(r*77+gg*150+b*29)>>8;ins[o]=1;}
    else{od[o4]=od[o4+1]=od[o4+2]=60;od[o4+3]=255;}}}
  const bg=document.createElement('canvas');bg.width=ow;bg.height=oh;bg.getContext('2d').putImageData(img,0,0);
  _ps.ph.push({bg,g,ins,ow,oh,x0,y0,ppm,pw,phh,hz,thr:0,warn:''});_ps.cur=_ps.ph.length-1;_ps.src=null;_ps.cor=[];_ps.mode='sel';_ps.thrAdj=0;
  _psDetect();renderPatScan();
}
// אזהרת "נחתך בקצה" — רק כשנשאר חלק כזה (חלק שנמחק — האזהרה יורדת)
const PS_CUTW='חלק נחתך בקצה התמונה או נוגע בסימון · قطعة مقصوصة عند الحافة أو تلمس علامة';
function _psWarn(ph){const w=(ph.warn||'').split(' · '+PS_CUTW).join('').split(PS_CUTW).join('').replace(/^ · | · $/g,'');
  return [ph.bw,w,_ps.pcs.some(q=>q.ph===_ps.cur&&q.cut)?PS_CUTW:''].filter(Boolean).join(' · ');}
function psRedetect(){const ph=_ps?.ph[_ps.cur];if(!ph)return;
  if(_ps.pcs.some(q=>q.ph===_ps.cur&&(q.nt.length||q.ed))&&!confirm('זיהוי מחדש ימחק את השינויים בחלקים של התמונה הזו. להמשיך? · إعادة التعرف ستحذف تعديلات قطع هذه الصورة. متابعة؟'))return;
  _psDetect();renderPatScan();}
function _psDetect(){
  const ph=_ps.ph[_ps.cur];if(!ph)return;const{g,ins,ow,oh,ppm}=ph,n=ow*oh;
  if(!ph.thr){const hs=new Float64Array(256);let t=0;for(let i=0;i<n;i++)if(ins[i]){hs[g[i]]++;t++;} // Otsu
    let sum=0;for(let i=0;i<256;i++)sum+=i*hs[i];let sB=0,wB=0,best=-1,th=128;
    for(let i=0;i<256;i++){wB+=hs[i];if(!wB)continue;const wF=t-wB;if(!wF)break;sB+=i*hs[i];const bv=wB*wF*(sB/wB-(sum-sB)/wF)**2;if(bv>best){best=bv;th=i;}}
    // לוח: בלי גזרה בהירה הסף היה נופל בתוך הרעש של המשטח ⇒ לפחות 25 מעל רמת הלוח
    if(ph.bd&&!_ps.lightBg){let c=0,p=0;while(p<255&&(c+=hs[p])<t*.1)p++;th=Math.max(th,p+25);}
    ph.thr=th;}
  const th=Math.max(1,Math.min(254,ph.thr+(_ps.thrAdj||0))),lb=_ps.lightBg,m0=new Uint8Array(n);
  for(let i=0;i<n;i++)m0[i]=ins[i]&&(lb?g[i]<th:g[i]>th)?1:0;
  const m=new Uint8Array(n); // ניקוי רעש — רוב ב-3×3
  for(let y=1;y<oh-1;y++)for(let x=1;x<ow-1;x++){const o=y*ow+x;m[o]=m0[o-ow-1]+m0[o-ow]+m0[o-ow+1]+m0[o-1]+m0[o]+m0[o+1]+m0[o+ow-1]+m0[o+ow]+m0[o+ow+1]>=5?1:0;}
  const lab=new Int32Array(n),st=new Int32Array(n),comps=[];let nl=0;
  for(let i=0;i<n;i++)if(m[i]&&!lab[i]){nl++;let sp=0,a=0,edge=false;st[sp++]=i;lab[i]=nl;
    while(sp){const o=st[--sp],x=o%ow;a++;if(x<2||x>ow-3||o<ow*2||o>=n-ow*2||!ins[o-1]||!ins[o+1]||!ins[o-ow]||!ins[o+ow])edge=true;
      if(x>0&&m[o-1]&&!lab[o-1]){lab[o-1]=nl;st[sp++]=o-1;}if(x<ow-1&&m[o+1]&&!lab[o+1]){lab[o+1]=nl;st[sp++]=o+1;}
      if(o>=ow&&m[o-ow]&&!lab[o-ow]){lab[o-ow]=nl;st[sp++]=o-ow;}if(o+ow<n&&m[o+ow]&&!lab[o+ow]){lab[o+ow]=nl;st[sp++]=o+ow;}}
    comps.push({id:nl,a,s:i,edge});}
  const minA=1500*ppm*ppm,a4=ph.pw*ph.phh*ppm*ppm,ci=Math.floor((ph.pw/2-ph.x0)*ppm),cj=Math.floor((ph.phh/2-ph.y0)*ppm),la=!ph.bd&&ci>=0&&cj>=0&&ci<ow&&cj<oh?lab[cj*ow+ci]:0;
  const warn=[];let k=_ps.pcs.filter(q=>q.ph!==_ps.cur).length;
  _ps.pcs=_ps.pcs.filter(q=>q.ph!==_ps.cur);if(_ps.sel&&!_ps.pcs.some(q=>q.id===_ps.sel))_ps.sel=null;
  comps.filter(c=>c.a>=minA).sort((a,b)=>b.a-a.a).forEach(c=>{
    if(c.id===la&&c.a<a4*1.4){if(c.a<a4*0.6)warn.push('דף הייחוס לא זוהה כראוי — בדוק את הפינות · لم يتم التعرف على الورقة — افحص الزوايا');return;}
    if(c.id===la)warn.push('חלק נוגע בדף ה-'+_ps.paper+' — הרחק אותם וצלם שוב · قطعة تلمس الورقة — أبعدهما وصوّر من جديد');
    const raw=_psTrace(lab,ow,oh,c.id,c.s%ow,Math.floor(c.s/ow)).map(([x,y])=>[ph.x0+(x+.5)/ppm,ph.y0+(y+.5)/ppm]);
    if(raw.length<8)return;const hp=0.5/ppm,pts=_psSimp(raw,hp),[a0,a1,b0,b1]=_psBB(pts),cx=(a0+a1)/2,cy=(b0+b1)/2;
    const gr=ph.hz?[[a0+(a1-a0)*.15,cy],[a1-(a1-a0)*.15,cy]]:[[cx,b0+(b1-b0)*.15],[cx,b1-(b1-b0)*.15]]; // ברירת מחדל: מקביל לצד הארוך של הדף
    k++;_ps.pcs.push({id:'p'+Date.now().toString(36)+k,n:'P'+k,q:1,raw,hp,pts,nt:[],gr,ph:_ps.cur,...(c.edge?{cut:1}:{})});});
  if(comps.filter(c=>c.a>=minA&&c.id!==la).length===0)warn.push('לא נמצאו חלקים — נסה "רקע בהיר" או סף −/+ · لم يتم العثور على قطع — جرّب خلفية فاتحة أو ناقص/زائد');
  ph.warn=[...new Set(warn)].join(' · ');_psSave();
}
// מעקב קו מתאר (Moore) — מהפיקסל הראשון בסריקה (השכן משמאל בטוח רקע); עצירה כשחוזרים להתחלה בדרך לנקודה השנייה
function _psTrace(lab,w,h,id,sx,sy){
  const on=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&lab[y*w+x]===id,di=(dx,dy)=>{for(let k=0;k<8;k++)if(PS_DX[k]===dx&&PS_DY[k]===dy)return k;return 4;};
  let cx=sx,cy=sy,bx=sx-1,by=sy;const out=[[cx,cy]];
  for(let it=0;it<2e6;it++){const bi=di(bx-cx,by-cy);let f=-1,nbx=0,nby=0;
    for(let i=1;i<=8;i++){const k=(bi+i)%8;if(on(cx+PS_DX[k],cy+PS_DY[k])){f=k;const pk=(bi+i-1)%8;nbx=cx+PS_DX[pk];nby=cy+PS_DY[pk];break;}}
    if(f<0)break;const nx=cx+PS_DX[f],ny=cy+PS_DY[f];
    if(cx===sx&&cy===sy&&out.length>1&&nx===out[1][0]&&ny===out[1][1])break;
    bx=nbx;by=nby;cx=nx;cy=ny;out.push([cx,cy]);}
  if(out.length>1&&out[out.length-1][0]===sx&&out[out.length-1][1]===sy)out.pop();
  return out;
}
const _psBB=P=>{let a=1e12,b=-1e12,c=1e12,d=-1e12;P.forEach(([x,y])=>{if(x<a)a=x;if(x>b)b=x;if(y<c)c=y;if(y>d)d=y;});return[a,b,c,d];};
function _psDPo(P,tol){const n=P.length,keep=new Uint8Array(n);keep[0]=keep[n-1]=1;const st=[[0,n-1]];
  while(st.length){const[s,e]=st.pop(),[ax,ay]=P[s],[bx,by]=P[e],dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy)||1e-9;let md=0,mi=-1;
    for(let i=s+1;i<e;i++){const d=Math.abs(dy*(P[i][0]-ax)-dx*(P[i][1]-ay))/L;if(d>md){md=d;mi=i;}}
    if(md>tol&&mi>0){keep[mi]=1;st.push([s,mi],[mi,e]);}}
  return P.filter((_,i)=>keep[i]);}
// DP סגור (פיצול בנקודה הרחוקה מההתחלה) על מרכזי פיקסלי השפה ⇒ הזזה החוצה בחצי פיקסל (הקצה האמיתי של הנייר)
function _psSimp(raw,hp){const n=raw.length,tol=Math.max(_ps?.tol||0.5,2.5*(hp||0));if(n<4)return raw.slice();
  const s=raw;
  let b=0,md=-1;s.forEach((q,i)=>{const d=(q[0]-s[0][0])**2+(q[1]-s[0][1])**2;if(d>md){md=d;b=i;}});
  const r1=_psDPo(s.slice(0,b+1),tol),r2=_psDPo(s.slice(b).concat([s[0]]),tol);return _psOff(_psCorn(s,r1.slice(0,-1).concat(r2.slice(0,-1))),hp||0);}
// פינות (26/12/2026): הפישוט בוחר נקודה מעוגלת ליד הפינה (עד 1–2 מ"מ) ⇒ בין שני קטעים ישרים הפינה = מפגש הקווים המותאמים
function _psCorn(raw,P){const n=P.length,N=raw.length;if(n<4)return P;const ix=new Map(raw.map((q,i)=>[q,i])),ln=P.map((a,k)=>{
    const b=P[(k+1)%n],i=ix.get(a),j=ix.get(b),L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(L<15||i==null||j==null)return null;
    const q=[];for(let t=i;t!==j;t=(t+1)%N){const v=raw[t];if(Math.hypot(v[0]-a[0],v[1]-a[1])>3&&Math.hypot(v[0]-b[0],v[1]-b[1])>3)q.push(v);}if(q.length<8)return null;
    const mx=q.reduce((s,v)=>s+v[0],0)/q.length,my=q.reduce((s,v)=>s+v[1],0)/q.length;let xx=0,yy=0,xy=0;q.forEach(v=>{const u=v[0]-mx,w=v[1]-my;xx+=u*u;yy+=w*w;xy+=u*w;});
    const an=.5*Math.atan2(2*xy,xx-yy),c=Math.cos(an),d=Math.sin(an),rms=Math.sqrt(q.reduce((s,v)=>s+((v[0]-mx)*d-(v[1]-my)*c)**2,0)/q.length);return rms>.3?null:[mx,my,c,d];});
  // בין שני קטעים ישרים ארוכים: נקודה אחת, או כמה נקודות צפופות (עד 4 מ"מ) ⇒ נקודת המפגש. קטעים כמעט מקבילים (חריץ באמצע קו) — לא נוגעים
  const st=ln.findIndex(Boolean);if(st<0)return P;const out=[];
  for(let k=0;k<n;){const i=(st+k)%n,a=ln[i];let m=1,tot=0;while(m<n&&!ln[(i+m)%n]){const u=P[(i+m)%n],v=P[(i+m+1)%n];tot+=Math.hypot(v[0]-u[0],v[1]-u[1]);m++;}
    const run=[];for(let t=1;t<=m;t++)run.push(P[(i+t)%n]);const b=ln[(i+m)%n];k+=m;let p=null;
    if(b&&b!==a&&tot<=4){const de=a[2]*b[3]-a[3]*b[2];if(Math.abs(de)>=.12){const t=((b[0]-a[0])*b[3]-(b[1]-a[1])*b[2])/de,c=[a[0]+a[2]*t,a[1]+a[3]*t];if(run.every(v=>Math.hypot(c[0]-v[0],c[1]-v[1])<(run.length>1?4:2.5))&&run.some(v=>Math.hypot(c[0]-v[0],c[1]-v[1])<1.8))p=c;}}
    if(p)out.push(p);else out.push(...run);}
  return out.length>=3?out:P;}
// הזזת פוליגון החוצה ב-d (לפי חוצה הזווית, חסום ל-3d בפינות חדות)
function _psOff(P,d){const n=P.length;if(!d||n<3)return P;let A=0;P.forEach((v,i)=>{const u=P[(i+1)%n];A+=v[0]*u[1]-u[0]*v[1];});const sg=A>0?1:-1;
  const nr=(a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1;return[sg*dy/L,-sg*dx/L];};
  return P.map((q,i)=>{const n1=nr(P[(i-1+n)%n],q),n2=nr(q,P[(i+1)%n]);let mx=n1[0]+n2[0],my=n1[1]+n2[1];const L=Math.hypot(mx,my)||1;mx/=L;my/=L;const k=Math.min(3,1/Math.max(1e-3,mx*n1[0]+my*n1[1]));return[q[0]+mx*d*k,q[1]+my*d*k];});}
function psTol(v){if(!_ps)return;_ps.tol=v;_ps.pcs.forEach(q=>{if(q.raw)q.pts=_psSimp(q.raw,q.hp);});_psSave();_psDraw();_psList();}
function _psIn(P,x,y){let r=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const[xi,yi]=P[i],[xj,yj]=P[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)r=!r;}return r;}
function _psSnap(P,x,y){let bd=1e9,bp=null;for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length],dx=b[0]-a[0],dy=b[1]-a[1],L2=dx*dx+dy*dy||1e-9;
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/L2)),px=a[0]+t*dx,py=a[1]+t*dy,d=Math.hypot(px-x,py-y);if(d<bd){bd=d;bp=[px,py,i];}}return{d:bd,p:bp};}
// הקו עם נקודה לכל חיתוך סימון (אופטקס מצפה שהסימון יישב על הקו)
function _psWithNt(q){const P=q.pts.map(v=>v.slice());(q.nt||[]).forEach(t=>{const s=_psSnap(P,t[0],t[1]);if(!s.p)return;const[px,py,i]=s.p;
  if(Math.hypot(P[i][0]-px,P[i][1]-py)<0.2||Math.hypot(P[(i+1)%P.length][0]-px,P[(i+1)%P.length][1]-py)<0.2)return;P.splice(i+1,0,[px,py]);});return P;}
// נקודות שבירה (שכבה 2) — פנייה של יותר מ-35°
function _psTurns(P){const n=P.length;return P.filter((q,i)=>{const a=P[(i-1+n)%n],b=P[(i+1)%n],a1=Math.atan2(q[1]-a[1],q[0]-a[0]),a2=Math.atan2(b[1]-q[1],b[0]-q[0]);
  let d=Math.abs(a2-a1);if(d>Math.PI)d=2*Math.PI-d;return d>35*Math.PI/180;});}
function _psClick(e){
  if(!_ps)return;const c=e.currentTarget,r=c.getBoundingClientRect(),px=(e.clientX-r.left)*c.width/r.width,py=(e.clientY-r.top)*c.height/r.height;
  if(_ps.src){_ps.cor.push([px,py]);if(_ps.cor.length===4)_psWarp();else renderPatScan();return;}
  const ph=_ps.ph[_ps.cur];if(!ph)return;const mx=ph.x0+px/ph.ppm,my=ph.y0+py/ph.ppm,mine=_ps.pcs.filter(q=>q.ph===_ps.cur),hit=mine.find(q=>_psIn(q.pts,mx,my));
  if(_ps.mode==='sel'){_ps.sel=hit?hit.id:null;_psDraw();_psList();return;}
  const q=mine.find(q=>q.id===_ps.sel);
  if(!q){if(hit){_ps.sel=hit.id;_psDraw();_psList();}else showToast('בחר חלק קודם · اختر قطعة أولاً','var(--amber-txt)');return;}
  if(_ps.mode==='nt'){const k=q.nt.findIndex(t=>Math.hypot(t[0]-mx,t[1]-my)<6);
    if(k>=0)q.nt.splice(k,1);else{const s=_psSnap(q.pts,mx,my);if(s.d>15){showToast('לחץ על הקו של החלק · اضغط على حافة القطعة','var(--amber-txt)');return;}q.nt.push([s.p[0],s.p[1]]);}}
  else if(_ps.mode==='gr'){if(!_ps.gtmp){_ps.gtmp=[mx,my];_psDraw();return;}q.gr=[_ps.gtmp,[mx,my]];_ps.gtmp=null;}
  q.ed=1;_psSave();_psDraw();_psList();
}
function _psDraw(){
  const c=document.getElementById('ps-cv');if(!c||!_ps)return;const x=c.getContext('2d');
  if(_ps.src){const s=_ps.src;c.width=s.width;c.height=s.height;x.drawImage(s,0,0);const R=Math.max(6,s.width/120);
    x.lineWidth=R/3;x.strokeStyle='#ff2d55';x.fillStyle='rgba(255,45,85,.35)';
    _ps.cor.forEach((v,i)=>{x.beginPath();x.arc(v[0],v[1],R,0,7);x.fill();x.stroke();x.font='bold '+(R*2)+'px Arial';x.fillStyle='#ff2d55';x.fillText(String(i+1),v[0]+R*1.3,v[1]-R);x.fillStyle='rgba(255,45,85,.35)';});
    if(_ps.cor.length>1){x.beginPath();_ps.cor.forEach((v,i)=>i?x.lineTo(v[0],v[1]):x.moveTo(v[0],v[1]));x.stroke();}return;}
  const ph=_ps.ph[_ps.cur];if(!ph)return;c.width=ph.ow;c.height=ph.oh;x.drawImage(ph.bg,0,0);
  const k=ph.ppm,X=v=>(v-ph.x0)*k,Y=v=>(v-ph.y0)*k,lw=Math.max(1.5,ph.ow/(c.clientWidth||ph.ow)*1.6);
  x.setLineDash([lw*4,lw*3]);x.strokeStyle='#ffd60a';x.lineWidth=lw;if(ph.bd)ph.st.forEach(P=>{x.beginPath();P.forEach((v,i)=>i?x.lineTo(X(v[0]),Y(v[1])):x.moveTo(X(v[0]),Y(v[1])));x.closePath();x.stroke();});else x.strokeRect(X(0),Y(0),ph.pw*k,ph.phh*k);x.setLineDash([]);
  _ps.pcs.filter(q=>q.ph===_ps.cur).forEach(q=>{const sel=q.id===_ps.sel;
    x.beginPath();q.pts.forEach((v,i)=>i?x.lineTo(X(v[0]),Y(v[1])):x.moveTo(X(v[0]),Y(v[1])));x.closePath();
    x.fillStyle=sel?'rgba(0,160,255,.28)':'rgba(48,164,108,.18)';x.fill();x.strokeStyle=sel?'#00a0ff':'#30d158';x.lineWidth=sel?lw*1.8:lw;x.stroke();
    x.fillStyle='#ff9f0a';q.pts.forEach(v=>{x.fillRect(X(v[0])-lw,Y(v[1])-lw,lw*2,lw*2);});
    x.strokeStyle='#ff2d55';x.lineWidth=lw*1.5;q.nt.forEach(t=>{x.beginPath();x.arc(X(t[0]),Y(t[1]),lw*3,0,7);x.stroke();});
    if(q.gr){const[a,b]=q.gr,ang=Math.atan2(Y(b[1])-Y(a[1]),X(b[0])-X(a[0])),hl=lw*7;x.strokeStyle='#0a84ff';x.lineWidth=lw*1.2;x.beginPath();x.moveTo(X(a[0]),Y(a[1]));x.lineTo(X(b[0]),Y(b[1]));
      [[X(b[0]),Y(b[1]),ang],[X(a[0]),Y(a[1]),ang+Math.PI]].forEach(([px,py,an])=>{x.moveTo(px,py);x.lineTo(px-hl*Math.cos(an-.4),py-hl*Math.sin(an-.4));x.moveTo(px,py);x.lineTo(px-hl*Math.cos(an+.4),py-hl*Math.sin(an+.4));});x.stroke();}
    const[a0,a1,b0,b1]=_psBB(q.pts),fs=Math.max(12,Math.min(40,(a1-a0)*k/6));x.font='bold '+fs+'px Arial';x.textAlign='center';x.lineWidth=fs/6;x.strokeStyle='#000';
    const t=q.n+(q.q>1?' ×'+q.q:'');x.strokeText(t,X((a0+a1)/2),Y((b0+b1)/2));x.fillStyle='#fff';x.fillText(t,X((a0+a1)/2),Y((b0+b1)/2));});
  if(_ps.gtmp){x.fillStyle='#0a84ff';x.beginPath();x.arc(X(_ps.gtmp[0]),Y(_ps.gtmp[1]),lw*3,0,7);x.fill();}
}
function _psList(){
  const el=document.getElementById('ps-list');if(!el||!_ps)return;
  const inp='font-size:13px;padding:4px 6px;border-radius:6px;border:1px solid var(--brd);background:var(--bg);color:var(--txt)';
  if(!_ps.pcs.length){el.innerHTML='<div style="font-size:12px;color:var(--txt3)">עוד אין חלקים · لا توجد قطع بعد</div>';return;}
  el.innerHTML=_ps.pcs.map(q=>{const[a0,a1,b0,b1]=_psBB(q.pts),wd=a1-a0,ht=b1-b0,ar=Math.abs(q.pts.reduce((s,v,i)=>{const u=q.pts[(i+1)%q.pts.length];return s+v[0]*u[1]-u[0]*v[1];},0))/2;
    const sv='<svg viewBox="'+(a0-3)+' '+(b0-3)+' '+(wd+6)+' '+(ht+6)+'" style="width:56px;height:56px;background:#fff;border-radius:6px;flex:none"><polygon points="'+q.pts.map(v=>v[0].toFixed(1)+','+v[1].toFixed(1)).join(' ')+'" fill="#30a46c55" stroke="#222" stroke-width="'+Math.max(wd,ht)/80+'"/></svg>';
    return '<div style="display:flex;gap:8px;align-items:center;padding:6px;margin-bottom:4px;border-radius:8px;border:1px solid '+(q.id===_ps.sel?'#00a0ff':'var(--brd)')+'">'+sv
      +'<div style="flex:1;min-width:0;display:flex;gap:6px;flex-wrap:wrap;align-items:center">'
      +'<input value="'+esc(q.n)+'" dir="ltr" oninput="_psPc(\''+q.id+'\').n=this.value;_psPc(\''+q.id+'\').ed=1;_psSave();_psDraw()" style="'+inp+';width:110px" placeholder="FRONT">'
      +(q.cut?'<span style="font-size:11px;color:var(--amber-txt);background:var(--amber-bg);padding:2px 6px;border-radius:6px">⚠ נחתך בקצה · مقصوص</span>':'')
      +'<label style="font-size:12px;color:var(--txt3)">כמות · الكمية <input type="number" min="1" value="'+(q.q||1)+'" oninput="_psPc(\''+q.id+'\').q=Math.max(1,parseInt(this.value)||1);_psSave();_psDraw()" style="'+inp+';width:52px"></label>'
      +'<span style="font-size:12px;color:var(--txt3)" dir="ltr">'+(wd/10).toFixed(1)+'×'+(ht/10).toFixed(1)+' cm · '+(ar/100).toFixed(0)+' cm² · ✂'+q.nt.length+'</span>'
      +(q.ph<0?'<span style="font-size:11px;color:var(--txt3)">(מטיוטה · من المسودة)</span>':'')+'</div>'
      +(q.ph>=0?'<button class="btn" style="font-size:12px;padding:4px 8px" onclick="_ps.sel=\''+q.id+'\';_ps.cur='+q.ph+';renderPatScan()">👆</button>':'')
      +'<button class="btn" style="font-size:12px;padding:4px 8px" onclick="psDelPc(\''+q.id+'\')">🗑</button></div>';}).join('');
}
const _psPc=id=>_ps.pcs.find(q=>q.id===id)||{};
function psDelPc(id){if(!_ps)return;_ps.pcs=_ps.pcs.filter(q=>q.id!==id);if(_ps.sel===id)_ps.sel=null;_psSave();renderPatScan();}
// 💾 DXF-AAMA: בלוק לכל חלק — שכבה 1 קו חיתוך + טקסטים, 2 נקודות שבירה, 4 חיתוכי סימון, 7 כיוון חוט; יחידות מ"מ (Units: METRIC)
function psExport(){
  if(!_ps?.pcs.length)return;
  const asc=s=>String(s||'').normalize('NFKD').replace(/[^\x20-\x7e]/g,'').trim(),L=[],num=v=>(Math.round(v*1000)/1000).toString();
  const g=(c,v)=>L.push(String(c),typeof v==='number'?num(v):String(v)),T=(x,y,h,s)=>{g(0,'TEXT');g(8,1);g(10,x);g(20,y);g(30,0);g(40,h);g(1,s);};
  const style=asc(_ps.style)||'PATTERN',sz=asc(_ps.size),d=new Date(),dt=String(d.getDate()).padStart(2,'0')+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getFullYear()).slice(2),ins=[],used=new Set();let ox=0;
  g(0,'SECTION');g(2,'HEADER');g(9,'$ACADVER');g(1,'AC1009');g(9,'$INSUNITS');g(70,4);g(0,'ENDSEC');
  g(0,'SECTION');g(2,'BLOCKS');
  _ps.pcs.forEach((q,i)=>{
    const P=_psWithNt(q),[a0,a1,b0,b1]=_psBB(P),X=v=>v-a0,Y=v=>b1-v,nm=asc(q.n)||('P'+(i+1));
    let bn=nm.replace(/[^A-Za-z0-9_-]/g,'_').slice(0,28)||'P';if(used.has(bn))bn+='_'+(i+1);used.add(bn);
    g(0,'BLOCK');g(8,1);g(2,bn);g(70,0);g(10,0);g(20,0);g(30,0);g(3,bn);
    g(0,'POLYLINE');g(8,1);g(66,1);g(70,0);g(10,0);g(20,0);g(30,0);
    P.concat([P[0]]).forEach(v=>{g(0,'VERTEX');g(8,1);g(10,X(v[0]));g(20,Y(v[1]));g(30,0);});
    g(0,'SEQEND');g(8,1);
    _psTurns(P).forEach(v=>{g(0,'POINT');g(8,2);g(10,X(v[0]));g(20,Y(v[1]));g(30,0);});
    (q.nt||[]).forEach(v=>{const s=_psSnap(P,v[0],v[1]),p=s.p||v;g(0,'POINT');g(8,4);g(10,X(p[0]));g(20,Y(p[1]));g(30,0);});
    if(q.gr){g(0,'LINE');g(8,7);g(10,X(q.gr[0][0]));g(20,Y(q.gr[0][1]));g(30,0);g(11,X(q.gr[1][0]));g(21,Y(q.gr[1][1]));g(31,0);}
    const cx=(a1-a0)/2,cy=(b1-b0)/2;T(cx,cy,5,'Piece Name: '+nm);T(cx,cy-8,5,'Quantity: '+(q.q||1));if(sz)T(cx,cy-16,5,'Size: '+sz);
    g(0,'ENDBLK');g(8,1);ins.push([bn,ox]);ox+=a1-a0+20;});
  g(0,'ENDSEC');g(0,'SECTION');g(2,'ENTITIES');
  [['Style Name: ',style],['Creation Date: ',dt],['Author: ','TextileOps'],['Sample Size: ',sz],['Grading Rule Table: ',''],['Units: ','METRIC']].forEach((t,k)=>T(0,-20-k*8,5,t[0]+t[1]));
  ins.forEach(([bn,x])=>{g(0,'INSERT');g(8,1);g(2,bn);g(10,x);g(20,0);g(30,0);});
  g(0,'ENDSEC');g(0,'EOF');
  _dlFile(new Blob([L.join('\r\n')+'\r\n'],{type:'application/dxf'}),style.replace(/[^\w-]/g,'_')+'.dxf');
  showToast('✅ '+_ps.pcs.length+' חלקים יוצאו ל-DXF · تم تصدير القطع');
}
