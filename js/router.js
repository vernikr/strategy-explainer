/* Навигация: переключатель стратегий, список экранов, переключатель темы, подсказки терминов. Загружается последним. */
(function () {
  'use strict';
  const U = window.UI;

  /* ---------- переключатель темы ---------- */
  const THEME_KEY = 'se-theme';
  const themeBox = document.getElementById('theme-switch');

  function getTheme() {
    const t = document.documentElement.getAttribute('data-theme');
    return t === 'classic' ? 'classic' : 'claude';
  }

  function syncThemeButtons() {
    if (!themeBox) return;
    const cur = getTheme();
    themeBox.querySelectorAll('button[data-theme-val]').forEach((btn) => {
      const active = btn.dataset.themeVal === cur;
      btn.classList.toggle('on', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
  }

  const themeTrigger = themeBox && themeBox.querySelector('.theme-trigger');

  function setMenuOpen(open, focusItem) {
    if (!themeBox) return;
    themeBox.classList.toggle('open', open);
    if (themeTrigger) themeTrigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open && focusItem) {
      const item = themeBox.querySelector('button[data-theme-val].on') || themeBox.querySelector('button[data-theme-val]');
      if (item) item.focus();
    }
  }

  function setTheme(next) {
    const val = next === 'classic' ? 'classic' : 'claude';
    const prev = getTheme();
    document.documentElement.setAttribute('data-theme', val);
    try { localStorage.setItem(THEME_KEY, val); } catch (_) {}
    syncThemeButtons();
    if (U && U.syncThemeColors) U.syncThemeColors();
    if (prev !== val) render(true);
  }

  if (themeBox) {
    syncThemeButtons();
    themeBox.addEventListener('click', (e) => {
      if (themeTrigger && themeTrigger.contains(e.target)) {
        setMenuOpen(!themeBox.classList.contains('open'), e.detail === 0);
        return;
      }
      const btn = e.target.closest && e.target.closest('button[data-theme-val]');
      if (!btn) return;
      setMenuOpen(false);
      setTheme(btn.dataset.themeVal);
      if (themeTrigger) themeTrigger.focus();
    });
    document.addEventListener('click', (e) => {
      if (themeBox.classList.contains('open') && !themeBox.contains(e.target)) setMenuOpen(false);
    });
    themeBox.addEventListener('keydown', (e) => {
      if (!themeBox.classList.contains('open')) return;
      const items = Array.from(themeBox.querySelectorAll('button[data-theme-val]'));
      const i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false);
        if (themeTrigger) themeTrigger.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const d = e.key === 'ArrowDown' ? 1 : -1;
        const next = items[(i + d + items.length) % items.length] || items[0];
        next.focus();
      }
    });
  }

  /* ---------- мобильная навигация: шторка разделов и аккордеон экранов ---------- */
  const menuBtn = document.getElementById('menu-btn');
  const stepsBox = document.getElementById('chapter-steps');

  function setNavOpen(open) {
    document.body.classList.toggle('menu-open', open);
    if (menuBtn) menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      const on = document.querySelector('#strategies button.on');
      if (on) on.scrollIntoView({ block: 'center' });
    }
  }
  function setStepsOpen(open) { stepsBox.classList.toggle('open', open); }

  if (menuBtn) menuBtn.addEventListener('click', () => setNavOpen(!document.body.classList.contains('menu-open')));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('menu-open')) { setNavOpen(false); if (menuBtn) menuBtn.focus(); } });
  stepsBox.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('h4')) setStepsOpen(!stepsBox.classList.contains('open')); });

  /* В мобильной раскладке (<= 960 px) таблицы шире экрана прокручиваются по горизонтали внутри своей обёртки, а не растягивают страницу. */
  const narrowMq = window.matchMedia ? window.matchMedia('(max-width: 960px)') : null;
  function wrapTables(root) {
    root.querySelectorAll('table').forEach((t) => {
      if (t.closest('.tscroll, .scroll')) return;
      const w = document.createElement('div');
      w.className = 'tscroll';
      t.parentNode.insertBefore(w, t);
      w.appendChild(t);
    });
  }
  let tableObserver = null;
  function syncTableWrap() {
    const screenEl = document.getElementById('screen');
    if (narrowMq && narrowMq.matches) {
      wrapTables(screenEl);
      if (!tableObserver && window.MutationObserver) {
        tableObserver = new MutationObserver(() => { tableObserver.disconnect(); wrapTables(screenEl); tableObserver.observe(screenEl, { childList: true, subtree: true }); });
        tableObserver.observe(screenEl, { childList: true, subtree: true });
      }
    } else if (tableObserver) { tableObserver.disconnect(); tableObserver = null; }
  }
  /* Переход через порог (поворот телефона, размер окна): поля графиков зависят от раскладки, поэтому экран собирается заново. */
  if (narrowMq && narrowMq.addEventListener) narrowMq.addEventListener('change', () => { syncTableWrap(); render(true); });

  /* ---------- маршрутизация ---------- */
  let stratId = 'intro', stepIdx = 0;
  const visited = {};
  const strategies = () => window.STRATEGIES;
  const screensOf = (id) => ({ intro: window.INSCREENS, spreads: window.SPSCREENS, costs: window.CSSCREENS, data: window.DTSCREENS, estimate: window.ESSCREENS, cases: window.CASESCREENS, zscore: window.ZSCREENS, ewma: window.EWSCREENS, smoothing: window.SMSCREENS, robust: window.RBSCREENS, hedge: window.HSCREENS, coint: window.CSCREENS, calendar: window.CALSCREENS, tactics: window.TSCREENS, fx: window.FXSCREENS, baskets: window.BSCREENS, moex: window.MXSCREENS, moexday: window.MXDAYSCREENS, diag: window.DGSCREENS, bands: window.BDSCREENS, move: window.MVSCREENS, flow: window.FLSCREENS, timeframe: window.TFSCREENS, horizons: window.HZSCREENS, regime: window.RGSCREENS, valid: window.VLSCREENS, eval: window.EVSCREENS, book: window.BKSCREENS, ml: window.MLSCREENS })[id] || [];

  function parseHash() {
    const m = location.hash.match(/^#([a-z0-9_-]+)(?:\/(\d+))?/);
    if (m && strategies().some((s) => s.id === m[1])) { stratId = m[1]; stepIdx = m[2] ? Math.max(0, +m[2] - 1) : 0; }
    const sc = screensOf(stratId);
    if (sc.length && stepIdx >= sc.length) stepIdx = 0;
  }

  function go(id, idx) { location.hash = '#' + id + (idx ? '/' + (idx + 1) : ''); }

  function render(keepScroll) {
    const prevScrollY = keepScroll ? window.scrollY : 0;
    setNavOpen(false);
    setStepsOpen(false);
    if (window.__stepTimer) { clearInterval(window.__stepTimer); window.__stepTimer = null; }
    const s = strategies().find((x) => x.id === stratId);
    const tiers = window.STRATEGY_TIERS || [];
    const tierOf = (t) => tiers.find((g) => g.id === t);
    const nav = document.getElementById('strategies');
    let prevTier = null;
    nav.innerHTML = strategies().map((x) => {
      let chip = '';
      if (x.tier && x.tier !== prevTier) {
        const tg = tierOf(x.tier);
        prevTier = x.tier;
        if (tg) chip = '<span class="tier-chip" title="' + tg.title + ' — ' + tg.level + '"><span class="tc-pre">Часть </span>' + tg.code + '<span class="tc-short"> · ' + tg.short + ' · ' + tg.level + '</span></span>';
      }
      return chip + '<button data-s="' + x.id + '" class="' + (x.id === stratId ? 'on' : '') + '">' + x.name + (x.badge ? ' <span class="badge">' + x.badge + '</span>' : '') + '</button>';
    }).join('');
    nav.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { setNavOpen(false); go(b.dataset.s, 0); }));

    const steps = document.getElementById('chapter-steps');
    const root = document.getElementById('screen');
    if (!s.ready) { renderStub(s, steps, root); window.scrollTo(0, prevScrollY); return; }

    const sc = screensOf(s.id);
    const seen = (visited[s.id] = visited[s.id] || new Set());
    seen.add(stepIdx);
    const curTier = tierOf(s.tier);
    steps.innerHTML = '<h4><span class="steps-tier">' + (curTier ? 'Часть ' + curTier.code + ' · ' + curTier.level + ' · ' : '') + '</span><span class="steps-name">' + s.name + '</span><span class="steps-tail"> · экраны</span><span class="steps-pos">' + (stepIdx + 1) + ' / ' + sc.length + '</span></h4>' + sc.map((x, i) => '<button class="step ' + (i === stepIdx ? 'on' : seen.has(i) ? 'done' : '') + '" data-i="' + i + '"><span class="num">' + (i + 1) + '</span><span>' + x.title + '</span></button>').join('');
    steps.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => go(s.id, +b.dataset.i)));

    const cur = sc[stepIdx];
    const prev = sc[stepIdx - 1], next = sc[stepIdx + 1];
    /* края главы не должны быть тупиком: с первого экрана можно вернуться в предыдущую главу, с последнего — перейти в следующую */
    const chapters = strategies().filter((x) => x.ready);
    const ci = chapters.findIndex((x) => x.id === s.id);
    const prevCh = !prev && ci > 0 ? chapters[ci - 1] : null;
    const nextCh = !next && ci >= 0 && ci < chapters.length - 1 ? chapters[ci + 1] : null;
    const navHtml = '<div class="nav-bottom">' +
      (prev ? '<button class="b" id="prev">← ' + prev.title + '</button>' : prevCh ? '<button class="b" id="prev-ch">← Предыдущая глава: ' + prevCh.name + '</button>' : '<span></span>') +
      (next ? '<button class="b primary" id="next">' + next.title + ' →</button>' : nextCh ? '<button class="b primary" id="next-ch">Следующая глава: ' + nextCh.name + ' →</button>' : '<span></span>') + '</div>';
    if (window.MathResetScreen) window.MathResetScreen();   // расшифровка символов под формулами («где:») начинается заново на каждом экране
    if (cur.full) {
      /* пояснение к экрану на всю ширину раньше не выводилось (поле text у full-экранов) */
      const fullText = typeof cur.text === 'function' ? cur.text() : cur.text;
      root.innerHTML = '<h1>' + cur.title + '</h1><p class="lead">' + cur.lead + '</p>' + (fullText ? '<div class="text full-text">' + fullText + '</div>' : '') + '<div id="full"></div>' + navHtml;
      cur.mount(document.getElementById('full'));
    } else {
      root.innerHTML = '<h1>' + cur.title + '</h1><p class="lead">' + cur.lead + '</p>' +
        '<div class="cols ' + (cur.wide ? 'wide-left' : '') + '"><div class="text">' + (typeof cur.text === 'function' ? cur.text() : cur.text) + '</div><div id="viz"></div></div>' + navHtml;
      cur.mount(document.getElementById('viz'));
    }
    syncTableWrap();
    const p = document.getElementById('prev'), n = document.getElementById('next');
    if (p) p.addEventListener('click', () => go(s.id, stepIdx - 1));
    if (n) n.addEventListener('click', () => go(s.id, stepIdx + 1));
    const pc = document.getElementById('prev-ch'), nc = document.getElementById('next-ch');
    if (pc) pc.addEventListener('click', () => go(prevCh.id, screensOf(prevCh.id).length - 1));
    if (nc) nc.addEventListener('click', () => go(nextCh.id, 0));
    window.scrollTo(0, prevScrollY);
  }

  function renderStub(s, steps, root) {
    steps.innerHTML = '<h4>' + s.name + ' · план</h4>' + s.plan.map((t, i) => '<div class="step" style="cursor:default;opacity:.7"><span class="num">' + (i + 1) + '</span><span>' + t + '</span></div>').join('');
    root.innerHTML = '<h1>' + s.name + '</h1><p class="lead">' + s.lead + '</p>' +
      '<div class="stub"><div class="card"><h4>Статус</h4><p><span class="pill time">В разработке</span> Подробный разбор появится позже. Сейчас полностью объяснены: ' + strategies().filter((x) => x.ready).map((x) => x.name).join(', ') + '.</p></div>' +
      '<div class="card"><h4>Чем отличается от простого z-score</h4><p>' + s.diff + '</p></div>' +
      '<div class="card"><h4>Что будет объяснено</h4><p>' + s.plan.join(' · ') + '</p></div>' +
      '<button class="b primary" id="back">← Вернуться ко входу в книгу</button></div>';
    document.getElementById('back').addEventListener('click', () => go('intro', 0));
  }

  /* ---------- подсказки терминов ---------- */
  const tip = document.getElementById('glossary-tip');
  /* Ключ термина: у обычного T() он на самом .term; в формуле KaTeX кладёт class на внешний span, а data-t на вложенный (#127) */
  function termKey(el) {
    if (el.dataset.t) return el.dataset.t;
    const inner = el.querySelector('[data-t]');
    return inner ? inner.dataset.t : '';
  }
  function showTip(el) {
    const g = window.GLOSSARY[termKey(el)];
    if (!g) return;
    tip.innerHTML = '<b>' + window.MT(g[0]) + '</b>' + window.MT(g[1]);
    tip.hidden = false;
    if (narrowMq && narrowMq.matches) return;     // на телефоне подсказка — нижняя шторка, положение задаёт CSS
    const r = el.getBoundingClientRect();
    const left = Math.min(r.left, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = Math.max(8, left) + 'px';
    const below = r.bottom + 8;
    tip.style.top = (below + tip.offsetHeight > window.innerHeight ? Math.max(8, r.top - tip.offsetHeight - 8) : below) + 'px';
  }
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest && e.target.closest('.term');
    if (!el) { tip.hidden = true; return; }
    showTip(el);
  });
  /* Сенсорные экраны: тап по термину открывает подсказку, тап в любом другом месте закрывает; прокрутка тоже закрывает. */
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('.term');
    if (el) showTip(el); else tip.hidden = true;
  });
  window.addEventListener('scroll', () => { if (!tip.hidden && narrowMq && narrowMq.matches) tip.hidden = true; }, { passive: true });

  window.addEventListener('hashchange', () => { parseHash(); render(); });
  parseHash();
  render();
})();
