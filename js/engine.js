// Движок игры: состояние и правила, без DOM.
// Работает и в браузере, и в node (для тестов).
(function (root) {
  'use strict';

  var Rng = typeof require === 'function' ? require('./rng.js') : root.Rng;
  var GameEvents = typeof require === 'function' ? require('./events.js') : root.GameEvents;

  var DAYS = 30;
  var SLOTS = ['morning', 'evening', 'night'];
  var SLOT_NAMES = { morning: 'Утро', evening: 'Вечер', night: 'Ночь' };

  // шанс, что в этой части дня ничего не случится
  var QUIET = { morning: 0.25, evening: 0.3, night: 0.55 };

  // события, которые случаются в конкретный день
  var FIXED = {
    1: { morning: 'launch', night: 'server_down' }
  };

  // границы показателей
  var LIMITS = {
    energy: [0, 100],
    trust: [0, 100],
    debt: [0, 100],
    clients: [0, 999],
    price: [50, 500],
    costs: [0, 99999]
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
      flags: {},
      slot: 0,
      current: null,  // id события в текущей части дня
      quietToday: 0,
      seen: {},       // id события -> день, когда было
      decisions: [],
      pending: [],    // отложенные последствия
      news: [],       // что аукнулось сегодня утром
      from: null,     // какое решение вызвало текущее событие
      over: null
    };
  }

  function slotName(state) {
    return SLOTS[state.slot];
  }

  function eventWeight(ev, state) {
    if (typeof ev.weight === 'function') return ev.weight(state);
    return ev.weight == null ? 1 : ev.weight;
  }

  function canHappen(ev, state, slot) {
    if (ev.fixed || ev.followup) return false;
    var slots = Array.isArray(ev.slot) ? ev.slot : [ev.slot];
    if (slots.indexOf(slot) < 0) return false;
    if (ev.when && !ev.when(state)) return false;
    var last = state.seen[ev.id];
    if (last != null) {
      if (ev.once) return false;
      var cooldown = ev.cooldown == null ? 4 : ev.cooldown;
      if (state.day - last <= cooldown) return false;
    }
    return true;
  }

  // выбирает событие для текущей части дня, null - тихо
  function enterSlot(state) {
    var slot = slotName(state);
    var rng = Rng.makeRng(state.seed, state.day, slot, 'event');
    var id = null;

    var fixed = FIXED[state.day] && FIXED[state.day][slot];
    var due = takePendingEvent(state, slot);
    if (due) {
      id = due.event;
      state.from = due.from;
    } else if (fixed) {
      id = fixed;
    } else {
      var quiet = QUIET[slot];
      if (slot === 'night') quiet -= state.debt / 200;
      // хотя бы одно событие за день
      var mustHappen = slot === 'night' && state.quietToday >= 2;
      if (mustHappen || !rng.chance(quiet)) {
        var pool = GameEvents.list.filter(function (ev) { return canHappen(ev, state, slot); });
        var ev = rng.weighted(pool, function (e) { return eventWeight(e, state); });
        if (ev) id = ev.id;
      }
    }

    state.current = id;
    if (id) state.seen[id] = state.day;
    else state.quietToday++;
    return id ? GameEvents.byId[id] : null;
  }

  // отложенное событие на сегодня в эту часть дня, если есть
  function takePendingEvent(state, slot) {
    for (var i = 0; i < state.pending.length; i++) {
      var p = state.pending[i];
      if (p.event && p.day <= state.day && (p.slot || 'morning') === slot) {
        state.pending.splice(i, 1);
        return p;
      }
    }
    return null;
  }

  // ставит последствия решения в очередь: [{in: 2, text, fx}] или [{in: 1, event: 'id', slot}]
  function schedule(state, later, from) {
    (later || []).forEach(function (l) {
      state.pending.push({
        day: state.day + (l.in || 1),
        event: l.event || null,
        slot: l.slot || null,
        text: l.text || null,
        fx: l.fx || null,
        hint: l.hint || null,
        from: from
      });
    });
  }

  // в начале дня срабатывают отложенные эффекты; возвращает, что аукнулось
  function startDay(state) {
    var fired = [];
    state.pending = state.pending.filter(function (p) {
      if (p.event || p.day > state.day) return true;
      var delta = applyFx(state, p.fx);
      fired.push({ text: p.text, delta: delta, from: p.from });
      return false;
    });
    state.news = fired;
    state.started = state.day;
    return fired;
  }

  function currentEvent(state) {
    return state.current ? GameEvents.byId[state.current] : null;
  }

  function choose(state, choiceId) {
    var ev = currentEvent(state);
    if (!ev) throw new Error('сейчас нет события');
    var choice = ev.choices.filter(function (c) { return c.id === choiceId; })[0];
    if (!choice) throw new Error('нет варианта ' + choiceId + ' в ' + ev.id);

    var from = { day: state.day, event: ev.id, choice: choice.id, title: ev.title, label: choice.label };
    var delta = applyFx(state, choice.fx);
    var text = choice.result;
    schedule(state, choice.later, from);
    setFlags(state, choice.set);

    if (choice.outcomes) {
      var out = rollOutcome(state, ev, choice);
      text = text ? text + ' ' + out.text : out.text;
      mergeDelta(delta, applyFx(state, out.fx));
      schedule(state, out.later, from);
      setFlags(state, out.set);
    }

    state.decisions.push({ day: state.day, slot: slotName(state), event: ev.id, choice: choice.id });
    state.current = null;
    state.from = null;
    return { text: text, delta: delta };
  }

  function setFlags(state, set) {
    if (set) Object.keys(set).forEach(function (k) { state.flags[k] = set[k]; });
  }

  function mergeDelta(a, b) {
    Object.keys(b).forEach(function (k) { a[k] = (a[k] || 0) + b[k]; });
    return a;
  }

  // первый исход - удачный. Когда не выспался, удача хуже
  function rollOutcome(state, ev, choice) {
    var rng = Rng.makeRng(state.seed, state.day, slotName(state), ev.id, choice.id);
    var outs = choice.outcomes;
    var roll = rng.next();
    for (var i = 0; i < outs.length - 1; i++) {
      var p = typeof outs[i].p === 'function' ? outs[i].p(state) : outs[i].p;
      if (i === 0 && state.energy < 30) p *= 0.7;
      if (roll < p) return outs[i];
      roll -= p;
    }
    return outs[outs.length - 1];
  }

  // что назревает: только то, у чего есть подсказка
  function upcoming(state) {
    return state.pending.filter(function (p) { return p.hint; }).map(function (p) {
      return { hint: p.hint, from: p.from, inDays: p.day - state.day };
    });
  }

  // переход к следующей части дня; после ночи считается итог дня
  function nextSlot(state) {
    state.current = null;
    if (state.slot < SLOTS.length - 1) {
      state.slot++;
      return null;
    }
    return endDay(state);
  }

  function endDay(state) {
    var rng = Rng.makeRng(state.seed, state.day, 'end');
    var summary = { day: state.day, lines: [] };

    var income = state.clients * state.price;
    var before = { money: state.money, energy: state.energy, clients: state.clients, trust: state.trust };
    applyFx(state, { money: income - state.costs });
    summary.lines.push('Подписки принесли ' + income + ' ₽, расходы ' + state.costs + ' ₽');

    // работа выматывает, сон возвращает силы, если ночью не дёргали
    var nightBusy = state.decisions.some(function (d) {
      return d.day === state.day && d.slot === 'night';
    });
    applyFx(state, { energy: nightBusy ? 0 : 12 });
    summary.lines.push(nightBusy ? 'Ночь вышла беспокойной, толком не выспался' : 'Нормально выспался');

    // доверие решает, уходят клиенты или приходят
    if (state.trust < 40 && rng.chance((40 - state.trust) / 40)) {
      applyFx(state, { clients: -1 });
      summary.lines.push('Один салон ушёл: «у вас всё время что-то не так»');
    } else if (state.trust > 65 && rng.chance((state.trust - 65) / 50)) {
      applyFx(state, { clients: 1 });
      summary.lines.push('Новый салон пришёл по совету знакомых');
    }

    // код стареет сам
    applyFx(state, { debt: 1 });

    summary.delta = {
      money: state.money - before.money,
      energy: state.energy - before.energy,
      clients: state.clients - before.clients
    };

    state.over = checkOver(state);
    summary.over = state.over;

    state.day++;
    state.slot = 0;
    state.quietToday = 0;
    if (!state.over && state.day > DAYS) state.over = { reason: 'win', day: DAYS };
    return summary;
  }

  var ENDINGS = {
    win: { title: 'Тридцать дней позади', text: '{name} работает, а ты всё ещё на ногах. Дальше будет проще. Наверное.' },
    money: { title: 'Кончились деньги', text: 'Нечем платить за сервер. {name} пришлось выключить, пока не найдёшь денег.' },
    energy: { title: 'Выгорание', text: 'Ты просто не смог встать с кровати. Сервис без тебя не протянул и недели.' },
    clients: { title: 'Клиентов не осталось', text: 'Последний салон ушёл к конкуренту. Сервис есть, а пользоваться им некому.' }
  };

  // проигрыш проверяется в конце дня
  function checkOver(state) {
    var reason = null;
    if (state.money < 0) reason = 'money';
    else if (state.energy <= 0) reason = 'energy';
    else if (state.clients <= 0 || state.trust <= 0) reason = 'clients';
    return reason ? { reason: reason, day: state.day } : null;
  }

  function ending(state) {
    return state.over ? ENDINGS[state.over.reason] : null;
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
    SLOTS: SLOTS,
    SLOT_NAMES: SLOT_NAMES,
    LIMITS: LIMITS,
    clamp: clamp,
    clone: clone,
    newGame: newGame,
    applyFx: applyFx,
    slotName: slotName,
    enterSlot: enterSlot,
    currentEvent: currentEvent,
    choose: choose,
    nextSlot: nextSlot,
    startDay: startDay,
    upcoming: upcoming,
    ending: ending
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(this);
