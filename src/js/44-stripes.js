// 🦓 התאמת פסים אוטומטית (22/12/2026, בקשת המשתמש) בבניית שולחן: פסים לרוחב הבד (קו ב-x קבוע) שחוזרים כל F מ"מ לאורך השולחן.
// m.sp={F,tol,grp:'FR+BK, SL',off} (מ"מ). חלקים מאותה קבוצה ומאותה מידה: פינת המכפלת בתפר הצד (_mmFeat, כמו במפת הפריסה) באותו מקום בפס (מודולו F) ובאותו כיוון —
// חלק מסובב 180° מקבל את הפסים הפוך, ואז ההתאמה תלויה במקום שבו הבד מתחיל. off = הזזת קווי הפס (מסך, A4, סימוני הפלוטר); לא משפיע על ההתאמה.
// הנקודה + הכיוון של צורה: hc מ"מ משמאל, d=1 מכפלת משמאל / -1 מימין. נשמר על הצורה (_mkShape)
function _spFt(s){if(s.ft!==undefined)return s.ft;const o=s.pts.concat([s.pts[0]]).map(v=>(v[0]/10).toFixed(2)+','+(v[1]/10).toFixed(2)).join(' '),p={x:0,y:0,o},f=_mmFeat(p);
  if(f)return s.ft={hc:f.hc*10,ua:f.ua*10,d:f.ua>f.hc?1:-1};const h=_mmHem(p);return s.ft=h==null?null:{hc:h*10,ua:null,d:h*10<s.w/2?1:-1};}
function _sp(){const m=_mk,p=m?.sp;if(!p||!(p.F>=5))return null;const g=String(p.grp||'').split(',').map(x=>x.split('+').map(t=>t.trim().toUpperCase()).filter(Boolean)).filter(x=>x.length);return{F:p.F,tol:p.tol,te:Math.max(m.R/2+.01,p.tol/2),g};}
// קבוצה של סוג חלק אחד (שני שרוולים): קצה המכפלת עצמו — יציב יותר מהפינה (בשרוול של 14778 הפינה זזה 3 מ"מ בין ימין לשמאל)
function _spRf(s,k,P){const f=_spFt(s);return f&&P.g[+k.split('|')[0]].length===1?{hc:f.d>0?0:s.w,d:f.d}:f;}
function _spKey(it,P){const b=_mk.base[it.p],t=_mkType(b).toUpperCase(),i=P.g.findIndex(x=>x.includes(t));return i<0?null:i+'|'+b.sz;}
const _spDev=(d,F)=>{const e=((d%F)+F)%F;return Math.min(e,F-e);};
// העוגן = חלק אחר מהקבוצה שכבר בשולחן. al(x) = התא הקרוב מימין (≥x) שבו החלק על הפס. null = אין אילוץ; ok:false = הכיוון הפוך
function _spAl(it,s,list){const P=_sp();if(!P)return null;const k=_spKey(it,P),f=k&&_spRf(s,k,P);if(!f)return null;const a=(list||_mk.items.filter(i=>i.on)).find(i=>i!==it&&_spKey(i,P)===k),af=a&&_spRf(_mkShape(a),k,P);if(!af)return null;
  const R=_mk.R,ph=a.ix*R+af.hc;return{ok:af.d===f.d,al:x=>{const e=(((x*R+f.hc-ph)%P.F)+P.F)%P.F;return e<=P.te||e>=P.F-P.te?x:x+Math.max(1,Math.ceil((P.F-P.te-e)/R-1e-9));}};}
// למנוע הסידור: לכל צורה hc+כיוון, לכל חלק מספר קבוצה. קבוצה שאי אפשר לשים כולה באותו כיוון (180° כבוי) ⇒ בלי דרישת כיוון
function _spNest(its,vs,shp){const P=_sp();if(!P)return null;const ft=[],ks=[],m=_mk,gk=m.items.map((it,i)=>{const k=_spKey(it,P);if(!k)return-1;its[i].forEach(s=>{ft[s]=_spRf(shp[s],k,P);});if(its[i].some(s=>!ft[s]))return-1;let j=ks.indexOf(k);if(j<0)j=ks.push(k)-1;return j;});
  const dir=ks.map((_,j)=>[1,-1].some(d=>gk.every((g,i)=>g!==j||its[i].some(s=>ft[s].d===d))));
  return{F:P.F,te:P.te,R:m.R,hc:shp.map((_,i)=>ft[i]?ft[i].hc:0),d:shp.map((_,i)=>ft[i]?ft[i].d:0),gk,dir,n:ks.length};}
// בדיקה: לכל קבוצה+מידה — הסטייה הגדולה ביותר בין שני חלקים; bad = חלקים שלא על הפס
function _spChk(){const P=_sp(),bad=new Set(),rows=[];if(!P)return{rows,bad};const by={};_mk.items.forEach(i=>{if(!i.on)return;const k=_spKey(i,P);if(k)(by[k]=by[k]||[]).push(i);});
  Object.keys(by).forEach(k=>{const l=by[k];if(l.length<2)return;const f=l.map(i=>_spRf(_mkShape(i),k,P)),x=l.map((i,j)=>f[j]?i.ix*_mk.R+f[j].hc:null);let dv=0,rv=false,no=f.some(v=>!v);
    for(let a=0;a<l.length;a++)for(let b=a+1;b<l.length;b++)if(f[a]&&f[b]){dv=Math.max(dv,_spDev(x[a]-x[b],P.F));if(f[a].d!==f[b].d)rv=true;}
    const er=rv||no||dv>Math.max(P.tol,2*P.te)+.05;if(er)l.forEach(i=>bad.add(i));rows.push({t:[...new Set(l.map(i=>_mkType(_mk.base[i.p])))].join('+'),s:_mk.base[l[0].p].sz,n:l.length,dv,rv,no,er});});
  rows.sort((a,b)=>a.t<b.t?-1:a.t>b.t?1:_mkSzCmp(a.s,b.s));return{rows,bad};}
const _spTx=r=>r.t+' '+r.s+': '+(r.no?'לא זוהתה המכפלת · لم يُحدد الذيل':r.rv?'חלקים בכיוונים הפוכים · اتجاهات معاكسة':'סטייה · انحراف '+(r.dv/10).toFixed(1)+' ס"מ');
// ── החלון ──
function _spDef(){const p=_stProd(),mm=p?.mrkMap,ty=[...new Set(Object.values(_mk.base).map(b=>_mkType(b)))],pk=re=>ty.filter(t=>re.test(t)),f=pk(/^(FR|FT)/i),b=pk(/^(BK|BACK)/i),s=pk(/^SL/i),au=[f.concat(b).join('+'),...s].filter(Boolean).join(', ');
  return{F:+mm?.rep>0?+mm.rep*10:'',tol:+mm?.tol>0?+mm.tol*10:3,grp:au||String(mm?.grp||'FR+BK, SL'),off:0,sv:+mm?.rep>0};}
function mkSpOpen(){const m=_mk;if(!m)return;m.spOn=!m.spOn;if(m.spOn)m.sq=m.sp?{...m.sp}:_spDef();renderMarker();}
function mkSpSet(){const m=_mk,q=m?.sq;if(!q)return;const F=+q.F||0;if(!(F>=5&&F<=1000)){showToast('הזן כל כמה ס"מ הפס חוזר (0.5–100) · أدخل تكرار الخط','var(--amber-txt)');return;}
  if(m.nest)mkNestStop();m.sp={F,tol:Math.max(1,Math.min(F/3,+q.tol||3)),grp:String(q.grp||'').slice(0,200),off:+q.off||0};m.sq={...m.sp};const P=_sp(),un=P.g.flat().filter(t=>!Object.values(m.base).some(b=>_mkType(b).toUpperCase()===t));_mkSave();renderMarker();
  showToast(un.length?'⚠ אין בשולחן חלק בשם · لا توجد قطعة باسم '+esc(un.join(', ')):_spChk().bad.size?'לחץ "🔁 סידור משופר" כדי ליישר את הפסים · اضغط "🔁 ترتيب محسّن" لمطابقة الخطوط':'✅ פסים · خطوط',un.length||_spChk().bad.size?'var(--amber-txt)':undefined,5000);}
function mkSpOff(){const m=_mk;m.sp=null;m.spOn=false;_mkSave();renderMarker();}
function _spPanel(inp){const m=_mk,q=m.sq;if(!m.spOn||!q)return'';const lb='font-size:12px;display:flex;flex-direction:column;gap:2px',cm=v=>v===''||v==null?'':+(v/10).toFixed(2);
  return'<div style="border:1px solid var(--brd);border-radius:10px;padding:10px;margin-bottom:8px"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end"><b style="font-size:13px;align-self:center">🦓 התאמת פסים · مطابقة الخطوط</b>'
    +'<label style="'+lb+'">הפס חוזר כל (ס"מ) · تكرار الخط (سم)<input type="number" min="0.5" max="100" step="0.1" value="'+cm(q.F)+'" placeholder="3.5" oninput="_mk.sq.F=this.value===\'\'?\'\':Math.round(+this.value*100)/10" style="'+inp+';width:90px"></label>'
    +'<label style="'+lb+'">סטייה מותרת (מ"מ) · السماح<input type="number" min="1" max="50" step="1" value="'+q.tol+'" oninput="_mk.sq.tol=+this.value" style="'+inp+';width:70px"></label>'
    +'<label style="'+lb+'">מה מתאימים · المجموعات<input value="'+esc(q.grp)+'" dir="ltr" oninput="_mk.sq.grp=this.value" style="'+inp+';width:150px"></label>'
    +'<label style="'+lb+'">הזזת קווי הפסים (ס"מ) · إزاحة الخطوط<input type="number" step="0.1" value="'+cm(q.off)+'" oninput="_mk.sq.off=Math.round(+this.value*100)/10" style="'+inp+';width:70px"></label>'
    +'<button class="btn primary" style="font-size:12px" onclick="mkSpSet()">✔ הפעל · تفعيل</button>'+(m.sp?'<button class="btn" style="font-size:12px" onclick="mkSpOff()">✕ בלי פסים · إلغاء</button>':'')+'</div>'
    +'<div style="font-size:12px;color:var(--txt3);margin-top:6px">'+(q.sv?'✓ המרחק נלקח ממפת הפריסה של ההזמנה. · المسافة من خريطة الفرش.<br>':'')+'מודדים על הבד מתחילת פס עד תחילת אותו פס שוב. FR+BK = חזית וגב של אותה מידה על אותו פס, לפי פינת המכפלת בתפר הצד. רק לפסים לרוחב הבד. אחרי ההפעלה לוחצים "🔁 סידור משופר".<br>قِس من بداية الخط إلى بداية نفس الخط التالي. FR+BK = الأمام والخلف على نفس الخط. ثم اضغط "🔁 ترتيب محسّن".</div></div>';}
function _spHtml(){const P=_sp();if(!P)return'';const c=_spChk(),w=c.rows.filter(r=>r.er);if(!c.rows.length)return'<div style="font-size:13px;margin-bottom:6px">🦓 '+(P.F/10)+' ס"מ</div>';
  return'<div style="font-size:13px;font-weight:700;margin-bottom:6px;color:'+(w.length?'#c2410c':'var(--green-txt)')+'">🦓 '+(w.length?'לא על אותו פס · ليست على نفس الخط — '+w.map(r=>esc(_spTx(r))).join(' · '):'כל החלקים על אותו פס ✓ · كل القطع متطابقة (סטייה עד '+(Math.max(...c.rows.map(r=>r.dv))/10).toFixed(1)+' ס"מ)')+'</div>';}
// ציור על המסך: פס כהה בחצי מהמחזור + קו המכפלת בכל חלק שבקבוצה
function _spDraw(x,z,Lv){const m=_mk,P=_sp();if(!P)return;const o=((m.sp.off%P.F)+P.F)%P.F;x.fillStyle='rgba(20,40,70,.13)';for(let t=o-P.F;t<Lv;t+=P.F){const a=Math.max(0,t);x.fillRect(a,0,Math.max(0,Math.min(Lv,t+P.F/2)-a),m.W);}
  if(m.drag)return;const bd=_spChk().bad;m.items.forEach(it=>{const k=it.on&&_spKey(it,P);if(!k)return;const s=_mkShape(it),f=_spRf(s,k,P);if(!f)return;const X=it.ix*m.R+f.hc,Y=it.iy*m.R;x.strokeStyle=bd.has(it)?'#e8590c':'#0b7a3e';x.lineWidth=(bd.has(it)?4:2)/z;x.beginPath();x.moveTo(X,Y+s.h*.04);x.lineTo(X,Y+s.h*.96);x.stroke();});}
// קווי הפס (x) באורך L
function _spXs(L){const P=_sp(),o=[];if(P)for(let t=((_mk.sp.off%P.F)+P.F)%P.F;t<=L;t+=P.F)o.push(t);return o;}
// פלוטר/PDF: סימון 8 מ"מ בשני צדי הבד בכל פס — לפורס, ליישר את הבד. לא בתוך חלק (שלא ייראה כמו פיק)
function _spTick(L){const m=_mk,o=[];_spXs(L).forEach(x=>[[0,8],[m.W-8,m.W]].forEach(([a,b])=>{if(![a+1,a+4,b-1].some(y=>_mkAt(x,y)))o.push([[x,a],[x,b]]);}));return o;}
const _spSvg=L=>_spXs(L).map(x=>'<line x1="'+x.toFixed(1)+'" y1="0" x2="'+x.toFixed(1)+'" y2="'+_mk.W+'" stroke="#14284a" stroke-opacity=".35" stroke-width="'+(L/1500)+'"/>').join('');
