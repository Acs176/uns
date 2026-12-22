// The service worker: keeps the app on the phone (it opens without internet) and shows the notifications.
import { clientsClaim } from "workbox-core";
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { keysOf, pull } from "./api.js";
import { aboutMessage, open } from "./crypto.js";
import { get } from "./store.js";
import { texts } from "./texts.js";

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
if (import.meta.env.PROD) registerRoute(new NavigationRoute(createHandlerBoundToURL("index.html"), { denylist: [/\/api\//] }));

// The push carries the message still sealed: it is opened here, on the phone. iOS takes the permission away from an app
// that gets a push and shows nothing, so whatever fails, something is shown.
self.addEventListener("push", e => e.waitUntil((async () => {
  let me, keys, title = "Uns", body, unread = 1;
  try {
    const m = e.data.json();
    unread = m.unread;
    me = await get("me");
    keys = keysOf(me);
    title = me.peer.name + (unread > 1 ? ` (${unread})` : "");
    if (m.body && await get("preview") !== false) {
      const c = open(keys.key, m.body, aboutMessage(m.sender, m.id));
      const t = texts(me.lang);
      body = c.kind === "fix" ? `${t.fixPush}: ${c.text}` : c.kind === "photo" ? t.photo : c.kind === "audio" ? t.audio : c.kind === "sticker" ? t.sticker : c.kind === "react" ? t.reactPush(c.emoji) : c.text;
    }
  } catch (err) { console.error("push", err); }
  await self.registration.showNotification(title, {
    body: body ?? texts(me?.lang).newMessage, tag: "message", renotify: true, icon: "icon-192.png", badge: "badge.png",
  });
  await self.navigator.setAppBadge?.(unread).catch(() => {});
  if (keys) await pull(keys).catch(() => {}); // so it's already there when the app opens, and the other one sees it arrived
})()));

self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(ws => ws[0]?.focus() ?? clients.openWindow(self.registration.scope)));
});
