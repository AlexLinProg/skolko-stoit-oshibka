// Движок игры: состояние и правила, без DOM.
// Работает и в браузере, и в node (для тестов).
(function (root) {
  'use strict';

  var DAYS = 30;

  // границы показателей
  var LIMITS = {
    energy: [0, 100],
    trust: [0, 100],
    debt: [0, 100],
    clients: [0, 999]
  };

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function newGame(opts) {
    opts = opts || {};
    return {
      seed: String(opts.seed || 'start'),
      name: opts.name || 'Окошко',
      day: 1,
      money: 15000,
      energy: 70,   // сон и силы
      trust: 55,    // доверие клиентов
      clients: 12,
      debt: 20,     // техдолг, чем больше - тем чаще всё падает
      price: 100,   // сколько платит один клиент в день
      costs: 600,   // сервер, смс и прочее в день
      flags: {}
    };
  }

  // fx - {money: -3000, energy: -10, ...}; возвращает реальные изменения после ограничений
  function applyFx(state, fx) {
    var real = {};
    if (!fx) return real;
    Object.keys(fx).forEach(function (key) {
      if (typeof state[key] !== 'number') return;
      var before = state[key];
      var after = before + fx[key];
      if (LIMITS[key]) after = clamp(after, LIMITS[key][0], LIMITS[key][1]);
      state[key] = Math.round(after);
      if (state[key] !== before) real[key] = state[key] - before;
    });
    return real;
  }

  var api = {
    DAYS: DAYS,
    LIMITS: LIMITS,
    clamp: clamp,
    clone: clone,
    newGame: newGame,
    applyFx: applyFx
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(this);
