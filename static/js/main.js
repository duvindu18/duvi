/* ==========================================================================
   Seedform — shared behaviour for every page (vanilla JS, no dependencies)
   - Loading screen (a ring draws around the count, once per session)
   - Page curtain transitions between internal links
   - "Ready" lifecycle that gates entrance animations
   - Line reveals and fade-ins for the first screen (the entrance)
   - Light / dark theme switch, live year values, mobile menu, cursor label
   ========================================================================== */
(function () {
  "use strict";

  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var SPLASH_KEY = "seedform:splash";

  /* ---------------------------------------------------------------------
     Ready lifecycle: other scripts call Seedform.onReady(fn). It fires once the
     splash has lifted (or immediately if the splash was already seen).
     ------------------------------------------------------------------- */
  var ready = false;
  var readyQueue = [];
  window.Seedform = {
    onReady: function (fn) {
      if (ready) fn();
      else readyQueue.push(fn);
    },
    reduceMotion: reduceMotion,
    finePointer: finePointer,
  };
  function setReady() {
    if (ready) return;
    ready = true;
    root.classList.add("is-ready");
    readyQueue.splice(0).forEach(function (fn) { fn(); });
  }

  /* --------------------------------------------------------------------- Splash */
  // First visit of a session: a ring draws itself around the count, then fades.
  function runSplash() {
    var splash = document.getElementById("splash");
    if (!splash || root.hasAttribute("data-splash-seen")) {
      if (splash) splash.remove();
      setReady();
      return;
    }

    root.style.overflow = "hidden";
    var num = splash.querySelector("[data-count]");
    var loaded = document.readyState === "complete";
    window.addEventListener("load", function () { loaded = true; });
    setTimeout(function () { loaded = true; }, 6000); // never wait for ever

    var duration = reduceMotion ? 500 : 1800;
    var start = performance.now();

    function tick(now) {
      var t = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - t, 3);
      // Hold at 90% until the window has really finished loading.
      var value = Math.round((loaded ? eased : Math.min(eased, 0.9)) * 100);
      splash.style.setProperty("--p", value / 100);
      if (num) num.textContent = value;
      if (value < 100) return requestAnimationFrame(tick);

      setTimeout(function () {
        splash.classList.add("is-exit");
        root.style.overflow = "";
        try { sessionStorage.setItem(SPLASH_KEY, "1"); } catch (e) {}
        setReady();
        setTimeout(function () { splash.remove(); }, 600);
      }, reduceMotion ? 0 : 300);
    }
    requestAnimationFrame(tick);
  }

  /* --------------------------------------------------------------------- Curtain */
  function initCurtain() {
    // Lift the curtain on arrival.
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { root.classList.add("is-loaded"); });
    });

    // Back/forward cache: make sure the page isn't left covered.
    window.addEventListener("pageshow", function (e) {
      if (e.persisted) root.classList.remove("is-leaving", "is-leaving-go");
    });

    if (reduceMotion) return;

    document.addEventListener("click", function (e) {
      var a = e.target.closest("a[href]");
      if (!a || e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      if (a.target === "_blank" || a.hasAttribute("download")) return;
      var href = a.getAttribute("href");
      if (!href || href.charAt(0) === "#" || /^(mailto|tel):/i.test(href)) return;
      var url = new URL(a.href, location.href);
      if (url.origin !== location.origin && location.protocol !== "file:") return;
      if (url.pathname === location.pathname && url.hash) return;

      e.preventDefault();
      root.classList.add("is-leaving");
      // Force a reflow so the curtain starts from below, then animate it up.
      void document.getElementById("curtain").offsetHeight;
      root.classList.add("is-leaving-go");
      setTimeout(function () { location.href = a.href; }, 650);
    });
  }

  /* --------------------------------------------------------------------- Reveals */
  // The entrance plays once, for what sits on the page's first screen.
  function initReveals() {
    var targets = document.querySelectorAll("[data-reveal], [data-animate], [data-inview]");
    var vw = window.innerWidth, vh = window.innerHeight, sy = window.scrollY || 0;
    targets.forEach(function (el) {
      var r = el.getBoundingClientRect();
      var top = r.top + sy, bottom = r.bottom + sy;
      var onScreen = bottom > 0 && top < vh && r.right > 0 && r.left < vw;
      if (!onScreen) el.classList.add("is-static");
      el.classList.add("is-in");
    });
  }

  /* --------------------------------------------------------------------- Images */
  function initImages() {
    document.querySelectorAll(".frame img").forEach(function (img) {
      if (img.complete && img.naturalWidth) img.classList.add("is-loaded");
      else img.addEventListener("load", function () { img.classList.add("is-loaded"); }, { once: true });
    });
    // The home works slide sideways, where lazy images would only start
    // loading as they come into view: on a desktop, fetch them up front.
    if (window.matchMedia("(min-width: 1024px)").matches) {
      document.querySelectorAll("[data-works-track] .p-panel img").forEach(function (img) {
        img.loading = "eager";
      });
    }
  }

  /* --------------------------------------------------------------------- Years */
  // Keep "current year" and "years of experience" values up to date in pages
  // that were generated earlier (e.g. 2020 — 2026, "6 years").
  function initYears() {
    var y = new Date().getFullYear();
    document.querySelectorAll("[data-now-year]").forEach(function (el) { el.textContent = y; });
    document.querySelectorAll("[data-now-yy]").forEach(function (el) { el.textContent = String(y).slice(-2); });
    var words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
      "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
    document.querySelectorAll("[data-years-since]").forEach(function (el) {
      var from = parseInt(el.getAttribute("data-years-since"), 10);
      if (!from) return;
      var n = Math.max(1, y - from);
      el.textContent = el.hasAttribute("data-words") && words[n] ? words[n] : n;
    });
  }

  /* --------------------------------------------------------------------- Theme */
  // Light / dark switch. With no saved choice the page follows the system
  // (prefers-color-scheme); a click saves an explicit choice in localStorage.
  function initTheme() {
    var toggles = document.querySelectorAll("[data-theme-toggle]");
    if (!toggles.length) return;
    var system = window.matchMedia("(prefers-color-scheme: dark)");

    function isDark() {
      var t = root.getAttribute("data-theme");
      return t ? t === "dark" : system.matches;
    }
    function sync() {
      var dark = isDark();
      toggles.forEach(function (btn) {
        btn.setAttribute("aria-pressed", String(dark));
        var label = btn.querySelector("[data-theme-label]");
        if (label) label.textContent = dark ? "Light mode" : "Dark mode";
      });
    }
    toggles.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var next = isDark() ? "light" : "dark";
        root.setAttribute("data-theme", next);
        try { localStorage.setItem("seedform:theme", next); } catch (e) {}
        sync();
      });
    });
    if (system.addEventListener) system.addEventListener("change", sync);
    // The host page may also set data-theme on the root; keep the labels honest.
    new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    sync();
  }

  /* --------------------------------------------------------------------- Mobile menu */
  function initMenu() {
    var btn = document.querySelector("[data-menu-toggle]");
    var menu = document.getElementById("mobile-menu");
    if (!btn || !menu) return;
    var label = btn.querySelector("[data-menu-label]");
    function set(open) {
      btn.setAttribute("aria-expanded", String(open));
      menu.classList.toggle("is-open", open);
      if (label) label.textContent = open ? "Close" : "Menu";
      root.style.overflow = open ? "hidden" : "";
    }
    btn.addEventListener("click", function () {
      set(btn.getAttribute("aria-expanded") !== "true");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") set(false);
    });
  }

  /* --------------------------------------------------------------------- Cursor label */
  function initCursor() {
    var el = document.querySelector(".cursor-label");
    if (!el || !finePointer) return;
    var x = -100, y = -100, cx = -100, cy = -100, raf = 0, current = null;

    function loop() {
      cx += (x - cx) * 0.35;
      cy += (y - cy) * 0.35;
      el.style.translate = (cx + 16) + "px " + (cy + 16) + "px";
      raf = Math.abs(x - cx) + Math.abs(y - cy) > 0.3 ? requestAnimationFrame(loop) : 0;
    }
    window.addEventListener("pointermove", function (e) {
      x = e.clientX; y = e.clientY;
      var target = e.target.closest && e.target.closest("[data-cursor]");
      var text = target ? target.getAttribute("data-cursor") : null;
      if (text !== current) {
        current = text;
        if (text) el.textContent = text;
        el.classList.toggle("is-on", !!text);
      }
      if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });
    document.addEventListener("pointerleave", function () {
      current = null;
      el.classList.remove("is-on");
    });
  }

  /* ------------------------------------------------- Project text: sticky */
  // The case-study text stays in view beside the renders. When it is taller
  // than the window, it sticks by its bottom edge instead of its top.
  function initCaseText() {
    var text = document.querySelector(".case__text");
    if (!text) return;
    function fit() {
      var room = window.innerHeight - text.offsetHeight - 48;
      text.style.setProperty("--stick", Math.min(72, room) + "px");
    }
    fit();
    window.addEventListener("resize", fit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  }

  /* --------------------------------------------------------------------- Arrivals */
  // Blocks further down rise into place as they scroll in, a few at a time,
  // and sink back when they leave, so the motion plays in both directions.
  var ARRIVE = ".case__part, .case__specs, .case__link, .plate, .next, .studio-sec > *, .studio-close, " +
    ".rows .row, .contact__grid > *, .cards .card, .closing__title, .closing__text, .closing__actions, .strip";
  function initArrivals() {
    if (reduceMotion || !("IntersectionObserver" in window)) return;
    var all = Array.prototype.slice.call(document.querySelectorAll(ARRIVE));
    var items = all.filter(function (el) { return !el.parentElement.closest(ARRIVE); });
    var vh = window.innerHeight;
    items.forEach(function (el) {
      el.classList.add("arrive");
      var sibs = Array.prototype.filter.call(el.parentElement.children, function (c) { return items.indexOf(c) > -1; });
      el.style.setProperty("--arrive-d", Math.min(sibs.indexOf(el), 3) * 60 + "ms");
      var r = el.getBoundingClientRect();
      if (r.top < vh && r.bottom > 0) el.classList.add("is-arrived");
    });
    var arrive = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) e.target.classList.add("is-arrived"); });
    }, { rootMargin: "0px 0px -6% 0px" });
    var leave = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting || e.target.contains(document.activeElement)) return;
        e.target.style.setProperty("--arrive-y", e.boundingClientRect.bottom < 0 ? "-20px" : "24px");
        e.target.classList.remove("is-arrived");
      });
    }, { rootMargin: "120px 0px 120px 0px" });
    items.forEach(function (el) { arrive.observe(el); leave.observe(el); });
    document.addEventListener("focusin", function (e) {
      var el = e.target.closest && e.target.closest(".arrive");
      if (el) el.classList.add("is-arrived");
    });
    requestAnimationFrame(function () { root.classList.add("motion-on"); });
  }

  /* --------------------------------------------------------------------- Boot */
  function boot() {
    initCurtain();
    initImages();
    initYears();
    initTheme();
    initMenu();
    initCursor();
    initCaseText();
    initArrivals();
    runSplash();
    // Entrance animations wait until the splash is gone.
    window.Seedform.onReady(initReveals);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
