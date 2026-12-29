// 📧 בדיקת חשבוניות מהמייל: acctMail (functions/acct-inbox.js) מול אמולטור, והסקריפט של Gmail (_tiScript, 48) בסביבת Apps Script מדומה.
// הרצה: cd tools/rules-test && npm run mail   (דורש Java)
process.env.GCLOUD_PROJECT = 'demo-test'; process.env.TELEGRAM_TOKEN = '123:TESTTOKEN'; process.env.TELEGRAM_CHATID = '1';
const fs = require('fs'), path = require('path'), vm = require('vm'), real = globalThis.fetch;
let calls = [], tgOk = true, mid = 5000;
globalThis.fetch = async (u, o) => {
  u = String(u); if (!/api\.telegram\.org/.test(u)) return real(u, o);
  const m = u.split('/').pop(), fd = o && o.body instanceof FormData, b = fd ? { chat: o.body.get('chat_id'), cap: o.body.get('caption'), name: o.body.get('document').name, type: o.body.get('document').type } : JSON.parse((o && o.body) || 'null');
  calls.push([m, b]); const J = x => new Response(JSON.stringify(x)); if (!tgOk) return J({ ok: false });
  mid++; return J({ ok: true, result: fd ? { message_id: mid, document: { file_id: 'F' + mid, file_unique_id: 'U' + mid } } : { message_id: mid } });
};
const fns = require('../../functions/index.js'), admin = require('../../functions/node_modules/firebase-admin'), ref = admin.firestore().doc('adminSettings/acctInbox');
let pass = 0, fail = 0; const t = (n, c) => { if (c) pass++; else { fail++; console.log('✗', n); } };
const get = async () => (await ref.get()).data() || {}, n = async () => Object.keys((await get()).items || {}).length, mgr = { auth: { uid: 'm1', token: { role: 'manager' } } };
const run = (d, c = mgr) => fns.acctTg.run(d, c), last = () => (calls[calls.length - 1] || [])[1] || {};
const post = async (body, method = 'POST') => { let code = 200, out; await new Promise(done => { const res = { status(c) { code = c; return res; }, json(x) { out = x; done(); }, send() { done(); }, set() { return res; }, on() {}, end() { done(); } }; Promise.resolve(fns.acctMail({ method, body, headers: {}, get() {} }, res)).catch(done); }); return { code, ...out }; };
const PDF = s => Buffer.from('%PDF-1.4 ' + s), b64 = b => b.toString('base64'), JPG = Buffer.concat([Buffer.from([255, 216, 255, 224]), Buffer.alloc(70000, 7)]);
(async () => {
  t('בלי טלגרם', (await run({ a: 'mailLink' })).err === 'nolink');
  await ref.set({ uid: '77', name: 'Dev' }); let denied = 0;
  for (const c of [{}, { auth: { uid: 's', token: { role: 'supervisor' } } }]) try { await run({ a: 'mailLink' }, c); } catch (e) { denied++; } t('רק מנהל', denied === 2);
  const L0 = await run({ a: 'mailLink' }), L = await run({ a: 'mailLink' }), k = L.key; t('מפתח', /^[a-f0-9]{64}$/.test(k) && /\/acctMail$/.test(L.url) && !JSON.stringify(await get()).includes(k));
  const base = { k, id: 'msg00001', i: 0, from: 'ספק <a@b.co>', subj: 'חשבונית 5', n: 'inv.pdf' };
  for (const [m, b] of [['GET', {}], ['POST', undefined], ['POST', {}], ['POST', { ...base, k: 'a'.repeat(64) }], ['POST', { ...base, k: L0.key }], ['POST', { ...base, k: { a: 1 } }]]) t('נחסם ' + m, (await post(b, m)).code === 403);
  t('חסום ⇒ כלום לא נשלח', !calls.length && await n() === 0);
  t('ping', (await post({ k, ping: true })).ok && (await get()).mail.seen > 0);
  let r = await post({ ...base, b64: b64(PDF('a')) }), d = await get(), it = Object.entries(d.items)[0];
  t('PDF נכנס', r.ok && /^m\d+$/.test(it[0]) && it[1].src === 'mail' && it[1].t === 'application/pdf' && /ספק/.test(it[1].cap) && last().chat === '77' && /ממתינה לאישור/.test(last().cap));
  const c0 = calls.length; r = await post({ ...base, b64: b64(PDF('a')) }); t('אותו מייל שוב', r.again && calls.length === c0 && await n() === 1);
  r = await post({ ...base, id: 'msg00002', b64: b64(PDF('a')) }); t('אותו קובץ במייל אחר', r.dup && await n() === 1);
  tgOk = false; r = await post({ ...base, id: 'msg00003', b64: b64(PDF('c')) }); tgOk = true; t('טלגרם נפל ⇒ ינסה שוב', r.err === 'tg' && await n() === 1 && (await post({ ...base, id: 'msg00003', b64: b64(PDF('c')) })).ok && await n() === 2);
  await post({ ...base, id: 'msg00004', n: '../x<b>.exe', b64: b64(PDF('d')) }); t('שם קובץ מנוקה', last().name === '.._x_b_.exe.pdf');
  await post({ ...base, id: 'msg00005', n: 'a.pdf', b64: b64(Buffer.from('MZ<script>')) }); t('exe בשם PDF', await n() === 3 && /אינו PDF/.test(last().text));
  await post({ ...base, id: 'msg00006', n: 'IMG.JPEG', b64: b64(JPG) }); t('תמונה', await n() === 4 && last().name === 'IMG.JPEG' && last().type === 'image/jpeg');
  await post({ ...base, id: 'msg00007', none: true }); t('בלי קובץ', /בלי קובץ/.test(last().text)); await post({ ...base, id: 'msg00008', big: true }); t('גדול', /גדול מדי/.test(last().text) && await n() === 4);
  r = await post({ ...base, id: 'msg00018', b64: '' }); { const c = calls.length, a = await post({ ...base, id: 'msg00018', b64: '' }); t('קובץ ריק ⇒ הודעה אחת, ולא חוזר', r.ok && /ריק/.test(last().text) && a.again && calls.length === c && await n() === 4); }
  t('מזהה שבור', (await post({ ...base, id: 'a.b/c' })).err === 'id');
  t('הורדה כמו מטלגרם', (await run({ a: 'done', ids: [it[0]] })).ok && await n() === 3);
  await ref.set({ mq: { c: 80 } }, { merge: true }); t('מכסה יומית', (await post({ ...base, id: 'msg00009', b64: b64(PDF('z')) })).err === 'day'); await ref.set({ mq: { c: 0 }, ms: { xold: 1 } }, { merge: true });
  // ── הסקריפט
  const src = fs.readFileSync(path.join(__dirname, '../../src/js/48-tg-inbox.js'), 'utf8').replace(/\r\n/g, '\n'), code = vm.runInNewContext('(' + /const _tiScript=([\s\S]*?\n`);?/.exec(src)[1] + ')')(L.url, k);
  const props = {}; let trig = [], queue = [], box = [], q0 = '';
  const att = (name, type, buf) => ({ getName: () => name, getContentType: () => type, getSize: () => buf.length, getBytes: () => buf });
  const msg = (id, to, atts, o = {}) => ({ getId: () => id, isDraft: () => false, isInTrash: () => false, getDate: () => new Date(o.at || Date.now() + 1000), getTo: () => to, getCc: () => o.cc || '', getHeader: () => '', getFrom: () => 'S <s@x.co>', getSubject: () => 'נ ' + id, getAttachments: () => atts });
  let answers = [], who = 'me@gmail.com';
  const ctx = { console: { log() {} }, PropertiesService: { getScriptProperties: () => ({ getProperty: x => props[x] ?? null, setProperty: (x, v) => { props[x] = v; }, deleteProperty: x => { delete props[x]; }, getProperties: () => ({ ...props }) }) },
    ScriptApp: { getProjectTriggers: () => trig.slice(), deleteTrigger: x => { trig = trig.filter(y => y !== x); }, newTrigger: f => ({ timeBased: () => ({ everyMinutes: m => ({ create: () => trig.push({ f, m }) }) }) }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => who }) }, LockService: { getScriptLock: () => ({ tryLock: () => true }) }, Utilities: { base64Encode: b => b.toString('base64') },
    GmailApp: { search: q => { q0 = q; return [{ getMessages: () => box }]; } }, UrlFetchApp: { fetch: (u, o) => { queue.push([u, JSON.parse(o.payload)]); const a = answers.length ? answers.shift() : { ok: true }; return { getContentText: () => JSON.stringify(a), getResponseCode: () => 200 }; } } };
  vm.createContext(ctx); vm.runInContext(code, ctx); const go = f => vm.runInContext(f + '()', ctx), sent = () => { const x = queue; queue = []; return x; };
  let eg = ''; try { go('install'); } catch (e) { eg = e.message; } t('חשבון פרטי נעצר', /פרטי/.test(eg) && !trig.length && !queue.length); who = 'office@Demo.test';
  go('install'); go('install'); let s = sent(); t('התקנה', trig.length === 1 && trig[0].m === 10 && s[0][0] === L.url && s[0][1].ping && s[0][1].k === k);
  const A = 'invoice@demo.test', logo = att('l.png', 'image/png', Buffer.alloc(900)), pd = att('A.PDF', 'application/octet-stream', PDF('s1'));
  box = [msg('g0000001', 'Inv <INVOICE@demo.test>', [logo, pd, att('p.jpg', 'image/jpeg', JPG)]), msg('g0000002', 'office@demo.test', [pd]), msg('g0000003', A, [att('p.jpg', 'image/jpeg', JPG), logo]), msg('g0000004', 'x@y.z', [logo], { cc: A }), msg('g0000005', A, [pd], { at: 5 }), msg('g0000006', A, [att('b.pdf', 'application/pdf', { length: 8e6 })])];
  go('check'); s = sent().map(x => x[1]);
  t('רק מה שצריך', q0.includes('to:' + A) && JSON.stringify(s.map(x => [x.id, x.none ? 'none' : x.big ? 'big' : x.n])) === JSON.stringify([['g0000001', 'A.PDF'], ['g0000003', 'p.jpg'], ['g0000004', 'none'], ['g0000006', 'big']]));
  go('check'); t('לא נשלח פעמיים', sent().length === 0);
  let c1 = await n(); for (const x of s) t('השרת קיבל ' + x.id, (await post(x)).ok); t('נוספו לרשימה', await n() === c1 + 1); // p.jpg זהה לתמונה שכבר ממתינה
  box = [msg('g0000010', A, [pd]), msg('g0000011', A, [pd])]; answers = [{ err: 'tg' }]; let th = ''; try { go('check'); } catch (e) { th = e.message; } sent();
  t('כשל אחד לא חוסם את הבא', /tg/.test(th) && !props.m_g0000010 && !!props.m_g0000011); go('check'); t('ניסיון חוזר', sent().length === 1 && !!props.m_g0000010);
  box = [msg('g0000012', A, [pd])]; answers = [{ err: 'auth' }]; try { go('check'); } catch (e) {} sent(); t('נותק ⇒ הטיימר נעצר', trig.length === 0);
  await run({ a: 'mailUnlink' }); t('אחרי ניתוק', (await post({ ...base, id: 'msg00020', b64: b64(PDF('q')) })).code === 403 && (await get()).uid === '77');
  console.log('עבר', pass, 'נכשל', fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
