// 🗑 סל מחזור לעובדים (01/01/2027, בקשת המשתמש): מחיקה ⇒ הכרטיס המלא עובר ל-adminSettings/workerTrash.items[id]
// (מנהל בלבד, כבר מאוזן בלקוח — בלי שינוי Rules) ו-workers/{id} נמחק ⇒ כל הבדיקות הקיימות חוסמות אותו מיד.
// credentials (סיסמה, פנים, מכשיר) נשאר במקומו ומתחבר שוב בשחזור, כי המספר הפנימי אותו מספר. אחרי 30 יום — הכל נמחק.
// רישומי ההתראות של אחראי/מנהל (appSettings/pushSettings.tokens) יורדים איתו וחוזרים איתו: בלי זה הטלפון שלו המשיך לקבל הכל.
const TRASH_DAYS = 30;
const err = code => Object.assign(new Error(code), { trash: code });
const real = w => !!(w && w.role && w.name); // מסמך רפאים (כתיבת merge אחרי מחיקה) — בלי תפקיד/שם

function make({ db, admin }) {
  const { FieldValue, FieldPath } = admin.firestore;
  const ref = db.doc('adminSettings/workerTrash'), push = db.doc('appSettings/pushSettings');
  const itemsOf = s => (s.exists && s.data().items) || {};
  const toksOf = (s, id) => Object.entries((s.exists && s.data().tokens) || {}).filter(([, t]) => t && t.workerId === id);
  const upd = (tx, r, pairs) => { if (pairs.length) tx.update(r, ...pairs.flat()); };
  const put = (tx, id, w, toks, by) => {
    tx.set(ref, { items: { [id]: { w, at: Date.now(), by: by.uid || '', byName: by.name || '', toks: Object.fromEntries(toks) } } }, { merge: true });
    upd(tx, push, toks.map(([k]) => [new FieldPath('tokens', k), FieldValue.delete()]));
  };

  // מחיקה מהאפליקציה
  async function trash(id, by) {
    if (id === by.uid) throw err('self');
    return db.runTransaction(async tx => {
      const wr = db.doc('workers/' + id);
      const [w, t, p, a] = [await tx.get(wr), await tx.get(ref), await tx.get(push),
        await tx.get(db.collection('activeTasks').where('workerId', '==', id).limit(1))];
      if (!w.exists) throw err('none');
      if (!a.empty) throw err('active');
      if (!itemsOf(t)[id] && real(w.data())) put(tx, id, w.data(), toksOf(p, id), by); // כבר בסל ⇒ זה מסמך רפאים: העותק המלא נשאר
      tx.delete(wr);
    });
  }
  // רשת ביטחון (sessionGuard): מכשיר עם גרסה ישנה מחק את workers/{id} ישירות
  async function caught(id, before) {
    if (!real(before)) return false;
    return db.runTransaction(async tx => {
      const [w, t, p] = [await tx.get(db.doc('workers/' + id)), await tx.get(ref), await tx.get(push)];
      if (w.exists || itemsOf(t)[id]) return false;
      put(tx, id, before, toksOf(p, id), {});
      return true;
    });
  }
  // שחזור: הכרטיס כמו שהיה. נוכחות ישנה שנשארה פתוחה נסגרת באפליקציה כרגיל; התחנה מתפנה (אולי נתפסה בינתיים)
  async function restore(id) {
    return db.runTransaction(async tx => {
      const wr = db.doc('workers/' + id);
      const [w, t, p] = [await tx.get(wr), await tx.get(ref), await tx.get(push)];
      const it = itemsOf(t)[id];
      if (!it || !real(it.w)) throw err('none');
      if (w.exists && real(w.data())) throw err('exists');
      if (it.w.user) {
        const same = await tx.get(db.collection('workers').where('user', '==', it.w.user).limit(2));
        if (same.docs.some(d => d.id !== id)) throw err('user');
      }
      tx.set(wr, { ...it.w, currentStation: null, stationLogId: null });
      const cur = (p.exists && p.data().tokens) || {};
      if (p.exists) upd(tx, push, Object.entries(it.toks || {}).filter(([k]) => !cur[k]).map(([k, v]) => [new FieldPath('tokens', k), v]));
      tx.update(ref, new FieldPath('items', id), FieldValue.delete());
      return it.w.name;
    });
  }
  // פעם ביום: מעל 30 יום ⇒ מחיקה סופית, כולל סיסמה ותבנית פנים. עובד שקיים בכל זאת — לא נוגעים בסודות שלו
  async function purge(now = Date.now()) {
    const old = Object.entries(itemsOf(await ref.get())).filter(([, x]) => x && x.at > 0 && now - x.at > TRASH_DAYS * 864e5);
    let n = 0;
    for (const [id] of old) {
      const gone = await db.runTransaction(async tx => {
        const [w, t] = [await tx.get(db.doc('workers/' + id)), await tx.get(ref)];
        if (!itemsOf(t)[id]) return false; // שוחזר בינתיים
        const alive = w.exists && real(w.data());
        if (!alive) { tx.delete(db.doc('credentials/' + id)); if (w.exists) tx.delete(w.ref); }
        tx.update(ref, new FieldPath('items', id), FieldValue.delete());
        return !alive;
      });
      if (!gone) continue;
      n++;
      try { await admin.auth().deleteUser(id); } catch (e) { if (e.code !== 'auth/user-not-found') console.error('workerTrash purge:', id, e.code || e.message); }
    }
    return n;
  }
  return { trash, caught, restore, purge };
}
module.exports = { make, TRASH_DAYS };
