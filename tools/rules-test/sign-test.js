// ✍ קישור החתימה בלי הטוקן במוצר (29/12/2026): הלקוח (33-dn-sign.js) מול ה-Rules, dnSign ו-auditProd מול אמולטור.
// הרצה: cd tools/rules-test && npm run sign   (דורש Java)
process.env.GCLOUD_PROJECT = 'demo-test'; process.env.TELEGRAM_TOKEN = '1:T'; process.env.TELEGRAM_CHATID = '1';
const fs = require('fs'), path = require('path'), real = globalThis.fetch, tg = [];
globalThis.fetch = async (u, o) => { if (!/api\.telegram\.org/.test(String(u))) return real(u, o); tg.push(JSON.parse(o.body).text); return new Response('{"ok":true}'); };
const { initializeTestEnvironment, assertFails } = require('@firebase/rules-unit-testing'), F = require('firebase/firestore');
const fns = require('../../functions/index.js'), adm = require('../../functions/node_modules/firebase-admin').firestore();
let pass = 0, fail = 0; const t = (n, c) => { if (c) pass++; else { fail++; console.log('✗', n); } };
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':'), SIG = 'data:image/png;base64,AAAA';
const http = async (method, x) => { let code = 200, out; await new Promise(done => { const res = { set() { return res; }, status(c) { code = c; return res; }, json(j) { out = j; done(); }, send() { done(); }, on() {}, end() { done(); } }; Promise.resolve(fns.dnSign({ method, query: x, body: x, headers: {} }, res)).catch(done); }); return { code, ...out }; };
(async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-test', firestore: { host, port: +port, rules: fs.readFileSync(path.join(__dirname, '../../firestore.rules'), 'utf8') } });
  await env.clearFirestore();
  await adm.doc('workers/m1').set({ name: 'M', role: 'manager' }); await adm.doc('workers/w1').set({ name: 'W', role: 'worker', permissions: [] });
  const old = 'a'.repeat(32), P = async () => (await adm.doc('products/p1').get()).data();
  await adm.doc('products/p1').set({ name: 'חולצה', prod: '14775', cust: '01', shipments: [{ no: 1, date: '2026-12-01' }, { no: 2, date: '2026-12-01', sgn: { t: old, at: 1, by: 'M' } }, { no: 3, date: '2026-12-01' }] });
  await adm.doc('dnSign/' + old).set({ pid: 'p1', no: 2, html: '<p>', cust: '01' });
  const db = env.authenticatedContext('m1', { role: 'manager' }).firestore(), wdb = env.authenticatedContext('w1', { role: 'worker' }).firestore();
  const load = async () => { const c = { S: { user: { id: 'm1', name: 'M', role: 'manager' }, fbConnected: true, products: [{ id: 'p1', ...(await P()) }] }, db, crypto, TextEncoder, console, setTimeout, clearTimeout, document: {}, window: { _fb: F }, esc: String, escj: String,
      _canPricing: () => true, prodShipments: p => p.shipments || [], saveLS() {}, showToast() {}, alert(m) { c.err = m; }, showConfirm: async () => true, renderDNotes() {}, deliveryNoteHtml: () => '<p>x</p>',
      fbSet: (col, id, d) => F.setDoc(F.doc(db, col, id), d), fbDel: (col, id) => F.deleteDoc(F.doc(db, col, id)), fbReplaceFields: (col, id, d) => F.updateDoc(F.doc(db, col, id), d) };
    c.X = new Function(...Object.keys(c), fs.readFileSync(path.join(__dirname, '../../src/js/33-dn-sign.js'), 'utf8') + '\n;return{_dnSignMake,_dnTokOf,_dnRcvLoad,_dnRcvImg,_dnRcvHtml,_dnTokBackfill,dnSignCancel};')(...Object.values(c)); return c; };
  let c = await load(), p = c.S.products[0];
  const tk = await c.X._dnSignMake({ p, i: 0, list: p.shipments }); let q = await P();
  if (c.err) console.log(c.err); t('קישור חדש', /^[a-f0-9]{32}$/.test(tk) && !c.err && /^[a-f0-9]{32}$/.test(q.shipments[0].sgn.h) && !('t' in q.shipments[0].sgn) && !JSON.stringify(q).includes(tk));
  c = await load(); p = c.S.products[0];
  t('שליחה חוזרת אחרי רענון = אותו קישור', await c.X._dnSignMake({ p, i: 0, list: p.shipments }) === tk && (await adm.collection('dnSign').get()).size === 2);
  await assertFails(F.getDocs(F.query(F.collection(wdb, 'dnSign'), F.where('pid', '==', 'p1')))).then(() => t('עובד לא קורא קישורים', true), () => t('עובד לא קורא קישורים', false));
  t('הטביעה לא פותחת כלום', (await http('GET', { t: q.shipments[0].sgn.h })).code === 404);
  const sign = { n: 'דנה', d: '2026-12-02', sig: SIG };
  t('חתימה בקישור חדש', (await http('POST', { ...sign, t: tk })).ok && (await P()).shipments[0].rcv.n === 'דנה');
  t('חתימה בקישור ישן', (await http('POST', { ...sign, t: old })).ok && (await P()).shipments[1].rcv.n === 'דנה');
  c = await load(); await c.X._dnTokBackfill(); q = await P();
  t('ישן הוחלף בטביעה', q.shipments[1].sgn.h && !q.shipments[1].sgn.t && q.shipments[1].sgn.by === 'M' && q.shipments[1].rcv.n === 'דנה' && !JSON.stringify(q).includes(old));
  c = await load(); p = c.S.products[0]; await c.X._dnRcvLoad(p.shipments);
  t('תמונת החתימה בהדפסה', [0, 1].every(i => c.X._dnRcvHtml(p.shipments[i], String).includes(SIG)));
  // auditProd
  const snap = d => ({ exists: !!d, data: () => d }), aud = (b, a) => fns.auditProd.run({ before: snap(b), after: snap(a) }, { params: { id: 'p1' } }); tg.length = 0;
  await aud({ ...q, shipments: q.shipments.map(({ rcv, ...s }) => s) }, q); t('חתימה אמיתית ⇒ שקט', tg.length === 0);
  await aud(q, { ...q, shipments: q.shipments.map(s => s.no === 3 ? { ...s, rcv: { n: 'מזויף', d: '2026-12-02', at: 77 } } : s) }); t('חתימה שנכתבה ישירות ⇒ התראה', tg.length === 1 && /0003/.test(tg[0]) && (await adm.collection('auditLog').get()).size === 1);
  await c.X.dnSignCancel('p1', 0); q = await P(); t('ביטול', !q.shipments[0].sgn && !q.shipments[0].rcv && (await http('GET', { t: tk })).code === 404);
  await c.X.dnSignCancel('p1', 1); t('ביטול ישן', (await http('GET', { t: old })).code === 404);
  console.log('עבר', pass, 'נכשל', fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
