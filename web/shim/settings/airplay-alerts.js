// @ts-check
// settings/airplay-alerts.js -- a notification full screen on AirPlay screens (features/airplay_alerts.py).
//
// One group on each notification's own page (extend 'notify-item'), beside its Apple TV switch: the paired screens, each
// on or off. Saved as the notification's `airplay` (the screens' ids), the way its other fields are. Under them, a test
// on those screens alone (hk_notify/test with `screens`): no phone, banner or other screen hears of it, as Send Test's do.
import { act, ask, ui, K, load, panel, redraw } from './core.js';
import { button, flashRow, group, info } from './kit.js';

const readScreens = () => load('airplay-screens', () => /** @type {any} */ (panel).client.callWS({ type: 'hk_tv/screens' }));

export function drawItemAirPlay(c, ctx) {
  const it = ctx && ctx.item;
  if (!it) return;
  const got = readScreens();
  if (!got) return;
  if (got.err) { c.appendChild(group({ header: 'AirPlay Screens' }, [info('Couldn’t load the screens', String(got.err.message || got.err))])); return; }
  const screens = (got.data && got.data.screens) || [];
  if (!screens.length) return;
  const known = screens.map((s) => s.id);
  const set = async (id, on) => {
    const before = it.airplay || [];
    const next = known.filter((s) => (s === id ? on : before.includes(s)));     // a screen no longer paired goes
    if (on && !before.length && it.category === 'cameras' && it.snap && !await ask({ title: 'Show Every Camera?', ok: 'Show',
      message: 'This notification is for all of its cameras, so each of them will play here when it goes off. For one camera, add a notification for it alone.' })) {
      redraw();
      return;
    }
    it.airplay = next;
    const ok = await (ctx.save ? ctx.save({ airplay: next }) : false);
    if (ok === false) { it.airplay = before; redraw(); }
  };
  c.appendChild(group({ header: 'AirPlay Screens',
    footer: (it.snap ? 'Fills the screen when it goes off: a photo from its camera, then the camera live with sound, for 30 seconds. ' +
      'Another camera that goes off meanwhile joins it, up to four, and each leaves after its own 30. With no camera, the notification for 10.'
      : 'Fills the screen for 10 seconds when it goes off.') +
      ' A screen that is playing music or Live TV is left alone. ' +
      (it.important ? 'It is Important, so it shows during Do Not Disturb too. Smoke, carbon monoxide, leaks and the alarm stay a minute, sound an alarm and interrupt anything.'
        : 'Nothing shows during Do Not Disturb.') },
  screens.map((s) => K().toggle({ label: s.name, on: (it.airplay || []).includes(s.id), fk: 'mx:airplay:' + it.id + ':' + s.id,
    onChange: (on) => set(s.id, on) }))));
  const on = screens.filter((s) => (it.airplay || []).includes(s.id));
  if (!on.length) return;
  const key = 'airplay-test:' + it.id;
  c.appendChild(group({ footer: 'Shows it now on the screens turned on above, and nowhere else: no phones, no banners.' }, [
    button('Test on These Screens', () => test(it, on, key), { fk: 'mx:airplay-test:' + it.id }), flashRow(key)].filter(Boolean)));
}

async function test(it, on, key) {
  const names = on.map((s) => s.name).join(', ');
  if (it.important && !await ask({ title: 'Test With Sound?', ok: 'Test',
    message: 'Smoke, carbon monoxide, leaks and the alarm sound an alarm for 10 seconds and interrupt what is playing on: ' + names + '.' })) return;
  const got = await act(key, () => /** @type {any} */ (panel).client.actions.callWS({ type: 'hk_notify/test', item: it.id, screens: on.map((s) => s.id) }));
  if (!got) return;
  const said = on.map((s) => {
    const row = (got.screens || []).find((x) => x.screen === s.id);
    return s.name + ': ' + (row ? (row.error || 'shown') : ((got.left || {})[s.id] || 'not shown'));
  });
  ui.flash = { key, text: said.join('. ') + '.', err: !(got.screens || []).some((x) => 'took' in x) };
  redraw();
}
