(function() {
  if (!('serviceWorker' in navigator)) return;

  var eventPrefix = 'mallouestan:service-worker:';
  var status = null;
  var hadFailures = false;

  function createStatus() {
    var panel = document.createElement('aside');
    panel.className = 'offline-setup';
    panel.setAttribute('role', 'status');
    panel.setAttribute('aria-live', 'polite');
    panel.setAttribute('aria-atomic', 'true');

    var spinner = document.createElement('span');
    spinner.className = 'offline-setup__spinner';
    spinner.setAttribute('aria-hidden', 'true');

    var content = document.createElement('div');
    content.className = 'offline-setup__content';

    var heading = document.createElement('strong');
    heading.textContent = 'Preparing offline access';

    var message = document.createElement('span');
    message.className = 'offline-setup__message';
    message.textContent = 'This first visit may refresh once while pages and assets are saved.';

    var progress = document.createElement('progress');
    progress.className = 'offline-setup__progress';
    progress.max = 1;
    progress.value = 0;
    progress.setAttribute('aria-label', 'Offline setup progress');

    content.appendChild(heading);
    content.appendChild(message);
    content.appendChild(progress);
    panel.appendChild(spinner);
    panel.appendChild(content);
    document.body.appendChild(panel);

    return { panel: panel, heading: heading, message: message, progress: progress };
  }

  function getStatus() {
    if (!status) status = createStatus();
    return status;
  }

  window.addEventListener('load', function() {
    if (!navigator.serviceWorker.controller) getStatus();
  });

  window.addEventListener(eventPrefix + 'progress', function(event) {
    var data = event.detail;
    if (!data.initialSetup) return;

    var currentStatus = getStatus();
    var total = Math.max(data.total, 1);
    currentStatus.progress.max = total;
    currentStatus.progress.value = data.completed;
    hadFailures = data.failed > 0;

    var updateInterval = Math.max(1, Math.ceil(total / 10));
    if (data.completed === 0 || data.completed === total || data.completed % updateInterval === 0) {
      currentStatus.message.textContent = hadFailures
        ? `Saving pages and assets (${data.completed} of ${total}); some items need another try.`
        : `Saving pages and assets (${data.completed} of ${total}).`;
    }
  });

  window.addEventListener(eventPrefix + 'complete', function(event) {
    var data = event.detail;
    if (!data.initialSetup) return;

    var currentStatus = getStatus();
    hadFailures = data.failed > 0;
    currentStatus.progress.max = Math.max(data.total, 1);
    currentStatus.progress.value = data.completed;
    currentStatus.message.textContent = hadFailures
      ? 'Some items could not be saved and will be fetched when needed.'
      : 'Offline access is ready. Refreshing this page to finish setup.';
  });

  window.addEventListener(eventPrefix + 'ready', function(event) {
    var data = event.detail || {};
    var currentStatus = getStatus();
    hadFailures = hadFailures || data.failed > 0;
    currentStatus.panel.classList.add(hadFailures ? 'offline-setup--error' : 'offline-setup--ready');
    currentStatus.heading.textContent = hadFailures ? 'Offline setup finished' : 'Offline access is ready';
    currentStatus.message.textContent = hadFailures
      ? 'Some items will be saved as you browse. Refreshing this page now.'
      : 'Refreshing once so this page and its assets are saved.';
    currentStatus.progress.value = currentStatus.progress.max;
  });

  window.addEventListener(eventPrefix + 'error', function() {
    if (!status) return;

    status.panel.classList.add('offline-setup--error');
    status.heading.textContent = 'Offline setup unavailable';
    status.message.textContent = 'You can keep browsing online. Setup will retry on a future visit.';
    status.progress.hidden = true;
    window.setTimeout(function() {
      if (status) {
        status.panel.remove();
        status = null;
      }
    }, 7000);
  });
})();
