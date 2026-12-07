/**
 * @OnlyCurrentDoc
 *
 * Tu Food Court: relay de pedidos (Google Apps Script).
 * Recibe los formularios de delivery y catering del sitio, avisa a info@ y guarda cada pedido en la pestaña «Pedidos» de la
 * hoja privada donde vive este script. (La copia por email al cliente está apagada: SEND_CUSTOMER_COPY.)
 * El sitio lo usa junto con FormSubmit (config.js `formRelay`): si uno falla, el pedido sale por el otro, con la misma Referencia.
 *
 * Vive en la cuenta admin@tufoodcourtpr.com, dentro de la hoja «Pedidos — Tu Food Court» (Extensiones → Apps Script).
 * Esa hoja guarda datos personales: nunca se comparte con «cualquier persona con el enlace» ni se mezcla con la
 * hoja pública del menú. Este archivo es la copia de referencia; la que corre es la del proyecto de Apps Script.
 * Implementación: Aplicación web · Ejecutar como: yo · Quién tiene acceso: Cualquier persona. La URL termina en /exec.
 * Después de cambiar el código: Implementar → Gestionar implementaciones → editar → Nueva versión (la URL no cambia).
 *
 * This endpoint is public and Apps Script hides the caller's IP, so nothing in the request is trusted. The recipient
 * of the alert is fixed below. The customer confirmation goes to an address nobody verified, so it is fixed text
 * written here with only the validated reference in it: a caller can never choose what it says. Sending customer
 * text to strangers from this domain would turn the form into a spam and scam relay, whatever a filter tried to remove.
 */

const OWNER_EMAIL = 'info@tufoodcourtpr.com'; // fixed here on purpose: a request can never choose who receives the order
const SENDER_NAME = 'Tu Food Court';
const TIME_ZONE = 'America/Puerto_Rico';
const LOG_TAB = 'Pedidos';
const LOG_COLUMNS = ['Recibido', 'Referencia', 'Tipo', 'Nombre', 'Teléfono', 'Email', 'Fecha', 'Hora', 'Subtotal', 'Detalle', 'Aviso a info@', 'Copia al cliente'];
const COLUMN_FIELDS = ['Referencia', 'Tipo', 'Nombre', 'Teléfono', 'email', 'Fecha', 'Fecha del evento', 'Hora', 'Subtotal']; // everything else goes to «Detalle»

const VERSION = '2026-12-07b'; // shown by doGet and in every answer: tells which code is deployed
const SEND_CUSTOMER_COPY = false; // the page shows the confirmation number; a copy by email only if the owner asks for it
const REF_PATTERN = /^TFC-[DRC]-\d{6}-[A-HJ-NP-Z2-9]{4}(-A\d{1,2})?$/; // «-A1», «-A2»…: an addition to an order already sent
const VOLATILE_FIELDS = ['Reintento automático', 'Aviso']; // rows the page adds to a resend of the SAME order: not part of what makes it the same
const EMAIL_PATTERN = /^[^\s@,;:<>()"\\]+@[^\s@,;:<>()"'\\]+\.[^\s@,;:<>()"'\\.]{2,}$/; // one address only: «to» accepts comma lists
const MAX_REQUEST = 40000;   // characters of JSON
const MAX_FIELDS = 120;
const MAX_KEY = 60;
const MAX_VALUE = 1000;
const MAX_SUBJECT = 200;
const ORDERS_PER_10_MIN = 30;    // over this the relay answers «limit» and the page sends the order by FormSubmit
const COPIES_PER_EMAIL_HOUR = 6; // over these the order still arrives, only the customer confirmation is skipped
const COPIES_PER_HOUR = 60;
const RESERVED_QUOTA = 25;       // daily mail quota kept for info@: customer confirmations stop first
const DUPLICATE_SECONDS = 3600;  // the same order (same Referencia and content) inside this window is not sent twice
const WARNING_SECONDS = 21600;   // at most one warning of each kind to info@ in this time

// Open the /exec address in a browser to see which code is running: it must show this version.
function doGet() { return json_({ ok: true, v: VERSION }); }

function doPost(e) {
  try {
    return json_(handle_(e && e.postData ? e.postData.contents : ''));
  } catch (err) {
    console.error(err);
    return json_({ success: false, error: 'server' });
  }
}

function handle_(raw) {
  if (!raw || raw.length > MAX_REQUEST) return { success: false, error: 'invalid' };
  let data;
  try { data = JSON.parse(raw); } catch (e) { return { success: false, error: 'invalid' }; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { success: false, error: 'invalid' };

  const order = parseOrder_(data);
  if (!order) return { success: false, error: 'invalid' };
  // The hidden field that robots fill. An autofill can fill it for a real customer too, so the order is never dropped: it goes to
  // info@ with a row that says so (the limits below bound what a robot can send).
  if (data._honey) order.fields.push(['Posible robot', 'el campo oculto del formulario venía lleno (lo llenan los robots; a veces el autocompletar del teléfono)']);

  const claim = claim_(order);
  if (claim.status === 'duplicate') return { success: true, duplicate: true, ref: claim.ref, v: VERSION };
  if (claim.status === 'limit') warnOwnerOnce_('limit', `El relevo de Google llegó a su límite de ${ORDERS_PER_10_MIN} pedidos en 10 minutos. Mientras dure, los pedidos del sitio salen por FormSubmit. Si no es un día de mucho movimiento, puede ser un robot.`);
  if (claim.status !== 'ok') return { success: false, error: claim.status };

  try {
    notifyOwner_(order);
  } catch (err) {
    console.error(err);
    try { logOrder_(order, 'FALLÓ', 'no enviada'); } catch (e2) { console.error(e2); }
    try { CacheService.getScriptCache().remove(order.key); } catch (e2) { console.error(e2); }
    return { success: false, error: 'mail' };
  }
  // The order is in info@. From here on nothing may turn the answer into a failure (the page would send it again by FormSubmit).
  try { CacheService.getScriptCache().put(order.key, order.ref, DUPLICATE_SECONDS); } catch (err) { console.error(err); }
  try {
    logOrder_(order, 'enviado', sendCopy_(order, claim.copyAllowed));
  } catch (err) {
    console.error(err); // the owner must know, but this is not the customer's problem
    try { warnOwnerOnce_('log', 'Un pedido no se pudo guardar en la hoja «Pedidos». Los avisos por email siguen llegando, pero revisa la hoja y el script.'); } catch (e2) { console.error(e2); }
  }
  return { success: true, ref: order.ref, v: VERSION };
}

// ---------- request parsing: everything here came from the internet ----------
function text_(v, max) {
  return String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ').trim().slice(0, max);
}
function oneLine_(v, max) { return text_(v, max).replace(/\s+/g, ' ').trim(); }

function parseOrder_(data) {
  const ref = typeof data.Referencia === 'string' ? data.Referencia.trim() : '';
  if (!REF_PATTERN.test(ref)) return null;
  const fields = [];
  Object.keys(data).forEach((k) => {
    const v = data[k];
    if (k.charAt(0) === '_' || (typeof v !== 'string' && typeof v !== 'number')) return;
    const value = text_(v, MAX_VALUE);
    if (value) fields.push([oneLine_(k, MAX_KEY), value]);
  });
  if (fields.length > MAX_FIELDS) return null;
  const order = { ref, fields };
  if (!field_(order, 'Nombre') || !field_(order, 'Teléfono')) return null;
  const email = field_(order, 'email'); // the same value the alert and the sheet show
  order.email = EMAIL_PATTERN.test(email) ? email : '';
  order.lang = data.Idioma === 'en' ? 'en' : 'es';
  // The page keeps one Referencia for an order through its automatic retries and a reload, and a new order gets a new one:
  // same Referencia + same content = the same order (answered «duplicate», not sent twice). Same Referencia with other content
  // (the customer changed the cart after a failed send) is sent: the latest is what they want.
  order.key = 'order:' + digest_(JSON.stringify(fields.filter((f) => VOLATILE_FIELDS.indexOf(f[0]) < 0)));
  return order;
}
function field_(order, name) {
  const hit = order.fields.filter((f) => f[0] === name)[0];
  return hit ? hit[1] : '';
}
function digest_(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));
}

// ---------- duplicates and rate limits (one short lock, so two requests can't both pass) ----------
function bump_(cache, key, ttl) {
  const n = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(n), ttl);
  return n;
}
function claim_(order) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return { status: 'busy' };
  try {
    const cache = CacheService.getScriptCache();
    const seen = cache.get(order.key);
    if (seen === 'pending') return { status: 'busy' }; // the same order is being sent right now
    if (seen) return { status: 'duplicate', ref: seen };
    const now = Date.now();
    const window10 = 'rate:' + Math.floor(now / 600000);
    if (Number(cache.get(window10) || 0) >= ORDERS_PER_10_MIN) return { status: 'limit' };
    bump_(cache, window10, 900);
    cache.put(order.key, 'pending', 120);
    let copyAllowed = false;
    if (order.email) {
      const hour = Math.floor(now / 3600000);
      const mailbox = order.email.toLowerCase().replace(/\+[^@]*@/, '@'); // name+1@ and name+2@ are one inbox
      const perEmail = bump_(cache, 'copy:' + hour + ':' + digest_(mailbox), 3900);
      const perHour = bump_(cache, 'copies:' + hour, 3900);
      copyAllowed = perEmail <= COPIES_PER_EMAIL_HOUR && perHour <= COPIES_PER_HOUR;
    }
    return { status: 'ok', copyAllowed };
  } finally {
    lock.releaseLock();
  }
}

// ---------- mail ----------
function html_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
// Built here, not taken from the request, so a forged alert can't replace the whole subject line.
function subject_(order) {
  const name = oneLine_(field_(order, 'Nombre'), 40);
  const date = (field_(order, 'Fecha') || field_(order, 'Fecha del evento')).split(' ')[0];
  const kind = order.ref.charAt(4);
  const add = /-A\d{1,2}$/.test(order.ref);
  const subject = kind === 'C'
    ? `🍽️ Catering ${order.ref} — ${name} · ${field_(order, 'Personas')} pers. · ${date}`
    : add
    ? `➕ ADICIÓN a ${order.ref.replace(/-A\d{1,2}$/, '')}${kind === 'R' ? ' (recogido)' : ''} — ${name} · ${date} · ${field_(order, 'Hora')}`
    : `${kind === 'R' ? '🥡 Recogido' : '🛵 Delivery MMC'} ${order.ref} — ${name} · ${date} · ${field_(order, 'Hora')}`;
  return oneLine_(subject, MAX_SUBJECT);
}
function notifyOwner_(order) {
  const th = 'text-align:left;vertical-align:top;padding:6px 12px;border:1px solid #ddd;background:#f4f1ea;white-space:nowrap';
  const td = 'vertical-align:top;padding:6px 12px;border:1px solid #ddd;white-space:pre-wrap';
  const rows = order.fields.map((f) => `<tr><th style="${th}">${html_(f[0])}</th><td style="${td}">${html_(f[1])}</td></tr>`).join('');
  const message = {
    to: OWNER_EMAIL,
    subject: subject_(order),
    name: SENDER_NAME,
    body: order.fields.map((f) => f[0] + ': ' + f[1]).join('\n'),
    htmlBody: `<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px">${rows}</table>`,
  };
  if (order.email) message.replyTo = order.email; // answering the alert reaches the customer
  MailApp.sendEmail(message);
}
// Fixed text on purpose: see the note at the top of this file. The customer's summary is on the confirmation screen.
function customerCopy_(order) {
  const ref = order.ref;
  if (order.ref.charAt(4) === 'C') {
    return order.lang === 'en'
      ? { subject: `We received your catering request ${ref}`, body: `Thanks! We received your catering request ${ref}.\n\nWe'll contact you within 1 business day with the menu for your budget. If you have a question, just reply to this email.\n\nIf you didn't make this request, you can ignore this message.\n\nTu Food Court · Metro Medical Center` }
      : { subject: `Recibimos tu solicitud de catering ${ref}`, body: `¡Gracias! Recibimos tu solicitud de catering ${ref}.\n\nTe contactamos dentro de 1 día laborable con el menú para tu presupuesto. Si tienes alguna pregunta, responde a este email.\n\nSi no hiciste esta solicitud, puedes ignorar este mensaje.\n\nTu Food Court · Metro Medical Center` };
  }
  return order.lang === 'en'
    ? { subject: `Order confirmed: ${ref}`, body: `Thanks! Your order is confirmed. Your confirmation number: ${ref}.\n\nThere's nothing else you need to do; if anything changes, we'll call you. If you have a question, just reply to this email.\n\nIf you didn't place this order, you can ignore this message.\n\nTu Food Court · Metro Medical Center` }
    : { subject: `Pedido confirmado: ${ref}`, body: `¡Gracias! Tu pedido está confirmado. Tu número de confirmación: ${ref}.\n\nNo tienes que hacer nada más; si hay algún cambio, te llamamos. Si tienes alguna pregunta, responde a este email.\n\nSi no hiciste este pedido, puedes ignorar este mensaje.\n\nTu Food Court · Metro Medical Center` };
}
function sendCopy_(order, allowed) {
  if (!SEND_CUSTOMER_COPY) return 'apagada';
  if (!order.email) return 'omitida (sin email válido)';
  if (!allowed) return 'omitida (límite)';
  try {
    if (MailApp.getRemainingDailyQuota() <= RESERVED_QUOTA) {
      warnOwnerOnce_('quota', 'Queda poca cuota diaria de email de Google. Las confirmaciones a clientes se pausaron hasta mañana; los avisos a info@ siguen mientras quede cuota.');
      return 'omitida (cuota diaria)';
    }
    const copy = customerCopy_(order);
    MailApp.sendEmail({ to: order.email, subject: copy.subject, name: SENDER_NAME, body: copy.body, replyTo: OWNER_EMAIL });
    return 'enviada';
  } catch (err) {
    console.error(err);
    return 'falló';
  }
}
function warnOwnerOnce_(topic, text) {
  const cache = CacheService.getScriptCache();
  if (cache.get('warn:' + topic)) return;
  cache.put('warn:' + topic, '1', WARNING_SECONDS);
  try {
    MailApp.sendEmail({ to: OWNER_EMAIL, subject: 'Aviso de los pedidos en línea', name: SENDER_NAME, body: text });
  } catch (err) {
    console.error(err);
  }
}

// ---------- order log ----------
function logSheet_() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = book.getSheetByName(LOG_TAB) || book.insertSheet(LOG_TAB);
  if (sheet.getLastRow() === 0) sheet.appendRow(LOG_COLUMNS);
  return sheet;
}
// A customer's text must stay text: a cell starting with = + - @ would run as a formula in the owner's sheet.
function safeCell_(v) { return /^[=+\-@\t\r\n]/.test(v) ? "'" + v : v; }
function logOrder_(order, ownerStatus, copyStatus) {
  const detail = order.fields.filter((f) => COLUMN_FIELDS.indexOf(f[0]) < 0).map((f) => f[0] + ': ' + f[1]).join('\n');
  const row = [
    Utilities.formatDate(new Date(), TIME_ZONE, 'yyyy-MM-dd HH:mm'),
    order.ref,
    field_(order, 'Tipo'),
    field_(order, 'Nombre'),
    field_(order, 'Teléfono'),
    field_(order, 'email'),
    field_(order, 'Fecha') || field_(order, 'Fecha del evento'),
    field_(order, 'Hora'),
    field_(order, 'Subtotal'),
    detail,
    ownerStatus,
    copyStatus,
  ];
  logSheet_().appendRow(row.map(safeCell_));
}

// Run once from the editor: prepares the tab and asks Google for the permissions the web app needs.
function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  if (!book.getSheetByName(LOG_TAB)) book.getSheets()[0].setName(LOG_TAB);
  const sheet = logSheet_();
  const columns = LOG_COLUMNS.length;
  sheet.getRange(1, 1, 1, columns).setValues([LOG_COLUMNS]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, sheet.getMaxRows(), columns).setNumberFormat('@').setVerticalAlignment('top');
  sheet.getRange(2, 10, sheet.getMaxRows() - 1, 1).setWrap(true);
  sheet.setColumnWidth(1, 130);
  sheet.setColumnWidth(2, 170);
  sheet.setColumnWidth(10, 420);
  console.log('Cuota de email restante hoy: ' + MailApp.getRemainingDailyQuota());
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
