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
    if (state.over) {
      showEnd();
      return;
    }
    if (state.slot === 0 && state.started !== state.day) {
      var news = Engine.startDay(state);
      UI.renderStats(state);
      if (news.length) {
        UI.renderNews(state, news, step);
        return;
      }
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

  function showEnd() {
    var end = Engine.ending(state);
    UI.showScreen('screen-end');
    UI.$('end-title').textContent = end.title;
    UI.$('end-text').textContent = UI.fill(end.text, state);
  }

  UI.$('btn-start').addEventListener('click', start);
  UI.$('btn-again').addEventListener('click', start);
})();
