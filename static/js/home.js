/* ==========================================================================
   Seedform — home page
   - Hero: the renders circle the headline on two rings. They turn slowly,
     faster while the page is scrolled, and spread out and fade as you leave.
   - Statement: the section holds while its lines light up one by one.
   - Works: on a desktop (≥1024px) the project track slides sideways while the
     page scrolls down. Below 1024px the page simply scrolls.
   ========================================================================== */
(function () {
  "use strict";

  var root = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var desktop = window.matchMedia("(min-width: 1024px)");

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* --------------------------------------------------------------- Orbit */
  function initOrbit() {
    var hero = document.querySelector("[data-hero]");
    var orbit = document.querySelector("[data-orbit]");
    if (!hero || !orbit) return;
    var cards = Array.prototype.map.call(orbit.querySelectorAll(".orbit__card"), function (el) {
      return { el: el, ring: Number(el.getAttribute("data-ring")), a: Number(el.getAttribute("data-a")) * Math.PI / 180, tilt: Number(el.getAttribute("data-tilt")) };
    });
    var w = 0, h = 0, radii = [[0, 0], [0, 0]];
    var phase = [0, 0], boost = 0, spread = 0;
    var lastY = window.scrollY, lastT = performance.now(), raf = 0, visible = true;

    function measure() {
      w = hero.clientWidth; h = hero.clientHeight;
      // Wide screens: two ellipses around the copy. Narrow screens: the rings are
      // wider than the screen, so the renders sit above and below the copy.
      radii = w >= 760
        ? [[w * 0.4, h * 0.44], [w * 0.62, h * 0.72]]
        : [[w * 0.7, h * 0.41], [w * 1.02, h * 0.6]];
    }
    function place() {
      cards.forEach(function (c) {
        var ang = c.a + (c.ring ? -phase[1] : phase[0]);
        var r = radii[c.ring];
        var k = 1 + spread * (0.3 + c.ring * 0.25);
        var x = Math.cos(ang) * r[0] * k;
        var y = Math.sin(ang) * r[1] * k;
        var rot = c.tilt + Math.sin(ang) * 8;
        c.el.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0) rotate(" + rot.toFixed(2) + "deg)";
      });
    }
    function frame(now) {
      var dt = Math.min(64, now - lastT);
      lastT = now;
      var y = window.scrollY;
      var v = Math.abs(y - lastY) / Math.max(dt, 1);
      lastY = y;
      // Scrolling speeds the rings up; the extra speed eases away afterwards.
      boost += (Math.min(v, 3) - boost) * 0.06;
      var step = (0.000045 + boost * 0.00022) * dt; // one turn in about 140 s at rest
      phase[0] += step;
      phase[1] += step * 0.75;
      spread = clamp(y / (h * 0.85), 0, 1);
      orbit.style.opacity = (1 - spread).toFixed(3);
      place();
      raf = visible ? requestAnimationFrame(frame) : 0;
    }

    measure();
    place();
    window.addEventListener("resize", function () { measure(); place(); });
    // The renders arrive one after another (during the loading screen on a first visit).
    requestAnimationFrame(function () { orbit.classList.add("is-on"); });
    if (reduce) return;

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible && !raf) { lastT = performance.now(); lastY = window.scrollY; raf = requestAnimationFrame(frame); }
      }).observe(hero);
    }
    raf = requestAnimationFrame(frame);
  }

  /* ----------------------------------------------------------- Statement */
  function initStatement() {
    var sec = document.querySelector("[data-statement]");
    if (!sec) return;
    var lines = sec.querySelectorAll("[data-line]");
    if (reduce) {
      lines.forEach(function (l) { l.classList.add("is-lit"); });
      sec.style.height = "auto";
      return;
    }
    var queued = false;
    function update() {
      queued = false;
      var total = sec.offsetHeight - window.innerHeight;
      var p = total > 0 ? clamp(-sec.getBoundingClientRect().top / total, 0, 1) : 1;
      lines.forEach(function (l, i) {
        l.classList.toggle("is-lit", p >= (i + 0.35) / (lines.length + 0.2));
      });
    }
    function queue() { if (!queued) { queued = true; requestAnimationFrame(update); } }
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    update();
  }

  /* --------------------------------------------------------------- Works */
  function initWorks() {
    var works = document.querySelector("[data-works]");
    var track = document.querySelector("[data-works-track]");
    if (!works || !track) return;
    var stick = works.querySelector(".works__stick");
    var bar = works.querySelector("[data-progress]");
    var panels = works.querySelectorAll(".p-panel");
    var dist = 0;

    function top() { return works.getBoundingClientRect().top + window.scrollY; }
    function progress() { return dist > 0 ? clamp(-works.getBoundingClientRect().top / dist, 0, 1) : 0; }
    function update() {
      if (!desktop.matches) return;
      var p = progress();
      track.style.transform = "translate3d(" + (-p * dist).toFixed(1) + "px,0,0)";
      if (bar) bar.style.transform = "scaleX(" + p.toFixed(4) + ")";
    }
    function measure() {
      if (!desktop.matches) {
        root.classList.remove("has-pin");
        works.style.removeProperty("--works-h");
        track.style.transform = "";
        return;
      }
      root.classList.add("has-pin");
      dist = Math.max(0, track.scrollWidth - stick.clientWidth);
      works.style.setProperty("--works-h", (dist + window.innerHeight) + "px");
      update();
    }
    function stops() {
      var pts = Array.prototype.map.call(track.querySelectorAll("[data-snap]"), function (el) { return Math.min(el.offsetLeft, dist); });
      pts.push(dist);
      return pts.filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (a, b) { return a - b; });
    }
    function go(dir) {
      var x = progress() * dist;
      var pts = stops();
      var next = dir > 0
        ? pts.find(function (p) { return p > x + 4; })
        : pts.slice().reverse().find(function (p) { return p < x - 4; });
      if (next !== undefined) window.scrollTo({ top: top() + next, behavior: reduce ? "auto" : "smooth" });
    }

    var prev = works.querySelector("[data-prev]");
    var next = works.querySelector("[data-next]");
    if (prev) prev.addEventListener("click", function () { go(-1); });
    if (next) next.addEventListener("click", function () { go(1); });

    // Tabbing to a panel that is off to the side: move the page there instead of
    // letting the browser scroll the clipped box.
    track.addEventListener("focusin", function (e) {
      if (!desktop.matches) return;
      stick.scrollLeft = 0;
      var el = e.target.closest("[data-snap]") || e.target;
      var x = clamp(el.offsetLeft - 120, 0, dist);
      var p = progress() * dist;
      if (el.offsetLeft < p || el.offsetLeft + el.offsetWidth > p + stick.clientWidth) window.scrollTo(0, top() + x);
    });

    // The hovered or focused panel becomes the open image panel.
    panels.forEach(function (panel) {
      function activate() { panels.forEach(function (p) { p.classList.toggle("is-active", p === panel); }); }
      panel.addEventListener("mouseenter", activate);
      panel.addEventListener("focus", activate);
    });

    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", measure);
    if (desktop.addEventListener) desktop.addEventListener("change", measure);
    window.addEventListener("load", measure);
    measure();
  }

  function init() {
    initOrbit();
    initStatement();
    initWorks();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
