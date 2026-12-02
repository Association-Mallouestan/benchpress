// Include this client script to register /sw.js. Theme UI can listen for:
// mallouestan:service-worker:registered, :progress, :complete, :ready, and :error.
// Progress events include completed, total, failed, and initialSetup in detail.
(function() {
  var eventPrefix = 'mallouestan:service-worker:';
  var hadController = Boolean(navigator.serviceWorker && navigator.serviceWorker.controller);
  var handledFirstControl = false;
  var precacheSummary = {
    completed: 0,
    total: 0,
    failed: 0,
    initialSetup: !hadController,
  };

  function dispatch(name, detail) {
    window.dispatchEvent(new CustomEvent(eventPrefix + name, { detail: detail }));
  }

  if (!('serviceWorker' in navigator)) return;

  navigator.serviceWorker.addEventListener('message', function(event) {
    var message = event.data;
    if (!message || (message.type !== 'PRECACHE_PROGRESS' && message.type !== 'PRECACHE_COMPLETE')) return;

    precacheSummary = {
      completed: message.completed,
      total: message.total,
      failed: message.failed,
      initialSetup: !hadController,
    };

    if (message.type === 'PRECACHE_COMPLETE') {
      dispatch('complete', precacheSummary);
    } else {
      dispatch('progress', precacheSummary);
    }
  });

  navigator.serviceWorker.addEventListener('controllerchange', function() {
    if (hadController || handledFirstControl || !navigator.serviceWorker.controller) return;

    handledFirstControl = true;
    dispatch('ready', precacheSummary);
    window.setTimeout(function() {
      window.location.reload();
    }, 700);
  });

  window.addEventListener('load', function() {
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .then(function(registration) {
        dispatch('registered', {
          scope: registration.scope,
          initialSetup: !hadController,
        });
      })
      .catch(function(error) {
        console.error('Service worker registration failed:', error);
        dispatch('error', { message: error.message || String(error) });
      });
  });
})();
