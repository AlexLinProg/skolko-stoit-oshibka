(function () {
  'use strict';

  var Engine = window.Engine;
  var UI = window.UI;
  var state = null;

  function start() {
    state = Engine.newGame({ seed: window.Rng.randomSeed() });
    UI.showScreen('screen-game');
    step();
  }

  // следующая часть дня: событие или тишина
  function step() {
    if (state.day > Engine.DAYS) {
      UI.$('card').textContent = 'Тридцать дней позади. Ты продержался.';
      return;
    }
    UI.renderStats(state);
    var ev = Engine.enterSlot(state);
    if (!ev) {
      next();
      return;
    }
    UI.renderEvent(state, ev, function (choiceId) {
      var result = Engine.choose(state, choiceId);
      UI.renderStats(state);
      UI.renderResult(state, result, next);
    });
  }

  function next() {
    var summary = Engine.nextSlot(state);
    if (summary) {
      UI.renderStats(state);
      UI.renderSummary(state, summary, step);
      return;
    }
    step();
  }

  UI.$('btn-start').addEventListener('click', start);
})();
