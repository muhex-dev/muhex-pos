(function() {
  var isAndroidApk = !!(window.AndroidBridge || location.hostname === 'appassets.androidplatform.net');
  if (!('serviceWorker' in navigator)) return;

  if (isAndroidApk) {
    // APK already bundles index.html offline via WebViewAssetLoader; remove any stale SW cache
    // (never touches localStorage or IndexedDB user data).
    navigator.serviceWorker.getRegistrations().then(function(regs) {
      regs.forEach(function(r) { r.unregister().catch(function() {}); });
    }).catch(function() {});
    if (window.caches && typeof window.caches.keys === 'function') {
      window.caches.keys().then(function(keys) {
        keys.forEach(function(k) { window.caches.delete(k).catch(function() {}); });
      }).catch(function() {});
    }
    return;
  }

  if (location.protocol === 'https:' || location.hostname === 'localhost') {
    window.addEventListener('load', function() {
      navigator.serviceWorker.register('./sw.js').catch(function() {});
    });
  }
})();
