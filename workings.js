// Alyssa's Witchy Workings: the workings list and a first, simple working page.
// The list, the working page with its tab bar, and the Craft the Spell tab.
// The other four tabs arrive in later stages.
(function () {
  'use strict';

  var TZ = 'America/Denver';       // Salt Lake City (Mountain Time)
  var client = null, root = null, view = 0;
  var state = { rows: null, planned: true, cast: true, q: '' };

  // ---------- Small helpers ----------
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

  // Dates are stored as exact moments and shown in Mountain Time.
  function partsIn(ms) {
    var f = new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
    var o = {};
    f.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; });
    return o;
  }
  function offsetAt(ms) {
    var o = partsIn(ms);
    var asUtc = Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute, +o.second);
    return asUtc - Math.floor(ms / 1000) * 1000;
  }
  function localToIso(v) {                      // "2026-12-11T18:30" in Mountain Time -> ISO
    var m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(v || '');
    if (!m) return null;
    var guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    var ms = guess - offsetAt(guess);
    ms = guess - offsetAt(ms);
    return new Date(ms).toISOString();
  }
  function isoToLocal(iso) {
    if (!iso) return '';
    var o = partsIn(new Date(iso).getTime());
    return o.year + '-' + o.month + '-' + o.day + 'T' + o.hour + ':' + o.minute;
  }
  function fmt(iso) {
    return new Date(iso).toLocaleString('en-US', {
      timeZone: TZ, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit'
    });
  }
  function when(w) {                            // the date shown on a working
    if (w.status === 'cast') return w.cast_at;
    return w.target_at || null;
  }
  function sortKey(w) { return new Date(when(w) || w.created_at).getTime(); }

  function banner(text) {
    return h('p', { class: 'error', role: 'alert', text: text });
  }

  // ---------- The list ----------
  function renderList(token) {
    clear(root);
    var msg = h('p', { class: 'muted', role: 'status' });
    var listEl = h('div', { class: 'working-list' });

    var newForm = h('form', { class: 'card new-working', hidden: true });
    var titleInput = h('input', { id: 'new-title', type: 'text', maxlength: '200', required: true,
      placeholder: 'A title for the working', autocomplete: 'off' });
    var createBtn = h('button', { class: 'btn-primary', type: 'submit', text: 'Create' });
    var cancelBtn = h('button', { class: 'btn-quiet', type: 'button', text: 'Cancel' });
    var newErr = h('p', { class: 'error', role: 'alert', hidden: true });
    newForm.appendChild(h('label', { for: 'new-title', text: 'Title' }));
    newForm.appendChild(titleInput);
    newForm.appendChild(h('div', { class: 'row-actions' }, [createBtn, cancelBtn]));
    newForm.appendChild(newErr);

    var newBtn = h('button', { class: 'btn-gold', type: 'button', text: 'New working' });
    newBtn.addEventListener('click', function () {
      newForm.hidden = false; newBtn.hidden = true; titleInput.focus();
    });
    cancelBtn.addEventListener('click', function () {
      newForm.hidden = true; newBtn.hidden = false; titleInput.value = ''; newErr.hidden = true;
    });
    newForm.addEventListener('submit', function (e) {
      e.preventDefault();
      createWorking(titleInput.value.trim(), createBtn, newErr);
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
    var search = h('input', { class: 'search', type: 'search', placeholder: 'Search titles', 'aria-label': 'Search titles',
      autocomplete: 'off', value: state.q });
    search.addEventListener('input', function () { state.q = search.value; paint(); });

    root.appendChild(h('div', { class: 'list-head' }, [h('h2', { text: 'Workings' }), newBtn]));
    root.appendChild(newForm);
    root.appendChild(h('div', { class: 'filter-row' }, [toggle('Planned', 'planned'), toggle('Cast', 'cast'), search]));
    root.appendChild(msg);
    root.appendChild(listEl);

    function paint() {
      clear(listEl);
      if (!state.rows) return;
      var q = state.q.trim().toLowerCase();
      var shown = state.rows.filter(function (w) {
        if (w.status === 'planned' && !state.planned) return false;
        if (w.status === 'cast' && !state.cast) return false;
        return !q || (w.title || '').toLowerCase().indexOf(q) !== -1;
      }).sort(function (a, b) { return sortKey(b) - sortKey(a); });
      if (!state.planned && !state.cast) {
        msg.textContent = 'Turn on Planned or Cast to see your workings.';
      } else if (!state.rows.length) {
        msg.textContent = 'No workings yet. Tap New working to start your first.';
      } else if (!shown.length) {
        msg.textContent = 'Nothing matches.';
      } else {
        msg.textContent = '';
      }
      shown.forEach(function (w) {
        var d = when(w);
        var mech = w.mechanism && w.mechanism.name ? w.mechanism.name : 'No mechanism yet';
        listEl.appendChild(h('a', { class: 'working-card', href: '#/workings/' + w.id }, [
          h('span', { class: 'working-title', text: w.title }),
          h('span', { class: 'working-meta' }, [
            h('span', { class: 'badge badge-' + w.status, text: w.status === 'cast' ? 'Cast' : 'Planned' }),
            h('span', { text: mech }),
            h('span', { text: d ? fmt(d) : 'No date yet' })
          ])
        ]));
      });
    }

    if (state.rows) { paint(); }
    else { msg.textContent = 'Loading…'; }
    client.from('workings')
      .select('id,title,subtitle,status,target_at,cast_at,created_at,mechanism:mechanisms(name)')
      .then(function (res) {
        if (token !== view) return;
        if (res.error) { msg.textContent = ''; root.appendChild(banner('Could not load your workings: ' + res.error.message)); return; }
        state.rows = res.data || [];
        paint();
      });
  }

  async function createWorking(title, btn, errEl) {
    errEl.hidden = true;
    if (!title) { errEl.textContent = 'Please give the working a title.'; errEl.hidden = false; return; }
    btn.disabled = true;
    var res = await client.from('workings').insert({ title: title, status: 'planned' }).select('id').single();
    if (res.error) {
      btn.disabled = false;
      errEl.textContent = 'Could not create it: ' + res.error.message;
      errEl.hidden = false;
      return;
    }
    // Every new working starts with a copy of the default casting steps.
    var id = res.data.id;
    var tpl = await client.from('step_templates').select('position,title,body').order('position');
    if (!tpl.error && tpl.data && tpl.data.length) {
      await client.from('working_steps').insert(tpl.data.map(function (t) {
        return { working_id: id, position: t.position, title: t.title, body: t.body };
      }));
    }
    state.rows = null;
    location.hash = '#/workings/' + id;
  }

  // ---------- One working: header, tab bar and tabs ----------
  var TABS = [
    { key: 'craft',      short: 'Craft',      full: 'Craft the Spell' },
    { key: 'groundwork', short: 'Groundwork', full: 'Groundwork' },
    { key: 'materials',  short: 'Materials',  full: 'Materials' },
    { key: 'spell',      short: 'Spell',      full: 'The Spell' },
    { key: 'records',    short: 'Records',    full: 'Records' }
  ];
  var typesCache = null;

  function loadLinked(id) {
    return client.from('working_items')
      .select('item_id,gathered_at,item:items(id,name,description,scientific_name,details,type:types(key,name,fields))')
      .eq('working_id', id);
  }
  function humanize(s) {
    s = String(s).replace(/_/g, ' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  async function renderWorking(id, tabKey, token) {
    clear(root);
    root.appendChild(h('p', { class: 'muted', text: 'Loading…' }));
    var got = await Promise.all([
      client.from('workings').select('*').eq('id', id).maybeSingle(),
      client.from('mechanisms').select('id,name,active,sort_order').order('sort_order'),
      loadLinked(id)
    ]);
    if (token !== view) return;
    clear(root);
    var back = h('a', { class: 'back-link', href: '#/workings', text: '← All workings' });
    if (got[0].error || !got[0].data) {
      root.appendChild(back);
      root.appendChild(got[0].error ? banner('Could not load this working: ' + got[0].error.message)
        : h('p', { class: 'muted', text: 'That working was not found.' }));
      return;
    }
    var w = got[0].data;
    var mechs = got[1].data || [];
    var linked = got[2].data || [];
    var wrap = h('div', { class: 'working-view' });
    root.appendChild(wrap);
    if (got[2].error) wrap.appendChild(banner('Could not load the linked items: ' + got[2].error.message));

    // ----- Header -----
    var headTitle = h('h2', { class: 'wh-title' });
    var headSub = h('p', { class: 'wh-sub' });
    var headBadge = h('span', { class: 'badge' });
    var headMech = h('span');
    var headDate = h('span');
    var chips = h('div', { class: 'chips' });
    function mechName() {
      var m = mechs.filter(function (x) { return x.id === w.mechanism_id; })[0];
      return m ? m.name : 'No mechanism yet';
    }
    function paintHeader() {
      var isCast = w.status === 'cast';
      headTitle.textContent = w.title;
      headSub.textContent = w.subtitle || '';
      headSub.hidden = !w.subtitle;
      headBadge.className = 'badge badge-' + w.status;
      headBadge.textContent = isCast ? 'Cast' : 'Planned';
      headMech.textContent = mechName();
      var d = isCast ? w.cast_at : w.target_at;
      headDate.textContent = d ? fmt(d) : 'No date yet';
    }
    function paintChips() {
      clear(chips);
      linked.filter(function (li) { return li.item && li.item.type && li.item.type.key === 'intention'; })
        .forEach(function (li) { chips.appendChild(h('span', { class: 'chip', text: li.item.name })); });
      chips.hidden = !chips.firstChild;
    }

    var note = h('p', { class: 'muted', role: 'status' });
    var errEl = h('p', { class: 'error', role: 'alert', hidden: true });
    function fail(text) { errEl.textContent = text; errEl.hidden = false; note.textContent = ''; }

    // Details form (inside a fold-away box)
    var title = h('input', { id: 'w-title', type: 'text', maxlength: '200', value: w.title });
    var sub = h('input', { id: 'w-sub', type: 'text', maxlength: '300', value: w.subtitle || '', placeholder: 'A short subtitle (optional)' });
    var mech = h('select', { id: 'w-mech' });
    mech.appendChild(h('option', { value: '', text: 'No mechanism yet' }));
    mechs.forEach(function (m) {
      if (!m.active && m.id !== w.mechanism_id) return;
      var o = h('option', { value: String(m.id), text: m.name + (m.active ? '' : ' (inactive)') });
      if (m.id === w.mechanism_id) o.selected = true;
      mech.appendChild(o);
    });
    var dateLabel = h('label', { for: 'w-date' });
    var date = h('input', { id: 'w-date', type: 'datetime-local' });
    function paintDate() {
      var isCast = w.status === 'cast';
      dateLabel.textContent = isCast ? 'Cast on' : 'Target date and time (optional)';
      date.value = isoToLocal(isCast ? w.cast_at : w.target_at);
    }

    function collect() {
      errEl.hidden = true;
      var t = title.value.trim();
      if (!t) { fail('The title cannot be empty.'); return null; }
      var out = { title: t, subtitle: sub.value.trim() || null, mechanism_id: mech.value ? Number(mech.value) : null };
      var iso = localToIso(date.value);
      if (w.status === 'cast') {
        if (!iso) { fail('A cast working needs a date and time.'); return null; }
        out.cast_at = iso;
      } else {
        out.target_at = iso;
      }
      return out;
    }

    var saveBtn = h('button', { class: 'btn-primary', type: 'button', text: 'Save changes' });
    saveBtn.addEventListener('click', async function () {
      var fields = collect();
      if (!fields) return;
      saveBtn.disabled = true;
      var r = await client.from('workings').update(fields).eq('id', w.id);
      saveBtn.disabled = false;
      if (r.error) { fail('Could not save: ' + r.error.message); return; }
      Object.assign(w, fields);
      state.rows = null;
      paintHeader();
      note.textContent = 'Saved.';
    });

    // Mark as cast
    var castPanel = h('div', { class: 'card confirm-panel', hidden: true });
    var castDate = h('input', { id: 'cast-date', type: 'datetime-local' });
    var castGo = h('button', { class: 'btn-primary', type: 'button', text: 'Yes, it is cast' });
    var castNo = h('button', { class: 'btn-quiet', type: 'button', text: 'Not yet' });
    castPanel.appendChild(h('p', { text: 'Mark this working as cast? Check the date and time; you can change them.' }));
    castPanel.appendChild(h('label', { for: 'cast-date', text: 'Cast on' }));
    castPanel.appendChild(castDate);
    castPanel.appendChild(h('div', { class: 'row-actions' }, [castGo, castNo]));
    var castBtn = h('button', { class: 'btn-gold', type: 'button', text: 'Mark as cast' });
    castBtn.addEventListener('click', function () {
      castDate.value = isoToLocal(new Date().toISOString());
      castPanel.hidden = false; castBtn.hidden = true;
    });
    castNo.addEventListener('click', function () { castPanel.hidden = true; castBtn.hidden = false; });
    castGo.addEventListener('click', async function () {
      var iso = localToIso(castDate.value);
      if (!iso) { fail('Please choose the date and time it was cast.'); return; }
      var t = title.value.trim();
      if (!t) { fail('The title cannot be empty.'); return; }
      var fields = { title: t, subtitle: sub.value.trim() || null, mechanism_id: mech.value ? Number(mech.value) : null,
        status: 'cast', cast_at: iso };
      castGo.disabled = true;
      var r = await client.from('workings').update(fields).eq('id', w.id);
      castGo.disabled = false;
      if (r.error) { fail('Could not mark it as cast: ' + r.error.message); return; }
      Object.assign(w, fields);
      state.rows = null;
      castPanel.hidden = true; castBtn.hidden = true;
      paintHeader(); paintDate();
      note.textContent = 'Marked as cast.';
    });

    // Delete, with an "are you sure" step
    var delPanel = h('div', { class: 'card confirm-panel danger', hidden: true });
    var delGo = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, delete it' });
    var delNo = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep it' });
    delPanel.appendChild(h('p', { text: 'Delete “' + w.title + '”? This also deletes its steps, tasks and notes, and it cannot be undone.' }));
    delPanel.appendChild(h('div', { class: 'row-actions' }, [delGo, delNo]));
    var delBtn = h('button', { class: 'btn-quiet btn-delete', type: 'button', text: 'Delete this working' });
    delBtn.addEventListener('click', function () { delPanel.hidden = false; delBtn.hidden = true; });
    delNo.addEventListener('click', function () { delPanel.hidden = true; delBtn.hidden = false; });
    delGo.addEventListener('click', async function () {
      delGo.disabled = true;
      var r = await client.from('workings').delete().eq('id', w.id);
      if (r.error) { delGo.disabled = false; fail('Could not delete it: ' + r.error.message); return; }
      state.rows = null;
      location.hash = '#/workings';
    });

    var detailsForm = h('form', { class: 'details-form' }, [
      h('label', { for: 'w-title', text: 'Title' }), title,
      h('label', { for: 'w-sub', text: 'Subtitle' }), sub,
      h('label', { for: 'w-mech', text: 'Mechanism' }), mech,
      dateLabel, date,
      h('div', { class: 'row-actions' }, [saveBtn]),
      note, errEl
    ]);
    detailsForm.addEventListener('submit', function (e) { e.preventDefault(); });
    var detailsBox = h('details', { class: 'card details-box' }, [
      h('summary', { text: 'Edit details' }),
      detailsForm,
      h('div', { class: 'danger-zone' }, [delBtn, delPanel])
    ]);

    var header = h('header', { class: 'working-head' }, [
      back,
      h('div', { class: 'wh-top' }, [headTitle, castBtn]),
      headSub,
      h('p', { class: 'wh-meta' }, [headBadge, headMech, headDate]),
      chips,
      castPanel,
      detailsBox
    ]);
    wrap.appendChild(header);
    if (w.status === 'cast') castBtn.hidden = true;
    paintHeader(); paintDate(); paintChips();

    // ----- Tab bar and panels -----
    var tabBar = h('nav', { class: 'tabbar', 'aria-label': 'Parts of this working' });
    var panels = {};
    var tabButtons = {};
    TABS.forEach(function (t) {
      var b = h('button', { class: 'tab', type: 'button' }, [
        h('span', { class: 'tab-short', text: t.short }),
        h('span', { class: 'tab-full', text: t.full })
      ]);
      b.addEventListener('click', function () { showTab(t.key); });
      tabButtons[t.key] = b;
      tabBar.appendChild(b);
      panels[t.key] = h('section', { class: 'tab-panel', hidden: true });
    });
    wrap.appendChild(tabBar);
    TABS.forEach(function (t) { wrap.appendChild(panels[t.key]); });

    function showTab(key, keepHash) {
      TABS.forEach(function (t) {
        panels[t.key].hidden = t.key !== key;
        if (t.key === key) tabButtons[t.key].setAttribute('aria-current', 'page');
        else tabButtons[t.key].removeAttribute('aria-current');
      });
      if (!keepHash) { try { history.replaceState(null, '', '#/workings/' + w.id + '/' + key); } catch (e) { /* ignore */ } }
    }

    ['groundwork', 'materials', 'spell', 'records'].forEach(function (k) {
      var t = TABS.filter(function (x) { return x.key === k; })[0];
      panels[k].appendChild(h('h3', { text: t.full }));
      panels[k].appendChild(h('p', { class: 'muted', text: 'This tab is coming in a later stage.' }));
    });

    buildCraft(panels.craft);
    var startKey = TABS.some(function (t) { return t.key === tabKey; }) ? tabKey : 'craft';
    showTab(startKey, true);

    // ----- Craft the Spell -----
    function buildCraft(panel) {
      var need = h('textarea', { id: 'w-need', rows: '4' }, [w.need || '']);
      var ethics = h('textarea', { id: 'w-ethics', rows: '4' }, [w.ethics || '']);
      var refined = h('textarea', { id: 'w-refined', rows: '4' }, [w.refined_goal || '']);
      var craftNote = h('p', { class: 'muted', role: 'status' });
      var craftErr = h('p', { class: 'error', role: 'alert', hidden: true });
      var craftSave = h('button', { class: 'btn-primary', type: 'button', text: 'Save' });
      craftSave.addEventListener('click', async function () {
        craftErr.hidden = true; craftNote.textContent = '';
        var fields = { need: need.value.trim() || null, ethics: ethics.value.trim() || null,
          refined_goal: refined.value.trim() || null };
        craftSave.disabled = true;
        var r = await client.from('workings').update(fields).eq('id', w.id);
        craftSave.disabled = false;
        if (r.error) { craftErr.textContent = 'Could not save: ' + r.error.message; craftErr.hidden = false; return; }
        Object.assign(w, fields);
        state.rows = null;
        craftNote.textContent = 'Saved.';
      });
      var writing = h('div', { class: 'card' }, [
        h('label', { for: 'w-need', text: 'Need or desire' }),
        h('p', { class: 'hint', text: 'What do you want, and why do you want it?' }), need,
        h('label', { for: 'w-ethics', text: 'Ethical considerations' }),
        h('p', { class: 'hint', text: 'Who could this affect? Is it fair, and is anyone’s consent involved?' }), ethics,
        h('label', { for: 'w-refined', text: 'Refined intention' }),
        h('p', { class: 'hint', text: 'State it clearly, in your own words.' }), refined,
        h('div', { class: 'row-actions' }, [craftSave]), craftNote, craftErr
      ]);

      // Linked items
      var listEl = h('div', { class: 'item-list' });
      var emptyMsg = h('p', { class: 'muted' });
      var addBtn = h('button', { class: 'btn-gold', type: 'button', text: 'Add item' });
      var picker = h('div', { class: 'card picker', hidden: true });
      addBtn.addEventListener('click', function () { picker.hidden = false; addBtn.hidden = true; openPicker(); });

      var pSearch = h('input', { type: 'search', class: 'search', placeholder: 'Search items by name', 'aria-label': 'Search items by name', autocomplete: 'off' });
      var pType = h('select', { 'aria-label': 'Filter by type' });
      pType.appendChild(h('option', { value: '', text: 'All types' }));
      var pResults = h('div', { class: 'pick-results' });
      var pMsg = h('p', { class: 'muted', role: 'status' });
      var pDone = h('button', { class: 'btn-quiet', type: 'button', text: 'Done' });
      pDone.addEventListener('click', function () { picker.hidden = true; addBtn.hidden = false; });
      picker.appendChild(h('div', { class: 'filter-row' }, [pSearch, pType]));
      picker.appendChild(pMsg);
      picker.appendChild(pResults);
      picker.appendChild(h('div', { class: 'row-actions' }, [pDone]));

      var searchSeq = 0, searchTimer = null;
      async function runSearch() {
        var mine = ++searchSeq;
        pMsg.textContent = 'Searching…';
        var q = client.from('items').select('id,name,description,type:types(key,name)').order('name').limit(40);
        var text = pSearch.value.trim().replace(/[\\%_]/g, '\\$&');
        if (text) q = q.ilike('name', '%' + text + '%');
        if (pType.value) q = q.eq('type_id', Number(pType.value));
        var r = await q;
        if (mine !== searchSeq || token !== view) return;
        clear(pResults);
        if (r.error) { pMsg.textContent = 'Could not search: ' + r.error.message; return; }
        var have = {};
        linked.forEach(function (li) { have[li.item_id] = true; });
        var rows = (r.data || []).filter(function (it) { return !have[it.id]; });
        pMsg.textContent = rows.length ? '' : 'Nothing to add here. Items already linked are not shown.';
        rows.forEach(function (it) {
          var b = h('button', { class: 'pick-row', type: 'button' }, [
            h('span', { class: 'pick-name', text: it.name }),
            h('span', { class: 'type-tag', text: it.type ? it.type.name : '' }),
            it.description ? h('span', { class: 'pick-desc', text: it.description }) : null
          ]);
          b.addEventListener('click', async function () {
            b.disabled = true;
            var ins = await client.from('working_items').insert({ working_id: w.id, item_id: it.id });
            if (ins.error) { b.disabled = false; pMsg.textContent = 'Could not add it: ' + ins.error.message; return; }
            await refreshLinked();
            runSearch();
          });
          pResults.appendChild(b);
        });
      }
      pSearch.addEventListener('input', function () { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 250); });
      pType.addEventListener('change', runSearch);
      async function openPicker() {
        if (!typesCache) {
          var tr = await client.from('types').select('id,key,name').order('name');
          if (!tr.error) typesCache = tr.data || [];
        }
        if (pType.options.length === 1) {
          (typesCache || []).forEach(function (t) { pType.appendChild(h('option', { value: String(t.id), text: t.name })); });
        }
        pSearch.focus();
        runSearch();
      }

      function paintLinked() {
        clear(listEl);
        var items = linked.filter(function (li) { return li.item; }).slice().sort(function (a, b) {
          var ai = a.item.type && a.item.type.key === 'intention' ? 0 : 1;
          var bi = b.item.type && b.item.type.key === 'intention' ? 0 : 1;
          if (ai !== bi) return ai - bi;
          var at = a.item.type ? a.item.type.name : '', bt = b.item.type ? b.item.type.name : '';
          return at.localeCompare(bt) || a.item.name.localeCompare(b.item.name);
        });
        emptyMsg.textContent = items.length ? '' : 'Nothing linked yet. Add intentions, herbs, crystals and anything else this working draws on.';
        items.forEach(function (li) { listEl.appendChild(itemCard(li)); });
      }
      async function refreshLinked() {
        var r = await loadLinked(w.id);
        if (token !== view) return;
        if (!r.error) { linked = r.data || []; }
        paintLinked(); paintChips();
      }

      function itemCard(li) {
        var it = li.item;
        var d = h('details', { class: 'item-card' });
        d.appendChild(h('summary', null, [
          h('span', { class: 'item-name', text: it.name }),
          h('span', { class: 'type-tag', text: it.type ? it.type.name : '' })
        ]));
        var body = h('div', { class: 'item-body' });
        if (it.scientific_name) body.appendChild(h('p', { class: 'sci', text: it.scientific_name }));
        if (it.description) body.appendChild(h('p', { text: it.description }));
        var fields = it.type && Array.isArray(it.type.fields) ? it.type.fields : [];
        var det = it.details || {};
        var rows = [];
        fields.forEach(function (f) {
          var v = det[f.name];
          if (v == null || v === '' || (Array.isArray(v) && !v.length)) return;
          rows.push(h('div', { class: 'kv' }, [
            h('dt', { text: humanize(f.name) }),
            h('dd', { text: Array.isArray(v) ? v.join(', ') : String(v) })
          ]));
        });
        if (rows.length) body.appendChild(h('dl', { class: 'kvs' }, rows));
        var conn = h('div', { class: 'connections' });
        body.appendChild(conn);

        var rm = h('button', { class: 'btn-quiet btn-delete', type: 'button', text: 'Remove from this working' });
        var rmPanel = h('div', { class: 'confirm-inline', hidden: true });
        var rmGo = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, remove it' });
        var rmNo = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep it' });
        rmPanel.appendChild(h('p', { text: 'Remove “' + it.name + '” from this working? The item stays in your database.' }));
        rmPanel.appendChild(h('div', { class: 'row-actions' }, [rmGo, rmNo]));
        rm.addEventListener('click', function () { rmPanel.hidden = false; rm.hidden = true; });
        rmNo.addEventListener('click', function () { rmPanel.hidden = true; rm.hidden = false; });
        rmGo.addEventListener('click', async function () {
          rmGo.disabled = true;
          var r = await client.from('working_items').delete().eq('working_id', w.id).eq('item_id', it.id);
          if (r.error) { rmGo.disabled = false; conn.appendChild(banner('Could not remove it: ' + r.error.message)); return; }
          await refreshLinked();
        });
        body.appendChild(h('div', { class: 'row-actions' }, [rm]));
        body.appendChild(rmPanel);
        d.appendChild(body);

        var loaded = false;
        d.addEventListener('toggle', function () {
          if (!d.open || loaded) return;
          loaded = true;
          loadConnections(it.id, conn);
        });
        return d;
      }

      panel.appendChild(h('h3', { text: 'Craft the Spell' }));
      panel.appendChild(writing);
      panel.appendChild(h('div', { class: 'list-head sub-head' }, [h('h3', { text: 'Linked items' }), addBtn]));
      panel.appendChild(picker);
      panel.appendChild(emptyMsg);
      panel.appendChild(listEl);
      paintLinked();
    }
  }

  // What an item is connected to (read-only), from the links table
  async function loadConnections(itemId, el) {
    el.appendChild(h('p', { class: 'muted', text: 'Loading connections…' }));
    var r = await client.from('links')
      .select('from_id,to_id,relation:relations(label,reverse_label),from:items!links_from_id_fkey(name),to:items!links_to_id_fkey(name)')
      .or('from_id.eq.' + itemId + ',to_id.eq.' + itemId);
    clear(el);
    if (r.error) { el.appendChild(h('p', { class: 'muted', text: 'Connections could not be loaded.' })); return; }
    var groups = {}, order = [];
    (r.data || []).forEach(function (l) {
      if (!l.relation) return;
      var outgoing = l.from_id === itemId;
      var label = outgoing ? l.relation.label : l.relation.reverse_label;
      var other = outgoing ? l.to : l.from;
      if (!other) return;
      if (!groups[label]) { groups[label] = []; order.push(label); }
      groups[label].push(other.name);
    });
    if (!order.length) { el.appendChild(h('p', { class: 'muted', text: 'No connections in your database yet.' })); return; }
    el.appendChild(h('h4', { text: 'Connections' }));
    var rows = order.map(function (label) {
      return h('div', { class: 'kv' }, [h('dt', { text: humanize(label) }), h('dd', { text: groups[label].sort().join(', ') })]);
    });
    el.appendChild(h('dl', { class: 'kvs' }, rows));
  }

  // ---------- Entry points ----------
  window.Workings = {
    init: function (c, el) { client = c; root = el; },
    show: function (id, tab) {
      view += 1;
      var token = view;
      if (id && /^\d+$/.test(id)) renderWorking(Number(id), tab, token);
      else renderList(token);
    },
    reset: function () { state.rows = null; }
  };
})();
