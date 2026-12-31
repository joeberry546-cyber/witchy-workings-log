// Alyssa's Witchy Workings: sign-in, home screen and section routing.
// The shell. Sections without their own file are placeholders until they are built.
(function () {
  'use strict';

  var SECTIONS = {
    workings:   { title: 'Workings',      glyph: '✦', group: 'main',   blurb: 'Your spell log: planned and cast workings.' },
    supplies:   { title: 'Supplies',      glyph: '❖', group: 'main',   blurb: 'Candles, oils, incense and your other materials.' },
    herbs:      { title: 'Herbs',         glyph: '❦', group: 'main',   blurb: 'Your herb cupboard and what you have on hand.' },
    decks:      { title: 'Decks',         glyph: '✶', group: 'main',   blurb: 'Your tarot and oracle decks.' },
    library:    { title: 'Library',       glyph: '☙', group: 'main',   blurb: 'Your books and journals.' },
    tools:      { title: 'Tools',         glyph: '⚒', group: 'main',   blurb: 'Wands, cauldrons, holders and the rest of your kit.' },
    crystals:   { title: 'Crystals',   glyph: '◈', group: 'main',   blurb: 'Your stone collection and what each one is for.' },
    jewelry:    { title: 'Jewelry',    glyph: '❂', group: 'main',   blurb: 'Rings, necklaces and more, with any stones they hold.' },
    mechanisms: { title: 'Mechanisms',    glyph: '☽', group: 'manage', blurb: 'How a spell works: jar, candle, sigil and more.' },
    supplytypes: { title: 'Supply types', glyph: '❧', group: 'manage', blurb: 'Candle, herb, gem and more, and their forms.' },
    steps:      { title: 'Casting steps', glyph: '✧', group: 'manage', blurb: 'The default checklist every new working starts with.' },
    settings:   { title: 'Settings',      glyph: '⚙', group: 'manage', blurb: 'Theme and other preferences.' }
  };
  var ORDER = ['workings', 'tools', 'supplies', 'crystals', 'herbs', 'jewelry', 'decks', 'library', 'mechanisms', 'supplytypes', 'steps', 'settings'];
  var APP_NAME = 'Alyssa’s Witchy Workings';

  function $(id) { return document.getElementById(id); }
  var loadingView = $('loading-view'), loginView = $('login-view'), homeView = $('home-view'),
      sectionView = $('section-view'), slimHeader = $('slim-header'), bootError = $('boot-error'),
      loginForm = $('login-form'), loginButton = $('login-button'), loginError = $('login-error');

  function showOnly(which) {
    loadingView.hidden = which !== 'loading';
    loginView.hidden = which !== 'login';
    homeView.hidden = which !== 'home';
    sectionView.hidden = which !== 'section';
    slimHeader.hidden = which !== 'section';
  }

  function fail(message) {
    showOnly('none');
    bootError.textContent = message;
    bootError.hidden = false;
  }

  if (!window.WORKINGS_CONFIG || !window.supabase) {
    fail('Could not load the sign-in library. Check your connection and reload the page.');
    return;
  }
  var client = window.supabase.createClient(
    window.WORKINGS_CONFIG.supabaseUrl, window.WORKINGS_CONFIG.supabaseKey);

  if (window.Workings) window.Workings.init(client, $('workings-root'));
  if (window.Supplies) window.Supplies.init(client, $('supplies-root'));
  if (window.Crystals) window.Crystals.init(client, $('crystals-root'));
  if (window.Jewelry) window.Jewelry.init(client, $('jewelry-root'));
  if (window.Herbs) window.Herbs.init(client, $('herbs-root'));
  if (window.Decks) window.Decks.init(client, $('decks-root'));
  if (window.Library) window.Library.init(client, $('library-root'));
  if (window.Tools) window.Tools.init(client, $('tools-root'));
  if (window.Mechanisms) window.Mechanisms.init(client, $('mechanisms-root'));
  if (window.SupplyTypes) window.SupplyTypes.init(client, $('supplytypes-root'));
  if (window.CastingSteps) window.CastingSteps.init(client, $('steps-root'));
  if (window.Settings) window.Settings.init(client, $('settings-root'));

  // ---------- Home links ----------
  function buildLinks() {
    ORDER.forEach(function (key) {
      var s = SECTIONS[key];
      var a = document.createElement('a');
      a.className = 'link-card';
      a.href = '#/' + key;
      var glyph = document.createElement('span');
      glyph.className = 'link-glyph';
      glyph.setAttribute('aria-hidden', 'true');
      glyph.textContent = s.glyph;
      if (key === 'workings') {          // the heart of the site: bigger, with the grimoire itself
        a.className += ' link-feature';
        glyph.textContent = '';
        var book = document.createElement('img');
        book.src = 'favicon.svg';
        book.alt = '';
        glyph.appendChild(book);
      }
      var text = document.createElement('span');
      text.className = 'link-text';
      var name = document.createElement('strong');
      name.textContent = s.title;
      var blurb = document.createElement('span');
      blurb.textContent = s.blurb;
      text.appendChild(name);
      text.appendChild(blurb);
      a.appendChild(glyph);
      a.appendChild(text);
      $(s.group === 'main' ? 'links-main' : 'links-manage').appendChild(a);
    });
  }

  // ---------- Routing ----------
  var session = null;

  function route() {
    if (!session) return;
    var key = location.hash.replace(/^#\/?/, '').split('/')[0];
    if (key && SECTIONS[key]) {
      var s = SECTIONS[key];
      $('slim-title').textContent = s.title;
      $('section-title').textContent = s.title;
      $('section-blurb').textContent = s.blurb;
      document.title = s.title + ' · ' + APP_NAME;
      var mod = key === 'workings' ? window.Workings : key === 'supplies' ? window.Supplies
        : key === 'mechanisms' ? window.Mechanisms : key === 'steps' ? window.CastingSteps
        : key === 'supplytypes' ? window.SupplyTypes
        : key === 'crystals' ? window.Crystals
        : key === 'jewelry' ? window.Jewelry
        : key === 'tools' ? window.Tools
        : key === 'herbs' ? window.Herbs
        : key === 'decks' ? window.Decks
        : key === 'library' ? window.Library
        : key === 'settings' ? window.Settings : null;
      $('section-placeholder').hidden = !!mod;
      $('workings-root').hidden = key !== 'workings' || !mod;
      $('supplies-root').hidden = key !== 'supplies' || !mod;
      $('crystals-root').hidden = key !== 'crystals' || !mod;
      $('jewelry-root').hidden = key !== 'jewelry' || !mod;
      $('decks-root').hidden = key !== 'decks' || !mod;
      $('library-root').hidden = key !== 'library' || !mod;
      $('herbs-root').hidden = key !== 'herbs' || !mod;
      $('tools-root').hidden = key !== 'tools' || !mod;
      $('mechanisms-root').hidden = key !== 'mechanisms' || !mod;
      $('supplytypes-root').hidden = key !== 'supplytypes' || !mod;
      $('steps-root').hidden = key !== 'steps' || !mod;
      $('settings-root').hidden = key !== 'settings' || !mod;
      if (mod) { var parts = location.hash.replace(/^#\/?/, '').split('/'); mod.show(parts[1] || '', parts[2] || ''); }
      showOnly('section');
    } else {
      document.title = APP_NAME;
      showOnly('home');
    }
    window.scrollTo(0, 0);
  }

  function onSession(next) {
    session = next;
    if (!session) {
      document.title = APP_NAME;
      showOnly('login');
      return;
    }
    route();
  }

  window.addEventListener('hashchange', route);

  // ---------- Sign in and out ----------
  loginForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    loginError.hidden = true;
    loginButton.disabled = true;
    loginButton.textContent = 'Signing in...';
    var res;
    try {
      res = await client.auth.signInWithPassword({
        email: $('email').value.trim(),
        password: $('password').value
      });
    } catch (err) {
      res = { error: { message: 'Could not reach the server. Check your connection and try again.' } };
    }
    loginButton.disabled = false;
    loginButton.textContent = 'Sign in';
    if (res.error) {
      loginError.textContent = res.error.message === 'Invalid login credentials'
        ? 'That email and password do not match.' : res.error.message;
      loginError.hidden = false;
      return;
    }
    loginForm.reset();
  });

  Array.prototype.forEach.call(document.querySelectorAll('.js-signout'), function (btn) {
    btn.addEventListener('click', function () {
      location.hash = '#/';
      client.auth.signOut();
    });
  });

  // ---------- Start ----------
  buildLinks();
  client.auth.onAuthStateChange(function (event, next) {
    // Ignore refreshes of the same signed-in user, so the screen does not jump.
    if (next && session && next.user.id === session.user.id) { session = next; return; }
    onSession(next);
  });
  client.auth.getSession().then(function (res) { onSession(res.data.session); })
    .catch(function () { fail('Could not check your sign-in. Check your connection and reload the page.'); });
})();
