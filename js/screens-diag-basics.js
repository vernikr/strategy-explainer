/* Продвинутая оценка β(t) и диагностика связи, экраны 1–4: фильтр Калмана против скользящего окна,
   ортогональная (TLS) и робастная (Theil–Sen) регрессия, матрица DF + KPSS + Хёрст + гистограмма t½,
   детектор разрыва CUSUM и оптимизация ERT с защитой σ_min (#57, #47). */
(function () {
  'use strict';
  const A = window.App, U = window.UI, T = A.T, E = window.Engine, HV = window.HV;
  const Z = (window.DGSCREENS = window.DGSCREENS || []);
  const ME = '#7ee0b5', SIM = '#f5a65b', BAD = '#ff6b6b', PRE = '#5aa9ff', GOLD = '#ffd166', PURP = '#c9b6ff';
  const f = (v, d) => U.fmt(v, d === undefined ? 2 : d);
  const pct = (v, d) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : U.fmt(v * 100, d === undefined ? 0 : d) + '%');
  const col = (x, d) => '<span class="' + (x >= 0 ? 'pos' : 'neg') + '">' + U.sgn(x, d === undefined ? 2 : d) + '</span>';

  /* ---------- 1. Фильтр Калмана для β(t) против жёсткого скользящего окна ---------- */
  const s1 = { olsWin: 45, qExp: -5.4 };

  Z.push({
    id: 'kalman-intro',
    title: 'Фильтр Калмана для β(t): плавная адаптация без жёсткого окна',
    lead: 'В скользящем окне OLS мы всегда зажаты между двумя крайностями: короткое окно трясётся от каждого чиха, а длинное безнадёжно отстаёт от рынка. Фильтр Калмана заменяет жёсткую границу окна мягким забыванием в цикле «прогноз → поправка»; сама дилемма остаётся и переходит в отношение шумов q ÷ r.',
    text: () => `
      <h3>Как работает ${T('kalman_filter', 'фильтр Калмана')} без высшей математики</h3>
      <p>Представьте капитана корабля: он не вычисляет координаты по среднему за последние 40 дней и не верит слепо одному показанию радара. Каждый вечер алгоритм делает ровно <b>два простых шага</b>:</p>
      <ul>
        <li><b>1. Шаг прогноза (до новой цены):</b> ожидаем, что сегодняшний наклон <code>β</code> близок ко вчерашнему <code>β_{t|t−1}</code>, а наша неуверенность чуть-чуть подросла на величину шага изменчивости <code>q_β</code>.</li>
        <li><b>2. Шаг обновления (после новой цены):</b> сравниваем фактическую цену <code>P₁(t)</code> с прогнозом <code>a + β·P₂(t)</code> и подкручиваем оценку на долю свежей ошибки — эту долю задаёт ${T('kalman_gain', 'коэффициент усиления Калмана')} <code>g_t</code>.</li>
      </ul>
      <span class="formula">β_новая = β_прогноз + g_t · (P₁(t) − a_прогноз − β_прогноз · P₂(t))<small>пример: при β_прогноз = 1,20, g_t = 0,05 и ошибке прогноза +2,0 п. оценка плавно сдвигается до 1,20 + 0,05 × 2,0 = 1,30</small></span>
      <p>Никакой произвольной границы «ровно 40 дней назад» больше нет: старые наблюдения угасают мягко, а вылет позапрошломесячной свечи из окна не вызывает ложного скачка коэффициента хеджирования.</p>
      <p><b>Как настроить два вида шума.</b> Дисперсия шага <code>q_β</code> описывает, насколько быстро сам коэффициент β может меняться между барами. Если её увеличить, модель охотнее двигает β вслед за рынком: реакция ускоряется, вместе с ней может вырасти дрожание. Если уменьшить — линия спокойнее, но медленнее замечает настоящий сдвиг. Дисперсия шума наблюдения <code>r</code> (в демо — <code>obsVar</code>) отвечает за доверие к свежей цене относительно модели: больше r — меньше вес новой ошибки и плавнее обновление; меньше r — больше доверие к цене, быстрее реакция и выше чувствительность к шуму. Эти настройки работают совместно, поэтому подбирайте их на обучающем отрезке и сравнивайте результат на данных вне настройки.</p>
      <details><summary>Формулы фильтра: усиление g и обновление дисперсии (как в ядре)</summary>
        <p>Модель: <code>P₁(t) = a_t + β_t · P₂(t) + ε_t</code>, шум наблюдения <code>ε_t</code> с дисперсией <code>r</code>; состояние <code>θ_t = (a_t, β_t)</code> блуждает: <code>θ_t = θ_{t−1} + w_t</code>, дисперсии шагов <code>Q = diag(q_a, q_β)</code>. Пусть <code>h_t = (1, P₂(t))</code>, а <code>P</code> — матрица 2 × 2 неопределённости оценки. Каждый бар — четыре строки:</p>
        <ol>
          <li><b>Прогноз:</b> <code>θ_{t|t−1} = θ_{t−1|t−1}</code>, <code>P_{t|t−1} = P_{t−1|t−1} + Q</code> — оценка прежняя, неопределённость выросла.</li>
          <li><b>Ошибка и её дисперсия:</b> <code>e_t = P₁(t) − a_{t|t−1} − β_{t|t−1} · P₂(t)</code>, <code>S_t = h_t · P_{t|t−1} · h_tᵀ + r</code>. Отношение <code>e_t ÷ √S_t</code> — стандартизованная ошибка, ею пользуется детектор CUSUM.</li>
          <li><b>Усиление:</b> <code>g_t = P_{t|t−1} · h_tᵀ ÷ S_t</code> — вектор из двух чисел <code>(g_a, g_β)</code>; в литературе его обозначают прописной буквой K. «g_t» в тексте выше — вторая компонента <code>g_β</code>, поправка к β.</li>
          <li><b>Обновление:</b> <code>θ_{t|t} = θ_{t|t−1} + g_t · e_t</code>, <code>P_{t|t} = (I − g_t · h_t) · P_{t|t−1}</code> — после наблюдения неопределённость уменьшается.</li>
        </ol>
        <p>Это взвешивание по точностям: чем больше неопределённость оценки <code>P</code> по сравнению с шумом наблюдения <code>r</code>, тем больше <code>g_t</code> и тем охотнее оценка идёт за свежей ценой. После долгой спокойной полосы <code>P</code> усаживается около равновесия, определяемого отношением <code>q ÷ r</code>: дилемма «быстро или спокойно» не исчезает, а переходит именно в это отношение. Фильтр с забыванием в регрессии (веса старых наблюдений убывают геометрически) — частный случай той же схемы при <code>Q = (1/λ − 1) · P_{t−1|t−1}</code>.</p>
        <p>Начало в учебном ядре: <code>a₀ = P₁(1) − P₂(1)</code>, <code>β₀ = 1</code>, <code>P₀ = diag(16; 0,02)</code>; значения по умолчанию <code>q_a = 10⁻⁴</code>, <code>q_β = 3,5·10⁻⁶</code>, <code>r = 3,2</code> — учебные, а не оценки по данным. Если включена обрезка Хьюбера, в поправку идёт ошибка, обрезанная до <code>k · √S_t</code>, а <code>P</code> обновляется как обычно; это эвристика, а не точный робастный фильтр.</p>
        <p><b>Центрирование.</b> При ценах порядка 1 000 вектор <code>h_t = (1, P₂)</code> почти постоянного направления: <code>a</code> и <code>β</code> тогда оцениваются как почти одна величина, а <code>P</code> почти вырождена. Обычно вместо <code>P₂(t)</code> берут <code>P₂(t) − P̄₂</code> с постоянным или медленно меняющимся <code>P̄₂</code>. В демо центрирование не применяется: ряды учебных данных невелики по масштабу.</p>
      </details>

      <details><summary>Уточняем вчерашний β: сглаживатель Рауха — Танга — Штрибеля (RTS)</summary>
        <p>В демо прямой фильтр после закрытия ${M('t')} даёт ${M('\\beta(t\\mid t)')}. Хотим уточнить прошлое? Прямой проход сохраняет оценки и прогнозы на один шаг, а обратный начинает с последней оценки ${M('\\beta(T\\mid T)')}. На каждом шаге он переносит часть поправки к прогнозу следующего бара обратно на текущий:</p>
        ${MD('\\beta(t\\mid T)=\\beta(t\\mid t)+g_{\\text{smooth}}[\\beta(t+1\\mid T)-\\beta(t+1\\mid t)]')}
        <p>В простой модели, где ${M('\\beta')} меняется случайным шагом, вес ${M('g_{\\text{smooth}}')} — отношение неопределённостей (дисперсии после наблюдения ${M('t')} к дисперсии прогноза на ${M('t+1')}). Например, ${M('1{,}20+0{,}5\\cdot(1{,}40-1{,}20)=1{,}30')}: сегодня пересмотрели вчерашний наклон. В модели с ${M('a')} и ${M('\\beta')} одновременно вес становится матрицей. Оптимальность такой оценки относится к правильно заданной линейной модели с гауссовым шумом, а не к торговой прибыли.</p>
        <p>Обратный проход до начала истории может пересматривать всю траекторию. Если пересчитывать только последние ${M('\\ell')} шагов, можно на закрытии ${M('T')} фиксировать ${M('\\beta(T-\\ell\\mid T)')} и использовать его не раньше ${M('T')}. Для бэктеста не подменяйте исходные ${M('\\beta')} и остатки, по которым принимались решения, окончательной гладкой траекторией. См. <a href="#smoothing/3" style="color:var(--accent)">два времени оценки</a>.</p>
      </details>`,
    mount(el) {
      const dg = E.genDiagScenario(7, E.DIAG_SCENARIOS[0]);
      el.innerHTML = `
        <div class="viz">
          <h4>Истинный наклон β(t) уплывает с 0,60 до 1,90: кто точнее держит след?</h4>
          <div id="sl1a"></div>
          <div id="sl1b"></div>
          <div class="legend" style="margin-top:8px">
            <span><i style="background:${GOLD}"></i>истинный β(t) пары</span>
            <span><i style="background:${BAD}"></i>скользящий OLS (окно W)</span>
            <span><i style="background:${ME}"></i>фильтр Калмана β(t)</span>
          </div>
          <div id="c1"></div>
          <div id="k1" style="margin-top:10px"></div>
        </div>`;

      HV.slider(el.querySelector('#sl1a'), {
        label: 'Длина жёсткого окна скользящего OLS (W)', min: 15, max: 90, step: 5, value: s1.olsWin,
        fmt: (v) => v + ' дн.',
        onInput: (v) => { s1.olsWin = v; draw1(); }
      });
      HV.slider(el.querySelector('#sl1b'), {
        label: 'Гибкость фильтра Калмана (дисперсия шага q_β)', min: -6.5, max: -4.2, step: 0.2, value: s1.qExp,
        fmt: (v) => '10^(' + f(v, 1) + ')',
        onInput: (v) => { s1.qExp = v; draw1(); }
      });

      let olsArr = [], kalArr = [];
      const c1 = A.mkChart(el.querySelector('#c1'), 220, {
        tip: (i) => '<b>День ' + (i + 1) + '</b>' +
          '<br>истинный β: <b style="color:' + GOLD + '">' + f(dg.trueBeta[i]) + '</b>' +
          (olsArr[i] !== null ? '<br>скользящий OLS: <b style="color:' + BAD + '">' + f(olsArr[i]) + '</b>' : '') +
          '<br>Калман β: <b style="color:' + ME + '">' + f(kalArr[i]) + '</b>'
      });

      function draw1() {
        const n = dg.a.length, w = s1.olsWin;
        olsArr = new Array(n).fill(null);
        for (let t = w - 1; t < n; t++) {
          olsArr[t] = E.ols(dg.b.slice(t - w + 1, t + 1), dg.a.slice(t - w + 1, t + 1)).k;
        }
        const kf = E.kalmanHedge(dg.b, dg.a, { qAlpha: 0.0001, qBeta: Math.pow(10, s1.qExp), obsVar: 3.2 });
        kalArr = kf.priorBeta;

        let errOls = 0, errKal = 0, cnt = 0;
        for (let t = w; t < n; t++) {
          errOls += Math.pow(olsArr[t] - dg.trueBeta[t], 2);
          errKal += Math.pow(kalArr[t] - dg.trueBeta[t], 2);
          cnt++;
        }
        const rmseOls = Math.sqrt(errOls / cnt), rmseKal = Math.sqrt(errKal / cnt);

        c1.render({
          n,
          series: [
            { data: dg.trueBeta, color: GOLD, width: 2.0, dash: [5, 4] },
            { data: olsArr, color: BAD, width: 1.5 },
            { data: kalArr, color: ME, width: 2.2 }
          ]
        });

        el.querySelector('#k1').innerHTML =
          '<div class="kpis">' +
            '<div class="kpi"><div class="v" style="color:' + BAD + '">' + f(rmseOls, 3) + '</div><div class="l">ошибка OLS (RMSE)</div><div class="e">запаздывание + шум окна ' + w + ' дн.</div></div>' +
            '<div class="kpi"><div class="v" style="color:' + ME + '">' + f(rmseKal, 3) + '</div><div class="l">ошибка Калмана (RMSE)</div><div class="e">' + (rmseKal < rmseOls ? 'точнее на ' + Math.round((1 - rmseKal / rmseOls) * 100) + '%' : 'слишком зажата/распущена q_β') + '</div></div>' +
          '</div>';
      }
      draw1();
    }
  });

  /* ---------- 2. Ортогональная (TLS) и робастная (Theil–Sen) регрессия ---------- */
  const s2 = { xNoise: 4.5, glitchAmp: 38, swapAxes: false };

  Z.push({
    id: 'tls-robust',
    title: 'Шум в обеих ногах и сбойные принты: TLS и наклон Тейла — Сена',
    lead: 'Обычная линейная регрессия (OLS) наивно верит, что вторая нога B измерена с абсолютной точностью, а ещё возводит каждый выброс в квадрат. Из-за этого у неё сразу две ахиллесовы пяты.',
    text: () => `
      <h3>Ловушка №1: несимметричность обычного OLS и решение ${T('tls_reg', 'TLS')}</h3>
      <p>Если оба инструмента <code>A</code> и <code>B</code> шумят внутри стакана, обычный OLS занижает наклон <code>β̂</code> к нулю. Поменяйте ноги местами (<code>B</code> через <code>A</code> вместо <code>A</code> через <code>B</code>) — и получите <b>две разные прямые</b>: произведение их наклонов равно <code>R² &lt; 1</code> вместо единицы.</p>
      <p><b>Ортогональная регрессия (TLS)</b> опускает на прямую <i>перпендикуляры</i>, относясь к шуму обеих ног совершенно равноправно: при перестановке <code>A ↔ B</code> наклон остаётся строго тем же самым (<code>β̂₁ · β̂₂ = 1</code>).</p>
      <h3>Ловушка №2: сбойная сделка и ${T('theil_sen', 'медианный наклон Тейла — Сена')}</h3>
      <p>Один шальной принт на краю облака точек тянет квадратичную ошибку OLS на себя, словно гиря. Метод <b>Тейла — Сена</b> проводит прямые через <i>все пары точек</i> и берёт <b>медиану их наклонов</b>, а в фильтре Калмана ту же защиту даёт ${T('huber_clip', 'обрезка Хьюбера')}.</p>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Облако из 28 дней (истинный наклон β̂ = 1,40): подвигайте шум ноги B и выброс</h4>
          <div class="btns" style="margin:0 0 8px">
            <button class="b" id="sw2">Поменять оси A ↔ B местами</button>
          </div>
          <div id="sl2a"></div>
          <div id="sl2b"></div>
          <div class="legend" style="margin-top:8px">
            <span><i style="background:${BAD}"></i>обычный OLS</span>
            <span><i style="background:${PRE}"></i>симметричный TLS</span>
            <span><i style="background:${ME}"></i>робастный Theil–Sen</span>
          </div>
          <div style="position:relative;margin-top:6px"><canvas id="sc2" style="width:100%;display:block"></canvas></div>
          <table class="t" id="tab2" style="margin-top:10px"></table>
        </div>`;

      const swBtn = el.querySelector('#sw2');
      swBtn.addEventListener('click', () => { s2.swapAxes = !s2.swapAxes; swBtn.classList.toggle('on', s2.swapAxes); draw2(); });
      HV.slider(el.querySelector('#sl2a'), {
        label: 'Собственный шум второй ноги B', min: 0.2, max: 8.0, step: 0.4, value: s2.xNoise,
        fmt: (v) => f(v, 1) + ' п.',
        onInput: (v) => { s2.xNoise = v; draw2(); }
      });
      HV.slider(el.querySelector('#sl2b'), {
        label: 'Одиночный сбойный принт на краю облака (жёлтая точка)', min: 0, max: 70, step: 5, value: s2.glitchAmp,
        fmt: (v) => '+' + v + ' п.',
        onInput: (v) => { s2.glitchAmp = v; draw2(); }
      });

      const scat = new HV.Scatter(el.querySelector('#sc2'), {
        height: 250,
        tip: (p, i) => '<b>День #' + (i + 1) + (p.hot ? ' (сбойный принт)' : '') + '</b><br>горизонталь: ' + f(p.x, 1) + ' · вертикаль: ' + f(p.y, 1)
      });

      function draw2() {
        const rng = E.mulberry32(19);
        const rawB = [], rawA = [];
        for (let i = 0; i < 28; i++) {
          const factor = 85 + i * 1.2;
          const nb = (rng() + rng() - 1) * s2.xNoise * 1.6;
          const na = (rng() + rng() - 1) * 3.2;
          rawB.push(factor + nb);
          rawA.push(10 + 1.40 * factor + na);
        }
        rawA[26] += s2.glitchAmp;

        const x = s2.swapAxes ? rawA : rawB;
        const y = s2.swapAxes ? rawB : rawA;
        const trueSlope = s2.swapAxes ? 1 / 1.40 : 1.40;

        const fOls = E.ols(x, y), fOlsRev = E.ols(y, x);
        const fTls = E.tls(x, y), fTlsRev = E.tls(y, x);
        const fTs = E.theilSen(x, y), fTsRev = E.theilSen(y, x);

        scat.render({
          points: x.map((xv, i) => ({ x: xv, y: y[i], hot: i === 26 && s2.glitchAmp > 0 })),
          xLabel: s2.swapAxes ? 'Цена P₁ (поменяли оси)' : 'Цена P₂',
          yLabel: s2.swapAxes ? 'Цена P₂' : 'Цена P₁',
          lines: [
            { k: fOls.k, alpha: fOls.alpha, color: BAD, width: 2 },
            { k: fTls.k, alpha: fTls.alpha, color: PRE, width: 2, dash: [6, 4] },
            { k: fTs.k, alpha: fTs.alpha, color: ME, width: 2.3 }
          ]
        });

        el.querySelector('#tab2').innerHTML =
          '<tr><th>Метод оценки</th><th>Наклон β̂ сейчас (истинный ' + f(trueSlope, 3) + ')</th><th>Отклонение от истины</th><th>Произведение k(A|B)·k(B|A)</th></tr>' +
          '<tr><td><b style="color:' + BAD + '">Обычный OLS</b></td><td>' + f(fOls.k, 3) + '</td><td class="neg">' + U.sgn(fOls.k - trueSlope, 3) + '</td><td>' + f(fOls.k * fOlsRev.k, 3) + ' (≠ 1, занижен)</td></tr>' +
          '<tr><td><b style="color:' + PRE + '">Ортогональный TLS</b></td><td>' + f(fTls.k, 3) + '</td><td>' + U.sgn(fTls.k - trueSlope, 3) + '</td><td class="pos"><b>' + f(fTls.k * fTlsRev.k, 3) + ' (строго 1)</b></td></tr>' +
          '<tr><td><b style="color:' + ME + '">Робастный Theil–Sen</b></td><td><b>' + f(fTs.k, 3) + '</b></td><td class="pos"><b>' + U.sgn(fTs.k - trueSlope, 3) + '</b></td><td>' + f(fTs.k * fTsRev.k, 3) + '</td></tr>';
      }
      draw2();
    }
  });

  /* ---------- 3. Двойной замок DF + KPSS, показатель Хёрста и гистограмма полураспада t½ ---------- */
  const CASES3 = [
    { name: 'Здоровая «резинка» (OU)', kind: 'ou' },
    { name: 'Короткий / сонный ряд (мало мощности)', kind: 'slow' },
    { name: 'Скрытая ступенька уровня (сдвиг)', kind: 'step' },
    { name: 'Случайное блуждание / тренд', kind: 'rw' }
  ];
  const s3 = { idx: 0 };

  Z.push({
    id: 'adf-kpss-hurst',
    title: 'Двойной замок DF + KPSS, показатель Хёрста и распределение t½',
    lead: 'Доверять одному тесту Дики — Фуллера опасно: на ступеньке или коротком отрезке он легко ошибается. Диагностика сверяет три показателя, посчитанных по одним и тем же данным (они не независимы), и смотрит на полураспад как на распределение, а не одну цифру.',
    text: () => `
      <h3>Почему ${T('adf_kpss_matrix', 'DF и KPSS работают в паре')}</h3>
      <p>Два теста смотрят на ряд с противоположных берегов:</p>
      <ul>
        <li><b>Тест Дики — Фуллера без лагов разностей</b> (в отличие от расширенного ADF лаги ΣγᵢΔe в регрессию не добавлены) считает исходным предположением <i>случайное блуждание</i>. Порог 5% для <b>заранее заданного ряда</b> — около <code>−2,88</code>; если ряд — остаток с <code>β̂</code>, подобранным по тем же данным, нужен порог Энгла — Грейнджера, около <code>−3,34</code> и строже на коротких рядах (см. <a href="#coint/5" style="color:var(--accent)">главу «Коинтеграция»</a>).</li>
        <li><b>${T('kpss_test', 'Зеркальный тест KPSS')}</b> по умолчанию считает ряд <i>стационарным</i> и ищет улики развала или дрейфа (порог 5% — <code>KPSS ≤ 0,463</code>). Если ряд короче 12 точек, тест не считается: «не оценено».</li>
      </ul>
      <p>Ещё один взгляд на те же данные — ${T('hurst_exp', 'показатель Хёрста')} <code>H ∈ (0, 1)</code>: при <code>H &lt; 0,5</code> ряд тянется назад к среднему, при <code>H ≈ 0,5</code> блуждает наугад, а при <code>H &gt; 0,5</code> разгоняется по тренду.</p>
      <p><b>Как он считается здесь.</b> По структурной функции приращений: для лагов 2, 4, 8, 16 и 24 баров берётся корень из среднего квадрата изменения за лаг, а H — наклон прямой в осях ln(лаг) – ln(это значение). Это один из нескольких способов, не классический R/S-анализ. Метод смещён на коротких окнах, а пороги 0,43 и 0,48 — эмпирические параметры учебного протокола, не выведенные границы.
      <details><summary>Формулы тестов: ADF, KPSS и наклон для Хёрста</summary>
        <p><b>ADF.</b> Для ряда <code>e_t</code> (спред или остаток) регрессия разностей на уровень и на лаги разностей:</p>
        <span class="formula">Δe_t = a + b · e_{t−1} + Σᵢ₌₁ᵖ γᵢ · Δe_{t−i} + u_t,   t_DF = b̂ ÷ SE(b̂),   φ = 1 + b<small>γᵢ здесь — коэффициенты при лагах разностей; это не скошенность γ₃ из главы про валидацию. Нулевая гипотеза b = 0 (блуждание); её отвергают, когда t_DF ≤ порога, то есть в левом хвосте.</small></span>
        <p>В ядре <code>p = 0</code>: лагов разностей нет, и тест называется DF; константа <code>a</code> есть, тренда нет. Лаги добавляют, когда остатки <code>u_t</code> автокоррелированы; число лагов выбирают по информационному критерию или заранее и обязательно пишут в отчёте. Пороги берут из таблицы МакКиннона для нужной длины ряда и числа подобранных ног.</p>
        <p><b>KPSS</b> (нулевая гипотеза — стационарность вокруг постоянного уровня):</p>
        <span class="formula">ε_t = e_t − ē,   S_t = ε₁ + … + ε_t,   η = (Σₜ S_t²) ÷ (T² · σ̂²_LR)<small>σ̂²_LR = γ̂₀ + 2 · Σₗ₌₁ᴸ (1 − l ÷ (L + 1)) · γ̂ₗ, где γ̂ₗ = (1/T) · Σ ε_t · ε_{t−l}, окно L = ⌊4 · (T ÷ 100)^¼⌋ (не меньше 1)</small></span>
        <p>Большая <code>η</code> означает, что накопленная сумма отклонений уходит далеко от нуля: уровень дрейфует. Порог 5% — <code>0,463</code>, порог 1% — <code>0,739</code>; при <code>T &lt; 12</code> значение «не оценено». Весовая схема Бартлетта <code>(1 − l ÷ (L + 1))</code> нужна, чтобы оценка долгосрочной дисперсии <code>σ̂²_LR</code> не стала отрицательной.</p>
        <p><b>Хёрст.</b> Для лагов <code>L ∈ {2, 4, 8, 16, 24}</code>, у которых <code>2L ≤ T</code>, считают <code>s(L) = √(среднее по t от (e_t − e_{t−L})²)</code> и подбирают прямую методом наименьших квадратов: <code>ln s(L) = c + H · ln L</code>. У чистого блуждания <code>s(L) = σ · √L</code>, поэтому <code>H = 0,5</code>. Результат ограничен отрезком <code>[0,02; 0,98]</code>; если подходящих лагов меньше двух, берётся <code>0,5</code> — то есть «не отличается от блуждания», а не результат измерения.</p>
      </details>
      <p>Сочетание этих показателей — диагностика, а не доказательство. Оно не доказывает ни случайного блуждания, ни структурного разрыва.</p>
      <h3>${T('halflife_dist', 'Полураспад t½ — это гистограмма, а не точка')}</h3>
      <span class="formula">t½ = ln(0,5) ÷ ln|1 + b|,   0 &lt; |1 + b| &lt; 1<small>Это срок уменьшения амплитуды вдвое без новых шоков; при отрицательном 1 + b знак чередуется. При 1 + b = 0 отклонение исчезает за следующий шаг (предельное значение t½ равно 0); при |1 + b| ≥ 1 амплитуда не затухает. При малом отрицательном b приближённо t½ ≈ 0,693 ÷ |b|: для b = −0,10 это около 6,9 дня.</small></span>
      <p>Средний полураспад «8 дней» может скрывать, что полгода пара сходилась за 4 дня, а другие полгода зависала на 45 дней. Поэтому полезно смотреть на разброс полупериодов по разным кускам истории.</p>
      <p>Многогоризонтные квантильные границы (их позже разбирает глава <a href="#horizons/4" style="color:var(--accent)">«Горизонты»</a>) измеряют редкость движения, а не здоровье связи. Даже экстремальная точка не заменяет DF/KPSS, CUSUM и другие проверки структурного риска.</p>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>Испытайте четыре разных ряда на матрице DF + KPSS</h4>
          <div class="btns" id="b3" style="margin:0 0 10px"></div>
          <div id="c3"></div>
          <div id="k3" style="margin-top:10px"></div>
          <table class="t" id="mat3" style="margin-top:10px"></table>
        </div>
        <div class="viz">
          <h4>Гистограмма периода полураспада t½ по скользящим отрезкам истории</h4>
          <div id="hist3"></div>
        </div>`;

      const bEl = el.querySelector('#b3');
      bEl.innerHTML = CASES3.map((c, i) => '<button class="b" data-i="' + i + '">' + c.name + '</button>').join('');
      bEl.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) { s3.idx = +b.dataset.i; draw3(); } });

      let curSer = [];
      const c3 = A.mkChart(el.querySelector('#c3'), 170, {
        tip: (i) => '<b>День ' + (i + 1) + '</b><br>значение ряда: <b>' + f(curSer[i]) + '</b>'
      });

      function makeSeries3(kind) {
        const dg = E.genDiag({ seed: 13, n: kind === 'slow' ? 55 : 220, ouRho: kind === 'ou' ? 0.55 : kind === 'slow' ? 0.90 : 0.55, ouSd: 1.6, xNoise: 0.02 });
        const base = dg.a.map((v, i) => v - 12 - dg.trueBeta[i] * dg.b[i]);
        if (kind === 'ou' || kind === 'slow') return base;
        if (kind === 'step') return base.map((v, i) => v + (i >= 110 ? 7.5 : 0));
        const out = [];
        let acc = 0;
        for (let i = 0; i < base.length; i++) { acc += base[i] * 0.45; out.push(acc); }
        return out;
      }

      function draw3() {
        bEl.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === s3.idx));
        curSer = makeSeries3(CASES3[s3.idx].kind);
        const sm = E.stationarityMatrix(curSer);
        const hl = E.halfLifeDist(curSer, Math.min(40, Math.floor(curSer.length * 0.6)), 8);

        c3.render({
          n: curSer.length,
          hlines: [{ y: 0, color: '#ffffff26', dash: [3, 3] }],
          series: [{ data: curSer, color: sm.verdict === 'confirmed' ? ME : sm.verdict === 'random_walk' ? BAD : GOLD, width: 1.8 }]
        });

        el.querySelector('#k3').innerHTML =
          '<div class="kpis">' +
            '<div class="kpi"><div class="v" style="color:' + (sm.adfPass ? ME : BAD) + '">' + f(sm.adfTau) + '</div><div class="l">DF без лагов, t_DF (порог ' + f(sm.adfCrit) + ')</div><div class="e">' + (sm.adfPass === null ? 'не оценено' : sm.adfPass ? 'отверг блуждание' : 'не отверг блуждание') + '</div></div>' +
            '<div class="kpi"><div class="v" style="color:' + (sm.kpssPass ? ME : BAD) + '">' + f(sm.kpssStat, 3) + '</div><div class="l">KPSS (порог 0,463)</div><div class="e">' + (sm.kpssPass === null ? 'не оценено' : sm.kpssPass ? 'уровень стабилен' : 'похоже на дрейф уровня') + '</div></div>' +
            '<div class="kpi"><div class="v" style="color:' + (sm.hurst < 0.46 ? ME : BAD) + '">' + f(sm.hurst, 2) + '</div><div class="l">Показатель Хёрста H</div><div class="e">' + (sm.hurst < 0.46 ? 'возвратный (&lt; 0,5)' : 'блуждание / тренд') + '</div></div>' +
          '</div>';

        const stabilityNote = sm.ar1Stable === false ? '<div class="note warn" data-ar1-warning>Оценка AR(1): |1 + b| ≥ 1. Амплитуда не затухает; пробой порога DF сам по себе не подтверждает стационарность.</div>' : '';
        const cell = (vKey, title, desc) => '<td style="' + (sm.verdict === vKey ? 'background:var(--panel-2);outline:2px solid ' + (vKey === 'confirmed' ? ME : vKey === 'random_walk' ? BAD : GOLD) : 'opacity:0.65') + '"><b>' + title + '</b><br><span style="font-size:13px;color:var(--muted)">' + desc + '</span></td>';
        el.querySelector('[data-ar1-warning]')?.remove();
        el.querySelector('#mat3').insertAdjacentHTML('beforebegin', stabilityNote);
        el.querySelector('#mat3').innerHTML =
          '<tr><th>Матрица решений</th><th>KPSS ≤ 0,463 (уровень ровный)</th><th>KPSS &gt; 0,463 (уровень уплывает)</th></tr>' +
          '<tr><td><b>t_DF ≤ порога</b><br><span style="font-size:13px;color:var(--muted)">порог DF пройден</span></td>' +
            cell('confirmed', '✓ Оба теста согласны со стационарностью', 'Основание проверять дальше, а не разрешение торговать.') +
            cell('structural_break', '⚠ Тесты расходятся', 'Одна из возможных причин — сдвиг уровня.') + '</tr>' +
          '<tr><td><b>t_DF &gt; порога</b><br><span style="font-size:13px;color:var(--muted)">нет сил отвергнуть RW</span></td>' +
            cell('low_power', '◔ Мало данных / медленный возврат', 'KPSS спокоен, но выборка слишком коротка для ADF') +
            cell('random_walk', '✗ Возврат не виден', 'Совместимо с блужданием или трендом; для учебного правила вход закрыт.') + '</tr>';

        const bins = [
          { lbl: '0–5 дн.', lo: 0, hi: 5 },
          { lbl: '5–12 дн.', lo: 5, hi: 12 },
          { lbl: '12–25 дн.', lo: 12, hi: 25 },
          { lbl: '25–59 дн.', lo: 25, hi: 59.5 },
          { lbl: '≥ 60 / нет оценки', lo: 59.5, hi: 999 }
        ];
        const counts = bins.map((b) => hl.values.filter((v) => v >= b.lo && v < b.hi).length);
        const mxCnt = Math.max(1, ...counts);
        el.querySelector('#hist3').innerHTML =
          '<p class="cap">Медиана t½: <b>' + f(hl.median, 1) + ' дн.</b> · Межквартильный размах (25%–75%): <b>' + f(hl.p25, 1) + ' … ' + f(hl.p75, 1) + ' дн.</b> · Отрезков без затухания или без оценки: <b>' + Math.round(hl.brokenShare * 100) + '%</b></p>' +
          bins.map((b, idx) => {
            const pct = Math.round((counts[idx] / mxCnt) * 100);
            const barCol = idx <= 1 ? ME : idx <= 3 ? GOLD : BAD;
            return '<div style="display:grid;grid-template-columns:150px 1fr 56px;gap:10px;align-items:center;margin:5px 0">' +
              '<span style="font-size:14px">' + b.lbl + '</span>' +
              '<div style="background:var(--surface-inset);border-radius:5px;height:14px;overflow:hidden"><div style="width:' + pct + '%;height:100%;background:' + barCol + '"></div></div>' +
              '<span style="font-size:14px;text-align:right">' + counts[idx] + ' ок.</span></div>';
          }).join('');
      }
      draw3();
    }
  });

  /* ---------- 4. Детектор CUSUM, индикатор здоровья связи и оптимизация ERT с защитой σ_min ---------- */
  const s4 = { breakDrift: 0.65, noiseMix: 1.0 };

  Z.push({
    id: 'cusum-ert',
    title: 'Детектор разрыва CUSUM, флаг разрыва связи и время возврата ERT',
    lead: 'Даже образцовая пара однажды ломается из-за корпоративных новостей, санкций или смены тарифов. Как заметить обрыв раньше стоп-лосса и как выбирать самый быстрый спред, не скатываясь в неторгуемый микрошум?',
    text: () => `
      <h3>${T('cusum_break', 'Детектор CUSUM')} и ${T('health_badge', 'индикатор «здоровья связи»')}</h3>
      <p>Одиночная ошибка в <code>+1,5σ</code> никого не пугает — это обычный рабочий шум. Но если фильтр Калмана ошибается <i>в одну и ту же сторону восемь вечеров подряд</i>, накопленная сумма <code>CUSUM</code> стремительно пробивает тревожный порог.</p>
      <p>Вместе с DF, <code>KPSS</code> и Хёрстом он образует учебный светофор: <span class="pill ok">условия выполнены</span> → <span class="pill time">предупреждение</span> → <span class="pill stop">тревога</span>. При тревоге новые входы запрещены, открытая позиция закрывается, не дожидаясь дальнего стопа. Это решение учебного правила, не доказательство разрыва связи.</p>
      <p>Если оценка <code>|1 + b| ≥ 1</code>, модельная амплитуда не затухает: включается тревога, даже если статистика DF прошла порог. Это консервативное правило может ошибаться из-за шума оценки, особенно у границы. До первых 35 инноваций после начальных 15 баров, датчик предупреждает и сам по себе сделки не блокирует. Если оценка недоступна, это тоже как минимум предупреждение; другие датчики могут включить тревогу.</p>
      <h3>${T('ert_metric', 'Эмпирическое время возврата (ERT)')} и ловушка микрошума</h3>
      <p><b>ERT</b> считает прямо по графику: сколько в среднем баров проходит между сменами стороны относительно медианы. Смена стороны — это переход из «строго выше» в «строго ниже» или обратно; касание медианы и задержка на ней сторону не меняют. Если смен меньше двух, значение не оценено. ERT описывает прошлый ряд: это не прогноз времени возврата из текущей точки и не тест коинтеграции. Минимизируя <code>ERT</code>, обязательно ставят нижний барьер на разброс <code>σ ≥ σ_min</code>: иначе оптимизатор выберет вырожденную комбинацию с крошечной амплитудой, где комиссии вдесятеро больше самого движения.</p>
      <h3>Скользящий ERT(t): подсказка, сколько ещё ждать</h3>
      <p>Тот же ERT можно считать не по всей истории, а по последним W барам: <code>ERT(t)</code>. Пример на окне из 8 баров: спред менял сторону на барах 2, 4, 5 и 8 → промежутки 2, 1, 3 → ERT(t) = 6 ÷ 3 = 2 бара. Если в последние месяцы спред возвращается медленнее, то и текущий ${T('episode', 'эпизод')} отклонения, скорее всего, продлится дольше. Это грубый предиктор оставшейся длительности, а не прогноз: он отстаёт на половину окна и шумит.</p>
      <div class="note"><b>Что это значит для сделки.</b> Медленный ERT(t) на входе — повод заложить больший запас по времени (или меньший лот), а не отказ от сделки. Точнее это делает hazard по признакам из <a href="#move/5" style="color:var(--accent)">«Движения и времени»</a>.</div>`,
    mount(el) {
      el.innerHTML = `
        <div class="viz">
          <h4>На 135-м дне связь рвётся: как быстро сработает счётчик CUSUM?</h4>
          <div id="sl4a"></div>
          <div class="legend" style="margin-top:6px">
            <span><i style="background:${ME}"></i>накопленный счётчик CUSUM</span>
            <span><i style="background:${GOLD}"></i>порог внимания (4,0)</span>
            <span><i style="background:${BAD}"></i>порог разрыва связи (6,5)</span>
          </div>
          <div id="c4"></div>
          <p id="msg4" class="cap" style="margin-top:8px"></p>
        </div>
        <div class="viz">
          <h4>Оптимизация ERT: почему без фильтра σ ≥ σ_min побеждает бесполезный микрошум</h4>
          <div id="sl4b"></div>
          <table class="t" id="tab4" style="margin-top:8px"></table>
        </div>
        <div class="viz">
          <h4>Скользящий ERT(t) как подсказка об оставшейся длительности эпизода</h4>
          <div id="sl4c"></div>
          <div class="legend"><span><i style="background:${PRE}"></i>спред (быстрые и медленные периоды по 300 баров)</span><span><i style="background:${GOLD}"></i>ERT(t) по последним W барам</span></div>
          <div id="c4s"></div>
          <div id="c4e"></div>
          <table class="t" id="tab4c" style="margin-top:8px"></table>
          <p id="msg4c" class="cap" style="margin-top:8px"></p>
        </div>`;

      HV.slider(el.querySelector('#sl4a'), {
        label: 'Сила тихого расползания пары после 135-го дня', min: 0.15, max: 1.10, step: 0.05, value: s4.breakDrift,
        fmt: (v) => '+' + f(v, 2) + ' п./день',
        onInput: (v) => { s4.breakDrift = v; draw4(); }
      });
      HV.slider(el.querySelector('#sl4b'), {
        label: 'Порог минимального торгового разброса σ_min (во сколько раз шире комиссии)', min: 0.4, max: 2.2, step: 0.2, value: s4.noiseMix,
        fmt: (v) => f(v, 1) + ' п.',
        onInput: (v) => { s4.noiseMix = v; drawErt4(); }
      });

      let csArr = [];
      const c4 = A.mkChart(el.querySelector('#c4'), 180, {
        tip: (i) => '<b>День ' + (i + 1) + '</b><br>счётчик CUSUM: <b style="color:' + (csArr[i] >= 6.5 ? BAD : csArr[i] >= 4 ? GOLD : ME) + '">' + f(csArr[i]) + '</b>'
      });

      function draw4() {
        const dg = E.genDiag({ seed: 7, n: 260, beta0: 1.2, beta1: 1.2, ouRho: 0.58, ouSd: 1.8, breakAt: 135, breakDrift: s4.breakDrift });
        const bt = E.backtestDiag(dg, { diagMode: 'kalman_health' });
        csArr = bt.cusum.score;
        let alarmDay = -1;
        for (let t = 135; t < dg.a.length; t++) if (csArr[t] >= 6.5) { alarmDay = t; break; }

        c4.render({
          n: csArr.length,
          spans: [{ i0: 135, i1: 259, color: '#ff6b6b18' }],
          hlines: [
            { y: 4.0, color: GOLD, dash: [4, 4] },
            { y: 6.5, color: BAD, dash: [5, 3] }
          ],
          series: [{ data: csArr, color: ME, width: 2.0 }]
        });
        el.querySelector('#msg4').innerHTML = alarmDay > 0
          ? 'Поломка началась на <b>136-м дне</b>, и уже на <b>' + (alarmDay + 1) + '-м дне</b> (через <b>' + (alarmDay - 135) + ' дн.</b>) CUSUM пробил красную линию 6,5. Решение об ограничении входов зависит также от других датчиков.'
          : 'При слабом дрейфе счётчик поднимается плавно и держит жёлтый режим повышенного внимания.';
      }

      const dgErt = E.genDiag({ seed: 11, n: 200, beta0: 1.25, beta1: 1.25, ouRho: 0.55, ouSd: 1.9, xNoise: 0.1 });
      const baseClean = dgErt.a.map((v, i) => v - 12 - 1.25 * dgErt.b[i]);
      const microNoise = baseClean.map((v, i) => (i % 2 === 0 ? 0.18 : -0.18) + v * 0.05);
      const slowDrift = dgErt.a.map((v, i) => v - 12 - 0.90 * dgErt.b[i]);

      function drawErt4() {
        const cands = [
          { name: 'Вырожденный микрошум (дёргается каждый тик)', ser: microNoise },
          { name: 'Правильно сбалансированный спред (β̂ = 1,25)', ser: baseClean },
          { name: 'Недохеджированный спред (β̂ = 0,90)', ser: slowDrift }
        ];
        const rows = cands.map((c) => Object.assign({ name: c.name }, E.calcERT(c.ser, { sigmaMin: s4.noiseMix })));
        let bestIdx = -1, bestErt = Infinity;
        rows.forEach((r, idx) => { if (r.valid && r.ert !== null && r.ert < bestErt) { bestErt = r.ert; bestIdx = idx; } });

        el.querySelector('#tab4').innerHTML =
          '<tr><th>Вариант построения спреда</th><th>ERT (интервал между сменами стороны)</th><th>Разброс σ</th><th>Проходит фильтр σ ≥ ' + f(s4.noiseMix, 1) + ' п.?</th></tr>' +
          rows.map((r, idx) => '<tr' + (idx === bestIdx ? ' class="sel"' : '') + '>' +
            '<td>' + (idx === bestIdx ? '<b>★ ' + r.name + '</b>' : r.name) + '</td>' +
            '<td><b>' + (r.ert === null ? 'не оценено' : f(r.ert, 1) + ' дн.') + '</b> (смен стороны: ' + r.crossings + ')</td>' +
            '<td>' + f(r.sigma) + ' п.</td>' +
            '<td>' + (r.valid ? '<span class="pill ok">Да — торгуемо</span>' : '<span class="pill stop">Отсев: съедят комиссии.</span>') + '</td></tr>'
          ).join('');
      }
      /* ERT(t) (#85): синтетика с чередованием быстрых (φ = 0,70) и медленных (φ = 0,95) периодов.
         Шум нормирован, поэтому разброс одинаков — различается только скорость возврата. */
      const ertSer = (() => {
        const r = E.mulberry32(3);
        let spare = null;
        const g = () => { if (spare !== null) { const v = spare; spare = null; return v; } let u = 0; while (u === 0) u = r(); const v = r(); const m = Math.sqrt(-2 * Math.log(u)); spare = m * Math.sin(2 * Math.PI * v); return m * Math.cos(2 * Math.PI * v); };
        const out = [];
        let x = 0;
        for (let t = 0; t < 1800; t++) { const phi = Math.floor(t / 300) % 2 ? 0.95 : 0.70; x = phi * x + Math.sqrt(1 - phi * phi) * g(); out.push(Math.round(x * 100) / 100); }
        return out;
      })();
      const ertEps = E.eventEpisodes(ertSer, { k: 1.8, exitZ: 0.3, maxHold: 40, window: 30 });
      let ertWin = 90;
      HV.slider(el.querySelector('#sl4c'), {
        label: 'Окно ERT(t), баров', min: 30, max: 150, step: 10, value: ertWin,
        fmt: (v) => v + ' бар. (запаздывание ≈ ' + Math.round(v / 2) + ')',
        onInput: (v) => { ertWin = v; drawRoll4(); }
      });
      const c4s = A.mkChart(el.querySelector('#c4s'), 140, {});
      const c4e = A.mkChart(el.querySelector('#c4e'), 110, {});
      function drawRoll4() {
        const er = E.rollingERT(ertSer, ertWin);
        const spans = [];
        for (let k = 300; k < ertSer.length; k += 600) spans.push({ i0: k, i1: Math.min(ertSer.length - 1, k + 299), color: '#ffd16614' });
        c4s.render({ n: ertSer.length, spans, series: [{ data: ertSer, color: PRE, width: 1.1 }] });
        c4e.render({ n: ertSer.length, spans, yMin: 0, series: [{ data: er, color: GOLD, width: 1.8 }] });
        // эпизоды делим на трети по ERT(t) на баре старта — известному в момент входа
        const eps = ertEps.filter((e) => er[e.start] !== null);
        const vals = eps.map((e) => er[e.start]).sort((a, b) => a - b);
        const q1 = vals[Math.floor(vals.length / 3)], q2 = vals[Math.floor(2 * vals.length / 3)];
        const groups = [
          ['Быстрая треть: ERT(t) < ' + f(q1, 1), eps.filter((e) => er[e.start] < q1)],
          ['Средняя треть', eps.filter((e) => er[e.start] >= q1 && er[e.start] < q2)],
          ['Медленная треть: ERT(t) ≥ ' + f(q2, 1), eps.filter((e) => er[e.start] >= q2)]
        ].map((g) => ({ name: g[0], n: g[1].length, km: E.empiricalHazard(g[1], 40) }));
        el.querySelector('#tab4c').innerHTML = '<tr><th>ERT(t) на старте эпизода</th><th>Эпизодов</th><th>Медиана длительности</th><th>P(конец ≤ 5 бар.)</th></tr>' +
          groups.map((g) => '<tr><td>' + g.name + '</td><td>' + g.n + '</td><td><b>' + (g.km.median ? g.km.median + ' бар.' : '> 40') + '</b></td><td>' + pct(g.km.probWithin(5), 0) + '</td></tr>').join('');
        const fast = groups[0].km, slow = groups[2].km;
        el.querySelector('#msg4c').innerHTML = 'Эпизоды, начавшиеся при медленном ERT(t), заканчиваются за 5 баров в ' + pct(slow.probWithin(5), 0) + ' случаев против ' + pct(fast.probWithin(5), 0) + ' при быстром. ' +
          'Связь есть, но грубая: на других синтетических рядах средняя треть не всегда лежит между крайними, а короткое окно чаще ошибается на стыках периодов. <b>Чего это не доказывает:</b> на реальной паре скорость возврата может меняться резко, и ERT(t) узнает об этом с опозданием в половину окна.';
      }
      draw4();
      drawErt4();
      drawRoll4();
    }
  });
})();
