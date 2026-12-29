/* BADEM Baklava — Clean Web Push Service Worker (No HTML/API Caching) */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "متجر بادم",
    body: "لديك إشعار جديد من متجر بادم",
    url: "/",
    tag: "badem-push",
    badgeCount: undefined,
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        payload = {
          title: typeof parsed.title === "string" && parsed.title.trim() ? parsed.title : payload.title,
          body: typeof parsed.body === "string" ? parsed.body : payload.body,
          url: typeof parsed.url === "string" && parsed.url.startsWith("/") ? parsed.url : "/",
          tag: typeof parsed.tag === "string" && parsed.tag.trim() ? parsed.tag : "badem-push",
          badgeCount: typeof parsed.badgeCount === "number" ? parsed.badgeCount : undefined,
        };
      }
    }
  } catch {
    try {
      const text = event.data ? event.data.text() : "";
      if (text) payload.body = text;
    } catch {
      // fallback to default payload
    }
  }

  const isAdminNotification = payload.url.startsWith("/admin");
  const tasks = [];

  tasks.push(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      dir: "rtl",
      lang: "ar",
      tag: payload.tag,
      renotify: true,
      vibrate: [200, 100, 200, 100, 300],
      requireInteraction: isAdminNotification,
      actions: [{ action: "open", title: "📦 فتح الطلب الآن" }],
      data: { url: payload.url },
    })
  );

  // إرسال إشارة فورية لجميع النوافذ المفتوحة لإظهار نافذة قبول الطلب خلال أقل من ثانية
  tasks.push(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          client.postMessage({ type: "BADEM_NEW_ORDER_PUSH" });
        }
      })
      .catch(() => {})
  );

  if (typeof payload.badgeCount === "number" && self.navigator) {
    if (payload.badgeCount > 0 && typeof self.navigator.setAppBadge === "function") {
      tasks.push(self.navigator.setAppBadge(payload.badgeCount).catch(() => {}));
    } else if (payload.badgeCount <= 0 && typeof self.navigator.clearAppBadge === "function") {
      tasks.push(self.navigator.clearAppBadge().catch(() => {}));
    }
  }

  event.waitUntil(Promise.all(tasks));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    event.notification &&
    event.notification.data &&
    typeof event.notification.data.url === "string" &&
    event.notification.data.url.startsWith("/")
      ? event.notification.data.url
      : "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        const origin = self.location.origin;
        const fullTargetUrl = origin + targetUrl;

        for (const client of clientList) {
          if (client.url === fullTargetUrl && "focus" in client) {
            return client.focus();
          }
        }

        for (const client of clientList) {
          const isAdminTarget = targetUrl.startsWith("/admin");
          const isClientAdmin = client.url.startsWith(origin + "/admin");
          if (isAdminTarget === isClientAdmin && "focus" in client) {
            if ("navigate" in client && client.url !== fullTargetUrl) {
              return client.navigate(fullTargetUrl).then(() => client.focus()).catch(() => client.focus());
            }
            return client.focus();
          }
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
