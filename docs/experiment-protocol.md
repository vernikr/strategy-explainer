# Протокол проверки на учебных данных (#107)

Все сравнения в учебнике («Проверка на учебных данных») идут по одному протоколу. Эта страница нужна, чтобы повторить генератор вне приложения и проверить числа независимо.

## Что это и чем не является

- Данные синтетические; реальных рядов в проверке нет. Реальные случаи вынесены в отдельные главы.
- Зёрна (seed) одного генератора не независимы. Интервалы показывают разброс между сериями генератора, а не неопределённость будущего рынка.
- У каждого сравнения есть базовая линия: обычный z-score по скользящему окну с теми же издержками и исполнением по следующему бару (delay = 1). Новый метод считается полезным, если выигрывает у неё с 95 %-интервалом парной разницы, не включающим 0.
- В каждом сравнении есть сценарий «не в духе метода»: возврата к среднему нет, метод выигрывать не должен.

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
