// 🔁 סידור שולחן שמשתפר (22/12/2026, בקשת המשתמש — כמו מארקר של אופטקס): רץ ב-Web Workers עד שנגמר הזמן או "עצור", ומציג בכל רגע את השולחן הקצר ביותר.
// לכל זוג צורות נבנית פעם אחת טבלה: לכל הפרש שורות dy — אילו הפרשי x חופפים (כולל המרווח, אותו מבחן כמו _mkHit). הנחה = ה-x השמאלי הפנוי בכל שורה ⇒ אלפי סידורים לדקה בלי רשת תפוסה.
// חיפוש: סדר ההנחה + סיבוב כפוי + משקל הרוחב, עם simulated annealing. _neCore רץ בתוך ה-worker — עצמאי לגמרי (toString), בלי משתנים מבחוץ.
function _neCore(self){
  self.onmessage=e=>{const{sh,its,NR,ms,seed,init,gr,wt,sp}=e.data,n=its.length,NG=wt.length,EX=new Float64Array(NG),aw=its.map((v,i)=>{let a=0;for(let g=gr[i];g<NG;g++)a+=wt[g];return a*sh[v[0]].ar;}); // gr = קבוצת המדרגה, wt = משקל כל אורך (סכום 1). בלי מדרגות: הכל 0 ו-[1]
    const cost=ps=>{EX.fill(0);for(let k=0;k<n;k++){const p=ps[k],r=p.x+sh[p.s].cw,g=gr[p.i];if(r>EX[g])EX[g]=r;}let m=0,c=0;for(let g=0;g<NG;g++){if(EX[g]>m)m=EX[g];c+=wt[g]*m;}return c;};let rs=seed*7919+17;
    const rnd=()=>{rs=(rs+0x6D2B79F5)|0;let t=Math.imul(rs^rs>>>15,1|rs);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;},ri=k=>Math.floor(rnd()*k);
    const SEEN=new Uint8Array(NR+1),CY=new Int32Array(NR+1),NS=sh.length,tab=new Array(NS*NS);
    // a = המונח, b = החדש; dy=by-ay מ-(-(chB-1)-g) ⇒ [off, lo.., hi..]
    const mk=(a,b)=>{const A=sh[a],B=sh[b],g=A.g,d0=-(B.ch-1)-g,nd=A.di.length+B.ch-1,ix=new Int32Array(nd+1),v=[];
      for(let q=0;q<nd;q++){const dy=q+d0,L=[];ix[q]=v.length;
        for(let j=Math.max(0,-g-dy),J=Math.min(B.ch-1,A.di.length-1-g-dy);j<=J;j++){const ra=A.di[j+dy+g],rb=B.ra[j];
          for(let s=0;s<ra.length;s+=2)for(let t=0;t<rb.length;t+=2){const lo=ra[s]-rb[t+1],hi=ra[s+1]-rb[t];let k=0;
            for(;k<L.length;k+=2)if(lo<=L[k+1]+1&&hi>=L[k]-1){if(lo<L[k])L[k]=lo;if(hi>L[k+1])L[k+1]=hi;break;}
            if(k>=L.length)L.push(lo,hi);}}
        if(L.length>2){const P=[];for(let k=0;k<L.length;k+=2)P.push([L[k],L[k+1]]);P.sort((x,y)=>x[0]-y[0]);let c=P[0];for(let k=1;k<P.length;k++){if(P[k][0]<=c[1]+1)c[1]=Math.max(c[1],P[k][1]);else{v.push(c[0],c[1]);c=P[k];}}v.push(c[0],c[1]);}
        else if(L.length)v.push(L[0],L[1]);}
      ix[nd]=v.length;return{d0,nd,ix,v:Int32Array.from(v)};};
    const get=(a,b)=>tab[a*NS+b]||(tab[a*NS+b]=mk(a,b));
    // הנחת סדר מ-k0 (הקידומת כבר ב-ps). מחזיר ערך (אורך + משקל קטן לממוצע הקצוות) או Infinity אם חרג מ-lim
    const run=(or,fv,be,up,ps,k0,lim)=>{let mx=0,sm=0;for(let k=0;k<k0;k++){const p=ps[k],r=p.x+sh[p.s].cw;if(r>mx)mx=r;sm+=r*aw[p.i];}
      const T=[],Q=[],U=[],V=[],D=[],ST=8,GP=sp?new Float64Array(sp.n):null,GD=sp?new Int8Array(sp.n):null; // 🦓 GP/GD = מקום הפס וכיוון המכפלת לפי החלק הראשון שהונח בקבוצה
      const anc=p=>{const g=sp.gk[p.i];if(g>=0&&!GD[g]){GD[g]=sp.d[p.s];GP[g]=p.x*sp.R+sp.hc[p.s];}};if(sp)for(let k=0;k<k0;k++)anc(ps[k]);
      for(let k=k0;k<n;k++){const it=or[k],vs=its[it],g0=sp?sp.gk[it]:-1,an=g0>=0&&GD[g0]!==0,dv=an&&sp.dir[g0],f=dv?-1:fv[it];let bs=Infinity,bx=0,by=0,bv=-1;
        for(let w=0;w<vs.length;w++){if(f>=0&&w!==f%vs.length)continue;const s=vs[w],S=sh[s],W=be*S.cw;if(S.ch>NR||(dv&&sp.d[s]!==GD[g0]))continue;const po=an?sp.hc[s]-GP[g0]:0;
          for(let q=0;q<k;q++)T[q]=get(ps[q].s,s);
          // שורות לבדיקה: דליל (כל ST) + מגע מדויק עם שכנים, ואז דיוק סביב הטובה ביותר
          const Y=NR-S.ch,ud=up[it];let nc=0;SEEN.fill(0,0,Y+1);const add=y=>{if(y>=0&&y<=Y&&!SEEN[y]){SEEN[y]=1;CY[nc++]=y;}};
          add(ud?Y:0);add(ud?0:Y);for(let q=0;q<k;q++){const z=ps[q],Z=sh[z.s];add(z.y+Z.ch+Z.g);add(z.y-S.ch-Z.g);}for(let y=0;y<=Y;y+=ST)add(ud?Y-y:y);
          let rf=0;
          for(let yy=0;;yy++){if(yy>=nc){if(rf||bv!==s)break;rf=1;const b=by;for(let d=1;d<ST;d++){add(ud?b+d:b-d);add(ud?b-d:b+d);}if(yy>=nc)break;}
            const y=CY[yy];let c=0;
            for(let q=0;q<k;q++){const t=T[q],d=y-ps[q].y-t.d0;if(d<0||d>=t.nd)continue;const a=t.ix[d],b=t.ix[d+1];if(a<b){U[c]=a;V[c]=b;D[c]=ps[q].x;Q[c++]=t.v;}}
            let x=0,go=true;const xm=bs-W;
            while(go&&x<=xm){go=false;if(an){const e=(((x*sp.R+po)%sp.F)+sp.F)%sp.F;if(e>sp.te&&e<sp.F-sp.te)x+=Math.max(1,Math.ceil((sp.F-sp.te-e)/sp.R-1e-9));}for(let q=0;q<c;q++){const v=Q[q],o=D[q];for(let i=U[q];i<V[q];i+=2)if(x>=o+v[i]&&x<=o+v[i+1]){x=o+v[i+1]+1;go=true;}}}
            if(x<xm||(x===xm&&bv===s&&(ud?y>by:y<by))){bs=x+W;bx=x;by=y;bv=s;}}}
        if(bv<0)return Infinity;const r=bx+sh[bv].cw;if(r>lim)return Infinity;ps[k]={i:it,s:bv,x:bx,y:by};if(g0>=0&&!an)anc(ps[k]);if(r>mx)mx=r;sm+=r*aw[it];}
      const L=NG>1?cost(ps):mx;return{L,mx,o:L+0.35*sm/AR};};
    let AR=0;aw.forEach(v=>{AR+=v;});const LM=NG>1?1.12:1.06;
    const t0=Date.now();let or=init.slice(),fv=new Array(n).fill(-1),up=new Array(n).fill(0),be=1,ps=[],cur=run(or,fv,be,up,ps,0,1e9),ev=1;
    if(cur===Infinity){self.postMessage({done:1,fail:1});return;}
    let B={L:cur.L,mx:cur.mx,o:cur.o,or:or.slice(),fv:fv.slice(),up:up.slice(),be,ps:ps.slice()},last=0,since=0,lp=0;
    const post=()=>self.postMessage({L:B.L,ps:B.ps.map(p=>[p.i,p.s,p.x,p.y]),ev});post();
    const step=()=>{const e0=Date.now();
      while(Date.now()-e0<120){const fr=(Date.now()-t0)/ms;if(fr>=1){self.postMessage({done:1,ev});return;}
        const T=cur.L*0.004*Math.pow(0.08,fr);let k0=0;const o2=or.slice(),f2=fv.slice(),u2=up.slice();let b2=be;const m=rnd();
        if(m<.42){const a=ri(n),b=ri(n);if(a===b)continue;[o2[a],o2[b]]=[o2[b],o2[a]];k0=Math.min(a,b);}
        else if(m<.72){const a=ri(n),b=ri(n);if(a===b)continue;const v=o2.splice(a,1)[0];o2.splice(b,0,v);k0=Math.min(a,b);}
        else if(m<.86){const a=ri(n);f2[o2[a]]=ri(its[o2[a]].length+1)-1;k0=a;}
        else if(m<.95){const a=ri(n);u2[o2[a]]=u2[o2[a]]?0:1;k0=a;}
        else b2=[0,.3,.6,1,1,1.3][ri(6)];
        const p2=ps.slice(0,k0),r=run(o2,f2,b2,u2,p2,k0,cur.mx*LM);ev++;since++;
        if(r!==Infinity&&(r.o<=cur.o||rnd()<Math.exp((cur.o-r.o)/T))){or=o2;fv=f2;up=u2;be=b2;ps=p2;cur=r;
          if(r.o<B.o-1e-9){const imp=r.L<B.L;B={L:r.L,mx:r.mx,o:r.o,or:or.slice(),fv:fv.slice(),up:up.slice(),be,ps:ps.slice()};since=0;if(imp)post();}}
        if(since>2500){since=0;or=B.or.slice();fv=B.fv.slice();up=B.up.slice();be=B.be;ps=B.ps.slice();cur={L:B.L,mx:B.mx,o:B.o};}
      }
      self.postMessage({ev});setTimeout(step,0);};
    step();};
}
// הרצה: כל worker מתחיל מסדר אחר; השולחן הקצר מכולם מוצג מיד. כל פעולת עריכה (דרך _mkSave) עוצרת ושומרת את מה שנמצא. התוצאה לעולם לא ארוכה מהסידור שהיה.
function mkNest(){
  const m=_mk;if(!m||m.nest)return;if(!m.items.length)return;
  if(m.items.some(i=>i.on&&(i.t||i.man))&&!confirm('הסידור יזיז גם חלקים שסידרת ידנית (אפשר לחזור עם ↶). להמשיך? · سيتم تحريك القطع المرتّبة يدوياً أيضاً (يمكن التراجع ↶). متابعة؟'))return;
  const ms=(+document.getElementById('mk-nt')?.value||1)*60000,ids={},sh=[],vs=[],shp=[];try{localStorage.setItem('txops_mk_nt',String(ms/60000));}catch(e){}
  const its=m.items.map(it=>{const o=[];for(const r of(m.rot?[0,1]:[it.r||0]))for(const f of(m.mir?[0,1]:[it.f||0])){const k=it.p+'|'+r+'|'+f;
    if(ids[k]===undefined){const s=_mkShape({p:it.p,r,f,t:0});if(!s)continue;ids[k]=sh.length;vs.push({r,f});shp.push(s);sh.push({cw:s.cw,ch:s.ch,g:s.g,ar:m.base[it.p].ar,ra:s.ra.rows.map(v=>v.flat()),di:s.di.map(v=>v.flat())});}
    o.push(ids[k]);}return o;});
  const big=m.items.filter((it,i)=>!its[i].some(s=>sh[s].ch<=m.NR));if(big.length){showToast('⚠ '+esc(m.base[big[0].p].n)+' לא נכנס ברוחב הבד · لا تدخل في عرض القماش','var(--amber-txt)');return;}
  const sp=_spNest(its,vs,shp),ok0=m.items.every(i=>i.on)&&!_mkBad().size&&!_spChk().bad.size,L0=ok0?_mkCost(_stR):Infinity,P=_stp(),gr=m.items.map(i=>P?_stGrp(i,P):0),wt=P?P.wt.map(v=>v/P.lv[0]):[1];
  const A=i=>sh[its[i][0]],key=[i=>A(i).ar,i=>A(i).ch,i=>A(i).cw],nw=Math.max(1,Math.min(3,(navigator.hardwareConcurrency||2)-1)),url=URL.createObjectURL(new Blob(['('+_neCore+')(self)'],{type:'text/javascript'}));
  const N=m.nest={wk:[],t0:Date.now(),ms,L0,best:Infinity,ev:[],done:0};
  const fin=()=>{if(m.nest===N&&++N.done>=N.wk.length)mkNestStop();};
  try{for(let w=0;w<nw;w++){const k=new Worker(url);N.wk.push(k);k.onerror=e=>{console.error('nest',e.message);fin();};
    k.onmessage=e=>{const d=e.data;if(m.nest!==N||_mk!==m)return;if(d.ev)N.ev[w]=d.ev;if(d.done){fin();return;}
      if(!d.ps||d.L>=N.best)return;N.best=d.L;const rt=new Map(d.ps.map(p=>[m.items[p[0]],p[2]*m.R+_mkShape({p:m.items[p[0]].p,...vs[p[1]],t:0}).w])),len=_mkCost(i=>rt.get(i));if(len>=N.L0-.05)return;
      d.ps.forEach(([i,s,x,y])=>{Object.assign(m.items[i],vs[s],{t:0,ix:x,iy:y,on:1,man:0});});N.hit=1;m.sel=null;m.z=0;_mkDraw();_mkSide();};
    k.postMessage({sh,its,gr,wt,sp,NR:m.NR,ms,seed:w+1,init:its.map((_,i)=>i).sort((a,b)=>gr[a]-gr[b]||key[w%3](b)-key[w%3](a)||a-b)});}}
  catch(e){console.error(e);N.wk.forEach(k=>k.terminate());m.nest=null;URL.revokeObjectURL(url);mkAuto(true);return;}
  URL.revokeObjectURL(url);m.clr=false;m.vl=0;N.iv=setInterval(()=>{if(_mk!==m||m.nest!==N){clearInterval(N.iv);return;}_mkNestBar();},500);_mkNestBar();
}
function _mkNestKill(){const N=_mk?.nest;if(!N)return null;N.wk.forEach(k=>k.terminate());clearInterval(N.iv);_mk.nest=null;_mkNestBar();return N;}
function mkNestStop(){const N=_mkNestKill();if(!N)return;_mkSave();_mkDraw();_mkSide();
  const c=_mkCost(_stR),P=_stp();showToast(N.hit?'✅ '+(P?'בד לכל השכבות · القماش لكل الطبقات ':'')+(c/1000).toFixed(P?1:2)+' m'+(N.L0<1e9?' (היה · كان '+(N.L0/1000).toFixed(P?1:2)+')':''):'הסידור הקיים קצר יותר — נשאר כמו שהוא · الترتيب الحالي أقصر — بقي كما هو',N.hit?undefined:'var(--amber-txt)');}
function _mkNestBar(){const e=document.getElementById('mk-nb'),b=document.getElementById('mk-ng'),N=_mk?.nest;if(b)b.style.display=N?'none':'';if(!e)return;
  if(!N){e.style.display='none';e.innerHTML='';return;}
  const l=Math.max(0,Math.ceil((N.ms-(Date.now()-N.t0))/1000)),p=Math.min(100,(Date.now()-N.t0)/N.ms*100);e.style.display='flex';
  if(!e.firstChild)e.innerHTML='<button class="btn" style="font-size:13px;background:#c0392b;color:#fff;border-color:#c0392b" onclick="mkNestStop()">⏹ עצור ושמור · إيقاف وحفظ</button><div style="flex:1;min-width:120px;height:8px;border-radius:4px;background:var(--brd);overflow:hidden"><div id="mk-np" style="height:100%;background:#e8590c"></div></div><span id="mk-nx" style="font-size:12px"></span>';
  document.getElementById('mk-np').style.width=p+'%';
  document.getElementById('mk-nx').textContent='🔁 משפר… · يتحسّن… '+Math.floor(l/60)+':'+String(l%60).padStart(2,'0')+' · '+N.ev.reduce((a,b)=>a+(b||0),0).toLocaleString('en')+' ניסיונות · محاولة';}
// ── ↶ בטל / ↷ שחזר: _mkSave שומר את המצב הקודם בכל שינוי (כולל כמויות החלקים) ──
const _mkSnap=()=>{const m=_mk;return JSON.stringify({W:m.W,gap:m.gap,sets:m.sets,ss:m.ss,pl:m.pl||null,sp:m.sp||null,rot:m.rot,mir:m.mir,gd:m.gd,clr:m.clr,q:Object.fromEntries(_ps.pcs.map(p=>[p.id,p.q||1])),
  items:m.items.map(it=>({p:it.p,k:it.k,on:it.on?1:0,x:Math.round(it.ix*m.R*10)/10,y:Math.round(it.iy*m.R*10)/10,r:it.r,f:it.f,t:it.t,man:it.man?1:0}))});};
function _mkHist(s){const m=_mk;if(m.last&&m.last!==s){m.un.push(m.last);if(m.un.length>60)m.un.shift();m.re=[];}m.last=s;_mkHBtn();}
function _mkHBtn(){const m=_mk;[['mk-un',m.un],['mk-re',m.re]].forEach(([i,l])=>{const b=document.getElementById(i);if(b){b.disabled=!l.length;b.style.opacity=l.length?1:.4;}});}
function mkUndo(d){const m=_mk;if(!m||m.drag||m.gdr)return;if(m.nest)mkNestStop();const a=d>0?m.re:m.un,b=d>0?m.un:m.re;if(!a.length)return;
  b.push(m.last);const s=a.pop(),o=JSON.parse(s);['W','gap','sets','ss','pl','sp','rot','mir','gd','clr'].forEach(k=>{m[k]=o[k];});
  _ps.pcs.forEach(p=>{if(o.q[p.id]&&(p.q||1)!==o.q[p.id]){p.q=o.q[p.id];m.qch=true;}});if(m.qch)_psSave();
  m.sel=m.gs=null;m.items=o.items.map(({x,y,...i})=>({...i,x,y,ix:undefined,iy:undefined}));_mkSetR();_mkSync();m.last=s;_mkSave();renderMarker();}
document.addEventListener('keydown',e=>{if(!_mk||!(e.ctrlKey||e.metaKey)||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName||'')&&e.target.type!=='checkbox')return;
  const z=e.code==='KeyZ',y=e.code==='KeyY';if(!z&&!y)return;e.preventDefault();mkUndo(y||e.shiftKey?1:-1);});
// ── 👕 סטים לכל מידה (m.ss[מידה], חסר = m.sets) + מונה חסר/מיותר ──
const _mkSetsOf=sz=>_mk.ss?.[sz]??_mk.sets;
// _mkSync מוריד את המספרים האחרונים: קודם מה שבמגש, אחר כך מה שהונח אחרון
function _mkOrdK(ps,last){const m=_mk,w=i=>i===last?2:i.on?0:1;ps.forEach(q=>m.items.filter(i=>i.p===q.id).sort((a,b)=>w(a)-w(b)||a.k-b.k).forEach((i,k)=>{i.k=k;}));}
function mkSizeSet(sz,v){const m=_mk;if(!m)return;v=Math.max(0,Math.min(50,parseInt(v)||0));_mkOrdK(_ps.pcs.filter(q=>m.base[q.id].sz===sz));m.ss={...m.ss,[sz]:v};_mkSync();_mkSave();renderMarker();}
const _mkType=b=>b.sz?b.n.trim().replace(/\s+\S+$/,''):b.n;
function _mkMode(l){const c={};let b=0,n=0;l.forEach(v=>{const k=(c[v]=(c[v]||0)+1);if(k>n||(k===n&&v>b)){n=k;b=v;}});return b;}
// אותו צד או תמונת ראי? מרחק ממוצע בין המתארים (0°/180° מול מראה). 0 = סימטרי / לא ברור
function _mkSame(a,b){const c=P=>{const[a0,a1,b0,b1]=_psBB(P);return P.map(v=>[v[0]-(a0+a1)/2,v[1]-(b0+b1)/2]);},A=c(a),B=c(b),
    ds=(X)=>{let t=0,n=0;for(let i=0;i<A.length;i++){const u=A[i],v=A[(i+1)%A.length],k=Math.max(1,Math.round(Math.hypot(v[0]-u[0],v[1]-u[1])/15));
      for(let j=0;j<k;j++){const px=u[0]+(v[0]-u[0])*j/k,py=u[1]+(v[1]-u[1])*j/k;let d=1e9;for(let q=0;q<X.length;q++){const[x1,y1]=X[q],[x2,y2]=X[(q+1)%X.length],dx=x2-x1,dy=y2-y1,s=Math.max(0,Math.min(1,((px-x1)*dx+(py-y1)*dy)/(dx*dx+dy*dy||1)));d=Math.min(d,Math.hypot(px-x1-s*dx,py-y1-s*dy));}t+=d;n++;}}return t/n;},
    S=Math.min(ds(B),ds(B.map(v=>[-v[0],-v[1]]))),M=Math.min(ds(B.map(v=>[v[0],-v[1]])),ds(B.map(v=>[-v[0],v[1]])));return Math.abs(S-M)<1?0:S<M?1:-1;}
// טבלת חלק × מידה: כמה בשולחן, כמה בסט, וכמה אמור להיות לפי שאר המידות (14778: שרוול 0 חסר, שרוול 5 כפול)
function _mkCount(){const m=_mk,ty=[],sz=[],n={},on={};m.items.forEach(i=>{const b=m.base[i.p];if(!b.sz)return;const t=_mkType(b);if(!ty.includes(t))ty.push(t);if(!sz.includes(b.sz))sz.push(b.sz);const k=t+'|'+b.sz;n[k]=(n[k]||0)+1;if(i.on)on[k]=(on[k]||0)+1;});
  sz.sort(_mkSzCmp);const g=(t,s)=>n[t+'|'+s]||0,mn={},u={},ex={},w=[];
  if(ty.length>1&&sz.length>1){sz.forEach(s=>{mn[s]=Math.min(...ty.map(t=>g(t,s)).filter(Boolean));});ty.forEach(t=>{u[t]=_mkMode(sz.map(s=>g(t,s)/mn[s]).filter(Boolean));});
    const vt=s=>ty.map(t=>Math.round(g(t,s)/u[t])).filter(Boolean),tp=_mkMode(sz.map(s=>_mkMode(vt(s)))); // תיקו ⇒ הכמות הנפוצה בשאר המידות
    sz.forEach(s=>{const v=vt(s),b=v.reduce((a,x)=>{const c=y=>v.filter(q=>q===y).length;return c(x)>c(a)||(c(x)===c(a)&&Math.abs(x-tp)<Math.abs(a-tp))?x:a;},v[0]||1);ty.forEach(t=>{const d=g(t,s)-Math.round(b*u[t]);if(d){ex[t+'|'+s]=d;w.push(t+' '+s+(d>0?' מיותר · زائد ':' חסר · ناقص ')+Math.abs(d));}});});
    ty.forEach(t=>{const lr={};sz.forEach(s=>{const l=m.items.filter(i=>m.base[i.p].sz===s&&_mkType(m.base[i.p])===t);if(l.length<2||l.length>12)return;const P=i=>{const p=m.base[i.p].pts;return i.f?p.map(v=>[v[0],-v[1]]):p;},c=m.hc=m.hc||{};let a=1,b=0;
        for(let k=1;k<l.length;k++){const q=l[0].p+'|'+l[0].f+'|'+l[k].p+'|'+l[k].f,h=c[q]??(c[q]=_mkSame(P(l[0]),P(l[k])));if(!h)return;if(h>0)a++;else b++;}lr[s]=[a,b];});
      if(Object.values(lr).some(v=>v[0]===v[1]))sz.forEach(s=>{const v=lr[s];if(v&&v[0]!==v[1]&&!ex[t+'|'+s]){ex[t+'|'+s]='LR';w.push(t+' '+s+' — לא זוג ימין+שמאל · ليست زوج يمين+يسار');}});});}
  return{ty,sz,n,on,ex,w};}
function _mkCntHtml(){const c=_mkCount(),m=_mk;if(!c.ty.length||c.sz.length+c.ty.length<3)return'';const td='border:1px solid var(--brd);padding:4px 8px;text-align:center';
  return '<div style="font-size:13px;font-weight:700;margin:10px 0 4px">👕 כמה מכל חלק — בשולחן / סה"כ · عدد القطع — على الطاولة / المجموع</div><div style="overflow-x:auto"><table style="border-collapse:collapse;font-size:13px"><tr><th style="'+td+'"></th>'+c.sz.map(s=>'<th style="'+td+'">'+esc(s)+'</th>').join('')+'</tr>'
    +c.ty.map(t=>'<tr><th style="'+td+'" dir="ltr">'+esc(t)+'</th>'+c.sz.map(s=>{const k=t+'|'+s,n=c.n[k]||0,o=c.on[k]||0,x=c.ex[k];return'<td style="'+td+(x?';background:#fde2e0;color:#a51d14;font-weight:700':o<n?';color:var(--amber-txt);font-weight:700':'')+'"><span dir="ltr">'+o+'/'+n+'</span>'+(x==='LR'?'<br>⇋?':x?'<br>'+(x>0?'מיותר · زائد ':'חסר · ناقص ')+Math.abs(x):'')+'</td>';}).join('')+'</tr>').join('')+'</table></div>'
    +(c.w.length?'<div style="font-size:13px;color:#c0392b;font-weight:700;margin-top:4px">⚠ '+c.w.map(esc).join(' · ')+'</div>':'');}
function _mkSzRow(inp){const m=_mk,l=[...new Set(Object.values(m.base).map(b=>b.sz).filter(Boolean))].sort(_mkSzCmp);if(!l.length)return'';
  return '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;font-size:12px"><b>👕 סטים לכל מידה · أطقم لكل مقاس</b>'+l.map(s=>'<label style="display:flex;align-items:center;gap:4px">'+esc(s)+'<input type="number" min="0" max="50" value="'+_mkSetsOf(s)+'" onchange="mkSizeSet(\''+s+'\',this.value)" style="'+inp+';width:52px"></label>').join('')+'</div>';}
