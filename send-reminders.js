// Ajandam - GitHub Actions üzerinden çalışan otomatik FCM Push Bildirim Gönderici
// Her çalıştığında Firestore'daki görevleri İstanbul saatine göre kontrol eder.

const admin = require('firebase-admin');

// GitHub Secrets üzerinden gelen Firebase Service Account anahtarı
if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.error('HATA: FIREBASE_SERVICE_ACCOUNT ortam değişkeni tanımlı değil.');
  process.exit(1);
}

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();
const messaging = admin.messaging();

// Firestore yolları (ajanda.html ile birebir aynı)
const SYNC_DOC_PATH = 'artifacts/ajandam-665bb/public/data/ajandam_sync/ortak-ajanda';
const TOKENS_COL_PATH = 'artifacts/ajandam-665bb/public/data/ajandam_fcm_tokens';
const SENT_DOC_PATH = 'artifacts/ajandam-665bb/public/data/ajandam_sync/sent_notifications';

// İstanbul (UTC+3) şimdiki zamanı ms cinsinden hesapla
function getIstanbulNowMs() {
  const now = new Date();
  const istanbulStr = now.toLocaleString('en-US', { timeZone: 'Europe/Istanbul' });
  return new Date(istanbulStr).getTime();
}

async function run() {
  console.log('Ajandam hatırlatma kontrolü başladı...');

  // 1. Görevleri oku
  const syncSnap = await db.doc(SYNC_DOC_PATH).get();
  if (!syncSnap.exists) {
    console.log('Görev dokümanı bulunamadı.');
    return;
  }
  const tasks = Array.isArray(syncSnap.data().tasks) ? syncSnap.data().tasks : [];
  if (!tasks.length) {
    console.log('Kontrol edilecek görev yok.');
    return;
  }

  // 2. Kayıtlı cihaz token'larını oku
  const tokensSnap = await db.collection(TOKENS_COL_PATH).get();
  const tokens = [];
  tokensSnap.forEach((doc) => {
    const t = doc.data()?.token;
    if (t && typeof t === 'string') tokens.push(t);
  });

  if (!tokens.length) {
    console.log('Kayıtlı FCM token bulunamadı. Telefonda uygulamayı açıp bildirim izni verin.');
    return;
  }

  // 3. Daha önce gönderilmiş bildirimleri oku (çift gönderimi önlemek için)
  const sentSnap = await db.doc(SENT_DOC_PATH).get();
  const sentIds = new Set(sentSnap.exists && Array.isArray(sentSnap.data().ids) ? sentSnap.data().ids : []);

  const nowMs = getIstanbulNowMs();
  let changed = false;

  // 4. Zamanı gelen görevleri bul ve gönder
  for (const task of tasks) {
    if (task.completed || !task.reminderEnabled || !task.date || !task.time) continue;

    const remMin = Number(task.reminderMinutes || 15);
    const key = `${task.id}_${task.date}_${task.time}_${remMin}`;
    if (sentIds.has(key)) continue;

    const [y, m, d] = task.date.split('-').map(Number);
    const [hh, mm] = task.time.split(':').map(Number);
    const taskMs = new Date(y, m - 1, d, hh, mm, 0).getTime();
    const triggerMs = taskMs - remMin * 60000;

    // Tetiklenme zamanı geldiyse (6 dakikalık tolerans penceresi içinde)
    if (nowMs >= triggerMs && nowMs <= taskMs + 6 * 60000) {
      const diffMin = Math.max(0, Math.round((taskMs - nowMs) / 60000));
      const bodyText = diffMin > 0
        ? `Görev saatine ${diffMin} dakika kaldı.`
        : 'Görev zamanı geldi!';

      const message = {
        notification: {
          title: `🔔 ${task.time} ${task.title}`,
          body: bodyText
        },
        data: {
          title: `🔔 ${task.time} ${task.title}`,
          body: bodyText,
          taskId: String(task.id || ''),
          priority: String(task.priority || 'med'),
          url: 'https://iuunal.github.io/ajandam/'
        },
        tokens
      };

      const res = await messaging.sendEachForMulticast(message);
      console.log(`Gönderildi: "${task.title}" -> Başarılı: ${res.successCount}, Hatalı: ${res.failureCount}`);
      sentIds.add(key);
      changed = true;
    }
  }

  if (changed) {
    await db.doc(SENT_DOC_PATH).set({
      ids: [...sentIds].slice(-300),
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  }

  console.log('Kontrol tamamlandı.');
}

run().catch((err) => {
  console.error('Beklenmeyen hata:', err);
  process.exit(1);
});
