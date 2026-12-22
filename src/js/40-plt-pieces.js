// 📂 חלקים מקובץ פלוטר (20/12/2026, בקשת המשתמש): HPG/PLT שאופטקס מוציא (Marker ⇒ Plot to File) ⇒ חלקים בסריקת הגזרה (_ps.pcs) ⇒ בניית שולחן מחדש.
// קווי החיתוך (העט עם הכי הרבה קווים ארוכים, כמו _mmAttachPlt) מחוברים לשרשראות לפי קצוות: בצומת נבחר הקו הארוך (החריץ = קו קצר של ~5 מ"מ פנימה);
// שרשרת סגורה בשטח > 5 סמ"ר = חלק. קו קצר שקצה שלו על החלק = חיתוך סימון. HPGL: Y למעלה ⇒ y=-Y (ההפך מהייצוא שלנו, Y=W-y) — הצורה לא מתהפכת.
// כיוון החוט = לאורך השולחן (x) — כך אופטקס מניח בשולחן. שמות: מה-MRK (שם + מידה); בלי MRK — P1.. (40 יח׳ למ"מ).
function _plLen(l){let t=0;for(let i=1;i<l.length;i++)t+=Math.hypot(l[i][0]-l[i-1][0],l[i][1]-l[i-1][1]);return t;}
function _plChain(lines,tol){
  const it=lines.filter(l=>l.length>1).map(l=>({l,n:_plLen(l),u:0})).sort((a,b)=>b.n-a.n),near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<=tol,loops=[];
  for(const s of it){if(s.u||s.n<30)continue;s.u=1;let ch=s.l.slice();
    for(let g=0;g<20000;g++){const e=ch[ch.length-1];if(ch.length>3&&near(e,ch[0]))break;let b=null,rev=false;
      for(const c of it){if(c.u)continue;if(near(c.l[0],e)&&(!b||c.n>b.n)){b=c;rev=false;}else if(near(c.l[c.l.length-1],e)&&(!b||c.n>b.n)){b=c;rev=true;}}
      if(!b)break;b.u=1;ch=ch.concat((rev?b.l.slice().reverse():b.l).slice(1));}
    if(near(ch[ch.length-1],ch[0]))ch.pop();
    const ar=Math.abs(ch.reduce((t,v,i)=>{const w=ch[(i+1)%ch.length];return t+v[0]*w[1]-w[0]*v[1];},0))/2;
    if(ch.length>=3&&ar>500)loops.push({pts:ch,ar,nt:[]});else ch.length&&(s.u=1);}
  // חריצים: קו קצר (עד 15 מ"מ) שלא נוצל, שקצה אחד שלו נוגע בקו החלק
  it.filter(c=>!c.u&&c.n<=15).forEach(c=>{for(const L of loops)for(const e of[c.l[0],c.l[c.l.length-1]]){const s=_psSnap(L.pts,e[0],e[1]);if(s.d<=tol*2){L.nt.push([s.p[0],s.p[1]]);return;}}});
  return loops;
}
// לולאה ⇒ חלק בסריקה
function _plPiece(L,name,k){const pts=_dp(L.pts,0.3),[a0,a1,b0,b1]=_psBB(pts),cy=(b0+b1)/2,w=a1-a0;
  return{id:'f'+Date.now().toString(36)+k,n:name,q:1,pts,nt:L.nt,gr:[[a0+w*.15,cy],[a1-w*.15,cy]],ph:-1,ed:1};}
function _plApply(pcs,src){
  if(!pcs.length){alert('⚠ לא נמצאו חלקים סגורים בקובץ · لم يتم العثور على قطع');return;}
  if(_ps.pcs.length&&confirm('להחליף את '+_ps.pcs.length+' החלקים הקיימים? (ביטול = להוסיף אליהם) · استبدال القطع الموجودة؟ (إلغاء = إضافة)'))_ps.pcs=[];
  _ps.pcs=_ps.pcs.concat(pcs);_ps.sel=null;_psSave();renderPatScan();
  showToast('✅ '+pcs.length+' חלקים '+src+' · تم استيراد القطع',null,4000);
}
// קבצים: HPG/PLT לבד, או יחד עם ה-MRK של אותו ציור (מומלץ — הקווים משויכים לכל חלק לפי המלבן שלו, עם שם ומידה).
// בלי MRK: חיבור כל קווי החיתוך — חלקים שנוגעים זה בזה בשולחן עלולים להתחבר/להיחתך ⇒ אזהרה לבדוק.
function psPlt(inp){const fs=[...(inp.files||[])];inp.value='';if(!fs.length||!_ps)return;
  const fm=fs.find(f=>/\.mrk$/i.test(f.name)),fh=fs.find(f=>!/\.mrk$/i.test(f.name));
  if(!fh){alert('בחר גם את קובץ הפלוטר (HPG/PLT) · اختر ملف البلوتر أيضاً');return;}
  Promise.all([fh.text(),fm?fm.arrayBuffer():null]).then(([t,mb])=>{try{
    if(mb){const m=_mrkParse(mb);_mmAttachPlt(m,t);_plApply(_plFromMap(m),'מקובץ הפלוטר + MRK');return;}
    const ls=_hpglParse(t);if(!ls.length)throw new Error('לא נמצאו קווים בקובץ · لا توجد خطوط');
    const big={};ls.forEach(q=>{const b=_bb(q.p);if(b[1]-b[0]>8000||b[3]-b[2]>8000)big[q.pen]=(big[q.pen]||0)+1;});
    const cut=Object.keys(big).length?+Object.entries(big).sort((a,b)=>b[1]-a[1])[0][0]:null,use=ls.filter(q=>cut==null||q.pen===cut);
    const loops=_plChain(use.map(q=>q.p.map(v=>[v[0]/40,-v[1]/40])),0.6).sort((a,b)=>_psBB(a.pts)[0]-_psBB(b.pts)[0]);
    _plApply(loops.map((L,i)=>_plPiece(L,'P'+(i+1),i)),'מקובץ הפלוטר');
    if(loops.length)setTimeout(()=>alert('⚠ בלי קובץ ה-MRK החלקים נבנים מחיבור הקווים בלבד — חלקים שנגעו זה בזה בשולחן עלולים לצאת לא נכון. בדוק את הרשימה, או בחר את שני הקבצים יחד (HPG + MRK).\nبدون ملف MRK قد تخرج قطع غير صحيحة — اختر الملفين معاً.'),300);
  }catch(e){alert('⚠ '+e.message);}});}
// mrkMap (מהקובץ או השמור בהזמנה, אחרי _mmAttachPlt) ⇒ חלקים: לכל חלק רק הקווים שלו, הלולאה הגדולה. סובלנות 8 מ"מ: אופטקס משאיר רווח ~6 מ"מ בין קטעי המתאר (14778, גרסה 21)
function _plFromMap(mm){const out=[];mm.pcs.forEach((r,i)=>{if(!r.o)return;const L=_plChain(_mmOl(r).map(l=>l.map(v=>[v[0]*10,-v[1]*10])),8).sort((a,b)=>b.ar-a.ar)[0];
    if(L)out.push(_plPiece(L,(String(r.n)+' '+String(r.s)).trim(),i));});return out;}
// 🧵 מהצורות שכבר שמורות ב"מפת פריסה" של ההזמנה (mrkMap.pcs[].o) — בלי לבחור קובץ
function psFromMrk(){const p=(S.products||[]).find(x=>String(x.id)===String(_ps?.pid)),mm=_mmClean(p?.mrkMap);if(!mm?.plt)return;_plApply(_plFromMap(mm),'ממפת הפריסה');}
