const CACHE_NAME = 'camp-checklist-v3';
const RELATIVE_URLS_TO_CACHE = [
    './',
    './index.html',
    './manifest.json',
    // レシピJSON（初回ロード時にキャッシュ）
    './recipes/index.json',
    './recipes/core.json',
    './recipes/meat.json',
    './recipes/seafood.json',
    './recipes/vegetable.json',
    './recipes/noodle.json',
    './recipes/rice.json',
    './recipes/snack.json',
    './recipes/soup.json',
    './recipes/convenience.json',
];

function getScopedUrls() {
    const scope = self.registration ? self.registration.scope : self.location.origin + '/';
    return RELATIVE_URLS_TO_CACHE.map((path) => new URL(path, scope).toString());
}

// インストール時にキャッシュ
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(getScopedUrls()))
            .then(() => self.skipWaiting()) // 新しいSWをすぐにアクティブ化
    );
});

// Stale-While-Revalidate: キャッシュを即座に返しつつ、バックグラウンドで更新
async function staleWhileRevalidate(request) {
    const cache = await caches.open(CACHE_NAME);
    const cachedResponse = await cache.match(request);

    // バックグラウンドで更新（キャッシュヒット時も実行）
    const fetchPromise = fetch(request).then((response) => {
        if (response && response.ok) {
            cache.put(request, response.clone());
        }
        return response;
    }).catch(() => null);

    // キャッシュがあれば即座に返す、なければフェッチを待つ
    const response = cachedResponse || (await fetchPromise);
    return response || Response.error();
}

// フェッチ時の戦略
self.addEventListener('fetch', (event) => {
    // GETリクエスト以外はSWで介入しない（Gemini APIへのPOST等）
    if (event.request.method !== 'GET') {
        return;
    }

    const url = new URL(event.request.url);

    // 同一オリジン以外の通信（外部API等）はSWでキャッシュしない
    if (url.origin !== self.location.origin) {
        return;
    }

    // レシピJSONはStale-While-Revalidate
    if (url.pathname.includes('/recipes/') && url.pathname.endsWith('.json')) {
        event.respondWith(staleWhileRevalidate(event.request));
        return;
    }

    // SPAのページ遷移（navigate）はネットワークファースト＋オフライン時はindex.htmlへフォールバック
    if (event.request.mode === 'navigate') {
        event.respondWith(
            fetch(event.request)
                .then((response) => {
                    if (response.status === 200) {
                        const responseClone = response.clone();
                        caches.open(CACHE_NAME)
                            .then((cache) => cache.put(event.request, responseClone));
                    }
                    return response;
                })
                .catch(async () => {
                    const scope = self.registration ? self.registration.scope : self.location.origin + '/';
                    const cachedPage =
                        (await caches.match(event.request)) ||
                        (await caches.match(new URL('./index.html', scope).toString())) ||
                        (await caches.match(new URL('./', scope).toString()));
                    return cachedPage || Response.error();
                })
        );
        return;
    }

    // その他の同一オリジンアセット（JS/CSS/画像等）はネットワークファースト
    event.respondWith(
        fetch(event.request)
            .then((response) => {
                if (response.status === 200) {
                    const responseClone = response.clone();
                    caches.open(CACHE_NAME)
                        .then((cache) => cache.put(event.request, responseClone));
                }
                return response;
            })
            .catch(async () => {
                const cached = await caches.match(event.request);
                return cached || Response.error();
            })
    );
});

// 古いキャッシュを削除
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames
                    .filter((name) => name !== CACHE_NAME)
                    .map((name) => caches.delete(name))
            );
        }).then(() => self.clients.claim()) // 既存タブにも新SWを適用
    );
});
