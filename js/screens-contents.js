/* Часть 0: сквозное оглавление (#94). Строится из STRATEGY_TIERS и STRATEGIES, поэтому всегда совпадает с меню. */
(function () {
  'use strict';

  window.INSCREENS.push({
    id: 'contents',
    title: 'Оглавление: части и главы по порядку',
    lead: 'Книга идёт вдоль жизни идеи: от одного контракта и денег к стратегии, проверке и системе. Читайте подряд или переходите сразу к нужной главе.',
    full: true,
    mount(el) {
      const tiers = window.STRATEGY_TIERS || [];
      const chapters = window.STRATEGIES || [];
      const part = (t) => {
        const items = chapters.filter((c) => c.tier === t.id && c.ready);
        if (!items.length) return '';
        return '<div class="card" style="margin-bottom:14px"><h4>' + t.title + ' <span class="tag">' + t.level + '</span></h4><ol style="margin:8px 0 0;padding-left:22px">' +
          items.map((c) => '<li style="margin-bottom:5px"><a href="#' + c.id + '" style="color:var(--accent)">' + c.name + '</a></li>').join('') + '</ol></div>';
      };
      const intro = chapters.find((c) => c.id === 'intro');
      el.innerHTML = '<div class="viz" style="max-width:760px">' +
        '<p style="margin:0 0 16px">«Ядро» — то, без чего дальше не понять; «углубление» и «факультатив» можно пропустить и вернуться позже: ядро на них не опирается.</p>' +
        tiers.map((t) => (t.id === 0 && intro ? '' : part(t))).join('') + '</div>';
    }
  });
})();
