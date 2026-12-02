// Pair Markdown footnote references with their notes and reveal each note on hover or focus.
(function() {
  "use strict";

  var svgNamespace = 'http://www.w3.org/2000/svg';
  var connectorIndex = 0;

  function initializeMarginFootnotes() {
    var containers = document.querySelectorAll('.article-body, .page-content');
    var groups = [];

    for (var containerIndex = 0; containerIndex < containers.length; containerIndex++) {
      var container = containers[containerIndex];
      var footnotes = container.querySelector('.footnotes');
      if (!footnotes) continue;

      var references = container.querySelectorAll('.footnote-ref a[href^="#fn"]');
      var notePairs = [];

      for (var referenceIndex = 0; referenceIndex < references.length; referenceIndex++) {
        var reference = references[referenceIndex];
        var noteId = reference.getAttribute('href').slice(1);
        var note = document.getElementById(noteId);
        if (!note || !footnotes.contains(note)) continue;

        var pair = findNotePair(notePairs, note);
        if (!pair) {
          pair = { note: note, references: [], hideTimer: null };
          notePairs.push(pair);
        }

        pair.references.push(reference);
        bindReferenceEvents(reference, pair);
      }

      for (var noteIndex = 0; noteIndex < notePairs.length; noteIndex++) {
        bindNoteEvents(notePairs[noteIndex]);
      }

      if (notePairs.length) {
        container.classList.add('has-margin-footnotes');
        var connectors = createConnectors(container, notePairs);
        groups.push({ container: container, notePairs: notePairs, connectors: connectors });
      }
    }

    if (groups.length) {
      positionMarginFootnotes(groups);
      window.addEventListener('load', function() {
        positionMarginFootnotes(groups);
      });
      window.addEventListener('resize', function() {
        positionMarginFootnotes(groups);
      });
    }
  }

  function createConnectors(container, notePairs) {
    if (!notePairs.length) return null;

    var svg = document.createElementNS(svgNamespace, 'svg');
    svg.setAttribute('class', 'footnote-connectors');
    svg.setAttribute('aria-hidden', 'true');
    var definitions = document.createElementNS(svgNamespace, 'defs');
    svg.appendChild(definitions);

    for (var index = 0; index < notePairs.length; index++) {
      var pair = notePairs[index];
      var gradientId = 'footnote-connector-gradient-' + (++connectorIndex);
      var gradient = document.createElementNS(svgNamespace, 'linearGradient');
      gradient.setAttribute('id', gradientId);
      gradient.setAttribute('gradientUnits', 'userSpaceOnUse');
      pair.gradient = gradient;

      var color = window.getComputedStyle(pair.note).borderLeftColor;
      var start = document.createElementNS(svgNamespace, 'stop');
      start.setAttribute('offset', '0');
      start.setAttribute('stop-color', color);
      start.setAttribute('stop-opacity', '1');
      var end = document.createElementNS(svgNamespace, 'stop');
      end.setAttribute('offset', '1');
      end.setAttribute('stop-color', color);
      end.setAttribute('stop-opacity', '0');
      gradient.appendChild(start);
      gradient.appendChild(end);
      definitions.appendChild(gradient);

      var path = document.createElementNS(svgNamespace, 'path');
      path.setAttribute('class', 'footnote-connector');
      path.setAttribute('pathLength', '1');
      path.setAttribute('stroke', 'url(#' + gradientId + ')');
      svg.appendChild(path);
      pair.connector = path;
      pair.container = container;
    }

    container.insertBefore(svg, container.firstChild);
    return svg;
  }

  // Repeated references can point to the same note, so keep them in one hover group.
  function findNotePair(notePairs, note) {
    for (var index = 0; index < notePairs.length; index++) {
      if (notePairs[index].note === note) return notePairs[index];
    }
    return null;
  }

  function bindReferenceEvents(reference, pair) {
    reference.addEventListener('mouseenter', function() {
      showNote(pair, reference);
    });
    reference.addEventListener('mouseleave', function() {
      scheduleNoteHide(pair);
    });
    reference.addEventListener('focus', function() {
      showNote(pair, reference);
    });
    reference.addEventListener('blur', function() {
      scheduleNoteHide(pair);
    });
  }

  function bindNoteEvents(pair) {
    pair.note.addEventListener('mouseenter', function() {
      showNote(pair);
    });
    pair.note.addEventListener('mouseleave', function() {
      scheduleNoteHide(pair);
    });
  }

  function showNote(pair, reference) {
    window.clearTimeout(pair.hideTimer);
    if (reference) pair.activeReference = reference;
    if (!pair.activeReference) pair.activeReference = pair.references[0];
    pair.note.classList.add('is-active');
    pair.connector.classList.add('is-active');
    updatePairConnector(pair);
  }

  // Delay hiding briefly so the pointer can move from the reference into the margin note.
  function scheduleNoteHide(pair) {
    window.clearTimeout(pair.hideTimer);
    pair.hideTimer = window.setTimeout(function() {
      var stillActive = pair.note.matches(':hover');
      for (var index = 0; index < pair.references.length; index++) {
        var reference = pair.references[index];
        if (reference.matches(':hover') || reference === document.activeElement) {
          stillActive = true;
          break;
        }
      }
      if (!stillActive) {
        pair.note.classList.remove('is-active');
        pair.connector.classList.remove('is-active');
        pair.activeReference = null;
      }
    }, 180);
  }

  // Keep the notes in reference order and push each one below the preceding note.
  function positionMarginFootnotes(groups) {
    var isDesktop = window.matchMedia('(min-width: 1200px)').matches;
    for (var groupIndex = 0; groupIndex < groups.length; groupIndex++) {
      var group = groups[groupIndex];
      var containerRect = group.container.getBoundingClientRect();
      var nextAvailableTop = 0;

      for (var pairIndex = 0; pairIndex < group.notePairs.length; pairIndex++) {
        var pair = group.notePairs[pairIndex];
        if (!isDesktop) {
          pair.note.style.top = '';
          continue;
        }

        var referenceRect = pair.references[0].getBoundingClientRect();
        var referenceTop = referenceRect.top - containerRect.top;
        var noteTop = Math.max(referenceTop, nextAvailableTop);
        pair.note.style.top = noteTop + 'px';
        nextAvailableTop = noteTop + pair.note.offsetHeight + 12;
      }

      updateConnectors(group, containerRect, isDesktop);
    }
  }

  function updateConnectors(group, containerRect, isDesktop) {
    var svg = group.connectors;
    var width = Math.max(containerRect.width, 1);
    var height = Math.max(containerRect.height, 1);
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);

    if (!isDesktop) return;

    for (var index = 0; index < group.notePairs.length; index++) {
      var pair = group.notePairs[index];
      updatePairConnector(pair, containerRect);
    }
  }

  function updatePairConnector(pair, containerRect) {
    if (!pair.connector) return;

    containerRect = containerRect || pair.container.getBoundingClientRect();
    var noteRect = pair.note.getBoundingClientRect();
    var reference = pair.activeReference || pair.references[0];
    var referenceRect = reference.getBoundingClientRect();
    var startX = noteRect.left - containerRect.left;
    var startY = noteRect.top + noteRect.height / 2 - containerRect.top;
    var endX = referenceRect.left + referenceRect.width / 2 - containerRect.left;
    var endY = referenceRect.top + referenceRect.height / 2 - containerRect.top;
    var curve = Math.max((startX - endX) * 0.35, 24);

    pair.gradient.setAttribute('x1', startX);
    pair.gradient.setAttribute('y1', startY);
    pair.gradient.setAttribute('x2', endX);
    pair.gradient.setAttribute('y2', endY);
    pair.connector.setAttribute(
      'd',
      'M ' + startX + ' ' + startY +
      ' C ' + (startX - curve) + ' ' + startY +
      ', ' + (endX + curve) + ' ' + endY +
      ', ' + endX + ' ' + endY
    );
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeMarginFootnotes);
  } else {
    initializeMarginFootnotes();
  }
}());
