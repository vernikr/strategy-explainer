# Протокол проверки на учебных данных (#107)

Все сравнения в учебнике («Проверка на учебных данных») идут по одному протоколу. Эта страница нужна, чтобы повторить генератор вне приложения и проверить числа независимо.

## Что это и чем не является

- Данные синтетические; реальных рядов в проверке нет. Реальные случаи вынесены в отдельные главы.
- Зёрна (seed) одного генератора не независимы. Интервалы показывают разброс между сериями генератора, а не неопределённость будущего рынка.
- У каждого сравнения есть базовая линия: обычный z-score по скользящему окну с теми же издержками и тем же исполнением. Новый метод считается полезным, если выигрывает у неё с 95 %-интервалом парной разницы, не включающим 0.
- В каждом сравнении есть сценарий «не в духе метода»: возврата к среднему нет, метод выигрывать не должен.

## Исполнение: где есть задержка, а где нет

| Проверка | Функция в `js/engine.js` | Исполнение |
|---|---|---|
| Z-score, EWMA, робастный z | `backtest` | следующий бар |
| Хедж, коинтеграция | `backtestHedge`, `backtestCoint` | следующий бар |
| Календарь, приёмы, FX, корзина | `backtestCalendar`, `backtestTactics`, `backtestFx`, `backtestBasket` | следующий бар |
| Горизонты, «Движение и время» | `backtestHorizonSignals`, `backtestMoveApproaches` | не раньше следующего бара |
| Валидация | `quickSpreadRun` | следующий бар |
| MOEX, «Калман и связь», «Полосы», режимы, ML | `backtestMoex`, `backtestDiag`, `backtestBands`, `backtestRegimeCopula`, `backtestMlApproaches` | **тот же бар** (идеализация) |
| Книга позиций | `backtestBookApproaches` | дневной результат пар задан моделью, сделки не исполняются |

Итоги проверок с исполнением на том же баре оптимистичнее и с остальными напрямую не сравнимы.

В `backtestDiag` режиме `kalman_health` проверка AR(1) инноваций стартует не раньше 51-го бара и окончания прогрева окна W (при W ≤ 51 — 35 последних инноваций после начальных 15 баров), затем окно растёт до 70. При оценке `|1 + b| ≥ 1` включается `broken`: входы запрещены, открытая позиция закрывается по цене того же бара; это консервативное учебное правило и может ошибаться из-за шума оценки. Во время прогрева и при недоступной оценке индикатор как минимум предупреждает (`warn` сам по себе вход не блокирует); известный неустойчивый коэффициент или другие датчики могут включить `broken`. Аргумент `delay` в этой модели не задаёт задержку исполнения.

В `backtestCoint` предварительный и скользящий фильтры требуют одновременно прохождения порога статистики и оценки `|1 + b| < 1` для AR(1) остатка. Положительный результат — учебное условие, не гарантия устойчивой связи. Ненулевой `maxHalfLife` дополнительно ограничивает период уменьшения амплитуды; при отрицательном `1 + b` знак отклонения меняется. Закрытие уже открытой позиции фильтром не блокируется. Аналогичная проверка коэффициента применяется в фильтруемом режиме корзины `ols_coint`.

## Статистика

Для каждого подхода и сценария: среднее по сериям, SD между сериями, 95 %-интервал среднего (t-распределение, n − 1 степеней свободы), минимум и максимум, число серий в плюсе. Для сравнения с базой — парная разница по одним и тем же зёрнам: среднее, 95 %-интервал, число серий, где метод лучше базы. Реализация: `js/experiments.js`.

## Генератор по умолчанию

`Engine.generate({ seed, n: 320, base: 1000, level: 60, reversion: 0.12, noise: 2.2, walkStep: 4, breakAt: null, breakDrift: 0.6 })`:

1. `u = mulberry32(seed)`; нормальные числа — Бокс — Мюллер, из каждой пары используются оба значения (второе откладывается).
2. `walk[t] = walk[t-1] + walkStep · ε₁`, старт `walk = base`.
3. `dev[t] = dev[t-1] − reversion · dev[t-1] + noise · ε₂`, старт `dev = 0`.
4. `drift[t] = breakDrift · (t − breakAt)` при `t ≥ breakAt`, иначе 0.
5. `B[t] = round₂(walk[t])`, `A[t] = round₂(walk[t] + level + dev[t] + drift[t])`, `spread[t] = round₂(A[t] − B[t])`.

Сценарий «не в духе метода» — тот же генератор с `reversion = 0`: отклонение становится случайным блужданием.

## Код на Python

```python
import math

M32 = 0xFFFFFFFF
def imul(a, b): return (a * b) & M32

def mulberry32(seed):
    a = seed & M32
    def rnd():
        nonlocal a
        a = (a + 0x6D2B79F5) & M32
        t = a
        t = imul(t ^ (t >> 15), t | 1)
        t ^= (t + imul(t ^ (t >> 7), t | 61)) & M32
        return ((t ^ (t >> 14)) & M32) / 4294967296
    return rnd

def make_gauss(rnd):
    spare = [None]
    def g():
        if spare[0] is not None:
            s, spare[0] = spare[0], None
            return s
        u = 0.0
        while u == 0.0: u = rnd()
        v = rnd()
        r = math.sqrt(-2 * math.log(u))
        spare[0] = r * math.sin(2 * math.pi * v)
        return r * math.cos(2 * math.pi * v)
    return g

def round2(x): return math.floor(x * 100 + 0.5) / 100   # как Math.round в JavaScript

def generate(seed, n=320, base=1000, level=60, reversion=0.12, noise=2.2, walk_step=4,
             break_at=None, break_drift=0.6):
    gauss = make_gauss(mulberry32(seed))
    walk, dev, spread = base, 0.0, []
    for t in range(n):
        walk += walk_step * gauss()
        dev += -reversion * dev + noise * gauss()
        drift = break_drift * (t - break_at) if break_at is not None and t >= break_at else 0
        pb = round2(walk)
        pa = round2(walk + level + dev + drift)
        spread.append(round2(pa - pb))
    return spread

print(generate(1)[:5])                    # базовый сценарий
print(generate(1, reversion=0)[:5])       # «не в духе метода»
```

Первые пять значений набора 1 записаны в `test/engine.test.js` (раздел «Протокол проверки») и сверяются с ядром на каждом запуске.

## Генераторы отдельных глав

Код на Python выше повторяет только базовый генератор. Остальные ряды строят функции `js/engine.js`; получить их вне приложения можно в Node.js без зависимостей, из корня репозитория:

```sh
node -e "const E=require('./js/engine.js'); console.log(JSON.stringify(E.genCalScenario(7, E.CAL_SCENARIOS[0])))"
node -e "const E=require('./js/engine.js'); console.log(JSON.stringify(E.genMoexScenario(7, E.MOEX_SCENARIOS[0])))"
```

По тому же образцу работают `genCoint`, `genFxScenario`, `genBasketScenario`, `genDiagScenario`, `genBandScenario`, `genRegimeScenario`, `genMlScenario`, `genHorizonScenario`, `genBookUniverse`, `genValidScenario`: списки сценариев экспортируются рядом, `*_SCENARIOS`. Пятые сценарии «не в духе метода», добавленные на экранах, задаются теми же функциями с параметрами из блока `VSC` / `NOREV` соответствующего файла `js/screens-*.js`.
