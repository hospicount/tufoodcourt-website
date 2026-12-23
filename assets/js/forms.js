// Tu Food Court — delivery + catering request forms.
// Submissions go to TFC_CONFIG.formEmail via FormSubmit's AJAX endpoint (no backend needed).
// Values sent to the owner stay in Spanish (kitchen language); the UI shows them translated when EN is active.
(function () {
  const C = window.TFC_CONFIG;
  const TFC = window.TFC;
  const esc = TFC.esc;
  const tr = TFC.tr;
  const L = (es, en) => (TFC.lang() === 'en' ? en : es);
  const locale = () => (TFC.lang() === 'en' ? 'en-US' : 'es-PR');
  const reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scrollOpts = (block) => ({ behavior: reduced ? 'auto' : 'smooth', block: block || 'center' });
  const isPhone = () => !matchMedia('(min-width: 760px)').matches;

  // ---------- helpers ----------
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
  function refCode(prefix) {
    const d = new Date();
    const ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const bytes = new Uint8Array(4);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes); else bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256); });
    const rnd = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
    return `TFC-${prefix}-${ymd}-${rnd}`;
  }
  function source() {
    try {
      const s = new URLSearchParams(location.search).get('src') || '';
      return /^[a-z0-9-]{1,20}$/i.test(s) ? s.toLowerCase() : 'web';
    } catch (e) { return 'web'; }
  }
  // "Today" and "now" are Puerto Rico's (config timeZone), whatever time zone the phone is set to.
  function prParts(at) {
    const p = {};
    new Intl.DateTimeFormat('en-US', { timeZone: C.timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(at || new Date()).forEach((x) => { p[x.type] = x.value; });
    return p;
  }
  function todayISO(offsetDays) {
    const p = prParts();
    return new Date(Date.UTC(+p.year, +p.month - 1, +p.day + (offsetDays || 0))).toISOString().slice(0, 10);
  }
  function parseISO(iso) { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, m - 1, d); }
  function fmtDay(iso, loc) { // «lunes 21 de diciembre» (no year), for the short notices about a date
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return iso || '';
    return parseISO(iso).toLocaleDateString(loc || locale(), { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function fmtDate(iso, loc) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return iso || '';
    return parseISO(iso).toLocaleDateString(loc || locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  }
  function fmtTime(hhmm, loc) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
    if (!m) return hhmm || '';
    return new Date(2000, 0, 1, +m[1], +m[2]).toLocaleTimeString(loc || locale(), { hour: 'numeric', minute: '2-digit' });
  }
  // Text that gets echoed into the customer's auto-reply: strip links and cap length so the relay can't be abused.
  function clean(s, max) { return String(s || '').replace(/https?:\/\/\S+|www\.\S+|\S+@\S+/gi, '').replace(/\s+/g, ' ').trim().slice(0, max); }
  function cleanName(s) { return clean(s, 40).replace(/[^\p{L}\p{M}' .-]/gu, '').trim() || L('hola', 'hello'); }

  // Phone numbers: accept what people really type or paste (extensions, "ext.", two numbers, en-dashes, the invisible
  // direction marks iOS adds when a number is copied from Contacts). Valid = 7 to 20 digits; the owner gets it cleaned.
  function cleanPhone(s) {
    return String(s || '').replace(/[​-‏‪-‮⁠-⁩﻿]/g, '').replace(/ /g, ' ').replace(/[‐-―−]/g, '-').replace(/\s+/g, ' ').trim();
  }
  function checkPhone(el) {
    const digits = cleanPhone(el.value).replace(/\D/g, '').length;
    el.setCustomValidity(!el.value.trim() || (digits >= 7 && digits <= 20) ? '' : L('Escribe un teléfono válido (ej. 787-000-0000).', 'Enter a valid phone number (e.g. 787-000-0000).'));
  }

  // The hidden field robots fill. An autofill can fill it for a real customer too, so the order is never dropped: it carries this row.
  const ROBOT_NOTE = 'el campo oculto del formulario venía lleno (lo llenan los robots; a veces el autocompletar del teléfono)';

  // A failed attempt keeps its Referencia: if the first try did reach the owner after all, the second email carries the same
  // code and is obviously the same order. Forgotten once an order goes through.
  const pendingRefs = {};
  function refFor(prefix) { return pendingRefs[prefix] || (pendingRefs[prefix] = refCode(prefix)); }
  function forgetRefs() { Object.keys(pendingRefs).forEach((k) => { delete pendingRefs[k]; }); }

  // The last delivery/pickup order sent from this phone: a hash of what was ordered (nothing personal), its Referencia, when, and
  // whether it reached the confirmation. The very same order again within the hour asks first; one whose send never reached the
  // confirmation (page reloaded or closed mid-send) goes again with the same Referencia, so two emails are obviously one order.
  const LAST_KEY = 'tfc-last-order';
  const LAST_MS = 60 * 60 * 1000;
  function hash(s) { let h = 5381; for (let i = 0; i < s.length; i += 1) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
  function lastOrder(sig) {
    try {
      const o = JSON.parse(localStorage.getItem(LAST_KEY) || 'null');
      const age = o ? Date.now() - o.t : -1;
      return o && o.sig === sig && typeof o.ref === 'string' && age >= 0 && age < LAST_MS ? o : null;
    } catch (e) { return null; }
  }
  function keepLast(o) { try { localStorage.setItem(LAST_KEY, JSON.stringify(o)); } catch (e) { /* storage unavailable */ } }

  // ---------- validation ----------
  function message(el) {
    const v = el.validity;
    if (v.customError) return el.validationMessage; // first: the «Quitar algo» checkboxes of a cart line carry their own text
    if (el.type === 'checkbox') return L('Requerido para continuar.', 'Required to continue.');
    if (v.valueMissing && el.dataset.gone && el.dataset.goneOut) return L(`Esa hora queda fuera del horario de lo que pediste (${el.dataset.goneOut}); elige otra.`, `That time is outside the hours for what you ordered (${el.dataset.goneOut}); please choose another.`);
    if (v.valueMissing && el.dataset.gone) return L('La hora que elegiste ya no está disponible; elige otra.', 'The time you chose is no longer available; please choose another.');
    if (v.valueMissing) return el.tagName === 'SELECT' ? L('Elige una opción.', 'Choose an option.') : L('Este campo es requerido.', 'This field is required.');
    if (v.typeMismatch && el.type === 'email') return L('Escribe un email válido.', 'Enter a valid email.');
    if (v.patternMismatch && el.type === 'tel') return L('Escribe un teléfono válido (ej. 787-000-0000).', 'Enter a valid phone number (e.g. 787-000-0000).');
    if (v.rangeUnderflow && el.type === 'date') return L(`Elige una fecha a partir del ${fmtDate(el.min)}.`, `Choose a date from ${fmtDate(el.min)} on.`);
    if (v.rangeOverflow && el.type === 'date') return L(`Puedes programar hasta el ${fmtDate(el.max)}.`, `You can schedule up to ${fmtDate(el.max)}.`);
    if (v.rangeUnderflow) return L(`El mínimo es ${el.min}.`, `The minimum is ${el.min}.`);
    if (v.rangeOverflow) return L(`El máximo es ${el.max}.`, `The maximum is ${el.max}.`);
    if (v.stepMismatch || v.badInput) return L('Escribe un número entero.', 'Enter a whole number.');
    return L('Revisa este campo.', 'Check this field.');
  }
  function validate(form) {
    let firstBad = null;
    const flagged = new Set(); // one message per radio/checkbox group or cart line
    form.querySelectorAll('.field-error[data-dyn]').forEach((e) => e.remove()); // keep the static cart/stations messages
    form.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
    form.querySelectorAll('[aria-describedby]').forEach((e) => e.removeAttribute('aria-describedby'));
    form.querySelectorAll('input[type=tel]').forEach(checkPhone);
    form.querySelectorAll('input, select, textarea').forEach((el) => {
      if (el.name === '_honey' || el.closest('[hidden]') || (form.classList.contains('is-addon') && el.closest('[data-addon-hide]'))) return; // add-on mode reuses the sent details
      if (!el.checkValidity()) {
        el.setAttribute('aria-invalid', 'true');
        const line = el.closest('.cart-line');
        const key = el.name + (line ? line.dataset.uid : '');
        el.setAttribute('aria-describedby', 'err-' + key); // every radio or select of the group points at the one message
        if (flagged.has(key)) return;
        flagged.add(key);
        const msg = document.createElement('p');
        msg.id = 'err-' + key;
        msg.className = 'field-error';
        msg.dataset.dyn = '1';
        msg.textContent = message(el);
        (el.closest('.cart-sin') || line || el.closest('.field') || el.closest('.check') || el.parentElement).appendChild(msg); // «Quitar algo»: under its boxes
        if (!firstBad) firstBad = el;
      }
    });
    if (firstBad) { firstBad.focus({ preventScroll: true }); firstBad.scrollIntoView(scrollOpts()); }
    return !firstBad;
  }

  // ---------- sending ----------
  // The customer ends on «¡Pedido confirmado!» with its number, and is never asked to send an order again (owner, 2026-12-01).
  // Before, a slow FormSubmit answer (24–40 s on bad days) or a phone that dropped the waiting request ended in «no pudimos
  // confirmar / NO se envió, intenta de nuevo», and one customer sent the same order five times although the first had arrived.
  //
  // Evidence, not guesses: the request is an XMLHttpRequest so the page knows when the order has fully LEFT the phone
  // (xhr.upload «load»: after the CORS preflight passed and the body was sent). Before that moment nothing was delivered.
  //  • FormSubmit says yes → confirmation (usually in a few seconds).
  //  • The order left the phone and CONFIRM_MS passed with no answer yet → confirmation too (slow is not failed); the request keeps
  //    going behind the confirmation panel, which says so (✓ when it lands) and holds the page's links for a moment. CONFIRM_MS is
  //    longer than Cloudflare takes to give up on an unreachable FormSubmit (its 522, ~19 s), which the page only sees as a failed
  //    connection (Cloudflare's error pages carry no CORS headers).
  //  • A failed connection BEFORE the order left the phone, or within CONFIRM_MS of the try, is retried on its own with the same
  //    Referencia and the row «Reintento automático» (MAX_SENDS tries in all). With no signal (navigator.onLine false) nothing is
  //    tried: it waits for the signal, up to OFFLINE_MS. A try whose order has not left the phone after UPLOAD_MS is abandoned.
  //  • The order left the phone and then the answer never came (connection lost after CONFIRM_MS, our 2-minute limit), or the answer
  //    is a 500/504/524 or a 200 that is not FormSubmit's JSON → it may well have arrived: NOT resent, counts as sent.
  //  • Only a sure «no» shows a message: FormSubmit's `success:false`, or nothing got through. It gives the phone and the number,
  //    never «intenta de nuevo». If it comes after the confirmation, the panel turns into that message.
  const CONFIRM_MS = 25000;        // the order left the phone this long ago with no answer → confirmation anyway
  const SLOW_MS = 5000;            // then the button says «no cierres esta página»
  const ATTEMPT_MS = 120000;       // one try may run this long
  const UPLOAD_MS = 60000;         // a try whose order has not left the phone by then is abandoned (and retried)
  const MAX_SENDS = 4;             // FormSubmit tries of one order when it is the only channel (1 + 3 automatic retries)
  const RETRY_WAITS = [1500, 3000, 5000];
  const RELAY_MS = 12000;          // the first try through our relay may take this long (it answers in 1–5 s)
  const RELAY_AGAIN_MS = 8000;     // asking it again (the answer is then a quick «duplicate», «busy» or a real one)
  const RELAY_SLOW_MS = 1000;      // a relay try that fails after this long may have been taken (see postRelay)
  const BUSY_WAIT_MS = 3500;       // the relay is handling this very order: ask again after this pause…
  const BUSY_ASKS = 4;             // …up to this many times before moving on
  const SWITCH_MS = 500;           // pause before trying the other channel
  const OFFLINE_MS = 4 * 60 * 1000; // how long to wait for a phone without signal
  const OFFLINE_POLL_MS = 5000;
  const LEAVE_MAX_MS = 15000;      // a link tapped while the order is still finishing waits at most this long

  // One try. Resolves with FormSubmit's answer; a failure carries `detail` (short and translated: shown in small print and in the
  // fallback email, so a customer's screenshot tells us what went wrong), `uploaded` (the order had left the phone) and its kind:
  // `final` (FormSubmit said no), `maybeSent` (it may have arrived: never resent), `offline` (no signal) or none (retried).
  // `track` is filled for the caller: upAt = when the order left the phone, hiddenAt = when the page first went to the background
  // during this try (a phone that switches apps cuts the connection then, but the page only hears of it when it comes back, so
  // the time after hiddenAt doesn't count as «FormSubmit was working on it»).
  function postOnce(payload, track, onUploaded) {
    return new Promise((resolve, reject) => {
      let uploaded = false, settled = false, answered = false;
      const xhr = new XMLHttpRequest();
      const onHide = () => { if (document.hidden && !track.hiddenAt) track.hiddenAt = Date.now(); };
      const onPageHide = () => { if (!track.hiddenAt) track.hiddenAt = Date.now(); };
      document.addEventListener('visibilitychange', onHide);
      window.addEventListener('pagehide', onPageHide);
      const finish = (fn, v) => {
        if (settled) return;
        settled = true;
        clearTimeout(upTimer);
        document.removeEventListener('visibilitychange', onHide);
        window.removeEventListener('pagehide', onPageHide);
        fn(v);
      };
      const err = (msg, detail) => { const e = new Error(msg); e.detail = detail; e.uploaded = uploaded; e.answered = answered; return e; };
      const lost = (timedOut) => { // no answer: a dropped or refused connection, our time limit, or a page closed under it
        const e = err(timedOut ? 'timeout' : 'network', timedOut ? L('el servicio tardó demasiado', 'the service took too long') : L('sin conexión con el servicio', 'no connection to the service'));
        if (uploaded && visibleOut(track) >= CONFIRM_MS) e.maybeSent = true; // out of the phone and in FormSubmit's hands for a while: the same rule as the confirmation
        else if (navigator.onLine === false) e.offline = true;
        finish(reject, e);
      };
      xhr.open('POST', 'https://formsubmit.co/ajax/' + encodeURIComponent(C.formEmail));
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.timeout = ATTEMPT_MS;
      const out = () => { if (uploaded) return; uploaded = true; track.upAt = Date.now(); if (onUploaded) onUploaded(); };
      xhr.upload.onload = out;
      xhr.upload.onprogress = (e) => { if (e && e.lengthComputable && e.total > 0 && e.loaded >= e.total) out(); };
      xhr.onload = () => {
        answered = true;
        let data = {};
        try { data = JSON.parse(xhr.responseText || 'null') || {}; } catch (e) { data = {}; } // a non-JSON answer (bot-check page, empty body)
        if (String(data.success) === 'false') {
          const e = err(data.message || 'rejected', L('rechazado por el servicio', 'rejected by the service') + (data.message ? ': ' + String(data.message).slice(0, 80) : ''));
          e.final = true;
          return finish(reject, e);
        }
        if (xhr.status < 200 || xhr.status >= 300) {
          const e = err('HTTP ' + xhr.status, 'HTTP ' + xhr.status);
          if ([500, 504, 524].includes(xhr.status)) e.maybeSent = true; // FormSubmit (or the proxy waiting for it) may still have sent it
          return finish(reject, e);
        }
        if (String(data.success) !== 'true') { const e = err('unexpected answer', L('respuesta inesperada del servicio', 'unexpected answer from the service')); e.maybeSent = true; return finish(reject, e); }
        finish(resolve, data);
      };
      xhr.onerror = () => lost(false);
      xhr.onabort = () => lost(false);
      xhr.ontimeout = () => lost(true);
      const upTimer = setTimeout(() => { if (!uploaded) xhr.abort(); }, UPLOAD_MS); // still not out (a hung preflight): give up on this try
      try { xhr.send(JSON.stringify(payload)); } catch (e) { lost(false); }
    });
  }
  // How long a try's order has been out of the phone with the page in the foreground (0 if it has not left yet).
  const visibleOut = (track) => (track && track.upAt ? (track.hiddenAt && track.hiddenAt > track.upAt ? track.hiddenAt : Date.now()) - track.upAt : 0);
  const offlineErr = () => { const e = new Error('offline'); e.offline = true; e.detail = L('el teléfono no tiene señal', 'the phone has no signal'); return e; };
  // One try through our own relay (config.formRelay: the Google Apps Script of tools/pedidos-relay.gs). The request is a «simple»
  // one on purpose (text/plain, no upload listeners): the browser then sends no preflight, which Apps Script cannot answer. So there
  // is no «it left the phone» evidence here; instead the relay never takes the same order twice (same Referencia and content →
  // {success:true, duplicate:true}), which makes trying it again always safe.
  // A failure carries `detail` and its kind: `no` (the relay answered and did not take it: the other channel's turn), `busy` (it is
  // handling this very order right now: ask again), `unknown` (no answer after RELAY_SLOW_MS: the script runs during the first
  // hop and answers on a second one, so it may well have taken it), `offline`, or none (it failed at once: it never got there).
  function postRelay(payload, timeoutMs) {
    return new Promise((resolve, reject) => {
      const t0 = Date.now();
      let settled = false;
      const xhr = new XMLHttpRequest();
      const finish = (fn, v) => { if (settled) return; settled = true; fn(v); };
      const err = (msg, detail) => { const e = new Error(msg); e.detail = detail; e.relay = true; return e; };
      const lost = (timedOut) => {
        const e = err(timedOut ? 'timeout' : 'network', timedOut ? L('el servicio tardó demasiado', 'the service took too long') : L('sin conexión con el servicio', 'no connection to the service'));
        if (timedOut || Date.now() - t0 >= RELAY_SLOW_MS) e.unknown = true;
        else if (navigator.onLine === false) e.offline = true;
        finish(reject, e);
      };
      xhr.open('POST', C.formRelay);
      xhr.setRequestHeader('Content-Type', 'text/plain;charset=utf-8');
      xhr.timeout = timeoutMs;
      xhr.onload = () => {
        let data = null;
        try { data = JSON.parse(xhr.responseText || 'null'); } catch (e) { data = null; } // an HTML error page of Google's: the script did not run
        if (xhr.status >= 200 && xhr.status < 300 && data && data.success === true) return finish(resolve, data);
        const why = data && typeof data.error === 'string' ? data.error.slice(0, 40) : 'HTTP ' + xhr.status;
        const e = err('relay: ' + why, why);
        if (why === 'busy') e.busy = true; else e.no = true;
        finish(reject, e);
      };
      xhr.onerror = () => lost(false);
      xhr.onabort = () => lost(false);
      xhr.ontimeout = () => lost(true);
      try { xhr.send(JSON.stringify(payload)); } catch (e) { lost(false); }
    });
  }
  // Sends until the order is in or there is a sure «no», through two independent channels when config.formRelay is set: our relay
  // first (twice: asking it again is always safe), then FormSubmit, and back, so one service being down (FormSubmit's 521 on
  // 2026-12-07) no longer stops an order. A channel that answers «no» is not asked again. Without a relay: FormSubmit, MAX_SENDS tries.
  // hooks.attempt(track) = a try is leaving (see postOnce for `track`); hooks.uploaded() = its order left the phone (FormSubmit
  // tries only); hooks.wait(err) = it did not get through and another try comes soon (or the phone has no signal).
  // Resolves {ok} (a channel said yes), {maybe: err} (it may well have arrived: counts as sent) or {fail: err} (nothing got through;
  // err.final when every channel that was tried refused it, err.uncertain when some try may have arrived after all, err.detail
  // names what each channel last said).
  function deliver(payload, hooks) {
    return new Promise((resolve) => {
      const t0 = Date.now();
      const two = !!C.formRelay;
      const order = two ? ['relay', 'relay', 'fs', 'relay', 'fs', 'fs'] : Array(MAX_SENDS).fill('fs');
      const closed = { relay: false, fs: false }; // that channel answered «no»
      const last = { relay: null, fs: null };
      let sends = 0, step = 0, wake = null, anyOut = false, relayUnknown = false, relayTries = 0, busyAsks = 0;
      const kick = () => { if (wake) wake(); };
      window.addEventListener('online', kick); // the signal is back: try now instead of waiting out the pause
      // Whatever the ending («no signal» included): if some try may have arrived, the failure says so (never «no salió» + email).
      const end = (r) => { window.removeEventListener('online', kick); if (r.fail && (anyOut || relayUnknown)) r.fail.uncertain = true; resolve(r); };
      const pause = (ms) => new Promise((r) => { wake = r; setTimeout(r, ms); }).then(() => { wake = null; });
      const next = () => { while (step < order.length && closed[order[step]]) step += 1; return order[step]; };
      const failed = (err) => {
        if (err.offline || navigator.onLine === false) return offlineErr();
        const e = new Error(err.message);
        e.detail = two ? [last.relay && 'Google: ' + last.relay.detail, last.fs && 'FormSubmit: ' + last.fs.detail].filter(Boolean).join(' · ') : err.detail;
        if (!(anyOut || relayUnknown) && [last.relay, last.fs].every((x) => !x || x.no || x.final)) e.final = true;
        return e;
      };
      (async () => {
        for (;;) {
          if (navigator.onLine === false) { // no signal: nothing can leave, so don't spend a try on it
            if (Date.now() - t0 >= OFFLINE_MS) return end({ fail: offlineErr() });
            hooks.wait(offlineErr());
            await pause(OFFLINE_POLL_MS);
            continue;
          }
          const ch = next();
          step += 1;
          let body = sends ? { ...payload, 'Reintento automático': `intento ${sends + 1} del mismo pedido (falló la conexión): si te llega más de una vez con la misma Referencia, es el mismo pedido` } : payload;
          // An order that goes out by FormSubmit because our relay failed says so, so a relay that stopped working does not go unnoticed.
          if (ch === 'fs' && last.relay) body = { ...body, 'Relevo de Google': `no respondió bien (${last.relay.detail}); este pedido salió por FormSubmit` };
          sends += 1;
          const track = { upAt: 0, hiddenAt: 0 };
          hooks.attempt(track);
          try {
            if (ch === 'relay') { relayTries += 1; await postRelay(body, relayTries === 1 ? RELAY_MS : RELAY_AGAIN_MS); } else await postOnce(body, track, hooks.uploaded);
            return end({ ok: true });
          } catch (err) {
            last[ch] = err;
            if (ch === 'fs') {
              if (err.uploaded && !err.answered) anyOut = true; // it left the phone and no answer came back: it may have arrived
              if (err.maybeSent) return end({ maybe: err });
              if (err.final) closed.fs = true;
            } else {
              if (err.unknown || err.busy) relayUnknown = true; // it may have it: a later answer from the relay settles it
              else if (err.no) { relayUnknown = false; closed.relay = true; } // it would have said «duplicate» if it had it
            }
            if (err.busy && busyAsks < BUSY_ASKS) { // it is mailing this very order: wait and ask again (the answer will be «duplicate»), without using up a try
              busyAsks += 1; step -= 1;
              hooks.wait(err);
              await pause(BUSY_WAIT_MS);
              continue;
            }
            const to = next();
            if (!to) return end({ fail: failed(err) });
            hooks.wait(err);
            if (err.offline) continue; // the loop waits for the signal
            await pause(to !== ch ? SWITCH_MS : RETRY_WAITS[Math.min(sends - 1, RETRY_WAITS.length - 1)]); // the other service needs no back-off
          }
        }
      })();
    });
  }

  function showDone(form, ref, summaryHtml) {
    const done = document.querySelector('[data-form-done]');
    form.hidden = true;
    done.hidden = false;
    done.classList.remove('is-late');
    done.querySelectorAll('[data-late]').forEach((p) => p.remove());
    done.querySelector('[data-ref]').textContent = ref;
    const s = done.querySelector('[data-summary]');
    if (s) s.innerHTML = summaryHtml || '';
    done.querySelectorAll('[data-keep-src]').forEach((a) => { a.href = a.getAttribute('href').split('?')[0] + location.search; });
    done.scrollIntoView(scrollOpts('start'));
    done.focus({ preventScroll: true }); // a plain focus() re-centres the panel and hides the check mark under the header
  }
  // Words for one send: «tu pedido / tu adición / tu solicitud», its pronoun and where it goes.
  function words(built) {
    const fem = !!(built && (built.addon || built.what === 'solicitud'));
    return {
      what: built && built.addon ? L('adición', 'addition') : built && built.what === 'solicitud' ? L('solicitud', 'request') : L('pedido', 'order'),
      lo: fem ? 'la' : 'lo',
      to: built && built.what === 'solicitud' ? L('a nuestro equipo', 'our team') : L('a la cocina', 'the kitchen'),
    };
  }
  // The messages of a send that did not end on the confirmation screen (see deliver). `kind`: 'wait' (still trying on its own),
  // 'sending' (trying again after a 'wait'), 'late' (a sure «no» after the confirmation was on screen) or nothing (a sure «no»).
  // Never «intenta de nuevo»: one-tap buttons that open the customer's own WhatsApp, text messages or email with the order already
  // written, then the phone and the number. Email only when the order surely did not arrive (it would look like a second order).
  function problemHtml(built, err, kind) {
    const detail = err && err.detail;
    const { what, lo, to } = words(built);
    const ref = built && built.payload ? esc(built.payload.Referencia) : '';
    const tel = C.phone ? `<a href="tel:${esc(C.phone.replace(/[^+\d]/g, ''))}">${esc(C.phone)}</a>` : '';
    const call = tel ? L(`Llámanos al ${tel}`, `Call us at ${tel}`) : L('Llámanos', 'Call us');
    const num = ref ? L(` con el número ${ref}`, ` with the number ${ref}`) : '';
    const note = detail ? `<br><small>${L('Detalle técnico', 'Technical detail')}: ${esc(detail)}</small>` : '';
    if (kind === 'sending') return L(`<strong>Enviando otra vez…</strong> no cierres esta página.`, `<strong>Sending again…</strong> keep this page open.`);
    if (kind === 'wait') {
      return err && err.offline
        ? L(`<strong>Tu teléfono no tiene señal.</strong> Tu ${what} sale automáticamente en cuanto vuelva: no cierres esta página. ¿Prisa? ${call}${num}.`,
            `<strong>Your phone has no signal.</strong> Your ${what} goes out automatically as soon as it's back: keep this page open. In a hurry? ${call}${num}.`)
        : L(`<strong>No logramos conectar con el sistema de pedidos.</strong> Seguimos intentando automáticamente: no cierres esta página. ¿Prisa? ${call}${num}.`,
            `<strong>We can't reach the ordering system.</strong> We keep trying automatically: keep this page open. In a hurry? ${call}${num}.`);
    }
    if (!built || !built.payload) { // the page itself failed before sending anything
      return L(`<strong>No pudimos preparar tu ${what} en la página.</strong> ${call} y ${lo} tomamos por teléfono.${note}`,
        `<strong>We couldn't prepare your ${what} on the page.</strong> ${call} and we'll take it by phone.${note}`);
    }
    const body = built.plain + (detail ? `\n\n[${L('Error al enviar desde la página', 'Error sending from the page')}: ${detail}]` : '');
    const mail = `mailto:${esc(C.email)}?subject=${encodeURIComponent(built.payload._subject)}&amp;body=${encodeURIComponent(body)}`;
    // The customer can still send the order with their own apps, pre-written (owner, 2026-12-07: 787-449-1530 takes WhatsApp and
    // text messages). App links (whatsapp://, sms:, mailto:): nothing goes anywhere until the customer presses send in that app.
    // The message is in Spanish whatever the page language: the kitchen reads it.
    const fem = !!(built.addon || built.what === 'solicitud');
    const whatEs = built.addon ? 'adición' : built.what === 'solicitud' ? 'solicitud' : 'pedido';
    const digits = String(C.phone || '').replace(/\D/g, '');
    const intl = digits.length === 10 ? '1' + digits : digits; // Puerto Rico numbers: +1
    const alt = (check, offline) => {
      const text = encodeURIComponent(`${check ? `Hola, quiero confirmar si llegó mi ${whatEs} ${built.payload.Referencia} de la página:` : `Hola, la página no pudo enviar mi ${whatEs}. Aquí va:`}\n\n${built.payload._subject}\n${body}`);
      const b = (href, label, cls) => `<a class="btn btn-sm ${cls}" href="${href}">${label}</a>`;
      const wa = C.orderByWhatsApp && intl ? b(`whatsapp://send?phone=${intl}&amp;text=${text}`, 'WhatsApp', 'btn-green') : '';
      const sms = C.orderBySms && intl ? b(`sms:+${intl}?&amp;body=${text}`, L('Mensaje de texto', 'Text message'), 'btn-green') : '';
      const em = check ? '' : b(mail, 'Email', 'btn-amber'); // not when it may have arrived: an email would look like a second order
      return `<span class="alt-send">${offline ? sms + wa + em : wa + sms + em}</span>`;
    };
    const callOr = (tail) => (tel ? L(`O llámanos al ${tel}${num}${tail[0]}.`, `Or call us at ${tel}${num}${tail[1]}.`) : '');
    const take = [` y ${lo} tomamos por teléfono`, ` and we'll take it by phone`];
    const tap = L(`Envíanos${lo} con un toque, ya va escrit${fem ? 'a' : 'o'} con todo:`, 'Send it with one tap, it is already written with everything:');
    if (err && err.uncertain) { // some try had left the phone: it may have arrived after all, so no email copy
      const ask = L(`Pregúntanos con un toque (lleva tu número):`, 'Ask us with one tap (it carries your number):');
      const check = [` y ${lo} revisamos`, ` and we'll check it`];
      return kind === 'late'
        ? L(`<strong>No pudimos confirmar que tu ${what} ${ref} llegó ${to}.</strong> ${ask}${alt(true)}${callOr(check)}${note}`,
            `<strong>We couldn't confirm that your ${what} ${ref} reached ${to}.</strong> ${ask}${alt(true)}${callOr(check)}${note}`)
        : L(`<strong>No pudimos confirmar que tu ${what} llegó ${to}.</strong> ${ask}${alt(true)}${callOr(check)}${note}`,
            `<strong>We couldn't confirm that your ${what} reached ${to}.</strong> ${ask}${alt(true)}${callOr(check)}${note}`);
    }
    const off = !!(err && err.offline);
    const how = off
      ? L(`Envíanos${lo} por mensaje de texto (funciona sin internet) o, cuando tengas señal, por WhatsApp o email; ya va escrit${fem ? 'a' : 'o'} con todo:`,
          'Send it by text message (works without internet) or, once you have signal, by WhatsApp or email; it is already written with everything:')
      : tap;
    if (kind === 'late') {
      return L(`<strong>Tu ${what} ${ref} no llegó ${to}:</strong> al final el sistema de pedidos no ${lo} recibió. ${how}${alt(false, off)}${callOr(take)}${note}`,
        `<strong>Your ${what} ${ref} did not reach ${to}:</strong> in the end the ordering system did not get it. ${how}${alt(false, off)}${callOr(take)}${note}`);
    }
    if (err && err.final) {
      return L(`<strong>El sistema de pedidos no aceptó tu ${what}.</strong> ${tap}${alt(false)}${callOr(take)}${note}`,
        `<strong>The ordering system did not accept your ${what}.</strong> ${tap}${alt(false)}${callOr(take)}${note}`);
    }
    return off
      ? L(`<strong>Tu ${what} no salió: tu teléfono no tiene señal.</strong> ${how}${alt(false, true)}${callOr(take)}${note}`,
          `<strong>Your ${what} did not go out: your phone has no signal.</strong> ${how}${alt(false, true)}${callOr(take)}${note}`)
      : L(`<strong>Tu ${what} no salió: no logramos conectar con el sistema de pedidos.</strong> ${tap}${alt(false)}${callOr(take)}${note}`,
          `<strong>Your ${what} did not go out: we couldn't reach the ordering system.</strong> ${tap}${alt(false)}${callOr(take)}${note}`);
  }
  function showProblem(form, built, err, kind, quiet) {
    const box = form.querySelector('[data-form-error]');
    box.classList.remove('is-info');
    box.hidden = false;
    box.innerHTML = problemHtml(built, err, kind);
    if (quiet) return; // an update of the «still trying» message: don't yank the page around
    box.scrollIntoView(scrollOpts());
    box.focus();
  }

  function fields(form) {
    const o = {};
    new FormData(form).forEach((v, k) => {
      if (k.startsWith('cart-')) return;
      o[k] = o[k] ? o[k] + ', ' + v : v;
    });
    if (o.telefono) o.telefono = cleanPhone(o.telefono);
    return o;
  }

  function wireSubmit(form, build) {
    // A message stays on screen only while its field is still wrong: as soon as the customer fixes it, it goes away.
    // (Radio groups and cart lines share one message, see validate(); date/time errors are re-evaluated by their own handlers first.)
    function clearFixed(e) {
      const el = e.target;
      if (!el || !el.matches || !el.matches('input, select, textarea') || !el.hasAttribute('aria-invalid')) return;
      if (el.type === 'tel') checkPhone(el);
      const line = el.closest('.cart-line');
      const id = 'err-' + el.name + (line ? line.dataset.uid : '');
      const peers = [...form.querySelectorAll('[aria-invalid][aria-describedby]')].filter((p) => p.getAttribute('aria-describedby') === id);
      if (!peers.every((p) => p.checkValidity())) return;
      peers.forEach((p) => { p.removeAttribute('aria-invalid'); p.removeAttribute('aria-describedby'); });
      const msg = document.getElementById(id);
      if (msg && msg.dataset.dyn) msg.remove();
    }
    form.addEventListener('input', clearFixed);
    form.addEventListener('change', clearFixed);

    // The send still finishing behind the confirmation panel (confirmed after CONFIRM_MS with its order already out of the phone).
    // While there is one, the panel says so instead of «no tienes que hacer nada más», «Añadir algo» waits, a tapped link on the
    // page waits for it (at most LEAVE_MAX_MS) and closing the tab asks first where the browser allows it.
    const done = document.querySelector('[data-form-done]');
    let behind = null, leaveTo = '', leaveTimer = null, landed = null;
    const status = document.createElement('p');
    status.className = 'send-status';
    status.setAttribute('role', 'status');
    status.hidden = true;
    done.querySelector('[data-ref]').after(status);
    const lates = []; // {built, err}: re-rendered on a language toggle
    const holdUnload = (e) => { e.preventDefault(); e.returnValue = ''; };
    function renderStatus() {
      if (behind) {
        const { what, to } = words(behind);
        status.hidden = false;
        status.textContent = leaveTo ? L(`Un momento: terminando de enviar tu ${what} ${to}…`, `One moment: finishing sending your ${what} to ${to}…`)
          : L(`Terminando de enviar tu ${what} ${to}… no cierres esta página.`, `Finishing sending your ${what} to ${to}… keep this page open.`);
      } else if (landed) { status.hidden = false; status.textContent = L(`✓ Ya llegó ${words(landed).to}.`, `✓ It reached ${words(landed).to}.`); } else status.hidden = true;
    }
    function go() {
      clearTimeout(leaveTimer);
      const to = leaveTo;
      leaveTo = '';
      renderStatus();
      if (!to) return;
      window.removeEventListener('beforeunload', holdUnload); // the customer chose to leave and already waited: no «Leave site?» on top
      location.href = to;
    }
    function setBehind(b) {
      behind = b;
      done.classList.toggle('is-sending', !!b);
      if (b) window.addEventListener('beforeunload', holdUnload); else window.removeEventListener('beforeunload', holdUnload);
      renderStatus();
    }
    document.addEventListener('click', (e) => { // any link on the page (header, footer, the panel's buttons) while it is still finishing
      if (!behind || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // a new tab doesn't leave this page
      const a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.target === '_blank' || /^(tel|mailto|#)/i.test(a.getAttribute('href')) || a.origin !== location.origin) return;
      e.preventDefault();
      leaveTo = a.href;
      renderStatus();
      status.scrollIntoView(scrollOpts());
      clearTimeout(leaveTimer);
      leaveTimer = setTimeout(go, LEAVE_MAX_MS); // its order is already out of the phone: don't keep the customer waiting long
    }, true);
    let busy = null; // while sending: () => the button's text now (re-rendered if the language changes mid-send)
    let waitNote = null; // the «still trying» note on screen: [built, err, kind]
    const btnEl = form.querySelector('[type=submit]');
    // Put the button's own label back, translated: the language may have changed while it said «Enviando…».
    function relabel(label) {
      btnEl.innerHTML = label;
      const en = window.TFC_EN || {};
      [btnEl, ...btnEl.querySelectorAll('[data-i18n]')].forEach((x) => {
        if (x.dataset.i18n && x.dataset.es !== undefined) x.innerHTML = TFC.lang() === 'en' && en[x.dataset.i18n] !== undefined ? en[x.dataset.i18n] : x.dataset.es;
      });
    }
    document.addEventListener('tfc:lang', () => {
      if (busy) btnEl.textContent = busy();
      if (waitNote && !form.querySelector('[data-form-error]').hidden) showProblem(form, waitNote[0], waitNote[1], waitNote[2], true);
      renderStatus();
      done.querySelectorAll('[data-late]').forEach((p, i) => { if (lates[i]) p.innerHTML = problemHtml(lates[i].built, lates[i].err, 'late'); });
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('[type=submit]');
      if (btn.disabled) return; // a send is already on its way (Enter in a field still submits a form whose button is disabled)
      const box = form.querySelector('[data-form-error]');
      box.hidden = true;
      box.classList.remove('is-info');
      const okFields = validate(form);
      const okExtra = build.check ? build.check(okFields) : true;
      if (!okFields || !okExtra) return;
      let built;
      try { built = build.payload(); } catch (err) {
        showProblem(form, { what: build.what, addon: form.classList.contains('is-addon') }, { detail: L('no se pudo preparar el pedido', 'the order could not be prepared') });
        return;
      }
      built.what = build.what;
      // While it is sending, the form is frozen: a dish added now would silently not be part of what was sent.
      const lock = (on) => {
        btn.disabled = on;
        form.querySelectorAll('fieldset').forEach((f) => { f.disabled = on; });
        form.querySelectorAll('[data-addon-cancel]').forEach((b) => { b.disabled = on; });
      };
      const label = btn.innerHTML;
      const say = (f) => { busy = f; btn.textContent = f(); };
      const unlock = () => { busy = null; waitNote = null; lock(false); relabel(label); };
      lock(true);
      landed = null;
      renderStatus(); // no «✓ Ya llegó» of the previous send on this one's confirmation
      const t0 = Date.now();
      let confirmed = false, timer = null, waitShown = false, lastErr = null, waiting = false, out = false, cur = null;
      const sending = () => (Date.now() - t0 >= SLOW_MS ? L('Enviando… no cierres esta página', 'Sending… keep this page open') : L('Enviando…', 'Sending…'));
      say(sending);
      const slowTimer = setTimeout(() => { if (!confirmed && !waiting) say(sending); }, SLOW_MS);
      const showWait = () => { if (confirmed || !waiting || !lastErr) return; waitNote = [built, lastErr, 'wait']; showProblem(form, built, lastErr, 'wait', waitShown); waitShown = true; };
      const noteTimer = setTimeout(showWait, CONFIRM_MS); // a try already failed and it is still waiting: say why it takes long
      const confirmOrder = () => { // outside any try: a hiccup while tidying up must never turn a sent order into an error message
        if (confirmed) return;
        confirmed = true;
        clearTimeout(timer); clearTimeout(slowTimer); clearTimeout(noteTimer);
        unlock();
        try { if (build.after) build.after(built); } catch (err) { /* storage unavailable */ }
        forgetRefs();
        showDone(form, built.payload.Referencia, built.summaryHtml);
        done.classList.toggle('is-addon', !!built.addon);
      };
      // The order has been out of the phone for CONFIRM_MS (page in the foreground) with no answer yet: confirm, and let it finish
      // behind the panel. Same clock and rule as postOnce's «may have arrived», so the two never disagree. If the page went to the
      // background meanwhile, wait for the real outcome instead (the connection may have been cut while it was away).
      const confirmIfOut = () => {
        if (confirmed || !out || !cur) return;
        if (cur.hiddenAt && cur.hiddenAt > cur.upAt) return;
        const left = CONFIRM_MS - visibleOut(cur);
        if (left > 0) { timer = setTimeout(confirmIfOut, left + 5); return; }
        confirmOrder();
        setBehind(built);
      };
      const r = await deliver(built.payload, {
        attempt(track) {
          waiting = false; out = false; cur = track;
          clearTimeout(timer);
          if (confirmed) return;
          say(sending);
          if (waitShown) { waitNote = [built, null, 'sending']; showProblem(form, built, null, 'sending', true); } // the «no señal / no logramos conectar» note is old news now
        },
        uploaded() { out = true; clearTimeout(timer); timer = setTimeout(confirmIfOut, CONFIRM_MS); },
        wait(err) {
          waiting = true; out = false;
          clearTimeout(timer);
          lastErr = err;
          if (confirmed) return;
          say(() => (err.offline ? L('Sin señal… esperando para enviar', 'No signal… waiting to send') : L('Reconectando…', 'Reconnecting…')));
          if (err.offline || Date.now() - t0 >= CONFIRM_MS) showWait(); // no signal is certain: say it at once
        },
      });
      clearTimeout(timer); clearTimeout(slowTimer); clearTimeout(noteTimer);
      const wasBehind = behind === built;
      if (wasBehind) setBehind(null);
      if (r.ok || r.maybe) {
        try { if (build.delivered) build.delivered(built); } catch (err) { /* storage unavailable */ }
        if (!confirmed) confirmOrder();
        if (wasBehind && r.ok) { landed = built; renderStatus(); }
        if (leaveTo) go();
        return;
      }
      if (confirmed) { // a sure «no» after the confirmation was on screen: the panel becomes that message
        clearTimeout(leaveTimer); leaveTo = '';
        renderStatus();
        done.classList.add('is-late');
        const p = document.createElement('p');
        p.className = 'form-error';
        p.dataset.late = '';
        p.setAttribute('role', 'alert');
        p.tabIndex = -1;
        p.innerHTML = problemHtml(built, r.fail, 'late');
        lates.length = 0; lates.push({ built, err: r.fail });
        done.querySelector('[data-ref]').after(p);
        p.scrollIntoView(scrollOpts()); p.focus({ preventScroll: true });
        return;
      }
      unlock();
      showProblem(form, built, r.fail);
    });
  }

  function plainText(obj) {
    return Object.entries(obj).filter(([k]) => !k.startsWith('_')).map(([k, v]) => `${k}: ${v}`).join('\n');
  }
  // Static chip groups: re-render on language toggle keeping the selection.
  function renderChips(box, name, values, type, required) {
    const cur = [...box.querySelectorAll('input:checked')].map((i) => i.value);
    box.innerHTML = values.map((v, i) => `
      <label class="chip"><input type="${type}" name="${name}" value="${esc(v)}"${required && i === 0 ? ' required' : ''}${cur.includes(v) ? ' checked' : ''}><span>${esc(tr(v))}</span></label>`).join('');
  }

  // =====================================================================
  // DELIVERY (Metro Medical Center employees only)
  // =====================================================================
  const REMEMBER_KEY = 'tfc-delivery-me';
  const REMEMBER_FIELDS = ['nombre', 'telefono', 'email', 'departamento', 'entrega', 'extension'];
  const REMEMBER_DAYS = 90;
  const CART_KEY = 'tfc-cart';
  const CART_HOURS = 2;

  function initDelivery(form) {
    const cart = []; // {uid, id, name, qty, opts:{key:value}, note}
    // The order just sent (until a new one starts) and whether the form is in «añadir a ese pedido» mode. `tried`/`tryKey` remember
    // the last addition attempt so a DIFFERENT addition after a failed (maybe delivered) one never reuses its -A<n> number.
    // `start`/`end` = the sent order's time window (minutes) so an addition can be checked against config.stationHours.
    // (No «Lo antes posible» any more, owner 2026-12-03: every order has a time window.)
    const sent = { ref: '', f: null, adds: 0, tried: false, tryKey: '', start: null, end: null };
    let adding = false;
    let resent = '';       // the same order again after a send that never reached the confirmation: it keeps that send's Referencia (see lastOrder)
    let againOk = '';      // the order (its hash) the customer chose to send again as a separate order after the «ya está confirmado» notice
    // What was ordered, for and when (a hash: nothing personal is kept), to recognise the very same order sent twice.
    const orderSig = () => hash(JSON.stringify([isPickup(), form.querySelector('[name=fecha]').value, form.querySelector('[name=ventana]').value,
      cart.map((l) => [l.id, l.qty, optsText(l, true), l.note || ''])]));
    let winReady = false;  // the date/time-window fields below are wired (renderCart may only re-draw them after that)
    let limitNotice = '';  // cart line about station hours (config.stationHours, e.g. pizzas 10:30 AM – 3:00 PM); HTML, rebuilt by syncLimit()
    let limitNoticeText = '';
    const picker = form.querySelector('[data-picker]');
    const list = form.querySelector('[data-cart]');
    const cartErr = form.querySelector('[data-cart-error]');
    const cartTitle = form.querySelector('[data-cart-title]');
    const subtotal = form.querySelector('[data-subtotal]');
    const toast = document.querySelector('[data-toast]');
    let station = 'criollo';
    // /delivery/?estacion=pizza (the home pizza ad): open the picker on that station when it exists and is not «Próximamente».
    const wantStation = new URLSearchParams(location.search).get('estacion') || '';
    if (window.TFC_MENU.some((x) => x.id === wantStation && !TFC.isSoon(x.id))) station = wantStation;
    let toastTimer = null;
    // On a limited-menu day (config.specialDays[date].menu) the picker must not open on a station that is not sold: it moves to the first one that is
    // (when the date is set and when it changes; a tab the customer clicks themselves stays, with its «No se sirve ese día»).
    function fitStation() {
      const iso = orderISO(), ml = iso && TFC.time.menuLimit ? TFC.time.menuLimit(iso) : null;
      if (!ml || ml.stations.includes(station)) return;
      const next = window.TFC_MENU.find((x) => ml.stations.includes(x.id) && !TFC.isSoon(x.id));
      if (next) station = next.id;
    }

    // Hidden items (prices sheet: Disponible = No) stay indexed; the 'tfc:prices' handler below removes them from the cart.
    let allItems = {};
    let cartNotice = ''; // one-line status above the cart after the sheet changed something the customer had chosen
    function indexItems() {
      allItems = {};
      window.TFC_MENU.forEach((s) => { // stations and dishes still «Próximamente» (config.comingSoon) cannot be ordered
        if (TFC.isSoon(s.id)) return;
        s.sections.forEach((sec) => sec.items.forEach((it) => { if (it.orderable && !TFC.isSoon(it.id) && !TFC.notYet(it)) allItems[it.id] = { ...it, station: s }; }));
      });
    }
    indexItems();

    // Options with `hidden: true` (menu.js) have no select: the first choice is picked automatically and they are left out of
    // order texts (the criollo plate's Regular/Combo option while the Combo is off).
    function shownOptions(it) { return (it.options || []).filter((o) => !o.hidden); }
    function autoValue(o) { return o.hidden ? (o.choices[0] || '') : ''; }
    // An option with `when` (menu.js: the two halves of «Mitad y mitad») only applies while another option of the line has that value.
    const isOn = (o, l) => !o.when || l.opts[o.when.key] === o.when.is;
    function activeOptions(it, l) { return shownOptions(it).filter((o) => isOn(o, l)); }
    // «Preparación» of a dish with `includes` (menu.js withIncludes): the SECOND choice («Quitar algo») means some items are left out.
    const removing = (o, l) => !!o.sin && l.opts[o.key] === o.choices[1];
    const prepOption = (it) => shownOptions(it).find((o) => o.sin && (it.includes || []).length);
    function leftOut(it, l) { const s = new Set(l.sin || []); return (it.includes || []).filter((x) => s.has(x.es)); } // menu order
    // Keeps a line consistent with its dish: blanks an option whose `when` no longer holds and keeps only known, unrepeated left-out items.
    function normalizeLine(it, l) {
      (it.options || []).forEach((o) => { if (!isOn(o, l)) l.opts[o.key] = ''; });
      const names = (it.includes || []).map((x) => x.es);
      l.sin = (Array.isArray(l.sin) ? l.sin : []).filter((n, i, a) => names.includes(n) && a.indexOf(n) === i);
      // A dish with `build` (the baked potato): toppings in menu order, an extra portion only for a topping that is chosen, extra protein only
      // while the dish sells it. Anything else (a line saved before the dish changed) is dropped.
      const b = it.build;
      if (b) {
        const all = b.toppings.map((x) => x.es);
        const has = (a, n) => Array.isArray(a) && a.includes(n);
        l.tops = all.filter((n) => has(l.tops, n));
        l.xt = l.tops.filter((n) => has(l.xt, n));
        l.xp = !!l.xp && !!b.extraProtein;
      } else { delete l.tops; delete l.xt; delete l.xp; }
      // A dish with `extras` (the breakfast scramble's extra bacon / jamón): only the extras it still sells, in menu order, once each.
      if (Array.isArray(it.extras) && it.extras.length) l.ex = it.extras.map((x) => x.es).filter((n) => Array.isArray(l.ex) && l.ex.includes(n));
      else delete l.ex;
    }
    // «Carne, Roja, Coca-Cola; sin guacamole, sin sour cream»: the chosen values of the options that apply, then «con todo» or what is
    // left out. forKitchen = Spanish (the email to the owner); otherwise the customer's language.
    function optsText(l, forKitchen) {
      const it = allItems[l.id];
      const val = (v) => (forKitchen ? v : tr(v));
      if (!it) return Object.values(l.opts || {}).filter(Boolean).map(val).join(', ');
      const main = [], prep = [];
      activeOptions(it, l).forEach((o) => {
        const v = l.opts[o.key];
        if (!v) return;
        if (it.half && it.half.keys.includes(o.key)) return; // the two halves are written with the half-and-half choice
        if (it.half && v === it.half.choice) { main.push(`${val(v)}: ${it.half.keys.map((k) => val(l.opts[k] || '')).join(' + ')}`); return; } // «Mitad y mitad: Queso + Pepperoni»
        if (!o.sin) { main.push(val(v)); return; }
        if (!removing(o, l)) { prep.push(forKitchen ? 'con todo' : L('con todo', 'everything on it')); return; }
        leftOut(it, l).forEach((x) => prep.push(forKitchen ? `sin ${x.es.toLowerCase()}` : L(`sin ${x.es.toLowerCase()}`, `no ${x.en.toLowerCase()}`)));
      });
      let out = main.join(', ') + (main.length && prep.length ? '; ' : '') + prep.join(', ');
      if (it.build) { // «con queso derretido, bacon; extra bacon; proteína extra» (menu order; the kitchen reads Spanish)
        const nm = (x) => (forKitchen || TFC.lang() !== 'en' ? x.es : x.en).toLowerCase();
        const byName = (n) => it.build.toppings.find((x) => x.es === n);
        const tops = (l.tops || []).map(byName).filter(Boolean), xt = (l.xt || []).map(byName).filter(Boolean);
        const seg = [tops.length ? (forKitchen ? 'con ' : L('con ', 'with ')) + tops.map(nm).join(', ') : (forKitchen ? 'sin toppings' : L('sin toppings', 'no toppings'))];
        if (xt.length) seg.push(xt.map((x) => 'extra ' + nm(x)).join(', ')); // «extra bacon, extra guacamole» (the same word in both languages)
        if (l.xp) seg.push(forKitchen ? 'proteína extra' : L('proteína extra', 'extra protein'));
        out += (out ? '; ' : '') + seg.join('; ');
      }
      if (Array.isArray(it.extras) && (l.ex || []).length) { // «Bacon; extra bacon, extra jamón» (menu order; the kitchen reads Spanish)
        const nm = (x) => (forKitchen || TFC.lang() !== 'en' ? x.es : x.en).toLowerCase();
        out += (out ? '; ' : '') + it.extras.filter((x) => l.ex.includes(x.es)).map(nm).join(', ');
      }
      return out;
    }

    function renderPicker() {
      if (TFC.pricesPending) { // prices.js is still reading the owner's sheet (1.5 s at most); it re-renders when done
        picker.innerHTML = `<p class="menu-loading" role="status">${L('Cargando el menú…', 'Loading the menu…')}</p>`;
        return;
      }
      const stations = window.TFC_MENU;
      const s = stations.find((x) => x.id === station);
      const soon = TFC.isSoon(s.id);
      // The date the order is for: on a limited-menu day (config.specialDays[date].menu) only some stations are sold; the others say so instead of offering dishes.
      const day = orderISO(), ml = day && TFC.time.menuLimit ? TFC.time.menuLimit(day) : null;
      const offDay = (id) => !!ml && !ml.stations.includes(id);
      const off = offDay(s.id);
      const sh = TFC.time.stationHours(s.id, day); // «Horario de las pizzas: 10:30 AM – 3:00 PM» (config.stationHours; its own hours on a special day)
      const pickable = (sec) => sec.items.filter((i) => i.orderable && i.available !== false && !TFC.notYet(i));
      // The two pizza-size dishes (menu.js `flavorsFrom`) and the wings (`pickFrom: true`) show «desde $9.99» on the right and the price of each flavor / size under the description (several long prices would stack on a phone and run under the «+»).
      const pickPrice = (it) => { const m = it.flavorsFrom || it.pickFrom ? TFC.priceFrom(it) : null; return m != null ? esc(`${L('desde', 'from')} ${TFC.money(m)}`) : TFC.priceHtml(it) || esc(L('precio en mostrador', 'counter price')); };
      // `pickNote` of a section (menu.js; e.g. «La pizza de 10" incluye una bebida a tu elección»), while that section has dishes to order.
      const notes = soon ? [] : s.sections.filter((sec) => sec.pickNote && pickable(sec).some((i) => !TFC.isSoon(i.id))).map((sec) => TFC.pick(sec.pickNote));
      const list = soon || off ? '' : s.sections.map((sec) => pickable(sec).map((it) => TFC.isSoon(it.id) ? `
          <div class="pick-item pick-soon">
            <span class="pick-main"><span class="mi-name">${esc(tr(it.name))}</span>${it.desc ? `<span class="mi-desc">${esc(TFC.pick(it.desc))}</span>` : ''}</span>
            <span class="pick-right">${TFC.soonTag()}</span>
          </div>` : `
          <button type="button" class="pick-item" data-add="${it.id}">
            <span class="sr-only">${L('Añadir', 'Add')}: </span><span class="pick-main"><span class="mi-name">${esc(tr(it.name))}${TFC.promoTag(it)}${TFC.dropTag(it)}${TFC.newTag(it)}</span>${it.desc ? `<span class="mi-desc">${esc(TFC.pick(it.desc))}</span>` : ''}${(it.flavorsFrom || it.pickFrom) && TFC.priceLabel(it) ? `<span class="mi-desc">${esc(TFC.priceLabel(it))}</span>` : ''}</span>
            <span class="pick-right"><span class="mi-price">${pickPrice(it)}</span><span class="pick-plus" aria-hidden="true">+</span></span>
          </button>`).join('')).join('');
      picker.innerHTML = `
        <div class="menu-tabs small">${stations.map((x) => `
          <button type="button" class="menu-tab tab-${x.color}${offDay(x.id) ? ' is-off' : ''}" aria-pressed="${x.id === station}" data-station="${x.id}">${esc(TFC.pick(x.station))}${TFC.isSoon(x.id) ? ' ' + TFC.soonTag() : ''}</button>`).join('')}
        </div>
        ${ml ? `<p class="pick-hours">${esc(L(`${fmtDay(day)}: ${ml.label.toLowerCase() || 'menú limitado'} (${ml.only}).`, `${fmtDay(day)}: ${ml.label.toLowerCase() || 'limited menu'} (${ml.only}).`))}</p>` : ''}
        ${station === 'criollo' && !off ? '<div class="criollo-today compact" data-criollo-today hidden></div>' : ''}
        ${!soon && !off && sh ? `<p class="pick-hours">${esc(adding
          ? L(`Horario de ${sh.label}: ${sh.text}. Una adición mantiene la hora de tu pedido.`, `Hours for ${sh.label}: ${sh.text}. An addition keeps your order's time.`)
          : L(`Horario de ${sh.label}: ${sh.text}. Con ${sh.label} en tu pedido, solo puedes elegir horas dentro de ese horario.`, `Hours for ${sh.label}: ${sh.text}. With ${sh.label} in your order, only times within those hours can be chosen.`))}</p>` : ''}
        ${notes.map((n) => `<p class="pick-hours">${esc(n)}</p>`).join('')}
        <div class="pick-list">${soon ? `<p class="soon-note">${L('<strong>Próximamente.</strong> Esta estación abre muy pronto. Por ahora puedes pedir de las demás estaciones.', '<strong>Coming soon.</strong> This station opens soon. For now you can order from the other stations.')}</p>`
          : off ? `<p class="soon-note">${L(`<strong>No se sirve ese día.</strong> El ${esc(fmtDay(day))} servimos un menú limitado (${esc(ml.only)}). Elige otra estación${adding ? '' : ' u otra fecha'}.`, `<strong>Not served that day.</strong> On ${esc(fmtDay(day))} we serve a limited menu (${esc(ml.only)}). Choose another station${adding ? '' : ' or another date'}.`)}</p>`
          : list || `<p class="menu-empty">${L('Sin platos disponibles por ahora.', 'No dishes available right now.')}</p>`}</div>`;
      picker.querySelectorAll('[data-station]').forEach((b) => b.addEventListener('click', () => {
        station = b.dataset.station; renderPicker();
        picker.querySelector(`[data-station="${station}"]`).focus();
      }));
      picker.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => add(b.dataset.add)));
      document.dispatchEvent(new CustomEvent('tfc:menu-rendered'));
    }

    // The cart survives a reload, a header link or the phone discarding the tab: this tab only, for a couple of hours.
    function saveCart() {
      if (adding) return; // an addition is tied to the sent order held in memory: after a reload its cart would come back as an unlinked normal order
      try {
        if (cart.length) sessionStorage.setItem(CART_KEY, JSON.stringify({ t: Date.now(), cart }));
        else sessionStorage.removeItem(CART_KEY);
      } catch (e) { /* storage unavailable */ }
    }
    function restoreCart() {
      try {
        const saved = JSON.parse(sessionStorage.getItem(CART_KEY) || 'null');
        if (!saved || !Array.isArray(saved.cart) || Date.now() - saved.t > CART_HOURS * 3600 * 1000) return;
        const soonIds = new Set(); // dishes of stations or dishes in config.comingSoon
        window.TFC_MENU.forEach((s) => s.sections.forEach((sec) => sec.items.forEach((it) => { if (TFC.isSoon(s.id) || TFC.isSoon(it.id)) soonIds.add(it.id); })));
        const soonNames = [], goneNames = [];
        let lostOption = false; // a saved choice that is no longer offered (e.g. a nachos style that was removed) comes back blank: say so
        let lostBuild = false;  // a baked potato saved before it was built from toppings (2026-12-17) comes back with none ticked: say so
        saved.cart.forEach((l) => {
          const it = l && allItems[l.id];
          if (it && it.build && !Array.isArray(l.tops)) lostBuild = true;
          if (!it || it.available === false) { // the 'tfc:prices' handler reconciles anything the sheet changes later
            if (l && l.name) (soonIds.has(l.id) && !it ? soonNames : goneNames).push(tr(String(l.name)));
            return;
          }
          const opts = {};
          (it.options || []).forEach((o) => { const v = l.opts && l.opts[o.key]; if (o.choices.includes(v)) opts[o.key] = v; else { opts[o.key] = autoValue(o); if (v && !o.hidden) lostOption = true; } });
          const line = { uid: Math.random().toString(36).slice(2), id: l.id, name: it.name, qty: Math.max(1, Math.min(99, parseInt(l.qty, 10) || 1)), opts, sin: l.sin, tops: l.tops, xt: l.xt, xp: l.xp, ex: l.ex, note: String(l.note || '').slice(0, 140) };
          normalizeLine(it, line);
          cart.push(line);
        });
        // Tell the customer what a saved cart lost (e.g. a dish added before it was marked «Próximamente»).
        cartNotice = [
          soonNames.length ? L(`${soonNames.join(', ')}: ${soonNames.length > 1 ? 'llegan' : 'llega'} muy pronto; por ahora se quitó de tu pedido.`, `${soonNames.join(', ')}: coming soon; removed from your order for now.`) : '',
          goneNames.length ? L(`${goneNames.join(', ')}: ya no está disponible y se quitó de tu pedido.`, `${goneNames.join(', ')}: no longer available, removed from your order.`) : '',
          lostOption ? L('Una opción de tu pedido ya no está disponible; elige otra.', 'An option in your order is no longer available; choose another.') : '',
          lostBuild ? L('Las papas asadas ahora se arman con los toppings que quieras: marca los tuyos.', 'Baked potatoes are now built with the toppings you want: tick yours.') : '',
        ].filter(Boolean).join(' ');
      } catch (e) { /* storage unavailable or an older format */ }
    }

    function count() { return cart.reduce((n, l) => n + l.qty, 0); }
    const live = form.querySelector('[data-cart-live]');
    function announce() {
      form.querySelector('[data-cart-count]').textContent = count();
      if (live) { const n = count(); live.textContent = `${n} ${n === 1 ? L('artículo', 'item') : L('artículos', 'items')} ${L('en tu pedido', 'in your order')}`; }
    }

    function add(id) {
      const it = allItems[id];
      cartNotice = '';
      let line = shownOptions(it).length ? null : cart.find((l) => l.id === id); // same simple item → bump qty
      if (line) line.qty = Math.min(99, line.qty + 1);
      else {
        const opts = {};
        (it.options || []).forEach((o) => { opts[o.key] = autoValue(o); }); // customer must choose (no silent defaults), except hidden options
        line = { uid: Math.random().toString(36).slice(2), id, name: it.name, qty: 1, opts, sin: [], tops: [], xt: [], xp: false, ex: [], note: '' }; // sin = included items left out; tops / xt / xp = a `build` dish's toppings, extra portions, extra protein; ex = the `extras` ticked (breakfast)
        cart.push(line);
      }
      cartErr.hidden = true;
      renderCart();
      const row = list.querySelector(`.cart-line[data-uid="${line.uid}"]`);
      if (row) row.classList.add('flash');
      if (isPhone()) showToast(it);
      else if (row) row.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
    }

    function showToast(it) {
      if (!toast) return;
      const needsChoice = shownOptions(it).length > 0;
      toast.innerHTML = `<span>✓ ${esc(tr(it.name))} · ${count()} ${L('art.', count() === 1 ? 'item' : 'items')}</span>
        <button type="button" data-toast-go>${needsChoice ? L('Elegir opciones', 'Choose options') : L('Ver pedido', 'View order')}</button>`;
      toast.hidden = false;
      toast.querySelector('[data-toast-go]').addEventListener('click', () => {
        toast.hidden = true;
        const target = needsChoice ? list.querySelector('.cart-line:last-child select') : cartTitle;
        (target || cartTitle).scrollIntoView(scrollOpts());
        if (target && target.focus) target.focus({ preventScroll: true });
      });
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.hidden = true; }, 4000);
    }

    function renderCart() {
      announce();
      syncLimit();
      const noticeHtml = (cartNotice ? `<p class="field-error cart-notice" role="status">${esc(cartNotice)}</p>` : '')
        + (limitNotice ? `<p class="field-error cart-notice" role="status" data-limit-notice>${limitNotice}</p>` : '');
      if (!cart.length) {
        list.innerHTML = `${noticeHtml}<p class="cart-empty">${L('Aún no has añadido nada. Toca un plato para añadirlo.', 'Nothing added yet. Tap a dish to add it.')}</p>`;
        refreshTotals();
        return;
      }
      list.innerHTML = noticeHtml + cart.map((l) => {
        const it = allItems[l.id];
        const name = esc(tr(l.name));
        return `
        <div class="cart-line" data-uid="${l.uid}">
          <div class="cart-head">
            <span class="mi-name">${name}</span>
            <span class="cart-price" data-line-price></span>
            <div class="qty" role="group" aria-label="${L('Cantidad de', 'Quantity of')} ${name}">
              <button type="button" data-dec aria-label="${L('Una menos', 'One less')}: ${name}">−</button>
              <input name="cart-qty" type="number" min="1" max="99" value="${l.qty}" inputmode="numeric" aria-label="${L('Cantidad', 'Quantity')}: ${name}">
              <button type="button" data-inc aria-label="${L('Una más', 'One more')}: ${name}">+</button>
            </div>
            <button type="button" class="cart-remove" data-remove aria-label="${L('Quitar', 'Remove')}: ${name}">✕</button>
          </div>
          ${shownOptions(it).length ? `<div class="cart-opts">${shownOptions(it).map((o) => { const on = isOn(o, l); return `
            <label data-opt-wrap="${o.key}"${on ? '' : ' hidden'}>${esc(TFC.pick(o.label))}
              <select name="cart-opt" data-opt="${o.key}" aria-label="${esc(TFC.pick(o.label))}: ${name}" ${on ? 'required' : 'disabled'}>
                <option value="">${L('Elige…', 'Choose…')}</option>
                ${o.choices.map((c) => `<option value="${esc(c)}"${l.opts[o.key] === c ? ' selected' : ''}>${esc(tr(c))}</option>`).join('')}
              </select>
            </label>`; }).join('')}</div>` : ''}
          ${prepOption(it) ? `<fieldset class="cart-sin" data-sin${removing(prepOption(it), l) ? '' : ' hidden'}>
            <legend>${L('Marca lo que no quieres', 'Check what you don\'t want')}<span class="sr-only">: ${name}</span></legend>
            <div class="sin-list">${it.includes.map((x) => `
              <label class="sin-item"><input type="checkbox" name="cart-sin" value="${esc(x.es)}"${l.sin.includes(x.es) ? ' checked' : ''}> ${esc(L('Sin ', 'No ') + (TFC.lang() === 'en' ? x.en : x.es).toLowerCase())}</label>`).join('')}
            </div>
          </fieldset>` : ''}
          ${it.build ? buildHtml(it, l, name) : ''}
          ${Array.isArray(it.extras) && it.extras.length ? extrasHtml(it, l, name) : ''}
          <input name="cart-note" class="cart-note" type="text" maxlength="140" value="${esc(l.note)}" aria-label="${L('Nota', 'Note')}: ${name}"
            placeholder="${esc(it.notePh ? TFC.pick(it.notePh) : L('Nota (opcional): sin cebolla, extra salsa…', 'Note (optional): no onion, extra sauce…'))}">
        </div>`;
      }).join('');
      const goWin = list.querySelector('[data-go-window]'); // «Elige otra hora» in the station-hours notice: jump up to the time field
      if (goWin) goWin.addEventListener('click', (e) => { e.preventDefault(); win.scrollIntoView(scrollOpts()); win.focus({ preventScroll: true }); });
      if (limitNoticeText && live) live.textContent += ` ${limitNoticeText}`;
      drawPickupNotice();
      if (pickupClash() && live) live.textContent += ` ${pickupText()}`;
      drawMenuNotice();
      if (menuClash() && live) live.textContent += ` ${menuText(menuClash())}`;
      list.querySelectorAll('.cart-line').forEach((row) => {
        const l = cart.find((x) => x.uid === row.dataset.uid);
        const qty = row.querySelector('input[type=number]');
        const set = (n) => { l.qty = Math.max(1, Math.min(99, n || 1)); qty.value = l.qty; announce(); refreshTotals(); };
        row.querySelector('[data-inc]').addEventListener('click', () => set(l.qty + 1));
        row.querySelector('[data-dec]').addEventListener('click', () => set(l.qty - 1));
        qty.addEventListener('change', () => set(parseInt(qty.value, 10)));
        row.querySelector('[data-remove]').addEventListener('click', () => { cart.splice(cart.indexOf(l), 1); renderCart(); cartTitle.focus(); });
        row.querySelectorAll('[data-opt]').forEach((s) => s.addEventListener('change', () => { l.opts[s.dataset.opt] = s.value; syncLine(row, l); refreshTotals(); lineErrors(row); }));
        row.querySelectorAll('[name=cart-sin]').forEach((c) => c.addEventListener('change', () => {
          l.sin = [...row.querySelectorAll('[name=cart-sin]:checked')].map((x) => x.value);
          syncLine(row, l); lineErrors(row); saveCart();
        }));
        row.querySelectorAll('[name=cart-top], [name=cart-xt], [name=cart-xp]').forEach((c) => c.addEventListener('change', () => { readBuild(row, l); refreshTotals(); }));
        row.querySelectorAll('[name=cart-ex]').forEach((c) => c.addEventListener('change', () => { readExtras(row, l); refreshTotals(); }));
        syncLine(row, l);
        row.querySelector('.cart-note').addEventListener('input', (e) => { l.note = e.target.value; saveCart(); });
        // Enter inside a cart field must not submit the whole form.
        row.querySelectorAll('input').forEach((i) => i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } }));
      });
      refreshTotals();
    }

    // Shows the options that apply to the line now (the two pizza halves; the «Quitar algo» boxes) and sets their validity:
    // with «Quitar algo», at least one box must be checked (every box carries the message, so checking any one clears it).
    function syncLine(row, l) {
      const it = allItems[l.id];
      if (!it) return;
      shownOptions(it).forEach((o) => {
        if (!o.when) return;
        const wrap = row.querySelector(`[data-opt-wrap="${o.key}"]`);
        const sel = wrap && wrap.querySelector('select');
        if (!sel) return;
        const on = isOn(o, l);
        if (!on && l.opts[o.key]) { l.opts[o.key] = ''; sel.value = ''; }
        wrap.hidden = !on; sel.disabled = !on; sel.required = on;
      });
      if (it.half) { // half and half: the same flavor twice is just a whole pizza → ask for two different flavors
        const [a, b] = it.half.keys.map((k) => row.querySelector(`select[data-opt="${k}"]`));
        if (a && b) b.setCustomValidity(!a.disabled && a.value && a.value === b.value ? L('Elige dos sabores distintos, o escoge un solo sabor.', 'Choose two different flavors, or pick a single flavor.') : '');
      }
      const box = row.querySelector('[data-sin]');
      if (!box) return;
      const po = prepOption(it);
      const on = !!po && removing(po, l);
      box.hidden = !on;
      const none = on && !box.querySelector('input:checked');
      box.querySelectorAll('input[type=checkbox]').forEach((c) => c.setCustomValidity(none ? L('Marca lo que quieres quitar, o elige «Con todo».', 'Check what to leave out, or choose «Everything on it».') : ''));
    }
    // A line's messages (validate() writes one per field name) go away once what they point at is fixed, hidden or no longer asked for.
    function lineErrors(row) {
      ['cart-opt', 'cart-sin'].forEach((nm) => {
        const els = [...row.querySelectorAll(`[name="${nm}"]`)];
        const ok = (el) => el.disabled || !!el.closest('[hidden]') || el.validity.valid;
        els.forEach((el) => { if (ok(el)) el.removeAttribute('aria-invalid'); });
        const msg = document.getElementById('err-' + nm + row.dataset.uid);
        if (msg && msg.dataset.dyn && els.every(ok)) { els.forEach((el) => el.removeAttribute('aria-describedby')); msg.remove(); }
      });
    }

    // The toppings / extras of a dish with `build` (menu.js): a checkbox per topping, an «Extra» box that only works for a topping that is
    // ticked, and one «Proteína extra» box. Nothing is required: a plain potato with just its protein is allowed.
    function buildHtml(it, l, name) {
      const b = it.build, en = TFC.lang() === 'en';
      const nm = (x) => (en ? x.en : x.es);
      return `<fieldset class="cart-build" data-build>
            <legend>${L('Tus toppings: todos incluidos en el precio', 'Your toppings: all included in the price')}<span class="sr-only">: ${name}</span></legend>
            <div class="build-list">${b.toppings.map((x) => { const on = l.tops.includes(x.es); return `
              <div class="build-row">
                <label class="sin-item"><input type="checkbox" name="cart-top" value="${esc(x.es)}"${on ? ' checked' : ''}> ${esc(nm(x))}</label>
                <label class="build-extra"><input type="checkbox" name="cart-xt" value="${esc(x.es)}"${l.xt.includes(x.es) ? ' checked' : ''}${on ? '' : ' disabled'} aria-label="${esc('Extra +' + TFC.money(b.extraTopping) + ': ' + nm(x))}"> ${L('Extra', 'Extra')} +${TFC.money(b.extraTopping)}</label>
              </div>`; }).join('')}
            </div>
            ${b.extraProtein ? `<label class="sin-item build-protein"><input type="checkbox" name="cart-xp"${l.xp ? ' checked' : ''}> ${L('Proteína extra', 'Extra protein')} +${TFC.money(b.extraProtein)}</label>` : ''}
          </fieldset>`;
    }
    // Reads the boxes back into the line (menu order), switching an «Extra» box off and disabling it when its topping is not ticked.
    function readBuild(row, l) {
      const it = allItems[l.id];
      if (!it || !it.build) return;
      const checked = (nm) => new Set([...row.querySelectorAll(`[name=${nm}]:checked`)].map((i) => i.value));
      const tops = checked('cart-top');
      row.querySelectorAll('[name=cart-xt]').forEach((x) => { const has = tops.has(x.value); x.disabled = !has; if (!has) x.checked = false; });
      const xt = checked('cart-xt');
      const xp = row.querySelector('[name=cart-xp]');
      l.tops = it.build.toppings.map((x) => x.es).filter((n) => tops.has(n));
      l.xt = l.tops.filter((n) => xt.has(n));
      l.xp = !!(xp && xp.checked);
    }

    // The optional paid extras of a dish with `extras` (menu.js; the breakfast scramble): one checkbox each with its price, none required.
    function extrasHtml(it, l, name) {
      const en = TFC.lang() === 'en';
      return `<fieldset class="cart-build" data-extras>
            <legend>${L('Extras (opcional)', 'Extras (optional)')}<span class="sr-only">: ${name}</span></legend>
            <div class="sin-list">${it.extras.map((x) => `
              <label class="sin-item"><input type="checkbox" name="cart-ex" value="${esc(x.es)}"${(l.ex || []).includes(x.es) ? ' checked' : ''}> ${esc(en ? x.en : x.es)} +${TFC.money(x.price)}</label>`).join('')}
            </div>
          </fieldset>`;
    }
    // Reads the extras boxes back into the line (menu order).
    function readExtras(row, l) {
      const it = allItems[l.id];
      if (!it || !Array.isArray(it.extras)) return;
      const on = new Set([...row.querySelectorAll('[name=cart-ex]:checked')].map((i) => i.value));
      l.ex = it.extras.map((x) => x.es).filter((n) => on.has(n));
    }

    // ----- prices -----
    // The date the order is FOR (the weekly promotion follows it); an addition keeps the date of the order it adds to.
    const orderISO = () => (adding && sent.f ? sent.f.fecha : ((form.querySelector('[name=fecha]') || {}).value || ''));
    const promoLine = (l) => TFC.promoApplies(allItems[l.id], orderISO());
    // The unit price plus what the customer's extras add (TFC.addons: the baked potato's extra toppings / protein); null / undefined pass through.
    const withAddons = (l, u) => (typeof u === 'number' ? Math.round((u + TFC.addons(allItems[l.id], l)) * 100) / 100 : u);
    function regularLine(l) { const u = withAddons(l, TFC.price(allItems[l.id], l.opts)); return u == null ? u : Math.round(u * l.qty * 100) / 100; }
    function linePrice(l) { const u = withAddons(l, TFC.price(allItems[l.id], l.opts, orderISO())); return u == null ? u : Math.round(u * l.qty * 100) / 100; }
    // « (promo viernes −50%; normal $7.99)» after a discounted line. forKitchen = Spanish (the email to the owner).
    function promoNote(l, forKitchen) {
      const p = linePrice(l);
      if (p == null || !promoLine(l)) return '';
      const reg = TFC.money(regularLine(l));
      return forKitchen ? ` (promo ${TFC.promoLabel(true)}; normal ${reg})` : L(` (promo ${TFC.promoLabel(true)}; normal ${reg})`, ` (${TFC.promoLabel(false)}; regular ${reg})`);
    }
    function totals() {
      let sum = 0, unpriced = 0, pending = 0;
      cart.forEach((l) => { const p = linePrice(l); if (p === null) unpriced++; else if (p === undefined) pending++; else sum += p; });
      return { sum: Math.round(sum * 100) / 100, unpriced, pending };
    }
    function refreshTotals() {
      saveCart();
      list.querySelectorAll('.cart-line').forEach((row) => {
        const l = cart.find((x) => x.uid === row.dataset.uid);
        if (!l) return; // stale row behind the confirmation screen (the cart was emptied after sending): nothing to price
        const p = linePrice(l);
        const priceEl = row.querySelector('[data-line-price]');
        if (typeof p === 'number' && promoLine(l)) { // discounted: tag + the normal price crossed out + the promotional price
          priceEl.innerHTML = `<span class="promo-tag">${esc(TFC.promoLabel(false))}</span> <s class="was"><span class="sr-only">${L('precio normal ', 'regular price ')}</span>${TFC.money(regularLine(l))}</s> <span class="sr-only">${L('ahora ', 'now ')}</span>${TFC.money(p)}`;
        } else priceEl.textContent = p === null ? L('precio en mostrador', 'counter price') : p === undefined ? L('elige opción', 'choose option') : TFC.money(p);
      });
      if (!subtotal) return;
      if (!cart.length) { subtotal.hidden = true; return; }
      const t = totals();
      subtotal.hidden = false;
      subtotal.innerHTML = `<span>${L('Subtotal', 'Subtotal')}</span><strong>${TFC.money(t.sum)}</strong>
        <small>${L('IVU no incluido', 'IVU (sales tax) not included')}${cart.some((l) => typeof linePrice(l) === 'number' && promoLine(l)) ? ' · ' + L('incluye ', 'includes ') + esc(TFC.promoName(false)) + ' (' + esc(TFC.promoLabel(false)) + ')' : ''}${t.unpriced ? L(' · hay artículos al precio del mostrador', ' · some items at counter price') : ''}${t.pending ? L(' · elige las opciones que faltan', ' · choose the missing options') : ''}</small>`;
    }
    function lineText(l, withNote) {
      const opts = optsText(l, withNote);
      const p = linePrice(l);
      const price = p === null ? (withNote ? ' — precio en mostrador' : L(' — precio en mostrador', ' — counter price')) : p === undefined ? '' : ` — ${TFC.money(p)}`; // kitchen lines (withNote) stay in Spanish
      return `${l.qty} × ${l.name}${opts ? ` (${opts})` : ''}${price}${promoNote(l, withNote)}${withNote && l.note ? ` · ${l.note}` : ''}`;
    }

    // ----- fulfillment mode: delivery (MMC employees) vs pickup at the counter -----
    const modeBox = form.querySelector('[data-fulfillment]');
    const isPickup = () => (form.querySelector('[name=modalidad]:checked')?.value || '') === C.fulfillmentOptions[1];
    const needsEmployee = () => !isPickup() || C.pickupEmployeesOnly;
    function applyMode() {
      const pickup = isPickup();
      form.querySelectorAll('[data-delivery-only]').forEach((el) => { el.hidden = pickup; });
      form.querySelectorAll('[data-employee-only]').forEach((el) => { el.hidden = !needsEmployee(); });
      form.querySelector('[data-legend-when]').textContent = pickup ? L('Recogido', 'Pickup') : L('Entrega', 'Delivery');
      form.querySelector('[data-label-window]').textContent = pickup ? L('Hora para recoger', 'Pickup time') : L('Hora de entrega preferida', 'Preferred delivery time');
      form.querySelector('[data-mode-hint]').textContent = TFC.noDelivery(orderISO())
        ? L('Para esta fecha solo hay recogido en el mostrador.', 'For this date it is pickup at the counter only.')
        : C.pickupEmployeesOnly
        ? L('Ambas opciones son exclusivas para empleados de Metro Medical Center.', 'Both options are exclusively for Metro Medical Center employees.')
        : L('El delivery es exclusivo para empleados de Metro Medical Center. El recogido en el mostrador está abierto a todo el mundo.', 'Delivery is exclusively for Metro Medical Center employees. Pickup at the counter is open to everyone.');
    }
    modeBox.addEventListener('change', () => { applyMode(); drawPickupNotice(true); });

    // Dishes that are counter pickup only (menu.js `pickupOnly`: pizza by the slice). The mode is never changed for the customer (they
    // would wait for a delivery that is not coming): a notice above the cart offers the switch, and check() holds a delivery order.
    const pickupOnlyNames = () => [...new Set(cart.filter((l) => allItems[l.id] && allItems[l.id].pickupOnly).map((l) => tr(l.name)))].join(', ');
    const pickupClash = () => !isPickup() && !!pickupOnlyNames();
    function pickupText() {
      const who = pickupOnlyNames();
      return adding
        ? L(`${who}: solo para recoger en el mostrador, y tu pedido es de delivery. Quítala de esta adición y haz un pedido aparte para recoger.`,
          `${who}: counter pickup only, and your order is a delivery. Remove it from this addition and place a separate pickup order.`)
        : L(`${who}: solo para recoger en el mostrador, no va por delivery. Cambia a recogido o quítala de tu pedido.`,
          `${who}: counter pickup only, not for delivery. Switch to pickup or remove it from your order.`);
    }
    function drawPickupNotice(say) {
      const old = list.querySelector('[data-pickup-notice]');
      if (old) old.remove();
      if (!pickupClash()) return;
      const box = document.createElement('p');
      box.className = 'field-error cart-notice';
      box.dataset.pickupNotice = '';
      box.tabIndex = -1; // focusable when a send is held and there is no button (an addition)
      box.textContent = pickupText();
      if (!adding) {
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'link-btn';
        go.textContent = L('Cambiar a recogido', 'Switch to pickup');
        go.addEventListener('click', () => {
          const radio = modeBox.querySelectorAll('input')[1];
          radio.checked = true;
          radio.dispatchEvent(new Event('change', { bubbles: true }));
          if (live) live.textContent = L('Cambiado a recogido en el mostrador.', 'Switched to pickup at the counter.');
          cartTitle.focus();
        });
        box.append(' ', go);
      }
      list.prepend(box);
      if (say && live) live.textContent = pickupText();
    }

    // ----- limited-menu days (config.specialDays[date].menu: Dec 21–23 and 28–30 sell only pizza, wings and Mexican food) -----
    // The cart lines whose station is not sold on the order's date (an addition keeps the date of the order it adds to): { iso, ml, names } or null.
    // Same idea as the pickup-only dishes above: a notice above the cart, the date field's own message, and check() holds the send.
    function menuClash() {
      const iso = orderISO(), ml = iso && TFC.time.menuLimit ? TFC.time.menuLimit(iso) : null;
      if (!ml) return null;
      const names = [...new Set(cart.filter((l) => { const it = allItems[l.id]; return it && !ml.stations.includes(it.station.id); }).map((l) => tr(l.name)))];
      return names.length ? { iso, ml, names: names.join(', ') } : null;
    }
    function menuText(c) {
      const day = fmtDay(c.iso);
      return adding
        ? L(`El ${day} servimos un menú limitado (${c.ml.only}) y ${c.names} no está en él. Quítalo de esta adición y haz un pedido aparte para otra fecha.`,
          `On ${day} we serve a limited menu (${c.ml.only}) and ${c.names} is not on it. Remove it from this addition and place a separate order for another date.`)
        : L(`El ${day} servimos un menú limitado (${c.ml.only}). Quita ${c.names} de tu pedido o elige otra fecha.`,
          `On ${day} we serve a limited menu (${c.ml.only}). Remove ${c.names} from your order or choose another date.`);
    }
    function drawMenuNotice(say) {
      const old = list.querySelector('[data-menu-notice]');
      if (old) old.remove();
      const c = menuClash();
      if (!c) return;
      const box = document.createElement('p');
      box.className = 'field-error cart-notice';
      box.dataset.menuNotice = '';
      box.tabIndex = -1; // focusable when a send is held and there is no button (an addition)
      box.textContent = menuText(c);
      if (!adding) {
        const go = document.createElement('button');
        go.type = 'button';
        go.className = 'link-btn';
        go.textContent = L('Cambiar la fecha', 'Change the date');
        go.addEventListener('click', () => { date.scrollIntoView(scrollOpts()); date.focus({ preventScroll: true }); });
        box.append(' ', go);
      }
      list.prepend(box);
      if (say && live) live.textContent = menuText(c);
    }

    // No delivery for the order's date (TFC.noDelivery: the holiday weeks of config.noDelivery, or the owner's switch config.deliveryPaused):
    // the Delivery option stays visible but can't be chosen; pickup keeps working. The switch also shows a notice (the holiday weeks have
    // theirs in the page). An addition to a delivery order already sent keeps its frozen details.
    const pauseBanner = document.createElement('div');
    function syncDelivery() {
      const [dIn, pIn] = modeBox.querySelectorAll('input');
      if (!dIn || !pIn) return;
      if (!orderISO() && !C.deliveryPaused) return; // a cleared date: keep the choice (the required date field blocks sending)
      const off = TFC.noDelivery(orderISO());
      dIn.disabled = off; dIn.required = !off; pIn.required = off;
      if (off && dIn.checked && !adding) { dIn.checked = false; pIn.checked = true; }
      if (!C.deliveryPaused) return;
      const tel = C.phone ? ` ${L('Llámanos al', 'Call us at')} <a href="tel:${esc(C.phone.replace(/[^+\d]/g, ''))}">${esc(C.phone)}</a>.` : '';
      pauseBanner.className = 'notice';
      pauseBanner.setAttribute('role', 'status');
      pauseBanner.dataset.deliveryPaused = '';
      pauseBanner.innerHTML = `<span class="notice-icon" aria-hidden="true">⏸️</span><div><strong>${L('El delivery está en pausa por ahora.', 'Delivery is paused for now.')}</strong> <span>${L('Tenemos mucha demanda en la cocina. Puedes pedir para recoger en el mostrador.', 'The kitchen is very busy. You can still order for pickup at the counter.')}${tel}</span></div>`;
      if (!pauseBanner.isConnected) form.insertAdjacentElement('beforebegin', pauseBanner);
    }

    // ----- date + time windows (built from the opening hours in config) -----
    const win = form.querySelector('[name=ventana]');
    const date = form.querySelector('[name=fecha]');
    const winHint = form.querySelector('[data-window-hint]');
    const T = TFC.time;
    const nowMin = () => { const p = prParts(); return +p.hour * 60 + +p.minute; };
    const plural = (n) => (TFC.lang() === 'en' ? n + 's' : (n.endsWith('s') ? n : n + 's'));
    // ----- station hours (config.stationHours): pizzas only from 10:30 AM, so a cart with pizza only offers windows inside those hours -----
    // The hours that every limited station/dish in the cart shares (open = latest start, close = earliest end), or null.
    function cartLimit(iso) {
      let lim = null;
      const day = iso || orderISO(); // station hours can differ on a special day (config.specialDays): the date asked for, else the order's (an addition keeps its own)
      cart.forEach((l) => {
        const it = allItems[l.id];
        if (!it) return;
        [it.station.id, l.id].forEach((k) => {
          const h = TFC.time.stationHours(k, day);
          if (!h) return;
          if (!lim) lim = { open: h.open, close: h.close, labels: [h.label] };
          else {
            lim.open = Math.max(lim.open, h.open); lim.close = Math.min(lim.close, h.close);
            if (!lim.labels.includes(h.label)) lim.labels.push(h.label);
          }
        });
      });
      if (!lim) return null;
      lim.last = lim.close - C.lastCallMinutesBeforeClose; // windows end by then, like the opening hours' last call
      lim.text = TFC.time.fmtRange(lim.open, lim.close); // «10:30 AM – 3:00 PM» (labels, parentheses)
      const f12 = TFC.time.fmt12, one = (m) => Math.floor(m / 60) % 12 === 1; // «a la 1:00 PM», «a las 2:00 PM» → «a 2:00 PM» like the signs
      lim.span = L(`de${one(lim.open) ? ' la' : ''} ${f12(lim.open)} a${one(lim.close) ? ' la' : ''} ${f12(lim.close)}`, `from ${f12(lim.open)} to ${f12(lim.close)}`); // in sentences
      lim.who = lim.labels.join(L(' y ', ' and '));
      lim.Who = lim.who.charAt(0).toUpperCase() + lim.who.slice(1);
      return lim;
    }
    // A window from `s` to `e` (minutes) outside the limit.
    const outOf = (lim, s, e) => s < lim.open || e > lim.last;
    // An addition keeps the time of the order it adds to: a pizza can't join an order for 8:00 AM.
    const addonOut = (lim) => !!(lim && sent.f && sent.start != null && outOf(lim, sent.start, sent.end));
    // Re-draw the time windows after the cart changed and rebuild the cart's station-hours notice.
    function syncLimit() {
      limitNotice = ''; limitNoticeText = '';
      const lim = cartLimit();
      if (adding) {
        if (addonOut(lim)) {
          const when = tr(sent.f.ventana);
          limitNoticeText = L(`${lim.Who} se sirven ${lim.span} y la hora de tu pedido (${when}) queda fuera de ese horario. Quita ${lim.who} de esta adición y haz un pedido aparte con otra hora.`,
            `${lim.Who} are served ${lim.span} and your order's time (${when}) is outside those hours. Remove ${lim.who} from this addition and place a separate order for another time.`);
          limitNotice = esc(limitNoticeText);
        }
        return;
      }
      if (!winReady) return;
      renderWindows();
      if (lim && win.dataset.goneOut && !win.value) {
        const old = tr(win.dataset.gone);
        limitNoticeText = L(`${lim.Who} se sirven ${lim.span}, así que la hora que habías elegido (${old}) ya no sirve. Elige otra hora.`,
          `${lim.Who} are served ${lim.span}, so the time you had chosen (${old}) no longer works. Choose another time.`);
        limitNotice = esc(L(`${lim.Who} se sirven ${lim.span}, así que la hora que habías elegido (${old}) ya no sirve. `, `${lim.Who} are served ${lim.span}, so the time you had chosen (${old}) no longer works. `))
          + `<a href="#d-ventana" data-go-window>${esc(L('Elige otra hora', 'Choose another time'))}</a>.`;
      }
    }
    function availability(iso) {
      const dow = parseISO(iso).getDay();
      const h = T.hoursOn ? T.hoursOn(iso) : T.dayHours(dow); // the day's own hours (config.specialDays) or its weekday's
      if (!h) return { closed: true, soon: !!T.dayState && T.dayState(dow) === 'soon', slots: [], open: 0, storeOpen: 0, lim: null };
      const off = T.closedDate ? T.closedDate(iso) : null; // a holiday (config.closedDates)
      if (off) return { closed: true, holiday: off, soon: false, slots: [], open: 0, storeOpen: 0, lim: null };
      const today = iso === todayISO(0);
      const lim = cartLimit(iso);
      const wins = T.windows(h); // 30-minute windows on the clock; an opening at 5:45 AM adds a short «5:45 – 6:00 AM» first
      const final = wins.length ? wins[wins.length - 1].s : null;
      // A window needs orderLeadMinutes of notice, except the day's last one with config.lastWindowUntilClose (orderable until it
      // ends: last call 3:00 PM). TFC.time.sameDayUntil says the same in the «Pedidos para el mismo día» line.
      const slots = wins.map(({ s, e }) => {
        const lead = C.lastWindowUntilClose && s === final ? 0 : C.orderLeadMinutes;
        return { t: s, e, label: T.fmtRange(s, e), past: today && e <= nowMin() + lead, out: !!lim && outOf(lim, s, e) };
      });
      return {
        closed: false, slots, lim, hours: h, special: !!(T.special && T.special(iso)), menu: T.menuLimit ? T.menuLimit(iso) : null, // menu = the limited menu of that date (config.specialDays) or null
        open: slots.filter((x) => !x.past && !x.out).length,
        storeOpen: slots.filter((x) => !x.past).length, // what the day offers without the station-hours limit
      };
    }
    // The chosen window disappeared only because of the station hours (not because it passed).
    const goneByLimit = (a, label) => !!a.lim && a.slots.some((x) => x.label === label && x.out && !x.past);
    let winDay = '';
    // A day with its own hours or a limited menu (config.specialDays) says so first: «Ese día abrimos 9:00 AM – 1:30 PM con menú limitado: solo pizza, alitas y mexicano.»
    function hintText(a) {
      const own = !a.closed && a.special && a.hours
        ? L(`Ese día abrimos ${T.fmtRange(a.hours[0], a.hours[1])}${a.menu ? ` con ${a.menu.label.toLowerCase() || 'menú limitado'}: ${a.menu.only}.` : '.'} `,
          `That day we are open ${T.fmtRange(a.hours[0], a.hours[1])}${a.menu ? ` with a ${a.menu.label.toLowerCase() || 'limited menu'}: ${a.menu.only}.` : '.'} `) : '';
      return own + baseHint(a);
    }
    function baseHint(a) {
      const why = a.holiday && a.holiday.label ? ` (${a.holiday.label})` : '';
      return a.soon ? L('Ese día todavía no abrimos (próximamente).', 'We are not open that day yet (coming soon).')
        : a.closed ? L(`Ese día estamos cerrados${why}.`, `We are closed that day${why}.`)
        : a.open === 0 && a.lim && a.storeOpen > 0 ? L(`En esa fecha ya no quedan horas para ${a.lim.who} (${a.lim.text}); elige otra fecha.`, `No times left for ${a.lim.who} (${a.lim.text}) on that date; pick another date.`)
        : a.open === 0 ? L('Para hoy ya pasó la última llamada; elige otra fecha.', 'Today\'s last call has passed; pick another date.')
        : win.dataset.gone && !win.value && win.dataset.goneOut && a.lim ? L(`La hora que elegiste queda fuera del horario de ${a.lim.who} (${a.lim.text}); elige otra.`, `The time you chose is outside the hours for ${a.lim.who} (${a.lim.text}); please choose another.`)
        : win.dataset.gone && !win.value ? L('La hora que elegiste ya no está disponible; elige otra.', 'The time you chose is no longer available; please choose another.')
        : a.lim ? L(`${a.lim.Who} se sirven ${a.lim.span}: solo ves horas dentro de ese horario. Si hay algún cambio, te llamamos.`, `${a.lim.Who} are served ${a.lim.span}, so only times within those hours are shown. If anything changes, we'll call you.`)
        : L('Si hay algún cambio, te llamamos.', "If anything changes, we'll call you.");
    }
    function renderWindows() {
      // A time dropped only because of the station hours comes back by itself when the pizza leaves the cart (no limit any more).
      // While a pizza is still in the cart it is never picked again on its own: the customer chooses.
      const a = availability(date.value);
      const back = !win.value && win.dataset.goneOut && winDay === date.value ? win.dataset.gone || '' : '';
      const cur = win.value || (a.lim ? '' : back);
      const opts = [`<option value="">${L('Selecciona…', 'Choose…')}</option>`];
      // Windows outside the station hours are left out (a cart with pizza starts at 10:30 AM); the hint below says why.
      a.slots.forEach((x) => { if (!x.out) opts.push(`<option value="${esc(x.label)}"${x.past ? ' disabled' : ''}${x.label === cur ? ' selected' : ''}>${esc(x.label)}${x.past ? L(' (ya pasó)', ' (passed)') : ''}</option>`); });
      win.innerHTML = opts.join('');
      if (win.selectedIndex > 0 && win.options[win.selectedIndex].disabled) win.value = '';
      // The time the customer chose can disappear while the page stays open (it passed, last call came, or a pizza went into the cart).
      // Same day only: after a date change the empty choice is expected. Without this the only hint was a bare «Elige una opción.».
      if (cur && !win.value && winDay === date.value) {
        win.dataset.gone = cur;
        if (goneByLimit(a, cur)) win.dataset.goneOut = a.lim.text; else delete win.dataset.goneOut; // the hours text, for message()
      } else if (win.value || winDay !== date.value) { delete win.dataset.gone; delete win.dataset.goneOut; }
      else if (back && a.lim && !goneByLimit(a, back)) { delete win.dataset.gone; delete win.dataset.goneOut; } // allowed again: offer it, don't pick it
      // A time put back in code fires no change event: drop the red «elige otra» error a failed send left under the field.
      if (win.value && win.hasAttribute('aria-invalid')) {
        win.removeAttribute('aria-invalid'); win.removeAttribute('aria-describedby');
        const err = document.getElementById('err-' + win.name);
        if (err && err.dataset.dyn) err.remove();
      }
      if (!win.dataset.goneOut && limitNotice && !adding) dropLimitNotice(); // the cart's «elige otra hora» line no longer applies
      winDay = date.value;
      const dn = T.dayName(parseISO(date.value).getDay());
      if (date.value && a.holiday) date.setCustomValidity(L(`El ${fmtDate(date.value)} estamos cerrados${a.holiday.label ? ` (${a.holiday.label})` : ''}; elige otra fecha.`, `We're closed on ${fmtDate(date.value)}${a.holiday.label ? ` (${a.holiday.label})` : ''}; pick another date.`));
      else if (date.value && a.soon) date.setCustomValidity(L(`Los ${plural(dn)} todavía no abrimos (próximamente); elige otra fecha.`, `We're not open on ${plural(dn)} yet (coming soon); pick another date.`));
      else if (date.value && a.closed) date.setCustomValidity(L(`Los ${plural(dn)} estamos cerrados; elige otra fecha.`, `We're closed on ${plural(dn)}; pick another date.`));
      else if (date.value && !adding && menuClash()) date.setCustomValidity(menuText(menuClash())); // a limited-menu day and a dish that is not on it
      else date.setCustomValidity('');
      // The clash can be fixed by removing a dish (no change event on the date): drop the red message a failed send left under the date field.
      if (date.hasAttribute('aria-invalid') && date.validity.valid) {
        date.removeAttribute('aria-invalid'); date.removeAttribute('aria-describedby');
        const derr = document.getElementById('err-' + date.name);
        if (derr && derr.dataset.dyn) derr.remove();
      }
      winHint.textContent = hintText(a);
    }
    win.addEventListener('change', () => {
      delete win.dataset.gone; delete win.dataset.goneOut;
      winHint.textContent = hintText(availability(date.value));
      if (limitNotice && !adding) dropLimitNotice(); // a new time was chosen
    });
    function dropLimitNotice() {
      limitNotice = ''; limitNoticeText = '';
      const n = list.querySelector('[data-limit-notice]');
      if (n) n.remove();
    }
    // The first day that still has windows (after last call, or on a Sunday, that is the next open day).
    function firstOpenDay() {
      for (let i = 0; i <= C.maxAdvanceDays; i++) { const iso = todayISO(i); if (availability(iso).open > 0) return iso; }
      return todayISO(0);
    }
    date.min = todayISO(0);
    date.max = todayISO(C.maxAdvanceDays);
    date.value = firstOpenDay();
    // /delivery/?fecha=YYYY-MM-DD (the home promo banner): start on that day when it can take orders; anything else is ignored.
    const want = new URLSearchParams(location.search).get('fecha') || '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(want) && want >= date.min && want <= date.max && availability(want).open > 0) date.value = want;
    date.addEventListener('change', () => { syncDelivery(); applyMode(); drawPickupNotice(); renderWindows(); refreshTotals(); drawMenuNotice(true); fitStation(); redrawPicker(); }); // the weekly promotion and the limited menu (config.specialDays) follow the chosen date
    winReady = true;
    // A phone can keep this page open for hours: re-check the calendar and the windows before sending and on coming back.
    function refreshDates(moveOn) {
      date.min = todayISO(0);
      date.max = todayISO(C.maxAdvanceDays);
      const moved = !!(moveOn && date.value && date.value < date.min);
      if (moved) { date.value = firstOpenDay(); win.value = ''; }
      syncDelivery(); applyMode();
      renderWindows();
      refreshTotals();
      if (moved) { drawMenuNotice(); fitStation(); redrawPicker(); } // the new date may be a limited-menu day: the picker and the cart notice follow it
    }
    // At submit a past date gets the normal error: never send a day the customer didn't choose.
    form.addEventListener('submit', () => refreshDates(false)); // registered before wireSubmit's handler, so it runs first
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDates(true); });
    window.addEventListener('pageshow', (e) => { if (e.persisted) refreshDates(true); });

    // ----- static chip groups (re-rendered on language toggle, selection kept) -----
    const pay = form.querySelector('[data-payment]');
    const renderStatic = () => {
      renderChips(modeBox, 'modalidad', C.fulfillmentOptions, 'radio', true);
      // In the weeks without delivery start on pickup, even when the first open day is past them (a customer can still pick delivery then).
      if (!modeBox.querySelector('input:checked')) modeBox.querySelectorAll('input')[TFC.pickupWeeks() ? 1 : 0].checked = true;
      syncDelivery();
      renderChips(pay, 'pago', C.paymentOptions, 'radio', true);
      applyMode();
      renderWindows();
    };
    renderStatic();
    document.addEventListener('tfc:lang', () => { renderStatic(); renderPicker(); renderCart(); });
    // A redraw the customer did not ask for (dates, sheet prices) keeps the list where they had it (on a desktop .pick-list is a scroll box)
    // and the keyboard focus on the same button.
    const redrawPicker = () => {
      const oldList = picker.querySelector('.pick-list');
      const scrollTop = oldList ? oldList.scrollTop : 0;
      const a = document.activeElement;
      const focusSel = a && picker.contains(a) ? (a.dataset.add ? `[data-add="${a.dataset.add}"]` : a.dataset.station ? `[data-station="${a.dataset.station}"]` : '') : '';
      renderPicker();
      const newList = picker.querySelector('.pick-list');
      if (newList) newList.scrollTop = scrollTop;
      if (focusSel) { const el = picker.querySelector(focusSel); if (el) el.focus({ preventScroll: true }); }
    };
    // The price-drop dates (config.priceDrop) started or ended while the page was open: redraw the «Nuevo precio» tags (display only).
    document.addEventListener('tfc:drop', redrawPicker);
    // A new Puerto Rico day while the page was open (site.js resync): the «Nuevo» tag of config.newDish ends with its `until` date, and a
    // dish held back until its `from` date appears. Re-index first, so that dish can be added (a day change only adds dishes: the cart is
    // not touched).
    document.addEventListener('tfc:day', () => { indexItems(); redrawPicker(); });
    // Sheet prices arrived or changed (prices.js): re-index, drop what the owner hid, clear options no longer offered,
    // redraw the picker (keeping its scroll and focus) and the cart, and tell the customer what changed.
    document.addEventListener('tfc:prices', () => {
      const before = cart.map((l) => linePrice(l));
      indexItems();
      const gone = [], cleared = [];
      for (let i = cart.length - 1; i >= 0; i--) {
        const l = cart[i], it = allItems[l.id];
        if (!it || it.available === false) { gone.unshift(l); cart.splice(i, 1); continue; }
        (it.options || []).forEach((o) => {
          if (o.hidden) { l.opts[o.key] = autoValue(o); return; }
          if (l.opts[o.key] && !o.choices.includes(l.opts[o.key])) { l.opts[o.key] = ''; cleared.push(l); }
        });
        normalizeLine(it, l); // e.g. a pizza whose «Mitad y mitad» was just cleared drops its two halves
      }
      redrawPicker();
      const after = cart.map((l) => linePrice(l));
      const repriced = !gone.length && !cleared.length && before.some((p, i) => p !== after[i]);
      const goneNote = gone.length ? L(`${gone.map((l) => tr(l.name)).join(', ')}: ya no está disponible y se quitó de tu pedido.`, `${gone.map((l) => tr(l.name)).join(', ')}: no longer available, removed from your order.`) : '';
      const clearedNote = cleared.length ? L('Una opción de tu pedido ya no está disponible; elige otra.', 'An option in your order is no longer available; choose another.') : '';
      if (goneNote || clearedNote) cartNotice = [goneNote, clearedNote].filter(Boolean).join(' '); // both can happen at once (a drink hidden that was an extra line AND a plate's drink)
      else if (repriced) cartNotice = L('Los precios se actualizaron; revisa tu pedido.', 'Prices were updated; please review your order.');
      renderCart();
      if (cartNotice && live) live.textContent = cartNotice;
    });

    // ----- remember me (this phone only) -----
    const remember = form.querySelector('[name=recordar]');
    try {
      let saved = JSON.parse(localStorage.getItem(REMEMBER_KEY) || 'null');
      if (saved && Date.now() - (saved.t || 0) > REMEMBER_DAYS * 864e5) { localStorage.removeItem(REMEMBER_KEY); saved = null; }
      if (saved) { REMEMBER_FIELDS.forEach((k) => { if (saved[k] && form[k] && !form[k].value) form[k].value = saved[k]; }); if (remember) remember.checked = true; }
    } catch (e) { /* storage unavailable */ }
    if (remember) remember.addEventListener('change', () => { if (!remember.checked) { try { localStorage.removeItem(REMEMBER_KEY); } catch (e) { /* storage unavailable */ } } });

    restoreCart();
    fitStation();
    renderPicker();
    renderCart();
    if (cartNotice && live) live.textContent = cartNotice; // after renderCart(): announce() rewrites the live region

    // ----- adding to an order that was already sent (until the owner confirms it) -----
    // The confirmation screen offers «Añadir algo a este pedido»: the form comes back showing only the picker, the cart and the
    // notes; the contact details, place, time and payment of the sent order are reused and the email arrives marked «➕ ADICIÓN».
    const done = document.querySelector('[data-form-done]');
    const banner = form.querySelector('[data-addon-banner]');
    function renderBanner() {
      if (!adding || !sent.f) return;
      const f = sent.f;
      const where = isPickup() ? L('recogido en el mostrador', 'pickup at the counter') : esc(f.entrega);
      const tel = C.phone ? `<a href="tel:${esc(C.phone.replace(/[^+\d]/g, ''))}">${esc(C.phone)}</a>` : '';
      banner.querySelector('[data-addon-text]').innerHTML = L(
        `Estás añadiendo al pedido <strong>${esc(sent.ref)}</strong> (${esc(fmtDate(f.fecha))} · ${esc(tr(f.ventana))} · ${where}). Se envía aparte, marcado como adición, con tus mismos datos y forma de pago (${esc(tr(f.pago))}). Si tu pedido ya está listo o en camino${tel ? `, mejor llámanos al ${tel}` : ', mejor llámanos'}.`,
        `You are adding to order <strong>${esc(sent.ref)}</strong> (${esc(fmtDate(f.fecha))} · ${esc(tr(f.ventana))} · ${where}). It is sent separately, marked as an addition, with your same details and payment method (${esc(tr(f.pago))}). If your order is already ready or on its way${tel ? `, better call us at ${tel}` : ', better call us'}.`);
    }
    function endAddon() { adding = false; form.classList.remove('is-addon'); banner.hidden = true; renderPicker(); } // the pizza-hours note follows the mode
    function startAddon() {
      if (!sent.f) return;
      adding = true;
      form.classList.add('is-addon');
      fitStation(); // the sent order's date may be a limited-menu day: open on a station that is sold
      renderPicker();
      cart.length = 0; saveCart(); renderCart();
      form.querySelector('[name=notas]').value = ''; // the notes of the sent order are already with the owner
      form.querySelector('[data-form-error]').hidden = true;
      cartErr.hidden = true; cartNotice = ''; // nothing stale from the previous order
      toast.hidden = true; clearTimeout(toastTimer);
      banner.hidden = false;
      renderBanner();
      done.hidden = true;
      form.hidden = false;
      banner.scrollIntoView(scrollOpts('start'));
      banner.focus({ preventScroll: true }); // keyboard/screen-reader users land on «estás añadiendo al pedido…» instead of the page top
    }
    function cancelAddon() {
      if (form.querySelector('[type=submit]').disabled) return; // a send is in flight
      endAddon();
      cart.length = 0; saveCart(); renderCart();
      cartErr.hidden = true; cartNotice = '';
      toast.hidden = true; clearTimeout(toastTimer);
      form.hidden = true;
      done.hidden = false;
      done.focus({ preventScroll: true });
    }
    done.querySelectorAll('[data-add-more]').forEach((b) => b.addEventListener('click', startAddon));
    banner.querySelectorAll('[data-addon-cancel]').forEach((b) => b.addEventListener('click', cancelAddon));
    document.addEventListener('tfc:lang', renderBanner);

    wireSubmit(form, {
      what: 'pedido',
      check(fieldsOk) {
        resent = '';
        if (!cart.length) {
          cartErr.hidden = false;
          if (fieldsOk) { cartErr.scrollIntoView(scrollOpts()); cartTitle.focus({ preventScroll: true }); }
          return false;
        }
        if (pickupClash()) { // a pickup-only dish on a delivery order (or added to one): the notice above the cart says what to do
          drawPickupNotice();
          if (live) live.textContent = pickupText();
          // Bring the notice itself into view (centring the whole list would push it off screen on a longer order) and focus its button.
          const note = list.querySelector('[data-pickup-notice]');
          if (fieldsOk && note) { note.scrollIntoView(scrollOpts()); (note.querySelector('button') || note).focus({ preventScroll: true }); }
          return false;
        }
        if (menuClash()) { // a dish that is not on the limited menu of the order's date: the notice above the cart says what to do
          drawMenuNotice();
          if (live) live.textContent = menuText(menuClash());
          const note = list.querySelector('[data-menu-notice]');
          if (fieldsOk && note) { note.scrollIntoView(scrollOpts()); (note.querySelector('button') || note).focus({ preventScroll: true }); }
          return false;
        }
        if (adding && addonOut(cartLimit())) { // e.g. a pizza added to an order for 8:00 AM: the notice above the cart (syncLimit) says what to do
          // No renderCart() here: validate() just marked the cart lines and moved focus; rebuilding the cart would wipe both.
          if (!list.querySelector('[data-limit-notice]') && fieldsOk) renderCart();
          if (live && limitNoticeText) live.textContent = limitNoticeText;
          if (fieldsOk) { list.scrollIntoView(scrollOpts()); cartTitle.focus({ preventScroll: true }); }
          return false;
        }
        if (!adding && fieldsOk) {
          const sig = orderSig();
          const prev = lastOrder(sig);
          if (prev && prev.done && againOk !== sig) { // the same order already reached the kitchen from this phone within the hour: almost surely sent twice by mistake
            const mins = Math.max(1, Math.round((Date.now() - prev.t) / 60000));
            const box = form.querySelector('[data-form-error]');
            box.classList.add('is-info');
            box.hidden = false;
            box.innerHTML = L(
              `<strong>Este mismo pedido ya está confirmado</strong> (número ${esc(prev.ref)}, hace ${mins} min): no tienes que enviarlo otra vez. Si de verdad lo quieres otra vez, como un pedido aparte (se prepara dos veces), toca «Enviar pedido» de nuevo.`,
              `<strong>This same order is already confirmed</strong> (number ${esc(prev.ref)}, ${mins} min ago): you don't need to send it again. If you really want it again, as a separate order (it will be made twice), tap “Send order” again.`);
            box.scrollIntoView(scrollOpts());
            box.focus();
            againOk = sig;
            return false;
          }
          if (prev && !prev.done) resent = prev.ref; // its send never got through (page reloaded or closed, or a sure «no»): same number
        }
        return true;
      },
      payload() {
        const live = fields(form);
        // An addition reuses everything the customer sent with the order (frozen at send time: the date/time windows may have
        // moved on since) and takes only the new items and notes from the form.
        const f = adding ? { ...sent.f, notas: live.notas || '' } : live;
        const pickup = isPickup();
        const emp = needsEmployee();
        let ref;
        if (adding) {
          // From what the email will say (optsText = the kitchen's text), not the raw line: «sin …» boxes left ticked under «Con todo»
          // must not make a retry look like a different addition.
          const key = JSON.stringify([cart.map((l) => [l.id, l.qty, optsText(l, true), l.note]), f.notas]);
          if (sent.tried && sent.tryKey !== key) sent.adds += 1; // another addition after a failed attempt: burn the number the first one may have used
          sent.tried = true; sent.tryKey = key;
          ref = `${sent.ref}-A${sent.adds + 1}`;
        } else {
          if (resent) pendingRefs[pickup ? 'R' : 'D'] = resent;
          ref = refFor(pickup ? 'R' : 'D');
        }
        const shortDate = parseISO(f.fecha).toLocaleDateString('es-PR', { weekday: 'short', day: 'numeric', month: 'short' });
        const when = `${fmtDate(f.fecha)} · ${f.ventana}`;
        const pickupPlace = L('Tu Food Court, food court de Metro Medical Center', 'Tu Food Court, Metro Medical Center food court');
        const t = totals();
        const subtotalEs = `${TFC.money(t.sum)} sin IVU${t.unpriced ? ' (sin los artículos a precio de mostrador)' : ''}`;
        const subtotalEn = `${TFC.money(t.sum)} before IVU${t.unpriced ? ' (items at counter price not included)' : ''}`;
        const payload = {
          _subject: adding
            ? (pickup ? `➕ ADICIÓN a ${sent.ref} (recogido) — ${f.nombre} · ${shortDate} · ${f.ventana}` : `➕ ADICIÓN a ${sent.ref} — ${f.nombre} (${f.departamento}) · ${shortDate} · ${f.ventana}`)
            : pickup
            ? `🥡 Recogido ${ref} — ${f.nombre} · ${shortDate} · ${f.ventana}`
            : `🛵 Delivery MMC ${ref} — ${f.nombre} (${f.departamento}) · ${shortDate} · ${f.ventana}`,
          _template: 'table',
          _captcha: 'false',
          _honey: '', // never sent filled: FormSubmit would silently drop the order (see «Posible robot» below)
          Referencia: ref,
          ...(f._honey ? { 'Posible robot': ROBOT_NOTE } : {}),
          ...(resent ? { Aviso: 'este mismo pedido ya se había intentado enviar desde este teléfono: si ya tienes esta Referencia, es el mismo pedido' } : {}),
          ...(adding ? { 'Adición a': `${sent.ref} (pedido ya enviado: esto se SUMA a ese pedido)` } : {}),
          Tipo: (adding ? 'ADICIÓN a un pedido ya enviado — ' : '') + (pickup ? 'Recogido en el mostrador' : 'Delivery — empleado Metro Medical Center'),
          Nombre: f.nombre,
          'Teléfono': f.telefono,
          email: f.email,
        };
        if (emp) { payload['Núm. empleado'] = f.empleado_id; payload.Departamento = f.departamento; }
        if (!pickup) { payload['Entregar en'] = f.entrega; payload['Extensión'] = f.extension || ''; }
        Object.assign(payload, {
          Fecha: `${f.fecha} (${fmtDate(f.fecha, 'es-PR')})`,
          Hora: f.ventana,
          Pago: f.pago,
          'Artículos': String(count()),
          [adding ? 'Subtotal de esta adición' : 'Subtotal']: subtotalEs,
        });
        if (cart.some((l) => typeof linePrice(l) === 'number' && promoLine(l))) {
          payload['Promo aplicada'] = `${TFC.promoName(true)} (${TFC.promoLabel(true)}): ya está descontada en las líneas marcadas «promo»`;
        }
        // One row per line so the email table stays readable.
        cart.forEach((l, i) => { payload[`Pedido ${i + 1}`] = lineText(l, true); });
        payload.Notas = f.notas || '';
        if (emp) payload['Confirmó ser empleado(a) de MMC'] = f.confirmo_empleado ? 'Sí' : 'No';
        Object.assign(payload, {
          Idioma: TFC.lang(),
          Origen: source(),
          _autoresponse: L(
            `¡Gracias, ${cleanName(f.nombre)}! Tu ${adding ? `adición ${ref} al pedido ${sent.ref}` : `pedido ${ref}`} está ${adding ? 'confirmada' : 'confirmado'}.\n\n${adding ? 'Lo que añadiste' : 'Pedido'}:\n${cart.map((l) => '• ' + lineText(l, false)).join('\n')}\n\n${pickup ? 'Recoger en' : 'Entrega'}: ${pickup ? pickupPlace : clean(f.entrega, 80)} — ${when}\n${adding ? 'Subtotal de esta adición' : 'Subtotal'}: ${subtotalEs}\nPago ${pickup ? 'al recoger' : 'al recibir'}: ${f.pago}\n\nNo tienes que hacer nada más; si hay algún cambio, te llamamos.${emp ? ' Recuerda tener tu identificación de empleado a la mano.' : ''}\n\n— Tu Food Court · Metro Medical Center`,
            `Thanks, ${cleanName(f.nombre)}! Your ${adding ? `addition ${ref} to order ${sent.ref}` : `order ${ref}`} is confirmed.\n\n${adding ? 'What you added' : 'Order'}:\n${cart.map((l) => '• ' + lineText(l, false)).join('\n')}\n\n${pickup ? 'Pick up at' : 'Deliver to'}: ${pickup ? pickupPlace : clean(f.entrega, 80)} — ${when}\n${adding ? 'Subtotal of this addition' : 'Subtotal'}: ${subtotalEn}\nPay ${pickup ? 'at pickup' : 'on delivery'}: ${f.pago}\n\nThere's nothing else you need to do; if anything changes, we'll call you.${emp ? ' Please have your employee ID ready.' : ''}\n\n— Tu Food Court · Metro Medical Center`),
        });
        const summaryHtml = `${adding ? `<p><strong>${L('Adición al pedido', 'Addition to order')}:</strong> ${esc(sent.ref)}</p>` : ''}<ul>${cart.map((l) => { const p = linePrice(l); return `<li>${esc(l.qty)} × ${esc(tr(l.name))}${optsText(l, false) ? ` (${esc(optsText(l, false))})` : ''}${p == null ? '' : ` — ${TFC.money(p)}`}${esc(promoNote(l, false))}${l.note ? ` · ${esc(l.note)}` : ''}</li>`; }).join('')}</ul>
          <p><strong>${adding ? L('Subtotal de esta adición', 'Subtotal of this addition') : 'Subtotal'}:</strong> ${esc(L(subtotalEs, subtotalEn))}</p>
          <p><strong>${pickup ? L('Recoger en', 'Pick up at') : L('Entrega', 'Deliver to')}:</strong> ${esc(pickup ? pickupPlace : f.entrega)} · ${esc(fmtDate(f.fecha))} · ${esc(tr(f.ventana))}</p>`;
        // The window's start and end (minutes), so a later addition can respect config.stationHours.
        const slot = adding ? null : availability(f.fecha).slots.find((x) => x.label === f.ventana);
        const start = slot ? slot.t : null, end = slot ? slot.e : null;
        const sig = adding ? '' : orderSig();
        if (sig) keepLast({ sig, ref, t: Date.now(), done: false });
        return { payload, summaryHtml, plain: plainText(payload), f, addon: adding, start, end, sig };
      },
      // FormSubmit took it (or may well have): only now does this phone remember the order as done (see lastOrder).
      delivered(built) {
        if (!built.addon) keepLast({ sig: built.sig, ref: built.payload.Referencia, t: Date.now(), done: true });
      },
      after(built) {
        if (built.addon) { sent.adds += 1; sent.tried = false; } // «-A1», «-A2»… for several additions to the same order
        else {
          sent.ref = built.payload.Referencia; sent.f = built.f; sent.adds = 0; sent.tried = false; sent.start = built.start; sent.end = built.end;
        }
        endAddon();
        toast.hidden = true; clearTimeout(toastTimer); // the «Elegir opciones» toast must not stay over the confirmation
        try {
          if (remember && remember.checked) {
            const o = { t: Date.now() }; REMEMBER_FIELDS.forEach((k) => { o[k] = form[k].value; });
            localStorage.setItem(REMEMBER_KEY, JSON.stringify(o));
          } else localStorage.removeItem(REMEMBER_KEY);
        } catch (e) { /* storage unavailable */ }
        cart.length = 0; // a language toggle behind the confirmation must not save the sent order again
        try { sessionStorage.removeItem(CART_KEY); } catch (e) { /* storage unavailable */ }
      },
    });
  }

  // =====================================================================
  // CATERING
  // =====================================================================
  function initCatering(form) {
    const date = form.querySelector('[name=fecha_evento]');
    const time = form.querySelector('[name=hora]');
    const leadHours = Number(C.cateringLeadHours) || 0;
    const earliest = () => new Date(Date.now() + leadHours * 3600 * 1000);
    const isoOf = (d) => { const p = prParts(d); return `${p.year}-${p.month}-${p.day}`; };
    date.min = isoOf(earliest());
    // The lead time applies to the service date AND time: a request for the earliest allowed day
    // must still be at least `leadHours` ahead of the chosen service hour.
    const checkLead = () => {
      time.setCustomValidity('');
      if (!date.value || !time.value) return;
      const service = new Date(`${date.value}T${time.value}:00-04:00`); // Puerto Rico is UTC-4 all year
      if (Number.isNaN(service.getTime())) return;
      if (service < earliest()) {
        time.setCustomValidity(L(
          `Necesitamos al menos ${leadHours} horas de anticipación. Escoge otra fecha u hora de servicio.`,
          `We need at least ${leadHours} hours' notice. Choose another service date or time.`));
      }
    };
    ['change', 'input'].forEach((ev) => { date.addEventListener(ev, checkLead); time.addEventListener(ev, checkLead); });
    form.addEventListener('submit', checkLead); // registered before wireSubmit's handler, so it runs first
    // The notice text is re-rendered on language toggle, so re-bind the number each time.
    const bindNumbers = () => {
      document.querySelectorAll('[data-lead]').forEach((el) => { el.textContent = leadHours; });
    };
    bindNumbers();
    document.addEventListener('tfc:lang', bindNumbers);

    const where = form.querySelectorAll('[name=lugar_tipo]');
    const addr = form.querySelector('[data-address]');
    const addrInput = addr.querySelector('input');
    const syncAddr = () => {
      const v = form.querySelector('[name=lugar_tipo]:checked')?.value;
      const outside = v === 'Fuera de Metro Medical Center';
      addr.querySelector('label span').textContent = outside ? L('Dirección del evento', 'Event address') : L('Edificio / piso / salón', 'Building / floor / room');
      addrInput.setAttribute('autocomplete', outside ? 'street-address' : 'off');
      addrInput.required = true;
    };
    where.forEach((r) => r.addEventListener('change', syncAddr));
    document.addEventListener('tfc:lang', syncAddr);
    syncAddr();

    // «¡No cotizamos! Danos tu presupuesto»: the customer's total budget, with a live per-person estimate under it.
    const budget = form.querySelector('[name=presupuesto]');
    const guests = form.querySelector('[name=invitados]');
    const perOut = form.querySelector('[data-per-person]');
    // Whole cents ÷ guests, then floor: exact (230 ÷ 25 = $9.20, not $9.19 as (b / g) * 100 gives in floating point).
    const perPerson = (b, g) => { b = Number(b); g = Number(g); return b > 0 && Number.isFinite(b) && Number.isInteger(g) && g >= 1 ? Math.floor(Math.round(b * 100) / g + 1e-9) / 100 : null; };
    const amount = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
    const showPer = () => {
      if (!perOut) return;
      const pp = budget.validity.valid && guests.validity.valid ? perPerson(budget.value, guests.value) : null; // no estimate next to an invalid number
      perOut.textContent = pp == null ? '' : L(`≈ ${TFC.money(pp)} por persona`, `≈ ${TFC.money(pp)} per person`);
    };
    if (budget && guests) {
      ['input', 'change'].forEach((ev) => { budget.addEventListener(ev, showPer); guests.addEventListener(ev, showPer); });
      document.addEventListener('tfc:lang', showPer);
      showPer();
    }

    const stationsBox = form.querySelector('[data-stations-error]');
    form.querySelectorAll('[name=estaciones]').forEach((c) => c.addEventListener('change', () => { if (form.querySelectorAll('[name=estaciones]:checked').length) stationsBox.hidden = true; }));
    wireSubmit(form, {
      what: 'solicitud',
      check(fieldsOk) {
        const any = form.querySelectorAll('[name=estaciones]:checked').length > 0;
        stationsBox.hidden = any;
        if (!any && fieldsOk) { stationsBox.scrollIntoView(scrollOpts()); form.querySelector('[name=estaciones]').focus({ preventScroll: true }); }
        return any;
      },
      payload() {
        const f = fields(form);
        const ref = refFor('C');
        const total = f.presupuesto ? amount(f.presupuesto) : '';
        const pp = perPerson(f.presupuesto, f.invitados);
        const payload = {
          _subject: `🍽️ Catering ${ref} — ${f.nombre} · ${f.invitados} pers.${total ? ' · ' + total : ''} · ${f.fecha_evento}`,
          _template: 'table',
          _captcha: 'false',
          _honey: '',
          Referencia: ref,
          ...(f._honey ? { 'Posible robot': ROBOT_NOTE } : {}),
          Tipo: 'Catering a presupuesto del cliente',
          Nombre: f.nombre,
          'Teléfono': f.telefono,
          email: f.email,
          'Contactar por': f.contacto_pref,
          'Organización': f.organizacion || '',
          'Tipo de evento': f.tipo_evento,
          'Fecha del evento': `${f.fecha_evento} (${fmtDate(f.fecha_evento, 'es-PR')})`,
          Hora: fmtTime(f.hora, 'es-PR'),
          Personas: f.invitados,
          Lugar: `${f.lugar_tipo} — ${f.direccion}`,
          Servicio: f.servicio,
          Estaciones: f.estaciones,
          'Presupuesto total': total || 'No indicado',
          'Por persona (aprox.)': pp == null ? '' : TFC.money(pp),
          'Alergias / restricciones': f.dietas || '',
          Notas: f.notas || '',
          Idioma: TFC.lang(),
          Origen: source(),
          _autoresponse: L(
            `¡Gracias, ${cleanName(f.nombre)}! Recibimos tu solicitud de catering ${ref}: ${f.tipo_evento}, ${fmtDate(f.fecha_evento)} a las ${fmtTime(f.hora)}, ${f.invitados} personas${total ? ', presupuesto ' + total : ''} (${f.estaciones}; ${f.servicio}).\n\nTe contactamos dentro de 1 día laborable por ${f.contacto_pref} con ${total ? 'el menú para tu presupuesto' : 'una propuesta de menú'}.\n\n— Tu Food Court · Metro Medical Center`,
            `Thanks, ${cleanName(f.nombre)}! We received your catering request ${ref}: ${f.tipo_evento}, ${fmtDate(f.fecha_evento)} at ${fmtTime(f.hora)}, ${f.invitados} guests${total ? ', budget ' + total : ''} (${f.estaciones}; ${f.servicio}).\n\nWe'll contact you within 1 business day via ${f.contacto_pref} with ${total ? 'the menu for your budget' : 'a menu proposal'}.\n\n— Tu Food Court · Metro Medical Center`),
        };
        const summaryHtml = `<p><strong>${esc(tr(f.tipo_evento))}</strong> · ${esc(fmtDate(f.fecha_evento))} · ${esc(fmtTime(f.hora))} · ${esc(f.invitados)} ${L('personas', 'guests')}</p>
          <p>${f.estaciones.split(', ').map((s) => esc(tr(s))).join(', ')} · ${esc(tr(f.servicio))}</p>
          ${total ? `<p><strong>${L('Tu presupuesto', 'Your budget')}:</strong> ${esc(total)}${pp == null ? '' : ` (≈ ${esc(TFC.money(pp))} ${L('por persona', 'per person')})`}</p>` : ''}
          <p><strong>${L('Te contactamos por', 'We contact you by')}:</strong> ${esc(tr(f.contacto_pref))}</p>`;
        return { payload, summaryHtml, plain: plainText(payload) };
      },
    });
  }

  const d = document.querySelector('form[data-form=delivery]');
  if (d) initDelivery(d);
  const c = document.querySelector('form[data-form=catering]');
  if (c) initCatering(c);
})();
