// Alyssa's Witchy Workings: photos of your own pieces.
// Image files live in a private storage bucket; the supply_photos table says which piece each belongs to.
(function () {
  'use strict';

  var BUCKET = 'crystal-photos';
  var MAX_SIDE = 1200;              // longest side of a stored photo, in pixels
  var client = null, rows = [], urls = {}, ready = false;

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

  // The main photo is the first one
  function of(supplyId) {
    return rows.filter(function (p) { return p.supply_id === supplyId; })
      .sort(function (a, b) { return a.sort_order - b.sort_order || a.id - b.id; });
  }

  async function sign(paths) {
    if (!paths.length) return;
    var r = await client.storage.from(BUCKET).createSignedUrls(paths, 60 * 60 * 6);
    (r.data || []).forEach(function (x) { if (x.signedUrl) urls[x.path] = x.signedUrl; });
  }

  async function load() {
    var r = await client.from('supply_photos').select('id,supply_id,storage_path,caption,sort_order');
    ready = !r.error;
    rows = r.data || [];
    if (ready) await sign(rows.map(function (p) { return p.storage_path; }));
  }

  function paintThumb(slot, supplyId) {
    var first = of(supplyId)[0];
    clear(slot);
    if (first && urls[first.storage_path]) {
      slot.classList.add('has-photo');
      slot.appendChild(h('img', { src: urls[first.storage_path], alt: '', loading: 'lazy' }));
    } else {
      slot.classList.remove('has-photo');
      slot.textContent = '◈';
    }
  }

  // Shrink to a JPEG before uploading; the browser applies the camera's rotation
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), src = URL.createObjectURL(file);
      img.onload = function () {
        var scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        var g = c.getContext('2d');
        g.fillStyle = '#fff';                       // see-through areas become white
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(src);
        c.toBlob(function (b) { if (b) resolve(b); else reject(new Error('Could not process that picture.')); }, 'image/jpeg', 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(src); reject(new Error('This browser could not open “' + file.name + '”.')); };
      img.src = src;
    });
  }

  async function add(supplyId, file) {
    var blob = await shrink(file);
    var path = supplyId + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
    var up = await client.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
    if (up.error) throw up.error;
    var mine = of(supplyId);
    var order = mine.length ? mine[mine.length - 1].sort_order + 1 : 0;
    var ins = await client.from('supply_photos').insert({ supply_id: supplyId, storage_path: path, sort_order: order })
      .select('id,supply_id,storage_path,caption,sort_order').single();
    if (ins.error) { await client.storage.from(BUCKET).remove([path]); throw ins.error; }   // no stray files
    rows.push(ins.data);
    await sign([path]);
  }

  // A large view of one photo
  function view(p) {
    var close = h('button', { class: 'btn-gold', type: 'button', text: 'Close' });
    var box = h('dialog', { class: 'photo-view', 'aria-label': p.caption || 'Photo' }, [
      h('img', { src: urls[p.storage_path], alt: p.caption || 'Photo' }),
      p.caption ? h('p', { text: p.caption }) : null,
      close
    ]);
    close.addEventListener('click', function () { box.close(); });
    box.addEventListener('close', function () { box.remove(); });
    document.body.appendChild(box);
    box.showModal();
  }

  // The photos part of an opened piece. onChange runs after the main photo may have changed.
  function section(row, onChange) {
    var wrap = h('div', { class: 'photos' });
    if (!ready) {
      wrap.appendChild(h('p', { class: 'hint-inline', text: 'Photos are not available yet. Check that the photo setup has been run in Supabase.' }));
      return wrap;
    }
    var grid = h('div', { class: 'photo-grid' });
    var msg = h('p', { class: 'muted', role: 'status', hidden: true });
    function say(text) { msg.textContent = text || ''; msg.hidden = !text; }
    var input = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
    var addBtn = h('button', { class: 'btn-quiet', type: 'button', text: 'Add photo' });
    addBtn.addEventListener('click', function () { input.click(); });
    input.addEventListener('change', async function () {
      var files = Array.prototype.slice.call(input.files);
      input.value = '';
      addBtn.disabled = true;
      var failed = '';
      for (var i = 0; i < files.length; i++) {
        say('Adding photo ' + (i + 1) + ' of ' + files.length + '…');
        try { await add(row.id, files[i]); paint(); onChange(); }
        catch (err) { failed = 'Could not add a photo: ' + err.message; }
      }
      addBtn.disabled = false;
      say(failed);
    });

    function card(p, i) {
      var caption = h('input', { type: 'text', class: 'photo-caption', maxlength: '200', value: p.caption || '',
        placeholder: 'Caption (optional)', 'aria-label': 'Caption', autocomplete: 'off' });
      caption.addEventListener('change', async function () {
        var text = caption.value.trim() || null;
        var r = await client.from('supply_photos').update({ caption: text }).eq('id', p.id);
        if (r.error) { say('Could not save the caption: ' + r.error.message); return; }
        p.caption = text;
        say('Caption saved.');
      });
      var main = i === 0 ? h('span', { class: 'type-tag', text: 'Main photo' })
        : h('button', { class: 'btn-quiet', type: 'button', text: 'Make main' });
      if (i > 0) main.addEventListener('click', async function () {
        var order = of(row.id)[0].sort_order - 1;
        var r = await client.from('supply_photos').update({ sort_order: order }).eq('id', p.id);
        if (r.error) { say('Could not change the main photo: ' + r.error.message); return; }
        p.sort_order = order;
        paint(); onChange();
      });

      var del = h('button', { class: 'btn-quiet btn-delete', type: 'button', text: 'Delete' });
      var panel = h('div', { class: 'confirm-inline', hidden: true });
      var go = h('button', { class: 'btn-danger', type: 'button', text: 'Yes, delete it' });
      var no = h('button', { class: 'btn-quiet', type: 'button', text: 'Keep it' });
      panel.appendChild(h('p', { text: 'Delete this photo? This cannot be undone.' }));
      panel.appendChild(h('div', { class: 'row-actions' }, [go, no]));
      del.addEventListener('click', function () { panel.hidden = false; del.hidden = true; });
      no.addEventListener('click', function () { panel.hidden = true; del.hidden = false; });
      go.addEventListener('click', async function () {
        go.disabled = true;
        // File first: if the row fails to delete, trying again still works
        var f = await client.storage.from(BUCKET).remove([p.storage_path]);
        var r = f.error ? f : await client.from('supply_photos').delete().eq('id', p.id);
        go.disabled = false;
        if (r.error) { say('Could not delete the photo: ' + r.error.message); return; }
        rows.splice(rows.indexOf(p), 1);
        say('');
        paint(); onChange();
      });

      var open = h('button', { class: 'photo-open', type: 'button', 'aria-label': 'View larger' }, [
        h('img', { src: urls[p.storage_path] || '', alt: p.caption || 'Photo of ' + row.name, loading: 'lazy' })]);
      open.addEventListener('click', function () { view(p); });
      return h('figure', { class: 'photo-card' }, [open, caption, h('div', { class: 'row-btns' }, [main, del]), panel]);
    }

    function paint() {
      clear(grid);
      of(row.id).forEach(function (p, i) { grid.appendChild(card(p, i)); });
    }
    paint();
    wrap.appendChild(grid);
    wrap.appendChild(h('div', { class: 'row-actions' }, [addBtn]));
    wrap.appendChild(input);
    wrap.appendChild(msg);
    return wrap;
  }

  // For deleting a whole supply: note its files first, remove them once the supply is gone
  async function pathsFor(supplyId) {
    var r = await client.from('supply_photos').select('storage_path').eq('supply_id', supplyId);
    return (r.data || []).map(function (p) { return p.storage_path; });
  }
  async function removeFiles(paths) {
    if (paths.length) await client.storage.from(BUCKET).remove(paths);
  }

  window.Photos = {
    init: function (c) { client = c; },
    load: load, paintThumb: paintThumb, section: section, pathsFor: pathsFor, removeFiles: removeFiles
  };
})();
