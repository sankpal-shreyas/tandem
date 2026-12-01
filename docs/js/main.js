/* Tandem: header state, reading progress, current nav link, reveals and the lightbox. */
(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';

  /* Header shadow after 8px, and the reading progress bar where CSS scroll timelines are missing. */
  var header = document.getElementById('site-header');
  var bar = header.querySelector('.read-progress');
  var cssBar = !!(window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()'));
  var maxScroll = 1;
  var scrolled = null;

  function measure() {
    if (!cssBar) maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  }

  function onScroll() {
    var y = window.scrollY;
    var now = y > 8;
    if (now !== scrolled) { scrolled = now; header.classList.toggle('is-scrolled', now); }
    if (!cssBar && bar) bar.style.transform = 'scaleX(' + Math.min(1, y / maxScroll).toFixed(4) + ')';
  }

  function refresh() {                                       // in the next frame, after layout, never during it
    window.requestAnimationFrame(function () { measure(); onScroll(); });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', refresh);
  if (!cssBar) window.addEventListener('load', refresh);
  refresh();

  /* The nav link for the section being read. Sections without a link keep the one before them. */
  var navList = document.querySelector('.nav ul');
  var linkFor = {};
  Array.prototype.forEach.call(navList.querySelectorAll('a[href^="#"]'), function (a) {
    linkFor[a.getAttribute('href').slice(1)] = a;
  });
  var sections = Array.prototype.slice.call(document.querySelectorAll('main > section'));
  var canSlide = !reduce && !!(window.KeyframeEffect && 'pseudoElement' in KeyframeEffect.prototype);
  var current = null;

  function setCurrent(link) {
    if (link === current) return;
    var prev = current;
    var left = link ? link.offsetLeft : 0;                    // read layout before changing anything
    var width = link ? link.offsetWidth : 0;
    var from = prev && link ? { left: prev.offsetLeft, width: prev.offsetWidth } : null;
    var shown = navList.scrollLeft;
    var view = navList.clientWidth;
    if (prev) prev.removeAttribute('aria-current');
    if (link) link.setAttribute('aria-current', 'true');
    if (!link) navList.scrollLeft = 0;
    else if (left < shown || left + width > shown + view) navList.scrollLeft = left - 24;
    if (canSlide && from && !link.classList.contains('nav-cta') && !prev.classList.contains('nav-cta')) {
      link.animate([                                          // the bar slides over from the previous link
        { transform: 'translateX(' + (from.left - left) + 'px) scaleX(' + (from.width / width) + ')' },
        { transform: 'none' }
      ], { duration: 380, easing: EASE, pseudoElement: '::after' });
    }
    current = link;
  }

  if ('IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var link = null;
        for (var i = sections.indexOf(entry.target); i >= 0 && !link; i--) link = linkFor[sections[i].id] || null;
        setCurrent(link);
      });
    }, { rootMargin: '-35% 0px -65% 0px' });                  // a line 35% of the way down the screen
    sections.forEach(function (section) { spy.observe(section); });
  }

  /* Reveals: CSS holds each element back until it is 15% on screen. Nothing is hidden under reduced motion. */
  var reveals = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
  reveals.forEach(function (el) {
    var kind = el.getAttribute('data-reveal');
    var items = kind === 'stagger' ? el.children : kind === 'timeline' ? el.querySelectorAll('li') : null;
    if (items) Array.prototype.forEach.call(items, function (item, i) { item.style.setProperty('--i', i); });
  });

  if ('IntersectionObserver' in window) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-revealed');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.15 });
    reveals.forEach(function (el) { observer.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-revealed'); });
  }

  /* Lightbox. Every figure links to its largest file, so it also works without JavaScript. */
  var dialog = document.getElementById('lightbox');
  if (!dialog || typeof dialog.showModal !== 'function') return;

  var big = document.createElement('img');
  big.className = 'lightbox-img';
  big.decoding = 'async';
  dialog.appendChild(big);
  var opener = null;
  var thumb = null;
  var closing = false;
  var canZoom = !reduce && typeof big.animate === 'function';

  function zoom(fromRect, toRect, backwards, done) {          // FLIP: from the figure to the centre, or back
    var dx = (fromRect.left + fromRect.width / 2) - (toRect.left + toRect.width / 2);
    var dy = (fromRect.top + fromRect.height / 2) - (toRect.top + toRect.height / 2);
    var frames = [
      { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(' + (fromRect.width / toRect.width) + ')', opacity: 0.35 },
      { transform: 'none', opacity: 1 }
    ];
    if (backwards) frames.reverse();
    var run = big.animate(frames, { duration: backwards ? 300 : 460, easing: EASE, fill: backwards ? 'forwards' : 'none' });
    if (done) run.onfinish = done;
  }

  document.addEventListener('click', function (event) {
    var link = event.target.closest ? event.target.closest('a.zoom') : null;
    if (!link || event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var img = link.querySelector('img');
    if (!img) return;
    event.preventDefault();
    opener = link;
    thumb = img;
    var w = Number(img.getAttribute('width'));
    var h = Number(img.getAttribute('height'));
    var largest = link.getAttribute('href').match(/-(\d+)\.webp$/);
    big.getAnimations().forEach(function (a) { a.cancel(); });
    big.width = w;
    big.height = h;
    big.style.setProperty('--ratio', w / h);
    big.style.setProperty('--largest', (largest ? largest[1] : w) + 'px');
    big.classList.toggle('is-cream', img.classList.contains('is-cream'));
    big.alt = img.alt;
    big.src = img.currentSrc || img.src;                      // already on screen, so it shows at once
    var full = new Image();
    full.src = link.href;
    full.decode().then(function () { if (opener === link) big.src = link.href; }, function () {});
    dialog.showModal();
    if (canZoom) zoom(img.getBoundingClientRect(), big.getBoundingClientRect(), false);
  });

  function shut() {
    if (closing || !dialog.open) return;
    if (!canZoom || !thumb) { dialog.close(); return; }
    closing = true;
    dialog.classList.add('is-closing');
    zoom(thumb.getBoundingClientRect(), big.getBoundingClientRect(), true, function () { dialog.close(); });
  }

  dialog.addEventListener('cancel', function (event) { event.preventDefault(); shut(); });   // Esc
  dialog.querySelector('.lightbox-close').addEventListener('click', shut);
  dialog.addEventListener('click', function (event) { if (event.target === dialog) shut(); });

  dialog.addEventListener('close', function () {
    closing = false;
    dialog.classList.remove('is-closing');
    big.getAnimations().forEach(function (a) { a.cancel(); });
    big.removeAttribute('src');
    if (opener) opener.focus();
    opener = null;
    thumb = null;
  });
})();
