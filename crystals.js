// Alyssa's Witchy Workings: My Crystals, the stone collection.
// Uses the data and edit form from supplies.js and the item details from workings.js.
(function () {
  'use strict';

  var client = null, root = null, view = 0;
  var state = { by: 'stone', q: '', open: {} };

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
    (kids || []).forEach(function (c) { if (c != null) e.appendChild(c); });
    return e;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function byId(list, id) { return list.filter(function (x) { return x.id === id; })[0]; }

  // Owned, active materials that are crystals, or are linked to a stone
  function collection(data) {
    var S = window.Supplies;
    return data.rows.filter(function (r) {
      return r.kind === 'material' && r.active && r.possessed &&
        (S.typeMatches(r.type_id, /crystal|gem|stone/i) || S.linkedIds(r.id).length > 0);
    });
  }
  function stonesOf(data, row) {
    return window.Supplies.linkedIds(row.id).map(function (id) { return byId(data.stones, id); })
      .filter(Boolean).sort(function (a, b) { return a.name.localeCompare(b.name); });
  }

  // Groups of pieces, in the order they are listed
  function groups(data, rows) {
    var out = [];
    if (state.by === 'stone') {
      data.stones.forEach(function (s) {
        var mine = rows.filter(function (r) { return window.Supplies.linkedIds(r.id).indexOf(s.id) !== -1; });
        if (mine.length) out.push({ key: 's' + s.id, name: s.name, stone: s, rows: mine });
      });
      var loose = rows.filter(function (r) { return !stonesOf(data, r).length; });
      if (loose.length) out.push({ key: 'none', name: 'Not linked yet', rows: loose });
    } else {
      // Forms of the same name under different types (two kinds of Bracelet) share a group
      var seen = {};
      data.forms.concat([{ id: null, name: 'No form' }]).forEach(function (f) {
        var mine = rows.filter(function (r) { return r.form_id === f.id; });
        if (!mine.length) return;
        var key = 'f:' + f.name.toLowerCase();
        if (!seen[key]) { seen[key] = { key: key, name: f.name, rows: [] }; out.push(seen[key]); }
        seen[key].rows = seen[key].rows.concat(mine);
      });
    }
    out.forEach(function (g) { g.rows.sort(function (a, b) { return a.name.localeCompare(b.name); }); });
    return out;
  }

  // Description, correspondences, connections and notes for one stone
  function stoneInfo(stone) {
    var el = window.Workings.itemDetails(stone, true);
    el.hidden = false;
    el.openUp();
    if (!stone.description) el.insertBefore(h('p', { class: 'muted', text: 'No description yet.' }), el.firstChild);
    var notes = h('div', { class: 'connections' });
    el.appendChild(notes);
    client.from('item_notes').select('id,heading,body,sort_order').eq('item_id', stone.id).order('sort_order').then(function (r) {
      if (r.error) { notes.appendChild(h('p', { class: 'muted', text: 'Notes could not be loaded.' })); return; }
      (r.data || []).forEach(function (n) {
        notes.appendChild(h('h4', { text: n.heading }));
        notes.appendChild(h('p', { class: 'note-body', text: n.body }));
      });
    });
    return el;
  }

  function render(token) {
    clear(root);
    var S = window.Supplies;
    var data = S.data();
    var msg = h('p', { class: 'muted', role: 'status' });
    var flash = h('p', { class: 'flash', role: 'status', hidden: true });
    var listEl = h('div', { class: 'item-list crystal-list' });
    var pane = h('aside', { class: 'card stone-pane', hidden: true, 'aria-live': 'polite' });

    var search = h('input', { class: 'search', type: 'search', placeholder: 'Search stones', 'aria-label': 'Search stones',
      autocomplete: 'off', value: state.q });
    search.addEventListener('input', function () { state.q = search.value; paint(); });
    var byStone = h('button', { class: 'toggle', type: 'button', text: 'By stone' });
    var byForm = h('button', { class: 'toggle', type: 'button', text: 'By form' });
    function press() {
      byStone.setAttribute('aria-pressed', String(state.by === 'stone'));
      byForm.setAttribute('aria-pressed', String(state.by === 'form'));
    }
    byStone.addEventListener('click', function () { state.by = 'stone'; press(); paint(); });
    byForm.addEventListener('click', function () { state.by = 'form'; press(); paint(); });
    press();

    root.appendChild(h('div', { class: 'list-head' }, [h('h2', { text: 'My Crystals' })]));
    root.appendChild(h('div', { class: 'filter-row' }, [search]));
    root.appendChild(h('div', { class: 'filter-row' }, [byStone, byForm]));
    root.appendChild(flash);
    root.appendChild(msg);
    root.appendChild(h('div', { class: 'crystal-layout' }, [listEl, pane]));

    // On a wide screen the stone's details open beside the list; otherwise inside it
    function showStone(stone, holder, btn) {
      if (window.matchMedia('(min-width: 1000px)').matches) {
        clear(pane);
        pane.appendChild(h('h3', { text: stone.name }));
        pane.appendChild(stoneInfo(stone));
        pane.hidden = false;
        return;
      }
      var open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      clear(holder);
      if (open) holder.appendChild(stoneInfo(stone));
    }

    function piece(row, groupStone) {
      var form = byId(data.forms, row.form_id);
      var others = stonesOf(data, row).filter(function (s) { return !groupStone || s.id !== groupStone.id; })
        .map(function (s) { return s.name; });
      var extra = others.length ? (groupStone ? 'Mixed piece, also ' : '') + others.join(', ') : '';
      var d = h('details', { class: 'item-card piece' });
      var thumb = h('span', { class: 'photo-slot', 'aria-hidden': 'true', 'data-thumb': String(row.id) });
      window.Photos.paintThumb(thumb, row.id);
      function refreshThumbs() {           // a mixed piece is listed more than once
        Array.prototype.forEach.call(root.querySelectorAll('[data-thumb="' + row.id + '"]'), function (el) {
          window.Photos.paintThumb(el, row.id);
        });
      }
      var editing = false;
      d.appendChild(h('summary', null, [
        thumb,
        h('span', { class: 'piece-text' }, [
          h('span', { class: 'item-name', text: row.name }),
          h('span', { class: 'piece-sub', text: [form && form.name, row.quantity != null ? '× ' + row.quantity : '', extra].filter(Boolean).join(' · ') })
        ])
      ]));
      var body = h('div', { class: 'item-body' });
      d.appendChild(body);
      function facts() {
        editing = false;
        clear(body);
        body.appendChild(window.Photos.section(row, refreshThumbs));
        if (row.description) body.appendChild(h('p', { text: row.description }));
        if (row.acquired_from) body.appendChild(h('div', { class: 'kv' }, [h('strong', { text: 'Where:' }), h('span', { text: row.acquired_from })]));
        if (row.acquired_when) body.appendChild(h('div', { class: 'kv' }, [h('strong', { text: 'When:' }), h('span', { text: row.acquired_when })]));
        var edit = h('button', { class: 'btn-quiet', type: 'button', text: 'Edit this piece' });
        edit.addEventListener('click', function () {
          editing = true;
          clear(body);
          body.appendChild(S.form(row, async function (text) {
            await S.loadData();
            if (token !== view) return;
            render(token);
            var f = root.querySelector('.flash');
            f.textContent = text; f.hidden = false;
            setTimeout(function () { f.hidden = true; }, 5000);
          }, null, { hideKind: true }));
          var back = h('button', { class: 'btn-quiet piece-cancel', type: 'button', text: 'Cancel', onclick: facts });
          body.appendChild(back);
        });
        body.appendChild(h('div', { class: 'row-actions' }, [edit]));
      }
      // Built when opened, so photos are up to date; an edit in progress is left alone
      d.addEventListener('toggle', function () { if (d.open && !editing) facts(); });
      return d;
    }

    function paint() {
      clear(listEl);
      if (!data.rows) return;
      var all = collection(data);
      var q = state.q.trim().toLowerCase();
      var shown = 0;
      groups(data, all).forEach(function (g) {
        var rows = !q || g.name.toLowerCase().indexOf(q) !== -1 ? g.rows : g.rows.filter(function (r) {
          return (r.name + ' ' + stonesOf(data, r).map(function (s) { return s.name; }).join(' ')).toLowerCase().indexOf(q) !== -1;
        });
        if (!rows.length) return;
        shown += 1;
        var d = h('details', { class: 'stone-group', open: !!q || !!state.open[g.key] });
        d.appendChild(h('summary', null, [h('span', { class: 'item-name', text: g.name }),
          h('span', { class: 'qty', text: '(' + rows.length + ')' })]));
        d.addEventListener('toggle', function () { if (!state.q) state.open[g.key] = d.open; });
        var inner = h('div', { class: 'group-body' });
        if (g.stone) {
          var holder = h('div');
          var about = h('button', { class: 'btn-quiet', type: 'button', 'aria-expanded': 'false', text: 'About ' + g.name });
          about.addEventListener('click', function () { showStone(g.stone, holder, about); });
          inner.appendChild(about);
          inner.appendChild(holder);
        } else if (g.key === 'none') {
          inner.appendChild(h('p', { class: 'hint', text: 'Open a piece and tap Edit to link it to a stone.' }));
        }
        rows.forEach(function (r) { inner.appendChild(piece(r, g.stone)); });
        d.appendChild(inner);
        listEl.appendChild(d);
      });
      msg.textContent = !all.length ? 'No crystals yet. Add them in Supplies with the Crystal type.'
        : !shown ? 'Nothing matches.' : '';
    }

    if (data.rows) paint(); else msg.textContent = 'Loading…';
    return async function () {
      var error = (await Promise.all([S.loadData(), window.Photos.load()]))[0];
      if (token !== view) return;
      if (error) { msg.textContent = ''; root.appendChild(h('p', { class: 'error', role: 'alert', text: 'Could not load your crystals: ' + error.message })); return; }
      data = S.data();
      paint();
    };
  }

  window.Crystals = {
    init: function (c, el) { client = c; root = el; window.Photos.init(c); },
    show: function () { view += 1; var load = render(view); load(); }
  };
})();
