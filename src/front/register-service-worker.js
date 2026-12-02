// Include this client script to register /sw.js. Theme UI can listen for:
// mallouestan:service-worker:registered, :progress, :complete, :ready, and :error.
// Progress events include completed, total, failed, and initialSetup in detail.
(function() {
  var eventPrefix = 'mallouestan:service-worker:';
  var hadController = Boolean(navigator.serviceWorker && navigator.serviceWorker.controller);
  var initialSetup = !hadController;
  var registrationResolved = false;
  var pendingPrecacheMessage = null;
  var pendingControllerChange = false;
  var handledFirstControl = false;
  var firstLoadTimer = null;
  var precacheSummary = {
    completed: 0,
    total: 0,
    failed: 0,
    initialSetup: initialSetup,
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
      initialSetup: initialSetup,
    };

    if (!registrationResolved) {
      pendingPrecacheMessage = message;
      return;
    }

    dispatchPrecacheMessage(message);
  });

  navigator.serviceWorker.addEventListener('controllerchange', function() {
    if (hadController || handledFirstControl || !navigator.serviceWorker.controller) return;
    if (!registrationResolved) {
      pendingControllerChange = true;
      return;
    }
    if (!initialSetup) return;

    finishFirstLoad();
  });

  window.addEventListener('load', function() {
    navigator.serviceWorker.getRegistration()
      .then(function(registration) {
        if (registration && (registration.active || registration.installing || registration.waiting)) {
          return { registration: registration, newlyRegistered: false };
        }

        return navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
          .then(function(newRegistration) {
            return { registration: newRegistration, newlyRegistered: true };
          });
      })
      .then(function(result) {
        var registration = result.registration;
        initialSetup = !hadController && (
          result.newlyRegistered ||
          (!registration.active && Boolean(registration.installing))
        );
        precacheSummary.initialSetup = initialSetup;
        registrationResolved = true;
        dispatch('registered', {
          scope: registration.scope,
          initialSetup: initialSetup,
        });
        if (pendingPrecacheMessage && initialSetup) {
          dispatchPrecacheMessage(pendingPrecacheMessage);
        }

        if (pendingControllerChange && initialSetup && navigator.serviceWorker.controller) {
          finishFirstLoad();
        }

        if (initialSetup && registration.installing) {
          var installingWorker = registration.installing;
          installingWorker.addEventListener('statechange', function() {
            if (installingWorker.state === 'redundant') {
              dispatch('error', { message: 'The service worker install did not complete.' });
            }
          });
        }
      })
      .catch(function(error) {
        console.error('Service worker registration failed:', error);
        dispatch('error', { message: error.message || String(error) });
      });
  });

  function dispatchPrecacheMessage(message) {
    if (message.type === 'PRECACHE_COMPLETE') {
      dispatch('complete', precacheSummary);
      if (initialSetup && !hadController && !handledFirstControl) {
        window.clearTimeout(firstLoadTimer);
        firstLoadTimer = window.setTimeout(finishFirstLoad, 5000);
      }
    } else {
      dispatch('progress', precacheSummary);
    }
  }

  function finishFirstLoad() {
    if (hadController || !initialSetup || handledFirstControl) return;
    handledFirstControl = true;
    window.clearTimeout(firstLoadTimer);
    dispatch('ready', precacheSummary);
    window.setTimeout(function() {
      window.location.reload();
    }, 700);
  }
})();
