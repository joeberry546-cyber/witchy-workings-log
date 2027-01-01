// Alyssa's Witchy Workings: your collections (My Crystals, My Jewelry, Herbs, Decks and Tools).
// Uses the data and edit form from supplies.js and the item details from workings.js.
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
    (kids || []).forEach(function (c) { if (c != null) e.appendChild(c); });
    return e;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function byId(list, id) { return list.filter(function (x) { return x.id === id; })[0]; }

  // Materials that are crystals, or are linked to a stone (jewelry included)
  function crystalPieces(data) {
    var S = window.Supplies;
    return data.rows.filter(function (r) {
      return r.kind === 'material' && (S.typeMatches(r.type_id, S.STONE_TYPE) || stonesOf(data, r).length > 0);
    });
  }
  function stonesOf(data, row) {
    return window.Supplies.linkedIds(row.id).map(function (id) { return byId(data.stones, id); })
      .filter(Boolean).sort(function (a, b) { return a.name.localeCompare(b.name); });
  }

  // Every database entry a piece is linked to, stones and herbs alike
  function linkedOf(data, row) {
    return window.Supplies.linkedIds(row.id).map(function (id) { return byId(data.items, id); }).filter(Boolean);
  }

  // Groups of pieces, in the order they are listed
  function groups(data, rows, by) {
    var out = [];
    if (by === 'stone') {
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

  // One page of pieces. cfg says which pieces it holds and how they are listed.
  function page(cfg) {
    var root = null, view = 0;
    var state = { by: cfg.by, only: '', q: '', open: {}, openId: null, owned: false, inactive: false };

    function render(token) {
      clear(root);
      var S = window.Supplies;
      var data = S.data();
      var msg = h('p', { class: 'muted', role: 'status' });
      var flash = h('p', { class: 'flash', role: 'status', hidden: true });
      var listEl = h('div', { class: 'item-list crystal-list' + (cfg.by ? '' : ' flat') });
      var pane = h('aside', { class: 'card stone-pane', hidden: true, 'aria-live': 'polite' });
      var flashTimer = null;
      function showFlash(text) {
        flash.textContent = text; flash.hidden = false;
        clearTimeout(flashTimer);
        flashTimer = setTimeout(function () { flash.hidden = true; }, 6000);
      }

      // After a save or delete: reload, redraw, and leave that piece open
      async function changed(text, id, isNew) {
        await S.loadData();
        if (token !== view) return;
        data = S.data();
        state.openId = id || null;
        if (isNew) state.q = '';
        var here = !id || cfg.rows(data).some(function (r) { return r.id === id; });
        var note = !here ? ' It is no longer listed on this page.' : isNew ? ' You can add photos below.' : '';
        render(token)(text + note);
      }

      var search = h('input', { class: 'search', type: 'search', placeholder: cfg.search, 'aria-label': cfg.search,
        autocomplete: 'off', value: state.q });
      search.addEventListener('input', function () { state.q = search.value; paint(); });
      function toggle(label, key) {
        var b = h('button', { class: 'toggle', type: 'button', 'aria-pressed': String(state[key]), text: label });
        b.addEventListener('click', function () {
          state[key] = !state[key];
          b.setAttribute('aria-pressed', String(state[key]));
          paint();
        });
        return b;
      }

      var head = h('div', { class: 'list-head' }, [h('h2', { text: cfg.title })]);
      var newPanel = h('div', { class: 'card new-working', hidden: true });
      root.appendChild(head);
      if (cfg.newLabel) {
        var newBtn = h('button', { class: 'btn-gold', type: 'button', text: cfg.newLabel });
        newBtn.addEventListener('click', function () {
          var opts = cfg.newOptions(data, state.only);
          clear(newPanel);
          if (!opts) {
            newPanel.appendChild(h('p', { text: data.rows ? 'Add a supply type called ' + cfg.typeName + ' under Supply types first.' : 'Still loading. Try again in a moment.' }));
            newPanel.hidden = false;
            return;
          }
          newPanel.appendChild(S.form(null, function (text, id) { changed(text, id, true); },
            function () { newPanel.hidden = true; newBtn.hidden = false; clear(newPanel); }, opts));
          newPanel.hidden = false; newBtn.hidden = true;
          var first = newPanel.querySelector('input'); if (first) first.focus();
        });
        head.appendChild(newBtn);
        root.appendChild(newPanel);
      }
      root.appendChild(h('div', { class: 'filter-row' }, [search]));
      if (cfg.by) {
        var buttons = cfg.groupings.map(function (g) {
          var b = h('button', { class: 'toggle', type: 'button', text: g[1] });
          b.addEventListener('click', function () { state.by = g[0]; press(); paint(); });
          return b;
        });
        var press = function () {
          buttons.forEach(function (b, i) { b.setAttribute('aria-pressed', String(state.by === cfg.groupings[i][0])); });
        };
        press();
        root.appendChild(h('div', { class: 'filter-row' }, buttons));
      }
      // One button per form of this page's type, so a new form shows up by itself
      var formRow = h('div', { class: 'filter-row', hidden: true });
      if (cfg.formsOf) root.appendChild(formRow);
      function paintForms() {
        clear(formRow);
        var names = formNames(data, cfg.formsOf);
        if (names.indexOf(state.only) === -1) state.only = '';
        [''].concat(names).forEach(function (name) {
          var b = h('button', { class: 'toggle', type: 'button', text: name || cfg.allLabel, 'aria-pressed': String(state.only === name) });
          b.addEventListener('click', function () { state.only = name; paint(); });
          formRow.appendChild(b);
        });
        formRow.hidden = !names.length;
      }
      if (cfg.newLabel) {
        root.appendChild(h('div', { class: 'filter-row' }, [toggle('Only what I have', 'owned'), toggle('Show inactive', 'inactive')]));
      }
      var linkUrl = cfg.books && (window.WORKINGS_CONFIG || {}).libibUrl;
      if (linkUrl) {
        root.appendChild(h('p', null, [h('a', { class: 'back-link', href: linkUrl, target: '_blank', rel: 'noopener', text: 'My Libib library ↗' })]));
      }
      root.appendChild(flash);
      root.appendChild(msg);
      var layout = cfg.by ? h('div', { class: 'crystal-layout' }, [listEl, pane]) : null;
      root.appendChild(layout || listEl);

      // Opening or closing the side panel reflows the list, so hold the tapped button where it was
      function setPane(open, anchor) {
        var before = anchor.getBoundingClientRect().top;
        pane.hidden = !open;
        layout.classList.toggle('has-pane', open);
        window.scrollBy(0, anchor.getBoundingClientRect().top - before);
      }

      // On a wide screen the stone's details open beside the list; otherwise inside it
      function showStone(stone, holder, btn) {
        if (window.matchMedia('(min-width: 1000px)').matches) {
          clear(pane);
          var close = h('button', { class: 'btn-quiet', type: 'button', text: 'Close' });
          close.addEventListener('click', function () {
            setPane(false, btn.isConnected ? btn : listEl);
            clear(pane);
          });
          pane.appendChild(h('div', { class: 'list-head' }, [h('h3', { text: stone.name }), close]));
          pane.appendChild(stoneInfo(stone));
          setPane(true, btn);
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
        var tags = [];
        if (cfg.tagJewelry && S.isJewelry(row)) tags.push(h('span', { class: 'type-tag', text: 'Jewelry' }));
        if (cfg.books && row.read_status) tags.push(h('span', { class: 'type-tag', text: S.READ_LABELS[row.read_status] }));
        if (!row.possessed) tags.push(h('span', { class: 'type-tag tag-warn', text: 'Not owned' }));
        if (!row.active) tags.push(h('span', { class: 'type-tag tag-dim', text: 'Inactive' }));
        d.appendChild(h('summary', null, [
          thumb,
          h('span', { class: 'piece-text' }, [
            h('span', { class: 'item-name', text: row.name }),
            h('span', { class: 'piece-sub', text: [cfg.books && row.author, form && form.name, row.quantity != null ? '× ' + row.quantity : '', extra].filter(Boolean).join(' · ') })
          ])
        ].concat(tags)));
        var body = h('div', { class: 'item-body' });
        d.appendChild(body);
        function facts() {
          editing = false;
          clear(body);
          body.appendChild(window.Photos.section(row, refreshThumbs));
          if (row.description) body.appendChild(h('p', { text: row.description }));
          if (row.acquired_from) body.appendChild(h('div', { class: 'kv' }, [h('strong', { text: 'Where:' }), h('span', { text: row.acquired_from })]));
          if (row.acquired_when) body.appendChild(h('div', { class: 'kv' }, [h('strong', { text: 'When:' }), h('span', { text: row.acquired_when })]));
          if (cfg.books && data.noteFields) bookWords(row);
          if (cfg.about) linkedOf(data, row).forEach(function (item) {
            var holder = h('div');
            var about = h('button', { class: 'btn-quiet', type: 'button', 'aria-expanded': 'false', text: 'About ' + item.name });
            about.addEventListener('click', function () {
              var open = about.getAttribute('aria-expanded') !== 'true';
              about.setAttribute('aria-expanded', String(open));
              clear(holder);
              if (open) holder.appendChild(stoneInfo(item));
            });
            body.appendChild(h('div', null, [about, holder]));
          });
          var edit = h('button', { class: 'btn-quiet', type: 'button', text: 'Edit this ' + cfg.noun });
          edit.addEventListener('click', function () {
            editing = true;
            clear(body);
            body.appendChild(S.form(row, function (text) {
              // the form has no id to hand back after a delete, so look for the row again
              var gone = /^Deleted/.test(text);
              changed(text, gone ? null : row.id);
            }, null, { hideKind: cfg.hideKind, noun: cfg.noun }));
            var back = h('button', { class: 'btn-quiet piece-cancel', type: 'button', text: 'Cancel', onclick: facts });
            body.appendChild(back);
          });
          body.appendChild(h('div', { class: 'row-actions' }, [edit]));
        }
        // The publisher's blurb folded away, and a notes box of your own that saves by itself
        function bookWords(row) {
          if (row.blurb) {
            body.appendChild(h('details', { class: 'blurb' }, [
              h('summary', { text: 'Publisher’s blurb' }), h('p', { class: 'note-body', text: row.blurb })
            ]));
          }
          var area = h('textarea', { rows: '4', id: 'notes-' + row.id, placeholder: 'Your own thoughts on this one' });
          area.value = row.notes || '';
          var saved = h('span', { class: 'step-saved', role: 'status' });
          var timer = null, last = area.value;
          async function save() {
            clearTimeout(timer);
            var text = area.value;
            if (text === last) return;
            saved.textContent = 'Saving…';
            var r = await client.from('supplies').update({ notes: text.trim() ? text : null }).eq('id', row.id);
            if (r.error) { saved.textContent = 'Not saved: ' + r.error.message; return; }
            last = text; row.notes = text;
            saved.textContent = 'Saved';
            setTimeout(function () { if (saved.textContent === 'Saved') saved.textContent = ''; }, 2500);
          }
          area.addEventListener('input', function () { saved.textContent = 'Unsaved…'; clearTimeout(timer); timer = setTimeout(save, 1200); });
          area.addEventListener('blur', save);
          body.appendChild(h('div', { class: 'book-notes' }, [h('label', { for: 'notes-' + row.id, text: 'Notes' }), area, saved]));
        }

        // Built when opened, so photos are up to date; an edit in progress is left alone
        d.addEventListener('toggle', function () {
          if (d.open && !editing) facts();
          if (!d.open && state.openId === row.id) state.openId = null;
        });
        if (state.openId === row.id) { d.open = true; facts(); }
        return d;
      }

      function paint() {
        clear(listEl);
        if (!data.rows) return;
        if (cfg.formsOf) paintForms();
        var all = cfg.rows(data);
        var visible = !cfg.newLabel ? all : all.filter(function (r) {
          return (state.inactive || r.active) && (!state.owned || r.possessed) &&
            (!state.only || (byId(data.forms, r.form_id) || {}).name === state.only);
        });
        var q = state.q.trim().toLowerCase();
        function matches(r) {
          var form = byId(data.forms, r.form_id);
          return [r.name, r.author || '', r.description || '', r.notes || '', form ? form.name : ''].concat(linkedOf(data, r).map(function (s) { return s.name; }))
            .join(' ').toLowerCase().indexOf(q) !== -1;
        }
        var shown = 0;
        if (!cfg.by) {
          visible.filter(function (r) { return !q || matches(r); })
            .sort(function (a, b) { return a.name.localeCompare(b.name); })
            .forEach(function (r) { shown += 1; listEl.appendChild(piece(r, null)); });
        } else {
          groups(data, visible, state.by).forEach(function (g) {
            var rows = !q || g.name.toLowerCase().indexOf(q) !== -1 ? g.rows : g.rows.filter(matches);
            if (!rows.length) return;
            shown += 1;
            var holdsOpen = rows.some(function (r) { return r.id === state.openId; });
            var d = h('details', { class: 'stone-group', open: !!q || holdsOpen || !!state.open[g.key] });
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
        }
        msg.textContent = !all.length ? cfg.empty : !shown ? 'Nothing matches.' : '';
      }

      if (data.rows) paint(); else msg.textContent = 'Loading…';
      // Called with no text to fetch fresh data; with text just to show a message
      return function (text) {
        if (typeof text === 'string') { showFlash(text); return; }
        Promise.all([S.loadData(), window.Photos.load()]).then(function (res) {
          if (token !== view) return;
          if (res[0]) { msg.textContent = ''; root.appendChild(h('p', { class: 'error', role: 'alert', text: 'Could not load ' + cfg.title + ': ' + res[0].message })); return; }
          data = S.data();
          paint();
        });
      };
    }

    return {
      init: function (c, el) { client = c; root = el; window.Photos.init(c); },
      show: function () { view += 1; state.openId = null; render(view)(); }
    };
  }

  // The forms under the types matching re, in their listed order. Retired ones stay while in use.
  function formNames(data, re) {
    return data.forms.filter(function (f) {
      return window.Supplies.typeMatches(f.type_id, re) &&
        (f.active || data.rows.some(function (r) { return r.form_id === f.id; }));
    }).map(function (f) { return f.name; }).filter(function (n, i, list) { return list.indexOf(n) === i; });
  }

  // A new deck or book starts on the form being looked at, or else the first one
  function newWithForm(data, re, only, noun) {
    var types = (data.types || []).filter(function (x) { return re.test(x.name); });
    if (!types.length) return null;
    var forms = data.forms.filter(function (f) { return f.active && window.Supplies.typeMatches(f.type_id, re); });
    var form = forms.filter(function (f) { return f.name === only; })[0] || forms[0];
    return { noun: noun, kind: 'material', typeId: form ? form.type_id : types[0].id, formId: form && form.id,
      hideKind: true, onlyType: re, hideType: types.length === 1 };
  }

  // A new piece that starts with its type already chosen
  function newOfType(data, re, noun) {
    var t = data.types.filter(function (x) { return re.test(x.name); })[0];
    return t ? { noun: noun, kind: 'material', typeId: t.id, hideKind: true, hideType: true } : null;
  }

  window.Crystals = page({
    title: 'Crystals', noun: 'piece', newLabel: 'New crystal', typeName: 'Crystal',
    newOptions: function (data) { return newOfType(data, window.Supplies.STONE_TYPE, 'crystal'); }, search: 'Search stones', hideKind: true, tagJewelry: true,
    by: 'stone', groupings: [['stone', 'By stone'], ['form', 'By form']],
    rows: crystalPieces,
    empty: 'No crystals yet. Tap New crystal to add your first.'
  });

  window.Jewelry = page({
    title: 'Jewelry', noun: 'piece', search: 'Search jewelry', hideKind: true,
    by: 'form', groupings: [['form', 'By form'], ['stone', 'By stone']],
    rows: function (data) { return data.rows.filter(window.Supplies.isJewelry); },
    newLabel: 'New piece', typeName: 'Jewelry',
    newOptions: function (data) { return newOfType(data, /jewel/i, 'piece'); },
    empty: 'No jewelry yet. Tap New piece to add your first.'
  });

  window.Herbs = page({
    title: 'Herbs', noun: 'herb', search: 'Search herbs', hideKind: true, by: null, about: true,
    rows: function (data) {
      return data.rows.filter(function (r) { return r.kind === 'material' && window.Supplies.typeMatches(r.type_id, window.Supplies.HERB_TYPE); });
    },
    newLabel: 'New herb', typeName: 'Herb',
    newOptions: function (data) { return newOfType(data, window.Supplies.HERB_TYPE, 'herb'); },
    empty: 'No herbs yet. Tap New herb to add your first.'
  });

  window.Decks = page({
    title: 'Tarot and Oracle Decks', noun: 'deck', search: 'Search decks', hideKind: true, by: null,
    formsOf: /deck/i, allLabel: 'All decks',
    rows: function (data) {
      return data.rows.filter(function (r) { return r.kind === 'material' && window.Supplies.typeMatches(r.type_id, window.Supplies.DECK_TYPE); });
    },
    newLabel: 'New deck', typeName: 'Deck',
    newOptions: function (data, only) { return newWithForm(data, window.Supplies.DECK_TYPE, only, 'deck'); },
    empty: 'No decks yet. Tap New deck to add your first.'
  });

  window.Library = page({
    title: 'Library', noun: 'book', search: 'Search by title or author', hideKind: true, by: null, books: true,
    formsOf: window.Supplies.LIBRARY_TYPE, allLabel: 'All',
    rows: function (data) {
      return data.rows.filter(function (r) { return r.kind === 'material' && window.Supplies.typeMatches(r.type_id, window.Supplies.LIBRARY_TYPE); });
    },
    newLabel: 'Add to library', typeName: 'Book',
    newOptions: function (data, only) { return newWithForm(data, window.Supplies.LIBRARY_TYPE, only, 'book'); },
    empty: 'Nothing in the library yet. Tap Add to library to start.'
  });

  window.Tools = page({
    title: 'Tools', noun: 'tool', typeName: 'Tool', search: 'Search tools', by: null,
    rows: function (data) { return data.rows.filter(function (r) { return r.kind === 'tool'; }); },
    newLabel: 'New tool',
    newOptions: function (data) { return data.rows ? { noun: 'tool', kind: 'tool', hideKind: true } : null; },
    empty: 'No tools yet. Tap New tool to add your first.'
  });
})();
