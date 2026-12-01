// @ts-check
// hk-dishwasher-card.js -- the Dishwasher block (`dishwasher` in hk-grid-catalog.js; docs/phase39/DISHWASHER.md), 2026-11-30.
//
//   hk-grid-dishwasher-card   The house's dishwasher (Accessories -> Dishwasher, else found by itself; hk-dishwasher.js reads it):
//                             drawn large with what it is doing, the time left, when it should be done, Wash and Dry, and on Large
//                             and Extra Large this run's power by phase. S, W, T, L and XL, on square cells and tile cells.
//
// LAUNDRY'S BLOCK, READING THE DISHWASHER: the owner asked for a Dishwasher that works like Laundry, so this is hk-laundry-card.js's
// block with hkDishwasher as its source (`SRC`) -- the same layouts, words in the same places, nothing stretched; Clear on a Done the
// house's server holds; no Pause or Stop (nothing takes a command: its watts only say what it does).
(function () {
  'use strict';
  if (window.hkDishwasherCard) return;                 // double-load guard
  window.hkDishwasherCard = { version: '1.0.0' };

  // LAUNDRY'S BLOCK FIRST: on Mantel both files wait to be used (hk_cards.py), so this asks for it (hkNeed, hk-loader.js); inside Home
  // Assistant every card file is a resource of its own, loaded in any order. Either way it waits for the element to be defined
  function when(fn) {
    var go = function () {
      var C = window.hkCards, L = window.hkLaundryCard;
      if (C && C.register && L && L.Card) { fn(C, L.Card); return; }
      var N = /** @type {any} */ (window).hkNeed;
      if (N) Promise.resolve(N('hk-grid-laundry-card')).catch(function () {});
      customElements.whenDefined('hk-grid-laundry-card').then(function () {
        var L2 = window.hkLaundryCard;
        if (L2 && L2.Card && window.hkCards) fn(window.hkCards, L2.Card);
      });
    };
    if (window.hkCards && window.hkCards.register) go();
    else window.addEventListener('hk-cards-ready', go, { once: true });
  }

  when(function (C, LaundryBlock) {
    if (window.hkDishwasherCard.Card) return;
    class HkDishwasherCard extends LaundryBlock {
      static get SRC() { return 'hkDishwasher'; }
    }
    C.register('hk-grid-dishwasher-card', HkDishwasherCard, 'HK Dishwasher',
      'The house’s dishwasher: what it is doing, how long, and when it’s done. Made for a Home Grid block.');
    if (C.unlisted) C.unlisted('hk-grid-dishwasher-card');
    window.hkDishwasherCard.Card = HkDishwasherCard;
  });
})();
