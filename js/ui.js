// Отрисовка. Только DOM, правила игры - в engine.js
(function (root) {
  'use strict';

  var STAT_NAMES = {
    money: 'Деньги',
    energy: 'Сон',
    trust: 'Доверие',
    clients: 'Клиенты',
    debt: 'Надёжность'
  };

  function $(id) { return document.getElementById(id); }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function money(n) {
    var sign = n < 0 ? '-' : '';
    return sign + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₽';
  }

  function fill(text, state) {
    return String(text).replace(/\{name\}/g, state.name);
  }

  function showScreen(id) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].classList.add('hidden');
    $(id).classList.remove('hidden');
  }

  function bar(value) {
    var wrap = el('div', 'bar');
    var inner = el('div', 'bar-fill');
    inner.style.width = value + '%';
    if (value < 25) wrap.classList.add('low');
    wrap.appendChild(inner);
    return wrap;
  }

  function renderStats(state) {
    var box = $('stats');
    box.innerHTML = '';
    var items = [
      ['money', money(state.money)],
      ['energy', state.energy],
      ['trust', state.trust],
      ['clients', state.clients],
      ['debt', 100 - state.debt]
    ];
    items.forEach(function (it) {
      var key = it[0];
      var stat = el('div', 'stat');
      stat.appendChild(el('div', 'stat-name', STAT_NAMES[key]));
      stat.appendChild(el('div', 'stat-value', String(it[1])));
      if (key === 'energy' || key === 'trust' || key === 'debt') stat.appendChild(bar(it[1]));
      box.appendChild(stat);
    });
    $('day-label').textContent = 'День ' + state.day + ' из ' + root.Engine.DAYS;
    $('slot-label').textContent = root.Engine.SLOT_NAMES[root.Engine.slotName(state)];
  }

  function deltaText(delta) {
    var parts = [];
    Object.keys(delta || {}).forEach(function (key) {
      var v = delta[key];
      if (!v) return;
      if (key === 'debt') v = -v;  // показываем надёжность, а не техдолг
      var sign = v > 0 ? '+' : '';
      parts.push(STAT_NAMES[key] + ' ' + (key === 'money' ? sign + money(v) : sign + v));
    });
    return parts.join(', ');
  }

  function renderEvent(state, ev, onChoose) {
    var card = $('card');
    card.innerHTML = '';
    card.appendChild(el('h2', null, ev.title));
    card.appendChild(el('p', null, fill(ev.text, state)));
    var list = el('div', 'choices');
    ev.choices.forEach(function (c) {
      var btn = el('button', 'btn choice', c.label);
      btn.addEventListener('click', function () { onChoose(c.id); });
      list.appendChild(btn);
    });
    card.appendChild(list);
  }

  function renderResult(state, result, onNext) {
    var card = $('card');
    card.innerHTML = '';
    card.appendChild(el('p', null, fill(result.text, state)));
    var d = deltaText(result.delta);
    if (d) card.appendChild(el('p', 'delta', d));
    var btn = el('button', 'btn primary', 'Дальше');
    btn.addEventListener('click', onNext);
    card.appendChild(btn);
  }

  function fromText(from) {
    return 'день ' + from.day + ', «' + from.title + '»: ' + from.label.toLowerCase();
  }

  // утро, когда аукнулись старые решения
  function renderNews(state, news, onNext) {
    var card = $('card');
    card.innerHTML = '';
    card.appendChild(el('h2', null, 'Аукнулось'));
    news.forEach(function (n) {
      var item = el('div', 'news');
      item.appendChild(el('p', null, fill(n.text, state)));
      var d = deltaText(n.delta);
      if (d) item.appendChild(el('p', 'delta', d));
      if (n.from) item.appendChild(el('p', 'from', 'Из-за решения: ' + fromText(n.from)));
      card.appendChild(item);
    });
    var btn = el('button', 'btn primary', 'Понятно');
    btn.addEventListener('click', onNext);
    card.appendChild(btn);
  }

  function renderSummary(state, summary, onNext) {
    var card = $('card');
    card.innerHTML = '';
    card.appendChild(el('h2', null, 'Итог дня ' + summary.day));
    var ul = el('ul', 'summary');
    summary.lines.forEach(function (line) { ul.appendChild(el('li', null, fill(line, state))); });
    card.appendChild(ul);
    var d = deltaText(summary.delta);
    if (d) card.appendChild(el('p', 'delta', 'За ночь и день: ' + d));
    var btn = el('button', 'btn primary', 'Следующий день');
    btn.addEventListener('click', onNext);
    card.appendChild(btn);
  }

  root.UI = {
    renderSummary: renderSummary,
    renderNews: renderNews,
    fromText: fromText,
    $: $,
    el: el,
    money: money,
    fill: fill,
    showScreen: showScreen,
    renderStats: renderStats,
    deltaText: deltaText,
    renderEvent: renderEvent,
    renderResult: renderResult
  };
})(this);
