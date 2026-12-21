// Alyssa's Witchy Workings: the management sections.
// Mechanisms (how a spell works), Supply types, Casting steps (the default checklist for new workings)
// and Settings (the theme picker).
(function () {
  'use strict';

  var client = null;

  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === false || v == null) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) {
      if (c == null) return;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return e;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

  // ---------- Mechanisms ----------
  var mech = { root: null, view: 0, showInactive: false };

  function renderMechanisms(token) {
    var root = mech.root;
    clear(root);
    var rows = [], counts = {};
    var errEl = h('p', { class: 'error', role: 'alert', hidden: true });
    var msg = h('p', { class: 'muted', role: 'status' });
    var listEl = h('div', { class: 'step-list' });
    var addBtn = h('button', { class: 'btn-gold', type: 'button', text: 'Add a mechanism' });
    var tog = h('button', { class: 'toggle', type: 'button', 'aria-pressed': String(mech.showInactive), text: 'Show inactive' });
    tog.addEventListener('click', function () {
      mech.showInactive = !mech.showInactive;
      tog.setAttribute('aria-pressed', String(mech.showInactive));
      paint();
    });

    root.appendChild(h('p', null, [h('a', { class: 'btn-quiet', href: '#/', text: '← Back to home' })]));
    root.appendChild(h('div', { class: 'list-head' }, [h('h2', { text: 'Mechanisms' }), addBtn]));
    root.appendChild(h('p', { class: 'hint', text: 'How a spell works, such as a jar spell or a candle spell. Each working has one main mechanism. Changes save by themselves. A mechanism that a working uses can’t be removed; mark it inactive and it leaves the picker.' }));
    root.appendChild(h('div', { class: 'filter-row' }, [tog]));
    root.appendChild(errEl);
    root.appendChild(msg);
    root.appendChild(listEl);

    function fail(text) { errEl.textContent = text; errEl.hidden = false; }
    function sorted() { rows.sort(function (a, b) { return (a.sort_order - b.sort_order) || (a.id - b.id); }); }
    function friendly(err) {
      if (err.code === '23505') return 'You already have a mechanism with that name.';
      if (err.code === '23503') return 'A working uses this mechanism, so it can’t be removed. Mark it inactive instead.';
      return err.message;
    }

    function card(r, visible, idx) {
      var card = h('article', { class: 'card step-card' + (r.active ? '' : ' done') });
      var name = h('input', { type: 'text', class: 'step-title', maxlength: '200', value: r.name, 'aria-label': 'Mechanism name', autocomplete: 'off' });
      var active = h('input', { type: 'checkbox', 'aria-label': 'Active' });
      active.checked = !!r.active;
      var used = counts[r.id] || 0;
      var usedEl = h('span', { class: 'step-when', text: used ? 'Used by ' + used + (used === 1 ? ' working' : ' workings') : 'Not used by any working yet' });
      var saved = h('span', { class: 'step-saved', role: 'status' });
      var up = h('button', { class: 'btn-quiet', type: 'button', 'aria-label': 'Move up', text: '↑' });
      var down = h('button', { class: 'btn-quiet', type: 'button', 'aria-label': 'Move down', text: '↓' });
      var rm = h('button', { class: 'btn-quiet btn-delete', type: 'button', text: 'Remove' });
      up.disabled = idx === 0; down.disabled = idx === visible.length - 1;

      active.addEventListener('change', async function () {
        active.disabled = true;
        var r1 = await client.from('mechanisms').update({ active: active.checked }).eq('id', r.id);
        active.disabled = false;
        if (r1.error) { active.checked = !active.checked; fail('Could not save: ' + r1.error.message); return; }
        errEl.hidden = true;
        r.active = active.checked;
        paint();
      });

      var timer = null, last = r.name;
      async function saveName() {
        clearTimeout(timer);
        var v = name.value.trim();
        if (!v) { name.value = last; v = last; }
        if (v === last) return;
        saved.textContent = 'Saving…';
        var res = await client.from('mechanisms').update({ name: v }).eq('id', r.id);
        if (res.error) { saved.textContent = 'Not saved'; fail(friendly(res.error)); return; }
        errEl.hidden = true;
        last = v; r.name = v;
        saved.textContent = 'Saved';
        setTimeout(function () { if (saved.textContent === 'Saved') saved.textContent = ''; }, 2500);
      }
      name.addEventListener('input', function () { saved.textContent = 'Unsaved…'; clearTimeout(timer); timer = setTimeout(saveName, 1200); });
      name.addEventListener('change', saveName);
      name.addEventListener('blur', saveName);

      async function move(delta) {
        var other = visible[idx + delta];
        if (!other) return;
        up.disabled = down.disabled = true;
        var a = r.sort_order, b = other.sort_order;
        var r1 = await client.from('mechanisms').update({ sort_order: b }).eq('id', r.id);
        var r2 = r1.error ? r1 : await client.from('mechanisms').update({ sort_order: a }).eq('id', other.id);
        if (r1.error || r2.error) { fail('Could not move it: ' + (r1.error || r2.error).message); paint(); return; }
        errEl.hidden = true;
        r.sort_order = b; other.sort_order = a; sorted(); paint();
        var again = listEl.querySelectorAll('.step-card')[idx + delta];
        var btn = again && again.querySelector(delta < 0 ? '[aria-label="Move up"]' : '[aria-label="Move down"]');
        if (btn && !btn.disabled) btn.focus();
      }
      up.addEventListener('click', function () { move(-1); });
      down.addEventListener('click', function () { move(1); });

      var confirm = h('div', { class: 'confirm-inline', hidden: true });
      var go = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, remove it' });
      var no = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep it' });
      confirm.appendChild(h('p', { text: 'Remove “' + r.name + '”? This cannot be undone. If you only want it out of the picker, mark it inactive instead.' }));
      confirm.appendChild(h('div', { class: 'row-actions' }, [go, no]));
      rm.addEventListener('click', function () { confirm.hidden = false; rm.hidden = true; });
      no.addEventListener('click', function () { confirm.hidden = true; rm.hidden = false; });
      go.addEventListener('click', async function () {
        go.disabled = true;
        var res = await client.from('mechanisms').delete().eq('id', r.id);
        if (res.error) { go.disabled = false; confirm.hidden = true; rm.hidden = false; fail(friendly(res.error)); return; }
        errEl.hidden = true;
        rows = rows.filter(function (x) { return x.id !== r.id; });
        paint();
      });

      card.appendChild(h('div', { class: 'step-top' }, [
        h('label', { class: 'step-tick', title: 'Active' }, [active]),
        name
      ]));
      card.appendChild(h('span', { class: 'step-when', text: r.active ? 'Active' : 'Inactive: hidden from the picker' }));
      card.appendChild(usedEl);
      card.appendChild(h('div', { class: 'step-foot' }, [h('div', { class: 'row-btns' }, [up, down, rm]), saved]));
      card.appendChild(confirm);
      return card;
    }

    function paint() {
      clear(listEl);
      var visible = rows.filter(function (r) { return r.active || mech.showInactive; });
      if (!rows.length) msg.textContent = 'No mechanisms yet. Add the first one.';
      else if (!visible.length) msg.textContent = 'Nothing to show. Turn on Show inactive.';
      else msg.textContent = '';
      visible.forEach(function (r, i) { listEl.appendChild(card(r, visible, i)); });
    }

    addBtn.addEventListener('click', async function () {
      addBtn.disabled = true;
      var pos = rows.reduce(function (m, x) { return Math.max(m, x.sort_order); }, 0) + 1;
      var res = await client.from('mechanisms').insert({ name: 'New mechanism', sort_order: pos, active: true }).select().single();
      addBtn.disabled = false;
      if (res.error || !res.data) {
        fail(res.error ? (res.error.code === '23505' ? 'There is already a mechanism called “New mechanism”. Rename it first.' : res.error.message) : 'No answer.');
        return;
      }
      errEl.hidden = true;
      rows.push(res.data); sorted(); paint();
      var cards = listEl.querySelectorAll('.step-card');
      var inp = cards[cards.length - 1].querySelector('.step-title');
      if (inp) { inp.scrollIntoView({ block: 'center' }); inp.focus(); inp.select(); }
    });

    (async function load() {
      msg.textContent = 'Loading…';
      var a = await client.from('mechanisms').select('id,name,sort_order,active').order('sort_order');
      var b = await client.from('workings').select('mechanism_id');
      if (token !== mech.view) return;
      if (a.error) { msg.textContent = ''; fail('Could not load the mechanisms: ' + a.error.message); return; }
      rows = a.data || [];
      (b.data || []).forEach(function (w) { if (w.mechanism_id != null) counts[w.mechanism_id] = (counts[w.mechanism_id] || 0) + 1; });
      sorted(); paint();
    })();
  }

  // ---------- Supply types and their forms ----------
  var sty = { root: null, view: 0, showInactive: false, open: {} };

  function renderTypes(token) {
    var root = sty.root;
    clear(root);
    var types = [], forms = [], supplies = [];
    var errEl = h('p', { class: 'error', role: 'alert', hidden: true });
    var msg = h('p', { class: 'muted', role: 'status' });
    var listEl = h('div', { class: 'step-list' });
    var addBtn = h('button', { class: 'btn-gold', type: 'button', text: 'Add a type' });
    var tog = h('button', { class: 'toggle', type: 'button', 'aria-pressed': String(sty.showInactive), text: 'Show inactive' });
    tog.addEventListener('click', function () {
      sty.showInactive = !sty.showInactive;
      tog.setAttribute('aria-pressed', String(sty.showInactive));
      paint();
    });

    root.appendChild(h('p', null, [h('a', { class: 'btn-quiet', href: '#/', text: '← Back to home' })]));
    root.appendChild(h('div', { class: 'list-head' }, [h('h2', { text: 'Supply types' }), addBtn]));
    root.appendChild(h('p', { class: 'hint', text: 'Types for your materials, and the forms each one comes in. Changes save by themselves. A type or form that a supply uses can’t be removed; mark it inactive and it leaves the dropdowns.' }));
    root.appendChild(h('div', { class: 'filter-row' }, [tog]));
    root.appendChild(errEl);
    root.appendChild(msg);
    root.appendChild(listEl);

    function fail(text) { errEl.textContent = text; errEl.hidden = false; }
    function order(list) { list.sort(function (a, b) { return (a.sort_order - b.sort_order) || (a.id - b.id); }); }
    function friendly(err, what) {
      if (err.code === '23505') return 'You already have a ' + what + ' with that name.';
      if (err.code === '23503') return 'A supply uses this ' + what + ', so it can’t be removed. Mark it inactive instead.';
      return err.message;
    }

    // The controls shared by a type and a form
    function controls(table, what, r, siblings, idx, list) {
      var name = h('input', { type: 'text', class: 'step-title', maxlength: '100', value: r.name, 'aria-label': 'Name of this ' + what, autocomplete: 'off' });
      var active = h('input', { type: 'checkbox', 'aria-label': 'Active' });
      active.checked = !!r.active;
      var saved = h('span', { class: 'step-saved', role: 'status' });
      var up = h('button', { class: 'btn-quiet', type: 'button', 'aria-label': 'Move up', text: '↑' });
      var down = h('button', { class: 'btn-quiet', type: 'button', 'aria-label': 'Move down', text: '↓' });
      var rm = h('button', { class: 'btn-quiet btn-delete', type: 'button', text: 'Remove' });
      up.disabled = idx === 0; down.disabled = idx === siblings.length - 1;

      active.addEventListener('change', async function () {
        active.disabled = true;
        var res = await client.from(table).update({ active: active.checked }).eq('id', r.id);
        active.disabled = false;
        if (res.error) { active.checked = !active.checked; fail('Could not save: ' + res.error.message); return; }
        errEl.hidden = true;
        r.active = active.checked;
        paint();
      });

      var timer = null, last = r.name;
      async function saveName() {
        clearTimeout(timer);
        var v = name.value.trim();
        if (!v) { name.value = last; v = last; }
        if (v === last) { saved.textContent = ''; return; }
        saved.textContent = 'Saving…';
        var res = await client.from(table).update({ name: v }).eq('id', r.id);
        if (res.error) { saved.textContent = 'Not saved'; fail(friendly(res.error, what)); return; }
        errEl.hidden = true;
        last = v; r.name = v;
        saved.textContent = 'Saved';
      }
      name.addEventListener('input', function () { saved.textContent = 'Unsaved…'; clearTimeout(timer); timer = setTimeout(saveName, 1200); });
      name.addEventListener('change', saveName);
      name.addEventListener('blur', saveName);

      async function move(delta) {
        var other = siblings[idx + delta];
        if (!other) return;
        up.disabled = down.disabled = true;
        var a = r.sort_order, b = other.sort_order;
        var r1 = await client.from(table).update({ sort_order: b }).eq('id', r.id);
        var r2 = r1.error ? r1 : await client.from(table).update({ sort_order: a }).eq('id', other.id);
        if (r2.error) { fail('Could not move it: ' + r2.error.message); paint(); return; }
        errEl.hidden = true;
        r.sort_order = b; other.sort_order = a; order(list); paint();
      }
      up.addEventListener('click', function () { move(-1); });
      down.addEventListener('click', function () { move(1); });

      var confirm = h('div', { class: 'confirm-inline', hidden: true });
      var go = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, remove it' });
      var no = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep it' });
      confirm.appendChild(h('p', { text: 'Remove “' + r.name + '”' + (what === 'type' ? ' and its forms' : '') + '? This cannot be undone.' }));
      confirm.appendChild(h('div', { class: 'row-actions' }, [go, no]));
      rm.addEventListener('click', function () { confirm.hidden = false; rm.hidden = true; });
      no.addEventListener('click', function () { confirm.hidden = true; rm.hidden = false; });
      go.addEventListener('click', async function () {
        go.disabled = true;
        var res = await client.from(table).delete().eq('id', r.id);
        if (res.error) { go.disabled = false; confirm.hidden = true; rm.hidden = false; fail(friendly(res.error, what)); return; }
        errEl.hidden = true;
        list.splice(list.indexOf(r), 1);
        paint();
      });

      var used = supplies.filter(function (s) { return s[what + '_id'] === r.id; }).length;
      return [
        h('div', { class: 'step-top' }, [h('label', { class: 'step-tick', title: 'Active' }, [active]), name]),
        h('span', { class: 'step-when', text: (r.active ? 'Active' : 'Inactive: hidden from the dropdowns') +
          ' · ' + (used ? 'used by ' + used + (used === 1 ? ' supply' : ' supplies') : 'not used yet') }),
        h('div', { class: 'step-foot' }, [h('div', { class: 'row-btns' }, [up, down, rm]), saved]),
        confirm
      ];
    }

    async function add(table, what, btn, extra, list) {
      btn.disabled = true;
      var siblings = list.filter(function (x) { return x.type_id === extra.type_id; });
      var pos = siblings.reduce(function (m, x) { return Math.max(m, x.sort_order); }, 0) + 1;
      var row = Object.assign({ name: 'New ' + what, sort_order: pos, active: true }, extra);
      var res = await client.from(table).insert(row).select().single();
      btn.disabled = false;
      if (res.error || !res.data) {
        fail(res.error ? (res.error.code === '23505' ? 'There is already a ' + what + ' called “New ' + what + '”. Rename it first.' : res.error.message) : 'No answer.');
        return;
      }
      errEl.hidden = true;
      list.push(res.data); order(list); paint();
      var inp = listEl.querySelector('[data-row="' + what + res.data.id + '"] input[type=text]');
      if (inp) { inp.scrollIntoView({ block: 'center' }); inp.focus(); inp.select(); }
    }

    function shown(x) { return x.active || sty.showInactive; }

    function paint() {
      clear(listEl);
      var visible = types.filter(shown);
      if (!types.length) msg.textContent = 'No types yet. Add the first one.';
      else if (!visible.length) msg.textContent = 'Nothing to show. Turn on Show inactive.';
      else msg.textContent = '';
      visible.forEach(function (t, i) {
        var card = h('article', { class: 'card step-card' + (t.active ? '' : ' done'), 'data-row': 'type' + t.id }, controls('supply_types', 'type', t, visible, i, types));
        var own = forms.filter(function (f) { return f.type_id === t.id && shown(f); });
        var addForm = h('button', { class: 'btn-quiet', type: 'button', text: 'Add a form' });
        addForm.addEventListener('click', function () { add('supply_forms', 'form', addForm, { type_id: t.id }, forms); });
        var det = h('details', { class: 'forms-fold', open: !!sty.open[t.id] }, [
          h('summary', { text: 'Forms (' + own.length + ')' })
        ].concat(own.map(function (f, j) {
          return h('div', { class: 'form-row' + (f.active ? '' : ' done'), 'data-row': 'form' + f.id }, controls('supply_forms', 'form', f, own, j, forms));
        })).concat([addForm]));
        det.addEventListener('toggle', function () { sty.open[t.id] = det.open; });
        card.appendChild(det);
        listEl.appendChild(card);
      });
    }

    addBtn.addEventListener('click', function () { add('supply_types', 'type', addBtn, {}, types); });

    (async function load() {
      msg.textContent = 'Loading…';
      var all = await Promise.all([
        client.from('supply_types').select('id,name,sort_order,active').order('sort_order'),
        client.from('supply_forms').select('id,type_id,name,sort_order,active').order('sort_order'),
        client.from('supplies').select('type_id,form_id')
      ]);
      if (token !== sty.view) return;
      var bad = all.filter(function (x) { return x.error; })[0];
      if (bad) { msg.textContent = ''; fail('Could not load the supply types: ' + bad.error.message); return; }
      types = all[0].data || []; forms = all[1].data || []; supplies = all[2].data || [];
      order(types); order(forms); paint();
    })();
  }

  // ---------- Casting steps (the template) ----------
  var stp = { root: null, view: 0 };
  var ORIGINAL_STEPS = ['Set up the space', 'Purify materials, space and self', 'Dedicate the space', 'State the purpose',
    'Raise energy', 'Perform symbolic acts', 'Release energy toward the goal', 'Seal the spell', 'Grounding',
    'Release the dedicated space', 'Clean up'];

  function renderSteps(token) {
    var root = stp.root;
    clear(root);
    var rows = [];
    var errEl = h('p', { class: 'error', role: 'alert', hidden: true });
    var msg = h('p', { class: 'muted', role: 'status' });
    var flash = h('p', { class: 'flash', role: 'status', hidden: true });
    var listEl = h('div', { class: 'step-list' });
    var addBtn = h('button', { class: 'btn-gold', type: 'button', text: 'Add a step' });

    root.appendChild(h('p', null, [h('a', { class: 'btn-quiet', href: '#/', text: '← Back to home' })]));
    root.appendChild(h('div', { class: 'list-head' }, [h('h2', { text: 'Casting steps' }), addBtn]));
    root.appendChild(h('p', { class: 'hint', text: 'The default checklist that every new working starts with. Changes here affect new workings only; a working you already made keeps its own steps. Changes save by themselves.' }));
    root.appendChild(flash);
    root.appendChild(errEl);
    root.appendChild(msg);
    root.appendChild(listEl);

    // Reset to the original steps
    var resetBtn = h('button', { class: 'btn-quiet btn-delete', type: 'button', text: 'Reset to the original steps' });
    var resetBox = h('div', { class: 'confirm-inline', hidden: true });
    var resetGo = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, reset the template' });
    var resetNo = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep what I have' });
    resetBox.appendChild(h('p', { text: 'Replace the template with the original ten casting steps plus clean up? Any changes you made to the template, including added steps and any text in them, will be lost. Workings you already made are not affected.' }));
    resetBox.appendChild(h('div', { class: 'row-actions' }, [resetGo, resetNo]));
    resetBtn.addEventListener('click', function () { resetBox.hidden = false; resetBtn.hidden = true; });
    resetNo.addEventListener('click', function () { resetBox.hidden = true; resetBtn.hidden = false; });
    resetGo.addEventListener('click', async function () {
      resetGo.disabled = true;
      var del = await client.from('step_templates').delete().gte('id', 0);
      if (del.error) { resetGo.disabled = false; fail('Could not reset: ' + del.error.message); return; }
      var ins = await client.from('step_templates').insert(ORIGINAL_STEPS.map(function (t, i) { return { position: i + 1, title: t, body: null }; })).select();
      resetGo.disabled = false;
      resetBox.hidden = true; resetBtn.hidden = false;
      if (ins.error) { fail('The template was cleared but the original steps could not be added: ' + ins.error.message + ' Tap Reset again to retry.'); rows = []; paint(); return; }
      errEl.hidden = true;
      rows = ins.data || []; sorted(); paint();
      flash.textContent = 'The template is back to the original steps.'; flash.hidden = false;
      setTimeout(function () { flash.hidden = true; }, 5000);
    });
    root.appendChild(h('div', { class: 'danger-zone' }, [resetBtn, resetBox]));

    function fail(text) { errEl.textContent = text; errEl.hidden = false; }
    function sorted() { rows.sort(function (a, b) { return a.position - b.position; }); }

    function card(r, idx) {
      var card = h('article', { class: 'card step-card' });
      var title = h('input', { type: 'text', class: 'step-title', maxlength: '200', value: r.title, 'aria-label': 'Step title', autocomplete: 'off' });
      var body = h('textarea', { class: 'step-body', rows: '3', 'aria-label': 'Default text for ' + r.title, placeholder: 'Default text for this step (optional)' }, [r.body || '']);
      var saved = h('span', { class: 'step-saved', role: 'status' });
      var up = h('button', { class: 'btn-quiet', type: 'button', 'aria-label': 'Move step up', text: '↑' });
      var down = h('button', { class: 'btn-quiet', type: 'button', 'aria-label': 'Move step down', text: '↓' });
      var rm = h('button', { class: 'btn-quiet btn-delete', type: 'button', text: 'Remove' });
      up.disabled = idx === 0; down.disabled = idx === rows.length - 1;

      var timer = null, lastT = r.title, lastB = r.body || '';
      async function save() {
        clearTimeout(timer);
        var t = title.value.trim();
        if (!t) { title.value = lastT; t = lastT; }
        var b = body.value;
        if (t === lastT && b === lastB) return;
        saved.textContent = 'Saving…';
        var res = await client.from('step_templates').update({ title: t, body: b.trim() ? b : null }).eq('id', r.id);
        if (res.error) { saved.textContent = 'Not saved'; fail('Could not save this step: ' + res.error.message); return; }
        errEl.hidden = true;
        lastT = t; lastB = b; r.title = t; r.body = b.trim() ? b : null;
        saved.textContent = 'Saved';
        setTimeout(function () { if (saved.textContent === 'Saved') saved.textContent = ''; }, 2500);
      }
      [title, body].forEach(function (el) {
        el.addEventListener('input', function () { saved.textContent = 'Unsaved…'; clearTimeout(timer); timer = setTimeout(save, 1200); });
        el.addEventListener('blur', save);
      });
      title.addEventListener('change', save);

      async function move(delta) {
        var other = rows[idx + delta];
        if (!other) return;
        up.disabled = down.disabled = true;
        var a = r.position, b = other.position;
        var r1 = await client.from('step_templates').update({ position: b }).eq('id', r.id);
        var r2 = r1.error ? r1 : await client.from('step_templates').update({ position: a }).eq('id', other.id);
        if (r1.error || r2.error) { fail('Could not move the step: ' + (r1.error || r2.error).message); paint(); return; }
        errEl.hidden = true;
        r.position = b; other.position = a; sorted(); paint();
        var again = listEl.querySelectorAll('.step-card')[idx + delta];
        var btn = again && again.querySelector(delta < 0 ? '[aria-label="Move step up"]' : '[aria-label="Move step down"]');
        if (btn && !btn.disabled) btn.focus();
      }
      up.addEventListener('click', function () { move(-1); });
      down.addEventListener('click', function () { move(1); });

      var confirm = h('div', { class: 'confirm-inline', hidden: true });
      var go = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, remove it' });
      var no = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep it' });
      confirm.appendChild(h('p', { text: 'Remove “' + r.title + '” from the template? New workings will no longer start with it. Existing workings are not affected.' }));
      confirm.appendChild(h('div', { class: 'row-actions' }, [go, no]));
      rm.addEventListener('click', function () { confirm.hidden = false; rm.hidden = true; });
      no.addEventListener('click', function () { confirm.hidden = true; rm.hidden = false; });
      go.addEventListener('click', async function () {
        go.disabled = true;
        var res = await client.from('step_templates').delete().eq('id', r.id);
        if (res.error) { go.disabled = false; fail('Could not remove the step: ' + res.error.message); return; }
        errEl.hidden = true;
        rows = rows.filter(function (x) { return x.id !== r.id; });
        paint();
      });

      card.appendChild(h('div', { class: 'step-top' }, [title]));
      card.appendChild(body);
      card.appendChild(h('div', { class: 'step-foot' }, [h('div', { class: 'row-btns' }, [up, down, rm]), saved]));
      card.appendChild(confirm);
      return card;
    }

    function paint() {
      clear(listEl);
      msg.textContent = rows.length ? '' : 'The template is empty, so new workings start with no steps. Add one, or reset to the original steps below.';
      rows.forEach(function (r, i) { listEl.appendChild(card(r, i)); });
    }

    addBtn.addEventListener('click', async function () {
      addBtn.disabled = true;
      var pos = rows.reduce(function (m, x) { return Math.max(m, x.position); }, 0) + 1;
      var res = await client.from('step_templates').insert({ position: pos, title: 'New step', body: null }).select().single();
      addBtn.disabled = false;
      if (res.error || !res.data) { fail('Could not add a step: ' + (res.error ? res.error.message : 'no answer')); return; }
      errEl.hidden = true;
      rows.push(res.data); sorted(); paint();
      var cards = listEl.querySelectorAll('.step-card');
      var inp = cards[cards.length - 1].querySelector('.step-title');
      if (inp) { inp.scrollIntoView({ block: 'center' }); inp.focus(); inp.select(); }
    });

    (async function load() {
      msg.textContent = 'Loading…';
      var res = await client.from('step_templates').select('id,position,title,body').order('position');
      if (token !== stp.view) return;
      if (res.error) { msg.textContent = ''; fail('Could not load the steps: ' + res.error.message); return; }
      rows = res.data || []; sorted(); paint();
    })();
  }

  // ---------- Settings (theme picker) ----------
  var THEMES = [
    { key: 'herbarium', name: 'Herbarium', blurb: 'The default: ivory pages, pine green and gold.', colors: ['#F4EEDD', '#FBF7EA', '#1F3B2C', '#7C8A5C', '#2C6664', '#B8912F'] },
    { key: 'dark-academia', name: 'Dark academia', blurb: 'Espresso and leather with parchment text, brass and oxblood. Easy on the eyes by candlelight.', colors: ['#1E1814', '#2A211B', '#7A2F36', '#C9A24E', '#3E8A86', '#E6D8BE'] },
    { key: 'dark-forest', name: 'Dark forest', blurb: 'Deep greens with soft blush and muted gold.', colors: ['#121A13', '#0F2A1F', '#3F4F3A', '#C48A8F', '#B08A4E', '#E8E0D6'] },
    { key: 'midnight-magic', name: 'Midnight magic', blurb: 'Moonlit blues with lavender, pale glow green and warm gold.', colors: ['#071742', '#142D4D', '#25468D', '#C9A2D5', '#B4E4B7', '#D5A25E'] },
    { key: 'rose-court', name: 'Rose Court', blurb: 'Satin pinks and pastels with deep rose and gold.', colors: ['#FBEAEE', '#F3C3CF', '#E4D6F2', '#D3E5F5', '#B8924A', '#96365A'] }
  ];
  var settings = { root: null };

  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') || 'herbarium';
  }
  function applyTheme(key) {
    document.documentElement.setAttribute('data-theme', key);
    var meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', ({ 'herbarium': '#1F3B2C', 'dark-academia': '#120E0B', 'dark-forest': '#0F2A1F', 'midnight-magic': '#142D4D', 'rose-court': '#F3C3CF' })[key] || '#1F3B2C');
    try { localStorage.setItem('workings-theme', key); return true; } catch (e) { return false; }
  }

  function renderSettings() {
    var root = settings.root;
    clear(root);
    var note = h('p', { class: 'muted', role: 'status' });
    root.appendChild(h('p', null, [h('a', { class: 'btn-quiet', href: '#/', text: '← Back to home' })]));
    root.appendChild(h('h2', { text: 'Settings' }));
    root.appendChild(h('h3', { text: 'Theme' }));
    root.appendChild(h('p', { class: 'hint', text: 'Colors only. Your choice is saved on this device, so your iPhone and iPad can use different themes.' }));
    var wrap = h('div', { class: 'theme-options', role: 'radiogroup', 'aria-label': 'Theme' });
    var cur = currentTheme();
    THEMES.forEach(function (t) {
      var radio = h('input', { type: 'radio', name: 'theme', value: t.key });
      radio.checked = t.key === cur;
      radio.addEventListener('change', function () {
        var kept = applyTheme(t.key);
        note.textContent = kept ? t.name + ' is on. Saved on this device.' : t.name + ' is on for now, but this browser would not save it.';
      });
      var sw = h('div', { class: 'swatches', 'aria-hidden': 'true' }, t.colors.map(function (c) {
        var s = h('span'); s.style.background = c; return s;
      }));
      wrap.appendChild(h('label', { class: 'theme-option' }, [
        radio,
        h('span', null, [h('strong', { text: t.name }), h('span', { class: 'muted', text: t.blurb }), sw])
      ]));
    });
    root.appendChild(wrap);
    root.appendChild(note);
  }

  window.Settings = {
    init: function (c, el) { settings.root = el; },
    show: function () { renderSettings(); }
  };

  window.Mechanisms = {
    init: function (c, el) { client = c; mech.root = el; },
    show: function () { mech.view += 1; renderMechanisms(mech.view); }
  };
  window.SupplyTypes = {
    init: function (c, el) { client = c; sty.root = el; },
    show: function () { sty.view += 1; renderTypes(sty.view); }
  };
  window.CastingSteps = {
    init: function (c, el) { client = c; stp.root = el; },
    show: function () { stp.view += 1; renderSteps(stp.view); }
  };
})();
