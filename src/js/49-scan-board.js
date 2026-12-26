// ─── 🎯 לוח סריקה לשבלונות (26/12/2026, בקשת המשתמש) ─────────────────────────
// משטח שחור מט קבוע (שולחן או לוח עומד) עם 8 סימונים מודפסים מסביב, ומצלמה מולו (טלפון / USB) — במקום דף A4 וסימון 4 פינות.
// כיול פעם אחת: צילום + מרחקים בסרט מידה בין מרכזי הסימונים ⇒ מיקום כל סימון על הלוח (appSettings/patBoard, מנהל כותב; עותק ב-localStorage txops_bd).
// כל צילום מחושב מחדש לפי הסימונים (הומוגרפיה + עיוות עדשה k1,k2) ⇒ מצלמה שזזה לא מקלקלת; סימון שזז ⇒ אזהרה.
// הסימון: ריבוע שחור 80 מ"מ על מדבקה לבנה 100 מ"מ, 6×6 תאים = מסגרת + קוד 4×4 (ביט 1 = לבן). גודל ההדפסה האמיתי מחושב בכיול (a).
const BD_CODES=[0x838c,0x2cfd,0x023d,0xe3a3,0xa528,0xdee1,0xe071,0x2919];
const BD_PAIRS=[[1,3],[3,5],[5,7],[7,1],[1,5],[3,7]];
const _bdRot=b=>{let r=0;for(let y=0;y<4;y++)for(let x=0;x<4;x++)if(b>>(y*4+x)&1)r|=1<<(x*4+3-y);return r;};
const _bdPop=v=>{let c=0;for(;v;v>>=1)c+=v&1;return c;};
// מערכת משוואות (גאוס עם pivot); null = לא פתיר
function _bdSolve(A,B){const n=B.length;for(let i=0;i<n;i++){let m=i;for(let r=i+1;r<n;r++)if(Math.abs(A[r][i])>Math.abs(A[m][i]))m=r;[A[i],A[m]]=[A[m],A[i]];[B[i],B[m]]=[B[m],B[i]];
  if(!(Math.abs(A[i][i])>1e-14))return null;for(let r=i+1;r<n;r++){const f=A[r][i]/A[i][i];if(!f)continue;for(let k=i;k<n;k++)A[r][k]-=f*A[i][k];B[r]-=f*B[i];}}
  for(let i=n-1;i>=0;i--){let s=B[i];for(let k=i+1;k<n;k++)s-=A[i][k]*B[k];B[i]=s/A[i][i];}return B;}
// Levenberg–Marquardt עם נגזרת מספרית
function _bdLM(f,p,it){let r=f(p),c=r.reduce((a,v)=>a+v*v,0),l=1e-3;const n=p.length;
  for(let q=0;q<it;q++){const J=[];for(let j=0;j<n;j++){const h=1e-6*Math.max(1,Math.abs(p[j])),t=p.slice();t[j]+=h;const s=f(t);J.push(s.map((v,i)=>(v-r[i])/h));}
    const N=J.map(a=>J.map(b=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s;})),g=J.map(a=>{let s=0;for(let i=0;i<a.length;i++)s-=a[i]*r[i];return s;});let ok=false,dc=0;
    for(let t=0;t<12;t++){const d=_bdSolve(N.map((a,i)=>a.map((v,k)=>i===k?v*(1+l)+1e-12:v)),g.slice());
      if(d){const np=p.map((v,i)=>v+d[i]),nr=f(np),nc=nr.reduce((a,v)=>a+v*v,0);if(nc<c){dc=c-nc;p=np;r=nr;c=nc;l=Math.max(1e-9,l/5);ok=true;break;}}l*=6;}
    if(!ok||dc<1e-9*c)break;}
  return{p,c};}
// לוח (מ"מ) ⇒ פיקסל: h (8), k1,k2 סביב מרכז התמונה, R = חצי אלכסון
function _bdProj(m,x,y){const h=m.h,X=x/1000,Y=y/1000,w=h[6]*X+h[7]*Y+1,u=(h[0]*X+h[1]*Y+h[2])/w,v=(h[3]*X+h[4]*Y+h[5])/w,r=u*u+v*v,d=1+m.k[0]*r+m.k[1]*r*r;return[m.cx+m.R*u*d,m.cy+m.R*v*d,w];}
const _bdCam=(W,H)=>({cx:W/2,cy:H/2,R:Math.hypot(W,H)/2});
function _bdHls(B,P,cam){const A=Array.from({length:8},()=>new Array(8).fill(0)),b=new Array(8).fill(0);
  B.forEach((q,i)=>{const x=q[0]/1000,y=q[1]/1000,u=(P[i][0]-cam.cx)/cam.R,v=(P[i][1]-cam.cy)/cam.R;
    [[[x,y,1,0,0,0,-u*x,-u*y],u],[[0,0,0,x,y,1,-v*x,-v*y],v]].forEach(([r,t])=>{for(let a=0;a<8;a++){b[a]+=r[a]*t;for(let c=0;c<8;c++)A[a][c]+=r[a]*r[c];}});});
  return _bdSolve(A,b);}
const BD_C=[[-1,-1],[1,-1],[1,1],[-1,1]];
const _bdCor=(q,a)=>{const c=Math.cos(q[2]),s=Math.sin(q[2]);return BD_C.map(([x,y])=>[q[0]+a*(x*c-y*s),q[1]+a*(x*s+y*c)]);};
const _bdGray=cv=>{const W=cv.width,H=cv.height,d=cv.getContext('2d').getImageData(0,0,W,H).data,g=new Uint8Array(W*H);for(let i=0,o=0;i<g.length;i++,o+=4)g[i]=(d[o]*77+d[o+1]*150+d[o+2]*29)>>8;return g;};
// איתור הסימונים: סף מקומי בתמונה מוקטנת ⇒ כתמים כהים שהם מרובע ⇒ קווי השפה בדיוק תת-פיקסל בתמונה המלאה ⇒ קוד. קואורדינטות רציפות (מרכז פיקסל = +0.5)
function _bdDetect(g,W,H){
  const f=Math.max(1,Math.ceil(Math.max(W,H)/1600)),w=Math.floor(W/f),h=Math.floor(H/f),n=w*h,s=new Uint8Array(n);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let t=0;for(let j=0;j<f;j++)for(let i=0;i<f;i++)t+=g[(y*f+j)*W+x*f+i];s[y*w+x]=t/(f*f);}
  const bs=Math.max(8,Math.round(Math.max(w,h)/64)),bw=Math.ceil(w/bs),bh=Math.ceil(h/bs),lo=new Uint8Array(bw*bh).fill(255),hi=new Uint8Array(bw*bh),th=new Float32Array(bw*bh);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const b=Math.floor(y/bs)*bw+Math.floor(x/bs),v=s[y*w+x];if(v<lo[b])lo[b]=v;if(v>hi[b])hi[b]=v;}
  for(let y=0;y<bh;y++)for(let x=0;x<bw;x++){let a=255,b=0;for(let j=Math.max(0,y-2);j<=Math.min(bh-1,y+2);j++)for(let i=Math.max(0,x-2);i<=Math.min(bw-1,x+2);i++){const o=j*bw+i;if(lo[o]<a)a=lo[o];if(hi[o]>b)b=hi[o];}th[y*bw+x]=b-a<40?-1:(a+b)/2;}
  const m=new Uint8Array(n),lab=new Int32Array(n),st=new Int32Array(n);for(let y=0;y<h;y++)for(let x=0;x<w;x++)m[y*w+x]=s[y*w+x]<th[Math.floor(y/bs)*bw+Math.floor(x/bs)]?1:0;
  const mn=Math.max(14,Math.max(w,h)*.012),mx=Math.max(w,h)*.3,out=[];let nl=0;
  const at=(x,y)=>{x-=.5;y-=.5;const i=Math.floor(x),j=Math.floor(y);if(i<0||j<0||i>=W-1||j>=H-1)return-1;const a=x-i,b=y-j,o=j*W+i;return(g[o]*(1-a)+g[o+1]*a)*(1-b)+(g[o+W]*(1-a)+g[o+W+1]*a)*b;};
  for(let i=0;i<n;i++)if(m[i]&&!lab[i]){nl++;let sp=0,a=0,x0=w,x1=0,y0=h,y1=0;st[sp++]=i;lab[i]=nl;
    while(sp){const o=st[--sp],x=o%w,y=(o-x)/w;a++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
      if(x>0&&m[o-1]&&!lab[o-1]){lab[o-1]=nl;st[sp++]=o-1;}if(x<w-1&&m[o+1]&&!lab[o+1]){lab[o+1]=nl;st[sp++]=o+1;}
      if(y>0&&m[o-w]&&!lab[o-w]){lab[o-w]=nl;st[sp++]=o-w;}if(y<h-1&&m[o+w]&&!lab[o+w]){lab[o+w]=nl;st[sp++]=o+w;}}
    const bx=x1-x0+1,by=y1-y0+1;if(bx<mn||by<mn||bx>mx||by>mx||bx/by>2.5||by/bx>2.5||a<bx*by*.2)continue;
    const T=_psTrace(lab,w,h,nl,i%w,Math.floor(i/w));if(T.length<20)continue;
    const far=(p,c)=>{let b=-1,r=null;p.forEach(q=>{const d=(q[0]-c[0])**2+(q[1]-c[1])**2;if(d>b){b=d;r=q;}});return r;};
    const ct=[(x0+x1)/2,(y0+y1)/2],A=far(T,ct),C=far(T,A),dx=C[0]-A[0],dy=C[1]-A[1],L=Math.hypot(dx,dy);let B=null,D=null,mb=0,md=0;
    T.forEach(q=>{const d=((q[0]-A[0])*dy-(q[1]-A[1])*dx)/L;if(d>mb){mb=d;B=q;}if(d<md){md=d;D=q;}});
    if(!B||!D||mb<L*.25||-md<L*.25)continue;
    const ar=P=>Math.abs(P.reduce((t,v,k)=>{const u=P[(k+1)%P.length];return t+v[0]*u[1]-u[0]*v[1];},0))/2,Q=[A,B,C,D],qa=ar(Q),ta=ar(T);if(ta<qa*.85||ta>qa*1.12)continue;
    let c=_psOrd(Q).map(q=>[(q[0]+.5)*f,(q[1]+.5)*f]),bad=false;
    for(let ps=0;ps<2&&!bad;ps++){const mxy=[(c[0][0]+c[1][0]+c[2][0]+c[3][0])/4,(c[0][1]+c[1][1]+c[2][1]+c[3][1])/4],ln=[];
      for(let e=0;e<4&&!bad;e++){const p=c[e],q=c[(e+1)%4],ex=q[0]-p[0],ey=q[1]-p[1],l=Math.hypot(ex,ey);let nx=ey/l,ny=-ex/l;if((p[0]-mxy[0])*nx+(p[1]-mxy[1])*ny<0){nx=-nx;ny=-ny;}
        const R=ps?Math.max(2.5,l*.03):Math.max(3,l*.07),N=Math.min(80,Math.max(12,Math.round(l/3))),pt=[],K=Math.ceil(R*2);
        for(let k=0;k<N;k++){const t=.12+.76*k/(N-1),X=p[0]+ex*t,Y=p[1]+ey*t,v=[];for(let z=-K;z<=K;z++)v.push(at(X+nx*z*R/K,Y+ny*z*R/K));if(v.some(z=>z<0))continue;
          const z4=Math.max(1,Math.floor(K/2)),av=a=>a.reduce((s,z)=>s+z,0)/a.length,i0=av(v.slice(0,z4)),o0=av(v.slice(-z4)),md2=(i0+o0)/2;if(o0-i0<30)continue;
          for(let z=0;z<v.length-1;z++)if(v[z]<md2&&v[z+1]>=md2){const d=(z+(md2-v[z])/(v[z+1]-v[z])-K)*R/K;pt.push([X+nx*d,Y+ny*d]);break;}}
        const fit=P=>{const k=P.length,ax=P.reduce((s,v)=>s+v[0],0)/k,ay=P.reduce((s,v)=>s+v[1],0)/k;let xx=0,yy=0,xy=0;P.forEach(v=>{const u=v[0]-ax,t=v[1]-ay;xx+=u*u;yy+=t*t;xy+=u*t;});const an=.5*Math.atan2(2*xy,xx-yy);return[ax,ay,Math.cos(an),Math.sin(an)];};
        if(pt.length<N*.6){bad=true;break;}let F=fit(pt);const ds=v=>Math.abs((v[0]-F[0])*F[3]-(v[1]-F[1])*F[2]),so=pt.map(ds).sort((a,b)=>a-b),lim=Math.max(.3,so[Math.floor(so.length*.6)]*3),k2=pt.filter(v=>ds(v)<=lim);if(k2.length>=N*.5)F=fit(k2);ln.push(F);}
      if(bad)break;
      c=[0,1,2,3].map(e=>{const a=ln[(e+3)%4],b=ln[e],de=a[2]*b[3]-a[3]*b[2];if(Math.abs(de)<.2){bad=true;return c[e];}const t=((b[0]-a[0])*b[3]-(b[1]-a[1])*b[2])/de;return[a[0]+a[2]*t,a[1]+a[3]*t];});}
    if(bad)continue;
    const HH=_psH([[0,0],[6,0],[6,6],[0,6]],c);if(!HH)continue;const lv=(x,y)=>{let t=0,k=0;for(const[a,b]of[[0,0],[.2,0],[-.2,0],[0,.2],[0,-.2]]){const q=_psAp(HH,x+a,y+b),v=at(q[0],q[1]);if(v>=0){t+=v;k++;}}return k?t/k:0;};
    const ed=[],wh=[];for(let k=0;k<6;k++){ed.push(lv(k+.5,.5),lv(k+.5,5.5));if(k&&k<5)ed.push(lv(.5,k+.5),lv(5.5,k+.5));wh.push(lv(k+.5,-.35),lv(k+.5,6.35),lv(-.35,k+.5),lv(6.35,k+.5));}
    const bl=ed.reduce((a,b)=>a+b,0)/ed.length,wt=wh.reduce((a,b)=>a+b,0)/wh.length,md3=(bl+wt)/2;if(wt-bl<35||ed.filter(v=>v>md3).length>2)continue;
    let code=0;for(let y=0;y<4;y++)for(let x=0;x<4;x++)if(lv(x+1.5,y+1.5)>md3)code|=1<<(y*4+x);
    let hit=null;BD_CODES.forEach((b,id)=>{let r=b;for(let k=0;k<4;k++){const e=_bdPop(r^code);if(e<=1&&(!hit||e<hit.e))hit={id:id+1,k,e};r=_bdRot(r);}});
    if(hit&&!out.some(o=>o.id===hit.id))out.push({id:hit.id,c:[0,1,2,3].map(j=>c[(hit.k+j)%4]),bl,wt});}
  return out.sort((a,b)=>a.id-b.id);
}
// צילום מול לוח ידוע ⇒ מודל מצלמה. סימון שלא מסתדר עם האחרים (זז / נתלש) יוצא מהחישוב ומדווח
function _bdFit(det,bd,W,H){
  const cam=_bdCam(W,H);let use=det.filter(d=>bd.m[d.id]);const moved=[];
  for(;;){
    if(use.length<4)return{err:'few',n:use.length};
    const B=[],P=[];use.forEach(d=>_bdCor(bd.m[d.id],bd.a).forEach((q,i)=>{B.push(q);P.push(d.c[i]);}));
    const h0=_bdHls(B,P,cam);if(!h0)return{err:'few',n:use.length};
    const q=_bdLM(p=>{const m={...cam,h:p,k:[p[8],p[9]]},r=[];B.forEach((b,i)=>{const v=_bdProj(m,b[0],b[1]);r.push(v[0]-P[i][0],v[1]-P[i][1]);});r.push(p[8],p[9]*2);return r;},h0.concat([0,0]),25).p;
    const m={...cam,h:q.slice(0,8),k:[q[8],q[9]]},px=use.reduce((s,d)=>s+Math.hypot(d.c[1][0]-d.c[0][0],d.c[1][1]-d.c[0][1])+Math.hypot(d.c[2][0]-d.c[1][0],d.c[2][1]-d.c[1][1]),0)/(use.length*4*bd.a);
    const er=use.map((d,j)=>Math.sqrt(d.c.reduce((s,c,i)=>{const b=B[j*4+i],v=_bdProj(m,b[0],b[1]);return s+(v[0]-c[0])**2+(v[1]-c[1])**2;},0)/4)/px),mxe=Math.max(...er);
    // הסימון החשוד = זה שהוצאתו מורידה הכי הרבה את השגיאה; בלי מספיק סימונים — רק מדווחים
    if(mxe>1&&use.length>=6){let best=null;use.forEach((_,j)=>{const r=_bdFit0(use.filter((__,i)=>i!==j),bd,cam,px);if(!best||r<best.r)best={r,j};});if(best.r<mxe*.5){moved.push(use[best.j].id);use=use.filter((_,i)=>i!==best.j);continue;}}
    return{m,ppm:px,n:use.length,err2:mxe,rms:Math.sqrt(er.reduce((a,v)=>a+v*v,0)/er.length),moved};}
}
function _bdFit0(use,bd,cam,px){const B=[],P=[];use.forEach(d=>_bdCor(bd.m[d.id],bd.a).forEach((q,i)=>{B.push(q);P.push(d.c[i]);}));const h0=_bdHls(B,P,cam);if(!h0)return 1e9;
  const c=_bdLM(p=>{const m={...cam,h:p,k:[p[8],p[9]]},r=[];B.forEach((b,i)=>{const v=_bdProj(m,b[0],b[1]);r.push(v[0]-P[i][0],v[1]-P[i][1]);});r.push(p[8],p[9]*2);return r;},h0.concat([0,0]),12).c;return Math.sqrt(c/B.length)/px;}
// כיול: צילום אחד או יותר + מרחקים (מ"מ, מרכז-למרכז) ⇒ מיקום הסימונים. dist = {'1-3':1100,...}
function _bdCalib(shots,dist){
  const ids=[...new Set(shots.flatMap(s=>s.det.map(d=>d.id)))].sort((a,b)=>a-b);
  if(![1,3,5,7].every(i=>ids.includes(i))||ids.length<6)return{err:'ids',ids};
  const ds=Object.entries(dist).filter(([,v])=>v>0).map(([k,v])=>[...k.split('-').map(Number),v]);if(ds.length<2)return{err:'dist'};
  const S=shots.map(s=>({...s,cam:_bdCam(s.W,s.H)}));
  // התחלה: הסימון הראשון כמישור ייחוס, משם מקומות השאר; אחר כך סולם גס לפי המרחקים
  const s0=S.reduce((a,b)=>b.det.length>a.det.length?b:a),d0=s0.det[0],sq=_bdCor([0,0,0],40),inv=_psH(d0.c,sq);if(!inv)return{err:'ids',ids};
  const M={};s0.det.forEach(d=>{const c=d.c.map(q=>_psAp(inv,q[0],q[1])),x=c.reduce((a,v)=>a+v[0],0)/4,y=c.reduce((a,v)=>a+v[1],0)/4;M[d.id]=[x,y,Math.atan2(c[1][1]-c[0][1],c[1][0]-c[0][0])];});
  const I=ids.filter(i=>M[i]),k=I.length,p0=[];I.forEach(i=>p0.push(M[i][0]/1000,M[i][1]/1000,M[i][2]));p0.push(1);
  const SS=S.filter(s=>s.det.filter(d=>M[d.id]).length>=4);
  SS.forEach(s=>{const B=[],P=[];s.det.filter(d=>M[d.id]).forEach(d=>_bdCor(M[d.id],40).forEach((q,i)=>{B.push(q);P.push(d.c[i]);}));p0.push(...(_bdHls(B,P,s.cam)||[1,0,0,0,1,0,0,0]),0,0);});
  const pose=(p,j)=>[p[j*3]*1000,p[j*3+1]*1000,p[j*3+2]],DS=ds.filter(d=>I.includes(d[0])&&I.includes(d[1]));
  const res=(wd)=>p=>{const a=40*p[k*3],r=[],C=I.map((_,j)=>_bdCor(pose(p,j),a));
    SS.forEach((s,t)=>{const o=k*3+1+t*10,m={...s.cam,h:p.slice(o,o+8),k:[p[o+8],p[o+9]]};s.det.forEach(d=>{const j=I.indexOf(d.id);if(j<0)return;d.c.forEach((c,i)=>{const v=_bdProj(m,C[j][i][0],C[j][i][1]);r.push((v[0]-c[0])*8,(v[1]-c[1])*8);});});r.push(p[o+8]*4,p[o+9]*8);});
    DS.forEach(([a1,b1,L])=>{const A=pose(p,I.indexOf(a1)),B=pose(p,I.indexOf(b1));r.push((Math.hypot(A[0]-B[0],A[1]-B[1])-L)*wd);});
    r.push((p[k*3]-1)*30,p[0]-p0[0],p[1]-p0[1],p[2]-p0[2]);return r;};
  let q=_bdLM(res(.05),p0,25).p;q=_bdLM(res(1.2),q,40).p;
  // מערכת צירים: 1 ⇒ 3 לאורך X
  const P1=pose(q,I.indexOf(1)),P3=pose(q,I.indexOf(3)),an=Math.atan2(P3[1]-P1[1],P3[0]-P1[0]),c=Math.cos(-an),s=Math.sin(-an),m={};
  const r2=v=>Math.round(v*100)/100;I.forEach((id,j)=>{const[x,y,t]=pose(q,j),u=x-P1[0],v=y-P1[1];m[id]=[r2(u*c-v*s),r2(u*s+v*c),Math.round((t-an)*1e5)/1e5];});
  const a=r2(40*q[k*3]),bd={v:1,m,a},fits=SS.map(s=>_bdFit(s.det,bd,s.W,s.H));
  const er=DS.map(([x,y,L])=>({k:x+'-'+y,d:Math.hypot(m[x][0]-m[y][0],m[x][1]-m[y][1])-L}));
  return{bd,ids:I,er,fits,rms:Math.max(...fits.map(f=>f.rms??99))};
}

// ─── מסכים ───────────────────────────────────────────────────────────────────
let _bd=null,_bdStream=null,_bdTick=0;
function _bdGet(){if(S.patBoard?.m)return S.patBoard;try{const d=JSON.parse(localStorage.getItem('txops_bd')||'null');if(d?.m)return S.patBoard=d;}catch(e){}return null;}
// נקרא בפתיחת הסריקה: הלוח המשותף מהשרת (כיול חדש ממכשיר אחר)
async function _bdLoad(){if(!db||!S.fbConnected)return;try{const{doc,getDoc}=window._fb,d=(await getDoc(doc(db,'appSettings','patBoard'))).data();
  if(d?.m&&(d.at||0)>(_bdGet()?.at||0)){S.patBoard=d;try{localStorage.setItem('txops_bd',JSON.stringify(d));}catch(e){}if(_ps?.paper==='BOARD'&&!_ps.src&&!_ps.ph.length)renderPatScan();}}catch(e){}}
const _bdSvg=(id,sz)=>{const c=BD_CODES[id-1];let r='';for(let y=0;y<4;y++)for(let x=0;x<4;x++)if(c>>(y*4+x)&1)r+='<rect x="'+(x+1)+'" y="'+(y+1)+'" width="1.01" height="1.01" fill="#fff"/>';
  return '<svg viewBox="-0.75 -0.75 7.5 7.5" style="width:'+sz+';height:'+sz+';display:block" shape-rendering="crispEdges"><rect x="-.75" y="-.75" width="7.5" height="7.5" fill="#fff"/><rect width="6" height="6" fill="#000"/>'+r
    +'<g shape-rendering="auto"><circle cx="3" cy="3" r=".2" fill="#fff" stroke="#000" stroke-width=".03"/><path d="M2.8 3H3.2M3 2.8V3.2" stroke="#000" stroke-width=".035"/></g><text x="-.68" y="-.2" font-size=".5" font-family="Arial" font-weight="700" fill="#000" shape-rendering="auto" style="direction:ltr" text-anchor="start">'+id+'</text></svg>';};
// 🖨 שני דפי A4, 4 סימונים בכל דף, בגודל אמיתי (מדבקה 100 מ"מ, קו גזירה אפור)
function bdPrint(){const pg=ids=>'<div class="p">'+ids.map((i,k)=>'<div class="s" style="left:'+(k%2?105:5)+'mm;top:'+(k>1?112:8)+'mm">'+_bdSvg(i,'100mm')+'</div>').join('')
    +'<div class="r">בדיקה: הקו הזה צריך להיות 10 ס"מ · افحص: طول الخط 10 سم<div style="width:100mm;height:3mm;border:0.3mm solid #000;border-top:0;margin-top:2mm"></div><p>להדפיס ב-100% (לא "התאם לדף"), בנייר עבה ומט. לגזור על הקו האפור — להשאיר את המסגרת הלבנה.<br>اطبع بالحجم الفعلي 100% على ورق سميك غير لامع. قص على الخط الرمادي واترك الإطار الأبيض.</p></div></div>';
  _printViaIframe('<!DOCTYPE html><html dir="rtl"><head><meta charset="utf-8"><title>scan-board-markers</title><style>@page{size:A4;margin:0}body{margin:0;font-family:Arial,sans-serif;font-size:12px}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}.p{position:relative;width:210mm;height:296mm;overflow:hidden;break-after:page}.p:last-child{break-after:auto}.s{position:absolute;width:100mm;height:100mm;outline:0.2mm solid #999}.r{position:absolute;top:222mm;right:20mm;left:20mm}</style></head><body>'+pg([1,2,3,4])+pg([5,6,7,8])+'</body></html>');}
function openBoard(){
  if(S.user?.role!=='manager'){showToast('כיול הלוח — מנהל בלבד · المعايرة للمدير فقط','var(--amber-txt)');return;}
  _bd={shot:null,dist:{...(_bdGet()?.dist||{})},res:null};document.getElementById('bd-wrap')?.remove();
  const w=document.createElement('div');w.id='bd-wrap';w.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:flex-start;justify-content:center;z-index:10002;padding:12px;overflow-y:auto';document.body.appendChild(w);_bdRender();}
function bdClose(){document.getElementById('bd-wrap')?.remove();_bd=null;if(_ps)renderPatScan();}
function _bdRender(){
  const w=document.getElementById('bd-wrap');if(!w||!_bd)return;const b=_bdGet(),h=t=>'<div style="font-size:15px;font-weight:800;margin:16px 0 6px">'+t+'</div>',pos={1:[0,0],2:[1,0],3:[2,0],4:[2,1],5:[2,2],6:[1,2],7:[0,2],8:[0,1]};
  const sh=_bd.shot,ids=sh?sh.det.map(d=>d.id):[],mis=[1,2,3,4,5,6,7,8].filter(i=>!ids.includes(i)),r=_bd.res;
  w.innerHTML='<div style="background:var(--card);border-radius:14px;padding:16px;max-width:640px;width:100%;margin:auto;line-height:1.6;font-size:14px">'
    +'<div style="display:flex;align-items:center;gap:8px"><b style="font-size:17px;flex:1">🎯 לוח סריקה — הקמה וכיול</b><button class="btn" aria-label="סגור" style="font-size:18px;padding:4px 14px" onclick="bdClose()">✕</button></div>'
    +(b?'<div style="padding:8px;border-radius:8px;background:var(--green-bg);color:var(--green-txt);margin-top:8px">✅ הלוח מכויל'+(b.at?' · '+new Date(b.at).toLocaleDateString('he-IL'):'')+' · '+Object.keys(b.m).length+' סימונים. כיול חדש צריך רק אם סימון זז או הוחלף.</div>':'')
    +h('1. הדפסת הסימונים')+'<button class="btn" onclick="bdPrint()">🖨 הדפס 8 סימונים (2 דפי A4)</button>'
    +h('2. הדבקה על הלוח')+'<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center"><div dir="ltr" style="position:relative;width:210px;height:150px;background:#1b1b1b;border-radius:6px;flex:none">'
      +Object.entries(pos).map(([i,[x,y]])=>'<div style="position:absolute;left:'+(6+x*84)+'px;top:'+(6+y*54)+'px;width:30px;height:30px">'+_bdSvg(+i,'30px')+'<span style="position:absolute;left:'+(x===2?-14:33)+'px;top:6px;color:#fff;font-size:12px;font-weight:700">'+i+'</span></div>').join('')
      +'</div><div style="flex:1;min-width:200px">משטח <b>שחור מט</b>. הסימונים מסביב, קרוב לשוליים, לפי הסדר בציור. לא חייבים לדייק במיקום — הכיול מודד אותו. חשוב שיהיו צמודים ולא יזוזו.</div></div>'
    +h('3. צילום של כל הלוח, ריק')+'<div style="display:flex;gap:6px;flex-wrap:wrap"><label class="btn" style="cursor:pointer">📷 צלם / בחר תמונה<input type="file" accept="image/*" capture="environment" style="display:none" onchange="bdPick(this)"></label><button class="btn" onclick="bdCam(\'bd\')">🎥 מצלמה מחוברת</button></div>'
    +(sh?'<div style="margin-top:6px;font-weight:700;color:var('+(mis.length?'--amber-txt':'--green-txt')+')">זוהו '+ids.length+' מתוך 8'+(mis.length?' · חסרים: '+mis.join(', '):' ✔')+'</div>':'')
    +h('4. מדידה בסרט מידה (בס"מ)')+'<div style="color:var(--txt2);margin-bottom:6px">מודדים מהצלב שב<b>מרכז</b> הסימון עד הצלב שבמרכז הסימון השני. רצוי את כל ה-6, לפחות 3.</div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px">'
      +BD_PAIRS.map(([x,y])=>{const k=x+'-'+y;return '<label style="font-size:13px">'+x+' ↔ '+y+(k==='1-5'||k==='3-7'?' (אלכסון)':'')+'<input type="number" step="0.1" min="0" inputmode="decimal" value="'+(_bd.dist[k]?+(_bd.dist[k]/10).toFixed(2):'')+'" oninput="_bd.dist[\''+k+'\']=Math.round((parseFloat(this.value)||0)*100)/10" style="width:100%;font-size:15px;padding:6px;border-radius:8px;border:1px solid var(--brd);background:var(--bg);color:var(--txt)" dir="ltr"></label>';}).join('')+'</div>'
    +'<button class="btn primary" style="margin-top:12px" onclick="bdCompute()">📐 חשב כיול</button>'
    +(r?_bdResHtml(r):'')+'</div>';
}
function _bdResHtml(r){
  if(r.err)return '<div style="margin-top:8px;padding:8px;border-radius:8px;background:var(--red-bg);color:var(--red-txt)">⚠ '+(r.err==='ids'?'צריך לזהות לפחות 6 סימונים, כולל 4 הפינות (1, 3, 5, 7). צלם שוב כשכל הלוח בתמונה ובלי ברק.':r.err==='dist'?'צריך לפחות 3 מרחקים.':'צלם קודם את הלוח.')+'</div>';
  const w=r.er.reduce((a,b)=>Math.abs(b.d)>Math.abs(a.d)?b:a),bad=Math.abs(w.d)>3||r.rms>.6;
  return '<div style="margin-top:8px;padding:8px;border-radius:8px;background:var('+(bad?'--amber-bg':'--green-bg')+');color:var('+(bad?'--amber-txt':'--green-txt')+')"><b>'+(bad?'⚠ משהו לא מסתדר':'✅ הכיול טוב')+'</b><br>הפרש גדול ביותר מהמדידות שלך: '+Math.abs(w.d).toFixed(1)+' מ"מ ('+w.k+')'
    +(Math.abs(w.d)>3?' — מדוד שוב את '+w.k+'.':'')+(r.rms>.6?' הסימונים לא יושבים שטוח, או שהתמונה מטושטשת.':'')+'<br>הסימונים הודפסו בגודל '+(r.bd.a/40*100).toFixed(1)+'% (מתוקן לבד).</div>'
    +'<button class="btn primary" style="margin-top:8px" onclick="bdSave()">💾 שמור כיול</button>';}
function bdPick(inp){const f=inp.files?.[0];inp.value='';if(f)_bdFile(f,c=>_bdShot(c));}
// תמונה עד 4096 פיקסל (מתחת למגבלת הקנבס של אייפון)
function _bdFile(f,cb){const u=URL.createObjectURL(f),im=new Image();im.onload=()=>{const c=_bdCanvas(im,im.width,im.height);URL.revokeObjectURL(u);cb(c);};im.onerror=()=>{URL.revokeObjectURL(u);alert('⚠ לא ניתן לפתוח את התמונה · تعذر فتح الصورة');};im.src=u;}
function _bdCanvas(im,w,h){const k=Math.min(1,4096/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.round(w*k);c.height=Math.round(h*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c;}
function _bdShot(c){if(!_bd)return;_bd.shot={det:_bdDetect(_bdGray(c),c.width,c.height),W:c.width,H:c.height};_bd.res=null;_bdRender();}
function bdCompute(){if(!_bd)return;const n=Object.values(_bd.dist).filter(v=>v>0).length;_bd.res=!_bd.shot?{err:'shot'}:n<3?{err:'dist'}:_bdCalib([_bd.shot],_bd.dist);_bdRender();}
async function bdSave(){const r=_bd?.res;if(!r?.bd||S.user?.role!=='manager')return;
  const o=Object.fromEntries(BD_PAIRS.map(([x,y])=>x+'-'+y).map(k=>[k,_bd.dist[k]||0])),d={...r.bd,dist:o,at:Date.now(),by:S.user.id};
  S.patBoard=d;try{localStorage.setItem('txops_bd',JSON.stringify(d));}catch(e){}
  if(db&&S.fbConnected){try{const{doc,setDoc}=window._fb;await _pw(setDoc(doc(db,'appSettings','patBoard'),d),'appSettings/patBoard');}catch(e){alert('נשמר רק במכשיר הזה — השמירה בשרת נכשלה: '+(e?.code||e?.message||e));}}
  if(_ps){_ps.paper='BOARD';_psSave();}showToast('✅ הלוח נשמר');bdClose();}
// ─── צילום גזרה מול הלוח ⇒ תמונה מיושרת במ"מ ⇒ אותו זיהוי חלקים כמו עם A4 ───
function _bdWarp(c){
  const bd=_bdGet();if(!bd){alert('⚠ הלוח עוד לא מכויל · اللوح غير معاير بعد');return;}
  const W=c.width,H=c.height,det=_bdDetect(_bdGray(c),W,H),f=_bdFit(det,bd,W,H);
  if(f.err){alert('⚠ זוהו רק '+det.length+' סימונים — צריך לפחות 4. צלם שוב כשכל הלוח בתמונה, בלי ברק ובלי לכסות סימונים.\n⚠ تم التعرف على '+det.length+' علامات فقط — صوّر من جديد بحيث يظهر اللوح كله.');return;}
  const st=Object.values(bd.m).map(q=>_bdCor(q,bd.a*1.3)),[x0,x1,y0,y1]=_psBB(st.flat()),ppm=Math.min(2.5,Math.sqrt(8e6/((x1-x0)*(y1-y0)))),ow=Math.ceil((x1-x0)*ppm),oh=Math.ceil((y1-y0)*ppm);
  const sd=c.getContext('2d').getImageData(0,0,W,H).data,img=new ImageData(ow,oh),od=img.data,g=new Uint8Array(ow*oh),ins=new Uint8Array(ow*oh);
  for(let j=0;j<oh;j++)for(let i=0;i<ow;i++){const o=j*ow+i,o4=o*4,p=_bdProj(f.m,x0+(i+.5)/ppm,y0+(j+.5)/ppm),a=p[0]-.5,b=p[1]-.5,X=Math.floor(a),Y=Math.floor(b);od[o4+3]=255;
    if(p[2]<=0||X<0||Y<0||X>=W-1||Y>=H-1){od[o4]=od[o4+1]=od[o4+2]=60;continue;}
    const fx=a-X,fy=b-Y,q=(Y*W+X)*4,w0=(1-fx)*(1-fy),w1=fx*(1-fy),w2=(1-fx)*fy,w3=fx*fy,q2=q+W*4;
    const R=sd[q]*w0+sd[q+4]*w1+sd[q2]*w2+sd[q2+4]*w3,G=sd[q+1]*w0+sd[q+5]*w1+sd[q2+1]*w2+sd[q2+5]*w3,B=sd[q+2]*w0+sd[q+6]*w1+sd[q2+2]*w2+sd[q2+6]*w3;
    od[o4]=R;od[o4+1]=G;od[o4+2]=B;g[o]=(R*77+G*150+B*29)/256;ins[o]=1;}
  st.forEach(P=>{const[a,b,d,e]=_psBB(P);for(let j=Math.max(0,Math.floor((d-y0)*ppm));j<Math.min(oh,Math.ceil((e-y0)*ppm));j++)for(let i=Math.max(0,Math.floor((a-x0)*ppm));i<Math.min(ow,Math.ceil((b-x0)*ppm));i++)if(_psIn(P,x0+(i+.5)/ppm,y0+(j+.5)/ppm))ins[j*ow+i]=0;});
  const bg=document.createElement('canvas');bg.width=ow;bg.height=oh;bg.getContext('2d').putImageData(img,0,0);
  const nt=['🎯 '+f.n+'/'+Object.keys(bd.m).length];
  const bw=[];if(f.moved.length)bw.push('סימון '+f.moved.join(', ')+' זז מהמקום — לא נכלל בחישוב. כדאי לכייל את הלוח מחדש · العلامة '+f.moved.join(', ')+' تحركت — يفضل إعادة المعايرة');
  if(f.err2>1&&!f.moved.length)bw.push('הסימונים לא מסתדרים עם הכיול (עד '+f.err2.toFixed(1)+' מ"מ) — כייל את הלוח מחדש · العلامات لا تطابق المعايرة');
  if(f.n<6)bw.push('זוהו רק '+f.n+' סימונים — הדיוק יורד · تم التعرف على '+f.n+' علامات فقط');
  _ps.ph.push({bg,g,ins,ow,oh,x0,y0,ppm,pw:x1-x0,phh:y1-y0,hz:x1-x0>=y1-y0,thr:0,warn:'',bd:1,bw:bw.join(' · '),info:nt[0],st});_ps.cur=_ps.ph.length-1;_ps.src=null;_ps.cor=[];_ps.mode='sel';_ps.thrAdj=0;
  _psDetect();renderPatScan();
}
// ─── 🎥 מצלמה מחוברת (USB / טלפון). to: 'bd' = כיול, 'ps' = גזרה ───
async function bdCam(to){
  if(!navigator.mediaDevices?.getUserMedia){alert('⚠ אין גישה למצלמה בדפדפן הזה · لا يمكن الوصول إلى الكاميرا');return;}
  bdCamStop();const w=document.createElement('div');w.id='bd-cam';w.style.cssText='position:fixed;inset:0;background:#000;z-index:10003;display:flex;flex-direction:column;padding:10px;gap:8px';
  w.innerHTML='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select id="bd-dev" onchange="_bdCamOpen(this.value)" style="flex:1;min-width:140px;font-size:14px;padding:6px;border-radius:8px"></select><button class="btn" onclick="bdCamStop()">✕ סגור · إغلاق</button></div>'
    +'<div style="flex:1;min-height:0;display:flex;align-items:center;justify-content:center"><video id="bd-vid" autoplay playsinline muted style="max-width:100%;max-height:100%"></video></div>'
    +'<div style="display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap"><span id="bd-inf" style="color:#fff;font-size:14px"></span><button class="btn primary" id="bd-snap" style="font-size:17px;padding:10px 26px" onclick="bdSnap(\''+(to==='bd'?'bd':'ps')+'\')">📸 צלם · صوّر</button></div>';
  document.body.appendChild(w);let last='';try{last=localStorage.getItem('txops_bd_cam')||'';}catch(e){}
  await _bdCamOpen(last);}
async function _bdCamOpen(id){
  _bdStream?.getTracks().forEach(t=>t.stop());_bdStream=null;clearInterval(_bdTick);
  const size={width:{ideal:4096},height:{ideal:3072}};let s;
  try{s=await navigator.mediaDevices.getUserMedia({video:id?{...size,deviceId:{exact:id}}:{...size,facingMode:'environment'},audio:false});}
  catch(e){if(id&&(e?.name==='OverconstrainedError'||e?.name==='NotFoundError')){try{localStorage.removeItem('txops_bd_cam');}catch(_){}return _bdCamOpen('');}
    bdCamStop();alert('⚠ המצלמה לא נפתחה: '+(e?.name==='NotAllowedError'?'אין הרשאה למצלמה':e?.name==='NotReadableError'?'תוכנה אחרת משתמשת בה':e?.message||e));return;}
  const v=document.getElementById('bd-vid');if(!v){s.getTracks().forEach(t=>t.stop());return;}
  _bdStream=s;v.srcObject=s;const cur=s.getVideoTracks()[0]?.getSettings?.().deviceId||'';
  try{const L=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput'),el=document.getElementById('bd-dev');if(el)el.innerHTML=L.map((d,i)=>'<option value="'+esc(d.deviceId)+'"'+(d.deviceId===cur?' selected':'')+'>'+esc(d.label||'מצלמה '+(i+1))+'</option>').join('');if(id&&cur)localStorage.setItem('txops_bd_cam',cur);}catch(e){}
  // כמה סימונים רואים עכשיו (על תמונה מוקטנת, כל 0.8 שנ')
  const c=document.createElement('canvas');_bdTick=setInterval(()=>{const el=document.getElementById('bd-inf');if(!el||!v.videoWidth)return;const k=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight));c.width=Math.round(v.videoWidth*k);c.height=Math.round(v.videoHeight*k);
    c.getContext('2d',{willReadFrequently:true}).drawImage(v,0,0,c.width,c.height);const n=_bdDetect(_bdGray(c),c.width,c.height).length;el.textContent='🎯 '+n+'/8 · '+v.videoWidth+'×'+v.videoHeight;el.style.color=n>=6?'#30d158':'#ffd60a';},800);}
function bdCamStop(){clearInterval(_bdTick);_bdTick=0;_bdStream?.getTracks().forEach(t=>t.stop());_bdStream=null;document.getElementById('bd-cam')?.remove();}
async function bdSnap(to){
  const v=document.getElementById('bd-vid'),b=document.getElementById('bd-snap');if(!v?.videoWidth||b.disabled)return;b.disabled=true;clearInterval(_bdTick);let c=null;
  // takePhoto = החיישן המלא (באנדרואיד גדול מהווידאו); נכשל / איטי / קטן יותר ⇒ פריים מהווידאו
  try{if(window.ImageCapture){const bl=await Promise.race([new ImageCapture(_bdStream.getVideoTracks()[0]).takePhoto(),new Promise((_,j)=>setTimeout(()=>j(new Error('t')),4000))]),im=await createImageBitmap(bl);if(im.width*im.height>=v.videoWidth*v.videoHeight)c=_bdCanvas(im,im.width,im.height);im.close?.();}}catch(e){}
  if(!document.getElementById('bd-cam'))return;
  if(!c)c=_bdCanvas(v,v.videoWidth,v.videoHeight);bdCamStop();
  if(to==='bd')_bdShot(c);else if(_ps)_psGot(c);}
