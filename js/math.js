/* Формулы: M(tex) — в строке, MN(число) — число для подстановки в tex, MD(tex, note, opts) — выносная, MT(text) — текст с маркерами {{tex}}.
   Возвращают готовый HTML (KaTeX рендерит синхронно), поэтому годятся в любые шаблоны,
   таблицы, KPI и подсказки. tex пишите в обычной JS-строке: '\\alpha', '\\frac{a}{b}'.
   Подсказка символа внутри формулы: \htmlClass{term}{\htmlData{t=alpha}{\alpha}} (ключ словаря).
   Под выносной формулой автоматически печатается «где:» — расшифровка символов из таблицы обозначений
   (screens-notation.js); на одном экране символ расшифровывается один раз. MD(tex, note, { where: false })
   отключает блок. symbolKeys(tex) — канонические ключи символов формулы (для реестра и теста). */
(function () {
  'use strict';
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cache = new Map();
  /* trust только для двух команд подсказок; \href, \url, \includegraphics закрыты */
  const trust = (ctx) => ctx.command === '\\htmlClass' || ctx.command === '\\htmlData';
  const strict = (code) => (code === 'unicodeTextInMathMode' || code === 'htmlExtension' ? 'ignore' : 'warn');

  function render(tex, display) {
    const key = (display ? 'D|' : 'I|') + tex;
    let html = cache.get(key);
    if (html !== undefined) return html;
    if (window.katex) {
      html = window.katex.renderToString(String(tex), { displayMode: !!display, throwOnError: false, errorColor: '#ff6b6b', trust, strict, output: 'htmlAndMathml' });
    } else {
      html = '<code class="katex-missing">' + esc(tex) + '</code>';
    }
    cache.set(key, html);
    return html;
  }

  /* ---------- символы формулы ----------
     Ключ символа — его запись в tex: буква (x, \alpha), буква с цифровым или словесным индексом (P_1, z_{\text{entry}}),
     буква с крышкой или чертой (\hat{\beta}, \bar{x}), сокращение (\mathrm{SE}), обратная функция (\Phi^{-1}).
     Индексы-номера i, j, k, l, t (w_k, S_t) разбираются на букву и индекс: считаются отдельные символы w, S, k, t;
     любой другой буквенный индекс (w_\Sigma, \tau_K, \gamma_E) входит в имя символа.
     Числа, знаки, \ln, \sum, \sqrt, \frac и другие стандартные операторы символами не считаются. */
  const GREEK = /^\\(?:alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|rho|varrho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega|ell)$/;
  const isLetter = (n) => (n.type === 'mathord' || n.type === 'textord') && (/^[A-Za-z]$/.test(n.text) || GREEK.test(n.text));
  const isDigit = (n) => n.type === 'textord' && /^[0-9]$/.test(n.text);
  const chars = (nodes) => nodes.map((c) => c.text).join('');

  /* node -> ключ символа или null (если это не одиночный символ) */
  function baseKey(n) {
    if (!n) return null;
    if (n.type === 'html') return n.body.length === 1 ? baseKey(n.body[0]) : null;
    if (n.type === 'ordgroup' && n.body.length === 1) return baseKey(n.body[0]);
    if (isLetter(n)) return n.text;
    if (n.type === 'accent') { const b = baseKey(n.base); return b ? n.label + '{' + b + '}' : null; }
    if (n.type === 'font' && /^math(?:rm|normal)$/.test(n.font)) return abbr(n.body);
    if (n.type === 'font' && n.font === 'mathcal' && baseKey(n.body) && /^[A-Z]$/.test(baseKey(n.body))) return '\\mathcal{' + baseKey(n.body) + '}';
    if (n.type === 'operatorname') return abbr({ type: 'ordgroup', body: n.body });
    return null;
  }
  function abbr(b) {
    const body = b.type === 'ordgroup' ? b.body : [b];
    return body.length && body.every((c) => c.type === 'mathord' || (c.type === 'textord' && /^[A-Za-z0-9]$/.test(c.text))) ? '\\mathrm{' + chars(body) + '}' : null;
  }
  /* индекс -> { word: 'entry' } | { digits: '1' } | { letter: 'K' } | null (буквы i j k l t — номера, не часть имени) */
  function subKind(s) {
    const body = s.type === 'ordgroup' ? s.body : [s];
    if (body.length && body.every((c) => c.type === 'textord' && /^[0-9/]$/.test(c.text))) return { digits: chars(body) };
    if (body.length === 1 && isLetter(body[0]) && !/^[ijklt]$/.test(body[0].text)) return { letter: body[0].text };
    if (body.length === 1 && body[0].type === 'text') return { word: chars(body[0].body) };
    if (body.length === 1 && body[0].type === 'font') { const a = abbr(body[0].body); return a ? { word: a.slice(8, -1) } : null; }
    return null;
  }
  const TEXT_OK = (w) => (window.NOTATION_WORDS || {}).hasOwnProperty(w);

  function walk(n, out) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach((c) => walk(c, out)); return; }
    switch (n.type) {
      case 'mathord': case 'textord':
        if (isLetter(n)) out.add(n.text);
        return;
      case 'supsub': {
        const b = baseKey(n.base);
        if (!b) { walk(n.base, out); walk(n.sub, out); walk(n.sup, out); return; }
        let key = b;
        if (n.sub) {
          const k = subKind(n.sub);
          if (k && k.digits) key = b + '_' + (k.digits.length > 1 ? '{' + k.digits + '}' : k.digits);
          else if (k && k.letter) key = b + '_' + (k.letter.length > 1 && k.letter[0] !== '\\' ? '{' + k.letter + '}' : k.letter);
          else if (k && k.word) key = b + '_{\\text{' + k.word + '}}';
          else walk(n.sub, out);
        }
        if (n.sup) {
          const s = n.sup.type === 'ordgroup' ? n.sup.body : [n.sup];
          if (s.length === 2 && s[0].text === '-' && s[1].text === '1') key += '^{-1}'; else walk(n.sup, out);
        }
        out.add(key);
        return;
      }
      case 'accent': case 'font': case 'operatorname': {
        const b = baseKey(n);
        if (b) out.add(b); else { walk(n.base, out); walk(n.body, out); }
        return;
      }
      case 'text': {
        const w = chars(n.body);
        if (!TEXT_OK(w)) out.add('\\text{' + w + '}');
        return;
      }
      default:
        Object.keys(n).forEach((k) => { if (k !== 'loc' && k !== 'type' && k !== 'mode') walk(n[k], out); });
    }
  }

  function symbolKeys(tex) {
    if (!window.katex) return [];
    const ast = window.katex.__parse(String(tex), { throwOnError: true, trust: () => true, strict: () => 'ignore' });
    const out = new Set();
    walk(ast, out);
    return [...out];
  }

  /* ---------- блок «где:» ---------- */
  let seen = new Set();
  let whereMemo = new Map();
  const reg = { map: null, rows: null };
  function registry() {
    const rows = window.NOTATION_ROWS || [];
    if (reg.rows !== rows) {
      reg.rows = rows;
      reg.map = new Map();
      rows.forEach((r) => { if (Array.isArray(r[1])) r[1].forEach((k) => reg.map.set(k, r)); });
    }
    return reg.map;
  }
  function where(tex) {
    const memo = whereMemo.get(tex);
    if (memo !== undefined) return memo;
    const index = new Set(window.NOTATION_INDEX || []);
    const map = registry();
    const rows = [];
    let keys;
    try { keys = symbolKeys(tex); } catch (e) { keys = []; }
    keys.forEach((k) => {
      const r = map.get(k);
      if (!r || index.has(k) || seen.has(r) || rows.includes(r)) return;
      rows.push(r);
    });
    rows.forEach((r) => seen.add(r));
    const html = rows.length ? '<small class="where">где: ' + rows.map((r) => render(r[1].join(',\\ '), false) + ' — ' + MT(r[2])).join('; ') + '</small>' : '';
    whereMemo.set(tex, html);
    return html;
  }
  /* на каждом новом экране расшифровка начинается заново */
  function resetScreen() { seen = new Set(); whereMemo = new Map(); }

  const M = (tex) => render(tex, false);
  const MD = (tex, note, opts) => '<span class="formula">' + render(tex, true) + (note ? '<small>' + note + '</small>' : '') + (opts && opts.where === false ? '' : where(tex)) + '</span>';
  /* Для данных без доступа к DOM (словарь): «{{x_t}}» → формула в строке. */
  function MT(text) {
    text = String(text);
    const markers = window.MathMarkers.find(text);
    let html = '', from = 0;
    markers.forEach((m) => { html += text.slice(from, m.start) + M(m.tex); from = m.end; });
    return html + text.slice(from);
  }

  /* Число для подстановки в tex: десятичная запятая {,}, обычный минус, тонкий пробел в разрядах.
     MN(v, d) — число; MN(v, d, true) — отрицательное в скобках: a-(-2{,}5); MN(v, d, 'sign') — с «+» у положительного; четвёртый аргумент true сохраняет малые ненулевые числа в научной записи. */
  function MN(v, d, paren, nonzero) {
    if (typeof v !== 'number' || !Number.isFinite(v)) return '\\mathrm{n/a}';
    const digits = d === undefined ? 2 : d;
    let s;
    if (nonzero && v !== 0 && Math.abs(v) < 0.5 * Math.pow(10, -digits)) {
      const [mantissa, exponent] = v.toExponential(2).split('e');
      s = mantissa.replace('.', '{,}') + '\\cdot 10^{' + Number(exponent) + '}';
    } else {
      s = String(window.UI.fmt(v, d)).replace(',', '{,}').replace(/[\s\u00a0\u202f]+/g, '\\,').replace('\u2212', '-');
    }
    if (paren === 'sign') return (v > 0 ? '+' : '') + s;
    return paren && v < 0 ? '(' + s + ')' : s;
  }

  window.M = M;
  window.MN = MN;
  window.MD = MD;
  window.MT = MT;
  window.symbolKeys = symbolKeys;
  window.MathResetScreen = resetScreen;
})();
