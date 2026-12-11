// hk-settings-rooms.js - Rooms and Wall Tablets.
//
// PART OF THE HK SETTINGS PAGE (hk-settings.js). Not a card and not run on its own: it registers one
// function, which hk-settings.js calls with the shared kit KIT once every part has loaded (the
// order is its PARTS list). What this file uses from the shell or from an earlier file it takes
// from KIT at the top; what the shell or a later file uses of it, it hands back at the bottom.
// @ts-check
(function () {
  'use strict';
  (window.hkSettingsParts = window.hkSettingsParts || {})['hk-settings-rooms'] = function (KIT) {
    var C = KIT.C, DOMAIN = KIT.DOMAIN, haPlace = KIT.haPlace, MIN = KIT.MIN, PN = KIT.PN, restWrite = KIT.restWrite;

    var F, h, K, M;
    // (set when the page starts, not now: the shell calls bindLate() once it has assigned them)
    KIT.late.push(function (s) {
      F = s.F; h = s.h; K = s.K; M = s.M;
    });

    // THE METHODS this part adds to HkSettingsPanel.prototype (KIT.install: not enumerable, as a class body
    // defines them). They are written here exactly as they were in the class. (`extends` an `any`: only so the type
    // checker lets `this` have the properties the shell's class gives it; nothing makes an instance of this.)
    var Methods = class extends /** @type {any} */ (Object) {
      // ---------------------------------------------------------- rooms
      // ROOMS, ALL SCREENS (2026-10-01): one place for everything about rooms.
      // The order and which are on Home, the menu's and the pages' -- for every
      // screen whose Rooms are Same as All Screens -- the room pages' headings
      // and status row, and every room, each with a page of its own settings
      // (on every screen): shown or hidden, on Home, part of another room,
      // its tile order and its scenes.
      houseRooms() { return M.houseRoomsAsBoard(this.data.settings.rooms); }
      // a room's own page (Rooms, All Screens), from any list of rooms
      roomHref(a) { return '#/house/rooms/' + encodeURIComponent(a); }
      roomFollowers() {
        var bd = this.data.boards || {};
        return Object.keys(bd).filter(function (p) { return !bd[p].rooms_custom; });
      }
      // ALL SCREENS' CAMERAS (2026-10-09): which cameras and in what order --
      // every screen's Home strip and Cameras page, and the room pages' cameras
      // in that order -- unless a screen sets its own (that screen -> Cameras).
      h_cameras(c) {
        var self = this, ents = this.client.entities || {};
        var ok = this.entityIds({ domains: ['camera'], shown: true }).filter(function (id) { return !self.notHouseCamera(id); }).sort();
        var autoCams = M.autoCameras(ok, function (id) { return (ents[id] || {}).device_id; });
        var save = function (v) { return self.setH({ 'cameras.order': v }); };
        var bd = this.data.boards || {}, own = Object.keys(bd).filter(function (p) { return bd[p].cameras_custom; });
        c.appendChild(K.group({ footer: own.length
            ? 'Every screen follows these except ' + own.map(function (p) { var d = self.dash(p); return d ? d.title : p; }).join(', ') +
              ', which set' + (own.length === 1 ? 's its' : ' their') + ' own (that screen → Home Page → Cameras).'
            : 'Every screen follows these: its camera strip on Home, its Cameras page, and the cameras on the room pages, in this order. A screen can set its own in its Cameras.' }, [
          K.info({ label: 'Screens Following', value: (Object.keys(bd).length - own.length) + ' of ' + Object.keys(bd).length })]));
        // LIVE FIRST CAMERA (2026-10-10): the strip's first tile live, or a
        // snapshot like the others (hk-cameras.js _liveOn)
        var live = (this.data.settings.cameras || {}).live !== false;
        var ownLive = Object.keys(bd).filter(function (p) { return typeof bd[p].camera_live_video === 'boolean'; });
        c.appendChild(K.group({ header: 'Camera Strip on Home', footer: 'On, the first tile plays live video and the others show snapshots. ' +
            'Off, the first tile is a snapshot too — no video to decode, which is lighter on a computer or an older tablet. ' +
            'The Cameras page and the camera pop-ups still play live.' +
            (ownLive.length ? ' ' + ownLive.map(function (p) { var d = self.dash(p); return d ? d.title : p; }).join(', ') +
              (ownLive.length === 1 ? ' sets its own.' : ' set their own.') : ' A screen can set its own in its Cameras.') }, [
          K.toggle({ label: 'Live First Camera', sk: 'cameras.live', on: live, onChange: function (on) { self.setH({ 'cameras.live': on }); } })]));
        // PAUSE WHEN NOT IN FOCUS (2026-10-21): a computer's live cameras rest
        // while another window is in front -- the sky's own setting is apart,
        // since a window of cameras is often kept beside other work
        c.appendChild(K.group({ footer: 'On a computer, live cameras stop while another window is in front, and start again when you come back. ' +
            'Turn this off to keep watching cameras in a window beside your work. Behind the screensaver, cameras always stop.' }, [
          K.toggle({ label: 'Pause When Not in Focus', sk: 'cameras.focus_pause', on: (this.data.settings.cameras || {}).focus_pause !== false,
            onChange: function (on) { self.setH({ 'cameras.focus_pause': on }); } })]));
        var mdl = M.camerasModel({ cameras: ((this.data.settings.cameras || {}).order || []) }, ok, autoCams);
        c.appendChild(K.listEditor({ fk: 'house-cams', auto: mdl.auto, minRows: 1, announce: this.announce.bind(this),
          autoFooter: 'Automatic shows one of every camera, its low-resolution channel.',
          rows: mdl.rows.map(function (r) { return { value: r.value, label: self.name(r.value) }; }),
          more: mdl.more.map(function (r) { return { value: r.value, label: self.name(r.value) }; }),
          onAuto: function (on) {
            if (!on) { save(mdl.rows.map(function (r) { return r.value; })); return; }
            self.confirmSwitch({ title: 'Use Automatic Cameras?', message: 'All Screens’ camera order and choices will be replaced.', ok: 'Use Automatic' },
                function () { save([]); });
          },
          onChange: function (v) { save(v); } }));
        this.cameraRelated(c, null);
      }
      // EVERYTHING ELSE ABOUT CAMERAS, from either Cameras page (2026-10-10):
      // the pop-ups that show one, each screen's own strip (its Live Camera
      // Follows, its own list), the Cameras page's background, and cameras
      // hidden from every screen. `x`: the screen whose Cameras this is.
      cameraRelated(c, x) {
        var self = this, bd = this.data.boards || {}, pops = this.data.popups || [];
        var camPops = pops.filter(function (p) { return p.kind === 'camera'; }).length;
        var rows = [K.nav({ label: 'Pop-ups', sub: 'The doorbell and other camera sheets an automation opens',
                            value: camPops ? camPops + (camPops === 1 ? ' Camera Pop-up' : ' Camera Pop-ups') : 'None Yet',
                            href: '#/popups', icon: 'mdi:doorbell-video', fk: 'cams-rel:popups' })];
        if (x) {
          rows.push(K.nav({ label: 'Cameras for All Screens', sub: 'The camera list and Live First Camera every screen starts from',
                            href: '#/page/cameras', icon: 'mdi:cctv', fk: 'cams-rel:house' }));
        } else {
          // the screens with a Home strip: not a page screen (no Home) nor one
          // whose Home is a page of its own (the car's)
          this.data.dashboards.filter(function (d) {
            var b = d.item && bd[d.path];
            return b && b.home_page !== false && !b.home_view;
          }).forEach(function (d) {
            var b = bd[d.path], notes = [];
            if (b.camera_strip === false) notes.push('No Strip');
            else {
              if (b.camera_live) notes.push('Live Follows ' + self.name(b.camera_live));
              if (b.cameras_custom) notes.push('Own Cameras');
              if (typeof b.camera_live_video === 'boolean') notes.push(b.camera_live_video ? 'Live' : 'No Live');
            }
            rows.push(K.nav({ label: d.title + ' Camera Strip', value: notes.join(' · '), icon: 'mdi:monitor-dashboard',
                              href: '#/screens/' + encodeURIComponent(d.path) + '/cameras', fk: 'cams-rel:' + d.path }));
          });
        }
        rows.push(K.nav({ label: 'Cameras Page Background', sub: 'Its own color, the live sky or a backdrop',
                          href: x ? '#/screens/' + encodeURIComponent(x.path) + '/sky/page/cameras' : '#/page/cameras/background',
                          icon: 'mdi:palette', fk: 'cams-rel:bg' }));
        rows.push(K.nav({ label: 'Hidden Accessories', sub: 'A camera hidden there shows on no screen', href: '#/accessories/hidden',
                          icon: 'mdi:eye-off', fk: 'cams-rel:hidden' }));
        c.appendChild(K.group({ header: 'Related' }, rows));
      }
      h_rooms(c) {
        var self = this, rooms = this.data.settings.rooms, hb = this.houseRooms(), wide = this.hasAttribute('wide');
        var setR = function (ch) { return self.setH(M.houseRoomsSave(ch)); };
        var bd = this.data.boards || {}, own = Object.keys(bd).filter(function (p) { return bd[p].rooms_custom; });
        c.appendChild(K.group({ header: 'Order', footer: own.length
            ? 'Every screen follows these except ' + own.map(function (p) { var d = self.dash(p); return d ? d.title : p; }).join(', ') +
              ', which set' + (own.length === 1 ? 's its' : ' their') + ' own (that screen → Rooms).'
            : 'Every screen follows these. A screen can set its own in its Rooms.' }, [
          K.nav({ label: 'Room Order', value: M.roomsSummary(hb), href: '#/house/rooms/order', sk: 'rooms.order' }),
          K.seg({ label: 'Rooms in Menu', sk: 'rooms.menu', value: hb.menu_rooms, stack: !wide,
                  options: [['az', 'A to Z'], ['order', 'Room Order']], onChange: function (v) { setR({ menu_rooms: v }); } }),
          K.seg({ label: 'Rooms on Pages', sub: 'Lights, Climate, Water and the other pages that group by room.', sk: 'rooms.pages',
                  value: hb.page_rooms, stack: !wide, options: [['floor', 'By Floor'], ['order', 'Room Order']],
                  onChange: function (v) { setR({ page_rooms: v }); } })]));
        var st = rooms.status || [];
        c.appendChild(K.group({ header: 'Room Pages', footer: 'A room page shows its readings and what’s open or on at the top. Temperature and humidity are the area’s own sensors (Settings → Areas).'
          }, [
          K.toggle({ label: 'Room Headings Open Room Pages', sk: 'rooms.headings', on: rooms.headings !== false,
                     onChange: function (on) { self.setH({ 'rooms.headings': on }); } }),
          K.nav({ label: 'Status Row', value: M.statusSummary(st), href: '#/house/rooms/status', sk: 'rooms.status' })]));
        var areas = (this.client && this.client.areas) || {}, az = this.areasAZ();
        var g = this.data.settings.generated || {}, hidden = g.exclude_areas || [];
        var into = ((this.data.accessories || {}).into) || {};
        var onHome = M.roomsModel(hb, az).rows.map(function (r) { return r.value; });
        c.appendChild(K.group({ header: 'Rooms', footer: 'Each room’s own settings — its scenes, its tile order, whether it shows — on every screen.' },
          az.map(function (a) {
            var notes = [];
            if (hidden.indexOf(a) >= 0) notes.push('Hidden');
            else if (into[a] && areas[into[a]]) notes.push('In ' + self.areaName(into[a]));
            else if (onHome.indexOf(a) < 0) notes.push('Not on Home');
            var sc = (((self.data.accessories || {}).scenes || {})[a]);
            if (!notes.length && Array.isArray(sc) && sc.length) notes.push(sc.length + (sc.length === 1 ? ' Scene' : ' Scenes'));
            return K.nav({ label: areas[a].name, icon: areas[a].icon || 'mdi:texture-box', value: notes.join(' · '),
                           href: '#/house/rooms/' + encodeURIComponent(a), sk: 'room:' + a });
          })));
      }
      h_roomOrder(c) {
        var self = this, hb = this.houseRooms(), az = this.areasAZ(), areas = (this.client && this.client.areas) || {};
        var mdl = M.roomsModel(hb, az);
        var setR = function (ch) { return self.setH(M.houseRoomsSave(ch)); };
        var icon = function (a) { return (areas[a] || {}).icon || 'mdi:texture-box'; };
        c.appendChild(K.listEditor({ fk: 'hrooms', auto: mdl.auto, minRows: 1, announce: this.announce.bind(this),
          autoFooter: 'Automatic: Home shows its rooms floor by floor, then A to Z.',
          shownHeader: 'On Home', moreHeader: 'Not on Home',
          moreFooter: 'A room that isn’t on Home keeps its page and its row in the menu. Tap a room for its own settings.',
          rows: mdl.rows.map(function (r) { return { value: r.value, label: self.areaName(r.value), icon: icon(r.value), href: self.roomHref(r.value) }; }),
          more: mdl.more.map(function (r) { return { value: r.value, label: self.areaName(r.value), icon: icon(r.value) }; }),
          onAuto: function (on) {
            if (!on) { setR({ room_order: az.slice(), home_rooms: 'order' }); return; }
            self.confirmSwitch({ title: 'Use Automatic Rooms?', message: 'The room order and choices for All Screens will be replaced.', ok: 'Use Automatic' },
                function () { setR(M.roomsAuto()); });
          },
          onChange: function (v) { setR(M.roomsSave(v, az)); } }));
        c.appendChild(K.group({ footer: 'For every screen whose Rooms are Same as All Screens. The order is also the menu’s and the pages’, where those say Room Order.' }, []));
      }
      h_room(c, aid) {
        var self = this, client = this.client, areas = client.areas || {}, az = this.areasAZ();
        var g = this.data.settings.generated || {}, hidden = (g.exclude_areas || []).slice(), shown = hidden.indexOf(aid) < 0;
        var hb = this.houseRooms(), onHome = M.roomsModel(hb, az).rows.some(function (r) { return r.value === aid; });
        var into = ((this.data.accessories || {}).into || {})[aid] || '';
        var order = ((this.data.accessories || {}).rooms || {})[aid] || [];
        var nAcc = this.accIds().filter(function (id) { return self.areaOf(id) === aid; }).length;
        var own = Object.keys(this.data.boards || {}).filter(function (p) { return self.data.boards[p].rooms_custom; });
        c.appendChild(K.group({ header: 'On Screens', footer: (shown ? 'Show on Home is All Screens’ room order' +
            (own.length ? '; a screen with Rooms of its own keeps its own.' : '.') + ' ' : '') +
            'Hidden: left off every generated screen, with its accessories, and never counted by a chip.' }, [
          K.toggle({ label: 'Show on Screens', sk: 'room:shown:' + aid, on: shown, onChange: function (on) {
            self.setH({ 'generated.exclude_areas': on ? hidden.filter(function (a) { return a !== aid; }) : hidden.concat(aid) });
          } })].concat(shown ? [
          K.toggle({ label: 'Show on Home', sk: 'room:home:' + aid, on: onHome, onChange: function (on) {
            var ch = M.roomOnHome(hb, az, aid, on);
            if (ch) self.setH(M.houseRoomsSave(ch));
          } }),
          K.select({ label: 'Show As Part Of', sk: 'into:' + aid, value: into,
            options: [['', 'Its Own Room']].concat(az.filter(function (a) { return a !== aid; }).map(function (a) { return [a, areas[a].name]; })),
            onChange: function (v) { self.ws({ type: DOMAIN + '/accessory/into', area_id: aid, into: v || null }); } })] : [])));
        if (shown) {
          c.appendChild(K.group({ header: 'Room Page', footer: into ? 'Shown as part of ' + this.areaName(into) + ': its scenes and tile order join that room’s.' :
              'A row of scene pills under the room’s status and cameras, and the order of its tiles — here and on Home.' }, [
            K.nav({ label: 'Scenes', value: this.roomScenesLabel(aid), sk: 'accessories.scenes.' + aid,
                    href: '#/house/rooms/' + encodeURIComponent(aid) + '/scenes' }),
            K.nav({ label: 'Tile Order', value: order.length ? 'Custom' : 'Automatic',
                    href: '#/house/rooms/' + encodeURIComponent(aid) + '/order', sk: 'room:order:' + aid })]));
        }
        c.appendChild(K.group({ footer: 'Each accessory’s name, icon, tile size and more.' }, [
          K.nav({ label: 'Accessories', value: String(nAcc), href: '#/accessories/room/' + encodeURIComponent(aid), icon: 'mdi:lightbulb-group' })]));
        // ITS PAGE'S BACKGROUND (2026-10-13): a photo of the room, say -- the
        // same page as Sky / Background -> Room Pages -> Each Room
        var rk = this.roomKey(aid);
        if (shown && rk) {
          var rflat = this.flatHere(null), rm = rflat ? this.flatPageNow({ key: rk, room: true }, null) : this.skyPageNow({ key: rk, room: true }, null);
          c.appendChild(K.group({ footer: 'Behind this room’s page on every screen: Same as Room Pages, ' + (rflat ? 'Automatic' : 'the Live Sky') +
            ', a Color or a Photo. A screen can choose its own.' }, [
            K.nav({ label: 'Background', icon: 'mdi:image-outline', sk: (rflat ? 'sky.flat_pages:' : 'sky.pages:') + rk, href: '#/house/appearance/sky/page/' + encodeURIComponent(rk),
                    value: rm.own ? (rflat ? this.flatModeLabel(rm.mode, this.flatTheme(null)) : M.skyModeLabel(rm.mode, (this.data.choices || {}).sky_backdrops || [])) : 'Same as Room Pages' })]
            .concat([this.pageColorNav(rk, null, '#/house/appearance/page-colors/' + encodeURIComponent(rk), { icon: 'mdi:palette-outline', tile: false })])));
        }
      }
      // A ROOM PAGE'S OWN BACKGROUND KEY: its address, as the screens name it
      // (hk-strategy.js: 'room-' + slug(area id)) -- null if too long to store
      roomKey(aid) {
        var k = 'room-' + String(aid || '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        return k.length <= 40 && k.length > 5 ? k : null;
      }
      // a page row for its background page: one of the screen's pages, or a
      // room ({key: 'room-...', room: true, label: its name})
      skyRow(key, b) {
        var row = this.skyPageKeys(b).rows.filter(function (r) { return r.key === key; })[0];
        if (row || !/^room-/.test(key)) return row || null;
        var self = this, aid = this.areasAZ().filter(function (a) { return self.roomKey(a) === key; })[0];
        return aid ? { key: key, label: this.areaName(aid), room: true, aid: aid } : null;
      }
      h_music(c) {
        var self = this, browse = this.data.settings.browse, look = this.data.settings.look;
        // THE MUSIC FEATURE'S OWN SETTINGS first (hk-settings-features.js)
        F.musicTop(this, c);
        var cats = (this.data.choices || {}).browse_categories || [];
        // THE PLAYER, HELD UPRIGHT (2026-11-29, the owner: "I also like the compact dock to be an option"; hk-music.js _upMode)
        c.appendChild(K.group({ header: 'Player', footer: 'On a screen held upright, the player sits at the foot of the Music page, over the search. ' +
            'Full shows the cover large, or beside Up Next when songs are queued. Compact is one row, leaving Browse more room.' }, [
          K.seg({ label: 'Player', sk: 'look.music_player', value: look.music_player === 'compact' ? 'compact' : 'full',
                  options: [['full', 'Full'], ['compact', 'Compact']], onChange: function (v) { self.setH({ 'look.music_player': v }); } })]));
        c.appendChild(K.group({ header: 'Browse', footer: 'The Browse side of every screen’s Music page. A page whose YAML lists its own keeps them.' }, [
          K.nav({ label: 'Categories', value: (cats.length - (browse.hide || []).length) + ' of ' + cats.length + ' Shown', href: '#/features/music/categories', sk: 'browse.hide' }),
          K.nav({ label: 'Discover Rows', value: (browse.discover || []).length ? String(browse.discover.length) : 'None', href: '#/features/music/discover', sk: 'browse.discover' })]));
        c.appendChild(
          K.group({ header: 'Advanced', footer: 'The page a speaker’s sheet opens with Browse, on screens written in YAML (generated screens always use their own). Empty: no Browse button.' }, [
          K.text({ label: 'Browse Page', sk: 'look.browse_view', value: look.browse_view, placeholder: 'None', error: this.err('look.browse_view'),
                   onCommit: function (v) { self.setH({ 'look.browse_view': v }); } })]));
        if (F.stateOf(this.data.features, 'hk_music') === 'added') {
          c.appendChild(K.group({}, [K.nav({ label: 'Music', sub: 'In ' + haPlace('Devices & Services'), href: F.integrationHref('hk_music'),
                                             icon: 'mdi:open-in-new', fk: 'feat:open:hk_music' })]));
        }
      }
      h_categories(c) {
        var self = this, cats = (this.data.choices || {}).browse_categories || [], hide = this.data.settings.browse.hide || [];
        c.appendChild(K.group({ header: 'Shown', footer: 'The Library categories on the Music page’s Browse side.' }, cats.map(function (k) {
          var on = hide.indexOf(k) < 0;
          return K.check({ label: M.BROWSE_LABELS[k] || k, multi: true, on: on, fk: 'cat:' + k, onClick: function () {
            self.setH({ 'browse.hide': cats.filter(function (y) { return y === k ? on : hide.indexOf(y) >= 0; }) });
          } });
        })));
      }
      h_discover(c) {
        var self = this, rows = this.data.settings.browse.discover || [], shelves = this.data.shelves || {};
        c.appendChild(K.listEditor({ fk: 'disc', shownHeader: 'Shown', emptyText: 'No Discover section', announce: this.announce.bind(this),
          rows: rows.map(function (k) { return { value: k, label: shelves[k] || k }; }),
          more: Object.keys(shelves).filter(function (k) { return rows.indexOf(k) < 0; }).map(function (k) { return { value: k, label: shelves[k] }; }),
          shownFooter: 'A row with nothing in it yet (no favorite albums) isn’t shown.',
          onChange: function (v) { self.setH({ 'browse.discover': v }); } }));
      }
      // ---------------------------------------------------------- wall tablets (1.14)
      // A TABLET is its own item (settings.py SUBENTRY_TABLET), apart from the
      // screen it runs: its user, room, kiosk app, idle and Sleep Screen.
      tabs() { return (this.data && this.data.tablets) || {}; }
      tabIds() {
        var t = this.tabs();
        return Object.keys(t).sort(function (a, b) { return String(t[a].name).localeCompare(String(t[b].name)); });
      }
      setT(tid, changes) {
        var d = this.data, house = (d.settings && d.settings.tablets) || {};
        return this.save({ type: DOMAIN + '/tablet/set', tablet: tid, changes: changes },
          Object.keys(changes).map(function (k) { return 't:' + k; }), function () {
            var t = d.tablets[tid] = Object.assign({}, d.tablets[tid] || {}, changes);
            if ('idle_time' in changes) {
              t.idle_time_own = changes.idle_time;
              if (changes.idle_time === null) t.idle_time = typeof house.idle_time === 'number' ? house.idle_time : 50;
            }
            if ('idle_return' in changes) {
              t.idle_return_own = changes.idle_return;
              if (changes.idle_return === null) t.idle_return = house.idle_return !== false;
            }
          }, function (r) { if (r && r.tablet) d.tablets[tid] = Object.assign({}, d.tablets[tid] || {}, r.tablet); });
      }
      tabletStatusOf(tid) {
        return M.tabletStatus(this.tabs()[tid], this.client ? this.client.states : {}, (this.data.screensavers || {})[tid]);
      }
      // a time from Home Assistant, as the house reads it: 8:16 PM; another
      // day's with its day
      when(iso) {
        var d = new Date(iso);
        if (!iso || isNaN(d.getTime())) return '';
        var t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        var now = new Date();
        if (d.toDateString() === now.toDateString()) return t;
        var y = new Date(now.getTime() - 86400000);
        return (d.toDateString() === y.toDateString() ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })) + ', ' + t;
      }
      screenTitle(path) { var x = path && this.dash(path); return x ? x.title : (path || 'No Screen'); }
      tabTile(st) { return { off: C.red, dark: C.gray, photos: C.purple, awake: C.green }[st] || C.blue; }
      // a tablet's icon color: its status, or blue while nothing reports one
      tabColor(tid) { var ts = this.tabletStatusOf(tid); return ts.known ? this.tabTile(ts.st) : C.blue; }
      // press a kiosk app's buttons (the tablets' own Reload, Clear Cache ...):
      // HA's buttons, or the host's own parts (its press). Resolves true, or
      // false once a failure has been said (`what`: "Couldn't Reload")
      press(ids, what) {
        var self = this;
        ids = (ids || []).filter(Boolean);
        if (!ids.length) return Promise.resolve(true);
        var hx = this.host(), go = null;
        if (hx && typeof hx.press === 'function') { try { go = hx.press(ids, this); } catch (e) { go = Promise.reject(e); } }
        if (!go) go = this.actions().callService('button', 'press', { entity_id: ids });
        return Promise.resolve(go).then(function () { return true; }, function (e) {
          var msg = (e && e.message) || String(e || 'It failed.');
          self.announce('Couldn’t: ' + msg);
          K.confirm(self.shadowRoot, { title: 'Couldn’t ' + (what || 'Do That'), message: msg, ok: 'OK', cancel: false });
          return false;
        });
      }
      // THE ACTION PORT (HKClient) of this panel's client: every save, service
      // call, config flow and upload goes through it. A host that cannot act
      // refuses there, sending nothing.
      actions() { return this.client.actions; }
      // AN HTTP WRITE to the host's API (the config flows: start a step,
      // answer it, abandon it), through the action port; see restWrite.
      rest(method, path, body) { return restWrite(this.actions(), method, path, body); }
      // the kiosk apps' Clear Cache, then -- once it has had a moment -- Reload:
      // the way a tablet picks up new HK files (a reload alone keeps them)
      clearAndReload(tids) {
        var self = this, tabs = this.tabs();
        var parts = tids.map(function (t) { return (tabs[t] || {}).parts || {}; });
        return this.press(parts.map(function (p) { return p.clear_cache; }), 'Clear the Cache').then(function (ok) {
          if (!ok) return false;
          return new Promise(function (r) { setTimeout(r, 5000); }).then(function () {
            return self.press(parts.map(function (p) { return p.reload; }), 'Reload');
          });
        });
      }
      // How long ago, short: "2 min", "2 h", "3 days" (an Offline tablet's row says for how long)
      tabAgo(iso) {
        var ms = Date.now() - new Date(iso).getTime();
        if (!iso || !isFinite(ms) || ms < 0) return '';
        var m = Math.round(ms / 60000);
        return m < 1 ? '' : m < 60 ? m + ' min' : m < 1440 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + (m < 2880 ? ' day' : ' days');
      }
      // WHERE A TABLET IS, in one line: "Kitchen · Home screen · the tablet app" (the list's row and a page's header card)
      tabWhere(t) {
        var room = t.room ? this.areaName(t.room) : '';
        var screen = t.screen ? (this.data.dashboards ? this.screenTitle(t.screen) : t.screen) + ' screen' : '';
        return [room, screen, M.tabletAppName(M.tabletApp(t.app))].filter(Boolean).join(' · ');
      }
      // THE LIST: each tablet with how it is doing in its row, Add Tablet…, then the pages for all of them
      h_tablets(c) {
        var self = this, tabs = this.tabs(), ids = this.tabIds(), st = this.client.states;
        var hs = (this.data.settings && this.data.settings.tablets) || {};
        // WHAT MAY BE A TABLET that isn't one (tablets.py suggestions)
        (this.data.tablet_suggest || []).forEach(function (sg) {
          var app = M.tabletAppName(M.tabletApp(sg.app));
          var what = sg.device
            ? 'The ' + app + ' device “' + sg.name + '”' + (sg.ip ? ' (' + sg.ip + ')' : '') + ' isn’t on a wall tablet yet' +
              (sg.screen ? '. It’s showing ' + self.screenTitle(sg.screen) + '.' : '.')
            : app + ' is showing ' + (sg.screen ? self.screenTitle(sg.screen) : 'a screen') + ', signed in as ' + sg.user + '.';
          c.appendChild(K.group({ header: 'This Looks Like a Wall Tablet', footer: what + ' Not a Tablet: it won’t be suggested again.' }, [
            K.button({ label: 'Add Tablet…', fk: 'sug:add:' + sg.key, onClick: function () { self._addFrom = sg; self.go('#/house/tablets/add'); } }),
            K.button({ label: 'Not a Tablet', fk: 'sug:no:' + sg.key, onClick: function () {
              self.data.tablet_suggest = (self.data.tablet_suggest || []).filter(function (x) { return x.key !== sg.key; });
              self.setH({ 'tablets.dismissed': (hs.dismissed || []).concat(sg.key) });
              self.render();
            } })]));
        });
        var rows = ids.map(function (tid) {
          var t = tabs[tid], ts = self.tabletStatusOf(tid);
          var v = !ts.known ? '' : ts.st === 'off' ? ['Offline', self.tabAgo(ts.since)].filter(Boolean).join(' ') : ts.word + (ts.batt !== null ? ' · ' + ts.batt + '%' : '');
          return K.nav({ tile: ['mdi:tablet', ts.known ? self.tabTile(ts.st) : C.blue], label: t.name, sub: self.tabWhere(t), value: v,
                         href: '#/house/tablets/' + encodeURIComponent(tid), fk: 'tab:' + tid });
        });
        rows.push(K.nav({ tile: ['mdi:plus', C.gray], label: 'Add Tablet…', href: '#/house/tablets/add', sk: 'tablet:add' }));
        c.appendChild(K.group({ footer: ids.length ? null : 'A wall tablet runs a screen. Its idle time, its screensaver and how it sleeps are its own.' }, rows));
        // THE PAGES FOR ALL OF THEM: All Tablets, and the host's own (the tablet app: its updates and defaults)
        var X = { tablets: tabs, house: hs, rows: [] };
        var hxs = this.host();
        if (hxs && typeof hxs.extend === 'function') {
          try { hxs.extend('tablets-pages', c, X, this); } catch (e) { /* the host's own rows */ }
        }
        c.appendChild(K.group({}, [K.nav({ tile: ['mdi:tablet-dashboard', C.gray], label: 'All Tablets', href: '#/house/tablets/all', sk: 'tablets:all' })]
          .concat(X.rows)));
        // SETUP CHECK, only while something needs fixing
        var probs = [];
        ids.forEach(function (tid) {
          M.tabletChecks(tabs[tid], st).forEach(function (ch) { if (!ch.ok) probs.push([tid, ch]); });
        });
        if (probs.length) {
          c.appendChild(K.group({ footer: 'A kiosk app that isn’t set the way HK needs. The tablet’s Advanced page has the fix.' }, [
            K.nav({ tile: ['mdi:alert', C.orange], label: 'Setup Check', sk: 'tablets:check', value: probs.length + ' to look at: ' + tabs[probs[0][0]].name,
                    href: '#/house/tablets/' + encodeURIComponent(probs[0][0]) + '/advanced' })]));
        }
        // THE HOST'S OWN, for the tablets as a whole (extend 'tablets'): devices in no tablet's room, the signed-out, Sign In This Browser
        if (hxs && typeof hxs.extend === 'function') {
          try { hxs.extend('tablets', c, { tablets: tabs, house: hs }, this); } catch (e) { /* the host's own page */ }
        }
      }
      // ALL TABLETS: what every tablet does unless its own page says otherwise, and what happens to all at once
      t_all(c) {
        var self = this, tabs = this.tabs(), ids = this.tabIds();
        var hs = (this.data.settings && this.data.settings.tablets) || {};
        var it = typeof hs.idle_time === 'number' ? hs.idle_time : 50, never = hs.idle_return === false || it === 0;
        var saver = this.saverHouseNow();
        // WHEN NOBODY'S USING IT (phase 33, decision 11): Back to Home After (Never: it stays), then the screensaver
        c.appendChild(K.group({ header: 'When Nobody’s Using It', footer: 'A tablet uses these unless its own page sets its own. When each goes dark is its own Sleep Screen’s.' }, [
          this.tabTimelineCell(null),
          K.select({ label: 'Back to Home After', sub: 'Untouched on any page but Home', sk: 'tablets.idle_time', value: never ? 'never' : String(it),
                     options: this.backHomeChoices(it),
                     onChange: function (v) { self.setH(v === 'never' ? { 'tablets.idle_return': false } : { 'tablets.idle_return': true, 'tablets.idle_time': Number(v) }); } }),
          K.nav({ label: 'Screensaver', value: 'After ' + MIN(saver.starts_after), sub: 'All Screens’, unless a screen sets its own', href: '#/house/screensaver', sk: 'tablets:saver' })]));
        c.appendChild(K.group({ header: 'Alerts', footer: 'In Home Assistant’s notifications until it’s put right, and as an Important banner on the screens with Notifications added.' }, [
          K.toggle({ label: 'Tablet Offline', sub: 'Its kiosk app not heard from for 10 minutes.', sk: 'tablets.alert_offline',
                     on: hs.alert_offline !== false, onChange: function (on) { self.setH({ 'tablets.alert_offline': on }); } }),
          K.toggle({ label: 'Didn’t Come Back After a Restart', sub: 'Not in front 3 minutes after the scheduled restart.', sk: 'tablets.alert_restart',
                     on: hs.alert_restart !== false, onChange: function (on) { self.setH({ 'tablets.alert_restart': on }); } }),
          K.toggle({ label: 'Not Charging', sub: 'Unplugged for 10 minutes.', sk: 'tablets.alert_charging',
                     on: hs.alert_charging !== false, onChange: function (on) { self.setH({ 'tablets.alert_charging': on }); } })]));
        var times = (hs.restart_times || ['00:02', '15:00']);
        var rs = [K.toggle({ label: 'Scheduled Restart', sk: 'tablets.restart', on: !!hs.restart, onChange: function (on) { self.setH({ 'tablets.restart': on }); } })];
        if (hs.restart) {
          rs.push(K.text({ label: 'At', sk: 'tablets.restart_times', value: times.join(', '), placeholder: '00:02, 15:00',
                           error: this.err('tablets.restart_times') ? 'Times like 00:02, 15:00 (up to four).' : null,
                           onCommit: function (v) { self.setH({ 'tablets.restart_times': v.split(/[,\s]+/).filter(Boolean) }); } }));
        }
        c.appendChild(K.group({ header: 'Upkeep', footer: 'Clears the cache, then restarts each tablet whose kiosk app can. If your own automation already does this, leave it off.' }, rs));
        var withReload = ids.filter(function (tid) { return (tabs[tid].parts || {}).reload; });
        c.appendChild(K.group({ header: 'All at Once', footer: 'After updating ' + PN() + ', Clear Cache & Reload: a plain reload keeps the old HK files.' }, [
          K.button({ label: 'Reload All', fk: 'tablets:reload', disabled: !withReload.length, onClick: function () {
            var p = withReload.map(function (tid) { return tabs[tid].parts.reload; });
            self.press(p, 'Reload').then(function (ok) { if (ok) self.announce('Reloading ' + p.length + (p.length === 1 ? ' tablet' : ' tablets')); });
          } }),
          K.button({ label: 'Clear Cache & Reload All', fk: 'tablets:clear', disabled: !withReload.length, onClick: function () {
            self.announce('Clearing the cache, then reloading. Each takes up to a minute.');
            self.clearAndReload(withReload);
          } })]));
      }
      // A TABLET'S HEADER CARD: its name, "Kitchen · Home screen · the tablet app", and how it is doing (the page's scope line)
      tabHeader(tid, X) {
        var t = this.tabs()[tid], ts = this.tabletStatusOf(tid), esc = K.esc, bits = [];
        if (ts.known) {
          bits.push(ts.st === 'off' ? ['Offline', this.tabAgo(ts.since)].filter(Boolean).join(' ') : ts.word + (ts.since ? ' since ' + this.when(ts.since) : ''));
          if (ts.why) bits.push(ts.why.charAt(0).toUpperCase() + ts.why.slice(1));
        }
        (X && X.status ? X.status : []).forEach(function (s) { bits.push(s); });
        if (ts.batt !== null && !(X && X.status && X.status.length)) bits.push('Battery ' + ts.batt + '%' + (ts.charging ? ', charging' : ts.charging === false ? ', not charging' : ''));
        return esc(this.tabWhere(t)) + (bits.length ? '<br>' + esc(bits.join(' · ')) : '');
      }
      // WHAT A TABLET'S PAGE GIVES THE HOST (extend 'tablet' and 'tablet-advanced'): the same facts as before, and `rows`, a place for the host's
      // rows in each of the page's groups (the page puts the groups together and leaves out one with no rows), `status` for the header card's second
      // line, `reload` when the host draws its kiosk app's own Reload rows, and `onRoom` for what else changes with its Room.
      tabCtx(tid, hostRows) {
        var self = this, t = this.tabs()[tid], house = (this.data.settings && this.data.settings.tablets) || {};
        var X = { tablet: tid, name: t.name, app: t.app, app_sky: t.app_sky === true, app_pages: t.app_pages !== false, set: function (ch) { return self.setT(tid, ch); },
                 app_options: t.app_options || {}, house_app: house.app || {}, room: t.room || '',
                 rows: { place: [], display: [], access: [], reload: [], danger: [] }, status: [], onRoom: [], reload: false };
        var hx = this.host();
        if (hostRows && hx && typeof hx.extend === 'function') {
          try { hx.extend('tablet', null, X, this); } catch (e) { /* the host's own rows */ }
        }
        return X;
      }
      // ONE TABLET'S PAGE, the same order for every kiosk app, a group only when this tablet has it: Screen & Room, When Nobody's Using It, Display,
      // Access, Advanced, Reload, then Sign Out and Remove. What the kiosk app itself has is the host's (the tablet app: Display, Access).
      t_one(c, tid, X0) {
        var self = this, t = this.tabs()[tid];
        if (!t) { c.appendChild(K.group({ footer: 'There is no such tablet. It may have been removed.' }, [])); return; }
        var client = this.client, st = client.states, p = t.parts || {}, base = '#/house/tablets/' + encodeURIComponent(tid);
        var house = (this.data.settings && this.data.settings.tablets) || {};
        var X = X0 || this.tabCtx(tid, true), set = X.set;
        var val = function (id) { var x = id && st[id]; return x && x.state !== 'unknown' && x.state !== 'unavailable' ? x.state : null; };
        var sl = t.sleep || {}, acting = sl.decided_by === 'hk';
        var hx = this.host();
        // SCREEN & ROOM: Name, Screen, Room (the one room, below), then what the host adds to it
        var dashes = (this.data.dashboards || []).filter(function (x) { return x.item || x.path === t.screen; });
        var devArea = t.device && client.devices && client.devices[t.device] ? client.devices[t.device].area_id : '';
        var rooms = [K.text({ label: 'Name', sk: 't:name', value: t.name, error: this.err('t:name') ? 'Give it a name.' : null,
                              onCommit: function (v) { if (v.trim()) set({ name: v.trim() }); } }),
          K.select({ label: 'Screen', sub: 'What it shows. A screen can run on several tablets.', sk: 't:screen', value: t.screen || '',
                     options: [['', 'None']].concat(dashes.map(function (x) { return [x.path, x.title]; })),
                     onChange: function (v) { set({ screen: v }); } }),
          K.select({ label: 'Room', sk: 't:room', value: t.room || '',
                     sub: devArea && devArea !== t.room ? 'Its kiosk device is in ' + this.areaName(devArea) + ' in Home Assistant.' : 'Calm When Nobody’s Around looks here.',
                     options: [['', 'None']].concat(this.areasAZ().map(function (a) { return [a, self.areaName(a)]; })),
                     onChange: function (v) {
                       var was = t.room || '';
                       Promise.resolve(set({ room: v })).then(function (ok) {
                         if (ok !== false) X.onRoom.forEach(function (f) { try { f(v, was); } catch (e) { /* the host's own */ } });
                       });
                     } })].concat(X.rows.place);
        c.appendChild(K.group({ header: 'Screen & Room' }, rooms));
        // WHEN NOBODY'S USING IT (phase 33, decision 11): its waiting times in the order they come -- drawn once, then Back to
        // Home After, the Screensaver (its screen's: Starts After, and its switch), Dark After (Sleep Screen's), Sleep Screen
        var b = (this.data.boards || {})[t.screen] || null;
        var ownRet = t.idle_return_own, ownIt = t.idle_time_own, mineIdle = ownRet != null || ownIt != null;
        var hNever = house.idle_return === false || house.idle_time === 0;
        var hIt = hNever ? 'Never' : M.idleLabel(typeof house.idle_time === 'number' ? house.idle_time : 50);
        var tNever = t.idle_return === false || t.idle_time === 0;
        var idle = [this.tabTimelineCell(tid), K.select({ label: 'Back to Home After', sub: mineIdle ? 'Just This Tablet' : 'Same as All Tablets', sk: 't:idle_time',
          value: !mineIdle ? '' : tNever ? 'never' : String(t.idle_time),
          options: [['', 'Same as All Tablets (' + hIt + ')', hIt]].concat(this.backHomeChoices(t.idle_time)),
          onChange: function (v) {
            set(v === '' ? { idle_return: null, idle_time: null } : v === 'never' ? { idle_return: false, idle_time: null } : { idle_return: true, idle_time: Number(v) });
          } })];
        if (t.screen) idle.push(this.tabSaverRow(t.screen, b, 't:saver'));
        var hkDark = sl.decided_by === 'hk' || sl.decided_by === 'shadow';
        if (hkDark) {
          var choices = ((this.data.choices || {}).sleep || {}).after_saver || [0, 15, 30, 60, 120];
          idle.push(K.select({ label: 'Dark After', sub: 'Of the screensaver, with nobody touching it', sk: 't:sleep.after_saver', value: sl.after_saver || 0,
            options: choices.map(function (m) { return [m, !m ? 'Never' : m < 60 ? m + ' Minutes' : m === 60 ? '1 Hour' : (m / 60) + ' Hours']; }),
            onChange: function (v) { set({ sleep: Object.assign({}, sl, { after_saver: Number(v) }) }); } }));
        } else {
          idle.push(K.nav({ label: 'Dark After', value: 'An Automation Decides', href: base + '/sleep', sk: 't:dark_after' }));
        }
        idle.push(K.nav({ label: 'Sleep Screen', sub: 'When it goes dark, who counts as there, its brightness.', href: base + '/sleep', sk: 't:sleep',
                          value: acting ? PN() + ' Decides' : sl.decided_by === 'shadow' ? 'Trying It Out' : 'An Automation Decides' }));
        c.appendChild(K.group({ header: 'When Nobody’s Using It', footer: 'Untouched on any page but Home, it goes Home; then the screensaver comes up, then it goes dark.' }, idle));
        // DISPLAY: the kiosk app's (the host's rows); one that only reports its brightness shows it
        var disp = X.rows.display.slice();
        if (!disp.length && p.brightness && val(p.brightness) !== null) {
          var bv = Number(val(p.brightness));
          disp.push(K.info({ label: 'Brightness', value: (t.app === 'fully' ? Math.round(bv / 2.55) : Math.round(bv)) + '%' }));
        }
        if (disp.length) c.appendChild(K.group({ header: 'Display' }, disp));
        // ACCESS: who it signs in as, its role, what that can do (the host's rows); HK Frontend's own Tablet User
        var access = X.rows.access.slice();
        var hostOwn = (hx && hx.owns) || {};
        if (!hostOwn.tablet_user) {
          var users = (this.data.users || []).slice();
          if (t.user && users.indexOf(t.user) < 0) users.push(t.user);
          access.unshift(K.select({ label: 'Tablet User', sub: 'The person it signs in as. Its own is best.', sk: 't:user', value: t.user || '',
                                    options: [['', 'None']].concat(users.map(function (u) { return [u, u]; })), onChange: function (v) { set({ user: v }); } }));
        }
        if (access.length) c.appendChild(K.group({ header: 'Access' }, access));
        // ADVANCED: one row
        var app = M.tabletAppName(M.tabletApp(t.app));
        c.appendChild(K.group({}, [K.nav({ label: 'Advanced', sub: 'Kiosk app, device, start URL', value: app, href: base + '/advanced', sk: 't:advanced' })]));
        // RELOAD: its kiosk app's own, the host's when it draws them
        var act = X.reload ? X.rows.reload.slice() : [];
        if (!X.reload && p.reload) act.push(K.button({ label: 'Reload', fk: 't:reload', onClick: function () {
          self.press([p.reload], 'Reload').then(function (ok) { if (ok) self.announce('Reloading ' + t.name); }); } }));
        if (!X.reload && p.reload && p.clear_cache) act.push(K.button({ label: 'Clear Cache & Reload', fk: 't:clear',
          onClick: function () { self.announce('Clearing the cache, then reloading'); self.clearAndReload([tid]); } }));
        if (act.length) c.appendChild(K.group({}, act));
        // RED AND ALONE: Sign Out This Tablet… (the host's) and Remove Tablet…
        var danger = X.rows.danger.slice();
        danger.push(K.button({ label: 'Remove Tablet…', destructive: true, fk: 't:remove', onClick: function () {
          K.confirm(self.shadowRoot, { title: 'Remove ' + t.name + '?', message: 'Its idle, screensaver and Sleep Screen settings and its own entities go. Its screen and its kiosk app stay.' +
                                       (X.removeNote ? ' ' + X.removeNote : ''),
                                       ok: 'Remove', destructive: true }).then(function (yes) {
            if (!yes) return;
            self.ws({ type: DOMAIN + '/tablet/remove', tablet: tid }).then(function (ok) {
              if (ok) self.reload().then(function () { self.go('#/house/tablets'); });
            });
          });
        } }));
        c.appendChild(K.group({ footer: (danger.length > 1 ? 'Sign Out ends its sign-in. ' : '') + 'Remove deletes its settings here; its screen and its kiosk app stay.' }, danger));
      }
      // A TABLET'S ADVANCED PAGE: its kiosk app and device, how it is doing, its setup check, and what its kiosk app can do; the host's own
      // groups last (the tablet app's AirPlay, Graphics, Developer and Copy Settings; Direct Connection and pairing for the others)
      t_advanced(c, tid) {
        var self = this, t = this.tabs()[tid];
        if (!t) { c.appendChild(K.group({ footer: 'There is no such tablet. It may have been removed.' }, [])); return; }
        var client = this.client, st = client.states, p = t.parts || {}, base = '#/house/tablets/' + encodeURIComponent(tid);
        var X = this.tabCtx(tid), set = X.set;
        var val = function (id) { var x = id && st[id]; return x && x.state !== 'unknown' && x.state !== 'unavailable' ? x.state : null; };
        var sl = t.sleep || {}, hk = sl.decided_by === 'hk' || sl.decided_by === 'shadow', acting = sl.decided_by === 'hk';
        var ids = (this.data.screensavers || {})[tid] || {};
        var hx = this.host();
        // THE KIOSK APP AND ITS DEVICE, and the start URL the app opens
        var setup = [K.select({ label: 'Kiosk App', sk: 't:app', value: t.app, options: M.TABLET_APPS.map(function (a) { return [a[0], M.tabletAppName(a)]; }),
                                onChange: function (v) { set(M.kioskDeviceApp(v) ? { app: v } : { app: v, device: '' }); } })];
        if (M.kioskDeviceApp(t.app)) {
          var devs = (this.data.kiosk_devices || []).filter(function (d) { return d.app === t.app; });
          setup.push(K.select({ label: 'Device', sk: 't:device', value: t.device || '', placeholder: 'Choose…',
                                options: [['', 'None']].concat(devs.map(function (d) { return [d.id, d.name]; })),
                                onChange: function (v) { set({ device: v }); } }));
        }
        var url = M.tabletUrl(location.origin, t.screen, tid);
        setup.push(K.button({ label: 'Copy Start URL', fk: 't:url', onClick: function () { self.copyText(url); } }));
        c.appendChild(K.group({ header: 'Kiosk App', footer: h('span', {}, [
          'Its start URL, for the kiosk app’s start page: ', h('span', { class: 'url', text: url }),
          '. It tells the page which tablet it is, even when two tablets share a user or a screen.']) }, setup));
        // HOW IT IS DOING: what its kiosk app reports
        var now = [];
        if (p.battery) {
          var ts = this.tabletStatusOf(tid);
          now.push(K.info({ label: 'Battery', value: (ts.batt !== null ? ts.batt + '%' : '—') + (ts.charging ? ' · Charging' : ts.charging === false ? ' · Not Charging' : ''),
                            valueCls: ts.charging && ts.batt > 85 ? 'warn' : '' }));
        }
        if (val(p.touched)) now.push(K.info({ label: 'Last Touched', value: this.when(val(p.touched)) }));
        if (val(p.uptime)) now.push(K.info({ label: 'Running Since', sub: 'Its last restart.', value: this.when(val(p.uptime)) }));
        if (val(p.model) || val(p.version)) {
          now.push(K.info({ label: 'Device', value: [val(p.model), val(p.version) ? M.tabletAppName(M.tabletApp(t.app)) + ' ' + val(p.version) : ''].filter(Boolean).join(' · ') }));
        }
        if (now.length) c.appendChild(K.group({ header: 'Now', footer: ids.sleep ? 'Why comes from ' + ids.sleep + ', which automations can read too.' : null }, now));
        // THE HOST'S OWN, for this tablet: Direct Connection and pairing, or the tablet app's groups
        if (hx && typeof hx.extend === 'function') {
          try { hx.extend('tablet-advanced', c, X, this); } catch (e) { /* the host's own page */ }
        }
        // SETUP CHECK, with Fix where HK can set it right
        var checks = M.tabletChecks(t, st);
        if (checks.length) {
          var cr = [];
          checks.forEach(function (ch) {
            cr.push(K.info({ icon: ch.ok ? 'mdi:check-circle' : 'mdi:alert-circle', label: ch.title, sub: ch.detail || null,
                             value: ch.ok ? 'OK' : 'To Fix', valueCls: ch.ok ? 'ok' : 'warn' }));
            if (!ch.ok && ch.fix) {
              cr.push(K.button({ label: 'Fix: ' + ch.title, fk: 't:fix:' + ch.key, onClick: function () {
                var go = ch.fix[0] === 'hk'
                  ? self.actions().callWS({ type: DOMAIN + '/tablet/act', tablet: tid, act: 'kiosk_saver' })
                  : self.actions().callService(ch.fix[0], ch.fix[1], ch.fix[2]);
                Promise.resolve(go).then(function () { self.announce('Done: ' + ch.title); setTimeout(function () { self.render(true); }, 1500); },
                                         function (e) { self.announce('Couldn’t: ' + ((e && e.message) || e)); });
              } }));
            }
          });
          c.appendChild(K.group({ header: 'Setup Check', footer: 'Fix sets the kiosk app’s own setting from here. Protect Battery is set on the tablet itself.' }, cr));
        }
        // ACTIONS: what its kiosk app (and Sleep Screen) can do
        var act = [];
        var ask = function (what) {
          return self.actions().callWS({ type: DOMAIN + '/tablet/act', tablet: tid, act: what }).then(function () {
            self.announce(what === 'wake' ? t.name + ' is waking' : t.name + ' is going dark');
          }, function (e) { self.announce('Couldn’t: ' + ((e && e.message) || e)); });
        };
        if (acting) {
          act.push(K.button({ label: 'Wake Now', fk: 't:wake', onClick: function () { ask('wake'); } }));
          act.push(K.button({ label: 'Sleep Now', fk: 't:sleepnow', onClick: function () { ask('sleep'); } }));
        }
        if (p.restart_app) act.push(K.button({ label: 'Restart App', fk: 't:restartapp',
          onClick: function () { self.press([p.restart_app], 'Restart the App').then(function (ok) { if (ok) self.announce('Restarting the app'); }); } }));
        if (p.restart_device) {
          act.push(K.button({ label: 'Restart Tablet…', destructive: true, fk: 't:restart', onClick: function () {
            K.confirm(self.shadowRoot, { title: 'Restart ' + t.name + '?', message: 'The tablet restarts and comes back to its screen in about a minute.',
                                         ok: 'Restart', destructive: true }).then(function (yes) {
              if (yes) self.press([p.restart_device], 'Restart the Tablet').then(function (ok) { if (ok) self.announce('Restarting ' + t.name); });
            });
          } }));
        }
        if (act.length) c.appendChild(K.group({ header: 'Actions', footer: acting ? 'Wake Now and Sleep Now: Sleep Screen decides again after — somebody in the room wakes it.' : null }, act));
        if (hk && this.tabIds().length > 1) {
          c.appendChild(K.group({}, [K.nav({ label: 'Copy Sleep Screen To…', sub: 'Its rules and brightness, onto other tablets.', href: base + '/copy', sk: 't:copy' })]));
        }
      }
      // BACK TO HOME AFTER's choices (phase 33): Idle Time's, and Never -- Return to Home off -- last
      backHomeChoices(now) {
        var opts = M.IDLE_TIMES.filter(function (o) { return o[0] > 0; }).map(function (o) { return [String(o[0]), o[1]]; });
        if (typeof now === 'number' && now > 0 && !opts.some(function (o) { return o[0] === String(now); })) opts.push([String(now), M.idleLabel(now)]);
        return opts.concat([['never', 'Never']]);
      }
      // A TABLET'S SCREENSAVER ROW: its screen's -- when it starts, or Off -- opening that screen's Screensaver page, its switch on top
      tabSaverRow(screen, b, sk) {
        var on = !!(b && b.screensaver), wp = on && b.screensaver_engine === 'wallpanel';
        return K.nav({ label: 'Screensaver', sub: 'The ' + this.screenTitle(screen) + ' screen’s, on every tablet showing it', sk: sk,
                       href: '#/screens/' + encodeURIComponent(screen) + '/screensaver',
                       value: !on ? 'Off' : wp ? 'WallPanel' : 'After ' + MIN(this.saverNow(screen).starts_after) });
      }
      // THE DIAGRAM OF WHEN IT'S LEFT ALONE: Home after Back to Home After, the screensaver, then dark, in order -- on a tablet's page
      // (and All Tablets', tid null), and Sleep Screen's. Drawn once; nothing in it moves
      tabTimelineCell(tid) {
        var t = tid ? this.tabs()[tid] : null, hs = (this.data.settings && this.data.settings.tablets) || {};
        var sl = (t && t.sleep) || {}, hk = sl.decided_by === 'hk' || sl.decided_by === 'shadow';
        var b = t ? (this.data.boards || {})[t.screen] || null : null;
        var saverOn = t ? !!(b && b.screensaver && b.screensaver_engine !== 'wallpanel') : true;
        var so = t ? (b ? this.saverNow(t.screen) : null) : this.saverHouseNow();
        var idle = t ? (t.idle_return && t.idle_time ? t.idle_time : null) : (hs.idle_return !== false && hs.idle_time !== 0 ? (typeof hs.idle_time === 'number' ? hs.idle_time : 50) : null);
        var tl = M.idleTimeline({ idle: idle, saver: saverOn && so ? so.starts_after : null, hk: hk, every: !t,
                                  after: sl.after_saver, quiet: !!(sl.schedule || (sl.quiet_while || []).length) });
        var tot = tl.segs.reduce(function (n, x) { return n + x.flex; }, 0), at = 0;
        var track = h('div', { class: 'track' }), ticks = h('div', { class: 'ticks' });
        tl.segs.forEach(function (x, i) {
          track.appendChild(h('div', { class: 'seg ' + x.cls, style: 'flex:' + x.flex, text: x.label }));
          // (the last, Dark, wraps in the room it has to the right: a phone has little)
          var last = i === tl.segs.length - 1, pos = (at / tot * 100).toFixed(1) + '%';
          if (i) ticks.appendChild(h('span', { class: last ? 'last' : null, style: (last ? 'margin-left:' : 'left:') + pos }, [h('b', { text: x.at }), x.says]));
          at += x.flex;
        });
        return h('div', { class: 'cell tl', 'data-sk': 't:timeline', role: 'img', 'aria-label': tl.segs.map(function (x) { return x.label + (x.at ? ' at ' + x.at : ''); }).join(', ') },
          [track, ticks, tl.warn ? h('div', { class: 'tlwarn', text: 'Home comes after the screensaver starts, so the screensaver can come up over another page and it goes Home behind it. ' +
            'A Back to Home After shorter than ' + M.idleLabel(so.starts_after).toLowerCase() + ' puts Home first.' }) : null]);
      }
      // ...on Sleep Screen's page, a group of its own
      tabTimeline(c, tid) {
        if (!this.tabs()[tid]) return;
        c.appendChild(K.group({ header: 'When It’s Left Alone', footer: 'Home: Back to Home After, on its page. The screensaver: its screen’s Screensaver → Starts After. Dark: Dark After, below.' },
          [this.tabTimelineCell(tid)]));
      }
      copyText(text) {
        var self = this;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { self.announce('Copied'); }, function () { self.announce(text); });
        } else self.announce(text);
      }
      // ADD TABLET: Name, Screen, Room, Kiosk App (and Device), then the sign-in. Make This a Wall Tablet (the host's) asks the same in the same order.
      t_add(c) {
        var self = this, sg = this._addFrom || null;
        var n = this._newT = this._newT || {
          name: sg && sg.name ? sg.name.replace(/\s*Kiosk\s*$/i, '') : '', screen: (sg && sg.screen) || this._addScreen || '',
          room: '', user: (sg && sg.user) || '', app: (sg && sg.app) || (M.TABLET_APPS[0] || [])[0] || 'kiosk_satellite', device: (sg && sg.device) || ''
        };
        this._addFrom = null; this._addScreen = null;
        var redraw = function () { self.render(); };
        var dashes = (this.data.dashboards || []).filter(function (x) { return x.item; });
        var used = {};
        Object.keys(this.tabs()).forEach(function (k) { if (self.tabs()[k].device) used[self.tabs()[k].device] = true; });
        c.appendChild(K.group({ header: 'Screen & Room' }, [
          K.text({ label: 'Name', sk: 'new:name', value: n.name, placeholder: 'Garage', onCommit: function (v) { n.name = v.trim(); redraw(); } }),
          K.select({ label: 'Screen', sk: 'new:screen', value: n.screen, options: [['', 'None']].concat(dashes.map(function (x) { return [x.path, x.title]; })),
                     onChange: function (v) { n.screen = v; } }),
          K.select({ label: 'Room', sk: 'new:room', value: n.room, options: [['', 'None']].concat(this.areasAZ().map(function (a) { return [a, self.areaName(a)]; })),
                     onChange: function (v) { n.room = v; } })]));
        var app = [K.select({ label: 'Kiosk App', sk: 'new:app', value: n.app, options: M.TABLET_APPS.map(function (a) { return [a[0], M.tabletAppName(a)]; }),
                              onChange: function (v) { n.app = v; n.device = ''; redraw(); } })];
        if (M.kioskDeviceApp(n.app)) {
          var devs = (this.data.kiosk_devices || []).filter(function (d) { return d.app === n.app; });
          devs.sort(function (a, b) { return (used[a.id] ? 1 : 0) - (used[b.id] ? 1 : 0); });
          app.push(K.select({ label: 'Device', sk: 'new:device', value: n.device, placeholder: 'Choose…',
                              options: [['', 'Choose…']].concat(devs.map(function (d) { return [d.id, d.name + (used[d.id] ? ' (on a tablet)' : '')]; })),
                              onChange: function (v) { n.device = v; } }));
        }
        c.appendChild(K.group({ header: 'Kiosk App', footer: M.tabletApp(n.app)[2] + (n.app === 'browser' ? ' Choose this for a screen HK can’t see a kiosk app on: an old iPad, or a car.' : '') },
          app));
        var users = (this.data.users || []).slice(), hostOwn = (this.host() && this.host().owns) || {};
        if (hostOwn.tablet_user) {
          c.appendChild(K.group({ header: 'Sign-In', footer: 'Once it’s added, its page signs it in: pair the app with a code, or sign in this browser as it on the tablet itself.' },
            [K.info({ label: 'Signed In As', value: 'After It’s Added' })]));
        } else {
          c.appendChild(K.group({ header: 'Sign-In',
            footer: 'Best: a person of its own in Home Assistant (Settings → People → Add Person, with a login), so it gets its own music room and screensaver, and nobody’s phone counts as it.' }, [
            K.select({ label: 'Tablet User', sk: 'new:user', value: n.user, options: [['', 'None']].concat(users.map(function (u) { return [u, u]; })),
                       onChange: function (v) { n.user = v; } }),
            K.nav({ label: 'Add a Person in Home Assistant', icon: 'mdi:open-in-new', href: '/config/person', sk: 'new:person' })]));
        }
        c.appendChild(K.group({ footer: 'Its page then has its start URL to put in the kiosk app.' }, [
          K.button({ label: 'Add Tablet', fk: 'new:add', disabled: !n.name, onClick: function () {
            var got = null;
            self.save({ type: DOMAIN + '/tablet/add', tablet: { name: n.name, screen: n.screen, room: n.room, user: n.user, app: n.app, device: n.device } },
                      ['t:name'], function () {}, function (r) { got = r; }).then(function (ok) {
              if (!ok || !got || !got.id) return;
              self._newT = null;
              self.reload().then(function () { self.go('#/house/tablets/' + encodeURIComponent(got.id)); });
            });
          } })]));
      }
      // COPY SLEEP SCREEN onto other tablets: its rules, Black Screen and
      // brightness (each keeps its own kiosk)
      t_copySleep(c, tid) {
        var self = this, tabs = this.tabs(), src = tabs[tid];
        var pick = this._copyT = this._copyT && this._copyT.from === tid ? this._copyT : { from: tid, to: [] };
        var others = this.tabIds().filter(function (x) { return x !== tid; });
        c.appendChild(K.group({ header: 'Copy To', footer: 'Presence, Only While Lit and the other lists are copied as they are: change each room’s own sensors afterwards.' },
          others.map(function (x) {
            var on = pick.to.indexOf(x) >= 0;
            return K.check({ label: tabs[x].name, multi: true, on: on, fk: 'copyt:' + x, onClick: function () {
              if (on) pick.to = pick.to.filter(function (y) { return y !== x; }); else pick.to.push(x);
              self.render();
            } });
          })));
        c.appendChild(K.group({}, [K.button({ label: pick.to.length ? 'Copy to ' + pick.to.length + (pick.to.length === 1 ? ' Tablet' : ' Tablets') : 'Copy',
          fk: 'copyt:go', disabled: !pick.to.length, onClick: function () {
            Promise.all(pick.to.map(function (x) {
              return self.setT(x, { sleep: JSON.parse(JSON.stringify(src.sleep || {})), black_screen: src.black_screen || 'kiosk' });
            })).then(function () { self._copyT = null; self.announce('Copied'); self.go('#/house/tablets/' + encodeURIComponent(tid)); });
          } })]));
      }
    };
    KIT.install(Methods);
  };
})();
