// Galpão 27 — Service Worker v2

const CACHE_NAME = "galpao27-sw-v2";

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then(keys =>
        Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
      ),
    ])
  );
});

self.addEventListener("push", (event) => {
  let data = { title: "Galpão 27", body: "Nova tarefa", tag: "galpao27-task", url: "/tasks" };

  if (event.data) {
    try {
      Object.assign(data, event.data.json());
    } catch {
      data.body = event.data.text() || data.body;
    }
  }

  const title = data.title;
  const options = {
    body: data.body,
    icon: "/favicon.ico",
    tag: data.tag || "galpao27",
    renotify: true,
    requireInteraction: Boolean(data.urgent),
    silent: false,
    data: { url: data.url || "/tasks" },
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
      .catch(() => {
        // Fallback: try the simplest possible notification
        return self.registration.showNotification("Galpão 27", { body: data.body });
      })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/tasks";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      // Focus existing window if open
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      // Otherwise open new window
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
