// 📨 בדיקת קבלת חשבוניות מבוט הטלגרם (functions/acct-inbox.js) מול אמולטור Firestore — טלגרם מדומה.
// הרצה: cd tools/rules-test && npm run tg   (דורש Java)
process.env.GCLOUD_PROJECT = 'demo-test'; process.env.TELEGRAM_TOKEN = '123:TESTTOKEN'; process.env.TELEGRAM_CHATID = '1';
const real = globalThis.fetch; let calls = [], wh = '', editOk = true, down = false, mid = 1000;
globalThis.fetch = async (u, o) => {
  u = String(u); if (!/api\.telegram\.org/.test(u)) return real(u, o);
  const J = x => new Response(JSON.stringify(x)), b = o && o.body ? JSON.parse(o.body) : null, m = u.split('/').pop(); calls.push([m, b, u]);
  if (down) throw new Error('down');
  if (/\/file\/bot/.test(u)) return new Response(new Uint8Array([37, 80, 68, 70]));
  if (m === 'getWebhookInfo') return J({ ok: true, result: { url: wh } });
  if (m === 'getMe') return J({ ok: true, result: { username: 'txbot' } });
  if (m === 'setWebhook') { wh = b.url; return J({ ok: true }); }
  if (m === 'deleteWebhook') { wh = ''; return J({ ok: true }); }
  if (m === 'getFile') return J({ ok: true, result: { file_path: 'documents/a.pdf' } });
  if (m === 'editMessageText') return J({ ok: editOk });
  return J({ ok: true, result: { message_id: ++mid } });
};
const fns = require('../../functions/index.js'), { secretOf } = require('../../functions/acct-inbox.js');
const admin = require('../../functions/node_modules/firebase-admin'), ref = admin.firestore().doc('adminSettings/acctInbox');
let pass = 0, fail = 0; const t = (n, c) => { if (c) pass++; else { fail++; console.log('✗', n); } };
const get = async () => (await ref.get()).data() || {}, mgr = { auth: { uid: 'm1', token: { role: 'manager' } } };
const run = (d, c = mgr) => fns.acctTg.run(d, c), last = () => (calls.filter(c => /sendMessage|editMessage/.test(c[0])).pop() || [])[1] || {};
const SEC = secretOf('123:TESTTOKEN');
const hook = async (body, sec = SEC, method = 'POST') => { let code = 0; const h = { 'x-telegram-bot-api-secret-token': sec };
  await new Promise(done => { const res = { status(c) { code = c; return res; }, send() { done(); }, set() { return res; }, on() {}, end() { done(); } }; Promise.resolve(fns.acctTgHook({ method, body, headers: h, get: k => h[k.toLowerCase()] }, res)).catch(done); }); return code; };
const msg = (id, o, from = 77, type = 'private') => ({ message: { message_id: id, from: { id: from, first_name: 'Dev' }, chat: { id: from, type }, ...o } });
const pdf = (k, o) => ({ document: { file_id: 'F' + k, file_unique_id: 'U' + k, file_name: k + '.pdf', mime_type: 'application/pdf', file_size: 1000, ...o } });
const n = async () => Object.keys((await get()).items || {}).length;
(async () => {
  let denied = 0; for (const c of [{}, { auth: { uid: 's', token: { role: 'supervisor' } } }, { auth: { uid: 'w', token: { role: 'worker' } } }]) try { await run({ a: 'link' }, c); } catch (e) { denied++; } t('רק מנהל', denied === 3 && !calls.length);
  t('בלי סוד', await hook(msg(1, pdf('x')), '') === 403); t('סוד שגוי', await hook(msg(1, pdf('x')), 'a'.repeat(64)) === 403); t('GET', await hook({}, SEC, 'GET') === 403);
  t('לא מחובר ⇒ לא נשמר', await hook(msg(2, pdf('x'))) === 200 && await n() === 0);
  wh = 'https://other/'; t('webhook של שירות אחר לא נדרס', (await run({ a: 'link' })).err === 'busy' && wh === 'https://other/'); wh = '';
  let r = await run({ a: 'link' }); const code = r.url.split('start=')[1], sw = calls.find(c => c[0] === 'setWebhook')[1];
  t('קישור', r.ok && /^https:\/\/t\.me\/txbot\?start=[a-f0-9]{32}$/.test(r.url) && sw.secret_token === SEC && /acctTgHook$/.test(sw.url) && !JSON.stringify(await get()).includes(code));
  await hook(msg(3, { text: '/start ' + 'b'.repeat(32) })); t('קוד שגוי', !(await get()).uid);
  await hook(msg(4, { text: '/start ' + code }, 5, 'group')); t('קבוצה לא מתחברת', !(await get()).uid);
  await ref.set({ link: { exp: Date.now() - 1 } }, { merge: true }); await hook(msg(5, { text: '/start ' + code })); t('פג תוקף', !(await get()).uid);
  const code2 = (await run({ a: 'link' })).url.split('start=')[1]; await hook(msg(6, { text: '/start ' + code2 })); let d = await get(); t('חובר', d.uid === '77' && d.name === 'Dev' && !d.link);
  await hook(msg(7, { text: '/start ' + code2 }, 99)); t('קישור חד-פעמי', (await get()).uid === '77');
  await hook(msg(10, pdf('a', {}))); d = await get(); t('PDF', d.items.m10.f === 'Fa' && /התקבלה חשבונית/.test(last().text));
  await hook(msg(10, pdf('a'))); t('אותה הודעה שוב', await n() === 1);
  await hook(msg(11, pdf('a'))); t('אותו קובץ שוב', await n() === 1 && /כבר ממתין/.test(last().text));
  await hook(msg(12, { caption: 'דלק', photo: [{ file_id: 's', file_unique_id: 'us', width: 90, height: 90, file_size: 9 }, { file_id: 'L', file_unique_id: 'uL', width: 900, height: 900, file_size: 99 }] }));
  d = await get(); t('צילום — הגדול + כיתוב + תשובה מתעדכנת', d.items.m12.f === 'L' && d.items.m12.cap === 'דלק' && calls[calls.length - 1][0] === 'editMessageText' && /2 חשבוניות/.test(last().text));
  editOk = false; await hook(msg(13, pdf('b'))); t('עריכה נכשלה ⇒ הודעה חדשה', calls[calls.length - 1][0] === 'sendMessage' && await n() === 3); editOk = true;
  await hook(msg(14, pdf('c', { file_size: 8e6 }))); t('גדול מדי', await n() === 3 && /גדול מדי/.test(last().text));
  await hook(msg(15, pdf('c', { file_name: 'a.exe', mime_type: 'application/x-msdownload' }))); t('סוג אסור', await n() === 3);
  await hook(msg(16, { text: 'היי' })); t('טקסט', await n() === 3); const k = calls.length;
  await hook(msg(17, pdf('z'), 99)); await hook(msg(18, pdf('z'), 77, 'group')); t('זר/קבוצה — שקט ולא נשמר', await n() === 3 && calls.length === k);
  await Promise.all([hook(msg(20, pdf('p'))), hook(msg(21, pdf('q')))]); t('במקביל', await n() === 5);
  down = true; const c5 = await hook(msg(22, pdf('w'))); down = false; t('התשובה נפלה ⇒ הקובץ נשמר, 200', c5 === 200 && await n() === 6);
  r = await run({ a: 'file', id: 'm10' }); t('הורדה', r.ok && Buffer.from(r.b64, 'base64').toString() === '%PDF'); t('לא קיים', (await run({ a: 'file', id: 'm999' })).err === 'gone');
  await run({ a: 'done', ids: ['m10', 'm12', '__x', 'a.b'] }); d = await get(); t('נוקה', await n() === 4 && !d.items.m10 && d.items.m13 && d.uid === '77'); t('בלי מזהים', (await run({ a: 'done' })).ok && await n() === 4);
  await run({ a: 'unlink' }); d = await get(); t('ניתוק', !d.uid && wh === '' && await n() === 4); await hook(msg(30, pdf('n'))); t('אחרי ניתוק', await n() === 4); t('פעולה לא מוכרת', (await run({ a: 'zz' })).err === 'action');
  t('הטוקן לא חוזר ולא נשמר', !JSON.stringify([r, await get()]).includes('TESTTOKEN'));
  console.log('עבר', pass, 'נכשל', fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
