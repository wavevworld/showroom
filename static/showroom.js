// Catalog search + filters and the item gallery. No dependencies; the site
// stays fully browsable with JS disabled (filters simply do nothing).
(function () {
  "use strict";

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  // Current header currency, shared with the shipping calculator: the fx
  // render below refreshes it and pings the listeners.
  var fxState = null;
  var fxListeners = [];

  // --- Catalog: header search + sidebar filters -------------------------

  var grid = $("[data-grid]");
  var searchForm = $(".search");
  var searchInput = $(".search-input");

  if (grid) {
    var cards = $$(".card", grid);
    var filters = $("[data-filters]");
    var empty = $("[data-empty]");
    var pager = $("[data-pager]");
    var minInput = filters && $("[data-min]", filters);
    var maxInput = filters && $("[data-max]", filters);

    var PAGE_SIZE = 12;
    var page = 0;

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

      var matching = [];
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
        if (ok) matching.push(card);
        else card.classList.add("is-hidden");
      });

      // Filters can shrink the result set below the current page.
      var pages = Math.max(1, Math.ceil(matching.length / PAGE_SIZE));
      if (page >= pages) page = pages - 1;
      var start = page * PAGE_SIZE;
      matching.forEach(function (card, i) {
        card.classList.toggle("is-hidden", i < start || i >= start + PAGE_SIZE);
      });

      if (empty) empty.hidden = matching.length > 0;
      renderPager(matching.length);
    };

    var renderPager = function (total) {
      if (!pager) return;
      var pages = Math.ceil(total / PAGE_SIZE);
      pager.hidden = pages < 2;
      pager.innerHTML = "";
      if (pages < 2) return;
      var mk = function (label, target, opts) {
        opts = opts || {};
        var b = document.createElement("button");
        b.type = "button";
        b.className = "pager-btn" + (opts.current ? " is-current" : "");
        if (opts.current) b.setAttribute("aria-current", "page");
        if (opts.label) b.setAttribute("aria-label", opts.label);
        b.disabled = !!opts.disabled;
        b.textContent = label;
        if (!b.disabled && !opts.current) {
          b.addEventListener("click", function () {
            page = target;
            apply();
            grid.scrollIntoView({ behavior: "smooth", block: "start" });
          });
        }
        pager.appendChild(b);
      };
      mk("←", page - 1, { disabled: page === 0, label: "Previous page" });
      for (var p = 0; p < pages; p++) mk(String(p + 1), p, { current: p === page });
      mk("→", page + 1, { disabled: page === pages - 1, label: "Next page" });
    };

    // Any change of filters or search starts over from the first page.
    var applyFresh = function () {
      page = 0;
      apply();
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
      applyFresh();
    };

    if (searchForm) {
      searchForm.addEventListener("submit", function (e) {
        e.preventDefault();
        applyFresh();
      });
    }
    if (searchInput) searchInput.addEventListener("input", applyFresh);
    if (filters) {
      filters.addEventListener("change", applyFresh);
      var applyBtn = $("[data-apply]", filters);
      if (applyBtn) applyBtn.addEventListener("click", applyFresh);
    }
    $$("[data-clear]").forEach(function (btn) {
      btn.addEventListener("click", clearAll);
    });

    // Arriving from a search on another page: /?q=...
    var q = new URLSearchParams(location.search).get("q");
    if (q && searchInput) searchInput.value = q;

    // First render: cut the full grid down to page one.
    apply();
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

    // The strip is a column on desktop and a row on mobile (the 960px
    // breakpoint flips flex-direction); scroll along whichever axis is live.
    var thumbsRow = function () {
      return getComputedStyle(thumbsBox).flexDirection === "row";
    };

    var updateThumbArrows = function () {
      if (!thumbsBox || !thumbsUp || !thumbsDown) return;
      var overflows = thumbsRow()
        ? thumbsBox.scrollWidth > thumbsBox.clientWidth + 2
        : thumbsBox.scrollHeight > thumbsBox.clientHeight + 2;
      thumbsUp.hidden = !overflows;
      thumbsDown.hidden = !overflows;
    };

    // Page the strip by its visible size; wrap around at the ends.
    var pageThumbs = function (dir) {
      var horiz = thumbsRow();
      var span = horiz ? thumbsBox.clientWidth : thumbsBox.clientHeight;
      var max = (horiz ? thumbsBox.scrollWidth : thumbsBox.scrollHeight) - span;
      if (max <= 0) return;
      var start = horiz ? thumbsBox.scrollLeft : thumbsBox.scrollTop;
      var target;
      if (dir > 0) target = start >= max - 2 ? 0 : Math.min(start + span, max);
      else target = start <= 2 ? max : Math.max(start - span, 0);
      var opts = { behavior: "smooth" };
      opts[horiz ? "left" : "top"] = target;
      thumbsBox.scrollTo(opts);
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
      fxState = { sign: opt.dataset.sign, jpyPerUnit: jpyPerUnit };
      fxListeners.forEach(function (fn) { fn(); });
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

  // --- Shipping calculator ----------------------------------------------
  // The total is the landed cost without import duties: item price + EMS
  // tariff (our per-parcel margin baked in) + service fee (¥500 flat, +3%
  // on the amount above ¥200k capped at ¥20k per lot) + packing addons.

  var calc = $("[data-calc]");
  if (calc) {
    // [max kg, zone 1..5]; zones match the option values in the country
    // select: 1 East Asia, 2 SE Asia, 3 Europe/Oceania/Canada/Middle East,
    // 4 US, 5 South America/Africa.
    var EMS = [
      [0.5, 1450, 1900, 3150, 3900, 3600], [0.6, 1600, 2150, 3400, 4180, 3900],
      [0.7, 1750, 2400, 3650, 4460, 4200], [0.8, 1900, 2650, 3900, 4740, 4500],
      [0.9, 2050, 2900, 4150, 5020, 4800], [1, 2200, 3150, 4400, 5300, 5100],
      [1.25, 2500, 3500, 5000, 5990, 5850], [1.5, 2800, 3850, 5550, 6600, 6600],
      [1.75, 3100, 4200, 6150, 7290, 7350], [2, 3400, 4550, 6700, 7900, 8100],
      [2.5, 3900, 5150, 7750, 9100, 9600], [3, 4400, 5750, 8800, 10300, 11100],
      [3.5, 4900, 6350, 9850, 11500, 12600], [4, 5400, 6950, 10900, 12700, 14100],
      [4.5, 5900, 7550, 11950, 13900, 15600], [5, 6400, 8150, 13000, 15100, 17100],
      [5.5, 6900, 8750, 14050, 16300, 18600], [6, 7400, 9350, 15100, 17500, 20100],
      [7, 8200, 10350, 17200, 19900, 22500], [8, 9000, 11350, 19300, 22300, 24900],
      [9, 9800, 12350, 21400, 24700, 27300], [10, 10600, 13350, 23500, 27100, 29700],
      [11, 11400, 14350, 25600, 29500, 32100], [12, 12200, 15350, 27700, 31900, 34500],
      [13, 13000, 16350, 29800, 34300, 36900], [14, 13800, 17350, 31900, 36700, 39300],
      [15, 14600, 18350, 34000, 39100, 41700], [16, 15400, 19350, 36100, 41500, 44100],
      [17, 16200, 20350, 38200, 43900, 46500], [18, 17000, 21350, 40300, 46300, 48900],
      [19, 17800, 22350, 42400, 48700, 51300], [20, 18600, 23350, 44500, 51100, 53700],
      [21, 19400, 24350, 46600, 53500, 56100], [22, 20200, 25350, 48700, 55900, 58500],
      [23, 21000, 26350, 50800, 58300, 60900], [24, 21800, 27350, 52900, 60700, 63300],
      [25, 22600, 28350, 55000, 63100, 65700], [26, 23400, 29350, 57100, 65500, 68100],
      [27, 24200, 30350, 59200, 67900, 70500], [28, 25000, 31350, 61300, 70300, 72900],
      [29, 25800, 32350, 63400, 72700, 75300], [30, 26600, 33350, 65500, 75100, 77700]
    ];
    var EMS_MARKUP = 500;

    var itemsBox = $("[data-items]", calc);
    var estBox = $("[data-est]", calc);
    var countrySel = $('select[name="country"]', calc);
    var items = [{ p: "", w: "", d: ["", "", ""] }];
    // Numbers of the last successful estimate, for the copy-quote button.
    var lastQuote = null;

    var yen = function (n) { return "¥" + Math.round(n).toLocaleString("en-US"); };
    var packFee = function (kg) { return kg <= 5 ? 500 : kg <= 20 ? 1000 : 1500; };
    // Typed garbage and hand-entered negatives (min="0" only guards the spinner)
    // all collapse to 0 = field not filled.
    var pos = function (v) {
      var n = +v;
      return isFinite(n) && n > 0 ? n : 0;
    };
    var fxApprox = function (n) {
      if (!fxState) return "";
      return "≈ " + fxState.sign +
        (n / fxState.jpyPerUnit).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    var emsPrice = function (kg, zone) {
      for (var i = 0; i < EMS.length; i++) {
        if (kg <= EMS[i][0]) return EMS[i][zone] + EMS_MARKUP;
      }
      return null;
    };

    var itemField = function (i, f, placeholder, unit, label) {
      var value = f === "p" ? items[i].p : f === "w" ? items[i].w : items[i].d[+f];
      return '<label class="field"><input type="number" min="0" step="any" placeholder="' + placeholder +
        '" value="' + value + '" data-i="' + i + '" data-f="' + f + '" aria-label="' + label +
        '"><span class="unit">' + unit + "</span></label>";
    };

    var renderItems = function () {
      itemsBox.innerHTML = items.map(function (it, i) {
        return '<div class="item">' +
          (i > 0 ? '<button type="button" class="item-del" data-del="' + i + '" aria-label="Remove item">×</button>' : "") +
          '<div class="calc-row calc-row--2">' +
            itemField(i, "p", "Price, ¥", "¥", "Item price, yen") +
            itemField(i, "w", "Weight, kg", "kg", "Weight, kilograms") +
          "</div>" +
          '<div class="calc-row calc-row--3">' +
            itemField(i, "0", "Length, cm", "cm", "Length, centimeters") +
            itemField(i, "1", "Width, cm", "cm", "Width, centimeters") +
            itemField(i, "2", "Height, cm", "cm", "Height, centimeters") +
          "</div>" +
        "</div>";
      }).join("");
    };

    var renderEstimate = function () {
      var kg = 0, priceSum = 0, perLot = [];
      items.forEach(function (it) {
        kg += pos(it.w);
        var p = pos(it.p);
        priceSum += p;
        if (p > 0) perLot.push(p);
      });
      var zone = +countrySel.value || 0;

      var packPrice = yen(packFee(kg || 1));
      $$('[data-addon-price="cb"], [data-addon-price="sf"]', calc).forEach(function (el) {
        el.textContent = packPrice;
      });

      lastQuote = null;
      if (countrySel.value === "other") {
        estBox.innerHTML = '<p class="est-empty">We ship there too — ' +
          '<a href="https://discord.gg/849XVpd26x" target="_blank" rel="noopener">ask us on Discord</a> or email ' +
          '<a href="mailto:shop@akebono.world">shop@akebono.world</a> and we\'ll quote your country.</p>';
        return;
      }
      if (!priceSum || !kg || !zone) {
        estBox.innerHTML = '<p class="est-empty">Complete all required fields to calculate shipping costs</p>';
        return;
      }

      var oversize = items.some(function (it) {
        var l = pos(it.d[0]), w = pos(it.d[1]), h = pos(it.d[2]);
        return l > 150 || (l && l + 2 * (w + h) > 300);
      });
      var ship = kg <= 30 && !oversize ? emsPrice(kg, zone) : null;
      if (ship === null) {
        estBox.innerHTML = '<p class="est-empty">' +
          (kg > 30 ? "Over the 30 kg EMS limit" : "Exceeds EMS size limits") +
          " — <strong>ask us for a freight quote</strong> via our parent company's channel.</p>";
        return;
      }

      var fee = perLot.reduce(function (sum, p) {
        return sum + 500 + Math.min(20000, Math.max(0, p - 200000) * 0.03);
      }, 0);
      var pack = 0;
      $$('input[name="addon"]:checked', calc).forEach(function (input) {
        pack += input.value === "vid" ? 2000 : input.value === "ph" ? 500 : packFee(kg);
      });
      var total = priceSum + fee + ship + pack;

      // Japan Post average days for the picked country; single figures get a ~.
      var days = countrySel.options[countrySel.selectedIndex].dataset.days || "";
      var daysLabel = days ? " · " + (days.indexOf("–") > -1 ? days : "~" + days) + " days" : "";

      lastQuote = { kg: kg, ship: ship, fee: fee, pack: pack, total: total, days: daysLabel };
      var html = '<div class="est-row"><span>EMS shipping · ' + Math.round(kg * 100) / 100 + " kg" + daysLabel + "</span><span>" + yen(ship) + "</span></div>" +
        '<div class="est-row"><span>Service fee (¥500 flat' + (fee > 500 * perLot.length ? " +3% over ¥200k" : "") + ")</span><span>" + yen(fee) + "</span></div>";
      if (pack) html += '<div class="est-row"><span>Packing addons</span><span>' + yen(pack) + "</span></div>";
      html += '<div class="est-row est-row--total"><span>Total <span class="est-incl">incl. item price</span></span>' +
        "<span>" + yen(total) + (fxState ? '<span class="est-fx-tot">' + fxApprox(total) + "</span>" : "") + "</span></div>" +
        '<p class="est-note">*Import duties of the destination country are not included</p>' +
        '<button type="button" class="quote-copy" data-copy-quote>Copy quote</button>';
      estBox.innerHTML = html;
    };

    var quoteText = function () {
      var lines = ["Shipping quote — AKEBONO SHOP"];
      items.forEach(function (it) {
        if (!pos(it.p) && !pos(it.w)) return;
        var line = "Item: " + yen(pos(it.p)) + " · " + pos(it.w) + " kg";
        if (pos(it.d[0]) && pos(it.d[1]) && pos(it.d[2])) line += " · " + it.d.join("×") + " cm";
        lines.push(line);
      });
      lines.push("Destination: " + countrySel.options[countrySel.selectedIndex].text);
      lines.push("EMS shipping: " + yen(lastQuote.ship) + (lastQuote.days ? " (" + lastQuote.days.replace(" · ", "") + ")" : ""));
      lines.push("Service fee: " + yen(lastQuote.fee));
      if (lastQuote.pack) lines.push("Packing addons: " + yen(lastQuote.pack));
      lines.push("Total (incl. item price): " + yen(lastQuote.total) + (fxState ? " (" + fxApprox(lastQuote.total) + ")" : ""));
      lines.push("Import duties of the destination country are not included.");
      lines.push(location.origin + location.pathname);
      return lines.join("\n");
    };

    calc.addEventListener("submit", function (e) { e.preventDefault(); });
    calc.addEventListener("click", function (e) {
      var copyBtn = e.target.closest("[data-copy-quote]");
      if (copyBtn) {
        if (!lastQuote || !navigator.clipboard) return;
        navigator.clipboard.writeText(quoteText()).then(function () {
          copyBtn.textContent = "Copied ✓";
          setTimeout(function () { copyBtn.textContent = "Copy quote"; }, 1200);
        });
        return;
      }
      if (e.target.closest("[data-clear-calc]")) {
        items = [{ p: "", w: "", d: ["", "", ""] }];
        countrySel.value = "";
        $('input[name="city"]', calc).value = "";
        $('input[name="zip"]', calc).value = "";
        $$('input[name="addon"]', calc).forEach(function (input) { input.checked = false; });
        $$(".chip", calc).forEach(function (c) { c.classList.remove("is-active"); });
        var examples = $("[data-examples]", calc);
        if (examples) examples.hidden = false;
        renderItems();
        renderEstimate();
        return;
      }
      if (e.target.closest("[data-add-item]")) {
        items.push({ p: "", w: "", d: ["", "", ""] });
        renderItems();
        renderEstimate();
        return;
      }
      var del = e.target.closest("[data-del]");
      if (del) {
        items.splice(+del.dataset.del, 1);
        renderItems();
        renderEstimate();
        return;
      }
      var chip = e.target.closest(".chip");
      if (chip) {
        var ex = JSON.parse(chip.dataset.ex);
        items = [{ p: ex.p, w: ex.w, d: ex.d.slice() }];
        $$(".chip", calc).forEach(function (c) { c.classList.toggle("is-active", c === chip); });
        renderItems();
        renderEstimate();
      }
    });
    calc.addEventListener("input", function (e) {
      var t = e.target;
      if (t.dataset.i === undefined || t.dataset.f === undefined) return;
      var it = items[+t.dataset.i];
      if (!it) return;
      if (t.dataset.f === "p") it.p = t.value;
      else if (t.dataset.f === "w") it.w = t.value;
      else it.d[+t.dataset.f] = t.value;
      renderEstimate();
    });
    calc.addEventListener("change", function (e) {
      if (e.target === countrySel || e.target.name === "addon") renderEstimate();
    });

    // Prefill from the catalog: /shipping/?p=<yen>&w=<kg>&d=<LxWxH cm>.
    // Values pass through a numeric filter — anything else becomes an empty field.
    var params = new URLSearchParams(location.search);
    if (params.has("p") || params.has("w") || params.has("d")) {
      var num = function (s) {
        var n = parseFloat(s);
        return isFinite(n) && n >= 0 ? String(n) : "";
      };
      var dims = (params.get("d") || "").split("x");
      items = [{
        p: num(params.get("p")),
        w: num(params.get("w")),
        d: [num(dims[0]), num(dims[1]), num(dims[2])]
      }];
      renderItems();
      // Funnel visitors arrive with their lot filled in — the examples are noise.
      var examplesBox = $("[data-examples]", calc);
      if (examplesBox) examplesBox.hidden = true;
    }

    fxListeners.push(renderEstimate);
    renderEstimate();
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
