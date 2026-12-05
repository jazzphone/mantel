// hk-stats in Home Assistant's zone across DST (2026-12-05): the zone's offset is kept a quarter hour of UTC at a time
// (offsetAt) -- 65 days of hourly run time floored hour by hour was 630 ms of formatToParts on the Kitchen tablet. Every
// real offset is a whole number of quarter hours, so it changes only on one: midnights and hours stay where they were.
var pass = 0, fail = 0;
function check(name, cond, got) { print((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : '  got ' + JSON.stringify(got))); cond ? pass++ : fail++; }
globalThis.window = globalThis;
globalThis.console = { warn: function () {}, error: function () {}, info: function () {} };
load(HK_ROOT + '/frontend/modules/hk-stats.js');
var S = window.hkStats;
function zone(tz) { S.daily({ config: { time_zone: tz }, callWS: function () { return new Promise(function () {}); } }, ['sensor.z'], 1, null); }
var H = 36e5;
zone('America/New_York');
check('Home Assistant\'s zone is used', S.tz() === 'America/New_York', S.tz());
var m13 = S.addDays(Date.UTC(2027, 2, 13, 17), 0), m14 = S.addDays(m13, 1), m15 = S.addDays(m13, 2);
check('a midnight in New York before spring forward: 05:00 UTC', m13 === Date.UTC(2027, 2, 13, 5), new Date(m13).toISOString());
check('...the day DST starts is 23 hours, the next 24', m14 - m13 === 24 * H && m15 - m14 === 23 * H, [(m14 - m13) / H, (m15 - m14) / H]);
var n6 = S.addDays(Date.UTC(2027, 10, 6, 17), 0), n7 = S.addDays(n6, 1), n8 = S.addDays(n6, 2);
check('...the day it ends is 25 hours', n8 - n7 === 25 * H && n7 === Date.UTC(2027, 10, 7, 4), [(n8 - n7) / H, new Date(n7).toISOString()]);
// asked again, out of order: the same midnights (the kept offsets are the zone's, not the order they were asked in)
check('...the same asked again, the other way round', S.addDays(Date.UTC(2027, 10, 8, 12), -1) === n7 && S.addDays(Date.UTC(2027, 2, 15, 12), -1) === m14);
var f = S.fields(Date.UTC(2027, 2, 14, 7, 30));
check('fields: 3:30 the morning the clocks go forward (an hour after 1:30)', f.hour === 3 && f.day === 14, f);
zone('Australia/Lord_Howe');
var l = S.addDays(Date.UTC(2027, 3, 4, 2), 1) - S.addDays(Date.UTC(2027, 3, 4, 2), 0);
check('a zone that moves half an hour (Lord Howe, April): a day of 24.5 hours', l === 24.5 * H, l / H);
print(fail ? 'FAIL ' + fail + ' STATS ZONE TESTS (' + pass + ' passed)' : 'ALL ' + pass + ' STATS ZONE TESTS PASS');
