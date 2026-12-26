/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope;

void self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();

// 程序、字体、车站列表、线路走向：安装时全部存好
precacheAndRoute(self.__WB_MANIFEST);

// 看过的车站：先用缓存，同时在后台更新
registerRoute(
  ({ url, sameOrigin }) => sameOrigin && /\/data\/plans\/\d+\.json$/.test(url.pathname),
  new StaleWhileRevalidate({
    cacheName: 'plans',
    plugins: [new ExpirationPlugin({ maxEntries: 300, purgeOnQuotaError: true })],
  }),
);

const TILES = 'https://tiles.openfreemap.org';

// 底图说明文件：里面有当前版本的瓦片地址
registerRoute(
  ({ url }) => url.origin === TILES && url.pathname === '/planet',
  new NetworkFirst({ cacheName: 'tilejson', networkTimeoutSeconds: 3 }),
);

// 底图瓦片。瓦片地址每周换一次版本号（/planet/<版本>/z/x/y.pbf），
// 缓存时去掉版本号，否则换版本后以前看过的车站就离线打不开了。
registerRoute(
  ({ url }) => url.origin === TILES && url.pathname.endsWith('.pbf'),
  new StaleWhileRevalidate({
    cacheName: 'tiles',
    plugins: [
      {
        cacheKeyWillBeUsed: async ({ request }) =>
          request.url.replace(/\/planet\/[^/]+\//, '/planet/'),
      },
      new ExpirationPlugin({ maxEntries: 250, purgeOnQuotaError: true }),
    ],
  }),
);
