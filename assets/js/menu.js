// Tu Food Court — menu data. Source: "MENU CON PRECIOS BAYAMON.xlsx" (2026-10-28).
// Prices are in USD before IVU. `price` is a flat price; `priceBy` + `prices` make the price depend on one option
// (e.g. pizza size). `price: null` = not priced yet (shown as "precio en mostrador", excluded from the subtotal).
// `exact: true` = show the price exactly as written, skipping the +% / round-up-to-.99 rule (drinks, pizza by the slice).
// An option with `hidden: true` has no select: its first choice is picked automatically and it is left out of order texts;
// when it is also the `priceBy` option the price shows without the option name (the criollo plate while the Combo is off).
// `orderable` items appear in the delivery/pickup picker. `options` render as required selects on each cart line.
// An option with `when: { key, is }` only shows (and is only required) while the option `key` of the same line is `is`; otherwise it is
// left blank and out of the order texts (the two halves of «Mitad y mitad» on the pizza-size dishes).
// `includes` = what comes with a dish, as { es, en } names (owner, 2026-11-24): the dish gets a required «Preparación» select
// (see withIncludes below): «Con todo», or «Quitar algo», which shows a checkbox per included item to leave out. The order email says
// «con todo» or «sin guacamole, sin sour cream». Leaving something out does not change the price.
// `build` = a dish the customer assembles (owner, 2026-12-17: the baked potato): { toppings: [{ es, en }], extraTopping, extraProtein }. Each cart
// line gets a checkbox per topping (any number, once each, all in the price), an «Extra» box for every topping chosen (+extraTopping each) and
// a «Proteína extra» box (+extraProtein). Amounts are in dollars BEFORE IVU and shown exactly as written (no +% / .99 rule); TFC.addons (site.js)
// adds them to the line and forms.js writes the choices into the order text.
// `extras` = optional paid add-ons of a dish (owner, 2026-12-18: «extra bacon or extra jamón» on the breakfast): [{ es, en, price }]. Each cart
// line gets a checkbox per extra (any number, none required) and each ticked one adds its `price` to the line. `price` is in dollars BEFORE IVU
// and exact (no +% / .99 rule), like the `build` extras; TFC.addons (site.js) adds them and forms.js writes them into the order text («extra bacon»).
// Listed under Desayuno and Postres. It is one shared object, so a price or «Disponible» change in the sheet applies to both.
const TFC_FRUTAS = { id: 'de-frutas', name: 'Ensalada de frutas', price: 7, orderable: true };

// Drinks (owner list, 2026-11-11). They are sold in the «Bebidas» station AND are the choices of the «Bebida» select of the
// criollo plate (`choicesFrom: 'bebidas'`): prices.js rebuilds that select from the drinks still available, so «Disponible = No»
// on a drink's row of the «Precios» tab removes it from both places.
// Prices (owner, 2026-11-11): every drink $1.50 except the water, $0.93 since 2026-12-17 ($1.00 with the 7% IVU), and the two Malta India (regular + Light), $0.75 since 2026-12-18. `exact: true` = the price is shown as typed, WITHOUT the
// +3.8% / round-up-to-.99 rule (site.js adjust()), because that rule would turn $1.50 into $1.99. In the «Precios» tab the
// «Precio base» of a drink is therefore its final price. The water has its own new id (not the old `bb-agua`) on purpose: the sheet
// still has an old `bb-agua` row set to 0 (= counter price) that would otherwise override this price.
const TFC_BEBIDAS = [
  // Coffee (owner, 2026-12-22: «today I'm starting with the coffee. It will be for $1.50»). Sold on its own; `notIncluded` keeps it
  // out of the «Bebida» select of the dishes that come with a drink (the owner did not ask for that: delete the flag to add it there).
  { id: 'bb-cafe', name: 'Café', price: 1.5, notIncluded: true },
  { id: 'bb-coca', name: 'Coca-Cola', price: 1.5 },
  { id: 'bb-coca-zero', name: 'Coca-Cola Zero', price: 1.5 },
  { id: 'bb-diet-coke', name: 'Diet Coke', price: 1.5 },          // these three: owner, 2026-12-16 («I have available drinks: Coco Rico, Diet Coke, Fanta China»)
  { id: 'bb-fanta-china', name: 'Fanta China', price: 1.5 },
  { id: 'bb-coco-rico', name: 'Coco Rico', price: 1.5 },
  { id: 'bb-kola', name: 'Kola Champagne', price: 1.5 },    // out 2026-12-17 («Cola Champagne we're out of it»); back 2026-12-21 (owner: «I already have available that cola champagne, so make it available again»)
  { id: 'bb-ginger-ale', name: 'Ginger Ale (Canada Dry)', price: 1.5 },   // owner, 2026-12-21: «Ginger ale is Canada Dry, $1.50» (never listed before; no sheet row needed)
  { id: 'bb-sprite', name: 'Sprite', price: 1.5 },   // owner, 2026-12-21: «Sprite $1.50 is fine» (drink list message; never listed before; no sheet row needed)
  { id: 'bb-perrier', name: 'Perrier', price: 2 },   // owner, 2026-12-21: «Perrier is $2.00» (never listed before; no sheet row needed)
  { id: 'bb-agua-botella', name: 'Agua', price: 0.93 },  // owner, 2026-12-17: $1.00 after the 7% IVU
  { id: 'bb-malta-india', name: 'Malta India', price: 0.75 },    // owner, 2026-12-17: «I'm bringing Malta India and also Malta India Light»; owner, 2026-12-18: «update the Malta India and Malta Light for 75 cents» (smaller package)
  { id: 'bb-malta', name: 'Malta India Light', price: 0.75 },     // same, 2026-12-18: $0.75
  { id: 'bb-welchs-fresa-kiwi', name: "Welch's Strawberry Kiwi", price: 1.5 },
  { id: 'bb-welchs-manzana', name: "Welch's Apple Juice", price: 1.5 },
  { id: 'bb-welchs-cranberry', name: "Welch's Cranberry", price: 1.5 },   // owner, 2026-12-18: the «Welch's Uva» in Clover «is actually Cranberry»; add it here too
].map((b) => ({ ...b, exact: true, orderable: true }));

// The drink that comes with a dish (owner, 2026-11-24: the criollo plate, the 10" pizza dish and the tacos «include a drink of preference»).
// A required select with the names of the drinks still available (`choicesFrom: 'bebidas'`, rebuilt by prices.js from the «Precios» tab).
// No «Sin bebida» choice (owner, 2026-11-24: the drink is always chosen). `when` = only for some choices of another option (the wings: only the 12-piece size has the drink select; the 10" pizza dish always has it).
const bebidaIncluida = (when) => ({ key: 'bebida', label: { es: 'Bebida', en: 'Drink' }, choices: TFC_BEBIDAS.filter((b) => !b.notIncluded).map((b) => b.name), choicesFrom: 'bebidas', ...(when ? { when } : {}) });

// «Con todo» / «Quitar algo» (owner, 2026-11-24: «customers get to select if they want with everything or if they want without
// something»; they chose a required «Con todo / Quitar algo» select over pre-checked boxes). forms.js reads `sin: true`: the FIRST
// choice means everything, the SECOND shows a checkbox per item of `includes` to leave out (at least one must be checked).
// Keep the choices in this order; the English display names are in i18n.js (TFC_EN_VALUES).
function withIncludes(item, includes) {
  return { ...item, includes, options: [...(item.options || []), { key: 'prep', label: { es: 'Preparación', en: 'Preparation' }, choices: ['Con todo', 'Quitar algo'], sin: true }] };
}

// «Mitad y mitad» (owner, 2026-12-18): the choice of the «Sabor» select that opens two more selects (first and second half).
const TFC_HALF = 'Mitad y mitad';

// The five pizzas: the PRICE LIST (home menu, Instagram card, the «Precios» rows pz-queso … pz-meat) and the source of the flavors and prices of
// the two dishes that are ORDERED, «Pizza personal 10"» and «Pizza grande 16"» (below). Base prices, before IVU.
const TFC_PIZZAS = [
  { id: 'pz-queso', name: 'Queso', desc: { es: 'La clásica de mozzarella', en: 'The mozzarella classic' }, prices: { '10"': 9, '16"': 18 } },
  { id: 'pz-pepperoni', name: 'Pepperoni', prices: { '10"': 10, '16"': 20 } },
  { id: 'pz-veggies', name: 'Veggies', desc: { es: 'Vegetales rostizados', en: 'Roasted vegetables' }, prices: { '10"': 12, '16"': 24 } },
  { id: 'pz-carbonara', name: 'Carbonara', desc: { es: 'Bacon y cebolla, salsa blanca', en: 'Bacon and onion, white sauce' }, prices: { '10"': 12, '16"': 24 } },
  { id: 'pz-meat', name: 'Meat Lover', prices: { '10"': 13, '16"': 26 } }, // owner, 2026-11-30: lower prices (was 14 / 28) → $13.99 / $26.99
];
// One orderable dish per size (owner, 2026-12-18: «separate the 10-inch from the 16-inch»): the customer picks the pizza, then the flavor (or
// «Mitad y mitad» → two flavors). It has no prices of its own: `flavorsFrom` makes prices.js (syncFlavors) copy the flavors and the prices at
// `size` from the five pizzas above after every sheet read, so a «No» on pz-veggies / 16" takes Veggies off the 16" dish only. The values below
// are what shows when the «Precios» tab cannot be read. `half`: with that choice the price is the PRICIER of the two flavors (TFC.price in
// site.js). The choice is ON from the start (the counter already sells it, owner 2026-12-18); the owner turns it off for a size with a «Precios»
// row Código pz-10 / pz-16, Opción «Mitad y mitad», Disponible «No» (prices.js sets `halfOff`); it also goes away when fewer than two flavors are left.
// `hideOnMenu`: not listed in the home menu (the five pizzas are). Only the 10" comes with a drink.
function pizzaBySize(id, size, name, drink) {
  const flavors = TFC_PIZZAS.map((p) => p.name);
  return {
    id, name, orderable: true, hideOnMenu: true,
    // Names «mitad y mitad» only while the choice is offered.
    get desc() {
      const half = this.options[0].choices.includes(TFC_HALF);
      return {
        es: `Elige tu sabor${half ? ' o mitad y mitad (pagas el precio del más caro de los dos)' : ''}.${drink ? ' Incluye una bebida a tu elección.' : ''}`,
        en: `Choose your flavor${half ? ' or half and half (you pay the price of the pricier of the two)' : ''}.${drink ? ' Includes a drink of your choice.' : ''}`,
      };
    },
    priceBy: 'sabor',
    prices: Object.fromEntries(TFC_PIZZAS.map((p) => [p.name, p.prices[size]])),
    flavorsFrom: { size, ids: TFC_PIZZAS.map((p) => p.id) },
    half: { choice: TFC_HALF, keys: ['mitad1', 'mitad2'] },
    options: [
      { key: 'sabor', label: { es: 'Sabor', en: 'Flavor' }, choices: [...flavors, TFC_HALF] },
      { key: 'mitad1', label: { es: 'Primera mitad', en: 'First half' }, choices: flavors.slice(), when: { key: 'sabor', is: TFC_HALF } },
      { key: 'mitad2', label: { es: 'Segunda mitad', en: 'Second half' }, choices: flavors.slice(), when: { key: 'sabor', is: TFC_HALF } },
      ...(drink ? [bebidaIncluida()] : []), // owner, 2026-11-24: «the 10" includes a drink of preference» (the 16" does not)
    ],
  };
}

window.TFC_MENU = [
  {
    id: 'desayuno',
    station: { es: 'Desayuno', en: 'Breakfast' },
    tagline: { es: 'Desde las 5:45 AM, de lunes a viernes', en: 'From 5:45 AM, Monday to Friday' },
    color: 'amber',
    sections: [
      {
        title: { es: 'Desayuno', en: 'Breakfast' },
        items: [
          { id: 'de-revoltillo', name: 'Revoltillo con bacon o jamón', price: 7, orderable: true,
            desc: { es: 'Extra bacon o extra jamón: $1.00 cada uno', en: 'Extra bacon or extra ham: $1.00 each' },
            options: [{ key: 'carne', label: { es: 'Con', en: 'With' }, choices: ['Bacon', 'Jamón'] }],
            // Owner, 2026-12-18: «add a price on the extra protein of the breakfast… extra bacon or extra jam[ón]»; $1.00 each (before IVU, $1.07 with it).
            // If you change the price, change the line above too.
            extras: [{ es: 'Extra bacon', en: 'Extra bacon', price: 1 }, { es: 'Extra jamón', en: 'Extra ham', price: 1 }] },
          { id: 'de-tostada', name: 'Tostada de aguacate', desc: { es: 'Con revoltillo o salmón ahumado', en: 'With scrambled eggs or smoked salmon' }, orderable: true,
            options: [{ key: 'con', label: { es: 'Con', en: 'With' }, choices: ['Revoltillo', 'Salmón ahumado'] }],
            priceBy: 'con', prices: { 'Revoltillo': 9, 'Salmón ahumado': 11 } },
          { id: 'de-wrap-cubano', name: 'Wrap cubano', price: 9, orderable: true },
          { id: 'de-wrap', name: 'Wrap de desayuno', price: 8, orderable: true },
          { id: 'de-yogurt', name: 'Yogurt con granola', price: 6, orderable: true },
          TFC_FRUTAS,
          { id: 'de-avena', name: 'Avena', price: 4, orderable: true },
        ],
      },
    ],
  },
  {
    id: 'criollo',
    station: { es: 'Criollo', en: 'Criollo' },
    tagline: { es: 'La comida de casa, servida a diario', en: 'Home-style Puerto Rican, served daily' },
    color: 'green',
    sections: [
      {
        title: { es: 'Almuerzo criollo', en: 'Criollo lunch' },
        note: {
          es: 'Arma tu plato con lo que esté en la línea hoy: arroz, guiso y proteína del día. Escribe tu preferencia en la nota; si algo no está disponible, te llamamos.',
          en: 'Build your plate from today\'s line: rice, stew and protein of the day. Write your preference in the note; if something isn\'t available, we\'ll call you.',
        },
        items: [
          { id: 'cr-plato', name: 'Plato criollo del día', desc: { es: 'Arroz, guiso, proteína del día y bebida a tu elección', en: 'Rice, stew, protein of the day and a drink of your choice' }, orderable: true,
            options: [
              // «Opción» (Regular / Combo) is OFF for now (owner, 2026-11-11: "Eliminate the Opción for now"). The plate has a single price,
              // so this option is `hidden`: no select is shown and 'Regular' is chosen automatically (the sheet row «cr-plato / Regular»
              // still sets the price). To bring the Combo back: choices ['Regular', 'Combo'], prices { 'Regular': 11.99, 'Combo': 14.99 }
              // and delete `hidden: true`.
              { key: 'tipo', label: { es: 'Opción', en: 'Option' }, choices: ['Regular'], hidden: true },
              // The drink comes with the plate (2026-11-11). Same names as the «Bebidas» station; see TFC_BEBIDAS.
              bebidaIncluida(),
            ],
            priceBy: 'tipo', prices: { 'Regular': 11.99 },
            notePh: { es: 'Ej.: arroz con gandules, habichuelas, pollo', en: 'E.g.: rice with pigeon peas, beans, chicken' } },
          // Added 2026-11-11 (owner: "the soup of the day for $5.99"). Base 5 → $5.99 with the site rule. Which soup it is comes from the
          // «Sopa del Dia» column of the «Menú» tab (shown in the "Hoy en la línea criolla" card), so no option select here.
          { id: 'cr-sopa', name: 'Sopa del día', desc: { es: 'La sopa que esté en la línea ese día', en: 'Whichever soup is on the line that day' }, price: 5, orderable: true },
        ],
      },
      {
        title: { es: 'Acompañantes criollos', en: 'Criollo sides' },
        items: [
          { id: 'sd-arroz-blanco', name: 'Arroz blanco', price: 3, orderable: true },
          { id: 'sd-arroz-guisado', name: 'Arroz guisado del día', price: 4, orderable: true },
          { id: 'sd-guiso', name: 'Guiso del día', desc: { es: 'Habichuelas, gandules, garbanzos…', en: 'Beans, pigeon peas, chickpeas…' }, price: 2, orderable: true },
          { id: 'sd-tostones', name: 'Tostones', price: 5, orderable: true },
          { id: 'sd-guineitos', name: 'Guineítos', price: 3, orderable: true },
          { id: 'sd-yuca', name: 'Yuca', price: 4, orderable: true },
          { id: 'sd-batata', name: 'Batata', price: 4, orderable: true },
          { id: 'sd-mofongo', name: 'Mofongo', price: 6, orderable: true },
          { id: 'sd-yucafongo', name: 'Yucafongo', price: 6, orderable: true },
        ],
      },
    ],
  },
  {
    id: 'pizza',
    station: { es: 'Pizza', en: 'Pizza' },
    // Says «Por pedazo» only while the slice is on sale (prices.js marks pz-slice unavailable when the «Precios» tab says «No»).
    get tagline() {
      const slice = this.sections.some((sec) => sec.items.some((it) => it.id === 'pz-slice' && it.available !== false));
      return slice
        ? { es: 'Por pedazo, 10" personal (con bebida) o 16" grande', en: 'By the slice, 10" personal (with a drink) or 16" large' }
        : { es: '10" personal (con bebida) o 16" grande', en: '10" personal (with a drink) or 16" large' };
    },
    color: 'red',
    sections: [
      {
        // Pizza by the slice (owner, 2026-12-14: «Add Pizza By the Slice! 2.99 only cheese or pepperoni»). $2.99 + IVU is the price online
        // AND at the counter, hence `exact: true` (the +% / .99 rule would add a dollar). No drink included. Priced by flavor, both the same,
        // on purpose: each flavor has its own «Precios» row (pz-slice / Queso, pz-slice / Pepperoni) and its «No» hides just that flavor.
        // Counter pickup only (owner, 2026-12-14): `pickupOnly` on the dish makes forms.js hold a delivery order that has it.
        title: { es: 'Por pedazo', en: 'By the slice' },
        note: { es: 'La pizza por pedazo es solo para recoger en el mostrador: no va por delivery.', en: 'Pizza by the slice is counter pickup only: no delivery.' },
        pickNote: { es: 'La pizza por pedazo es solo para recoger en el mostrador: no va por delivery.', en: 'Pizza by the slice is counter pickup only: no delivery.' },
        items: [
          { id: 'pz-slice', name: 'Pizza por pedazo', orderable: true, exact: true, pickupOnly: true,
            // Names only the flavors on sale: prices.js takes a flavor marked «No» out of `choices`.
            get desc() {
              const on = this.options[0].choices;
              const en = on.map((f) => (f === 'Queso' ? 'cheese' : f.toLowerCase())).join(' or ');
              return { es: `De ${on.join(' o ').toLowerCase()}`, en: en.charAt(0).toUpperCase() + en.slice(1) };
            },
            options: [{ key: 'sabor', label: { es: 'Sabor', en: 'Flavor' }, choices: ['Queso', 'Pepperoni'] }],
            priceBy: 'sabor', prices: { 'Queso': 3.99, 'Pepperoni': 3.99 } },
        ],
      },
      {
        title: { es: 'Las pizzas', en: 'The pizzas' },
        // Names «Mitad y mitad» only while a size dish offers it.
        get note() {
          const half = this.items.some((it) => it.half && it.options[0].choices.includes(TFC_HALF));
          return {
            es: 'Precios 10" / 16". La de 10" incluye una bebida a tu elección.' + (half ? ' «Mitad y mitad»: dos sabores en una pizza, al precio del más caro de los dos.' : ''),
            en: 'Prices 10" / 16". The 10" comes with a drink of your choice.' + (half ? ' "Half and half": two flavors on one pizza, at the price of the pricier of the two.' : ''),
          };
        },
        // Shown above these dishes on the order page (the home menu shows `note`).
        pickNote: { es: 'La pizza de 10" incluye una bebida a tu elección.', en: 'The 10" pizza comes with a drink of your choice.' },
        items: [
          // The price list (home menu). Not orderable: they are ordered through the two dishes below.
          ...TFC_PIZZAS.map((p) => ({ ...p, prices: { ...p.prices }, orderable: false, priceBy: 'tamano' })),
          pizzaBySize('pz-10', '10"', 'Pizza personal 10"', true),
          pizzaBySize('pz-16', '16"', 'Pizza grande 16"', false),
        ],
      },
    ],
  },
  {
    // Owner, 2026-12-21: «I'm going out with the wings. 6 for 7.99 with water, 10 for 9.99 with water, and 12 for 12.99 with any drink»; sauce
    // (owner's pick): BBQ or plain; on sale from Tue 2026-12-22, every open day (the limited-menu days too: config.js). ONE dish whose size is the
    // price option «Piezas». The CHOICE TEXT says what comes with the size, so the kitchen line reads «Alitas (6 piezas con agua, BBQ)»; the drink
    // select shows only for the 12 (`when`), the 6 and the 10 get water without a select. The prices are the FINAL ones (`exact: true`: shown as
    // typed, no +3.8% / .99 rule, like the drinks and the slice), so a «Precios» row, if one is ever added, holds the shown price: Código
    // al-alitas, Opción = the choice text. The three choice texts are, all at once, the keys of `prices`, the `when.is` of the drink, the sheet
    // «Opción» and the English names in i18n.js TFC_EN_VALUES: change them everywhere or nowhere. No sheet row is needed (no row = on sale).
    id: 'alitas',
    station: { es: 'Alitas', en: 'Wings' },
    tagline: { es: 'Alitas de pollo horneadas: 6, 10 o 12 piezas', en: 'Baked chicken wings: 6, 10 or 12 pieces' },
    color: 'red',
    sections: [
      {
        title: { es: 'Alitas horneadas', en: 'Baked wings' },
        note: { es: 'Con salsa BBQ o sin salsa. 6 y 10 piezas incluyen agua embotellada; 12 piezas, la bebida que quieras.', en: 'With BBQ sauce or plain. 6 and 10 pieces come with a bottled water; 12 pieces, with any drink you like.' },
        pickNote: { es: '6 y 10 piezas incluyen agua; 12 piezas, la bebida que quieras.', en: '6 and 10 pieces include water; 12 pieces, any drink you like.' },
        items: [
          { id: 'al-alitas', name: 'Alitas', orderable: true, exact: true,
            pickFrom: true, // order picker: «desde $7.99» on the right and the three sizes under the description (forms.js; three long prices ran under the «+» on a phone)
            desc: { es: 'Alitas de pollo horneadas, con salsa BBQ o sin salsa. 6 y 10 piezas con agua embotellada; 12 piezas con la bebida que quieras.',
              en: 'Baked chicken wings, with BBQ sauce or plain. 6 and 10 pieces with a bottled water; 12 pieces with the drink you like.' },
            options: [
              { key: 'piezas', label: { es: 'Piezas', en: 'Pieces' }, choices: ['6 piezas con agua', '10 piezas con agua', '12 piezas con bebida'] },
              { key: 'salsa', label: { es: 'Salsa', en: 'Sauce' }, choices: ['BBQ', 'Natural (sin salsa)'] },
              bebidaIncluida({ key: 'piezas', is: '12 piezas con bebida' }),
            ],
            priceBy: 'piezas', prices: { '6 piezas con agua': 7.99, '10 piezas con agua': 9.99, '12 piezas con bebida': 12.99 } },
        ],
      },
    ],
  },
  {
    // Owner, 2026-12-21: «Carnita is now available again» → Carnitas is back in tacos, burrito, quesadilla, nachos and Papas asadas (it was
    // out 2026-12-17 → 2026-12-21, commit 10fc09a). To take it out again: README, «Carnitas».
    id: 'mexicano',
    station: { es: 'Mexicano', en: 'Mexican' },
    tagline: { es: 'Tacos, burritos, quesadillas, nachos y más; el resto de la carta, muy pronto', en: 'Tacos, burritos, quesadillas, nachos and more; the rest of the menu, coming soon' },
    color: 'amber',
    sections: [
      {
        title: { es: 'Tacos', en: 'Tacos' },
        items: [
          // Owner, 2026-11-24: «3 tacos per order. Includes a side of nachos with melted cheese, drink of choice, guacamole, sour cream,
          // and pico de gallo». The price is the «Precios» row (tc-tacos). Owner, 2026-11-30: Carnitas replaces Cerdo, and the order
          // of 3 is $10.99 (base 10; the $8.99 price is gone). Owner, 2026-12-21: «I need to add the soft tacos also as an option for the
          // tacos» → «Tipo de taco»: Crujiente (hard shell, what was served) / Suave; same $10.99, same extras (owner's answers).
          withIncludes({ id: 'tc-tacos', name: 'Tacos',
            desc: { es: '3 tacos por orden (carne, carnitas o pollo; crujientes o suaves; salsa roja o verde). Incluye nachos con queso derretido, guacamole, sour cream, pico de gallo y bebida a tu elección.',
              en: '3 tacos per order (beef, carnitas or chicken; crunchy or soft; red or green salsa). Includes nachos with melted cheese, guacamole, sour cream, pico de gallo and a drink of your choice.' },
            price: 10, orderable: true,
            options: [
              { key: 'proteina', label: { es: 'Proteína', en: 'Protein' }, choices: ['Carne', 'Carnitas', 'Pollo'] },
              { key: 'tipo', label: { es: 'Tipo de taco', en: 'Taco type' }, choices: ['Crujiente', 'Suave'] },
              { key: 'salsa', label: { es: 'Salsa', en: 'Salsa' }, choices: ['Roja', 'Verde'] },
              bebidaIncluida(),
            ] }, [
            { es: 'Nachos con queso derretido', en: 'Nachos with melted cheese' },
            { es: 'Guacamole', en: 'Guacamole' },
            { es: 'Sour cream', en: 'Sour cream' },
            { es: 'Pico de gallo', en: 'Pico de gallo' },
          ]),
        ],
      },
      {
        title: { es: 'Burritos', en: 'Burritos' },
        items: [
          // Owner, 2026-12-07: «In the Mexican, the burritos are live» → $12.99 (base 12) with carne, carnitas or pollo (Carnitas, not Cerdo:
          // owner, 2026-11-30), and it comes with a drink (owner's answer the same day: «Includes a drink»). Its whole-item row in the
          // «Precios» tab (bu-burrito) is the switch: «Si» shows it, «No» hides it. One price for any protein, so no row per protein.
          { id: 'bu-burrito', name: 'Burrito',
            desc: { es: 'Burrito con la proteína que quieras: carne, carnitas o pollo. Incluye bebida a tu elección.',
              en: 'Burrito with the protein you want: beef, carnitas or chicken. Includes a drink of your choice.' },
            price: 12, orderable: true,
            options: [{ key: 'proteina', label: { es: 'Proteína', en: 'Protein' }, choices: ['Carne', 'Carnitas', 'Pollo'] }, bebidaIncluida()] },
        ],
      },
      {
        // Its own section (it shared «Burritos y quesadillas» until 2026-12-07) so that neither dish sits under a title that promises
        // the other while one of them is switched off: a section with nothing to show is skipped.
        // Owner, 2026-12-07 (a few minutes after the burrito): «The quesadillas are live too» → «Same as the burrito»: $12.99 (base 12)
        // with carne, carnitas or pollo, and it comes with a drink. Its whole-item row in the «Precios» tab (qs-quesadilla) is the switch.
        title: { es: 'Quesadillas', en: 'Quesadillas' },
        items: [
          { id: 'qs-quesadilla', name: 'Quesadilla',
            desc: { es: 'Quesadilla con la proteína que quieras: carne, carnitas o pollo. Incluye bebida a tu elección.',
              en: 'Quesadilla with the protein you want: beef, carnitas or chicken. Includes a drink of your choice.' },
            price: 12, orderable: true,
            options: [{ key: 'proteina', label: { es: 'Proteína', en: 'Protein' }, choices: ['Carne', 'Carnitas', 'Pollo'] }, bebidaIncluida()] },
        ],
      },
      {
        // «Nachos y papas asadas» (since 2026-12-07 «…y papa asada»; it was «Nachos, papas y burger» while the Mex Burger was switched off: the title promised
        // a burger nobody could order). The Mex Burger has its own section right below, for the same reason as Burritos / Quesadillas.
        title: { es: 'Nachos y papas asadas', en: 'Nachos & baked potatoes' },
        items: [
          // Owner, 2026-11-24: «All proteins are available. Includes Melted Cheese, Pico de Gallo, Guacamole, Sour Cream» → Carne, Pollo and
          // Carnitas (owner's pick; the old «Cerdo» choice is gone, Carnitas is the pork). Owner, 2026-11-30: lower prices, $10.99 (base 10;
          // was 12 = $12.99). «Regular» (no protein, $8.99, unchanged) stays hidden by its «No» row in the «Precios» tab. The key stays
          // 'estilo' so carts saved before keep their choice.
          withIncludes({ id: 'na-nachos', name: 'Nachos', orderable: true,
            desc: { es: 'Incluye queso derretido, pico de gallo, guacamole y sour cream.', en: 'Includes melted cheese, pico de gallo, guacamole and sour cream.' },
            options: [{ key: 'estilo', label: { es: 'Proteína', en: 'Protein' }, choices: ['Regular', 'Carne', 'Pollo', 'Carnitas'] }],
            priceBy: 'estilo', prices: { 'Regular': 8, 'Carne': 10, 'Pollo': 10, 'Carnitas': 10 } }, [
            { es: 'Queso derretido', en: 'Melted cheese' },
            { es: 'Pico de gallo', en: 'Pico de gallo' },
            { es: 'Guacamole', en: 'Guacamole' },
            { es: 'Sour cream', en: 'Sour cream' },
          ]),
          // Owner, 2026-11-30: Carnitas (not Cerdo), same price as the old Cerdo (base 10). The sheet's «lp-potato / Cerdo» row still
          // applies to Carnitas (prices.js OPT_ALIAS), so its «No» keeps the potato hidden; renaming that Opción to «Carnitas» is optional.
          // Owner, 2026-12-07: «I'm starting tomorrow with the Mexican baked potato» → «Papa asada mexicana» (was «Loaded Potato», hidden),
          // $10.99 with ANY protein (base 10; Carne was 11), drink included. It stays priced per protein on purpose: the «Precios» tab has
          // one row per protein (lp-potato / Carne, Cerdo = Carnitas, Pollo), so their «No» keep it hidden until the owner starts, and a
          // protein that runs out can be switched off alone. The home ad and the «Nuevo» tag: config.newDish.
          // Owner, 2026-12-17: «change from Papa Asadas Mexicanas to just Papas Asadas. The customer can choose what toppings they want»:
          // one protein + ANY of the nine toppings (once each, all in the price) → `build` (forms.js draws a checkbox per topping, an
          // «Extra» box per chosen topping at `extraTopping` and a «Proteína extra» box at `extraProtein`; TFC.addons adds them to the line;
          // both amounts are before IVU and shown exactly as written). No «Con todo / Quitar algo» any more: the customer ticks what they want.
          { id: 'lp-potato', name: 'Papas asadas', orderable: true,
            desc: { es: 'Papa asada con la proteína que quieras (carne, carnitas o pollo) y los toppings que tú escojas: queso derretido, mantequilla, pico de gallo, bacon, sour cream, queso fresco, guacamole, pepperoni o vegetales. Extra de lo que sea, $1.50 cada uno; proteína extra, $3.00. Incluye bebida a tu elección.',
              en: 'Baked potato with the protein you want (beef, carnitas or chicken) and the toppings you choose: melted cheese, butter, pico de gallo, bacon, sour cream, fresh cheese, guacamole, pepperoni or veggies. Extra of anything is $1.50 each; extra protein $3.00. Includes a drink of your choice.' },
            options: [{ key: 'proteina', label: { es: 'Proteína', en: 'Protein' }, choices: ['Carne', 'Carnitas', 'Pollo'] }, bebidaIncluida()],
            priceBy: 'proteina', prices: { 'Carne': 10, 'Carnitas': 10, 'Pollo': 10 },
            build: {
              toppings: [
                { es: 'Queso derretido', en: 'Melted cheese' },
                { es: 'Mantequilla', en: 'Butter' },
                { es: 'Pico de gallo', en: 'Pico de gallo' },
                { es: 'Bacon', en: 'Bacon' },
                { es: 'Sour cream', en: 'Sour cream' },
                { es: 'Queso fresco', en: 'Fresh cheese' },
                { es: 'Guacamole', en: 'Guacamole' },
                { es: 'Pepperoni', en: 'Pepperoni' },
                { es: 'Vegetales', en: 'Veggies' },
              ],
              extraTopping: 1.5,   // each extra portion of a topping already chosen
              extraProtein: 3,     // a second portion of the protein
            } },
        ],
      },
      {
        // Its own section (it sat under «Nachos, papas y burger» until 2026-12-07): hidden by its «No» row in the «Precios» tab, and a
        // section with nothing to show is skipped, so the title appears by itself the day the owner switches the burger on.
        title: { es: 'Burger', en: 'Burger' },
        items: [
          { id: 'mb-burger', name: 'Mex Burger', price: 12, orderable: true },
        ],
      },
      {
        title: { es: 'Para acompañar', en: 'On the side' },
        items: [
          // Owner, 2026-11-30: lower prices — guacamole $4.99 (base 4, was 6), pico de gallo $2.99 (base 2, was 3), Cielito Lindo $5.99 (base 5, was 6).
          { id: 'ap-guac', name: 'Guacamole', price: 4, orderable: true },
          { id: 'ap-pico', name: 'Pico de gallo', price: 2, orderable: true },
          // Added 2026-11-04. Its «Precios» row has «Precio base» blank, so this value applies until the owner types 5 there (the «Nuevo precio»
          // tag only counts prices typed in the sheet: config.priceDrop).
          { id: 'ap-cielito', name: 'Cielito Lindo con chips', price: 5, orderable: true },
        ],
      },
    ],
  },
  {
    id: 'ensaladas',
    station: { es: 'Ensaladas', en: 'Salads' },
    tagline: { es: 'Frescas, con o sin pollo', en: 'Fresh, with or without chicken' },
    color: 'green',
    sections: [
      {
        title: { es: 'Ensaladas', en: 'Salads' },
        items: [
          // Owner, 2026-11-30: lower prices — Caesar $8.99 / $11.99 (base 8 / 11, was 10 / 13), Chef Salad $10.99 / $12.99 (base 10 / 12, was 11 / 13).
          // Owner, 2026-12-16: «The Salads also include drink». Both, with or without chicken. Price unchanged.
          { id: 'en-caesar', name: 'Caesar', desc: { es: 'Sola o con pollo. Incluye bebida a tu elección.', en: 'Plain or with chicken. Includes a drink of your choice.' }, orderable: true,
            options: [{ key: 'pollo', label: { es: 'Pollo', en: 'Chicken' }, choices: ['Sin pollo', 'Con pollo'] }, bebidaIncluida()],
            priceBy: 'pollo', prices: { 'Sin pollo': 8, 'Con pollo': 11 } },
          { id: 'en-chef', name: 'Chef Salad', desc: { es: 'Sola o con pollo. Incluye bebida a tu elección.', en: 'Plain or with chicken. Includes a drink of your choice.' }, orderable: true,
            options: [{ key: 'pollo', label: { es: 'Pollo', en: 'Chicken' }, choices: ['Sin pollo', 'Con pollo'] }, bebidaIncluida()],
            priceBy: 'pollo', prices: { 'Sin pollo': 10, 'Con pollo': 12 } },
        ],
      },
    ],
  },
  {
    id: 'postres',
    station: { es: 'Postres', en: 'Desserts' },
    tagline: { es: 'Para cerrar con algo dulce', en: 'Something sweet to finish' },
    color: 'red',
    sections: [
      {
        title: { es: 'Postres', en: 'Desserts' },
        items: [
          TFC_FRUTAS,
          { id: 'po-flan', name: 'Flan de guava y queso', price: 6, orderable: true },
          { id: 'po-tres-leches', name: 'Tres leches', price: 5, orderable: true }, // owner, 2026-11-30: $5.99 (base 5, was 7); on sale since 2026-12-16 (out of comingSoon)
          { id: 'po-choco', name: 'Choco Fudge Cake', price: 6, orderable: true },      // owner, 2026-11-30: $6.99 (base 6, was 8)
          { id: 'po-carrot', name: 'Bizcocho de zanahoria', price: 6, orderable: true }, // added 2026-11-11 as «Carrot Cake» at $8.99 (base 8); owner, 2026-12-01: Spanish name (EN «Carrot Cake», i18n.js) and $6.99 (base 6), «Precios» row added
        ],
      },
    ],
  },
  {
    id: 'bebidas',
    station: { es: 'Bebidas', en: 'Drinks' },
    tagline: { es: 'Café, refrescos, jugos y agua', en: 'Coffee, sodas, juices and water' },
    color: 'cream',
    sections: [
      {
        title: { es: 'Bebidas', en: 'Drinks' },
        note: { es: 'Algunos platos ya incluyen bebida: se escoge en las opciones del plato. Aquí puedes añadir una adicional.', en: 'Some dishes already come with a drink, chosen in the dish\'s options. Add an extra one here.' },
        items: TFC_BEBIDAS,
      },
    ],
  },
];
