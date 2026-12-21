// Envia as notificações da app Missões.
// Corre no GitHub Actions de poucos em poucos minutos (ver .github/workflows/notificacoes.yml).
// Precisa do segredo FIREBASE_SERVICE_ACCOUNT (a chave JSON de uma conta de serviço do Firebase).
import admin from 'firebase-admin';
import webpush from 'web-push';

const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!raw) { console.log('Falta o segredo FIREBASE_SERVICE_ACCOUNT: nada a fazer.'); process.exit(0); }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
const db = admin.firestore();

const TZ = 'Europe/Lisbon';
const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
  .formatToParts(new Date()).map(p => [p.type, p.value]));
const today = `${parts.year}-${parts.month}-${parts.day}`;
const hour = +(process.env.FORCE_HOUR ?? parts.hour); // FORCE_HOUR só para testes

// Chaves VAPID: criadas na primeira vez e guardadas no Firestore (a privada fica onde só o servidor lê).
async function vapid() {
  const ref = db.doc('_server/vapid');
  let v = (await ref.get()).data();
  if (!v) {
    v = webpush.generateVAPIDKeys();
    await ref.set(v);
    console.log('Chaves VAPID criadas.');
  }
  await db.doc('pub/vapid').set({ key: v.publicKey }, { merge: true });
  const site = process.env.GITHUB_REPOSITORY ? `https://github.com/${process.env.GITHUB_REPOSITORY}` : 'https://github.com';
  webpush.setVapidDetails(site, v.publicKey, v.privateKey);
}

async function send(sub, msg) {
  try {
    await webpush.sendNotification(JSON.parse(sub.data().sub), JSON.stringify(msg), { TTL: 6 * 3600 });
    return true;
  } catch (e) {
    if (e.statusCode === 404 || e.statusCode === 410) { await sub.ref.delete(); console.log('Subscrição expirada apagada.'); }
    else console.log('Falhou o envio:', e.statusCode || e.message);
    return false;
  }
}

const isDone = m => m.doneOn === today;
const dow = new Date(today + 'T12:00:00Z').getUTCDay();
const dueToday = m => m.daily ? (!m.days || !m.days.length || m.days.includes(dow)) : (!m.on || m.on <= today);
const pendingFor = (k, ms) => ms.filter(dueToday).filter(m => m.daily || !m.doneOn || m.doneOn === today).filter(m =>
  m.who === 'race' ? (m.both ? m['d' + k] !== today : !isDone(m)) : (m.who === k && !isDone(m))).length;

async function room(id, subs) {
  const R = db.collection('rooms').doc(id);
  const byK = { a: subs.filter(s => s.data().k === 'a'), b: subs.filter(s => s.data().k === 'b') };
  let n = 0;
  // 1) avisos de acontecimentos (missão cumprida, corrida ganha, compra, missão nova)
  const ev = await R.collection('events').get();
  for (const e of ev.docs) {
    const d = e.data();
    if (Date.now() - (d.ts || 0) < 26 * 3600 * 1000 && byK[d.to])
      for (const s of byK[d.to]) n += await send(s, { title: d.title, body: d.body || '', tag: d.tag || e.id });
    await e.ref.delete();
  }
  // 2) lembretes às 9h e às 20h (hora de Portugal)
  if (hour === 9 || hour === 20) {
    const metaRef = R.collection('meta').doc('notif');
    const key = `${today}-${hour}`;
    const meta = (await metaRef.get()).data() || {};
    if (meta.last !== key) {
      await metaRef.set({ last: key }, { merge: true });
      const ms = (await R.collection('missions').get()).docs.map(d => d.data());
      const P = {};
      for (const k of ['a', 'b']) P[k] = (await R.collection('players').doc(k).get()).data() || {};
      for (const k of ['a', 'b']) {
        const left = pendingFor(k, ms), o = P[k === 'a' ? 'b' : 'a'].name || 'o teu par', me = P[k].name || '';
        if (!left) continue;
        const msg = hour === 9
          ? { title: `Bom dia${me ? ', ' + me : ''}!`, body: `Tens ${left} ${left === 1 ? 'missão' : 'missões'} para hoje.`, tag: 'lembrete' }
          : { title: `Ainda ${left === 1 ? 'falta 1 missão' : 'faltam ' + left + ' missões'} hoje`, body: `Não deixes ${o} ganhar!`, tag: 'lembrete' };
        for (const s of byK[k]) n += await send(s, msg);
      }
    }
  }
  return n;
}

await vapid();
const subs = await db.collectionGroup('subs').get();
const rooms = {};
for (const s of subs.docs) {
  const id = s.ref.parent.parent?.id;
  if (id && s.ref.parent.parent.parent.id === 'rooms') (rooms[id] = rooms[id] || []).push(s);
}
let total = 0;
for (const [id, list] of Object.entries(rooms)) total += await room(id, list);
console.log(`${Object.keys(rooms).length} jogo(s) com notificações; ${total} enviada(s). Hora de Portugal: ${today} ${hour}h.`);
process.exit(0);
