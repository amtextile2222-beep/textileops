// 🔐 בדיקת הסודות בשרת: node tools/secrets-test.js
// 1. כל פונקציה שמגיעה (גם בעקיפין) ל-cfgSection מוגדרת עם RUNTIME_CONFIG — אחרת הטלגרם שלה נעלם בשקט.
// 2. הערכים נקראים מהסוד; סוד חסר/שבור ⇒ נפילה למקור הישן, בלי לזרוק ובלי להדפיס את הסוד.
process.env.GCLOUD_PROJECT = 'demo-test'; process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:1';
const fs = require('fs'), path = require('path'), vm = require('vm');
const file = path.join(__dirname, '../functions/index.js'), src = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log((c ? '✓ ' : '✗ ') + m); };

// חלוקה להגדרות ברמה העליונה (שורה שמתחילה בעמודה 0)
const defs = []; let cur = null;
src.split('\n').forEach(l => {
  const m = /^(?:exports\.(\w+) =|(?:async )?function (\w+)|(?:const|let) (\w+) *=)/.exec(l);
  if (m) defs.push(cur = { n: m[1] || m[2] || m[3], exp: !!m[1], b: '' });
  if (cur) cur.b += l.replace(/^\s*\/\/.*$/, '') + '\n';
});
// פונקציה מיוצאת לא נקראת מפונקציה אחרת — המילה login בטקסט/כתובת אינה קריאה
const exported = new Set(defs.filter(d => d.exp).map(d => d.n));
const reach = new Set(['cfgSection']); let ch = true;
while (ch) { ch = false; for (const d of defs) if (!reach.has(d.n) && [...reach].filter(r => !exported.has(r)).some(r => new RegExp('\\b' + r + '\\b').test(d.b))) { reach.add(d.n); ch = true; } }

const fns = require(file), secs = f => ((f.__endpoint && f.__endpoint.secretEnvironmentVariables) || []).map(x => x.key);
const exps = defs.filter(d => d.exp), need = exps.filter(d => reach.has(d.n)).map(d => d.n);
ok(exps.length === Object.keys(fns).length, 'נמצאו כל הפונקציות: ' + exps.length);
for (const n of Object.keys(fns)) {
  const has = secs(fns[n]).includes('RUNTIME_CONFIG'), nd = need.includes(n);
  if (nd || has) ok(has === nd, n + (nd ? (has ? '' : ' — צריכה withCfg()') : ' — withCfg() מיותר'));
}
ok(secs(fns.hypDoc).includes('HYP_KEY'), 'hypDoc עדיין עם HYP_KEY');
const opt = (n, k) => fns[n].__endpoint[k];
ok(opt('customerTrack', 'availableMemoryMb') === 1024 && opt('acctTg', 'availableMemoryMb') === 512 && opt('acctMail', 'maxInstances') === 2, 'הזיכרון וההגבלות לא השתנו');

// הרצת קוד הקריאה עצמו מול סוד מדומה
const a = src.indexOf("const CFG_SECRET"), b = src.indexOf('// שולח הודעה לטלגרם.'), log = [], env = {};
const functions = { runWith: o => o, config: () => { if (env.THROW) throw new Error('no config'); return { telegram: { token: 'old', chatid: '9' } }; } };
const g = vm.runInNewContext(src.slice(a, b) + ';({ tgCfg, cfgVal, cfgSection })', { functions, process: { env }, console: { error: (...x) => log.push(x.join(' ')) } });
env.RUNTIME_CONFIG = JSON.stringify({ telegram: { token: 'new', chatid: '5' }, app: { emergencyhash: 'H' }, anythingllm: { url: 'u' } });
ok(g.tgCfg().token === 'new' && g.tgCfg().chatId === '5' && g.cfgVal('app', 'emergencyhash') === 'H' && g.cfgSection('anythingllm').url === 'u', 'הערכים נקראים מהסוד');
env.RUNTIME_CONFIG = ''; ok(g.tgCfg().token === 'old', 'אין סוד ⇒ המקור הישן');
env.RUNTIME_CONFIG = '{SECRETTOKEN'; ok(g.tgCfg().token === 'old', 'סוד שבור ⇒ המקור הישן');
env.THROW = 1; ok(g.tgCfg().token === '' && g.cfgVal('app', 'x') === '', 'שני המקורות נפלו ⇒ ריק, בלי לזרוק');
ok(!log.join().includes('SECRETTOKEN'), 'הסוד לא נכתב ליומן');
console.log(bad ? `\n✗ ${bad} נכשלו` : '\n✓ הכל עבר'); process.exit(bad ? 1 : 0);
