// Catalog search + filters and the item gallery. No dependencies; the site
// stays fully browsable with JS disabled (filters simply do nothing).
(function () {
  "use strict";

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  // --- Catalog: header search + sidebar filters -------------------------

  var grid = $("[data-grid]");
  var searchForm = $(".search");
  var searchInput = $(".search-input");

  if (grid) {
    var cards = $$(".card", grid);
    var filters = $("[data-filters]");
    var empty = $("[data-empty]");
    var minInput = filters && $("[data-min]", filters);
    var maxInput = filters && $("[data-max]", filters);

    var checkedValues = function (name) {
      return $$('input[name="' + name + '"]:checked', filters).map(function (i) { return i.value; });
    };

    var parseNum = function (input) {
      if (!input || input.value === "") return null;
      var n = parseInt(input.value, 10);
      return isNaN(n) ? null : n;
    };

    var apply = function () {
      var q = (searchInput ? searchInput.value : "").trim().toLowerCase();
      var cats = filters ? checkedValues("category") : [];
      var brands = filters ? checkedValues("brand") : [];
      var conds = filters ? checkedValues("condition") : [];
      var min = parseNum(minInput);
      var max = parseNum(maxInput);
      var basisInput = filters && $('input[name="pricebasis"]:checked', filters);
      var basis = basisInput ? basisInput.value : "all";

      var inRange = function (v) {
        return (min === null || v >= min) && (max === null || v <= max);
      };

      var shown = 0;
      cards.forEach(function (card) {
        var d = card.dataset;
        var ok = true;
        if (q && (d.search || "").toLowerCase().indexOf(q) === -1) ok = false;
        if (ok && cats.length && cats.indexOf(d.category) === -1) ok = false;
        if (ok && brands.length && brands.indexOf(d.brand) === -1) ok = false;
        if (ok && conds.length && conds.indexOf(d.condition) === -1) ok = false;
        if (ok && (min !== null || max !== null)) {
          var cur = Number(d.current);
          var buy = Number(d.buyout);
          if (basis === "current") ok = inRange(cur);
          else if (basis === "buyout") ok = inRange(buy);
          else ok = inRange(cur) || inRange(buy);
        }
        card.classList.toggle("is-hidden", !ok);
        if (ok) shown++;
      });

      if (empty) empty.hidden = shown > 0;
    };

    var clearAll = function () {
      if (filters) {
        $$("input[type=checkbox]", filters).forEach(function (i) { i.checked = false; });
        var all = $('input[name="pricebasis"][value="all"]', filters);
        if (all) all.checked = true;
        if (minInput) minInput.value = "";
        if (maxInput) maxInput.value = "";
      }
      if (searchInput) searchInput.value = "";
      apply();
    };

    if (searchForm) {
      searchForm.addEventListener("submit", function (e) {
        e.preventDefault();
        apply();
      });
    }
    if (searchInput) searchInput.addEventListener("input", apply);
    if (filters) {
      filters.addEventListener("change", apply);
      var applyBtn = $("[data-apply]", filters);
      if (applyBtn) applyBtn.addEventListener("click", apply);
    }
    $$("[data-clear]").forEach(function (btn) {
      btn.addEventListener("click", clearAll);
    });

    // Arriving from a search on another page: /?q=...
    var q = new URLSearchParams(location.search).get("q");
    if (q && searchInput) {
      searchInput.value = q;
      apply();
    }
  }

  // --- Item page: gallery ----------------------------------------------

  var gallery = $("[data-gallery]");
  if (gallery) {
    var mainImg = $("[data-gallery-main]", gallery);
    var thumbs = $$("[data-thumb]", gallery);
    var counter = $("[data-counter]", gallery);
    var thumbsBox = $("[data-thumbs]", gallery);
    var thumbsUp = $("[data-thumbs-up]", gallery);
    var thumbsDown = $("[data-thumbs-down]", gallery);
    var index = 0;

    var updateThumbArrows = function () {
      if (!thumbsBox || !thumbsUp || !thumbsDown) return;
      var overflows = thumbsBox.scrollHeight > thumbsBox.clientHeight + 2;
      thumbsUp.hidden = !overflows;
      thumbsDown.hidden = !overflows;
    };

    // Page the strip by its visible height; wrap around at the ends.
    var pageThumbs = function (dir) {
      var max = thumbsBox.scrollHeight - thumbsBox.clientHeight;
      if (max <= 0) return;
      var top = thumbsBox.scrollTop;
      var target;
      if (dir > 0) target = top >= max - 2 ? 0 : Math.min(top + thumbsBox.clientHeight, max);
      else target = top <= 2 ? max : Math.max(top - thumbsBox.clientHeight, 0);
      thumbsBox.scrollTo({ top: target, behavior: "smooth" });
    };

    var show = function (i) {
      if (!thumbs.length || !mainImg) return;
      index = ((i % thumbs.length) + thumbs.length) % thumbs.length;
      mainImg.src = thumbs[index].dataset.full;
      thumbs.forEach(function (t, j) {
        t.classList.toggle("is-active", j === index);
      });
      if (counter) counter.textContent = (index + 1) + "/" + thumbs.length;
      thumbs[index].scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    };

    thumbs.forEach(function (t, i) {
      t.addEventListener("click", function () { show(i); });
    });
    var prev = $("[data-prev]", gallery);
    var next = $("[data-next]", gallery);
    if (prev) prev.addEventListener("click", function () { show(index - 1); });
    if (next) next.addEventListener("click", function () { show(index + 1); });

    if (thumbsBox) {
      if (thumbsUp) thumbsUp.addEventListener("click", function () { pageThumbs(-1); });
      if (thumbsDown) thumbsDown.addEventListener("click", function () { pageThumbs(1); });
      window.addEventListener("resize", updateThumbArrows);
      updateThumbArrows();
    }
  }

  // --- Header: currency selector + daily rates ---------------------------
  // Rates are fetched by the browser (not at build time) and cached in
  // localStorage for the calendar day; if the API is down, the ≈ prices and
  // the plaque simply stay hidden — the ¥ prices don't depend on this.

  var curWrap = $("[data-curselect]");
  if (curWrap) {
    var curBtn = $(".fx-cur", curWrap);
    var curLabel = $("[data-cur-label]", curWrap);
    var curMenu = $(".fx-menu", curWrap);
    var curOptions = $$("[data-cur-option]", curWrap);
    var plaque = $("[data-fx-plaque]");
    var plaqueCur = $("[data-plaque-cur]");
    var margin = parseFloat(curWrap.dataset.margin) || 1;
    var rates = null;

    var closeCurMenu = function () {
      curMenu.hidden = true;
      curBtn.setAttribute("aria-expanded", "false");
    };

    var render = function (code) {
      var opt = null;
      curOptions.forEach(function (o) { if (o.dataset.curOption === code) opt = o; });
      if (!opt || !rates || !rates[code]) return;
      var jpyPerUnit = (1 / rates[code]) * margin;
      $$("[data-jpy]").forEach(function (el) {
        el.textContent = "≈ " + opt.dataset.sign + Math.round(Number(el.dataset.jpy) / jpyPerUnit).toLocaleString("en-US");
        el.hidden = false;
      });
      if (plaque && plaqueCur) {
        plaqueCur.textContent = opt.dataset.flag + " " + (1000 / jpyPerUnit).toFixed(2) + " " + code;
        plaque.hidden = false;
      }
      curLabel.textContent = code;
    };

    var setCur = function (code, persist) {
      render(code);
      if (persist) {
        try { localStorage.setItem("showroom-cur", code); } catch (e) {}
      }
    };

    var initCur = function () {
      var saved = null;
      try { saved = localStorage.getItem("showroom-cur"); } catch (e) {}
      var known = curOptions.some(function (o) { return o.dataset.curOption === saved; });
      setCur(known ? saved : curOptions[0].dataset.curOption, false);
    };

    var loadRates = function () {
      var today = new Date().toISOString().slice(0, 10);
      var cached = null;
      try { cached = JSON.parse(localStorage.getItem("showroom-rates")); } catch (e) {}
      if (cached && cached.day === today && cached.rates) {
        rates = cached.rates;
        initCur();
        return;
      }
      if (!window.fetch) return;
      fetch(curWrap.dataset.rateUrl)
        .then(function (r) {
          if (!r.ok) throw new Error(r.status);
          return r.json();
        })
        .then(function (data) {
          rates = data.rates;
          try { localStorage.setItem("showroom-rates", JSON.stringify({ day: today, rates: rates })); } catch (e) {}
          initCur();
        })
        .catch(function () {
          // Yesterday's fix beats no prices at all.
          if (cached && cached.rates) {
            rates = cached.rates;
            initCur();
          }
        });
    };

    curBtn.addEventListener("click", function () {
      var opening = curMenu.hidden;
      curMenu.hidden = !opening;
      curBtn.setAttribute("aria-expanded", opening ? "true" : "false");
    });
    curOptions.forEach(function (o) {
      o.addEventListener("click", function () {
        setCur(o.dataset.curOption, true);
        closeCurMenu();
      });
    });
    document.addEventListener("click", function (e) {
      if (!curWrap.contains(e.target)) closeCurMenu();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeCurMenu();
    });

    loadRates();
  }

  // --- Copy the auction link --------------------------------------------

  $$("[data-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (!navigator.clipboard) return;
      navigator.clipboard.writeText(btn.dataset.copy).then(function () {
        btn.classList.add("is-copied");
        setTimeout(function () { btn.classList.remove("is-copied"); }, 1200);
      });
    });
  });
})();
