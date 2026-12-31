// Alyssa's Witchy Workings: the workings list and a first, simple working page.
// The list, the working page with its tab bar, and the tabs: Craft the Spell,
// Groundwork, Materials, The Spell and Records.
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
      if (sidePaint) sidePaint();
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

    var currentKey = null, spellLayout = null, sidePaint = null;
    function showTab(key, keepHash) {
      currentKey = key;
      setWake(key === 'spell');
      TABS.forEach(function (t) {
        panels[t.key].hidden = t.key !== key;
        if (t.key === key) tabButtons[t.key].setAttribute('aria-current', 'page');
        else tabButtons[t.key].removeAttribute('aria-current');
      });
      if (key === 'materials' && materialsPaint) materialsPaint();
      if (key === 'craft' && craftRepaint) craftRepaint();
      if (spellLayout) spellLayout(key);
      if (!keepHash) { try { history.replaceState(null, '', '#/workings/' + w.id + '/' + key); } catch (e) { /* ignore */ } }
    }

    buildCraft(panels.craft);
    buildMaterials(panels.materials);
    buildSpell(panels.spell);
    buildGroundwork(panels.groundwork);
    buildRecords(panels.records);
    buildSpellSide(panels.spell);
    var startKey = TABS.some(function (t) { return t.key === tabKey; }) ? tabKey : 'craft';
    showTab(startKey, true);

    // ----- Side panel beside The Spell (wide screens only) -----
    function buildSpellSide(panel) {
      var main = h('div', { class: 'spell-main' });
      while (panel.firstChild) main.appendChild(panel.firstChild);

      var view2 = 'materials', openItems = {};
      var matBtn = h('button', { class: 'toggle', type: 'button', text: 'Materials' });
      var itemBtn = h('button', { class: 'toggle', type: 'button', text: 'Item details' });
      var recBtn = h('button', { class: 'toggle', type: 'button', text: 'Records' });
      var detailsEl = h('div', { class: 'side-details' });
      var body = h('div', { class: 'side-body' }, [detailsEl]);
      var side = h('aside', { class: 'spell-side', hidden: true, 'aria-label': 'Reference panel' }, [
        h('div', { class: 'side-switch' }, [matBtn, itemBtn, recBtn]), body
      ]);
      panel.appendChild(main);
      panel.appendChild(side);

      function pick(which) {
        view2 = which;
        matBtn.setAttribute('aria-pressed', String(which === 'materials'));
        itemBtn.setAttribute('aria-pressed', String(which === 'details'));
        recBtn.setAttribute('aria-pressed', String(which === 'records'));
        detailsEl.hidden = which !== 'details';
        ['materials', 'records'].forEach(function (name) {
          if (panels[name].parentNode === body) panels[name].hidden = which !== name;
        });
      }
      matBtn.addEventListener('click', function () { pick('materials'); });
      itemBtn.addEventListener('click', function () { pick('details'); });
      recBtn.addEventListener('click', function () { pick('records'); });

      sidePaint = function () {
        clear(detailsEl);
        var items = linked.filter(function (li) { return li.item; }).slice().sort(function (a, b) {
          var ai = a.item.type && a.item.type.key === 'intention' ? 0 : 1;
          var bi = b.item.type && b.item.type.key === 'intention' ? 0 : 1;
          return ai - bi || a.item.name.localeCompare(b.item.name);
        });
        if (!items.length) detailsEl.appendChild(h('p', { class: 'muted', text: 'Nothing linked yet. Link items in Craft the Spell.' }));
        items.forEach(function (li) {
          var it = li.item;
          var det = itemDetails(it, true);
          det.hidden = false;
          det.className = 'item-body';
          var d = h('details', { class: 'item-card' }, [
            h('summary', null, [
              h('span', { class: 'item-name', text: it.name }),
              h('span', { class: 'type-tag', text: it.type ? it.type.name : '' })
            ]),
            det
          ]);
          d.addEventListener('toggle', function () {
            openItems[it.id] = d.open;
            if (d.open) det.openUp();
          });
          if (openItems[it.id]) d.open = true;
          detailsEl.appendChild(d);
        });
      };
      sidePaint();
      pick(view2);

      // The Materials and Records tabs themselves move into the panel, so they work the same in both places.
      var wide = window.matchMedia('(min-width: 1000px)');
      spellLayout = function (key) {
        var split = wide.matches && key === 'spell';
        panel.classList.toggle('split', split);
        side.hidden = !split;
        if (split) {
          if (panels.materials.parentNode !== body) {
            body.appendChild(panels.materials);
            if (materialsPaint) materialsPaint();
          }
          if (panels.records.parentNode !== body) body.appendChild(panels.records);
          panels.materials.hidden = view2 !== 'materials';
          panels.records.hidden = view2 !== 'records';
        } else if (panels.materials.parentNode === body) {
          wrap.insertBefore(panels.materials, panel);
          wrap.appendChild(panels.records);
          panels.records.hidden = key !== 'records';
          panels.materials.hidden = key !== 'materials';
          if (key === 'materials' && materialsPaint) materialsPaint();
        }
      };
      function onWide() {
        if (token !== view) { wide.removeEventListener('change', onWide); return; }
        spellLayout(currentKey);
      }
      wide.addEventListener('change', onWide);
    }

    // ----- The Spell: written steps with a tick box each -----
    function buildSpell(panel) {
      var steps = [];
      var listEl = h('div', { class: 'step-list' });
      var progress = h('p', { class: 'step-progress', role: 'status' });
      var bar = h('div', { class: 'step-bar', 'aria-hidden': 'true' }, [h('span')]);
      var errEl = h('p', { class: 'error', role: 'alert', hidden: true });
      var addBtn = h('button', { class: 'btn-gold', type: 'button', text: 'Add a step' });
      panel.appendChild(h('h3', { text: 'The Spell' }));
      panel.appendChild(h('p', { class: 'hint', text: 'Write each part of the spell in its step. Tick a step as you cast it. Text saves by itself when you tap away.' }));
      wakeNote = h('p', { class: 'hint', text: 'Your screen will stay awake while this tab is open.', hidden: true });
      panel.appendChild(wakeNote);
      showWake();
      panel.appendChild(progress);
      panel.appendChild(bar);
      panel.appendChild(errEl);
      panel.appendChild(listEl);
      panel.appendChild(h('div', { class: 'row-actions' }, [addBtn]));

      function fail(msg) { errEl.textContent = msg; errEl.hidden = false; }
      function updateProgress() {
        var done = steps.filter(function (x) { return x.checked_at; }).length;
        progress.textContent = steps.length ? done + ' of ' + steps.length + ' steps done' : '';
        bar.firstChild.style.width = steps.length ? Math.round(done * 100 / steps.length) + '%' : '0%';
        bar.hidden = !steps.length;
      }
      function sorted() { steps.sort(function (a, b) { return a.position - b.position; }); }

      function stepCard(st, idx) {
        var card = h('article', { class: 'card step-card' + (st.checked_at ? ' done' : '') });
        var tick = h('input', { type: 'checkbox', 'aria-label': 'Done: ' + st.title });
        tick.checked = !!st.checked_at;
        var when = h('span', { class: 'step-when', text: st.checked_at ? 'Done ' + fmt(st.checked_at) : '' });
        var title = h('input', { type: 'text', class: 'step-title', maxlength: '200', value: st.title, 'aria-label': 'Step title', autocomplete: 'off' });
        var body = h('textarea', { class: 'step-body', rows: '4', 'aria-label': 'Written spell for ' + st.title, placeholder: 'Write this part of the spell here' }, [st.body || '']);
        var saved = h('span', { class: 'step-saved', role: 'status' });
        var up = h('button', { class: 'btn-quiet', type: 'button', 'aria-label': 'Move step up', text: '↑' });
        var down = h('button', { class: 'btn-quiet', type: 'button', 'aria-label': 'Move step down', text: '↓' });
        var rm = h('button', { class: 'btn-quiet btn-delete', type: 'button', text: 'Remove' });
        up.disabled = idx === 0; down.disabled = idx === steps.length - 1;

        tick.addEventListener('change', async function () {
          var val = tick.checked ? new Date().toISOString() : null;
          tick.disabled = true;
          var r = await client.from('working_steps').update({ checked_at: val }).eq('id', st.id);
          tick.disabled = false;
          if (r.error) { tick.checked = !tick.checked; fail('Could not save the tick: ' + r.error.message); return; }
          errEl.hidden = true;
          st.checked_at = val;
          card.classList.toggle('done', !!val);
          when.textContent = val ? 'Done ' + fmt(val) : '';
          updateProgress();
        });

        var timer = null, lastTitle = st.title, lastBody = st.body || '';
        async function saveText() {
          clearTimeout(timer);
          var t = title.value.trim();
          if (!t) { title.value = lastTitle; t = lastTitle; }
          var b = body.value;
          if (t === lastTitle && b === lastBody) return;
          saved.textContent = 'Saving…';
          var r = await client.from('working_steps').update({ title: t, body: b }).eq('id', st.id);
          if (r.error) { saved.textContent = 'Not saved'; fail('Could not save this step: ' + r.error.message); return; }
          errEl.hidden = true;
          lastTitle = t; lastBody = b; st.title = t; st.body = b;
          saved.textContent = 'Saved';
          setTimeout(function () { if (saved.textContent === 'Saved') saved.textContent = ''; }, 2500);
        }
        body.addEventListener('input', function () { saved.textContent = 'Unsaved…'; clearTimeout(timer); timer = setTimeout(saveText, 1200); });
        title.addEventListener('input', function () { saved.textContent = 'Unsaved…'; clearTimeout(timer); timer = setTimeout(saveText, 1200); });
        title.addEventListener('change', saveText);
        body.addEventListener('blur', saveText);
        title.addEventListener('blur', saveText);

        async function move(delta) {
          var other = steps[idx + delta];
          if (!other) return;
          up.disabled = down.disabled = true;
          var a = st.position, b = other.position;
          var r1 = await client.from('working_steps').update({ position: b }).eq('id', st.id);
          var r2 = r1.error ? r1 : await client.from('working_steps').update({ position: a }).eq('id', other.id);
          if (r1.error || r2.error) { fail('Could not move the step: ' + (r1.error || r2.error).message); paint(); return; }
          errEl.hidden = true;
          st.position = b; other.position = a; sorted(); paint();
          var again = listEl.querySelectorAll('.step-card')[idx + delta];
          var btn = again && again.querySelector(delta < 0 ? '[aria-label="Move step up"]' : '[aria-label="Move step down"]');
          if (btn && !btn.disabled) btn.focus();
        }
        up.addEventListener('click', function () { move(-1); });
        down.addEventListener('click', function () { move(1); });

        var confirm = h('div', { class: 'confirm-inline', hidden: true });
        var go = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, remove it' });
        var no = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep it' });
        confirm.appendChild(h('p', { text: 'Remove “' + st.title + '” and the text written in it? This cannot be undone.' }));
        confirm.appendChild(h('div', { class: 'row-actions' }, [go, no]));
        rm.addEventListener('click', function () { confirm.hidden = false; rm.hidden = true; });
        no.addEventListener('click', function () { confirm.hidden = true; rm.hidden = false; });
        go.addEventListener('click', async function () {
          go.disabled = true;
          var r = await client.from('working_steps').delete().eq('id', st.id);
          if (r.error) { go.disabled = false; fail('Could not remove the step: ' + r.error.message); return; }
          errEl.hidden = true;
          steps = steps.filter(function (x) { return x.id !== st.id; });
          paint();
        });

        card.appendChild(h('div', { class: 'step-top' }, [
          h('label', { class: 'step-tick' }, [tick]),
          title
        ]));
        card.appendChild(when);
        card.appendChild(body);
        card.appendChild(h('div', { class: 'step-foot' }, [
          h('div', { class: 'row-btns' }, [up, down, rm]), saved
        ]));
        card.appendChild(confirm);
        return card;
      }

      function paint() {
        clear(listEl);
        if (!steps.length) listEl.appendChild(h('p', { class: 'muted', text: 'No steps yet. Add the first one below.' }));
        steps.forEach(function (st, i) { listEl.appendChild(stepCard(st, i)); });
        updateProgress();
      }

      addBtn.addEventListener('click', async function () {
        addBtn.disabled = true;
        var pos = steps.reduce(function (m, x) { return Math.max(m, x.position); }, 0) + 1;
        var r = await client.from('working_steps')
          .insert({ working_id: w.id, position: pos, title: 'New step', body: '' }).select().single();
        addBtn.disabled = false;
        if (r.error || !r.data) { fail('Could not add a step: ' + (r.error ? r.error.message : 'no answer')); return; }
        errEl.hidden = true;
        steps.push(r.data); sorted(); paint();
        var cards = listEl.querySelectorAll('.step-card');
        var t = cards[cards.length - 1].querySelector('.step-title');
        t.focus(); t.select();
      });

      (async function load() {
        progress.textContent = 'Loading…';
        var r = await client.from('working_steps')
          .select('id,position,title,body,checked_at').eq('working_id', w.id).order('position');
        if (r.error) { progress.textContent = ''; fail('Could not load the steps: ' + r.error.message); return; }
        steps = r.data || []; sorted(); paint();
      })();
    }

    // ----- Groundwork: a to-do list for before casting -----
    function buildGroundwork(panel) {
      var tasks = [];
      var listEl = h('div', { class: 'step-list' });
      var progress = h('p', { class: 'step-progress', role: 'status' });
      var bar = h('div', { class: 'step-bar', 'aria-hidden': 'true' }, [h('span')]);
      var errEl = h('p', { class: 'error', role: 'alert', hidden: true });
      var addBtn = h('button', { class: 'btn-gold', type: 'button', text: 'Add a task' });
      panel.appendChild(h('h3', { text: 'Groundwork' }));
      panel.appendChild(h('p', { class: 'hint', text: 'Things to do in the physical world before you cast. Tick a task when it is done. Text saves by itself after a pause.' }));
      panel.appendChild(progress);
      panel.appendChild(bar);
      panel.appendChild(errEl);
      panel.appendChild(listEl);
      panel.appendChild(h('div', { class: 'row-actions' }, [addBtn]));

      function fail(msg) { errEl.textContent = msg; errEl.hidden = false; }
      function updateProgress() {
        var done = tasks.filter(function (x) { return x.done_at; }).length;
        progress.textContent = tasks.length ? done + ' of ' + tasks.length + ' tasks done' : '';
        bar.firstChild.style.width = tasks.length ? Math.round(done * 100 / tasks.length) + '%' : '0%';
        bar.hidden = !tasks.length;
      }
      function sorted() { tasks.sort(function (a, b) { return a.position - b.position; }); }

      function taskCard(t, idx) {
        var card = h('article', { class: 'card step-card' + (t.done_at ? ' done' : '') });
        var tick = h('input', { type: 'checkbox', 'aria-label': 'Done' });
        tick.checked = !!t.done_at;
        var whenEl = h('span', { class: 'step-when', text: t.done_at ? 'Done ' + fmt(t.done_at) : '' });
        var text = h('input', { type: 'text', class: 'step-title', maxlength: '300', value: t.text, 'aria-label': 'Task', autocomplete: 'off' });
        var saved = h('span', { class: 'step-saved', role: 'status' });
        var up = h('button', { class: 'btn-quiet', type: 'button', 'aria-label': 'Move task up', text: '↑' });
        var down = h('button', { class: 'btn-quiet', type: 'button', 'aria-label': 'Move task down', text: '↓' });
        var rm = h('button', { class: 'btn-quiet btn-delete', type: 'button', text: 'Remove' });
        up.disabled = idx === 0; down.disabled = idx === tasks.length - 1;

        tick.addEventListener('change', async function () {
          var val = tick.checked ? new Date().toISOString() : null;
          tick.disabled = true;
          var r = await client.from('working_tasks').update({ done_at: val }).eq('id', t.id);
          tick.disabled = false;
          if (r.error) { tick.checked = !tick.checked; fail('Could not save the tick: ' + r.error.message); return; }
          errEl.hidden = true;
          t.done_at = val;
          card.classList.toggle('done', !!val);
          whenEl.textContent = val ? 'Done ' + fmt(val) : '';
          updateProgress();
        });

        var timer = null, last = t.text;
        async function saveText() {
          clearTimeout(timer);
          var v = text.value.trim();
          if (!v) { text.value = last; v = last; }
          if (v === last) return;
          saved.textContent = 'Saving…';
          var r = await client.from('working_tasks').update({ text: v }).eq('id', t.id);
          if (r.error) { saved.textContent = 'Not saved'; fail('Could not save this task: ' + r.error.message); return; }
          errEl.hidden = true;
          last = v; t.text = v;
          saved.textContent = 'Saved';
          setTimeout(function () { if (saved.textContent === 'Saved') saved.textContent = ''; }, 2500);
        }
        text.addEventListener('input', function () { saved.textContent = 'Unsaved…'; clearTimeout(timer); timer = setTimeout(saveText, 1200); });
        text.addEventListener('change', saveText);
        text.addEventListener('blur', saveText);

        async function move(delta) {
          var other = tasks[idx + delta];
          if (!other) return;
          up.disabled = down.disabled = true;
          var a = t.position, b = other.position;
          var r1 = await client.from('working_tasks').update({ position: b }).eq('id', t.id);
          var r2 = r1.error ? r1 : await client.from('working_tasks').update({ position: a }).eq('id', other.id);
          if (r1.error || r2.error) { fail('Could not move the task: ' + (r1.error || r2.error).message); paint(); return; }
          errEl.hidden = true;
          t.position = b; other.position = a; sorted(); paint();
          var again = listEl.querySelectorAll('.step-card')[idx + delta];
          var btn = again && again.querySelector(delta < 0 ? '[aria-label="Move task up"]' : '[aria-label="Move task down"]');
          if (btn && !btn.disabled) btn.focus();
        }
        up.addEventListener('click', function () { move(-1); });
        down.addEventListener('click', function () { move(1); });

        var confirm = h('div', { class: 'confirm-inline', hidden: true });
        var go = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, remove it' });
        var no = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep it' });
        confirm.appendChild(h('p', { text: 'Remove “' + t.text + '” from the list? This cannot be undone.' }));
        confirm.appendChild(h('div', { class: 'row-actions' }, [go, no]));
        rm.addEventListener('click', function () { confirm.hidden = false; rm.hidden = true; });
        no.addEventListener('click', function () { confirm.hidden = true; rm.hidden = false; });
        go.addEventListener('click', async function () {
          go.disabled = true;
          var r = await client.from('working_tasks').delete().eq('id', t.id);
          if (r.error) { go.disabled = false; fail('Could not remove the task: ' + r.error.message); return; }
          errEl.hidden = true;
          tasks = tasks.filter(function (x) { return x.id !== t.id; });
          paint();
        });

        card.appendChild(h('div', { class: 'step-top' }, [
          h('label', { class: 'step-tick' }, [tick]),
          text
        ]));
        card.appendChild(whenEl);
        card.appendChild(h('div', { class: 'step-foot' }, [
          h('div', { class: 'row-btns' }, [up, down, rm]), saved
        ]));
        card.appendChild(confirm);
        return card;
      }

      function paint() {
        clear(listEl);
        if (!tasks.length) listEl.appendChild(h('p', { class: 'muted', text: 'No tasks yet. Add the first one below.' }));
        tasks.forEach(function (t, i) { listEl.appendChild(taskCard(t, i)); });
        updateProgress();
      }

      addBtn.addEventListener('click', async function () {
        addBtn.disabled = true;
        var pos = tasks.reduce(function (m, x) { return Math.max(m, x.position); }, 0) + 1;
        var r = await client.from('working_tasks')
          .insert({ working_id: w.id, position: pos, text: 'New task' }).select().single();
        addBtn.disabled = false;
        if (r.error || !r.data) { fail('Could not add a task: ' + (r.error ? r.error.message : 'no answer')); return; }
        errEl.hidden = true;
        tasks.push(r.data); sorted(); paint();
        var cards = listEl.querySelectorAll('.step-card');
        var inp = cards[cards.length - 1].querySelector('.step-title');
        inp.focus(); inp.select();
      });

      (async function load() {
        progress.textContent = 'Loading…';
        var r = await client.from('working_tasks')
          .select('id,position,text,done_at').eq('working_id', w.id).order('position');
        if (r.error) { progress.textContent = ''; fail('Could not load the tasks: ' + r.error.message); return; }
        tasks = r.data || []; sorted(); paint();
      })();
    }

    // ----- Records: dated, collapsible notes, oldest first -----
    function buildRecords(panel) {
      var notes = [], openIds = {}, cards = {};
      var listEl = h('div', { class: 'step-list' });
      var errEl = h('p', { class: 'error', role: 'alert', hidden: true });
      var addBtn = h('button', { class: 'btn-gold', type: 'button', text: 'Add a record' });
      panel.appendChild(h('h3', { text: 'Records' }));
      panel.appendChild(h('p', { class: 'hint', text: 'Dated notes on what happened or changed while casting, and later reflections. Tap a record to open or close it. Text saves by itself after a pause.' }));
      panel.appendChild(errEl);
      panel.appendChild(listEl);
      panel.appendChild(h('div', { class: 'row-actions' }, [addBtn]));

      function fail(msg) { errEl.textContent = msg; errEl.hidden = false; }
      function sortN() {
        notes.sort(function (a, b) {
          return (new Date(a.noted_at) - new Date(b.noted_at)) || (a.id - b.id);
        });
      }
      function heading(n) {
        return 'Record dated ' + fmt(n.noted_at) + '.' + (n.title ? ' ' + n.title : '');
      }

      function noteCard(n) {
        var isOpen = !!openIds[n.id];
        var card = h('article', { class: 'card record-card' });
        var label = h('span', { class: 'record-label', text: heading(n) });
        var chev = h('span', { class: 'record-chev', 'aria-hidden': 'true', text: isOpen ? '▾' : '▸' });
        var toggle = h('button', { class: 'record-toggle', type: 'button', 'aria-expanded': isOpen ? 'true' : 'false' }, [label, chev]);
        var bodyWrap = h('div', { class: 'record-body', hidden: !isOpen });

        var title = h('input', { type: 'text', maxlength: '200', value: n.title || '', 'aria-label': 'Record title (optional)', placeholder: 'Title (optional)', autocomplete: 'off' });
        var date = h('input', { type: 'datetime-local', 'aria-label': 'Record date and time', value: isoToLocal(n.noted_at) });
        var text = h('textarea', { rows: '6', 'aria-label': 'Record', placeholder: 'What happened, or what did you notice?' }, [n.body || '']);
        var saved = h('span', { class: 'step-saved', role: 'status' });
        var rm = h('button', { class: 'btn-quiet btn-delete', type: 'button', text: 'Remove' });

        toggle.addEventListener('click', function () {
          var nowOpen = bodyWrap.hidden;
          bodyWrap.hidden = !nowOpen;
          openIds[n.id] = nowOpen;
          toggle.setAttribute('aria-expanded', nowOpen ? 'true' : 'false');
          chev.textContent = nowOpen ? '▾' : '▸';
        });

        cards[n.id] = card;
        // A record with a new date only moves once you have left it, so the form stays put while you edit.
        var needsMove = false;
        function moveIfLeft() {
          if (!needsMove || card.parentNode !== listEl || card.contains(document.activeElement)) return;
          needsMove = false;
          sortN();
          var next = notes[notes.indexOf(n) + 1];
          var held = listEl.contains(document.activeElement) ? document.activeElement : null;
          var before = held ? held.getBoundingClientRect().top : 0;
          listEl.insertBefore(card, next ? cards[next.id] : null);
          if (held) window.scrollBy(0, held.getBoundingClientRect().top - before);
        }
        // The short wait lets a tap on a button finish before anything moves.
        card.addEventListener('focusout', function () { setTimeout(moveIfLeft, 300); });

        var timer = null, lastTitle = n.title || '', lastBody = n.body || '', lastAt = n.noted_at;
        async function save() {
          clearTimeout(timer);
          var t = title.value.trim(), b = text.value;
          var iso = localToIso(date.value);
          if (!iso) {   // half-typed date: only put the old one back once you have left the box
            if (document.activeElement !== date) date.value = isoToLocal(lastAt);
            iso = lastAt;
          }
          var sameAt = new Date(iso).getTime() === new Date(lastAt).getTime();
          if (t === lastTitle && b === lastBody && sameAt) return;
          saved.textContent = 'Saving…';
          var r = await client.from('working_notes').update({ title: t, body: b, noted_at: iso }).eq('id', n.id);
          if (r.error) { saved.textContent = 'Not saved'; fail('Could not save this record: ' + r.error.message); return; }
          errEl.hidden = true;
          lastTitle = t; lastBody = b; lastAt = iso;
          n.title = t; n.body = b; n.noted_at = iso;
          label.textContent = heading(n);
          saved.textContent = 'Saved';
          setTimeout(function () { if (saved.textContent === 'Saved') saved.textContent = ''; }, 2500);
          if (!sameAt) { needsMove = true; moveIfLeft(); }
        }
        [title, text].forEach(function (el) {
          el.addEventListener('input', function () { saved.textContent = 'Unsaved…'; clearTimeout(timer); timer = setTimeout(save, 1200); });
          el.addEventListener('blur', save);
        });
        title.addEventListener('change', save);
        date.addEventListener('change', save);
        date.addEventListener('blur', save);

        var confirm = h('div', { class: 'confirm-inline', hidden: true });
        var go = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, remove it' });
        var no = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep it' });
        confirm.appendChild(h('p', { text: 'Remove this record and its text? This cannot be undone.' }));
        confirm.appendChild(h('div', { class: 'row-actions' }, [go, no]));
        rm.addEventListener('click', function () { confirm.hidden = false; rm.hidden = true; });
        no.addEventListener('click', function () { confirm.hidden = true; rm.hidden = false; });
        go.addEventListener('click', async function () {
          go.disabled = true;
          var r = await client.from('working_notes').delete().eq('id', n.id);
          if (r.error) { go.disabled = false; fail('Could not remove the record: ' + r.error.message); return; }
          errEl.hidden = true;
          notes = notes.filter(function (x) { return x.id !== n.id; });
          paint();
        });

        bodyWrap.appendChild(h('label', { text: 'Title' }));
        bodyWrap.appendChild(title);
        bodyWrap.appendChild(h('label', { text: 'Date and time' }));
        bodyWrap.appendChild(date);
        bodyWrap.appendChild(h('label', { text: 'Record' }));
        bodyWrap.appendChild(text);
        bodyWrap.appendChild(h('div', { class: 'step-foot' }, [h('div', { class: 'row-btns' }, [rm]), saved]));
        bodyWrap.appendChild(confirm);
        card.appendChild(toggle);
        card.appendChild(bodyWrap);
        return card;
      }

      function paint() {
        clear(listEl);
        if (!notes.length) listEl.appendChild(h('p', { class: 'muted', text: 'No records yet. Add the first one below.' }));
        notes.forEach(function (n) { listEl.appendChild(noteCard(n)); });
      }

      addBtn.addEventListener('click', async function () {
        addBtn.disabled = true;
        var r = await client.from('working_notes')
          .insert({ working_id: w.id, kind: 'record', noted_at: new Date().toISOString(), title: '', body: '' }).select().single();
        addBtn.disabled = false;
        if (r.error || !r.data) { fail('Could not add a record: ' + (r.error ? r.error.message : 'no answer')); return; }
        errEl.hidden = true;
        openIds[r.data.id] = true;
        notes.push(r.data); sortN(); paint();
        var card = listEl.querySelectorAll('.record-card');
        var found = null;
        notes.forEach(function (x, i) { if (x.id === r.data.id) found = card[i]; });
        if (found) { found.scrollIntoView({ block: 'center' }); var t = found.querySelector('input[type=text]'); if (t) t.focus(); }
      });

      (async function load() {
        var r = await client.from('working_notes')
          .select('id,noted_at,title,body').eq('working_id', w.id);
        if (r.error) { fail('Could not load the records: ' + r.error.message); return; }
        notes = r.data || []; sortN(); paint();
      })();
    }

    // ----- Materials and tools -----
    var materialsPaint, craftRepaint;
    function buildMaterials(panel) {
      var wsRows = [], types = [], forms = [];
      function typeLabel(s) {
        var t = types.filter(function (x) { return x.id === s.type_id; })[0];
        var f = forms.filter(function (x) { return x.id === s.form_id; })[0];
        return t ? t.name + (f ? ' · ' + f.name : '') : '';
      }
      var msg = h('p', { class: 'muted', role: 'status', text: 'Loading…' });
      var errBox = h('p', { class: 'error', role: 'alert', hidden: true });
      var matEl = h('div'), toolEl = h('div');
      var addBtn = h('button', { class: 'btn-gold', type: 'button', text: 'Add supply' });
      var picker = h('div', { class: 'card picker', hidden: true });
      addBtn.addEventListener('click', function () { picker.hidden = false; addBtn.hidden = true; runSearch(); });

      function oops(text) { errBox.textContent = text; errBox.hidden = false; }
      function nowIso() { return new Date().toISOString(); }

      async function loadWS() {
        var r = await client.from('working_supplies')
          .select('id,supply_id,name,kind,gathered_at,supply:supplies(id,name,kind,type_id,form_id,description,quantity,possessed)')
          .eq('working_id', w.id);
        var lists = await Promise.all([
          client.from('supply_types').select('id,name,active,sort_order').order('sort_order'),
          client.from('supply_forms').select('id,type_id,name')
        ]);
        if (token !== view) return;
        if (r.error) { oops('Could not load the supplies for this working: ' + r.error.message); return; }
        wsRows = r.data || [];
        types = lists[0].data || [];
        forms = lists[1].data || [];
        fillTypes();
        paint();
      }

      function tickRow(label, tags, checked, onTick, extra) {
        var box = h('input', { type: 'checkbox', checked: checked });
        box.addEventListener('change', async function () {
          errBox.hidden = true;
          var want = box.checked;
          box.disabled = true;
          var ok = await onTick(want);
          box.disabled = false;
          if (!ok) box.checked = !want;
          row.classList.toggle('done', box.checked);
          paintCounts();
        });
        var row = h('div', { class: 'gather-row' + (checked ? ' done' : '') }, [
          h('label', { class: 'gather-label' }, [box, h('span', { class: 'gather-name', text: label })].concat(tags)),
        ].concat(extra || []));
        row.__box = box;
        return row;
      }

      var counters = [];
      function paintCounts() {
        counters.forEach(function (c) {
          var boxes = c.list.querySelectorAll('input[type=checkbox]');
          var done = 0;
          Array.prototype.forEach.call(boxes, function (b) { if (b.checked) done += 1; });
          c.el.textContent = boxes.length ? done + ' of ' + boxes.length + ' gathered' : '';
        });
      }

      function wsRow(ws) {
        var typed = !ws.supply_id || !ws.supply;
        var sup = ws.supply;
        var name = typed ? ws.name : sup.name;
        var tags = [];
        if (!typed && typeLabel(sup)) tags.push(h('span', { class: 'type-tag', text: typeLabel(sup) }));
        if (typed) tags.push(h('span', { class: 'type-tag tag-dim', text: 'Not in my supplies' }));
        else if (!sup.possessed) tags.push(h('span', { class: 'type-tag tag-warn', text: 'Not owned' }));
        if (!typed && sup.quantity != null) tags.push(h('span', { class: 'qty', text: '× ' + sup.quantity + ' on hand' }));
        var rm = h('button', { class: 'btn-quiet', type: 'button', text: 'Remove' });
        var confirm = h('div', { class: 'confirm-inline', hidden: true });
        var go = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, remove it' });
        var no = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep it' });
        confirm.appendChild(h('p', { text: 'Remove “' + name + '” from this working? ' + (typed ? 'It was typed in just for this working, so it will be gone.' : 'It stays in your supplies.') }));
        confirm.appendChild(h('div', { class: 'row-actions' }, [go, no]));
        rm.addEventListener('click', function () { confirm.hidden = false; rm.hidden = true; });
        no.addEventListener('click', function () { confirm.hidden = true; rm.hidden = false; });
        go.addEventListener('click', async function () {
          go.disabled = true;
          var r = await client.from('working_supplies').delete().eq('id', ws.id);
          go.disabled = false;
          if (r.error) { oops('Could not remove it: ' + r.error.message); return; }
          await loadWS();
        });
        var wrap = h('div', { class: 'gather-wrap' }, [
          tickRow(name, tags, !!ws.gathered_at, async function (want) {
            var at = want ? nowIso() : null;
            var r = await client.from('working_supplies').update({ gathered_at: at }).eq('id', ws.id);
            if (r.error) { oops('Could not save that: ' + r.error.message); return false; }
            ws.gathered_at = at; return true;
          }, [rm]),
          confirm
        ]);
        return wrap;
      }

      function itemRow(li) {
        var it = li.item;
        var tags = [h('span', { class: 'type-tag', text: it.type ? it.type.name : '' })];
        var det = itemDetails(it);
        var btn = h('button', { class: 'btn-quiet', type: 'button', text: 'Details', 'aria-expanded': 'false' });
        btn.addEventListener('click', function () {
          var open = det.hidden;
          det.hidden = !open;
          btn.setAttribute('aria-expanded', String(open));
          btn.textContent = open ? 'Hide details' : 'Details';
          if (open) det.openUp();
        });
        var rm = h('button', { class: 'btn-quiet', type: 'button', text: 'Remove' });
        var confirm = h('div', { class: 'confirm-inline', hidden: true });
        var go = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, remove it' });
        var no = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep it' });
        confirm.appendChild(h('p', { text: 'Remove “' + it.name + '” from this working? It will also disappear from Craft the Spell. The item stays in your database.' }));
        confirm.appendChild(h('div', { class: 'row-actions' }, [go, no]));
        rm.addEventListener('click', function () { confirm.hidden = false; rm.hidden = true; });
        no.addEventListener('click', function () { confirm.hidden = true; rm.hidden = false; });
        go.addEventListener('click', async function () {
          errBox.hidden = true;
          go.disabled = true;
          var r = await client.from('working_items').delete().eq('working_id', w.id).eq('item_id', it.id);
          go.disabled = false;
          if (r.error) { oops('Could not remove it: ' + r.error.message); return; }
          var again = await loadLinked(w.id);
          if (token !== view) return;
          if (!again.error) linked = again.data || [];
          paintChips();
          if (craftRepaint) craftRepaint();
          paint();
        });
        return h('div', { class: 'gather-wrap' }, [
          tickRow(it.name, tags, !!li.gathered_at, async function (want) {
            var at = want ? nowIso() : null;
            var r = await client.from('working_items').update({ gathered_at: at }).eq('working_id', w.id).eq('item_id', it.id);
            if (r.error) { oops('Could not save that: ' + r.error.message); return false; }
            li.gathered_at = at; return true;
          }, [h('div', { class: 'row-btns' }, [btn, rm])]),
          confirm,
          det
        ]);
      }

      function section(title, rows, emptyText) {
        var list = h('div', { class: 'gather-list' }, rows);
        var count = h('span', { class: 'gather-count' });
        counters.push({ list: list, el: count });
        return [
          h('div', { class: 'gather-head' }, [h('h3', { class: 'group-head', text: title }), count]),
          rows.length ? list : h('p', { class: 'muted', text: emptyText })
        ].filter(Boolean);
      }

      function paint() {
        counters = [];
        clear(matEl); clear(toolEl);
        msg.textContent = '';
        var herbCrystal = linked.filter(function (li) {
          return li.item && li.item.type && (li.item.type.key === 'herb' || li.item.type.key === 'crystal');
        }).sort(function (a, b) { return a.item.name.localeCompare(b.item.name); });
        var mats = wsRows.filter(function (r) { return ((r.supply && r.supply_id) ? r.supply.kind : r.kind) === 'material'; })
          .sort(function (a, b) { return ((a.supply || a).name).localeCompare((b.supply || b).name); });
        var tools = wsRows.filter(function (r) { return ((r.supply && r.supply_id) ? r.supply.kind : r.kind) === 'tool'; })
          .sort(function (a, b) { return ((a.supply || a).name).localeCompare((b.supply || b).name); });
        var matRows = herbCrystal.map(itemRow).concat(mats.map(wsRow));
        section('Materials', matRows, 'No materials yet. Herbs and crystals you link in Craft the Spell appear here by themselves; add other materials with Add supply.')
          .forEach(function (n) { matEl.appendChild(n); });
        section('Tools', tools.map(wsRow), 'No tools yet. Use Add supply to pick the tools this working needs.')
          .forEach(function (n) { toolEl.appendChild(n); });
        paintCounts();
      }

      // Picker
      var pSearch = h('input', { type: 'search', class: 'search', placeholder: 'Search your supplies', 'aria-label': 'Search your supplies', autocomplete: 'off' });
      var pKind = h('select', { 'aria-label': 'Filter by kind' }, [
        h('option', { value: '', text: 'Tools and materials' }),
        h('option', { value: 'material', text: 'Materials only' }),
        h('option', { value: 'tool', text: 'Tools only' })
      ]);
      var pType = h('select', { 'aria-label': 'Filter by type' });
      function fillTypes() {
        var current = pType.value;
        clear(pType);
        pType.appendChild(h('option', { value: '', text: 'All types' }));
        types.filter(function (t) { return t.active; }).forEach(function (t) {
          pType.appendChild(h('option', { value: String(t.id), text: t.name }));
        });
        pType.value = current;
      }
      fillTypes();
      var pMsg = h('p', { class: 'muted', role: 'status' });
      var pResults = h('div', { class: 'pick-results' });
      var pDone = h('button', { class: 'btn-quiet', type: 'button', text: 'Done' });
      pDone.addEventListener('click', function () { picker.hidden = true; addBtn.hidden = false; });

      var tName = h('input', { id: 'typed-name', type: 'text', maxlength: '200', placeholder: 'Name', autocomplete: 'off' });
      var tKind = h('select', { 'aria-label': 'Kind' }, [
        h('option', { value: 'material', text: 'Material' }), h('option', { value: 'tool', text: 'Tool' })
      ]);
      var tAdd = h('button', { class: 'btn-primary', type: 'button', text: 'Add to this working' });
      var tErr = h('p', { class: 'error', role: 'alert', hidden: true });
      tAdd.addEventListener('click', async function () {
        tErr.hidden = true;
        var n = tName.value.trim();
        if (!n) { tErr.textContent = 'Please type a name.'; tErr.hidden = false; return; }
        tAdd.disabled = true;
        var r = await client.from('working_supplies').insert({ working_id: w.id, name: n, kind: tKind.value });
        tAdd.disabled = false;
        if (r.error) { tErr.textContent = 'Could not add it: ' + r.error.message; tErr.hidden = false; return; }
        tName.value = '';
        await loadWS();
      });

      picker.appendChild(h('div', { class: 'filter-row' }, [pSearch, pKind, pType]));
      picker.appendChild(pMsg);
      picker.appendChild(pResults);
      picker.appendChild(h('h4', { class: 'typed-head', text: 'Not in my supplies' }));
      picker.appendChild(h('p', { class: 'hint', text: 'Type something just for this working. It is not added to your supplies.' }));
      picker.appendChild(h('div', { class: 'filter-row' }, [tName, tKind]));
      picker.appendChild(h('div', { class: 'row-actions' }, [tAdd]));
      picker.appendChild(tErr);
      picker.appendChild(h('div', { class: 'row-actions' }, [pDone]));

      var seq = 0, timer = null;
      async function runSearch() {
        var mine = ++seq;
        pMsg.textContent = 'Searching…';
        var q = client.from('supplies').select('id,name,kind,type_id,form_id,description,quantity,possessed').eq('active', true).order('name').limit(40);
        var text = pSearch.value.trim().replace(/[\\%_]/g, '\\$&');
        if (text) q = q.ilike('name', '%' + text + '%');
        if (pKind.value) q = q.eq('kind', pKind.value);
        if (pType.value && !pType.hidden) q = q.eq('type_id', Number(pType.value));
        var r = await q;
        if (mine !== seq || token !== view) return;
        clear(pResults);
        if (r.error) { pMsg.textContent = 'Could not search: ' + r.error.message; return; }
        var have = {};
        wsRows.forEach(function (x) { if (x.supply_id) have[x.supply_id] = true; });
        var rows = (r.data || []).filter(function (s) { return !have[s.id]; });
        pMsg.textContent = rows.length ? '' : 'Nothing to add here. Supplies already on this working are not shown.';
        rows.forEach(function (s) {
          var b = h('button', { class: 'pick-row', type: 'button' }, [
            h('span', { class: 'pick-name', text: s.name }),
            h('span', { class: 'type-tag', text: typeLabel(s) || (s.kind === 'tool' ? 'Tool' : 'Material') }),
            s.possessed ? null : h('span', { class: 'type-tag tag-warn', text: 'Not owned' }),
            s.quantity != null ? h('span', { class: 'qty', text: '× ' + s.quantity }) : null
          ]);
          b.addEventListener('click', async function () {
            b.disabled = true;
            var ins = await client.from('working_supplies').insert({ working_id: w.id, supply_id: s.id });
            if (ins.error) { b.disabled = false; pMsg.textContent = 'Could not add it: ' + ins.error.message; return; }
            await loadWS();
            runSearch();
          });
          pResults.appendChild(b);
        });
      }
      pSearch.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(runSearch, 250); });
      pKind.addEventListener('change', function () { pType.hidden = pKind.value === 'tool'; runSearch(); });
      pType.addEventListener('change', runSearch);

      panel.appendChild(h('div', { class: 'list-head' }, [h('h3', { text: 'Materials and tools' }), addBtn]));
      panel.appendChild(picker);
      panel.appendChild(errBox);
      panel.appendChild(msg);
      panel.appendChild(matEl);
      panel.appendChild(toolEl);
      materialsPaint = paint;
      loadWS();
    }

    // ----- Craft the Spell -----
    function buildCraft(panel) {
      var need = h('textarea', { id: 'w-need', rows: '4' }, [w.need || '']);
      var ethics = h('textarea', { id: 'w-ethics', rows: '4' }, [w.ethics || '']);
      var refined = h('textarea', { id: 'w-refined', rows: '4' }, [w.refined_goal || '']);
      var craftNote = h('p', { class: 'muted', role: 'status' });
      var craftErr = h('p', { class: 'error', role: 'alert', hidden: true });
      craftNote.className = 'step-saved';
      var craftTimer = null;
      var craftLast = { need: need.value.trim() || null, ethics: ethics.value.trim() || null, refined_goal: refined.value.trim() || null };
      async function saveCraft() {
        clearTimeout(craftTimer);
        var fields = { need: need.value.trim() || null, ethics: ethics.value.trim() || null,
          refined_goal: refined.value.trim() || null };
        if (fields.need === craftLast.need && fields.ethics === craftLast.ethics && fields.refined_goal === craftLast.refined_goal) return;
        craftNote.textContent = 'Saving…';
        var r = await client.from('workings').update(fields).eq('id', w.id);
        if (r.error) { craftNote.textContent = 'Not saved'; craftErr.textContent = 'Could not save: ' + r.error.message; craftErr.hidden = false; return; }
        craftErr.hidden = true;
        craftLast = fields;
        Object.assign(w, fields);
        state.rows = null;
        craftNote.textContent = 'Saved';
        setTimeout(function () { if (craftNote.textContent === 'Saved') craftNote.textContent = ''; }, 2500);
      }
      [need, ethics, refined].forEach(function (el) {
        el.addEventListener('input', function () { craftNote.textContent = 'Unsaved…'; clearTimeout(craftTimer); craftTimer = setTimeout(saveCraft, 1200); });
        el.addEventListener('blur', saveCraft);
      });
      var writing = h('div', { class: 'card' }, [
        h('label', { for: 'w-need', text: 'Need or desire' }),
        h('p', { class: 'hint', text: 'What do you want, and why do you want it?' }), need,
        h('label', { for: 'w-ethics', text: 'Ethical considerations' }),
        h('p', { class: 'hint', text: 'Who could this affect? Is it fair, and is anyone’s consent involved?' }), ethics,
        h('label', { for: 'w-refined', text: 'Refined intention' }),
        h('p', { class: 'hint', text: 'State it clearly, in your own words.' }), refined,
        craftNote, craftErr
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
      craftRepaint = function () { paintLinked(); paintChips(); };
      paintLinked();
    }
  }

  // The read-only details of a linked item, folded away until asked for
  function itemDetails(it, noHint) {
    var body = h('div', { class: 'item-body mat-details', hidden: true });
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
    if (!noHint) body.appendChild(h('p', { class: 'hint-inline', text: 'Linked in Craft the Spell. Add or remove it there.' }));
    var loaded = false;
    body.openUp = function () {
      if (loaded) return;
      loaded = true;
      loadConnections(it.id, conn);
    };
    return body;
  }

  // ---------- Keep the screen awake while The Spell is open ----------
  var wakeWanted = false, wakeLock = null, wakeAsking = false, wakeNote = null;
  function showWake() { if (wakeNote) wakeNote.hidden = !wakeLock; }
  function askWake() {
    if (!wakeWanted || wakeLock || wakeAsking || document.hidden || !navigator.wakeLock) return;
    wakeAsking = true;
    navigator.wakeLock.request('screen').then(function (lock) {
      wakeAsking = false;
      if (!wakeWanted) { lock.release(); return; }
      wakeLock = lock;
      lock.addEventListener('release', function () { if (wakeLock === lock) wakeLock = null; showWake(); });
      showWake();
    }).catch(function () { wakeAsking = false; });   // low battery, or not supported: the screen behaves as usual
  }
  function setWake(on) {
    wakeWanted = on;
    if (on) { askWake(); showWake(); return; }
    if (wakeLock) { var lock = wakeLock; wakeLock = null; lock.release().catch(function () {}); }
    showWake();
  }
  // The device drops the lock when you switch apps, so ask again on the way back
  document.addEventListener('visibilitychange', askWake);
  window.addEventListener('hashchange', function () { if (!/^#\/workings\/\d+/.test(location.hash)) setWake(false); });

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
    reset: function () { state.rows = null; },
    itemDetails: itemDetails
  };
})();
