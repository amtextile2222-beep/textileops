// 🌐 מכין את האתר sign.amtextile.co.il (28/12/2026) — דף החתימה בלבד, מתוך sign.html. רץ לבד לפני firebase deploy --only hosting.
// ⚠️ שינוי ב-sign.html = גם push (הכתובת הישנה) וגם פריסת hosting. לא מעבירים לכאן את האפליקציה: טביעת האצבע קשורה לכתובת הישנה.
const fs=require('fs'),path=require('path');
const R=path.join(__dirname,'..'),OUT=path.join(R,'build-sign'),NEW='https://sign.amtextile.co.il/',OLD='https://amtextile2222-beep.github.io/textileops/';
fs.mkdirSync(OUT,{recursive:true});
const h=fs.readFileSync(path.join(R,'sign.html'),'utf8');if(!h.includes(OLD+'icon-512.png'))throw new Error('sign.html: כתובת התמונה השתנתה — לעדכן כאן');
fs.writeFileSync(path.join(OUT,'index.html'),h.split(OLD).join(NEW));
for(const f of ['icon-192.png','icon-512.png'])fs.copyFileSync(path.join(R,f),path.join(OUT,f));
fs.writeFileSync(path.join(OUT,'ok.json'),'{"app":"textileops-sign"}\n');
fs.writeFileSync(path.join(OUT,'robots.txt'),'User-agent: *\nDisallow: /\n');
console.log('✓ build-sign מוכן');
