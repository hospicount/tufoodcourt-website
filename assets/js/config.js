// Tu Food Court — site configuration.
// Everything the owner may need to change lives here. Values marked TODO are placeholders.
window.TFC_CONFIG = {
  siteUrl: 'https://tufoodcourtpr.com',

  // Inbox that receives delivery + catering requests (FormSubmit relays the form to this address;
  // the first submission sends a one-time activation email to it that must be clicked).
  formEmail: 'info@tufoodcourtpr.com',
  // Our own second channel for the same requests (owner, 2026-12-07, the morning FormSubmit was down): the /exec address of the
  // Google Apps Script in tools/pedidos-relay.gs (account admin@, bound to the private sheet «Pedidos — Tu Food Court»). It emails
  // the order to info@ and logs it in that sheet. When set, the forms try it first and fall back to FormSubmit (and back) on their
  // own, so one service being down does not stop an order. '' = FormSubmit only. Use the address exactly as Google gives it in
  // «Implementar → Gestionar implementaciones» (https://script.google.com/macros/s/<ID>/exec, without «/a/macros/<dominio>/»); opening
  // it in a browser must show {"ok":true,"v":"…"} (v = VERSION in the .gs: tells which code is deployed).
  formRelay: 'https://script.google.com/macros/s/AKfycbwTAc_wFJR7277BRbe4eFFUiixQimr-GnjQd84CTDTbTR3QLCPUzXfIbMxOdHf2GmQmDA/exec',

  // Contact details shown on the site. Leave '' to hide a line.
  phone: '787-449-1530', // shown in the contact card, the form footers and the forms' «llámanos» messages
  // When an order cannot be sent from the page, its message offers buttons that open the customer's own app with the whole order
  // already written, addressed to `phone` (owner, 2026-12-07: that number takes WhatsApp and text messages). false = no button.
  orderByWhatsApp: true,
  orderBySms: true,
  email: 'info@tufoodcourtpr.com',
  instagram: 'tufoodcourt', // handle without the @ (owner opened the account 2026-11-27): footer «Contacto», the home «Visítanos» card and the /qr/ sign; also update "sameAs" in the JSON-LD of index.html
  facebook: '',       // TODO

  openingLabel: { es: '¡Ya estamos abiertos!', en: 'We\'re now open!' },

  // Not available yet: station ids or dish ids from menu.js. A station gets a «Próximamente» badge on the home page,
  // its menu tab becomes a preview without prices, it cannot be ordered and its catering option is disabled.
  // A dish shows «Próximamente» instead of its price and cannot be ordered. To open one, remove its id here
  // (for a station also rewrite the "muy pronto" sentences: README → Estaciones y platos próximamente).
  // (Pizza opened 2026-11-24, soft opening that week: owner. Mexicano opened 2026-11-05 with a limited menu; what it does not sell yet is
  // «No» in the «Precios» tab. Chicken nachos opened 2026-11-24 as the «Pollo» choice of the nachos.)
  comingSoon: [
    'catering-tacos',                           // the «Barra de tacos» option of the catering form stays disabled (the owner has not opened taco bars for catering)
    'po-flan',                                  // dessert not on sale yet (Tres leches left this list on 2026-12-16, owner: it is available)
  ],

  // Opening hours — single source for the footer, the "Visítanos" card and the order time windows.
  // 0 = Sunday … 6 = Saturday. Each day is ['HH:MM', 'HH:MM'] (24-hour open, close), null = closed,
  // or 'soon' = shown as «próximamente» / "coming soon" (not orderable, like a closed day). To open Saturdays later,
  // replace 'soon' with e.g. ['08:00', '13:00'] — the footer, the order windows and the last call follow by themselves
  // (also update the OpeningHoursSpecification JSON-LD at the top of index.html, which search engines read).
  // Mon–Fri open at 5:45 AM from Fri 2026-12-18 (owner, 2026-12-17: «I need the Breakfast menu running from 5:45am»; it was 6:00 AM). There is no date gate: the site switches when this is published.
  // Also hand-typed (not derived from `schedule`): the JSON-LD in index.html, hero.lead (index.html + i18n.js), the Desayuno tagline in menu.js and the README.
  // An opening that is off the slot clock (half hours) gets one short first order window (5:45 – 6:00 AM); the rest and the 3:00 PM last call do not move.
  schedule: {
    0: null,
    1: ['05:45', '15:00'],
    2: ['05:45', '15:00'],
    3: ['05:45', '15:00'],
    4: ['05:45', '15:00'],
    5: ['05:45', '15:00'],
    6: 'soon',
  },
  // Whole days closed on top of the weekly schedule (holidays). Key = 'YYYY-MM-DD' (Puerto Rico date); value = the reason shown to
  // customers ({ es, en }, or '' for none). On these days the order form takes no orders (the date gets «Ese día estamos cerrados
  // (Navidad)»), a weekly promotion, if one is on, is skipped (no banner, no promo prices), «Hoy en la línea criolla» shows nothing, and the hours
  // lines (home «Horario» card + every page's footer) list the closures of the next 3 weeks. Catering requests are not limited (the owner arranges those). A past date can be
  // deleted or left; it does nothing. Owner, 2026-11-27: closed on all these days (open on Jan 11 Hostos and Jan 18 MLK).
  // Owner, 2026-12-18 (replaces the list of 11-27): «From the 24th to 27th closed and from the 31st of December to the 10th of January, we will be closed».
  // Consecutive days with the same reason show as one range in the hours lines («jueves 24 – domingo 27 de diciembre (Navidad)»), so keep
  // the same wording across a range. The weekly schedule resumes on Mon 2027-01-11 (Hostos Day: open, as decided 2026-11-27).
  closedDates: {
    '2026-12-24': { es: 'Navidad', en: 'Christmas' },
    '2026-12-25': { es: 'Navidad', en: 'Christmas' },
    '2026-12-26': { es: 'Navidad', en: 'Christmas' },
    '2026-12-27': { es: 'Navidad', en: 'Christmas' },
    '2026-12-31': { es: 'Cierre de fin de año', en: 'Year-end closure' },
    '2027-01-01': { es: 'Cierre de fin de año', en: 'Year-end closure' },
    '2027-01-02': { es: 'Cierre de fin de año', en: 'Year-end closure' },
    '2027-01-03': { es: 'Cierre de fin de año', en: 'Year-end closure' },
    '2027-01-04': { es: 'Cierre de fin de año', en: 'Year-end closure' },
    '2027-01-05': { es: 'Cierre de fin de año', en: 'Year-end closure' },
    '2027-01-06': { es: 'Cierre de fin de año', en: 'Year-end closure' },
    '2027-01-07': { es: 'Cierre de fin de año', en: 'Year-end closure' },
    '2027-01-08': { es: 'Cierre de fin de año', en: 'Year-end closure' },
    '2027-01-09': { es: 'Cierre de fin de año', en: 'Year-end closure' },
    '2027-01-10': { es: 'Cierre de fin de año', en: 'Year-end closure' },
  },
  // Days with their OWN hours and/or a LIMITED MENU, on top of the weekly schedule. Key = 'YYYY-MM-DD' (Puerto Rico date); a date in
  // closedDates above wins (that day is closed). Each entry may have:
  //   hours        ['HH:MM', 'HH:MM']  open, close that day instead of the weekly hours (it can open a day the week leaves closed). The order
  //                time windows, the last call and the hours lines follow by themselves.
  //   menu         station ids from menu.js that are sold that day (criollo, desayuno, pizza, alitas, mexicano, ensaladas, postres, bebidas). Anything
  //                else cannot be ordered for that date (the picker says so; a cart that already has it must drop it or change the date),
  //                and «Hoy en la línea criolla» shows nothing when 'criollo' is not in the list. Leave it out for the usual full menu.
  //   only         { es, en } the limited menu in a sentence («solo pizza y mexicano»); label { es, en } its name («Menú limitado»).
  //   stationHours { stationId: { from, until } } hours of a station that day (same idea as config.stationHours below; any field left out
  //                keeps the usual value; `until` can never run past the closing time of the day).
  // Owner, 2026-12-18: «from the 21st to 23rd of December and 28th to 30th as Limited Menu, no criollo, only pizza and mexican … On the dates
  // that we are going to be opened, it will be from 9am to 1:30pm». Drinks stay (they come with the dishes); breakfast, salads and desserts do not.
  // Also hand-typed (not derived): the specialOpeningHoursSpecification JSON-LD at the top of index.html and the README.
  specialDays: (() => {
    const limited = {
      hours: ['09:00', '13:30'],
      menu: ['pizza', 'alitas', 'mexicano', 'bebidas'], // 'alitas': owner, 2026-12-21, wings from 2026-12-22 on every open day, these ones too (answer: «Tomorrow, all open days»)
      stationHours: { pizza: { from: '09:00' }, alitas: { from: '09:00' } }, // owner, 2026-12-18: «pizza from 9am too» (the usual 10:30 AM start does not apply on these days; it ends when the day does, 1:30 PM); the wings follow the pizza (owner, 2026-12-21)
      label: { es: 'Menú limitado', en: 'Limited menu' },
      only: { es: 'solo pizza, alitas y mexicano', en: 'pizza, wings and Mexican food only' },
    };
    const days = {};
    ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-28', '2026-12-29', '2026-12-30'].forEach((d) => { days[d] = limited; });
    return days;
  })(),
  // Hours of a station (or a single dish) inside the opening hours — owner, 2026-11-24: «The pizza hours are from 10:30am up to 3pm».
  // Key = station id or dish id from menu.js; `from`/`until` = 24-hour 'HH:MM'; `label` = how sentences name it («Horario de las pizzas»).
  // An order (or an addition) with one of these dishes only offers time windows inside those hours: starting at `from` or later and
  // ending by `until` minus lastCallMinutesBeforeClose (pizza: 10:30 – 11:00 AM … 2:30 – 3:00 PM, like everything else). The home menu,
  // the order page's Pizza tab and the home pizza ad show the hours. Catering requests are not limited (the owner arranges those).
  // Remove an entry to lift the limit.
  stationHours: {
    pizza: { from: '10:30', until: '15:00', label: { es: 'las pizzas', en: 'pizzas' } },
    // Owner, 2026-12-21: wings on sale from 2026-12-22; same hours as the pizza (my default in the price analysis; the owner chose «Tomorrow, all open days»).
    alitas: { from: '10:30', until: '15:00', label: { es: 'las alitas', en: 'wings' } },
  },
  locationName: 'Metro Medical Center',
  locationArea: { es: 'Food Court · Bayamón, Puerto Rico', en: 'Food Court · Bayamón, Puerto Rico' },
  mapsQuery: 'Metro Medical Center Bayamón Puerto Rico',

  // Delivery (Metro Medical Center employees only) and pickup orders
  lastCallMinutesBeforeClose: 0,  // the order form's last time window ends at closing: 2:30 – 3:00 PM Mon–Fri (owner, 2026-12-03: «last call at 3pm»)
  slotMinutes: 30,                // length of each time window offered (windows sit on the clock; an opening off it, 5:45, gets a short first one)
  orderLeadMinutes: 30,           // today's windows ending sooner than this are greyed out (no «Lo antes posible», owner 2026-12-03)…
  lastWindowUntilClose: true,     // …except the day's last window, which can be chosen until it ends: same-day orders until 3:00 PM
                                  // (owner, 2026-12-03). The site's «Pedidos para el mismo día … hasta las 3:00 PM» follows (TFC.time.sameDayUntil)
  maxAdvanceDays: 14,             // how far ahead an order can be scheduled
  pickupEmployeesOnly: false,     // true = pickup also requires MMC employee details
  deliveryPaused: false,          // true = «Delivery» can't be chosen on the order page (pickup keeps working); set false + publish to resume
  // Owner, 2026-12-23: «today and next week, no delivery will be made, only pickup». For orders dated between these days (Puerto Rico, both
  // included) the order page offers pickup only, and while today is inside them the site's wording says so. It ends by itself: delivery is
  // back on Mon 2027-01-11, the first open day after `until`. null = off.
  noDelivery: { from: '2026-12-23', until: '2027-01-10' },
  // Base prices come from assets/js/menu.js, overridden by the «Precios» tab of the owner's Google Sheet (see below;
  // before IVU). Owner rule (2026-10-28): add 3.8% to every base price, then round UP to the next .99
  // (e.g. $11.99 → $12.45 → $12.99). Set percent to 0 and rounding to 'none' to show the base prices exactly as listed.
  // If you change this rule, also update the «Precio en el sitio» formula in the sheet (it only previews the rule).
  // Exception: items with `exact: true` in menu.js (the drinks: $1.50 / water $0.93 / Malta India $0.75; the pizza slice) are shown exactly as written,
  // with no % and no rounding.
  priceAdjustPercent: 3.8,
  priceRounding: 'up99', // 'up99' | 'none'
  // Weekly promotion: OFF since 2026-11-30 (owner: lower prices every day replace «Viernes de ensaladas −50%», which ran from
  // 2026-11-20). null = no promo prices, no «Viernes −50%» tags, no Thursday/Friday banner. To run a weekly promotion again, put back an
  // object like this one (README → «Promo semanal»; the git history has the old one):
  //   weeklyPromo: { day: 5, percent: 50, from: 'YYYY-MM-DD', items: ['ensaladas', 'de-frutas'],
  //     name: { es: 'Viernes de ensaladas', en: 'Salad Friday' }, what: { es: 'ensaladas y ensalada de frutas', en: 'salads and fruit salad' },
  //     announceDaysBefore: 1 },
  // On `day` (0 = Sunday … 5 = Friday) the listed items (station or dish ids) cost `percent`% less, rounded DOWN to the cent; it follows the
  // pickup/delivery DATE of the order; the home banner shows from `announceDaysBefore` days before until that day's last call.
  weeklyPromo: null,
  // «¡Te escuchamos! Bajamos los precios» (owner approved 2026-11-30: permanent lower prices, every day — NOT a limited-time sale).
  // DISPLAY ONLY: it never changes a price, a cart line, a total or the order email. The prices themselves are the «Precio base» of the
  // «Precios» tab (and menu.js as the fallback). This block only says what the site showed BEFORE, so that, from `from` to `until`
  // (Puerto Rico dates, both included), the menus put a «Nuevo precio» tag on a lowered dish (with the old price crossed out, except the
  // dishes in `noWas`) and the home page shows the big «¡Te escuchamos!» banner (the pizza and catering ads become slim strips under it).
  // GUARD: a dish (or an option) only counts while the price the site charges now — the «Precio base» the owner typed in «Precios»,
  // after the 3.8% / .99 rule — is LOWER than its `was` price here. A row still at its old base, a blank «Precio base» (menu.js),
  // a sheet that has not loaded, «No», «Próximamente» (comingSoon) → no tag and nothing in the banner; with nothing lowered there is no banner.
  // `was` = the old ONLINE price (with the 3.8% / .99 rule), per dish id, or 'dish id|option' (the option exactly as in menu.js) for dishes
  // priced by option. The banner lists the dishes in this order. To end it early: priceDrop: null, or an earlier `until` (until: '' = no end).
  // The prices stay low after `until`; only the tags and the banner go away.
  priceDrop: {
    from: '2026-11-30',
    until: '2026-12-14',
    was: {
      'en-caesar|Sin pollo': 10.99, 'en-caesar|Con pollo': 13.99,   // → $8.99 / $11.99 (base 8 / 11)
      'en-chef|Sin pollo': 11.99, 'en-chef|Con pollo': 13.99,       // → $10.99 / $12.99 (base 10 / 12)
      'na-nachos|Carne': 12.99, 'na-nachos|Pollo': 12.99, 'na-nachos|Carnitas': 12.99, // → $10.99 (base 10; the sheet row «Cerdo» = Carnitas)
      'ap-guac': 6.99,                                              // → $4.99 (base 4)
      'ap-pico': 3.99,                                              // → $2.99 (base 2)
      'ap-cielito': 6.99,                                           // → $5.99 (base 5)
      // po-tres-leches (base 7 → 5) is NOT listed: it has been «Próximamente» (comingSoon) since it was added, so it never sold online at
      // $7.99 and must never show «antes $7.99». When it leaves comingSoon it simply shows $5.99 with no tag.
      'po-choco': 8.99,                                             // → $6.99 (base 6)
      'po-carrot': 8.99,                                            // → $6.99 (base 6; owner 2026-12-01 — sold online at $8.99 since 2026-11-11 as «Carrot Cake»)
      'pz-meat|10"': 14.99, 'pz-meat|16"': 29.99,                   // → $13.99 / $26.99 (base 13 / 26)
    },
    // Lowered too, but the old price is never shown: the pizzas only opened on 2026-11-24 (owner: new price only, never «antes»).
    noWas: ['pz-meat'],
  },
  paymentOptions: ['ATH Móvil', 'Tarjeta de crédito', 'Efectivo'], // Spanish values; EN display in i18n.js TFC_EN_VALUES
  fulfillmentOptions: ['Delivery a mi área (empleados MMC)', 'Recogido en el mostrador'],

  // Catering: how many hours before the service time a request must arrive (48 = two days). No minimum headcount.
  cateringLeadHours: 48,
  // Home page catering ad («¡No cotizamos! Danos tu presupuesto y te hacemos tu actividad.», owner 2026-11-23): runs every day — the big
  // banner at the top of the home page, or a slim strip under the price-drop banner / pizza ad while one of those is on. false = hide both.
  cateringAd: true,
  // Home page pizza ad (owner, 2026-11-24: «Today we start with the pizzas!!! … Soft opening this week»). Shown from `from` to `until`
  // (Puerto Rico dates, both days included; '' = no end). Until `softOpeningUntil` (included) it says «Soft opening esta semana» and invites
  // people to try them; afterwards «¡Nuevo en Tu Food Court!». It hides itself while 'pizza' is in comingSoon or while every pizza is «No»
  // in the «Precios» tab (nothing to order). Only one big banner at a time, in this order: a weekly-promo banner (none now), the new-dish
  // ad (newDish, below; while it shows, this pizza ad stays hidden), the price-drop banner (priceDrop), this one, the catering ad; the
  // others become slim strips under it. null = off.
  pizzaAd: { from: '2026-11-24', softOpeningUntil: '2026-11-27', until: '2026-12-11' },
  // A new dish (owner, 2026-12-07: «I'm starting tomorrow with the Mexican baked potato. Create a promo»). From `from` to `until` (Puerto
  // Rico dates, both included; '' = no end) the home page shows the «¡Nuevo en Tu Food Court!» ad for the dish `id` of menu.js (its name,
  // price and the proteins that can be ordered come from menu.js + the «Precios» tab; the rest of the text is in index.html / i18n.js,
  // keys nd.*), as the big banner: the price-drop banner and the catering ad become slim strips under it and the pizza ad steps aside.
  // The dish also carries a «Nuevo» tag in the menus until `until` (from the moment it can be ordered, even before `from`).
  // The ad and the tag hide themselves while the dish is «No» in the «Precios» tab or in comingSoon. null = off.
  // OFF since 2026-12-17 (owner: «eliminate the promo for Papa Asada Mexicana. Keep the Catering Promo»): no home ad and no «Nuevo» tag. To run a
  // new-dish ad again: { id: 'lp-potato', from: '2026-12-08', until: '2026-12-22' } (the ad copy is in index.html + i18n.js nd.*).
  newDish: null,

  // "Hoy en la línea criolla": a Google Sheet the owner edits (one row per day, see README). Share the sheet as
  // "Anyone with the link → Viewer" (never Editor) and paste the long ID from its URL
  // (docs.google.com/spreadsheets/d/<ID>/edit). The ID is public here, so EVERY tab of that file is public:
  // keep nothing but the menu in it. Empty = feature off. criolloSheetTab is optional (empty = first tab).
  criolloSheetId: '1XlkcwBumvJUcfANCLBRleZe83wKtoDwrkjED5xDRWIY', // «Menú criollo — Tu Food Court» in the admin@tufoodcourtpr.com Drive
  criolloSheetTab: '',
  // Prices & availability: the «Precios» tab of that same sheet (one row per item, or per option when the price depends
  // on it; see README). «Precio base» = before the rule above, with a dot decimal; blank = the price in menu.js;
  // 0 = counter price; «Disponible» = No hides the item (or that option). Empty id = feature off (menu.js prices only).
  pricesSheetId: '1XlkcwBumvJUcfANCLBRleZe83wKtoDwrkjED5xDRWIY',
  pricesSheetTab: 'Precios',
  timeZone: 'America/Puerto_Rico', // "today" is decided in Puerto Rico time, whatever the phone's clock says
};
