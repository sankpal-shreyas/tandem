/* Tandem spring demo. Aarav's lever pulls Aaji's through a soft spring in software, but only
   inside the range her physio set and only as hard as the help limit allows. A sketch of the
   idea, not the real control software. */
(function () {
  'use strict';
  var demo = document.getElementById('spring-demo');
  if (!demo || !window.requestAnimationFrame || !window.DOMPoint) return;

  var byId = function (id) { return document.getElementById(id); };
  var svg = demo.querySelector('.demo-svg');
  var live = demo.querySelector('.demo-live');
  var input = byId('aarav-input');
  var outAngle = byId('aaji-angle');
  var outCount = byId('move-count');
  var spring = byId('spring');
  var aaji = { lever: byId('lever-aaji'), kite: byId('kite-aaji'), string: byId('string-aaji'), x: 190, y: 330 };
  var aarav = { lever: byId('lever-aarav'), kite: byId('kite-aarav'), string: byId('string-aarav'), x: 450, y: 330 };

  var RANGE = { min: 0, max: 35 };     // her physio's range, a hard stop
  var R = 2;                           // the weak arm's own pull back toward rest
  var LEVELS = {                       // help limit: spring stiffness k, force cap, damping c
    low:    { k: 10, cap: 50,  c: 5   },
    medium: { k: 22, cap: 140, c: 7.5 },
    high:   { k: 45, cap: 300, c: 11  }
  };
  var TIP = 150;                       // pivot to palm dome, in drawing units
  var KITE_Y = 100;                    // where each string meets its kite when the lever is upright

  var level = LEVELS.medium;
  var lead = Number(input.value);                 // Aarav's lever, in degrees
  var pos = level.k * lead / (level.k + R);       // Aaji's lever, starting where spring and arm balance
  var vel = 0, accel = 0, count = 0, armed = false;
  var capped = false, atStop = false, fill = null;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var swaying = !reduce;
  var t = 0, last = 0, frame = 0, sinceText = 0, visible = false, dragging = false;

  function r1(n) { return Math.round(n * 10) / 10; }

  /* Place one lever, its kite and the kite string. Returns the lever tip, where the spring hooks on. */
  function place(who, deg) {
    var a = deg * Math.PI / 180;
    var tip = { x: who.x + TIP * Math.sin(a), y: who.y - TIP * Math.cos(a) };
    var kx = tip.x + 34 * Math.sin(a);
    var ky = tip.y - 80;
    who.lever.setAttribute('transform', 'rotate(' + r1(deg) + ' ' + who.x + ' ' + who.y + ')');
    who.kite.setAttribute('transform', 'translate(' + r1(kx - who.x) + ' ' + r1(ky - KITE_Y) + ') rotate(' + r1(deg * 0.3) + ' ' + who.x + ' ' + KITE_Y + ')');
    who.string.setAttribute('d', 'M' + r1(tip.x) + ' ' + r1(tip.y) + ' Q' + r1((tip.x + kx) / 2 + 14) + ' ' + r1((tip.y + ky) / 2) + ' ' + r1(kx) + ' ' + r1(ky));
    return tip;
  }

  /* A zigzag with a fixed number of coils, so it visibly stretches as the tips move apart. */
  function zigzag(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y;
    var d = Math.sqrt(dx * dx + dy * dy) || 1;
    var ux = dx / d, uy = dy / d;
    var end = 16, coils = 14, mid = d - 2 * end;
    var amp = Math.max(4, Math.min(13, 13 - (d - 220) * 0.05));
    var path = 'M' + r1(a.x) + ' ' + r1(a.y) + ' L' + r1(a.x + ux * end) + ' ' + r1(a.y + uy * end);
    for (var i = 0; i < coils; i++) {
      var s = end + mid * (i + 0.5) / coils;
      var side = i % 2 ? -amp : amp;
      path += ' L' + r1(a.x + ux * s - uy * side) + ' ' + r1(a.y + uy * s + ux * side);
    }
    return path + ' L' + r1(b.x - ux * end) + ' ' + r1(b.y - uy * end) + ' L' + r1(b.x) + ' ' + r1(b.y);
  }

  function draw() {
    spring.setAttribute('d', zigzag(place(aaji, pos), place(aarav, lead)));
  }

  function showText() {
    var angle = String(Math.round(pos));
    if (outAngle.textContent !== angle) outAngle.textContent = angle;
    if (outCount.textContent !== String(count)) outCount.textContent = String(count);
  }

  function showFill() {                               // the teal part of the slider track
    if (input.value === fill) return;
    fill = input.value;
    input.style.setProperty('--fill', (Number(fill) / 50 * 100) + '%');
  }

  function bump() {                                   // the counter pops when a movement is counted
    showText();
    if (!reduce && outCount.animate) {
      outCount.animate([{ transform: 'scale(1.3)', color: '#2C6C7C' }, { transform: 'none' }],
        { duration: 450, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
    }
  }

  function step(dt) {
    var raw = level.k * (lead - pos);
    var pull = Math.max(-level.cap, Math.min(level.cap, raw));          // the spring, never stronger than the cap
    accel = pull - R * pos - level.c * vel;                              // the arm resists a little and damps the motion
    vel += accel * dt;
    pos += vel * dt;
    if (pos < RANGE.min) { pos = RANGE.min; vel = 0; }
    if (pos > RANGE.max) { pos = RANGE.max; vel = 0; }
    var nowCapped = Math.abs(raw) > level.cap;                           // the help limit is holding the pull back
    var nowStop = pos === RANGE.max && accel > 0;                        // her lever is pressed against the stop
    if (nowCapped !== capped) { capped = nowCapped; spring.classList.toggle('is-capped', capped); }
    if (nowStop !== atStop) { atStop = nowStop; svg.classList.toggle('is-at-stop', atStop); }
    if (pos > 15) armed = true;                       // one movement: past 15 degrees and back under 5
    else if (armed && pos < 5) { armed = false; count++; bump(); }
  }

  function tick(now) {
    frame = 0;
    var dt = last ? Math.min((now - last) / 1000, 1 / 30) : 0;
    last = now;
    if (swaying) {                                    // a hint until the visitor touches a control
      t += dt;
      lead = 22 + 22 * Math.sin(2 * Math.PI * t / 4);
      input.value = Math.round(lead);
      showFill();
    }
    step(dt);
    draw();
    var still = !swaying && !dragging && Math.abs(vel) < 0.01 && (Math.abs(accel) < 0.01 || atStop);
    sinceText += dt;
    if (sinceText >= 0.1 || still) { sinceText = 0; showText(); }
    if (visible && !still) frame = window.requestAnimationFrame(tick);
  }

  function wake() {
    if (visible && !frame) { last = 0; frame = window.requestAnimationFrame(tick); }
  }

  function takeOver() {
    if (!swaying) return;
    swaying = false;
    lead = Number(input.value);
    wake();
  }

  input.addEventListener('input', function () {
    takeOver();
    lead = Number(input.value);
    showFill();
    wake();
  });

  Array.prototype.forEach.call(demo.querySelectorAll('input[name="help"]'), function (radio) {
    radio.addEventListener('change', function () {
      takeOver();
      level = LEVELS[radio.value];
      wake();
    });
  });

  demo.addEventListener('focusin', takeOver);

  /* Dragging Aarav's lever in the drawing moves the slider too. */
  function pointAt(event) {
    var p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return { x: p.x, deg: Math.atan2(p.x - aarav.x, aarav.y - p.y) * 180 / Math.PI };
  }

  function drag(event) {
    if (!dragging) return;
    input.value = Math.max(0, Math.min(50, Math.round(pointAt(event).deg)));
    lead = Number(input.value);
    showFill();
    wake();
  }

  svg.addEventListener('pointerdown', function (event) {
    if (event.button !== 0 || pointAt(event).x < 300) return;
    takeOver();
    dragging = true;
    svg.setPointerCapture(event.pointerId);
    demo.classList.add('is-dragging');
    drag(event);
  });

  svg.addEventListener('pointermove', drag);

  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) {
    svg.addEventListener(type, function () {
      dragging = false;
      demo.classList.remove('is-dragging');
      wake();
    });
  });

  /* Only animate while the demo is on screen. */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      wake();
    }).observe(live);
  } else {
    visible = true;
    wake();
  }

  showFill();
  draw();
  showText();
})();
