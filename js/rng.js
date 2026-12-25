// Случайность от сида: один и тот же сид и день всегда дают одни и те же события.
// Это нужно для переигровки дня - иначе сравнивать исходы нечестно.
(function (root) {
  'use strict';

  function hashSeed() {
    var s = Array.prototype.join.call(arguments, ':');
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // mulberry32
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeRng() {
    var next = mulberry32(hashSeed.apply(null, arguments));
    return {
      next: next,
      int: function (min, max) {
        return min + Math.floor(next() * (max - min + 1));
      },
      chance: function (p) {
        return next() < p;
      },
      pick: function (arr) {
        return arr[Math.floor(next() * arr.length)];
      },
      // items - массив, weightOf(item) - вес, нули пропускаются
      weighted: function (items, weightOf) {
        var total = 0;
        var weights = items.map(function (it) {
          var w = Math.max(0, weightOf(it) || 0);
          total += w;
          return w;
        });
        if (total <= 0) return null;
        var roll = next() * total;
        for (var i = 0; i < items.length; i++) {
          roll -= weights[i];
          if (roll < 0) return items[i];
        }
        return items[items.length - 1];
      }
    };
  }

  function randomSeed() {
    return Math.floor(Math.random() * 1e9).toString(36);
  }

  var api = { hashSeed: hashSeed, makeRng: makeRng, randomSeed: randomSeed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Rng = api;
})(this);
