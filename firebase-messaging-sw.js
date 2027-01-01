// Ajandam - Firebase Cloud Messaging Service Worker
// Uygulama telefonda kapalıyken gelen arka plan bildirimlerini yakalar.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

importScripts('https://www.gstatic.com/firebasejs/11.6.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.6.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyAu0Kmvk6a0E4v7UydLqNBnYLN0dPb78wo",
  authDomain: "ajandam-665bb.firebaseapp.com",
  projectId: "ajandam-665bb",
  storageBucket: "ajandam-665bb.firebasestorage.app",
  messagingSenderId: "1062393890132"
});

const messaging = firebase.messaging();

// Arka planda (uygulama kapalıyken) gelen bildirimi ekranda göster
messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title || payload?.data?.title || 'Ajandam Hatırlatma';
  const body = payload?.notification?.body || payload?.data?.body || '';
  const taskUrl = payload?.data?.url || 'https://iuunal.github.io/ajandam/';

  self.registration.showNotification(title, {
    body,
    icon: 'https://iuunal.github.io/ajandam/icon.png',
    badge: 'https://iuunal.github.io/ajandam/icon.png',
    vibrate: [200, 100, 200, 100, 200],
    tag: payload?.data?.taskId || 'ajandam-reminder',
    renotify: true,
    data: { url: taskUrl }
  });
});

// Bildirime tıklandığında Ajandam uygulamasını aç veya öne getir
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || 'https://iuunal.github.io/ajandam/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith('https://iuunal.github.io/ajandam') && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
