// Alyssa's Witchy Workings: the Supplies inventory (materials), and the add and edit
// form that the collection pages also use. Tools, jewelry, crystals, herbs and decks are listed on their own pages.
(function () {
  'use strict';

  var client = null, root = null, view = 0, formSeq = 0;
  var state = { rows: null, types: [], forms: [], items: [], stones: [], herbs: [], links: [], inactive: false, owned: false, q: '', type: '', form: '' };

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
  var STONE_KEYS = ['crystal', 'mineral'];          // database types that count as stones
  function linkedIds(supplyId) {
    return state.links.filter(function (l) { return l.supply_id === supplyId; }).map(function (l) { return l.item_id; });
  }
  // Is this a type that holds stones? Matched by name, since types are editable.
  function typeMatches(typeId, re) { var t = byId(state.types, typeId); return !!t && re.test(t.name); }
  function isJewelry(row) { return row.kind === 'material' && typeMatches(row.type_id, /jewel/i); }
  var STONE_TYPE = /crystal|gem|stone/i, HERB_TYPE = /herb/i;
  var DECK_TYPE = /deck/i;
  var LIBRARY_TYPE = /book|journal/i, BOOK_TYPE = /book/i;
  var OWN_PAGE = /jewel|crystal|gem|stone|herb|deck|book|journal/i;   // material types with a page of their own
  var READ_LABELS = { unread: 'Unread', reading: 'Reading', read: 'Read' };
  function hasOwnPage(row) { return row.kind !== 'material' || typeMatches(row.type_id, OWN_PAGE); }
  function plain(s) { return String(s).toLowerCase().replace(/smokey/g, 'smoky').replace(/[^a-z0-9]+/g, ' ').trim(); }
  // Entries whose whole name, or other name, appears in the supply's name
  function suggestions(text, pool) {
    var n = ' ' + plain(text) + ' ';
    return pool.filter(function (s) {
      return [s.name].concat((s.aliases || []).map(function (a) { return a.alias; }))
        .some(function (name) { return n.indexOf(' ' + plain(name) + ' ') !== -1; });
    });
  }

  // The database links box: chosen entries, suggestions from the name, and a list of the rest.
  // It offers herbs for an herb and stones for everything else.
  function linkPicker(uid, chosen, nameInput, isHerb) {
    var label = h('label', { for: uid + '-stone' });
    var chips = h('div', { class: 'chips' });
    var sugg = h('div', { class: 'chips' });
    var sel = h('select', { id: uid + '-stone' });
    function add(id) { if (chosen.indexOf(id) === -1) chosen.push(id); paint(); }
    function paint() {
      clear(chips); clear(sugg); clear(sel);
      var herb = isHerb(), pool = herb ? state.herbs : state.stones;
      label.textContent = (herb ? 'Herbs' : 'Stones') + ' in your database (optional)';
      chosen.forEach(function (id) {
        var s = byId(state.items, id);
        var title = s ? s.name : 'Linked entry';
        chips.appendChild(h('button', { class: 'chip-btn', type: 'button', 'aria-label': 'Unlink ' + title, text: title + '  ✕',
          onclick: function () { chosen.splice(chosen.indexOf(id), 1); paint(); } }));
      });
      var found = suggestions(nameInput.value, pool).filter(function (s) { return chosen.indexOf(s.id) === -1; });
      if (found.length) sugg.appendChild(h('span', { class: 'hint-inline', text: 'Suggested:' }));
      found.forEach(function (s) {
        sugg.appendChild(h('button', { class: 'chip-btn chip-suggest', type: 'button', text: '+ ' + s.name,
          onclick: function () { add(s.id); } }));
      });
      sel.appendChild(h('option', { value: '', text: herb ? 'Choose an herb to link' : 'Choose a stone to link' }));
      pool.forEach(function (s) {
        if (chosen.indexOf(s.id) === -1) sel.appendChild(h('option', { value: String(s.id), text: s.name }));
      });
    }
    sel.addEventListener('change', function () { if (sel.value) add(Number(sel.value)); });
    nameInput.addEventListener('input', paint);
    paint();
    var box = h('div', null, [label, chips, sugg, sel]);
    box.repaint = paint;
    return box;
  }

  // Bring the saved links in line with the chosen ones
  async function saveLinks(supplyId, before, after) {
    var gone = before.filter(function (id) { return after.indexOf(id) === -1; });
    var added = after.filter(function (id) { return before.indexOf(id) === -1; });
    if (added.length) {
      var a = await client.from('supply_items').insert(added.map(function (id) { return { supply_id: supplyId, item_id: id }; }));
      if (a.error) return a.error;
    }
    if (gone.length) {
      var g = await client.from('supply_items').delete().eq('supply_id', supplyId).in('item_id', gone);
      if (g.error) return g.error;
    }
    return null;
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
    if (err.code === '23505') return 'You already have something with that name, type and form. Check Supplies and your other pages.';
    if (err.code === '23503') return 'This is used by a working, so it can’t be deleted. Mark it inactive instead and it will stay out of your pickers.';
    if (err.code === '23514') return 'Check the quantity: it must be a whole number, zero or more.';
    return err.message;
  }

  // One form for both a new supply and an existing one
  function supplyForm(row, onDone, onCancel, opts) {
    var isNew = !row;
    opts = opts || {};
    var noun = opts.noun || 'supply';
    var r = row || { name: '', kind: opts.kind || 'material', type_id: opts.typeId, form_id: opts.formId, description: '', quantity: null, possessed: true, active: true };
    var uid = 'sup-' + (isNew ? 'new' : row.id) + '-' + (++formSeq);   // unique across pages

    var name = h('input', { id: uid + '-name', type: 'text', maxlength: '200', value: r.name, autocomplete: 'off' });
    var kind = h('select', { id: uid + '-kind' }, [
      h('option', { value: 'tool', text: 'Tool', selected: r.kind === 'tool' }),
      h('option', { value: 'material', text: 'Material', selected: r.kind === 'material' })
    ]);
    var typeOpts = options(state.types.filter(function (t) {
      if (opts.onlyType) return opts.onlyType.test(t.name);
      return !(opts.skipType && opts.skipType.test(t.name));
    }), r.type_id, 'No type');
    if (opts.onlyType) typeOpts.shift();                    // one of these types is required
    var type = h('select', { id: uid + '-type' }, typeOpts);
    var form = h('select', { id: uid + '-form' });
    var typeWrap = h('div', null, [h('label', { for: uid + '-type', text: opts.onlyType ? 'Type' : 'Type (optional)' }), type]);
    var formWrap = h('div', null, [h('label', { for: uid + '-form', text: 'Form (optional)' }), form]);
    function fillForms(current) {
      var list = type.value ? formsOf(Number(type.value)) : [];
      var opts = options(list, current, 'No form');
      clear(form);
      opts.forEach(function (o) { form.appendChild(o); });
      formWrap.hidden = opts.length < 2;
    }
    function showType() {
      if (kind.value !== 'material') { type.value = ''; fillForms(null); }
      typeWrap.hidden = kind.value !== 'material' || !!opts.hideType;
      showStone();
    }
    var before = isNew ? [] : linkedIds(row.id);
    var chosen = before.slice();
    var savedId = isNew ? null : row.id;
    var from = h('input', { id: uid + '-from', type: 'text', maxlength: '200', value: r.acquired_from || '', autocomplete: 'off' });
    var whenGot = h('input', { id: uid + '-when', type: 'text', maxlength: '100', value: r.acquired_when || '', autocomplete: 'off',
      placeholder: 'For example: summer 2019' });
    var author = h('input', { id: uid + '-author', type: 'text', maxlength: '200', value: r.author || '', autocomplete: 'off' });
    var readSel = h('select', { id: uid + '-read' }, [h('option', { value: '', text: 'Not marked' })].concat(
      Object.keys(READ_LABELS).map(function (k) { return h('option', { value: k, text: READ_LABELS[k], selected: r.read_status === k }); })));
    var bookWrap = h('div', null, [
      h('label', { for: uid + '-author', text: 'Author (optional)' }), author,
      h('label', { for: uid + '-read', text: 'Have you read it?' }), readSel
    ]);
    function isBook() { return kind.value === 'material' && typeMatches(Number(type.value), BOOK_TYPE); }
    var stoneWrap = linkPicker(uid, chosen, name, function () { return typeMatches(Number(type.value), HERB_TYPE); });
    var gotWrap = h('div', null, [
      h('label', { for: uid + '-from', text: 'Where you got it (optional)' }), from,
      h('label', { for: uid + '-when', text: 'When (optional)' }), whenGot
    ]);
    // Database links are for crystals, jewelry and herbs. Where and when are for those, tools
    // and decks. Either also shows for anything that already has these details.
    function showStone() {
      var t = Number(type.value), material = kind.value === 'material';
      var links = material && (typeMatches(t, /crystal|gem|stone|jewel/i) || typeMatches(t, HERB_TYPE));
      stoneWrap.hidden = !(before.length || links);
      gotWrap.hidden = !(!stoneWrap.hidden || r.acquired_from || r.acquired_when ||
        kind.value === 'tool' || (material && (typeMatches(t, DECK_TYPE) || typeMatches(t, LIBRARY_TYPE))));
      bookWrap.hidden = !(state.bookFields && isBook());
      stoneWrap.repaint();
    }
    fillForms(r.form_id);
    type.addEventListener('change', function () { fillForms(null); showStone(); });
    kind.addEventListener('change', showType);
    showType();
    var desc = h('textarea', { id: uid + '-desc', rows: '3' }, [r.description || '']);
    var qty = h('input', { id: uid + '-qty', type: 'number', min: '0', step: '1', inputmode: 'numeric',
      value: r.quantity == null ? '' : String(r.quantity), placeholder: 'Leave blank if you do not count it' });
    var have = h('input', { type: 'checkbox', checked: r.possessed });
    var active = h('input', { type: 'checkbox', checked: r.active });
    var errEl = h('p', { class: 'error', role: 'alert', hidden: true });
    var saveBtn = h('button', { class: 'btn-primary', type: 'button', text: isNew ? 'Add ' + noun : 'Save changes' });

    function fail(t) { errEl.textContent = t; errEl.hidden = false; }

    saveBtn.addEventListener('click', async function () {
      errEl.hidden = true;
      var n = name.value.trim();
      if (!n) { fail('Please give it a name.'); return; }
      var q = qty.value.trim();
      if (q !== '' && !/^\d+$/.test(q)) { fail('The quantity must be a whole number, zero or more.'); return; }
      var payload = { name: n, kind: kind.value,
        type_id: type.value ? Number(type.value) : null, form_id: form.value ? Number(form.value) : null, description: desc.value.trim() || null,
        acquired_from: from.value.trim() || null, acquired_when: whenGot.value.trim() || null,
        quantity: q === '' ? null : parseInt(q, 10), possessed: have.checked, active: active.checked };
      if (state.bookFields) {
        payload.author = isBook() ? author.value.trim() || null : null;
        payload.read_status = isBook() ? readSel.value || null : null;
      }
      saveBtn.disabled = true;
      // savedId is set once the supply exists, so a retry never adds it twice
      var res = savedId == null ? await client.from('supplies').insert(payload).select('id').single()
                                : await client.from('supplies').update(payload).eq('id', savedId);
      if (res.error) { saveBtn.disabled = false; fail(friendly(res.error)); return; }
      if (savedId == null) savedId = res.data.id;
      var linkErr = await saveLinks(savedId, before, chosen);
      saveBtn.disabled = false;
      if (linkErr) { fail('It was saved, but its database links were not: ' + linkErr.message); return; }
      onDone('Saved “' + n + '”.', savedId);
    });

    var actions = [saveBtn];
    var extra = [];
    if (isNew) {
      var cancel = h('button', { class: 'btn-quiet', type: 'button', text: 'Cancel' });
      cancel.addEventListener('click', onCancel);
      actions.push(cancel);
    } else {
      var del = h('button', { class: 'btn-quiet btn-delete', type: 'button', text: 'Delete this ' + noun });
      var panel = h('div', { class: 'confirm-inline', hidden: true });
      var go = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, delete it' });
      var no = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep it' });
      panel.appendChild(h('p', { text: 'Delete “' + row.name + '”? This cannot be undone. If you only want it out of your pickers, mark it inactive instead.' }));
      panel.appendChild(h('div', { class: 'row-actions' }, [go, no]));
      del.addEventListener('click', function () { panel.hidden = false; del.hidden = true; });
      no.addEventListener('click', function () { panel.hidden = true; del.hidden = false; });
      go.addEventListener('click', async function () {
        go.disabled = true;
        var files = await window.Photos.pathsFor(row.id);
        var res = await client.from('supplies').delete().eq('id', row.id);
        go.disabled = false;
        if (res.error) { fail(friendly(res.error)); return; }
        await window.Photos.removeFiles(files);
        onDone('Deleted “' + row.name + '”.');
      });
      actions.push(del);
      extra.push(panel);
    }

    return h('form', { class: 'supply-form' }, [
      h('label', { for: uid + '-name', text: 'Name' }), name,
      h('div', { hidden: !!(opts && opts.hideKind) }, [h('label', { for: uid + '-kind', text: 'Kind' }), kind]),
      typeWrap, formWrap, bookWrap, stoneWrap, gotWrap,
      h('label', { for: uid + '-desc', text: 'Description (optional)' }), desc,
      h('label', { for: uid + '-qty', text: 'Quantity (optional)' }), qty,
      h('label', { class: 'check-row' }, [have, h('span', { text: 'I have this' })]),
      h('label', { class: 'check-row' }, [active, h('span', { text: 'Active (shows up when picking supplies for a working)' })]),
      h('div', { class: 'row-actions' }, actions),
      errEl
    ].concat(extra));
  }

  // Author and the read mark are asked for only once the database has them
  var COLUMNS = 'id,name,kind,type_id,form_id,description,active,possessed,quantity,acquired_from,acquired_when';
  async function loadSupplies() {
    var res = await client.from('supplies').select(COLUMNS + ',author,read_status,blurb,notes').order('name');
    state.bookFields = state.noteFields = !res.error;
    if (res.error && res.error.code === '42703') {
      res = await client.from('supplies').select(COLUMNS + ',author,read_status').order('name');
      state.bookFields = !res.error;
    }
    if (res.error && res.error.code === '42703') res = await client.from('supplies').select(COLUMNS).order('name');
    return res;
  }

  async function loadData() {
    var all = await Promise.all([
      loadSupplies(),
      client.from('supply_types').select('id,name,active,sort_order').order('sort_order'),
      client.from('supply_forms').select('id,type_id,name,active,sort_order').order('sort_order'),
      client.from('items').select('id,name,scientific_name,description,details,aliases(alias),type:types!inner(key,name,fields)').in('type.key', STONE_KEYS.concat('herb')).order('name'),
      client.from('supply_items').select('supply_id,item_id')
    ]);
    var bad = all.filter(function (x) { return x.error; })[0];
    if (bad) return bad.error;
    state.rows = all[0].data || [];
    state.types = all[1].data || [];
    state.forms = all[2].data || [];
    state.items = all[3].data || [];
    state.stones = state.items.filter(function (i) { return STONE_KEYS.indexOf(i.type.key) !== -1; });
    state.herbs = state.items.filter(function (i) { return i.type.key === 'herb'; });
    state.links = all[4].data || [];
    return null;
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
      newPanel.appendChild(supplyForm(null, afterChange, closeNew, { hideKind: true, skipType: OWN_PAGE }));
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
      fill(typeSel, ['', 'All types'], state.types.filter(used('type_id')).filter(function (t) { return !OWN_PAGE.test(t.name); }).map(pair).concat([['none', 'No type']]), state.type);
      var forms = formsOf(Number(state.type)).filter(used('form_id'));
      if (!forms.some(function (f) { return String(f.id) === state.form; })) state.form = '';
      fill(formSel, ['', 'All forms'], forms.map(pair), state.form);
      formSel.hidden = !forms.length;
    }
    paintFilters();

    root.appendChild(h('div', { class: 'list-head' }, [h('h2', { text: 'Supplies' }), newBtn]));
    root.appendChild(newPanel);
    root.appendChild(h('div', { class: 'filter-row' }, [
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
        if (hasOwnPage(r)) return false;
        if (!state.inactive && !r.active) return false;
        if (state.owned && !r.possessed) return false;
        if (state.type === 'none' && r.type_id != null) return false;
        if (state.type && state.type !== 'none' && r.type_id !== Number(state.type)) return false;
        if (state.form && r.form_id !== Number(state.form)) return false;
        return !q || r.name.toLowerCase().indexOf(q) !== -1;
      });
      if (state.rows.every(hasOwnPage)) msg.textContent = 'No supplies yet. Tap New supply to add your first.';
      else if (!shown.length) msg.textContent = 'Nothing matches. Inactive supplies are hidden unless you turn on Show inactive.';
      else msg.textContent = '';
      state.types.concat([{ id: null, name: 'No type' }]).forEach(function (t) {
        var rows = shown.filter(function (r) { return r.type_id === t.id; });
        if (!rows.length) return;
        rows.sort(function (a, b) { return a.name.localeCompare(b.name) || typeLabel(a).localeCompare(typeLabel(b)); });
        listEl.appendChild(h('h3', { class: 'group-head', text: t.name + ' (' + rows.length + ')' }));
        listEl.appendChild(h('div', { class: 'item-list' }, rows.map(card)));
      });
    }

    async function load() {
      var error = await loadData();
      if (token !== view) return;
      if (error) { msg.textContent = ''; root.appendChild(h('p', { class: 'error', role: 'alert', text: 'Could not load your supplies: ' + error.message })); return; }
      paintFilters();
      paint();
    }

    if (state.rows) paint(); else msg.textContent = 'Loading…';
    load();
  }

  window.Supplies = {
    init: function (c, el) { client = c; root = el; window.Photos.init(c); },
    show: function () { view += 1; render(view); },
    // Used by the My Crystals page
    loadData: loadData,
    data: function () { return state; },
    form: supplyForm,
    linkedIds: linkedIds,
    typeMatches: typeMatches,
    isJewelry: isJewelry,
    STONE_TYPE: STONE_TYPE,
    HERB_TYPE: HERB_TYPE,
    DECK_TYPE: DECK_TYPE,
    LIBRARY_TYPE: LIBRARY_TYPE,
    READ_LABELS: READ_LABELS
  };
})();
