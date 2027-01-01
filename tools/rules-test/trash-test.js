// 🗑 סל מחזור לעובדים (01/01/2027): updateCredentials trash/restore, sessionGuard, ניקוי אחרי 30 יום, login — מול אמולטור.
// הרצה: cd tools/rules-test && npm run trash   (דורש Java)
process.env.GCLOUD_PROJECT = 'demo-test';
const fs = require('fs'), path = require('path');
const { initializeTestEnvironment, assertFails, assertSucceeds } = require('@firebase/rules-unit-testing'), F = require('firebase/firestore');
const admin = require('../../functions/node_modules/firebase-admin');
const fns = require('../../functions/index.js'), adm = admin.firestore();
// בלי אמולטור Auth: אותו מופע auth, הפעולות מוחלפות ונרשמות
const au = admin.auth(), log = []; for (const k of ['revokeRefreshTokens', 'deleteUser']) au[k] = async id => { log.push(k + ' ' + id); };
au.createCustomToken = async id => 'tok-' + id;
let pass = 0, fail = 0; const t = (n, c) => { if (c) pass++; else { fail++; console.log('✗', n); } };
const ctx = (uid, role) => ({ auth: { uid, token: { role } }, rawRequest: { headers: {} } });
const call = async (d, c = ctx('m1', 'manager')) => { try { return await fns.updateCredentials.run(d, c); } catch (e) { return { err: e.message }; } };
const get = async p => (await adm.doc(p).get()).data(), same = (a, b) => require('util').isDeepStrictEqual(a, b);
const items = async () => ((await get('adminSettings/workerTrash')) || {}).items || {};
const snap = d => ({ exists: !!d, data: () => d }), guard = (id, b, a) => fns.sessionGuard.run({ before: snap(b), after: snap(a) }, { params: { id } });
const login = async pass => { try { return await fns.login.run({ user: 'sara', pass }, ctx('', '')); } catch (e) { return { err: e.message }; } };
(async () => {
  const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
  const env = await initializeTestEnvironment({ projectId: 'demo-test', firestore: { host, port: +port, rules: fs.readFileSync(path.join(__dirname, '../../firestore.rules'), 'utf8') } });
  await env.clearFirestore();
  const W = { name: 'Sara', user: 'sara', role: 'supervisor', dept: 'x', permissions: ['att', 'scan'], skills: {}, accessWindow: { enabled: false, days: [0, 1], from: '06:20', to: '15:10' }, sessions: [], status: 'out', fcmToken: 'f1', currentStation: 'st1', stationLogId: 'l1' };
  const back = { ...W, currentStation: null, stationLogId: null };
  await adm.doc('workers/m1').set({ name: 'M', user: 'm', role: 'manager' }); await adm.doc('workers/w1').set(W);
  await adm.doc('appSettings/pushSettings').set({ enabled: true, tokens: { 'dev.a b': { token: 'A', role: 'supervisor', workerId: 'w1' }, devM: { token: 'M', role: 'manager', workerId: 'm1' } } });
  await call({ action: 'setPassword', targetId: 'w1', newPass: '1234' });
  await adm.doc('credentials/w1').set({ faceDescriptors: { 0: [1, 2] } }, { merge: true });
  const cred = await get('credentials/w1');
  t('כניסה לפני', (await login('1234')).token === 'tok-w1');
  for (const r of ['worker', 'supervisor']) for (const a of ['trashWorker', 'restoreWorker']) t(r + ' ' + a + ' חסום', /מנהל/.test((await call({ action: a, targetId: 'w1' }, ctx('w9', r))).err || ''));
  t('לא את עצמך', (await call({ action: 'trashWorker', targetId: 'm1' })).err === 'trash-self');
  t('לא קיים', (await call({ action: 'trashWorker', targetId: 'zz' })).err === 'trash-none');
  t('מזהה לא תקין', /לא תקין/.test((await call({ action: 'trashWorker', targetId: 'a/b' })).err || ''));
  await adm.doc('activeTasks/t1').set({ workerId: 'w1' });
  t('משימה פעילה', (await call({ action: 'trashWorker', targetId: 'w1' })).err === 'trash-active' && same(await get('workers/w1'), W));
  await adm.doc('activeTasks/t1').delete();
  // מחיקה
  t('מחיקה', (await call({ action: 'trashWorker', targetId: 'w1' })).ok && !(await get('workers/w1')));
  let it = (await items()).w1; t('הכרטיס המלא בסל', it && same(it.w, W) && it.byName === 'M' && it.at > 0);
  let ps = (await get('appSettings/pushSettings')).tokens; t('לא מקבל התראות', !ps['dev.a b'] && ps.devM.token === 'M');
  t('כניסה חסומה', (await login('1234')).err === 'wrong');
  await guard('w1', W, null); t('החיבור נותק, הסל לא השתנה', log.includes('revokeRefreshTokens w1') && same((await items()).w1, it));
  const mdb = env.authenticatedContext('m1', { role: 'manager' }).firestore(), sdb = env.authenticatedContext('s1', { role: 'supervisor' }).firestore();
  await assertFails(F.getDoc(F.doc(sdb, 'adminSettings/workerTrash'))).then(() => t('אחראי לא קורא', true), () => t('אחראי לא קורא', false));
  await assertSucceeds(F.getDoc(F.doc(mdb, 'adminSettings/workerTrash'))).then(() => t('מנהל קורא', true), () => t('מנהל קורא', false));
  // רפאים: מכשיר פתוח כתב merge אחרי המחיקה
  await adm.doc('workers/w1').set({ status: 'out' }); await call({ action: 'trashWorker', targetId: 'w1' });
  t('רפאים לא דורס את העותק', same((await items()).w1, it) && !(await get('workers/w1')));
  // שחזור
  await adm.doc('workers/w2').set({ name: 'B', user: 'sara', role: 'worker' });
  t('שם משתמש תפוס', (await call({ action: 'restoreWorker', targetId: 'w1' })).err === 'trash-user' && !!(await items()).w1);
  await adm.doc('workers/w2').delete(); await adm.doc('workers/w1').set({ status: 'out', junk: 1 });
  t('שחזור', (await call({ action: 'restoreWorker', targetId: 'w1' })).name === 'Sara' && same(await get('workers/w1'), back) && !(await items()).w1);
  t('ההתראות חזרו', (await get('appSettings/pushSettings')).tokens['dev.a b'].token === 'A');
  t('הסיסמה והפנים לא השתנו', same((await get('credentials/w1')).pass, cred.pass) && same((await get('credentials/w1')).faceDescriptors, cred.faceDescriptors));
  t('כניסה אחרי שחזור', (await login('1234')).token === 'tok-w1');
  t('שחזור פעמיים', (await call({ action: 'restoreWorker', targetId: 'w1' })).err === 'trash-none');
  await guard('w1', W, null); t('אירוע מחיקה באיחור לא מחזיר לסל', !(await items()).w1);
  // מחיקה ישירה מגרסה ישנה
  await adm.doc('workers/w1').delete(); await guard('w1', back, null);
  t('מחיקה ישירה נתפסה', same((await items()).w1.w, back)); await guard('g1', { status: 'out' }, null); t('מסמך רפאים לא נכנס לסל', !(await items()).g1);
  // ניקוי
  const FP = admin.firestore.FieldPath, age = (id, d) => adm.doc('adminSettings/workerTrash').update(new FP('items', id, 'at'), Date.now() - d * 864e5);
  await age('w1', 29); await fns.voiceCleanup.run({}); t('29 יום — נשמר', !!(await items()).w1 && !!(await get('credentials/w1')));
  await adm.doc('credentials/w5').set({ pass: 'x' }); await adm.doc('workers/w5').set({ name: 'Z', role: 'worker' }); await adm.doc('adminSettings/workerTrash').set({ items: { w5: { w: { name: 'Z', role: 'worker' }, at: 1, toks: {} } } }, { merge: true });
  await age('w1', 31); await fns.voiceCleanup.run({});
  t('31 יום — הכל נמחק', !(await items()).w1 && !(await get('credentials/w1')) && log.includes('deleteUser w1'));
  t('עובד קיים — הסיסמה שלו לא נמחקת', !(await items()).w5 && (await get('credentials/w5')).pass === 'x' && !log.includes('deleteUser w5'));
  t('המנהל לא נפגע', !!(await get('workers/m1')) && (await get('appSettings/pushSettings')).tokens.devM.token === 'M');
  console.log('עבר', pass, 'נכשל', fail); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
