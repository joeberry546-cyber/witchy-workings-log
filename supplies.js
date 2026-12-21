// Alyssa's Witchy Workings: the Supplies inventory (tools and materials).
(function () {
  'use strict';

  var client = null, root = null, view = 0;
  var state = { rows: null, types: [], forms: [], tools: true, materials: true, inactive: false, owned: false, q: '', type: '', form: '' };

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

  function byId(list, id) { return list.filter(function (x) { return x.id === id; })[0]; }
  function formsOf(typeId) { return state.forms.filter(function (f) { return f.type_id === typeId; }); }
  // "Gem · Tumbled", "Candle", or nothing
  function typeLabel(row) {
    var t = byId(state.types, row.type_id), f = byId(state.forms, row.form_id);
    return t ? t.name + (f ? ' · ' + f.name : '') : '';
  }
  // Retired choices are offered only to a supply that already has them
  function options(list, current, blank) {
    return [h('option', { value: '', text: blank })].concat(list.filter(function (x) {
      return x.active || x.id === current;
    }).map(function (x) {
      return h('option', { value: String(x.id), text: x.name + (x.active ? '' : ' (retired)'), selected: x.id === current });
    }));
  }

  function friendly(err) {
    if (err.code === '23505') return 'You already have a supply with that name, type and form.';
    if (err.code === '23503') return 'This supply is used by a working, so it can’t be deleted. Mark it inactive instead and it will stay out of your pickers.';
    if (err.code === '23514') return 'Check the quantity: it must be a whole number, zero or more.';
    return err.message;
  }

  // One form for both a new supply and an existing one
  function supplyForm(row, onDone, onCancel) {
    var isNew = !row;
    var r = row || { name: '', kind: 'material', description: '', quantity: null, possessed: true, active: true };
    var uid = 'sup-' + (isNew ? 'new' : row.id);

    var name = h('input', { id: uid + '-name', type: 'text', maxlength: '200', value: r.name, autocomplete: 'off' });
    var kind = h('select', { id: uid + '-kind' }, [
      h('option', { value: 'tool', text: 'Tool', selected: r.kind === 'tool' }),
      h('option', { value: 'material', text: 'Material', selected: r.kind === 'material' })
    ]);
    var type = h('select', { id: uid + '-type' }, options(state.types, r.type_id, 'No type'));
    var form = h('select', { id: uid + '-form' });
    var typeWrap = h('div', null, [h('label', { for: uid + '-type', text: 'Type (optional)' }), type]);
    var formWrap = h('div', null, [h('label', { for: uid + '-form', text: 'Form (optional)' }), form]);
    function fillForms(current) {
      var list = type.value ? formsOf(Number(type.value)) : [];
      var opts = options(list, current, 'No form');
      clear(form);
      opts.forEach(function (o) { form.appendChild(o); });
      formWrap.hidden = opts.length < 2;
    }
    function showType() { typeWrap.hidden = kind.value !== 'material'; if (typeWrap.hidden) { type.value = ''; fillForms(null); } }
    fillForms(r.form_id);
    type.addEventListener('change', function () { fillForms(null); });
    kind.addEventListener('change', showType);
    showType();
    var desc = h('textarea', { id: uid + '-desc', rows: '3' }, [r.description || '']);
    var qty = h('input', { id: uid + '-qty', type: 'number', min: '0', step: '1', inputmode: 'numeric',
      value: r.quantity == null ? '' : String(r.quantity), placeholder: 'Leave blank if you do not count it' });
    var have = h('input', { type: 'checkbox', checked: r.possessed });
    var active = h('input', { type: 'checkbox', checked: r.active });
    var errEl = h('p', { class: 'error', role: 'alert', hidden: true });
    var saveBtn = h('button', { class: 'btn-primary', type: 'button', text: isNew ? 'Add supply' : 'Save changes' });

    function fail(t) { errEl.textContent = t; errEl.hidden = false; }

    saveBtn.addEventListener('click', async function () {
      errEl.hidden = true;
      var n = name.value.trim();
      if (!n) { fail('Please give the supply a name.'); return; }
      var q = qty.value.trim();
      if (q !== '' && !/^\d+$/.test(q)) { fail('The quantity must be a whole number, zero or more.'); return; }
      var payload = { name: n, kind: kind.value,
        type_id: type.value ? Number(type.value) : null, form_id: form.value ? Number(form.value) : null, description: desc.value.trim() || null,
        quantity: q === '' ? null : parseInt(q, 10), possessed: have.checked, active: active.checked };
      saveBtn.disabled = true;
      var res = isNew ? await client.from('supplies').insert(payload)
                      : await client.from('supplies').update(payload).eq('id', row.id);
      saveBtn.disabled = false;
      if (res.error) { fail(friendly(res.error)); return; }
      onDone('Saved “' + n + '”.');
    });

    var actions = [saveBtn];
    var extra = [];
    if (isNew) {
      var cancel = h('button', { class: 'btn-quiet', type: 'button', text: 'Cancel' });
      cancel.addEventListener('click', onCancel);
      actions.push(cancel);
    } else {
      var del = h('button', { class: 'btn-quiet btn-delete', type: 'button', text: 'Delete this supply' });
      var panel = h('div', { class: 'confirm-inline', hidden: true });
      var go = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, delete it' });
      var no = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep it' });
      panel.appendChild(h('p', { text: 'Delete “' + row.name + '”? This cannot be undone. If you only want it out of your pickers, mark it inactive instead.' }));
      panel.appendChild(h('div', { class: 'row-actions' }, [go, no]));
      del.addEventListener('click', function () { panel.hidden = false; del.hidden = true; });
      no.addEventListener('click', function () { panel.hidden = true; del.hidden = false; });
      go.addEventListener('click', async function () {
        go.disabled = true;
        var res = await client.from('supplies').delete().eq('id', row.id);
        go.disabled = false;
        if (res.error) { fail(friendly(res.error)); return; }
        onDone('Deleted “' + row.name + '”.');
      });
      actions.push(del);
      extra.push(panel);
    }

    return h('form', { class: 'supply-form' }, [
      h('label', { for: uid + '-name', text: 'Name' }), name,
      h('label', { for: uid + '-kind', text: 'Kind' }), kind,
      typeWrap, formWrap,
      h('label', { for: uid + '-desc', text: 'Description (optional)' }), desc,
      h('label', { for: uid + '-qty', text: 'Quantity (optional)' }), qty,
      h('label', { class: 'check-row' }, [have, h('span', { text: 'I have this' })]),
      h('label', { class: 'check-row' }, [active, h('span', { text: 'Active (shows up when picking supplies for a working)' })]),
      h('div', { class: 'row-actions' }, actions),
      errEl
    ].concat(extra));
  }

  function render(token) {
    clear(root);
    var flash = h('p', { class: 'flash', role: 'status', hidden: true });
    var msg = h('p', { class: 'muted', role: 'status' });
    var listEl = h('div');

    var newPanel = h('div', { class: 'card new-working', hidden: true });
    var newBtn = h('button', { class: 'btn-gold', type: 'button', text: 'New supply' });
    function closeNew() { newPanel.hidden = true; newBtn.hidden = false; clear(newPanel); }
    newBtn.addEventListener('click', function () {
      clear(newPanel);
      newPanel.appendChild(supplyForm(null, afterChange, closeNew));
      newPanel.hidden = false; newBtn.hidden = true;
      var first = newPanel.querySelector('input'); if (first) first.focus();
    });

    function toggle(label, key) {
      var b = h('button', { class: 'toggle', type: 'button', 'aria-pressed': String(state[key]), text: label });
      b.addEventListener('click', function () {
        state[key] = !state[key];
        b.setAttribute('aria-pressed', String(state[key]));
        paint();
      });
      return b;
    }
    var search = h('input', { class: 'search', type: 'search', placeholder: 'Search supplies', 'aria-label': 'Search supplies',
      autocomplete: 'off', value: state.q });
    search.addEventListener('input', function () { state.q = search.value; paint(); });

    var typeSel = h('select', { 'aria-label': 'Filter by type' });
    var formSel = h('select', { 'aria-label': 'Filter by form' });
    typeSel.addEventListener('change', function () { state.type = typeSel.value; state.form = ''; paintFilters(); paint(); });
    formSel.addEventListener('change', function () { state.form = formSel.value; paint(); });
    function fill(sel, first, list, current) {
      clear(sel);
      [first].concat(list).forEach(function (o) {
        sel.appendChild(h('option', { value: o[0], text: o[1], selected: o[0] === current }));
      });
    }
    function paintFilters() {
      function used(key) { return function (x) { return x.active || (state.rows || []).some(function (r) { return r[key] === x.id; }); }; }
      function pair(x) { return [String(x.id), x.name]; }
      if (state.type && state.type !== 'none' && !byId(state.types, Number(state.type))) state.type = '';
      fill(typeSel, ['', 'All types'], state.types.filter(used('type_id')).map(pair).concat([['none', 'No type']]), state.type);
      var forms = formsOf(Number(state.type)).filter(used('form_id'));
      if (!forms.some(function (f) { return String(f.id) === state.form; })) state.form = '';
      fill(formSel, ['', 'All forms'], forms.map(pair), state.form);
      formSel.hidden = !forms.length;
    }
    paintFilters();

    root.appendChild(h('div', { class: 'list-head' }, [h('h2', { text: 'Supplies' }), newBtn]));
    root.appendChild(newPanel);
    root.appendChild(h('div', { class: 'filter-row' }, [
      toggle('Tools', 'tools'), toggle('Materials', 'materials'),
      toggle('Only what I have', 'owned'), toggle('Show inactive', 'inactive')
    ]));
    root.appendChild(h('div', { class: 'filter-row' }, [typeSel, formSel]));
    root.appendChild(h('div', { class: 'filter-row' }, [search]));
    root.appendChild(flash);
    root.appendChild(msg);
    root.appendChild(listEl);

    var flashTimer = null;
    function showFlash(text) {
      flash.textContent = text; flash.hidden = false;
      clearTimeout(flashTimer);
      flashTimer = setTimeout(function () { flash.hidden = true; }, 5000);
    }
    async function afterChange(text) {
      closeNew();
      await load();
      if (text) showFlash(text);
    }

    function card(row) {
      var d = h('details', { class: 'item-card' });
      var tags = [h('span', { class: 'type-tag', text: typeLabel(row) || (row.kind === 'tool' ? 'Tool' : 'Material') })];
      if (!row.possessed) tags.push(h('span', { class: 'type-tag tag-warn', text: 'Not owned' }));
      if (!row.active) tags.push(h('span', { class: 'type-tag tag-dim', text: 'Inactive' }));
      d.appendChild(h('summary', null, [
        h('span', { class: 'item-name', text: row.name }),
        row.quantity != null ? h('span', { class: 'qty', text: '× ' + row.quantity }) : null
      ].concat(tags)));
      var body = h('div', { class: 'item-body' });
      var built = false;
      d.addEventListener('toggle', function () {
        if (!d.open || built) return;
        built = true;
        body.appendChild(supplyForm(row, afterChange));
      });
      if (row.description) body.appendChild(h('p', { class: 'muted', text: row.description }));
      d.appendChild(body);
      return d;
    }

    function paint() {
      clear(listEl);
      if (!state.rows) return;
      var q = state.q.trim().toLowerCase();
      var shown = state.rows.filter(function (r) {
        if (r.kind === 'tool' && !state.tools) return false;
        if (r.kind === 'material' && !state.materials) return false;
        if (!state.inactive && !r.active) return false;
        if (state.owned && !r.possessed) return false;
        if (state.type === 'none' && (r.kind !== 'material' || r.type_id != null)) return false;
        if (state.type && state.type !== 'none' && r.type_id !== Number(state.type)) return false;
        if (state.form && r.form_id !== Number(state.form)) return false;
        return !q || r.name.toLowerCase().indexOf(q) !== -1;
      });
      if (!state.tools && !state.materials) msg.textContent = 'Turn on Tools or Materials to see your supplies.';
      else if (!state.rows.length) msg.textContent = 'No supplies yet. Tap New supply to add your first.';
      else if (!shown.length) msg.textContent = 'Nothing matches. Inactive supplies are hidden unless you turn on Show inactive.';
      else msg.textContent = '';
      function add(tag, cls, title, rows) {
        listEl.appendChild(h(tag, { class: cls, text: title + ' (' + rows.length + ')' }));
        if (tag === 'h3' && title === 'Materials') return;
        listEl.appendChild(h('div', { class: 'item-list' }, rows.map(card)));
      }
      var tools = shown.filter(function (r) { return r.kind === 'tool'; });
      var mats = shown.filter(function (r) { return r.kind === 'material'; });
      if (tools.length) add('h3', 'group-head', 'Tools', tools);
      if (!mats.length) return;
      add('h3', 'group-head', 'Materials', mats);
      state.types.concat([{ id: null, name: 'No type' }]).forEach(function (t) {
        var rows = mats.filter(function (r) { return r.type_id === t.id; });
        rows.sort(function (a, b) { return a.name.localeCompare(b.name) || typeLabel(a).localeCompare(typeLabel(b)); });
        if (rows.length) add('h4', 'type-head', t.name, rows);
      });
    }

    async function load() {
      var all = await Promise.all([
        client.from('supplies').select('id,name,kind,type_id,form_id,description,active,possessed,quantity').order('name'),
        client.from('supply_types').select('id,name,active,sort_order').order('sort_order'),
        client.from('supply_forms').select('id,type_id,name,active,sort_order').order('sort_order')
      ]);
      if (token !== view) return;
      var res = all[0], bad = all.filter(function (x) { return x.error; })[0];
      if (bad) res = bad;
      if (res.error) { msg.textContent = ''; root.appendChild(h('p', { class: 'error', role: 'alert', text: 'Could not load your supplies: ' + res.error.message })); return; }
      state.rows = res.data || [];
      state.types = all[1].data || [];
      state.forms = all[2].data || [];
      paintFilters();
      paint();
    }

    if (state.rows) paint(); else msg.textContent = 'Loading…';
    load();
  }

  window.Supplies = {
    init: function (c, el) { client = c; root = el; },
    show: function () { view += 1; render(view); }
  };
})();
