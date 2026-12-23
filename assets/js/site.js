// Tu Food Court — shared site behavior: header/footer, language toggle (ES default / EN), config bindings, menu render.
(function () {
  const C = window.TFC_CONFIG;
  const LANG_KEY = 'tfc-lang';

  // ---------- language ----------
  function getLang() {
    try {
      const url = new URL(location.href);
      const q = url.searchParams.get('lang');
      if (q === 'en' || q === 'es') {
        // ?lang= seeds the preference once, then is dropped from the URL so the toggle keeps working after reloads.
        try { localStorage.setItem(LANG_KEY, q); } catch (e) { /* storage unavailable */ }
        url.searchParams.delete('lang');
        history.replaceState(null, '', url.pathname + url.search + url.hash);
        return q;
      }
      return localStorage.getItem(LANG_KEY) || 'es';
    } catch (e) { return 'es'; }
  }
  let lang = getLang();
  const TFC = (window.TFC = window.TFC || {});
  TFC.lang = () => lang;
  TFC.pick = (v) => (v && typeof v === 'object' ? v[lang] ?? v.es : v);
  // Display translation for a Spanish data value (option choices, payment methods, catering values). Sent values stay Spanish.
  TFC.tr = (v) => (lang === 'en' && window.TFC_EN_VALUES && window.TFC_EN_VALUES[v]) || v;
  // Stations in config.comingSoon: preview only (no prices, not orderable), marked «Próximamente».
  TFC.isSoon = (id) => Array.isArray(C.comingSoon) && C.comingSoon.includes(id);
  TFC.soonTag = () => `<span class="soon-tag">${lang === 'en' ? 'Coming soon' : 'Próximamente'}</span>`;

  // ---------- prices ----------
  const adjust = (n, it) => {
    if (it && it.exact) return n; // drinks: the price is final as written ($1.50 stays $1.50), no +% and no .99 rounding
    let v = n * (1 + (C.priceAdjustPercent || 0) / 100);
    if (C.priceRounding === 'up99') v = Math.ceil(v - 0.99 - 1e-9) + 0.99; // 12.45 → 12.99, 9.34 → 9.99, 12.99 stays
    return Math.round(v * 100) / 100;
  };
  TFC.money = (n) => (n == null ? '' : '$' + n.toFixed(2));
  // Unit price for an item with the chosen options: number, null = not priced yet, undefined = option not chosen yet.
  // `iso` (YYYY-MM-DD, optional) is the pickup/delivery date: when given, the weekly promotion (config.weeklyPromo) is applied for that day.
  TFC.price = (it, opts, iso) => {
    let r;
    if (it.priceBy) {
      const v = opts && opts[it.priceBy];
      const own = (k) => !!k && Object.prototype.hasOwnProperty.call(it.prices || {}, k);
      let p;
      if (it.half && !it.halfOff && v === it.half.choice) { // half and half (menu.js `half`): the PRICIER of the two flavors, each priced by the dish's own `prices`
        const ks = it.half.keys.map((k) => opts[k]);
        if (!ks.every(own)) return undefined; // a half not chosen yet, or a flavor no longer offered (prices sheet)
        const ps = ks.map((k) => it.prices[k]);
        p = ps.some((x) => x == null) ? null : Math.max(...ps); // a flavor at counter price makes the whole line counter price
      } else {
        if (!own(v)) return undefined; // not chosen, or no longer offered (prices sheet)
        p = it.prices[v];
      }
      r = p == null ? null : adjust(p, it);
    } else r = it.price == null ? null : adjust(it.price, it);
    return r != null && iso && TFC.promoApplies(it, iso) ? TFC.promoPrice(r) : r;
  };
  // What a customer's extras add to ONE unit of a dish with `build` (menu.js; the baked potato): `extraTopping` for every topping in
  // `line.xt` (a second portion) and `extraProtein` when `line.xp`. Exact amounts (before IVU), 0 for any other dish. Only toppings the
  // customer also chose count (forms.js keeps xt inside tops, this guards the price anyway).
  // A dish with `extras` (menu.js; the breakfast scramble's extra bacon / extra jamón) adds the `price` of every extra in `line.ex` that the dish sells.
  TFC.addons = (it, line) => {
    if (!it || !line) return 0;
    let total = 0;
    const b = it.build;
    if (b) {
      const chosen = new Set(Array.isArray(line.tops) ? line.tops : []);
      const names = new Set(b.toppings.map((x) => x.es));
      const extras = new Set((Array.isArray(line.xt) ? line.xt : []).filter((n) => chosen.has(n) && names.has(n)));
      total += (b.extraTopping || 0) * extras.size + (line.xp ? (b.extraProtein || 0) : 0);
    }
    if (Array.isArray(it.extras)) {
      const picked = new Set(Array.isArray(line.ex) ? line.ex : []);
      it.extras.forEach((x) => { if (picked.has(x.es)) total += x.price || 0; });
    }
    return Math.round(total * 100) / 100;
  };

  // ---------- weekly promotion (config.weeklyPromo) ----------
  const isoDow = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? new Date(+m[1], +m[2] - 1, +m[3], 12).getDay() : -1; };
  const promoOn = () => { const p = C.weeklyPromo; return !!p && p.percent > 0 && p.percent < 100 && Number.isInteger(p.day) && p.day >= 0 && p.day <= 6 && Array.isArray(p.items); };
  // Is the dish in the promotion? By its own id, or because ANY station that lists it is in `items` (a dish shared by two stations,
  // like «Ensalada de frutas» in Desayuno and Postres, is therefore discounted and tagged the same everywhere).
  const inPromo = (it) => {
    const ids = C.weeklyPromo.items;
    return ids.includes(it.id) || (window.TFC_MENU || []).some((s) => ids.includes(s.id) && (s.sections || []).some((sec) => (sec.items || []).some((i) => i.id === it.id)));
  };
  // Is `it` (a menu item) discounted on the date `iso` (YYYY-MM-DD)?
  TFC.promoApplies = (it, iso) => promoOn() && !!it && isoDow(iso) === C.weeklyPromo.day && !(C.weeklyPromo.from && iso < C.weeklyPromo.from) && !(TFC.time && TFC.time.closedDate(iso)) && inPromo(it); // no promo on a holiday (config.closedDates)
  // Normal price → promotional price, rounded DOWN to the cent (cents arithmetic: no floating-point surprises). No promotion → unchanged.
  // (weeklyPromo is null since 2026-11-30; every helper below stays safe with null.)
  TFC.promoPrice = (regular) => (promoOn() ? Math.floor(Math.round(regular * 100) * (100 - C.weeklyPromo.percent) / 100 + 1e-9) / 100 : regular);
  TFC.promoPercent = () => (promoOn() ? C.weeklyPromo.percent : 0);
  // Short label, language-aware: «Viernes −50%» / «Fridays 50% off». kitchen = Spanish, lower-case (for the order email).
  TFC.promoLabel = (kitchen) => {
    const p = C.weeklyPromo;
    if (!promoOn()) return '';
    if (lang === 'en' && !kitchen) return `${DAY_NAMES.en[p.day]}s ${p.percent}% off`;
    const d = DAY_NAMES.es[p.day];
    return `${kitchen ? d : d.charAt(0).toUpperCase() + d.slice(1)} −${p.percent}%`;
  };
  TFC.promoName = (kitchen) => { // never throws: a missing or plain-string `name` falls back to a generic label (it sits on the order-sending path)
    const n = C.weeklyPromo && C.weeklyPromo.name;
    return TFC.pick(kitchen && n && typeof n === 'object' ? n.es : n) || (lang === 'en' && !kitchen ? 'Weekly promo' : 'Promo semanal');
  };
  // Menu tag next to a discounted dish; shown once the promotion has started (today, Puerto Rico time, is on or after `from`).
  const nowPR = () => { // Puerto Rico's date (YYYY-MM-DD) and minutes since midnight, whatever the phone's clock says
    const p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: C.timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date()).forEach((x) => { p[x.type] = x.value; });
    return { iso: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
  };
  const todayPR = () => nowPR().iso;
  const addDays = (iso, n) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    const d = new Date(+m[1], +m[2] - 1, +m[3] + n, 12);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  TFC.promoTag = (it) => {
    if (!promoOn() || (C.weeklyPromo.from && todayPR() < C.weeklyPromo.from)) return '';
    return inPromo(it) && !TFC.isSoon(it.id) ? `<span class="promo-tag">${esc(TFC.promoLabel(false))}</span>` : '';
  };

  // ---------- price drop (config.priceDrop: «¡Te escuchamos! Bajamos los precios», owner 2026-11-30) ----------
  // DISPLAY ONLY: the «Nuevo precio» tag, the old price crossed out and the home banner. TFC.price, cart lines, totals and the order email
  // never look at this. A dish (or one of its options) counts only between `from` and `until` (Puerto Rico dates, like pizzaAd), once the
  // «Precios» tab (or its cached copy) has been applied, when its price came from that tab (prices.js sheetPriced: a blank «Precio base»
  // does not count) and is LOWER than the old online price in `was`, and while it can be ordered (not «No», not «Próximamente»).
  const dropCfg = () => { const d = C.priceDrop; return d && typeof d === 'object' && d.was && typeof d.was === 'object' ? d : null; };
  TFC.dropOn = () => { const d = dropCfg(); if (!d || !d.from) return false; const t = todayPR(); return t >= d.from && !(d.until && t > d.until); };
  const dropKnown = () => !C.pricesSheetId || TFC.pricesKnown === true;
  const fromSheet = (it, key) => !C.pricesSheetId || !!(it.sheetPriced && it.sheetPriced[key]);
  // null, or { opts: [{ key, was, now }] (the lowered options; key '' = flat price), showWas, was(key) → old price to cross out or 0 }.
  TFC.drop = (it) => {
    if (!it || !TFC.dropOn() || !dropKnown() || it.available === false || TFC.isSoon(it.id)) return null;
    const d = dropCfg();
    const opts = (it.priceBy ? priced(it) : it.price == null ? [] : [['', it.price]]).map(([key, base]) => {
      const was = d.was[key ? it.id + '|' + key : it.id];
      return { key, was: typeof was === 'number' ? was : 0, now: adjust(base, it) };
    }).filter((o) => o.was > 0 && o.now < o.was && fromSheet(it, o.key));
    if (!opts.length) return null;
    const showWas = !(Array.isArray(d.noWas) && d.noWas.includes(it.id)); // pz-meat: new price only, never «antes»
    return { opts, showWas, was: (key) => { const o = showWas && opts.find((x) => x.key === key); return o ? o.was : 0; } };
  };
  TFC.dropTag = (it) => (TFC.drop(it) ? `<span class="drop-tag">${lang === 'en' ? 'New price' : 'Nuevo precio'}</span>` : '');
  // The «Precios» tab's own rows are applied (prices.js pricesApplied), or the site has no sheet at all.
  const sheetSays = () => !C.pricesSheetId || TFC.pricesApplied === true;
  // «Nuevo» on the dish of config.newDish, until its `until` date (Puerto Rico), while it can be ordered.
  TFC.newTag = (it) => {
    const n = C.newDish;
    if (!it || !n || n.id !== it.id || it.available === false || TFC.isSoon(it.id) || (n.until && todayPR() > n.until)) return '';
    if (!sheetSays()) return ''; // nothing is announced before the «Precios» tab says the dish is on
    return `<span class="new-tag">${lang === 'en' ? 'New' : 'Nuevo'}</span>`;
  };
  // Before its first day, the new dish is shown only when the «Precios» tab's own rows are applied: if the sheet cannot be read (the menu
  // then falls back to menu.js, where every dish is «on»), a dish the owner has not started yet must not appear. From `from` on it is a
  // dish like any other.
  TFC.notYet = (it) => {
    const n = C.newDish;
    return !!(it && n && n.id === it.id && n.from && todayPR() < n.from && !sheetSays());
  };
  // The next promo day we can still take orders for: today while same-day orders are open (before last call), otherwise the next one.
  // null = no promotion, not started yet, or the promo day is not an opening day.
  TFC.promoNext = () => {
    const p = C.weeklyPromo;
    const h = promoOn() && TFC.time.dayHours(p.day);
    if (!h) return null;
    const now = nowPR();
    if (p.from && now.iso < p.from) return null;
    for (let i = 0; i <= 7; i++) {
      const iso = addDays(now.iso, i);
      if (isoDow(iso) !== p.day) continue;
      if (TFC.time.closedDate(iso)) continue; // a holiday (config.closedDates): no promotion that week
      const hh = TFC.time.hoursOn(iso) || h; // that date's own hours (config.specialDays) when it has them
      if (i === 0 && now.min >= TFC.time.sameDayUntil(hh)) continue; // last call has passed: the next one
      return { iso, days: i, today: i === 0, until: TFC.time.sameDayUntil(hh) };
    }
    return null;
  };
  // The date the home menu shows promo prices for: today, only while the promotion is live (else '').
  const liveIso = () => { const n = TFC.promoNext(); return n && n.today ? n.iso : ''; };
  // Menu label: "$9", or per-option "10\" $9 · 16\" $18"; '' when unpriced. An option without a price (sheet says
  // «mostrador») is left out of the label; the cart line says "precio en mostrador" once that option is chosen.
  const priced = (it) => Object.entries(it.prices || {}).filter(([, v]) => v != null);
  // When the price option has no select (`hidden: true`, e.g. the plate while the Combo is off) the label is just the amount.
  const named = (it) => !(it.options || []).some((o) => o.key === it.priceBy && o.hidden);
  // Every option of a dish priced by option costs the same (nachos, papas asadas: one price with any protein) → one amount.
  // (Not when some option has no price, «precio en mostrador»: then each option keeps its own label.)
  const flat = (it) => { const p = priced(it); return p.length > 1 && p.length === Object.keys(it.prices || {}).length && p.every(([, v]) => v === p[0][1]); };
  TFC.priceLabel = (it) => {
    if (it.priceBy && flat(it)) return TFC.money(adjust(priced(it)[0][1], it));
    if (it.priceBy) return priced(it).map(([k, v]) => `${named(it) ? TFC.tr(k) + ' ' : ''}${TFC.money(adjust(v, it))}`).join(' · ');
    return it.price == null ? '' : TFC.money(adjust(it.price, it));
  };
  // Same label as HTML: each variant is an unbreakable span so long labels wrap between variants on phones.
  // `iso` (optional): when the weekly promotion applies to the dish on that date, each price shows «was → now».
  // Otherwise, a price lowered by config.priceDrop shows the old price crossed out before it («antes $6.99 ahora $4.99»; display only).
  TFC.priceHtml = (it, iso) => {
    const on = !!iso && TFC.promoApplies(it, iso);
    const drop = on ? null : TFC.drop(it);
    const en = lang === 'en';
    const m = (v, key) => {
      const r = adjust(v, it);
      if (on) return `<s class="was"><span class="sr-only">${en ? 'regular price ' : 'precio normal '}</span>${TFC.money(r)}</s> <span class="now"><span class="sr-only">${en ? 'now ' : 'ahora '}</span>${TFC.money(TFC.promoPrice(r))}</span>`;
      const w = drop ? drop.was(key) : 0;
      return w ? `<s class="was"><span class="sr-only">${en ? 'was ' : 'antes '}</span>${TFC.money(w)}</s> <span class="now"><span class="sr-only">${en ? 'now ' : 'ahora '}</span>${TFC.money(r)}</span>` : TFC.money(r);
    };
    if (it.priceBy && flat(it)) { // one amount, unless the «antes» prices differ between options
      const ps = priced(it), w0 = drop ? drop.was(ps[0][0]) : 0;
      if (!drop || ps.every(([k]) => drop.was(k) === w0)) return on || w0 ? `<span class="var">${m(ps[0][1], ps[0][0])}</span>` : m(ps[0][1], ps[0][0]);
    }
    if (it.priceBy) return priced(it).map(([k, v]) => `<span class="var">${named(it) ? esc(TFC.tr(k)) + ' ' : ''}${m(v, k)}</span>`).join(' <span class="sep">·</span> ');
    if (it.price == null) return '';
    return on || (drop && drop.was('')) ? `<span class="var">${m(it.price, '')}</span>` : m(it.price, '');
  };

  // The lowest price shown for a dish priced by option («desde $9.99» in the order picker for the two pizza-size dishes); null when none is priced.
  TFC.priceFrom = (it) => { const p = priced(it); return p.length ? Math.min(...p.map(([, v]) => adjust(v, it))) : null; };

  // Spanish lives in the HTML; English in TFC_EN keyed by data-i18n. Originals are cached so toggling back works.
  function applyLang() {
    document.documentElement.lang = lang;
    const en = window.TFC_EN || {};
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      if (el.dataset.es === undefined) el.dataset.es = el.innerHTML;
      const k = el.dataset.i18n;
      el.innerHTML = lang === 'en' && en[k] !== undefined ? en[k] : el.dataset.es;
    });
    document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
      if (el.dataset.esPh === undefined) el.dataset.esPh = el.getAttribute('placeholder') || '';
      const k = el.dataset.i18nPh;
      el.setAttribute('placeholder', lang === 'en' && en[k] !== undefined ? en[k] : el.dataset.esPh);
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      if (el.dataset.esAria === undefined) el.dataset.esAria = el.getAttribute('aria-label') || '';
      const k = el.dataset.i18nAria;
      el.setAttribute('aria-label', lang === 'en' && en[k] !== undefined ? en[k] : el.dataset.esAria);
    });
    if (document.body.dataset.titleEn) {
      if (!document.body.dataset.titleEs) document.body.dataset.titleEs = document.title;
      document.title = lang === 'en' ? document.body.dataset.titleEn : document.body.dataset.titleEs;
    }
    document.querySelectorAll('.lang-toggle').forEach((b) => {
      b.textContent = lang === 'en' ? 'ES' : 'EN';
      b.setAttribute('lang', lang === 'en' ? 'es' : 'en');
      b.setAttribute('aria-label', lang === 'en' ? 'Cambiar a español' : 'Switch to English');
    });
    bindConfig();
    document.dispatchEvent(new CustomEvent('tfc:lang', { detail: lang }));
  }
  TFC.setLang = (l) => {
    lang = l;
    try { localStorage.setItem(LANG_KEY, l); } catch (e) { /* storage unavailable */ }
    applyLang();
  };

  // ---------- delivery or pickup only ----------
  // The holiday weeks without delivery (config.noDelivery): is the date `iso` inside them? No `iso` = today. They drive the wording.
  TFC.pickupWeeks = (iso) => {
    const r = C.noDelivery, d = iso || todayPR();
    return !!(r && r.from && d >= r.from && (!r.until || d <= r.until));
  };
  // Can't an order dated `iso` be a delivery? Those weeks, or the owner's switch (config.deliveryPaused).
  TFC.noDelivery = (iso) => !!C.deliveryPaused || TFC.pickupWeeks(iso);

  // ---------- header / footer ----------
  const page = document.body.dataset.page || '';
  function navLink(href, key, es, current) {
    return `<a href="${href}" data-i18n="${key}"${current ? ' aria-current="page"' : ''}>${es}</a>`;
  }
  function header() {
    const el = document.querySelector('[data-site-header]');
    if (!el) return;
    el.innerHTML = `
      <div class="wrap header-inner">
        <a class="brand" href="/" aria-label="Tu Food Court — inicio" data-i18n-aria="nav.home">
          <img src="/assets/img/logo-horiz-v1.png" alt="Tu Food Court" width="360" height="158">
        </a>
        <nav class="nav" id="site-nav" aria-label="Principal" data-i18n-aria="nav.main">
          ${navLink('/#menu', 'nav.menu', 'Menú', false)}
          ${TFC.pickupWeeks() ? navLink('/delivery/', 'nav.pickup', 'Recogido', page === 'delivery') : navLink('/delivery/', 'nav.delivery', 'Delivery / Recogido', page === 'delivery')}
          ${navLink('/catering/', 'nav.catering', 'Catering', page === 'catering')}
          ${navLink('/#visitanos', 'nav.visit', 'Visítanos', false)}
          <a class="btn btn-amber btn-sm nav-cta" href="/pedidos/" data-i18n="nav.order">Pedir / Catering</a>
        </nav>
        <div class="header-actions">
          <button class="lang-toggle" type="button">EN</button>
          <button class="nav-burger" type="button" aria-controls="site-nav" aria-expanded="false" aria-label="Abrir navegación" data-i18n-aria="nav.burger">
            <span></span><span></span><span></span>
          </button>
        </div>
      </div>`;
    const burger = el.querySelector('.nav-burger');
    const nav = el.querySelector('.nav');
    const close = () => { nav.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); };
    burger.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      burger.setAttribute('aria-expanded', String(open));
      if (open) nav.querySelector('a').focus(); // the links come before the burger in the page order
    });
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('open')) { close(); burger.focus(); } });
    document.addEventListener('click', (e) => { if (nav.classList.contains('open') && !e.target.closest('.site-header')) close(); });
  }
  function footer() {
    const el = document.querySelector('[data-site-footer]');
    if (!el) return;
    el.innerHTML = `
      <div class="wrap footer-grid">
        <div>
          <img class="footer-logo" src="/assets/img/logo-v1.png" alt="Tu Food Court" width="823" height="717" loading="lazy">
        </div>
        <div>
          <h3 data-i18n="footer.find">Encuéntranos</h3>
          <p><strong data-cfg="locationName"></strong><br><span data-cfg="locationArea"></span></p>
          <p><a data-cfg-maps href="#" target="_blank" rel="noopener" data-i18n="footer.map">Ver en Google Maps</a></p>
        </div>
        <div>
          <h3 data-i18n="footer.hours">Horario</h3>
          <p data-cfg="hours"></p>
          <p class="muted" data-cfg="openingLabel"></p>
        </div>
        <div>
          <h3 data-i18n="footer.contact">Contacto</h3>
          <p data-cfg-contact></p>
          <p><a href="/pedidos/" data-i18n="${TFC.pickupWeeks() ? 'footer.orderPickup' : 'footer.order'}">${TFC.pickupWeeks() ? 'Pedidos y catering →' : 'Delivery y catering →'}</a></p>
        </div>
      </div>
      <div class="wrap footer-bottom">
        <span>© ${new Date().getFullYear()} Tu Food Court LLC</span>
        <a href="/privacidad/" data-i18n="footer.privacy">Privacidad</a>
      </div>`;
  }

  // ---------- opening hours helpers (shared with forms.js) ----------
  const DAY_NAMES = {
    es: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
    en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  };
  const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
  function fmt12(min) {
    const h = Math.floor(min / 60) % 24, m = min % 60;
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
  }
  function fmtRange(s, e) {
    const a = fmt12(s), b = fmt12(e);
    return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)} – ${b}` : `${a} – ${b}`;
  }
  const dayHours = (dow) => { const h = C.schedule[dow]; return Array.isArray(h) ? [toMin(h[0]), toMin(h[1])] : null; }; // null for a closed or «soon» day
  // The order windows of a day with hours `h` ([open, close] in minutes) → [{ s, e }] (start, end). They are slotMinutes long and sit on the
  // clock (…, 6:00 – 6:30, 6:30 – 7:00, …), the last one ending lastCallMinutesBeforeClose before closing. An opening time that is off that
  // clock gets one short first window up to the next slot boundary (with 30-minute slots: the next half hour): opening at 5:45 AM (owner, 2026-12-17) → «5:45 – 6:00 AM» first, so every
  // other window and the 3:00 PM last call stay as they were. A short window at the end is not offered (as before).
  function windows(h) {
    const last = h[1] - C.lastCallMinutesBeforeClose, out = [];
    for (let s = h[0]; s < last;) {
      const e = Math.min(last, (Math.floor(s / C.slotMinutes) + 1) * C.slotMinutes);
      if (e - s === C.slotMinutes || (s === h[0] && e < last)) out.push({ s, e });
      s = e;
    }
    return out;
  }
  // The minute same-day orders stop on a day with hours `h` ([open, close] in minutes): the order form's last time window ends
  // lastCallMinutesBeforeClose before closing; a window needs orderLeadMinutes of notice, except that last one when
  // config.lastWindowUntilClose (orderable until it ends). With 5:45 AM – 3:00 PM: 3:00 PM (last call: owner, 2026-12-03). Same rule as forms.js.
  const sameDayUntil = (h) => { const w = windows(h); return (w.length ? w[w.length - 1].e : h[0]) - (C.lastWindowUntilClose ? 0 : C.orderLeadMinutes); };
  const dayState = (dow) => (Array.isArray(C.schedule[dow]) ? 'open' : C.schedule[dow] === 'soon' ? 'soon' : 'closed');
  // config.closedDates (holidays): { label } when `iso` (YYYY-MM-DD) is a closed date, else null. label = the reason in the current language ('' = none).
  const closedDate = (iso) => {
    const m = C.closedDates;
    if (!m || typeof m !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) || !Object.prototype.hasOwnProperty.call(m, iso)) return null;
    return { label: String(TFC.pick(m[iso]) || '').trim() };
  };
  const MONTH_NAMES = {
    es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  };
  // config.specialDays (a day with its own hours and/or a limited menu): the entry for `iso` (YYYY-MM-DD), else null. A closed date is NOT filtered
  // out here (closedDate wins in the callers that need it: menuLimit, scheduleNotes and the order form).
  const special = (iso) => {
    const m = C.specialDays;
    return m && typeof m === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) && Object.prototype.hasOwnProperty.call(m, iso) && m[iso] && typeof m[iso] === 'object' ? m[iso] : null;
  };
  const isoDayOfWeek = (iso) => { const [y, mo, d] = String(iso).split('-').map(Number); return new Date(y, mo - 1, d, 12).getDay(); };
  // The opening hours of the date `iso` in minutes [open, close]: the day's own hours (config.specialDays) or else the weekly hours of its weekday;
  // null for a closed or «soon» weekday. Holidays (config.closedDates) are NOT considered here (see closedDate).
  const hoursOn = (iso) => {
    const s = special(iso);
    if (s && Array.isArray(s.hours) && s.hours.length === 2) return [toMin(s.hours[0]), toMin(s.hours[1])];
    return dayHours(isoDayOfWeek(iso));
  };
  // The limited menu of the date `iso` (config.specialDays[iso].menu), or null for a day with the usual full menu (and for a closed date):
  // { stations: [ids sold that day], only: «solo pizza y mexicano», label: «Menú limitado» } in the current language.
  const menuLimit = (iso) => {
    const s = special(iso);
    if (!s || !Array.isArray(s.menu) || closedDate(iso)) return null;
    return { stations: s.menu.slice(), only: String(TFC.pick(s.only) || '').trim(), label: String(TFC.pick(s.label) || '').trim() };
  };
  // «lunes 21 – miércoles 23 de diciembre» / «jueves 31 de diciembre – domingo 10 de enero» (English: «Monday, December 21 – Wednesday, December 23»).
  const dayText = (iso) => {
    const [, mo, d] = iso.split('-').map(Number), dow = isoDayOfWeek(iso);
    return lang === 'en' ? `${DAY_NAMES.en[dow]}, ${MONTH_NAMES.en[mo - 1]} ${d}` : `${DAY_NAMES.es[dow]} ${d} de ${MONTH_NAMES.es[mo - 1]}`;
  };
  const runText = (a, b) => {
    if (a === b) return dayText(a);
    const [, ma, da] = a.split('-').map(Number), [, mb, db] = b.split('-').map(Number);
    if (lang !== 'en' && ma === mb) return `${DAY_NAMES.es[isoDayOfWeek(a)]} ${da} – ${DAY_NAMES.es[isoDayOfWeek(b)]} ${db} de ${MONTH_NAMES.es[mb - 1]}`;
    return `${dayText(a)} – ${dayText(b)}`;
  };
  // The lines for the home «Horario» card, every page's footer and the schedule notice, for what happens in the next `days` days on top of the
  // weekly hours (a range that starts inside that window is followed to its end). Consecutive days with the same reason or the same hours become one range:
  //   «Menú limitado (solo pizza y mexicano) · 9:00 AM – 1:30 PM: lunes 21 – miércoles 23 de diciembre · lunes 28 – miércoles 30 de diciembre»
  //   «Cerrado: jueves 24 – domingo 27 de diciembre (Navidad) · jueves 31 de diciembre – domingo 10 de enero (Cierre de fin de año)»
  // A closed range is listed only when it takes away days the week would be open. Returns [] when there is nothing to say.
  function scheduleNotes(days) {
    const t = todayPR();
    const horizon = addDays(t, days);
    const limited = [], closed = [];
    const add = (list, iso, key, extra) => {
      const last = list[list.length - 1];
      if (last && last.key === key && addDays(last.b, 1) === iso) { last.b = iso; last.week = last.week || !!(extra && extra.week); } else list.push({ a: iso, b: iso, key, week: !!(extra && extra.week), ...extra });
    };
    for (let i = 0; i <= days + 60; i++) {
      const iso = addDays(t, i);
      const cd = closedDate(iso);
      if (cd) { add(closed, iso, cd.label, { label: cd.label, week: Array.isArray(C.schedule[isoDayOfWeek(iso)]) }); continue; }
      const s = special(iso), h = hoursOn(iso);
      if (s && h && (Array.isArray(s.hours) || Array.isArray(s.menu))) {
        const ml = menuLimit(iso);
        add(limited, iso, `${h[0]}-${h[1]}|${ml ? ml.label + '|' + ml.only : ''}`, { h, ml });
      }
    }
    const out = [];
    const groups = [];
    limited.filter((r) => r.a <= horizon).forEach((r) => {
      const g = groups.find((x) => x.key === r.key);
      if (g) g.runs.push(r); else groups.push({ key: r.key, h: r.h, ml: r.ml, runs: [r] });
    });
    groups.forEach((g) => {
      const name = g.ml && g.ml.label ? g.ml.label : (lang === 'en' ? 'Special hours' : 'Horario especial');
      const only = g.ml && g.ml.only ? ` (${g.ml.only})` : '';
      out.push(`${name}${only} · ${fmtRange(g.h[0], g.h[1])}: ${g.runs.map((r) => runText(r.a, r.b)).join(' · ')}`);
    });
    const cl = closed.filter((r) => r.a <= horizon && r.week);
    if (cl.length) out.push(`${lang === 'en' ? 'Closed' : 'Cerrado'}: ${cl.map((r) => runText(r.a, r.b) + (r.label ? ` (${r.label})` : '')).join(' · ')}`);
    return out;
  }
  // Consecutive days with identical hours are grouped: "Lunes a viernes · 5:45 AM – 3:00 PM".
  function dayGroups() {
    const groups = [];
    [1, 2, 3, 4, 5, 6, 0].forEach((d) => {
      const key = JSON.stringify(C.schedule[d] || null);
      const last = groups[groups.length - 1];
      if (last && last.key === key) last.days.push(d); else groups.push({ key, days: [d], hours: dayHours(d), state: dayState(d) });
    });
    return groups;
  }
  function groupLabel(g, lower) {
    const names = g.days.map((d) => DAY_NAMES[lang][d]);
    const cap = (s) => (lower || lang === 'en' ? s : s.charAt(0).toUpperCase() + s.slice(1));
    const first = cap(names[0]), last = names[names.length - 1];
    if (names.length >= 3) return lang === 'en' ? `${first} to ${last}` : `${first} a ${last}`;
    if (names.length === 2) return lang === 'en' ? `${first} and ${last}` : `${first} y ${last}`;
    return first;
  }
  function hoursLines() {
    return dayGroups().map((g) => (g.hours
      ? `${groupLabel(g)} · ${fmt12(g.hours[0])} – ${fmt12(g.hours[1])}`
      : `${groupLabel(g)} · ${g.state === 'soon' ? (lang === 'en' ? 'coming soon' : 'próximamente') : (lang === 'en' ? 'closed' : 'cerrado')}`));
  }
  function lastCallText(weeklyOnly) {
    const td = todayPR(), sp = special(td);
    if (!weeklyOnly && sp && Array.isArray(sp.hours) && !closedDate(td)) { // today has its own hours (config.specialDays): say THAT last call, not the weekly one
      const t = sameDayUntil(hoursOn(td));
      return lang === 'en'
        ? `Same-day orders: today until ${fmt12(t)}. You can also schedule for another day.`
        : `Pedidos para el mismo día: hoy hasta ${Math.floor(t / 60) % 12 === 1 ? 'la' : 'las'} ${fmt12(t)}. También puedes programar tu pedido para otro día.`;
    }
    const parts = dayGroups().filter((g) => g.hours).map((g) => {
      const t = sameDayUntil(g.hours);
      if (lang === 'en') return `${groupLabel(g)} until ${fmt12(t)}`;
      return `${groupLabel(g, true)} hasta ${Math.floor(t / 60) % 12 === 1 ? 'la' : 'las'} ${fmt12(t)}`;
    });
    return lang === 'en'
      ? `Same-day orders: ${parts.join(', ')}. You can also schedule for another day.`
      : `Pedidos para el mismo día: ${parts.join(' y ')}. También puedes programar tu pedido para otro día.`;
  }
  // config.stationHours (e.g. pizzas 10:30 AM – 3:00 PM) → { open, close (minutes), label, text }, or null for a station/dish without a limit.
  // With a date (`iso`): the entry of config.specialDays[iso].stationHours overrides the usual one field by field, and the end never runs past the
  // closing time of that day (pizzas on a day that closes at 1:30 PM end at 1:30 PM).
  function stationHours(id, iso) {
    let h = C.stationHours && C.stationHours[id];
    const sp = iso ? special(iso) : null;
    const o = sp && sp.stationHours && sp.stationHours[id];
    if (o && typeof o === 'object') h = { ...(h || {}), ...o };
    if (!h || !h.from || !h.until) return null;
    const open = toMin(h.from);
    let close = toMin(h.until);
    const day = iso ? hoursOn(iso) : null;
    if (day) close = Math.min(close, day[1]);
    return { open, close, label: TFC.pick(h.label) || id, text: fmtRange(open, close) };
  }
  TFC.time = { toMin, fmt12, fmtRange, dayHours, hoursOn, special, menuLimit, windows, dayState, closedDate, scheduleNotes, dayName: (d) => DAY_NAMES[lang][d], hoursLines, lastCallText, stationHours, sameDayUntil };

  // ---------- config bindings ----------
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  TFC.esc = esc;
  function listText(arr) {
    const items = arr.map((x) => TFC.tr(x));
    if (items.length <= 1) return items.join('');
    return items.slice(0, -1).join(', ') + (lang === 'en' ? ' or ' : ' o ') + items[items.length - 1];
  }
  // «lunes 11 de enero»: the first open day after config.noDelivery.until ('' when there is no end date).
  const deliveryBack = () => {
    const r = C.noDelivery;
    if (!r || !r.until) return '';
    const d = new Date(r.until + 'T12:00:00Z');
    for (let i = 0; i < 14; i++) {
      d.setUTCDate(d.getUTCDate() + 1);
      const iso = d.toISOString().slice(0, 10);
      if (!closedDate(iso) && hoursOn(iso)) return dayText(iso);
    }
    return '';
  };
  function bindConfig() {
    // Delivery or pickup-only wording: each sentence that offers delivery has a pickup twin next to it in the HTML.
    const pickupWeeks = TFC.pickupWeeks();
    document.querySelectorAll('[data-if-delivery]').forEach((el) => { el.hidden = pickupWeeks; });
    document.querySelectorAll('[data-if-pickup]').forEach((el) => { el.hidden = !pickupWeeks; });
    document.querySelectorAll('[data-delivery-back]').forEach((el) => { el.textContent = deliveryBack(); });
    // «Próximamente» badges show only for stations still in config.comingSoon; their catering options stay disabled.
    document.querySelectorAll('[data-soon]').forEach((el) => { el.hidden = !TFC.isSoon(el.dataset.soon); });
    document.querySelectorAll('[data-soon-station]').forEach((input) => {
      input.disabled = TFC.isSoon(input.dataset.soonStation);
      if (input.disabled) input.checked = false;
    });
    document.querySelectorAll('[data-cfg]').forEach((el) => {
      const v = el.dataset.cfg === 'hours' ? hoursLines().concat(scheduleNotes(21)) : TFC.pick(C[el.dataset.cfg]);
      const text = Array.isArray(v) ? v.map(esc).join('<br>') : esc(v ?? '');
      el.innerHTML = text;
      el.hidden = !text; // a cleared config value hides its element instead of leaving an empty pill/line
    });
    // «Horario especial»: a strip (home + order page) that shows while a limited-menu day, a closure or special hours is coming up in the next 3 weeks.
    document.querySelectorAll('[data-schedule-notice]').forEach((el) => {
      const lines = scheduleNotes(21);
      el.hidden = !lines.length;
      el.innerHTML = lines.length ? `<span class="notice-icon" aria-hidden="true">📅</span><div><strong>${lang === 'en' ? 'Special hours' : 'Horario especial'}</strong>${lines.map((x) => `<br>${esc(x)}`).join('')}</div>` : '';
    });
    document.querySelectorAll('[data-cfg-pay]').forEach((el) => { el.textContent = listText(C.paymentOptions); });
    document.querySelectorAll('[data-cfg-instagram]').forEach((el) => { // «Síguenos @…» on the /qr/ sign: hidden while there is no handle
      el.hidden = !C.instagram;
      el.querySelectorAll('[data-cfg-instagram-handle]').forEach((h) => { h.textContent = '@' + (C.instagram || ''); });
    });
    // data-cfg-lastcall="weekly": always the weekly wording (the printable QR sign, which must not say «hoy hasta la 1:30 PM» on a special day)
    document.querySelectorAll('[data-cfg-lastcall]').forEach((el) => { el.textContent = lastCallText(el.dataset.cfgLastcall === 'weekly'); });
    document.querySelectorAll('[data-cfg-hours-inline]').forEach((el) => { el.textContent = hoursLines().join(' · '); });
    document.querySelectorAll('[data-cfg-maps]').forEach((a) => {
      a.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(C.mapsQuery);
    });
    document.querySelectorAll('[data-cfg-tel]').forEach((a) => { // phone link inside a translated sentence
      a.hidden = !C.phone;
      if (C.phone) { a.href = 'tel:' + C.phone.replace(/[^\d+]/g, ''); a.textContent = C.phone; }
    });
    document.querySelectorAll('[data-cfg-contact]').forEach((el) => {
      const lines = [];
      if (C.phone) lines.push(`<a href="tel:${esc(C.phone.replace(/[^\d+]/g, ''))}">${esc(C.phone)}</a>`);
      if (C.email) lines.push(`<a href="mailto:${esc(C.email)}">${esc(C.email)}</a>`);
      if (C.instagram) lines.push(`<a href="https://www.instagram.com/${esc(encodeURIComponent(C.instagram))}/" target="_blank" rel="noopener">Instagram @${esc(C.instagram)}</a>`);
      if (C.facebook) lines.push(`<a href="${esc(C.facebook)}" target="_blank" rel="noopener">Facebook</a>`);
      el.innerHTML = lines.join('<br>') || (lang === 'en' ? 'Coming soon' : 'Próximamente');
    });
  }

  // ---------- menu (home page) ----------
  // Items the owner hid in the prices sheet (Disponible = No) carry available === false; empty sections are skipped.
  // `hideOnMenu` (menu.js): a dish that is only ordered (the two pizza-size dishes), not listed in the menus.
  TFC.visibleItems = (sec) => (sec.items || []).filter((it) => it.available !== false && !TFC.notYet(it) && !it.hideOnMenu);
  function renderMenu() {
    const root = document.querySelector('[data-menu]');
    if (!root) return;
    // A link to a section below the menu (/#visitanos) needs the full-height menu in place when the browser scrolls.
    const jump = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    const below = jump && (root.compareDocumentPosition(jump) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (TFC.pricesPending && !below) { // prices.js is still reading the owner's sheet (1.5 s at most); it re-renders when done
      root.innerHTML = `<p class="menu-loading" role="status">${lang === 'en' ? 'Loading the menu…' : 'Cargando el menú…'}</p>`;
      return;
    }
    const stations = window.TFC_MENU.filter((s) => !s.hideOnMenu);
    const active = root.dataset.active || stations[0].id;
    root.dataset.active = active;
    const tabs = stations.map((s) => `
      <button type="button" class="menu-tab tab-${s.color}" aria-pressed="${s.id === active}" data-station="${s.id}">
        ${esc(TFC.pick(s.station))}${TFC.isSoon(s.id) ? ' ' + TFC.soonTag() : ''}
      </button>`).join('');
    const s = stations.find((x) => x.id === active);
    const soon = TFC.isSoon(s.id); // a preview: dishes without prices (they are announced when the station opens)
    const live = soon ? '' : liveIso(); // today's date while the weekly promotion is live: promo dishes show «was → now» prices
    const sh = TFC.time.stationHours(s.id, todayPR()); // «Horario de las pizzas: 10:30 AM – 3:00 PM» (config.stationHours; today's own hours on a special day)
    const sections = s.sections.filter((sec) => sec.groups || TFC.visibleItems(sec).length).map((sec) => `
      <section class="menu-section">
        <h3>${esc(TFC.pick(sec.title))}</h3>
        ${sec.note && !soon ? `<p class="menu-note">${esc(TFC.pick(sec.note))}</p>` : ''}
        ${sec.groups ? `<div class="menu-groups">${sec.groups.map((g) => `
          <div class="menu-group"><h4>${esc(TFC.pick(g.label))}</h4><ul>${g.list.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}</div>` : `
        <ul class="menu-items">${TFC.visibleItems(sec).map((it) => `
          <li><div class="mi-row"><span class="mi-name">${esc(TFC.tr(it.name))}${soon ? '' : TFC.promoTag(it) + TFC.dropTag(it) + TFC.newTag(it)}</span>${soon ? '' : TFC.isSoon(it.id) ? `<span class="mi-soon">${TFC.soonTag()}</span>` : `<span class="mi-price">${TFC.priceHtml(it, live) || esc(lang === 'en' ? 'counter price' : 'precio en mostrador')}</span>`}</div>${it.desc ? `<span class="mi-desc">${esc(TFC.pick(it.desc))}</span>` : ''}</li>`).join('')}</ul>`}
      </section>`).join('');
    root.innerHTML = `
      <div class="menu-tabs">${tabs}</div>
      <div class="menu-panel panel-${s.color}">
        <p class="menu-tagline">${esc(TFC.pick(s.tagline))}</p>
        ${!soon && sh ? `<p class="station-hours">${esc(lang === 'en' ? `Hours for ${sh.label}: ${sh.text}` : `Horario de ${sh.label}: ${sh.text}`)}</p>` : ''}
        ${soon ? `<p class="soon-note">${lang === 'en' ? '<strong>Coming soon.</strong> We are getting this station ready. Here is a preview of the menu; prices will be posted when it opens.' : '<strong>Próximamente.</strong> Estamos preparando esta estación. Aquí tienes un adelanto del menú; los precios se publican al abrir.'}</p>` : ''}
        ${s.id === 'criollo' ? '<div class="criollo-today" data-criollo-today hidden></div>' : ''}
        <div class="menu-sections">${sections || `<p class="menu-empty">${lang === 'en' ? 'No dishes available right now.' : 'Sin platos disponibles por ahora.'}</p>`}</div>
      </div>`;
    root.querySelectorAll('.menu-tab').forEach((b) => b.addEventListener('click', () => {
      root.dataset.active = b.dataset.station; renderMenu();
      root.querySelector(`[data-station="${b.dataset.station}"]`).focus();
    }));
    document.dispatchEvent(new CustomEvent('tfc:menu-rendered')); // criollo.js fills "hoy en la línea" if a sheet is configured
  }
  document.addEventListener('tfc:lang', renderMenu);
  // A redraw the customer did not ask for (sheet prices arrived or changed, a promo or price-drop date flipped, a new day): keep keyboard
  // focus on the station tab.
  const redrawMenu = () => {
    const root = document.querySelector('[data-menu]');
    const a = document.activeElement;
    const station = root && a && root.contains(a) && a.dataset.station;
    renderMenu();
    if (station) { const b = root.querySelector(`[data-station="${station}"]`); if (b) b.focus({ preventScroll: true }); }
  };
  document.addEventListener('tfc:prices', redrawMenu);

  // Home copy about one dish ([data-on-sale="<menu.js id>"]: «También por pedazo: …») hides while that dish is off («Precios» tab «No»);
  // [data-desc-of="<id>"] inside it repeats the dish's line, so the card only names the flavors on sale.
  const onSaleCopy = () => document.querySelectorAll('[data-on-sale]').forEach((el) => {
    let dish = null;
    (window.TFC_MENU || []).forEach((s) => (s.sections || []).forEach((sec) => TFC.visibleItems(sec).forEach((it) => { if (it.id === el.dataset.onSale) dish = it; })));
    el.hidden = !dish;
    if (dish) el.querySelectorAll('[data-desc-of]').forEach((d) => { d.textContent = TFC.pick(dish.desc).toLowerCase(); });
  });
  document.addEventListener('tfc:lang', onSaleCopy);
  document.addEventListener('tfc:prices', onSaleCopy);

  // ---------- home banner: the weekly promotion, first thing under the header (config.weeklyPromo) ----------
  // The discounted dishes with their cheapest price, from the same menu data (and sheet prices) the menu itself uses.
  function promoDishes() {
    const out = [], seen = new Set();
    (window.TFC_MENU || []).forEach((s) => (s.sections || []).forEach((sec) => TFC.visibleItems(sec).forEach((it) => {
      if (seen.has(it.id) || TFC.isSoon(s.id) || TFC.isSoon(it.id) || !inPromo(it)) return;
      const regs = it.priceBy ? priced(it).map(([, v]) => adjust(v, it)) : (it.price == null ? [] : [adjust(it.price, it)]);
      if (!regs.length) return;
      seen.add(it.id);
      const min = Math.min(...regs);
      out.push({ name: TFC.tr(it.name), multi: Math.max(...regs) > min, was: min, now: TFC.promoPrice(min) });
    })));
    return out;
  }
  function chipsHtml(dishes, en) {
    return `<ul class="promo-dishes">${dishes.map((x) => `<li><span class="pd-name">${esc(x.name)}</span> <span class="pd-price">${x.multi ? (en ? 'from ' : 'desde ') : ''}<s class="was"><span class="sr-only">${en ? 'regular price ' : 'precio normal '}</span>${TFC.money(x.was)}</s> <span class="now"><span class="sr-only">${en ? 'promo price ' : 'precio de promo '}</span>${TFC.money(x.now)}</span></span></li>`).join('')}</ul>`;
  }
  // Shown from `announceDaysBefore` days ahead (1 = the day before, e.g. Thursday for Friday) until the promo day's last call.
  const announceDays = () => { const n = C.weeklyPromo && C.weeklyPromo.announceDaysBefore; return Number.isInteger(n) && n >= 0 ? n : 1; };
  // Draws the banner; returns whether it is showing.
  function promoBanner() {
    const el = document.querySelector('[data-promo-banner]');
    if (!el) return false;
    const nx = TFC.promoNext();
    el.classList.remove('is-pending'); // the height the inline pre-paint script in index.html reserved is no longer needed
    if (!nx || nx.days > announceDays()) { delete el.dataset.key; delete el.dataset.dishes; el.hidden = true; el.innerHTML = ''; return false; }
    const p = C.weeklyPromo, en = lang === 'en';
    // Chips are drawn at once from the data in hand (menu.js + any cached sheet prices); when the sheet answers and changes a price or
    // hides a dish, only the list is swapped (no new frame: the button doesn't jump and the 50% burst doesn't replay).
    const dishes = promoDishes();
    const dishKey = dishes.map((d) => d.name + d.was).join();
    const key = [lang, nx.iso, nx.days, p.percent, TFC.noDelivery()].join('|');
    if (el.dataset.key === key && !el.hidden) {
      if (el.dataset.dishes !== dishKey) {
        el.dataset.dishes = dishKey;
        const old = el.querySelector('.promo-dishes');
        if (old) old.remove();
        if (dishes.length) el.querySelector('.promo-sub').insertAdjacentHTML('afterend', chipsHtml(dishes, en));
      }
      return true;
    }
    el.dataset.key = key;
    el.dataset.dishes = dishKey;
    const soon = nx.days === 1; // the day before (Thursday): «¡Mañana es viernes!»
    const day = DAY_NAMES[lang][p.day];
    const dayPl = en ? day + 's' : (day.endsWith('s') ? day : day + 's');
    const what = TFC.pick(p.what) || (en ? 'select dishes' : 'platos selectos');
    const [y, m, d] = nx.iso.split('-').map(Number);
    const dateTxt = new Date(y, m - 1, d, 12).toLocaleDateString(en ? 'en-US' : 'es-PR', { day: 'numeric', month: 'long' });
    const until = TFC.time.fmt12(nx.until);
    const art = Math.floor(nx.until / 60) % 12 === 1 ? 'la' : 'las';
    const how = TFC.noDelivery() ? (en ? 'Pickup at the counter' : 'Recogido en el mostrador') : (en ? 'Pickup or delivery' : 'Recogido o delivery');
    const kicker = nx.today ? (en ? `Today is ${day}!` : `¡Hoy es ${day}!`)
      : soon ? (en ? `Tomorrow is ${day}!` : `¡Mañana es ${day}!`)
      : (en ? `Every ${day}` : `Todos los ${dayPl}`);
    const sub = nx.today
      ? (en ? `${p.percent}% off ${what}. Today only!` : `${p.percent}% de descuento en ${what}. ¡Solo hoy!`)
      : soon ? (en ? `Tomorrow: ${p.percent}% off ${what}. Place your order today!` : `Mañana: ${p.percent}% de descuento en ${what}. ¡Haz tu pedido desde hoy!`)
      : (en ? `${p.percent}% off ${what} every ${day}. Next one: ${day}, ${dateTxt}.` : `${p.percent}% de descuento en ${what} todos los ${dayPl}. El próximo: ${day} ${dateTxt}.`);
    const cta = nx.today ? (en ? 'Order now' : 'Pedir ahora') : soon ? (en ? 'Order for tomorrow' : 'Pedir para mañana') : (en ? `Order for ${day}` : `Pedir para el ${day}`);
    const fine = nx.today
      ? (en ? `Same-day orders until ${until}\u00a0· Prices before IVU` : `Pedidos para hoy hasta ${art} ${until}\u00a0· Precios sin IVU`)
      : `${how}\u00a0· ${en ? 'Prices before IVU' : 'Precios sin IVU'}`;
    el.hidden = false;
    el.innerHTML = `
      <div class="wrap promo-inner">
        <div class="promo-burst" aria-hidden="true"><span class="pb-num">${p.percent}<small>%</small></span><span class="pb-off">OFF</span></div>
        <div class="promo-copy">
          <span class="promo-kicker">${esc(kicker)}</span>
          <p class="promo-title" id="promo-title">${esc(TFC.promoName(false))}</p>
          <p class="promo-sub">${esc(sub)}</p>
          ${dishes.length ? chipsHtml(dishes, en) : ''}
        </div>
        <div class="promo-act">
          <a class="btn btn-amber btn-lg" href="${esc(nx.today ? '/delivery/' : '/delivery/?fecha=' + nx.iso)}">${esc(cta)} →</a>
          <span class="promo-fine">${esc(fine)}</span>
        </div>
      </div>`;
    return true;
  }
  // ---------- home price-drop banner (config.priceDrop: «¡Te escuchamos! Bajamos los precios», owner 2026-11-30) ----------
  // The dishes that really got cheaper (TFC.drop), one list item each (pills; a price board on phones), in the order of config.priceDrop.was. A dish priced by option shows its
  // cheapest lowered option («desde» when its lowered options cost different amounts; the option's name when only one of several dropped).
  // Only dishes that can be ordered (orderable, not «No», not «Próximamente»); being outside its station hours (pizza) is fine.
  function dropDishes() {
    const d = dropCfg();
    if (!d) return [];
    const order = Object.keys(d.was).map((k) => k.split('|')[0]);
    const out = [], seen = new Set();
    (window.TFC_MENU || []).forEach((s) => {
      if (TFC.isSoon(s.id)) return;
      (s.sections || []).forEach((sec) => TFC.visibleItems(sec).forEach((it) => {
        if (seen.has(it.id) || !it.orderable) return;
        const x = TFC.drop(it);
        if (!x) return;
        seen.add(it.id);
        const best = x.opts.reduce((a, b) => (b.now < a.now ? b : a));
        const one = x.opts.length === 1 && !!best.key && priced(it).length > 1 && named(it);
        out.push({ id: it.id, station: s.id, name: TFC.tr(it.name) + (one ? ' · ' + TFC.tr(best.key) : ''), from: x.opts.some((o) => o.now !== best.now), was: x.showWas ? best.was : 0, now: best.now });
      }));
    });
    return out.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  }
  function dropChips(dishes, en) {
    return dishes.map((x) => `<li><span class="dp-name">${esc(x.name)}</span> <span class="dp-price">${x.from ? (en ? 'from ' : 'desde ') : ''}${x.was ? `<s class="was"><span class="sr-only">${en ? 'was ' : 'antes '}</span>${TFC.money(x.was)}</s> ` : ''}<span class="now">${x.was ? `<span class="sr-only">${en ? 'now ' : 'ahora '}</span>` : ''}${TFC.money(x.now)}</span></span></li>`).join('');
  }
  // '1' = this device last showed the banner: the pre-paint script in index.html then reserves it before the first paint. Anything else
  // (or a first visit) starts hidden, so nothing is announced before the «Precios» tab has confirmed that some price really dropped.
  const DROP_FLAG = 'tfc-drop-ad';
  // Shows/hides the banner (static markup in index.html) and fills its live bits; `slim` = a weekly-promo banner is on above it.
  function dropAd(slim) {
    const el = document.querySelector('[data-drop-ad]');
    if (!el) return false;
    const dishes = dropDishes(); // [] outside the dates, before the sheet has answered, or when nothing is cheaper than its `was` price
    if (dropKnown()) { try { localStorage.setItem(DROP_FLAG, dishes.length ? '1' : '0'); } catch (e) { /* storage unavailable */ } }
    if (!dishes.length) { el.hidden = true; return false; }
    const en = lang === 'en';
    el.classList.toggle('is-slim', slim);
    const list = el.querySelector('[data-dp-list]');
    const html = dropChips(dishes, en);
    if (list && list.dataset.key !== html) { list.dataset.key = html; list.innerHTML = html; }
    const menu = el.querySelector('[data-dp-menu]'); // «Ver el menú con los nuevos precios» opens the menu on the first lowered dish's station
    if (menu) menu.dataset.stationLink = dishes[0].station;
    const fine = el.querySelector('[data-dp-fine]');
    if (fine) fine.textContent = `${TFC.noDelivery() ? (en ? 'Pickup at the counter' : 'Recogido en el mostrador') : (en ? 'Pickup or delivery' : 'Recogido o delivery')}\u00a0· ${en ? 'Prices before IVU' : 'Precios sin IVU'}`;
    el.hidden = false;
    return true;
  }

  // ---------- home pizza ad (config.pizzaAd: soft opening 2026-11-24) ----------
  // 'soft' (soft-opening days), 'new' (afterwards) or '' (outside the dates, or the Pizza station is still «Próximamente»). Puerto Rico dates.
  // The inline pre-paint script in index.html applies the same rule before the first paint; keep the two in step.
  const pizzaPhase = () => {
    const a = C.pizzaAd;
    if (!a || !a.from || TFC.isSoon('pizza')) return '';
    const t = todayPR();
    if (t < a.from || (a.until && t > a.until)) return '';
    return a.softOpeningUntil && t <= a.softOpeningUntil ? 'soft' : 'new';
  };
  // The pizzas that can be ordered now (menu.js + the «Precios» tab: «No» hides one) and the lowest site price among them (null = none priced).
  // Whole pizzas only (priced by size): the ad talks about 10" and 16", so the $2.99 slice is neither in its list nor in its «Desde».
  function pizzaOffer() {
    const st = (window.TFC_MENU || []).find((s) => s.id === 'pizza');
    const names = [];
    let min = null;
    if (st) (st.sections || []).forEach((sec) => TFC.visibleItems(sec).forEach((it) => {
      if (TFC.isSoon(it.id) || it.priceBy !== 'tamano') return; // the five whole pizzas (priced by size) are the price list; they are ordered through pz-10 / pz-16
      names.push(TFC.tr(it.name));
      const regs = it.priceBy ? priced(it).map(([, v]) => adjust(v, it)) : (it.price == null ? [] : [adjust(it.price, it)]);
      regs.forEach((r) => { if (min == null || r < min) min = r; });
    }));
    return { names, min };
  }
  // '0' = this device last found no pizza to order (every pizza «No» in the sheet): the pre-paint script in index.html then starts with the
  // ad hidden instead of flashing it. '1' (or nothing, a first visit) = start with it shown.
  const PIZZA_FLAG = 'tfc-pizza-ad';
  // Shows/hides the ad (static markup in index.html) and refreshes its live bits; `slim` = a bigger banner (weekly promo or price drop) is on
  // above it. Returns whether it shows.
  function pizzaAd(slim) {
    const el = document.querySelector('[data-pizza-ad]');
    if (!el) return false;
    const offer = pizzaOffer();
    const known = !C.pricesSheetId || TFC.pricesKnown === true; // the «Precios» tab (or its cached copy) has been applied
    if (known) { try { localStorage.setItem(PIZZA_FLAG, offer.names.length ? '1' : '0'); } catch (e) { /* storage unavailable */ } }
    // No ad outside its dates or with nothing to order. While the sheet hasn't answered yet, keep the pre-paint's guess (no flash either way).
    const phase = pizzaPhase();
    if (!phase || !offer.names.length || (!known && el.hidden)) { el.hidden = true; return false; }
    const en = lang === 'en';
    el.dataset.phase = phase;
    el.classList.toggle('is-slim', slim);
    const from = el.querySelector('[data-pz-from]');
    if (from) from.textContent = offer.min == null ? '' : (en ? 'From ' : 'Desde ') + TFC.money(offer.min);
    const list = el.querySelector('[data-pz-list]');
    const html = offer.names.map((n) => `<li>${esc(n)}</li>`).join('');
    if (list && list.dataset.key !== html) { list.dataset.key = html; list.innerHTML = html; }
    const fine = el.querySelector('[data-pz-fine]');
    const pzHours = TFC.time.stationHours('pizza', todayPR()); // «10:30 AM – 3:00 PM» first (config.stationHours)
    if (fine) fine.textContent = `${pzHours ? pzHours.text + ' · ' : ''}${TFC.noDelivery() ? (en ? 'Pickup at the counter' : 'Recogido en el mostrador') : (en ? 'Pickup or delivery' : 'Recogido o delivery')}\u00a0· ${en ? 'Prices before IVU' : 'Precios sin IVU'}`;
    el.hidden = false;
    return true;
  }

  // ---------- home ad for a new dish (config.newDish: «Papas asadas», started 2026-12-08 as «Papa asada mexicana») ----------
  // The dish while it can be ordered (menu.js + the «Precios» tab), or null.
  function newDishItem() {
    const n = C.newDish;
    if (!n || !n.id) return null;
    let found = null;
    (window.TFC_MENU || []).forEach((st) => { if (!TFC.isSoon(st.id)) (st.sections || []).forEach((sec) => TFC.visibleItems(sec).forEach((it) => { if (it.id === n.id && it.orderable && !TFC.isSoon(it.id)) found = it; })); });
    return found;
  }
  // '0' = this device last found the dish switched off: the pre-paint script in index.html then starts with the ad hidden. '1' = shown.
  // A first visit starts hidden too (nothing is announced before the «Precios» tab says the dish is on).
  const DISH_FLAG = 'tfc-dish-ad';
  // Shows/hides the ad (static markup in index.html, pizza-ad styles) and fills its live bits; `slim` = a weekly-promo banner is on above
  // it. Returns whether it shows.
  function dishAd(slim) {
    const el = document.querySelector('[data-dish-ad]');
    if (!el) return false;
    const n = C.newDish, t = todayPR();
    const it = newDishItem();
    const known = sheetSays(); // the «Precios» tab's own rows (or their cached copy) are applied: the ad needs the owner's «Si»
    if (known) { try { localStorage.setItem(DISH_FLAG, it ? '1' : '0'); } catch (e) { /* storage unavailable */ } }
    const inDates = !!(n && n.from && t >= n.from && !(n.until && t > n.until));
    if (!inDates || !it || (!known && el.hidden)) { el.hidden = true; return false; }
    const en = lang === 'en';
    el.classList.toggle('is-slim', slim);
    const regs = it.priceBy ? priced(it).map(([, v]) => adjust(v, it)) : (it.price == null ? [] : [adjust(it.price, it)]);
    const min = regs.length ? Math.min.apply(null, regs) : null;
    const all = it.priceBy ? Object.keys(it.prices || {}).length : 1; // an option at counter price (no amount) is not «one price for all»
    const one = regs.length === all && regs.every((r) => r === min);
    const price = el.querySelector('[data-nd-price]');
    if (price) price.textContent = min == null ? '' : !one ? (en ? 'From ' : 'Desde ') + TFC.money(min)
      : regs.length > 1 ? (en ? `${TFC.money(min)} with any protein` : `${TFC.money(min)} con la proteína que quieras`) : TFC.money(min);
    // The proteins that can be ordered now (a «No» row of the «Precios» tab removes one).
    const opt = (it.options || []).find((o) => o.key === (it.priceBy || 'proteina'));
    const list = el.querySelector('[data-nd-list]');
    const html = (opt ? opt.choices : []).map((c) => `<li>${esc(TFC.tr(c))}</li>`).join('');
    if (list && list.dataset.key !== html) { list.dataset.key = html; list.innerHTML = html; }
    const fine = el.querySelector('[data-nd-fine]');
    if (fine) fine.textContent = `${TFC.noDelivery() ? (en ? 'Pickup at the counter' : 'Recogido en el mostrador') : (en ? 'Pickup or delivery' : 'Recogido o delivery')}\u00a0· ${en ? 'Prices before IVU' : 'Precios sin IVU'}`;
    el.hidden = false;
    return true;
  }

  // One big banner at the top of the home page, in this order: a weekly promo on its days (none since 2026-11-30), the new-dish ad
  // (config.newDish), the price drop while it runs (config.priceDrop), the pizza ad, the catering ad. The others become slim strips
  // under it; while the new-dish ad is on, the pizza ad steps aside (one «¡Nuevo!» at a time). The catering ad runs every day
  // (config.cateringAd). The inline pre-paint script in index.html applies the same order before the first paint; keep the two in step.
  function topBanners() {
    const promo = promoBanner();
    const dish = dishAd(promo);
    const drop = dropAd(promo || dish);
    const pz = document.querySelector('[data-pizza-ad]');
    const pizza = dish ? (pz && (pz.hidden = true), false) : pizzaAd(promo || drop);
    const ad = document.querySelector('[data-catering-ad]');
    if (!ad) return;
    ad.hidden = C.cateringAd === false;
    ad.classList.toggle('is-slim', promo || dish || drop || pizza);
  }
  document.addEventListener('tfc:lang', topBanners);
  document.addEventListener('tfc:prices', topBanners);
  // A page left open past last call (or over midnight) flips the banners (weekly promo, price-drop and pizza-ad dates) and the menu prices
  // and «Nuevo precio» tags when the phone comes back. A new day also re-draws the menus: the «Nuevo» tag of config.newDish ends with its
  // `until` date (together with the ad), and a dish held back until its `from` date appears.
  let liveKey = liveIso();
  let dayKey = todayPR(); // a new Puerto Rico day: re-draw the hours lines (the «Cerrado: …» closures move with the date) and the menus
                          // (forms.js listens to 'tfc:day' for the order picker)
  let dropKey = TFC.dropOn(); // the price-drop dates started or ended: re-draw the menus (forms.js listens to 'tfc:drop' for the order picker)
  const resync = () => {
    topBanners();
    const d = todayPR(), dayFlip = d !== dayKey;
    if (dayFlip) { dayKey = d; bindConfig(); document.dispatchEvent(new CustomEvent('tfc:day')); }
    const k = liveIso(), dk = TFC.dropOn(), dropFlip = dk !== dropKey;
    if (dropFlip) { dropKey = dk; document.dispatchEvent(new CustomEvent('tfc:drop')); }
    if (k !== liveKey || dropFlip || dayFlip) { liveKey = k; redrawMenu(); }
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resync(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) resync(); });
  // A tab left in front (a desk computer) still flips at Friday's last call and at midnight: re-check once a minute. Cheap: the banner
  // only redraws when its state changed, the menu and the order picker ([data-picker], /delivery/) only when the live promo date, the
  // price-drop state or the day did.
  if (document.querySelector('[data-promo-banner], [data-drop-ad], [data-pizza-ad], [data-menu], [data-picker]')) setInterval(() => { if (!document.hidden) resync(); }, 60000);

  // ---------- boot ----------
  header();
  footer();
  document.addEventListener('click', (e) => { if (e.target.closest('.lang-toggle')) TFC.setLang(lang === 'en' ? 'es' : 'en'); });
  applyLang();
})();
