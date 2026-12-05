// hk-control.js - hk-control-card: the thermostat dial, the sliders and the
// media transport. Part of the card library, alongside hk-tile / hk-chip /
// hk-stat.
//
// It started as a copy of the apple-home-concept dashboard's control card,
// because two things a tablet page needs -- a per-control accent colour and
// a centred glyph -- are hardcoded there. It has diverged far enough that
// "fork" is no longer a useful description: an entity resolved at render
// time, a media branch that does not exist upstream, and sliders drawn from
// scratch. It is maintained here on its own terms and carries an editor and
// a stub config like every other card in the set. **Do not treat upstream as
// the source of truth**; the list below explains the differences, it is not
// a diff to keep in sync.
//
// WHAT DIFFERS, AND WHY (each line is a measurement or a bug):
//   1. class + element renamed (HkControlCard / hk-control-card) so both can
//      be registered side by side.
//   2. Glyph centring. Sizing the hk-icon box (23px / 21px) without pinning
//      --mdc-icon-size to match renders the internal SVG at whatever the
//      inherited default is, overflowing its own box -- +2.5px on BOTH axes
//      in a 57px disc, the signature of a centred box with an oversized
//      child. Every glyph rule sets --mdc-icon-size equal to its
//      width/height, plus line-height:0 so no line box creeps back in.
//   3. `color:` config -- the accent (glyph well, slider, active segment) is
//      hardcoded rgba(255,159,10,.96) upstream. Named colours resolve through
//      the palette (hkCards.PALETTE.accent, hk-base.js) -- the names the pills
//      use, so a control matches the pills around it. Defaults to orange,
//      i.e. upstream behaviour.
//   4. `icon:` config -- upstream _icon() is a fixed per-domain map, so every
//      `number` control shows mdi:tune-variant. Falls back to that map.
//   5. `media_player` branch (_media) -- progress bar + volume slider, for
//      the Play Music page. Not upstream at all.
//   6. `bare:` config -- every control. Renders without the glass surface, for
//      when this card sits inside another card that already draws the plate
//      (media inside the now-playing card; the rest inside a detail sheet,
//      where they drop their name/header too -- see _render).
//   7. `entity_from:` config -- resolve the entity at RENDER time from another
//      entity's state, instead of naming it at config time. See _entityId().
//   8. Sliders: no +/- steppers, `appearance:none` on the input, and the fill
//      drawn here. Keeping the native widget under a styled track double-draws
//      the bar and puts the thumb in a different place on desktop Chrome than
//      in an Android WebView.


class HkControlCard extends HTMLElement {
  static get observedAttributes() { return ['size']; }
  attributeChangedCallback(name, was, now) {
    if (name !== 'size' || was === now || !this._config || !this.client) return;
    this._signature = '';
    if (this._dragging) { this._deferred = true; return; }
    this._render();
  }
  setConfig(config) {
    if (!config || !(config.entity || config.entity_from))
      throw new Error("hk-control-card requires an entity or an entity_from");
    this._config = config;
    if (!this.shadowRoot) {
      this.attachShadow({mode:"open"});
      // A HOME GRID BLOCK'S TAP (hk-base.js blockClick): this card is no HkBase, so it listens for itself
      var self = this;
      this.shadowRoot.addEventListener("click", function (e) { if (window.hkCards && window.hkCards.blockClick) window.hkCards.blockClick(self, e, self.shadowRoot); });
    }
    this._signature = "";
  }
  // the thermostat's sheet, else the Climate page (a block's tap)
  _tapTarget() {
    const id = this._entityId();
    return [id && { sheet: id }, { page: "climate" }];
  }
  // WHICH entity this card is driving, resolved fresh on every render.
  //
  // The Play Music page and the #media pop-up both point at "whatever speaker
  // is selected right now", and there is no way to say that in a card's static
  // config. The alternative is one conditional copy of the whole player per
  // speaker -- near-identical blocks that have to be kept in step with the
  // pop-up's own copy of the same map, and that drift apart as speakers are
  // added.
  //
  // So the card just looks. `entity_from: {selector, map}` reads the
  // selector's state and maps it to a media_player; `entity` stays as the
  // fallback for an unknown option and for every other use of this card.
  _entityId() {
    const ef = this._config.entity_from;
    // `music: true` -- the player THIS screen is showing, from hkMusic
    // (cards/hk-base.js).
    if (ef && ef.music && window.hkMusic) {
      // "Nothing" is an answer (no focus and no home room). Falling back to
      // the YAML entity -- typically a whole-home sync group -- would let a
      // drag on a screen showing NOTHING PLAYING level every speaker in the
      // home, so the card renders inert instead (`.off` in _media).
      // (`music_at`: a Home Grid block's speaker -- the music in that room or group, as its Now Playing shows it)
      const G = window.hkGridCatalog;
      if (ef.music_at && G && G.musicAt) return G.musicAt(this.client, ef.music_at).player || null;
      return window.hkMusic.player(this.client) || null;
    }
    if (ef && ef.selector) {
      const sel = this.client?.states?.[ef.selector]?.state;
      const mapped = ef.map && sel != null ? ef.map[sel] : null;
      if (mapped) return mapped;
    }
    return this._config.entity;
  }
  // Joins the shared blur layer like an HkBase card would (hk-base.js
  // glassJoin); this card does not extend HkBase.
  connectedCallback() {
    if (super.connectedCallback) super.connectedCallback();
    // ON SOMEONE ELSE'S DASHBOARD, in HA's light theme: the light-tone tokens
    // (hk-base.js place/tone), as an HkBase card gets them -- this card does
    // not extend HkBase. Inside another HK card it inherits that card's.
    if (window.hkCards && window.hkCards.place) {
      window.hkCards.place(this);
      if (window.hkCards.flatSurface) window.hkCards.flatSurface(this, 'control');
      if (this.client && window.hkCards.tone) window.hkCards.tone(this, this.client);
    }
    // A bare control draws no plate, so it has nothing for the blur to cut.
    if (this._config && this._config.bare) return;
    if (window.__hkGlassCards) {
      window.__hkGlassCards.add(this);
      if (window.hkGlass) window.hkGlass.changed(this, true);
    }
  }
  disconnectedCallback() {
    if (super.disconnectedCallback) super.disconnectedCallback();
    if (window.__hkGlassCards && window.__hkGlassCards.delete(this) && window.hkGlass) {
      window.hkGlass.changed(this, false);
    }
  }
  // THE ACTION PORT of this card's client: the real call in Home Assistant,
  // `commands_disabled` in Mantel.
  _actions() {
    const c = this.client;
    return c ? c.actions : null;
  }
  _svc(...args) {
    const act = this._actions();
    if (!act) return Promise.reject(new Error("not connected"));
    return act.callService(...args);
  }
  // EACH NEW CLIENT, through the host adapter's entry (below the class).
  _onClient(client) {
    if (!client) return;
    if (window.hkCards && window.hkCards.tone) window.hkCards.tone(this, client);
    const id = this._entityId();
    const s = client.states[id];
    // The resolved id is part of the signature: switching speakers can leave
    // state and attributes looking identical (two idle HomePods), and without
    // the id in here the card would keep drawing the previous speaker.
    // (Extra Large's Outside reading is another entity's: in the signature so the face is drawn again when it moves)
    const signature = JSON.stringify([id,s?.state,s?.attributes,window.hkSettings?.rendering?.(),this.getAttribute("size") === "XL" ? this._outsideTemp() : 0]);
    if (signature !== this._signature) {
      this._signature = signature;
      // NOT UNDER A FINGER: a redraw rebuilds the dial, and with it the
      // pointer capture -- the drag would stop mid-gesture. It waits for the
      // lift (the dial's pointerup draws whatever arrived meanwhile).
      if (this._dragging) { this._deferred = true; return; }
      this._render();
    }
  }
  getCardSize(){ return this._domain()==="climate" ? 5 : 2; }
  _domain(){ return this._config.control || String(this._entityId()||"").split(".")[0]; }
  _state(){ return this.client?.states?.[this._entityId()]; }
  _name(){
    return this._config.name || this._state()?.attributes?.friendly_name || this._entityId();
  }
  _esc(v){ return window.hkCards.esc(v); }
  _pretty(v){
    const map={heat_cool:"Auto",heat:"Heat",cool:"Cool",off:"Off",auto:"Auto",on:"On",none:"None",time_of_use:"Time of Use",self_powered:"Self Powered",scheduled:"Scheduled",high_demand:"High Demand",
      heat_pump:"Heat Pump",electric:"Electric",eco:"Eco",open:"Open",closed:"Closed"};
    return map[v] || String(v??"Unavailable").replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());
  }
  // A NUMBER'S RANGE, COMPACT: "500–7200 W" wraps to three lines in a
  // 226 px slider on an iPad held upright. Watts reaching a kilowatt read
  // in kW ("0.5–7.2 kW"); the line never wraps (CSS ellipsis).
  // THE VALUE BESIDE A SLIDER, in the same kW as its range caption once it
  // reaches a kilowatt: "2.5 kW", not "2,500 W". Three sliders across a
  // 932 px page cut "Charging Speed" to "Charging S..." beside the longer
  // figure.
  _valueText(v, unit){
    if(unit==="W" && Number.isFinite(v) && Math.abs(v)>=1000) return `${String(Math.round(v/100)/10)} kW`;
    return `${Number(v).toLocaleString()} ${unit}`;
  }
  _rangeText(min, max, unit){
    const lo=Number(min), hi=Number(max);
    if(unit==="W" && Number.isFinite(lo) && Number.isFinite(hi) && hi>=1000){
      const kw=v=>String(Math.round(v/100)/10);
      return `${kw(lo)}–${kw(hi)} kW`;
    }
    return `${min}–${max} ${unit}`;
  }
  _icon(domain){
    // config.icon wins; otherwise the upstream per-domain default.
    if (this._config && this._config.icon) return this._config.icon;
    return {select:"mdi:calendar-sync",number:"mdi:tune-variant",switch:"mdi:power",valve:"mdi:water-pump",water_heater:"mdi:water-boiler"}[domain] || "mdi:home";
  }
  _accent(){
    // The palette's `accent` variant (hkCards.PALETTE, hk-base.js): the same
    // names as the pills, so a control and the pills beside it can be given
    // the same colour by name. A raw CSS colour is passed through untouched.
    var c = this._config && this._config.color;
    if (!c) return null;
    return window.hkCards.PALETTE.accent[String(c).toLowerCase().trim()] || c;
  }
  // A tall tile's height (hk-base.js TILE.tall). This card does not need
  // hk-base to draw, so before it loads: the height it has always had.
  _tallPx(){ var C=window.hkCards; return (C && C.TILE ? C.TILE.tall : 152) + "px"; }
  _baseCss(){
    // THE SAME GLASS AS EVERY OTHER PLATE. A card that paints its own
    // gradient, rim and per-card backdrop-filter ignores the Glass look and,
    // in blur mode, runs its own blur beside cards that share one layer.
    // hkCards.M is the material; the marker in M.glass is what lets
    // hk-glass.js cut the shared layer to this plate (see connectedCallback).
    // No stand-in values for a missing hkCards: _render waits for it.
    const M = window.hkCards.M;
    return `
      /* a tile in a grid: its cell's width (100% here is the grid AREA,
         without the 4 px margins every grid child has, so it ran 8 px wide) */
      :host([data-tilel]){width:auto}
      :host{display:block;width:100%;box-sizing:border-box;font-family:var(--paper-font-body1_-_font-family,-apple-system,BlinkMacSystemFont,"SF Pro Display",sans-serif)}
      *{box-sizing:border-box}
      .surface{width:100%;color:${window.hkCards.v('ink')};${window.hkCards.plate('panel')};overflow:hidden}
      .media-bare.off,.surface.off{opacity:.35;pointer-events:none}
      .surface.bare{background:none;border:0;box-shadow:none;border-radius:0;padding-left:0;padding-right:0;overflow:visible}
      .surface.bare .head,.surface.bare .tstat-name,.surface.bare .tstat-sub{display:none}
      .surface.bare.tstat{padding:0}
      .head{display:flex;align-items:center;gap:12px;min-width:0}
      /* the name and the value 8 px apart, not 12: three sliders across a
         932 px page left "Charging Speed" 3 px short beside "2.5 kW" */
      .head .titles{margin-right:-4px}
      .glyph{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:var(--hk-accent,rgba(255,159,10,.96));flex:0 0 42px;line-height:0}.glyph hk-icon{display:block;line-height:0}
      .glyph hk-icon{width:23px;height:23px;--mdc-icon-size:23px;color:white}
      .titles{min-width:0;flex:1}
      .name{font-size:17px;line-height:1.12;font-weight:720;letter-spacing:-.25px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .sub{font-size:12.5px;line-height:1.2;font-weight:540;color:${window.hkCards.v('ink-2')};margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      button{font:inherit;color:${window.hkCards.v('ink')};border:0;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
      button:active{transform:scale(.96);filter:brightness(.92)}
      /* (the glow rule, 2026-11-22: every word on a plate glows; a button's own text-shadow is none, so it inherits the plate's. This card is
         not HkBase's and never had BASE_CSS's) */
      button{text-shadow:inherit}
      .segment{height:46px;border-radius:14px;background:${window.hkCards.v('key')};font-size:13px;font-weight:680;padding:0 12px;transition:.15s ease}
      .segment.active{background:var(--hk-accent,rgba(255,159,10,.96));color:#fff;box-shadow:0 5px 14px rgba(255,130,0,.23)}
      .segments{display:grid;gap:8px}
    `;
  }
  // THE CHOICES ARE HK'S SEGMENTED CONTROL (hk-base.js segCss), the
  // calendar's and the Energy tabs': a select's options, a valve's Open /
  // Close, a water heater's and a thermostat's modes -- once separate pills,
  // the chosen one orange
  _segCss(){
    const C=window.hkCards;
    if(!C||!C.segCss) return "";
    // more than five choices is not a segmented control (Apple's rule too):
    // a wrapping grid of them, the chosen one white as in the capsule
    return C.segCss(".option-row:not(.many)",{on:".active",fill:true,font:"13px"}) +
      ".option-row.many{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:6px}" +
      ".option-row.many .segment{height:40px;border-radius:20px;background:" + window.hkCards.v('key') + ";font-size:13px;font-weight:600;padding:0 10px;" +
      "white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".option-row.many .segment.active{background:#fff;color:#1c1c1e;box-shadow:none;text-shadow:none}" +
      // EVERY ONE 44 px (the user: one height everywhere), the thermostat's
      // fan row too -- smaller text says it is the secondary one
      C.segCss(".tstat-modes",{on:".active",fill:true,font:"var(--hk-tstat-seg-font,12.5px)"}) +
      C.segCss(".tstat-fan",{on:".active",fill:true,font:"var(--hk-tstat-fan-font,11.5px)"}) +
      ".option-row .segment,.tstat-modes .segment,.tstat-fan .segment{transform:none;filter:none}" +
      // WORDS WHOLE (2026-11-07, the owner's water heater: "Deman / d"): a mode's name breaks between its words, never
      // inside one; five or more a size smaller, with less inset, so "Demand" and "Electric" fit a fifth of the row
      ".tstat-modes .segment,.tstat-fan .segment{overflow-wrap:normal;word-break:normal;hyphens:none}" +
      ".tstat-modes.many .segment{padding:0 2px;font-size:min(var(--hk-tstat-seg-font,12.5px),12.5px);letter-spacing:-.1px}";
  }
  _render(){
    if(!this.client || !this._config) return;
    // hk-base.js FIRST. This card is its own Lovelace resource and can run
    // before hk-base.js, whose material, palette and escaper it draws with.
    // Until that has run, draw nothing and wait for hk-cards-ready -- the
    // wait every HkBase card makes before it is even defined. A first frame
    // painted from stand-ins would be kept: the gate in `_onClient` holds a
    // frame until the entity changes.
    const C = window.hkCards;
    if(!C || !C.register){
      if(!this._waitCards){
        this._waitCards = true;
        window.addEventListener("hk-cards-ready", () => { this._waitCards = false; this._render(); }, { once: true });
      }
      return;
    }
    // (the kit's thermostat, _renderKit; the older drawing below only where the kit draws none)
    if (this._kitOn()) { if (this._renderKit()) return; } else if (window.hkKit) window.hkKit.forget(this);
    const domain=this._domain(), s=this._state();
    let body="";
    if(domain==="climate") {
      body=this._climate(s);
      // Use the same positioned plate element as its neighbouring cards.
      // A plain div did not consistently participate in Safari's glass
      // compositing when this control lived inside a swipe page.
      body=body.replace('<div class="surface', '<hk-plate class="surface').replace(/<\/div>\s*$/, '</hk-plate>');
    }
    else if(domain==="number") body=this._number(s);
    else if(domain==="select") body=this._select(s);
    else if(domain==="switch") body=this._switch(s);
    else if(domain==="valve") body=this._valve(s);
    else if(domain==="water_heater") body=this._waterHeater(s);
    else if(domain==="media_player") body=this._media(s);
    else body=`<div class="surface compact"><div class="name">${this._esc(this._name())}</div><div class="sub">Unsupported control</div></div>`;
    // `bare` beyond media: inside a detail sheet (hk-detail.js) the sheet is
    // the plate and names the entity, so the control drops its own surface
    // and its name/header.
    if (this._config.bare && domain !== "media_player") body = body.replace('class="surface', 'class="surface bare');
    if(domain!=="media_player") this._prog = null;
    // the choice slides across the redraw (hk-base.js segBefore / segAfter)
    const HC=window.hkCards, SEGS=".option-row:not(.many),.tstat-modes,.tstat-fan", ON=".segment.active";
    const before=HC&&HC.segBefore?HC.segBefore(this.shadowRoot,SEGS,ON):null;
    this.shadowRoot.innerHTML=`<style>${this._baseCss()}${this._extraCss()}${this._segCss()}${HC?.flatCss ? HC.flatCss() : ''}</style>${body}`;
    if(before&&HC.segAfter) HC.segAfter(this.shadowRoot,SEGS,ON,before);
    this._progRun();
    var _a=this._accent();
    if(_a) this.style.setProperty("--hk-accent",_a); else this.style.removeProperty("--hk-accent");
    this._bind();
    if (window.hkGlass) window.hkGlass.rendered(this);
  }
  // THE BAR ADVANCES ON THE CLOCK, NOT FROM WHEN IT WAS PUT ON THE PAGE
  // (2026-10-11). It was a CSS animation started at the position with a
  // negative delay -- and a CSS animation starts over whenever its element
  // is taken off the page and put back (or hidden): back on Home, the docked
  // bar's card -- not drawn again, nothing about the song having changed --
  // ran its fill from where the song was when it was last DRAWN, while the
  // time beside it was right (the user, on the tablets: "it starts at the
  // beginning"; measured headless: 102 px on Lights, 80 px back on Home).
  // A script animation is not ended by its element leaving the page: it
  // keeps the document's time, so whenever the bar is shown it is where the
  // song is. Quarter-second steps (each a frame drawn; continuous it drew
  // every frame, 2026-10-11 d42f5b30). Not `fill: forwards` -- one held at
  // its end stays in effect, and would keep a card taken off for good alive;
  // at the end the static position shows, until the next song draws it.
  _progRun(){
    if(this._progAnim){ try{ this._progAnim.cancel(); }catch(e){} this._progAnim = null; }
    const P = this._prog, f = P && this.shadowRoot && this.shadowRoot.querySelector && this.shadowRoot.querySelector(".prog-fill");
    if(!f || typeof f.animate !== "function") return;
    if(window.hkSettings?.rendering?.().flat) return;
    try{ if(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; }catch(e){}
    // ITS WIDTH, NOT A TRANSFORM (2026-11-01, the owner's screen recording: the Home Grid's music block flickering).
    // A transform runs on the compositor, and Safari then lifts whatever is drawn over that layer -- the transport
    // keys under it -- into one more layer, decided again at every step: a darker band behind the keys, on and
    // off four times a second. The width is painted, never a layer; the track holds its layout to itself.
    const an = f.animate([{ width: "0%" }, { width: "100%" }],
      { duration: P.dur*1000, easing: `steps(${Math.max(1,Math.ceil(P.dur*4))})` });
    an.currentTime = Math.min(P.dur*1000, P.pos*1000 + (Date.now()-P.at));
    this._progAnim = an;
  }
  _extraCss(){
    return `
      /* NO BACKTICKS IN THIS BLOCK. _extraCss() and _baseCss() are template
         literals, so a backtick in prose here terminates the string and the
         whole module fails to parse -- the cards render as red error boxes with
         no message anywhere. Quote code with plain quotes.

         HOME APP THERMOSTAT. An open-bottom 270-degree ring with the comfort
         band drawn between the two setpoints, the reading in the middle, and
         the mode row underneath -- which is what the Home app shows and what
         HA's own thermostat card does not.
         touch-action:pan-y, NOT none. With the default a tablet weighs the
         first few pixels as a possible page scroll and the handle lags, which
         argues for none -- but none means the ELEMENT claims every gesture, so
         a vertical scroll that starts anywhere on a 300x258 dial drags a
         setpoint instead of scrolling the page. Stacked sliders have the same
         bug on a smaller target.

         pan-y reserves only the VERTICAL axis for the page. A gesture that
         starts with any horizontal component is still the ring's immediately,
         with no lag -- and once the browser has awarded it, the ring receives
         the whole 2D path including vertical, so a circular drag works
         normally. What is given up is starting an adjustment with a dead
         straight vertical stroke; that scrolls, which is the right answer
         far more often than it is the wrong one. */
      .tstat{padding:20px 20px 16px;display:flex;flex-direction:column;align-items:center;gap:2px}
      /* The grid dial shares the card's insets. Its face stays inside the
         open centre, and the modes anchor to the foot rather than floating. */
      :host([size]){height:100%;--hk-tstat-val:clamp(22px,calc(var(--hk-tstat-ring) * .15),36px)}
      :host([size]) .surface.tstat{height:100%;padding:${window.hkCards.blockPad(window.hkCards.CARD.pad)};padding-bottom:calc(var(--hk-pad-b, 20px) + var(--hk-pager-safe,0px));gap:0;align-items:stretch}
      :host([size]) .tstat-name{${window.hkCards.typeCss('headline')};text-align:left;line-height:21px}
      :host([size]) .tstat-sub{${window.hkCards.typeCss('caption')};line-height:18px;margin-top:4px;white-space:normal;text-align:left}
      :host([size]) .tstat-wrap{align-self:center;flex:none;margin:auto 0}
      :host([size]) .tstat-val{white-space:nowrap;letter-spacing:-.6px}
      :host([size]) .tstat-cap{${window.hkCards.typeCss('micro')};letter-spacing:.3px}
      :host([size]) .tstat-act{${window.hkCards.typeCss('micro')};margin-top:4px}
      :host([size]) .tstat-face{bottom:auto;height:100%;padding-top:8px}
      :host([size]) .ring .hit{stroke-width:64px}
      :host([size]) .tstat-modes{margin-top:10px;flex:none}
      :host([size]) .tstat-fan{display:none}
      /* T (one column, two rows): the DIAL is the block. The name is its
         heading and the way to the full sheet ("Main Floor ›", as a room
         block's name is), the reading one line under it, and the ring as
         wide as the block -- into the side insets -- with the setpoint the
         largest type on it. The mode is said on the face, not a button. */
      :host([size=T]){--hk-tstat-ring:min(100cqw - var(--hk-pad-l,10px) - var(--hk-pad-r,10px), (100cqh - 64px - var(--hk-pager-safe,0px)) * 1.163);
        --hk-tstat-val:clamp(26px,calc(var(--hk-tstat-ring) * .17),42px)}
      :host([size=T]) .tstat-modes{display:none}
      :host([size=T]) .tstat-name{all:unset;position:relative;display:flex;align-items:center;gap:5px;min-width:0;max-width:100%;
        cursor:pointer;-webkit-tap-highlight-color:transparent;${window.hkCards.typeCss('headline')};line-height:21px;color:${window.hkCards.v('ink')}}
      :host([size=T]) .tstat-name span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      :host([size=T]) .tstat-name i{font-style:normal;opacity:.62;flex:none}
      :host([size=T]) .tstat-name::after{content:"";position:absolute;left:-6px;right:-6px;top:-12px;bottom:-12px}
      :host([size=T]) .tstat-name:focus-visible{outline:2px solid ${window.hkCards.v('ink-2')};outline-offset:4px;border-radius:${window.hkCards.R.small}px}
      :host([size=T]) .tstat-sub{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
      :host([size=T]) .tstat-wrap{align-self:center;width:var(--hk-tstat-ring);max-width:none}
      :host([size=T]) .tstat-face{padding-top:4px}
      :host([size=T]) .tstat-act{${window.hkCards.typeCss('caption')};margin-top:2px}
      :host([size=L]){--hk-tstat-ring:min(100cqw - 44px, (100cqh - 138px - var(--hk-pager-safe,0px)) * 1.163)}
      .tstat-name{font-size:19px;font-weight:730;letter-spacing:-.4px;text-align:center;
        white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
      .tstat-sub{font-size:13.5px;font-weight:560;color:${window.hkCards.v('ink-2')};margin-top:2px}
      .ring{width:100%;max-width:var(--hk-tstat-ring,300px);touch-action:pan-y;user-select:none;cursor:pointer;display:block;margin:2px 0 0}
      .ring .hit{fill:none;stroke:transparent;stroke-width:54px;stroke-linecap:round}
      .ring .trk{fill:none;stroke:${window.hkCards.v('line-strong')};stroke-width:22px;stroke-linecap:round}
      :host([hk-flat="light"]) .ring .trk{stroke:${window.hkCards.v('key')}}
      .ring .bnd{fill:none;stroke-width:22px;stroke-linecap:round}
      .ring .kn{fill:#fff;stroke:rgba(0,0,0,.18);stroke-width:1px}
      .ring .cur{fill:${window.hkCards.v('ink')}}
      /* The centre block is HTML over the SVG rather than <text>: it needs the
         same font stack and tabular figures as the rest of the dashboard, and
         SVG text does not inherit either reliably inside a shadow root. */
      .tstat-face{position:absolute;left:0;right:0;top:0;bottom:0;display:flex;
        flex-direction:column;align-items:center;justify-content:center;pointer-events:none}
      .tstat-wrap{position:relative;width:100%;max-width:var(--hk-tstat-ring,300px)}
      /* The --hk-tstat-* variables let a host size the dial and its rows (the
         detail sheet's wide thermostat fills a 400 px column); unset, every
         value is what it always was. */
      .tstat-cap{font-size:11px;font-weight:730;letter-spacing:1.1px;text-transform:uppercase;
        color:${window.hkCards.v('ink-2')}}
      .tstat-val{font-size:var(--hk-tstat-val,46px);font-weight:600;letter-spacing:-2px;line-height:1.04;
        font-variant-numeric:tabular-nums;margin-top:2px}
      .tstat-act{font-size:13px;font-weight:680;margin-top:4px}
      .tstat-modes{width:100%;margin-top:var(--hk-tstat-gap,14px)}
      /* The SELECTED pill is a solid white plate with dark text, which is the
         selection language every other pill on these dashboards uses
         (segments, area toggles, the Speakers row). An inherited
         --hk-accent orange would make Auto shout, and worse, "selected" would
         be a different colour here than three inches away on the same page. */

      /* Fan is secondary to mode, and looks like a peer at full segment size --
         two enormous pills under four smaller ones. */
      .tstat-fan{margin-top:var(--hk-tstat-fan-gap,6px);width:100%}
      /* THE RING ALONE (--hk-tstat-rows: none, 2026-10-24): a sheet on a short
         screen draws the modes and the fan in its own column, beside the ring */
      .surface.tstat .tstat-modes,.surface.tstat .tstat-fan{display:var(--hk-tstat-rows, flex)}
      .compact{padding:17px 18px;min-height:118px}
      /* layout: tile -- the Energy page's plate: a tall tile's height
         (hk-base.js TILE.tall), its 20/22 insets, the slider resting 24 px
         above the bottom (the EcoFlow page) */
      .compact.tilel{box-sizing:border-box;height:${this._tallPx()};padding:20px 22px 24px;display:flex;flex-direction:column}
      .compact.tilel .range-wrap{margin-top:auto;padding:0 2px}
      .compact .glyph{width:38px;height:38px;flex-basis:38px}.compact .glyph hk-icon{width:21px;height:21px;--mdc-icon-size:21px}
      .value{font-size:21px;font-weight:720;letter-spacing:-.35px;margin-left:auto;white-space:nowrap}
      .range-wrap{display:grid;grid-template-columns:minmax(0,1fr);align-items:center;margin-top:14px;touch-action:pan-y;cursor:pointer;-webkit-tap-highlight-color:transparent}
      .prog-track{height:6px;border-radius:4px;background:${window.hkCards.v('line-strong')};overflow:hidden;margin:2px 0 7px;contain:layout paint}
      /* THE FILL SLIDES IN, IT DOES NOT GROW: full width, moved by a transform
         (the track's overflow clips it; its rounded right end is its own).
         Animating width laid the page out again every frame -- 60 style
         recalcs and layouts a second for as long as music played (measured
         headless: 301 in 3 s; a transform, none). Its STEPS are a quarter
         second each: the edge moves by about a pixel per step, so it reads
         as smooth, and the compositor draws a frame only when a step changes
         -- 4 a second, where a linear transform still drew 60. */
      .prog-fill{width:100%;height:100%;border-radius:4px;background:var(--hk-accent,${window.hkCards.v('track-fill')})}
      .prog-times{display:flex;justify-content:space-between;font-size:12px;font-weight:600;
        letter-spacing:.2px;color:${window.hkCards.v('ink-2')};margin-bottom:4px;font-variant-numeric:tabular-nums}
      /* appearance:none ON THE INPUT, not just on the thumb.
         Without it the engine still draws its NATIVE slider (that is what
         accent-color paints) and then paints our ::-webkit-slider-runnable-track
         on top -- two tracks, which shows as a dark rim around the bar.
         It is also why the thumb can sit correctly in desktop Chrome and visibly
         low in an Android WebView: the thumb's margin-top is measured against
         the track box, and the two engines disagree about what that box is
         until the native appearance is off. Nothing here is per-platform;
         turning the native widget off makes both deterministic.
         No accent-color either -- it only ever affects the native one. */
      /* touch-action:pan-y IS THE FIX FOR "SCROLLING MOVES THE SLIDER": a
         scroll that happens to catch a slider must not move it.

         A native range's UA touch-action is 'manipulation', which means the
         ELEMENT claims every drag -- so a vertical scroll that happens to
         start on the track is a horizontal-slider drag as far as the browser
         is concerned, and the value moves. On a page of stacked controls that
         is most of the screen.

         'pan-y' hands VERTICAL panning back to the page and keeps everything
         else for the element: a vertical drag scrolls and never touches the
         value, a horizontal drag still slides. Same trick as the 'pan-x' on
         hk-row-card, mirrored -- that row handles horizontal so it gives
         vertical away; a slider handles horizontal so it gives vertical away.

         WORSE THAN THE SCENE PILLS THIS MIRRORS: a pill only LOOKS activated,
         a slider writes a value to the home.

         NO BACKTICKS IN THIS COMMENT. All of this CSS lives inside a JS
         TEMPLATE LITERAL, so a backtick closes the string -- the words above
         in backticks throw "SyntaxError: Unexpected identifier 'manipulation'"
         and take every card in this file out: hk-slider, hk-control,
         hk-thermostat and hk-media-control all stop being defined, and a row
         of sliders renders NOTHING. A new Function(src) check catches it. */
      input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:var(--hk-range-h,28px);margin:0;padding:0;background:transparent;border:0;outline:none;touch-action:pan-y;pointer-events:none}
      input[type=range]::-webkit-slider-runnable-track{height:8px;border-radius:5px;border:0;background:${window.hkCards.v('line-strong')}}
      input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:26px;height:26px;margin-top:-9px;border-radius:50%;border:0;background:#fff;box-shadow:0 3px 10px rgba(0,0,0,.25)}
      input[type=range]::-moz-range-track{height:8px;border-radius:5px;border:0;background:${window.hkCards.v('line-strong')}}
      input[type=range]::-moz-range-thumb{width:26px;height:26px;border-radius:50%;border:0;background:#fff;box-shadow:0 3px 10px rgba(0,0,0,.25)}
      /* The filled part. The native slider drew this for free; with appearance
         off it has to be explicit. --hk-fill is set per render from the value. */
      input[type=range].filled::-webkit-slider-runnable-track{
        background:linear-gradient(to right,${window.hkCards.v('accent')} 0 var(--hk-fill,0%),${window.hkCards.v('line-strong')} var(--hk-fill,0%) 100%)}
      input[type=range].filled::-moz-range-track{
        background:linear-gradient(to right,${window.hkCards.v('accent')} 0 var(--hk-fill,0%),${window.hkCards.v('line-strong')} var(--hk-fill,0%) 100%)}
      .option-row{margin-top:14px}
      .toggle{height:46px;min-width:116px;border-radius:23px;padding:0 18px;background:${window.hkCards.v('key')};font-size:14px;font-weight:720}
      .toggle.on{background:rgba(48,209,88,.96);color:#fff}
      .water-modes{--count:3}
      /* bare: no plate, no padding. For the Play Music page, where this control
         sits INSIDE the now-playing card and the glass it would otherwise draw
         is already there, one layer down. */
      .media-bare{width:100%}
      .media-bare .prog-track{margin:0 0 6px}
      .media-bare .range-wrap{margin-top:8px}
      /* A lone part owns no inter-part spacing -- see _media's parts option.
         NO BACKTICKS IN HERE: this CSS is a template literal. */
      .media-bare.only-vol .range-wrap{margin-top:0}
      .media-bare.only-prog .prog-track{margin-top:0}
      /* THE THIN LINE (2026-11-09, the owner: "Volume is more important than the progress bar for these cards"): a player
         with no room for both full-size says so through --hk-prog-thin (hk-np-strip.js; the Now Playing block's Wide, and
         Tall and Large on a tile) -- the progress a read-only line, no times; the volume keeps its slider. NO BACKTICKS. */
      .media-bare.only-prog .prog-track{height:var(--hk-prog-h,6px);margin-bottom:var(--hk-prog-gap,6px)}
      .media-bare.only-prog .prog-times{display:var(--hk-prog-times,flex)}
      /* EVERY PLAYER'S BARS, as the screensaver's music slide draws them (2026-11-07, the owner: "use the progress and
         volume sliders from the screensaver slides for the cards ... They don't need to be purple"): the ink on a quiet
         track, not the accent; the volume's track 6 px under a 22 px knob. The player says which ink (--hk-media-ink:
         white over its cover, the look's own on a plain card). NO BACKTICKS IN HERE. */
      .media-bare .prog-fill{background:var(--hk-media-ink,${window.hkCards.v('ink')})}
      .media-bare .prog-track{background:var(--hk-media-track,${window.hkCards.v('line-strong')})}
      .media-bare input[type=range]::-webkit-slider-runnable-track{height:6px;border-radius:3px}
      .media-bare input[type=range]::-moz-range-track{height:6px;border-radius:3px}
      .media-bare input[type=range]::-webkit-slider-thumb{width:22px;height:22px;margin-top:-8px;box-shadow:0 1px 6px rgba(0,0,0,.3)}
      .media-bare input[type=range]::-moz-range-thumb{width:22px;height:22px;box-shadow:0 1px 6px rgba(0,0,0,.3)}
      .media-bare input[type=range].filled::-webkit-slider-runnable-track{
        background:linear-gradient(to right,var(--hk-media-ink,${window.hkCards.v('ink')}) 0 var(--hk-fill,0%),var(--hk-media-track,${window.hkCards.v('line-strong')}) var(--hk-fill,0%) 100%)}
      .media-bare input[type=range].filled::-moz-range-track{
        background:linear-gradient(to right,var(--hk-media-ink,${window.hkCards.v('ink')}) 0 var(--hk-fill,0%),var(--hk-media-track,${window.hkCards.v('line-strong')}) var(--hk-fill,0%) 100%)}
      /* phone_times: false -- no times on a phone, the bar's progress a
         plain line under the song (as a phone's mini player) */
      @media (max-width:${window.hkCards.BP.phone}px){
        .media-bare.no-phone-times .prog-times{display:none}
        .media-bare.no-phone-times .prog-track{margin:0;height:4px}
      }
      /* BIG NUMBER (2026-10-30, docs/phase11/HOMEVIEW-LOOK.md Phase C), measured
         off HomeView in a Large block: the number 31 % of the block tall and
         centred 42.7 % down; the foot centred 86 % down, 7 % in from each side,
         the arrows (58 px, about 32 px of ink) level with the name and room.
         Heat and cool: both targets, at about 0.62 of it. The name and room
         are the Centred tiles' (hk-base.js TILE.centred). Extra Large (the
         widget mock-up, 2026-10-31) draws the same face in its left part
         (.face, a size container of its own, so its numbers are Large's). */
      :host([size]) .surface.big{height:100%}
      /* (Big Number on a page or in a sheet -- bigpage, _climate: square, as a Large block) */
      :host([bigpage]){display:block;aspect-ratio:1/1}
      :host([bigpage]) .surface.big{height:100%}
      .surface.big{position:relative;container-type:size;box-sizing:border-box;padding:0}
      .big .face{position:absolute;inset:0;container-type:size}
      .big .bn{position:absolute;left:0;right:0;top:42.7%;translate:0 -50%;text-align:center;color:${window.hkCards.v('ink')};
        font-weight:500;letter-spacing:-.03em;font-variant-numeric:tabular-nums;font-size:min(44cqh,44cqw);line-height:1;
        user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
      .big.range .bn{font-size:min(28cqh,24cqw)}
      /* (three digits -- a water heater's 120 -- the range's size, the digits the thermostat's own height, and spaced by their own
         ink: a tabular 1 is a full digit wide and pushed "120" off center; the owner, 2026-11-10: "too big and not centered") */
      .big .bn.long{font-size:min(28cqh,24cqw);font-variant-numeric:proportional-nums}
      .big.idle .bn{font-size:min(24cqh,30cqw)}
      /* THE PICKED TARGET in heat and cool: a dot under its digits, not a rule
         (the owner, 2026-10-30: "not a fan of the line under 66"); the dash
         between the two half an en dash, drawn, not the font's */
      /* (inline-block, 2026-11-07, the review: the dot is centered on the picked number's own box, not an inline fragment of it; the
         number and the arrows' row centered by translate, not transform: Flat takes a pressed box's transform, and they dropped
         half their height under a finger, 2026-11-10) */
      .big .pk{all:unset;display:inline-block;cursor:pointer;padding:0 .04em}
      .big .bn .pk.sel::before{content:"";position:absolute;left:50%;bottom:-.06em;width:.075em;height:.075em;min-width:8px;min-height:8px;
        transform:translateX(-50%);border-radius:50%;background:${window.hkCards.v('ink')}}
      .big .ds{display:inline-block;width:.26em;height:.065em;min-height:4px;border-radius:calc(.065em / 2);background:currentColor;vertical-align:.3em;margin:0 .07em}
      .big .pk:focus-visible,.big .ar:focus-visible,.big .nm:focus-visible{outline:2px solid ${window.hkCards.v('ink-2')};outline-offset:2px}
      /* THE FOOT: the arrows out toward the corners and a gap each side, so a
         long name has room between them ("Downstairs Ecobee Thermostat"),
         on two lines before it is cut */
      .big .ft{position:absolute;left:4%;right:4%;top:86%;translate:0 -50%;display:grid;grid-template-columns:58px minmax(0,1fr) 58px;column-gap:12px;align-items:center}
      .big .ar{all:unset;box-sizing:border-box;width:58px;height:58px;border-radius:50%;display:grid;place-items:center;color:${window.hkCards.v('ink')};
        cursor:pointer;-webkit-tap-highlight-color:transparent}
      .big .ar:active{background:${window.hkCards.v('key')}}
      .big .ar[disabled]{opacity:.35;cursor:default}
      /* (each target a little past its ink: a finger's 44 px, the Tall arrows and a target's digits) */
      .big .ar,.big .pk,.big .nm{position:relative}
      .big .ar::after{content:"";position:absolute;left:-4px;right:-4px;top:-4px;bottom:-4px}
      .big .pk::after{content:"";position:absolute;left:-2px;right:-2px;top:-10px;bottom:-10px}   /* (2 out, not 6: the two targets of a range keep 8 px clear of each other, 2026-11-08) */
      .big .nm::after{content:"";position:absolute;left:-4px;right:-4px;top:-6px;bottom:-6px}
      .big .ft .ar::after,.big .ft .nm::after{left:0;right:0}   /* (Large's foot keeps its 12 px between the keys clear, 2026-11-08) */
      .big .ar svg{width:58px;height:58px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
      .big .nm{all:unset;position:relative;min-width:0;display:flex;flex-direction:column;align-items:center;text-align:center;cursor:pointer;-webkit-tap-highlight-color:transparent}
      .big .nm b,.big .nm i{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .big .nm b{white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere}
      .big .nm b{font-size:${window.hkCards.TILE.centred.square.name}px;font-weight:600;line-height:${window.hkCards.TILE.centred.square.line}px;letter-spacing:-.3px;color:${window.hkCards.v('ink')}}
      .big .nm i{font-style:normal;font-size:${window.hkCards.TILE.centred.square.sub}px;font-weight:400;line-height:${window.hkCards.TILE.centred.square.line}px;color:${window.hkCards.v('ink-2')}}
      /* (in a sheet -- bare: its header names the thermostat -- a face too narrow for the name between the arrows keeps the
         arrows and leaves the name out: an Apple HomeView's sheet, 2026-11-25, where it came out "Do / W... / H...") */
      @container (max-width:230px){.surface.bare.big .ft .nm{visibility:hidden}}
      /* SMALL AND TALL (2026-10-31, the owner's notes on the widget mock-up):
         a column inside the block's inset -- the target(s), Tall's row of
         modes, then the foot: the arrows either side of the name, and under
         it the mode and the reading ("Heat · 66°"). The number takes the
         room the foot leaves and sits in the middle of it, the same space
         above and below; on a tile cell (196 x 150) it is smaller by the
         same rule. */
      .big .in{position:absolute;inset:0;box-sizing:border-box;padding:${window.hkCards.blockPad(window.hkCards.CARD.pad)};display:flex;flex-direction:column;min-height:0}
      .big .tg{flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;gap:12px;color:${window.hkCards.v('ink')};
        user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
      .big .one{display:flex;flex-direction:column;align-items:center;min-width:0}
      .big .one b,.big .tt b{font-weight:500;letter-spacing:-.03em;line-height:1;font-variant-numeric:tabular-nums}
      :host([size=S]) .big .one b{font-size:min(78px,calc((100cqh - var(--hk-pad-t,18px) - var(--hk-pad-b,18px) - 44px) * .72),48cqw)}
      :host([size=S]) .big .one.long b{font-size:min(56px,calc((100cqh - var(--hk-pad-t,18px) - var(--hk-pad-b,18px) - 44px) * .6),30cqw)}
      /* (2026-11-09, the owner, on the colored capitals: "Fix it") the Heat / Cool label in Title Case, the secondary gray, 13 / 600; the mode's color
         only as a small dot before the word */
      .big .one small,.big .tt small{font-size:13px;font-weight:600;letter-spacing:0;text-transform:none;line-height:16px;color:${window.hkCards.v('ink-2')};display:inline-flex;align-items:center;gap:6px}
      .big .heat small::before,.big .cool small::before{content:"";width:8px;height:8px;border-radius:50%;flex:none}
      .big .heat small::before{background:${window.hkCards.ACCENTS.orange}}.big .cool small::before{background:${window.hkCards.ACCENTS.teal}}.big .tt small{text-shadow:${window.hkCards.v('glow')}}
      /* ...heat and cool: the two side by side (Small) or cool over heat
         (Tall), each label in its color, a dot under the picked one;
         a tap picks one, the arrows step it */
      .big .tt{all:unset;position:relative;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;
        padding:4px 8px;border-radius:var(--hk-inner-radius,12px);cursor:pointer;-webkit-tap-highlight-color:transparent;min-width:0}
      :host([size=S]) .big .tt{min-width:68px;min-height:60px}
      /* (THE TARGETS' DESIGNED SIZE, 2026-11-08, the stretch audit: a range's two numbers are the hero role's 44 at Small, Wide and Tall, on a
         tile cell and a square one -- never a share of the block's height) */
      .big .tt b{font-size:44px}
      :host([size=S]) .big .tg{gap:8px}
      :host([size=T]) .big .tg{flex-direction:column;align-items:center;gap:10px}
      :host([size=T]) .big .one b{font-size:min(96px,26cqh,40cqw)}
      :host([size=T]) .big .one.long b{font-size:min(66px,18cqh,28cqw)}
      :host([size=T]) .big .tt{padding:4px 2px;min-width:72px}
      /* (THE RANGE IN SMALL, WIDE AND TALL: Tall stacks them, cool over heat, between the arrows. From 2026-11-08 the two were the
         reading and the arrows moved the pair; since 2026-11-22, the owner: each target a key, as Large's -- a tap picks it, the dot
         under the picked one's digits, the arrows step it) */
      .big .tt b{position:relative}
      .big .tt.sel b::after{content:"";position:absolute;left:50%;top:calc(100% + 2px);width:7px;height:7px;translate:-50% 0;border-radius:50%;background:${window.hkCards.v('ink')}}
      .big .tt:focus-visible{outline:2px solid ${window.hkCards.v('ink-2')};outline-offset:2px}
      /* ...Tall's Mode key (2026-11-08, the owner: "the modes are too close to the temp up and down arrows... the modes get hit while using them",
         then "the modes at the top throw the card off"; any card may send more controls to its sheet): the arrows flank the target, the
         centre of weight, the name heads the block, and the modes are the thermostat sheet's -- one 44 px key on the foot opens it, a
         whole target's height from the arrows, as the dial's Mode key does */
      .big .mb{all:unset;box-sizing:border-box;flex:none;align-self:stretch;height:44px;margin-top:12px;border-radius:22px;display:grid;place-items:center;background:${window.hkCards.v('key')};color:${window.hkCards.v('ink')};
        ${window.hkCards.typeCss('headline')};cursor:pointer;-webkit-tap-highlight-color:transparent}
      .big .mb:focus-visible{outline:2px solid ${window.hkCards.v('ink-2')};outline-offset:2px}
      @container hk-cell (max-height:380px){.big .mb{margin-top:8px}:host([size=T]) .big .tt{padding:4px 2px}}
      /* ...the foot: 24 px arrows (28 on Tall) in 40 x 44 keys, each reaching 4 px outward (the face's
         ::after): 44 x 44, and the name 6 px above and below its two lines -- a finger's 44 in the block's px */
      .big .ff{flex:none;display:grid;grid-template-columns:40px minmax(0,1fr) 40px;align-items:center;min-height:44px}
      .big :is(.ff,.tgr) .ar{width:40px;height:44px;border-radius:12px;z-index:1}
      .big :is(.ff,.tgr) .ar svg{width:28px;height:28px;stroke-width:2.2}
      /* (the foot's hit areas touch and never overlap, 2026-11-08: each arrow's own 44 tall, reaching 4 px out toward the edge only,
         the name's from its own edges -- they overlapped each other by 8 px, and the arrows reached 4 px up into what is above) */
      .big :is(.ff,.tgr) .ar::after{top:0;bottom:0;right:0}.big :is(.ff,.tgr) .ar:last-child::after{left:0;right:-4px}.big :is(.ff,.hd) .nm::after{left:0;right:0}
      :host([size=S]) .big .ff .ar svg{width:24px;height:24px}
      .big :is(.ff,.hd) .nm b{${window.hkCards.typeCss('body')};font-weight:600;line-height:18px;display:block;white-space:nowrap;overflow-wrap:normal;letter-spacing:-.2px}
      :host([size=T]) .big :is(.ff,.hd) .nm b{${window.hkCards.typeCss('headline')};line-height:21px}
      .big .hd{flex:none;display:flex;justify-content:center;margin-bottom:6px}
      .big .tgr{flex:1 1 auto;min-height:0;display:flex;align-items:center;margin:0 calc(9px - var(--hk-pad-r,18px)) 0 calc(9px - var(--hk-pad-l,18px))}
      .big .tgr .tg{flex:1 1 auto;min-width:0}
      .big :is(.ff,.hd) .nm i{${window.hkCards.typeCss('caption')};font-weight:400;line-height:16px}
      /* WIDE (2026-11-07, the review): Big Number always, as Small is -- the number large over the foot (the arrows
         either side of the name) in the left part, the modes a 2 x 2 of 44 px keys at the right, as Extra Large's
         column has them; the face's and the keys' room is the block's inset, so a tile cell (150 tall) holds both */
      :host([size=W]) .big .in{right:calc(var(--hk-pad-r,18px) + 146px);padding-right:0}
      :host([size=W]) .big .one b{font-size:min(88px,calc((100cqh - var(--hk-pad-t,18px) - var(--hk-pad-b,18px) - 44px) * .8),30cqw)}
      :host([size=W]) .big .one.long b{font-size:min(60px,calc((100cqh - var(--hk-pad-t,18px) - var(--hk-pad-b,18px) - 44px) * .6),20cqw)}
      :host([size=W]) .big .tt{min-width:68px;min-height:60px}
      :host([size=W]) .big .tg{gap:8px}
      :host([size=W]) .big .ff .ar svg{width:24px;height:24px}
      /* (Wide's one Mode key, 2026-11-08, the owner: four mode circles were more controls than Wide holds, and small: the face and its arrows
         have the block, the key sits at the right on the block's middle, 44 px, and opens the sheet's modes) */
      .big .mq{position:absolute;top:var(--hk-pad-t,18px);bottom:var(--hk-pad-b,18px);right:var(--hk-pad-r,18px);width:132px;display:flex;align-items:center}
      .big .mq .mb{margin:0;width:100%;align-self:center;font-size:15px}
      /* EXTRA LARGE: the face, and the modes as a column the width of what is
         left beside it, the reading inside centred under them */
      :host([size=XL]) .big .face{right:calc(var(--hk-pad-r,18px) + 200px)}
      .big .mc{position:absolute;top:var(--hk-pad-t,18px);bottom:var(--hk-pad-b,18px);right:var(--hk-pad-r,18px);width:200px;
        display:flex;flex-direction:column;justify-content:center;gap:8px}
      /* (MODE, 2026-11-08, the owner: one gray heading style; it labels the keys, so it stays 8 px over them in the centered group) */
      ${window.hkCards.headCss('.big .mc>b')}
      .big .mc button{all:unset;position:relative;box-sizing:border-box;flex:none;height:52px;border-radius:var(--hk-inner-radius,12px);display:flex;align-items:center;justify-content:center;gap:8px;
        background:${window.hkCards.v('key')};color:${window.hkCards.v('ink')};${window.hkCards.typeCss('body')};font-weight:600;cursor:pointer;-webkit-tap-highlight-color:transparent}
      .big .mc button.on{background:#fff;color:#1c1c1e;text-shadow:none}
      .big .mc button:focus-visible{outline:2px solid ${window.hkCards.v('ink-2')};outline-offset:2px}
      .big .mc hk-icon{width:20px;height:20px;--mdc-icon-size:20px;display:block;line-height:0}
      .big .mc span{${window.hkCards.typeCss('caption')};line-height:18px;text-align:center;color:${window.hkCards.v('ink-2')};margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      @container hk-cell (max-height:380px){.big .mc button{height:44px}.big .mc span{margin-top:0}}   /* (44 px keys with the column's 8 px clear between, 2026-11-08) */
      /* ...a press and hold on the number: its modes, over the block */
      .big .modes{position:absolute;inset:0;display:none;flex-direction:column;justify-content:center;gap:8px;padding:16px;
        background:${window.hkCards.OVER.solid};border-radius:inherit}
      .big.choosing .modes{display:flex}
      :host([size=S]) .big .modes,:host([size=W]) .big .modes{display:none;grid-template-columns:1fr 1fr;align-content:center;gap:8px;padding:14px}
      :host([size=S]) .big.choosing .modes,:host([size=W]) .big.choosing .modes{display:grid}
      .big .modes .segment{flex:none;height:44px;border:0;border-radius:22px;color:${window.hkCards.v('ink')};font-size:15px;font-weight:600}
      .big .modes .segment.active{background:#fff;color:#1c1c1e;box-shadow:none;text-shadow:none}
    `;
  }
  // Fraction (0..1 of the ring) -> a point on it. The ring runs 135deg to
  // 405deg with y down, which puts the gap at the BOTTOM: f=0 bottom-left,
  // f=0.5 top, f=1 bottom-right.
  _pt(f, r) {
    var t = (135 + f * 270) * Math.PI / 180;
    return [100 + r * Math.cos(t), 100 + r * Math.sin(t)];
  }
  _arc(f0, f1, r) {
    var a = this._pt(f0, r), b = this._pt(f1, r);
    var large = (f1 - f0) * 270 > 180 ? 1 : 0;
    return `M${a[0].toFixed(2)} ${a[1].toFixed(2)} A${r} ${r} 0 ${large} 1 ${b[0].toFixed(2)} ${b[1].toFixed(2)}`;
  }
  // A WATER HEATER ON THE CLIMATE PAGE (2026-10-13): the thermostat's dial,
  // with the heater's own controls -- as its detail sheet has them
  // (hk-detail.js WaterHeaterPanel): "Heat to" its setpoint, its operation
  // modes (off first, where it can be turned off), and Away when it has it.
  // It once fell through to the climate dial and showed a thermostat's
  // Off / Heat / Cool / Auto, none of them its own.
  _heater() { return String(this._entityId() || "").indexOf("water_heater.") === 0; }
  _bigWanted() {
    if (this.hasAttribute('size')) return this._config.style === "big" || this.getAttribute('size') === "S" || this.getAttribute('size') === "W";
    return this._config.big === true;
  }
  _climate(s) {
    // (a water heater wears Big Number too where the thermostats do -- the Climate page's look.thermostat_style, a block's
    // Style, Small and Wide -- its setpoint the number, its operation modes the modes; the owner, 2026-11-10: "why there
    // isn't a big number version of the water heater")
    if (this._heater() && !this._bigWanted()) { this.removeAttribute("bigpage"); return this._waterDial(s); }
    // (a Small block is Big Number whatever its style: a 196 x 150 tile has no room for the ring, its range
    // ran across it and the name and modes were cut -- the lead, 2026-10-31)
    if (this._heater()) { this.toggleAttribute("bigpage", !this.hasAttribute('size')); return this._big(s); }
    if ((this._config.style === "big" || this.getAttribute('size') === "S" || this.getAttribute('size') === "W") && this.hasAttribute('size')) return this._big(s);
    // BIG NUMBER ON A PAGE OR IN A SHEET (`big: true`, no block around it; 2026-11-07, the owner: "an option for climate
    // page settings to use either the HomeView Style or this style of thermostat cards for the climate page and detail
    // sheets" -- look.thermostat_style): Large's face, as square as a Large block, its own height
    this.toggleAttribute("bigpage", this._config.big === true && !this.hasAttribute('size'));
    if (this.hasAttribute("bigpage")) return this._big(s);
    const a = s?.attributes || {}, mode = s?.state || "off";
    const action = a.hvac_action || mode;
    const cur = Number(a.current_temperature), hum = Number(a.current_humidity);
    const min = Number(a.min_temp) || 45, max = Number(a.max_temp) || 95;
    let lo = Number(a.target_temp_low), hi = Number(a.target_temp_high);
    let single = Number(a.temperature);
    // A SETPOINT JUST SET STAYS WHERE IT WAS PUT until the thermostat reports
    // it (a few seconds), or 8 s pass -- an update in between (the current
    // temperature, say) would otherwise snap the dot back to the old one
    const hold = this._hold;
    if (hold && Date.now() < hold.until) {
      const took = hold.which === "single" ? single === hold.single : (lo === hold.lo && hi === hold.hi);
      if (took) this._hold = null;
      else if (hold.which === "single") single = hold.single;
      else { lo = hold.lo; hi = hold.hi; }
    } else this._hold = null;
    const range = mode === "heat_cool" && Number.isFinite(lo) && Number.isFinite(hi);
    const frac = t => Math.max(0, Math.min(1, (t - min) / (max - min)));

    // The band spans the two setpoints in range mode and runs from the bottom
    // of the scale to the single setpoint otherwise -- which is what makes a
    // heat-only thermostat still read as "everything below here".
    const f0 = range ? frac(lo) : 0;
    const f1 = range ? frac(hi) : (Number.isFinite(single) ? frac(single) : 0);
    const off = mode === "off";

    // Cool at the low end, warm at the high end: a TEMPERATURE SCALE, which is
    // what the Home app draws. Not the heat/cool MODE colours -- those would put
    // orange at the bottom of the band and blue at the top, which reads
    // backwards on a dial whose whole job is left-cold-right-hot.
    const c0 = off ? "" + window.hkCards.v('mark') + "" : "#32ade6";
    const c1 = off ? "" + window.hkCards.v('mark') + "" : "#ff9f0a";
    const g0 = this._pt(f0, 78), g1 = this._pt(f1, 78);

    const val = off ? "Off"
      : range ? (this.hasAttribute('size') ? `${Math.round(lo)}–${Math.round(hi)}°` : `${Math.round(lo)} – ${Math.round(hi)}`)
      : (Number.isFinite(single) ? Math.round(single) + "°" : "—");
    const tall = this.getAttribute('size') === 'T';
    const cap = off ? "Thermostat" : (range ? (tall ? "Range" : "Keep between") : "Set to");
    const actC = action === "cooling" ? "#32ade6" : action === "heating" ? "#ff9f0a"
      : "" + window.hkCards.v('ink-2') + "";

    const sub = tall
      ? (Number.isFinite(cur) ? "Currently " + Math.round(cur) + "°" : "")
      : [Number.isFinite(cur) ? "Current " + Math.round(cur) + "°" : null,
         Number.isFinite(hum) ? "Humidity " + Math.round(hum) + "%" : null]
        .filter(Boolean).join(" \u00b7 ");
    // T: the face's foot says the mode with what it is doing ("Auto · Idle")
    const actText = tall && !off && action !== mode ? this._pretty(mode) + " \u00b7 " + this._pretty(action) : this._pretty(action);

    const knob = (f, which) => {
      const p = this._pt(f, 78);
      return `<circle class="kn" data-knob="${which}" cx="${p[0].toFixed(2)}" cy="${p[1].toFixed(2)}" r="13"/>`;
    };
    // The current temperature as a small dot on the ring. It is the one thing
    // on the dial that is NOT a control, so it is deliberately tiny.
    const dot = Number.isFinite(cur)
      ? (p => `<circle class="cur" cx="${p[0].toFixed(2)}" cy="${p[1].toFixed(2)}" r="4"/>`)(this._pt(frac(cur), 78))
      : "";

    const fanModes = a.fan_modes || [];
    // THE MODES THIS THERMOSTAT HAS (hvac_modes), in the familiar order, then
    // any others it offers (auto, dry, fan_only). An entity that lists none
    // gets the classic four.
    const ORDER = ["off", "heat", "cool", "heat_cool"];
    const has = Array.isArray(a.hvac_modes) && a.hvac_modes.length ? a.hvac_modes : ORDER;
    const modes = ORDER.filter(m => has.includes(m)).concat(has.filter(m => !ORDER.includes(m)));
    return `<div class="surface tstat">
      ${tall
        ? `<button class="tstat-name" type="button" data-tstat-details aria-label="${this._esc(this._name())}, mode ${this._esc(this._pretty(mode))}, open the thermostat"><span>${this._esc(this._name())}</span><i aria-hidden="true">›</i></button>`
        : `<div class="tstat-name">${this._esc(this._name())}</div>`}
      <div class="tstat-sub">${this._esc(sub)}</div>
      <div class="tstat-wrap">
        <!-- viewBox cropped to 172, not 200. The ring's legs end at y=155
             (100 + 78*sin135) and the stroke is 22 wide, so everything below
             ~166 is empty by construction -- on a 300px ring that was 60px of
             dead card between the dial and the mode row. RING_VB in _bind has
             to match: the ring's centre is no longer the element's centre. -->
        <svg class="ring" viewBox="0 0 200 172" data-ring>
          <defs><linearGradient id="bandg" gradientUnits="userSpaceOnUse"
            x1="${g0[0].toFixed(2)}" y1="${g0[1].toFixed(2)}" x2="${g1[0].toFixed(2)}" y2="${g1[1].toFixed(2)}">
            <stop offset="0" style="stop-color:${c0}"/><stop offset="1" style="stop-color:${c1}"/>
          </linearGradient></defs>
          <path class="trk" d="${this._arc(0, 1, 78)}"/>
          ${f1 > f0 ? `<path class="bnd" stroke="url(#bandg)" d="${this._arc(f0, f1, 78)}"/>` : ""}
          ${dot}
          ${range ? knob(f0, "low") + knob(f1, "high") : (off ? "" : knob(f1, "single"))}
          <path class="hit" d="${this._arc(0, 1, 78)}"/>
        </svg>
        <div class="tstat-face">
          <div class="tstat-cap">${cap}</div>
          <div class="tstat-val" data-face>${val}</div>
          <div class="tstat-act" style="color:${actC}">${this._esc(actText)}</div>
        </div>
      </div>
      <div class="tstat-modes segments" style="--count:${modes.length}">${this.getAttribute('size') === 'T'
        ? `<button class="segment" data-tstat-details aria-label="Change mode, currently ${this._esc(this._pretty(mode))}">Mode · ${this._esc(this._pretty(mode))} ›</button>`
        : modes.map(m => `<button class="segment ${mode === m ? "active" : ""}" data-mode="${this._esc(m)}">${this._esc(this._pretty(m))}</button>`)
        .join("")}</div>
      ${fanModes.length ? `<div class="tstat-fan" style="--count:${fanModes.length}">${
        fanModes.map(m => `<button class="segment ${a.fan_mode === m ? "active" : ""}" data-fan="${this._esc(m)}">${this._esc(this._pretty(m))}</button>`).join("")
      }</div>` : ""}
    </div>`;
  }

  // BIG NUMBER (2026-10-30, docs/phase11/HOMEVIEW-LOOK.md Phase C; a Home
  // Grid thermostat block's Style): the target very large, the arrows at its
  // foot either side of the name, as HomeView draws its thermostat. Heat and
  // cool: both targets, a tap picks one (a dot under it, at every
  // size) and the arrows step it. A press and hold on the number:
  // every mode; a tap on the name: the sheet. A step is the entity's
  // target_temp_step (else 1 degree F, 0.5 C), held on the face as the dial
  // holds a setpoint, and sent as the dial sends one (set_temperature
  // through the card's action port) 600 ms after the last tap.
  //
  // ...its sizes (2026-10-31, the owner's notes on the widget mock-up):
  // Small the number alone over the foot, the mode and the reading under the
  // name ("Heat · 66°"); Tall the targets stacked over a row of modes (Heat,
  // Cool, Auto, Off); Large the measured face, the room and the mode under
  // the name; Extra Large that face with the modes as a column beside it and
  // "Inside 66° · 41% humidity" under them -- the real readings.
  _bigStep(a) {
    const n = Number(a && a.target_temp_step);
    if (n > 0) return n;
    return /C/.test(window.hkLocale?.units?.().temp || "") ? 0.5 : 1;
  }
  _bigText(t, a) {
    return this._bigStep(a) < 1 && Math.round(t) !== t ? t.toFixed(1) : String(Math.round(t));
  }
  _room() {
    const c = this.client, e = c?.entities?.[this._entityId()] || {}, d = (c?.devices || {})[e.device_id] || {};
    const area = e.area_id || d.area_id;
    return (area && c?.areas?.[area]?.name) || "";
  }
  _big(s) {
    const a = s?.attributes || {}, mode = s?.state || "off", sz = ["S", "W", "T", "XL"].includes(this.getAttribute("size")) ? this.getAttribute("size") : "L";
    const wh = this._heater();
    let lo = wh ? NaN : Number(a.target_temp_low), hi = wh ? NaN : Number(a.target_temp_high), single = Number(a.temperature);
    const hold = this._hold;
    if (hold && Date.now() < hold.until) {
      const took = hold.which === "single" ? single === hold.single : (lo === hold.lo && hi === hold.hi);
      if (took && !this._bigT) this._hold = null;
      else if (hold.which === "single") single = hold.single;
      else { lo = hold.lo; hi = hold.hi; }
    } else this._hold = null;
    const range = mode === "heat_cool" && Number.isFinite(lo) && Number.isFinite(hi);
    const idle = mode === "off" || (!range && !Number.isFinite(single));
    const pick = this._bigPick === "high" ? "high" : "low", t = v => this._esc(this._bigText(v, a));
    const ORDER = ["off", "heat", "cool", "heat_cool"];
    const has = Array.isArray(a.hvac_modes) && a.hvac_modes.length ? a.hvac_modes : ORDER;
    // (a water heater: off first where it can be turned off, then its operation list, as its dial has them -- _waterDial)
    const whf = Number(a.supported_features) || 0, whOps = (a.operation_list || []).filter(m => m !== "off");
    const whModes = (whf & 2) ? ((whf & 8) || (a.operation_list || []).includes("off") ? ["off"] : []).concat(whOps) : [];
    const modes = wh ? whModes : ORDER.filter(m => has.includes(m)).concat(has.filter(m => !ORDER.includes(m)));
    // (the four the row and the column show: Auto is heat and cool, else the
    // entity's own auto; any other mode stays the hold's)
    const FOUR = wh ? whModes.slice(0, 5) : ["heat", "cool", has.includes("heat_cool") ? "heat_cool" : "auto", "off"].filter(m => has.includes(m));
    const GLYPH = { heat: "mdi:fire", cool: "mdi:snowflake", heat_cool: "mdi:thermometer", auto: "mdi:thermometer", off: "mdi:power",
                    eco: "mdi:leaf", electric: "mdi:flash", heat_pump: "mdi:heat-pump-outline", high_demand: "mdi:fire", performance: "mdi:fire", gas: "mdi:fire" };
    const MODE = wh ? "data-wh" : "data-mode", PICKED = wh ? "data-wh" : "data-big-mode";
    const word4 = m => wh ? (({ high_demand: "Demand", heat_pump: "Heat Pump" })[m] || this._pretty(m)) : this._pretty(m);
    const name = this._esc(this._name()), room = this._esc(this._room()), how = this._esc(this._pretty(mode));
    // (a reading the entity lacks is null, and Number(null) is 0: not a reading)
    const read = v => v == null || v === "" ? NaN : Number(v), cur = read(a.current_temperature), hum = read(a.current_humidity);
    const sub = sz === "S" || sz === "W" || sz === "T" ? how + (Number.isFinite(cur) ? " · " + Math.round(cur) + "°" : "")
      : sz === "XL" ? (room || how) : (room ? room + " · " + how : how);
    const arrow = (dir, d, label) => `<button class="ar" type="button" data-big-step="${dir}" aria-label="${label}"${idle ? " disabled" : ""}>` +
      `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></button>`;
    // (Small, Wide and Tall: the name is words, the block's own tap opens the sheet; a range's arrows step the target picked, as
    // Large's do -- 2026-11-22, the owner: the arrows "control both temps" and the temps "aren't selectable ... like the Large card")
    const solo = sz === "S" || sz === "W" || sz === "T";
    const down = arrow(-1, "M5.5 9.5 12 16l6.5-6.5", range ? (pick === "low" ? "Lower the heating target" : "Lower the cooling target") : "Lower the target");
    const up = arrow(1, "M5.5 14.5 12 8l6.5 6.5", range ? (pick === "low" ? "Raise the heating target" : "Raise the cooling target") : "Raise the target");
    const nm = solo ? `<div class="nm"><b>${name}</b>${sub ? `<i>${sub}</i>` : ""}</div>`
      : `<button class="nm" type="button" data-tstat-details aria-label="${name}${sub ? ", " + sub : ""}, open the thermostat"><b>${name}</b>${sub ? `<i>${sub}</i>` : ""}</button>`;
    const foot = cls => `<div class="${cls}">${down}${nm}${up}</div>`;
    const held = `<div class="modes" role="group" aria-label="Mode">${modes.map(m => `<button class="segment${mode === m ? " active" : ""}" type="button" ${MODE}="${this._esc(m)}">${this._esc(word4(m))}</button>`).join("")}</div>`;
    const four = (cls, words) => `<div class="${cls}" role="group" aria-label="Mode">${words ? "<b>Mode</b>" : ""}${FOUR.map(m => `<button class="${mode === m ? "on" : ""}" type="button" ${PICKED}="${this._esc(m)}" aria-pressed="${mode === m}"` +
      `${words ? "" : ` aria-label="${this._esc(word4(m))}"`}><hk-icon icon="${GLYPH[m] || "mdi:water-boiler"}" aria-hidden="true"></hk-icon>${words ? this._esc(word4(m)) : ""}</button>`).join("")}` +
      `${words && Number.isFinite(cur) ? `<span>${wh ? "Current" : "Inside"} ${Math.round(cur)}°${Number.isFinite(hum) ? ` · ${Math.round(hum)}% humidity` : ""}</span>` : ""}</div>`;
    const top = `<div class="surface big${range ? " range" : ""}${idle ? " idle" : ""}${this._bigModes ? " choosing" : ""}" data-big>`;
    const label = range ? "" : (mode === "off" ? "Off" : t(single) + " degrees") + ", press and hold for the modes";
    // SMALL, WIDE AND TALL: the targets in a column with the foot (Wide: one Mode key at its right, opening the sheet's modes)
    if (sz === "S" || sz === "W" || sz === "T") {
      // (each target a key: a tap picks it, a dot under the picked one's digits, as Large's -- 2026-11-22)
      const tt = (v, verb, kind) => { const which = kind === "heat" ? "low" : "high";
        return `<button class="tt ${kind}${pick === which ? " sel" : ""}" type="button" data-big-pick="${which}" aria-pressed="${pick === which}" ` +
          `aria-label="${verb.replace(" To", " to")} ${t(v)} degrees">` +
          `<small>${sz === "T" ? verb : kind === "heat" ? "Heat" : "Cool"}</small><b>${t(v)}</b></button>`; };
      const word = wh ? "Heat To" : { heat: "Heat To", cool: "Cool To" }[mode] || "Target", kind = wh ? " heat" : mode === "heat" || mode === "cool" ? " " + mode : "";
      const text = mode === "off" ? "Off" : idle ? "—" : t(single);
      const one = `<div class="one${kind}${text.length > 2 ? " long" : ""}">${sz === "T" && !idle ? `<small>${word}</small>` : ""}<b>${text}</b></div>`;
      const tg = range ? (sz === "T" ? tt(hi, "Cool To", "cool") + tt(lo, "Heat To", "heat") : tt(lo, "Heat To", "heat") + tt(hi, "Cool To", "cool")) : one;
      // TALL (2026-11-08, the owner: modes on top "throws the card off", and any card may send more controls to its sheet): the name over
      // the target with its arrows either side of it, the centre of weight; the modes are the sheet's -- one Mode key at the foot opens it
      const tgd = `<div class="tg" data-big-num aria-label="${range ? `Heat to ${t(lo)}, cool to ${t(hi)} degrees, press and hold for the modes` : label}">${tg}</div>`;
      const mid = `<div class="tgr">${down}${tgd}${up}</div>`;
      return `${top}<div class="in">${sz === "T" ? `<div class="hd">${nm}</div>${mid}<button class="mb" type="button" data-tstat-details aria-label="Change mode, currently ${how}">Mode · ${how} ›</button>` : tgd + foot("ff")}
      </div>${sz === "W" ? `<div class="mq"><button class="mb" type="button" data-tstat-details aria-label="Change mode, currently ${how}">Mode · ${how} ›</button></div>` : ""}${held}</div>`;
    }
    const pk = (which, v,
      verb) => `<button class="pk${pick === which ? " sel" : ""}" type="button" data-big-pick="${which}" aria-pressed="${pick === which}" aria-label="${verb} ${t(v)} degrees">${t(v)}</button>`;
    const bn = mode === "off" ? "Off" : idle ? "—" : range ? pk("low", lo, "Heat to") + '<span class="ds" aria-hidden="true"></span>' + pk("high", hi, "Cool to") : t(single);
    return `${top}<div class="face">
      <div class="bn${!range && !idle && t(single).length > 2 ? " long" : ""}" data-big-num aria-label="${label}">${bn}</div>
      ${foot("ft")}
      </div>${sz === "XL" ? four("mc", true) : ""}
      ${held}
    </div>`;
  }
  // ...a step up or down (dir 1 or -1) of the target, or of the one picked:
  // by the entity's step, inside its range, the two targets never crossing
  // (as on the dial); held on the face and sent 600 ms after the last
  _bigNudge(dir, call) {
    const st = this._state(), a = st?.attributes || {}, mode = st?.state || "off", step = this._bigStep(a);
    const min = Number(a.min_temp), max = Number(a.max_temp);
    const clamp = v => Math.round(Math.max(Number.isFinite(min) ? min : -Infinity, Math.min(Number.isFinite(max) ? max : Infinity, v)) * 100) / 100;
    const snap = v => clamp(Math.round(v / step) * step), held = this._hold && Date.now() < this._hold.until ? this._hold : null;
    if (mode === "off") return;
    if (mode === "heat_cool" && Number.isFinite(Number(a.target_temp_low)) && Number.isFinite(Number(a.target_temp_high))) {
      let lo = held && held.which !== "single" ? held.lo : Number(a.target_temp_low);
      let hi = held && held.which !== "single" ? held.hi : Number(a.target_temp_high);
      // (every size steps the one picked, 2026-11-22: Small, Wide and Tall moved the pair together from 2026-11-08 -- the owner wants each
      // end its own, as Large has it)
      if (this._bigPick === "high") hi = Math.max(snap(hi + dir * step), lo + step);
      else lo = Math.min(snap(lo + dir * step), hi - step);
      this._hold = { which: this._bigPick === "high" ? "high" : "low", lo: lo, hi: hi, until: Date.now() + 8000 };
    } else {
      const now = held && held.which === "single" ? held.single : Number(a.temperature);
      if (!Number.isFinite(now)) return;
      this._hold = { which: "single", single: snap(now + dir * step), until: Date.now() + 8000 };
    }
    this._render();
    clearTimeout(this._bigT);
    this._bigT = setTimeout(() => {
      this._bigT = null;
      const h = this._hold;
      if (!h) return;
      h.until = Date.now() + 8000;
      call(this._heater() ? "water_heater" : "climate", "set_temperature", h.which === "single" ? { temperature: h.single } : { target_temp_low: h.lo, target_temp_high: h.hi });
    }, 600);
  }
  // ...its taps: pick a target, step it, the modes on a hold of the number
  _bindBig(el, call) {
    el.querySelectorAll("[data-big-pick]").forEach(b => b.onclick = e => {
      e.stopPropagation();
      if (this._bigHeld) { this._bigHeld = false; return; }
      this._bigPick = b.dataset.bigPick; this._render();
    });
    el.querySelectorAll("[data-big-step]").forEach(b => b.onclick = e => { e.stopPropagation(); this._bigNudge(Number(b.dataset.bigStep), call); });
    // THE MODES: a press and hold of the number (half a second, the finger
    // still), shut by a mode, a tap beside them or Escape
    const num = el.querySelector("[data-big-num]");
    if (num) {
      let timer = null, x = 0, y = 0;
      const stop = () => { clearTimeout(timer); timer = null; };
      num.onpointerdown = e => {
        x = e.clientX; y = e.clientY; this._bigHeld = false; stop();
        timer = setTimeout(() => { timer = null; this._bigHeld = true; this._bigModes = true; this._render(); }, 500);
      };
      num.onpointermove = e => { if (timer && (Math.abs(e.clientX - x) > 8 || Math.abs(e.clientY - y) > 8)) stop(); };
      num.onpointerup = num.onpointercancel = num.onpointerleave = stop;
      num.oncontextmenu = e => e.preventDefault();
    }
    const box = el.querySelector(".modes");
    if (box) box.onclick = e => { if (e.target === box) { e.stopPropagation(); this._bigModes = false; this._render(); } };
    el.querySelectorAll(".modes [data-wh]").forEach(b => b.addEventListener("click", () => { this._bigModes = false; this._render(); }));
    el.querySelectorAll(".modes [data-mode]").forEach(b => b.onclick = e => {
      e.stopPropagation(); this._bigModes = false;
      call("climate", "set_hvac_mode", { hvac_mode: b.dataset.mode });
      this._render();
    });
    // ...Tall's row and Extra Large's column of modes: a tap is the mode
    el.querySelectorAll("[data-big-mode]").forEach(b => b.onclick = e => {
      e.stopPropagation();
      call("climate", "set_hvac_mode", { hvac_mode: b.dataset.bigMode });
    });
    el.onkeydown = e => { if (e.key === "Escape" && this._bigModes) { this._bigModes = false; this._render(); } };
  }

  // ---- THE KIT'S CARD (phase 34, docs/phase34/PLAN.md; hk-kit.js): HomeView's Big Number in the kit's parts, at every size.
  // The setpoint large at 42.7 % of the block; a range's two numbers with a dot under the one picked; EACH CONTROL OWNS A WHOLE
  // REGION of the block with a bare chevron centered in it (Small: the foot's halves, a short cell's side bands; Wide: the
  // lower corners; Tall: a band above the number and one below; Large: the foot's corners); the name and the state at the foot
  // ("Heating · 66°", the word orange, or "Cooling" blue, on a white plate; "Idle · 68°" on glass); Extra Large: that face and the
  // modes as keys in a column. A tap elsewhere opens the sheet (the block's tap). Steps and the modes are Current's own.
  get _root() { return this.shadowRoot; }
  _kitOn() {
    const sz = this.getAttribute("size"), K = window.hkKit;
    return !!(K && sz && ["S", "W", "T", "L", "XL"].includes(sz) && this._domain() === "climate" && !this._heater() && !this._config.bare && K.on(this));
  }
  // the block in px (as HkBase's _block): the grid's cells and the gaps between them
  _block() {
    const C = window.hkCards, n0 = C && C.HOME_GRID && C.HOME_GRID.sizes[this.getAttribute("size")];
    if (!n0 || typeof getComputedStyle !== "function") return null;
    const cs = getComputedStyle(this), g = parseFloat(cs.getPropertyValue("--g-gap")) || C.HOME_GRID.gap;
    const cw = parseFloat(cs.getPropertyValue("--hk-cell-w")), ch = parseFloat(cs.getPropertyValue("--hk-cell-h"));
    if (!(cw > 0 && ch > 0 && n0[0] > 0 && n0[1] > 0)) return null;
    this._kitGap = g;
    return { w: Math.floor(n0[0] * cw + (n0[0] - 1) * g), h: Math.floor(n0[1] * ch + (n0[1] - 1) * g) };
  }
  // drawn again when the block's size changes (the view measures after the cards are in)
  _kitWatch() {
    const b = this._block();
    this._kitKey = b ? b.w + "x" + b.h : "";
    if (this._kitRO || typeof ResizeObserver === "undefined") return;
    this._kitRO = new ResizeObserver(() => {
      const n = this._block();
      if (this._kitHtml && (n ? n.w + "x" + n.h : "") !== this._kitKey) this._render();
    });
    this._kitRO.observe(this);
  }
  // what the face shows: the setpoint(s), a step just taken held where it was put (as _big holds it), the room's reading
  _kitRead() {
    const s = this._state(), a = s?.attributes || {}, mode = s?.state || "off";
    let lo = Number(a.target_temp_low), hi = Number(a.target_temp_high), single = Number(a.temperature);
    const hold = this._hold;
    if (hold && Date.now() < hold.until) {
      const took = hold.which === "single" ? single === hold.single : (lo === hold.lo && hi === hold.hi);
      if (took && !this._bigT) this._hold = null;
      else if (hold.which === "single") single = hold.single;
      else { lo = hold.lo; hi = hold.hi; }
    } else this._hold = null;
    const range = mode === "heat_cool" && Number.isFinite(lo) && Number.isFinite(hi);
    const idle = mode === "off" || mode === "unavailable" || (!range && !Number.isFinite(single));
    const cur = a.current_temperature == null || a.current_temperature === "" ? NaN : Number(a.current_temperature);
    return { a, mode, lo, hi, single, range, idle, cur, action: a.hvac_action || "", pick: this._bigPick === "high" ? "high" : "low" };
  }
  _renderKit() {
    const K = window.hkKit, esc = K.esc, sz = this.getAttribute("size"), k = K.ctx(this), w = k.w, h = k.h, E = k.E, KH = K.KH, G = K.G;
    this._kitWatch();
    const d = this._kitRead(), a = d.a, t = v => esc(this._bigText(v, a)), name = this._name(), sq = h >= 180;
    const heating = d.action === "heating", cooling = d.action === "cooling", lit = heating || cooling, off = d.idle;
    // the state: "Heating" orange or "Cooling" blue on the white plate, else "Idle" (or the mode's own word); then the room's reading
    const word = d.mode === "unavailable" ? "Unavailable" : heating ? "Heating" : cooling ? "Cooling" : d.mode === "off" ? "Off" : d.action ?
      (d.action === "idle" || d.action === "off" ? "Idle" : this._pretty(d.action)) : this._pretty(d.mode);
    const wordHtml = lit ? `<span style="color:${heating ? "#f08a00" : "#0a7aff"}">${esc(word)}</span>` : esc(word);
    const stateHtml = wordHtml + (Number.isFinite(d.cur) && d.mode !== "unavailable" ? esc(" · " + Math.round(d.cur) + "°") : "");
    const label = name + ", " + word + (Number.isFinite(d.cur) ? ", " + Math.round(d.cur) + " degrees in the room" : "");
    // a number's width in em (tabular digits .58, a period .3), so a font fits what it has to show
    const adv = s => { let n = 0; for (const c of String(s)) n += /[0-9]/.test(c) ? 0.58 : c === "." ? 0.3 : 0.55; return n; };
    const lowWords = d.range ? (d.pick === "low" ? "Lower the heating target" : "Lower the cooling target") : "Lower the target";
    const highWords = d.range ? (d.pick === "low" ? "Raise the heating target" : "Raise the cooling target") : "Raise the target";
    // a bare chevron (ink px across), centered in the region it owns
    const chev = (up, ink) => {
      const sw = Math.round((ink <= 26 ? 2.6 : ink <= 32 ? 3 : 3.6) * 20 / ink * 100) / 100;
      return `<svg viewBox="0 0 20 12" width="${ink}" height="${Math.round(ink * 0.6)}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" ` +
        `stroke-linejoin="round" aria-hidden="true"><path d="${up ? "M2 9.5l8-7 8 7" : "M2 2.5l8 7 8-7"}"/></svg>`;
    };
    const hit = (x, y, rw, rh, dir, ink) => `<button type="button" class="hit" data-notap data-big-step="${dir}" aria-label="${dir < 0 ? lowWords : highWords}"${off ? " disabled" : ""} ` +
      `style="${K.st(x, y, rw, rh)}display:flex;align-items:center;justify-content:center;border-radius:${k.r}px;color:inherit` +
      `${off ? ";opacity:.35;pointer-events:none" : ""}">${chev(dir > 0, ink)}</button>`;
    // the setpoint(s) centered on (cx, cy): a font of at most fs (rfs for a range), across at most `avail`; the dot under the one picked
    const nums = (cx, cy, fs0, rfs0, avail) => {
      const num = (x, y, nw, fs, text) => K.box(x - fs * 0.06, y, nw + fs * 0.12, fs, "kh", `font-size:${fs}px;letter-spacing:-.015em;text-align:center`, text);
      if (off) {
        const text = d.mode === "off" ? "Off" : "—", fs = Math.floor(Math.min(fs0 * 0.55, avail / adv(text)));
        return num(cx - avail / 2, cy - fs / 2, avail, fs, text);
      }
      if (!d.range) {
        const text = t(d.single), fs = Math.floor(Math.min(fs0, avail / adv(text)));
        return num(cx - avail / 2, cy - fs / 2, avail, fs, text);
      }
      const tl = t(d.lo), th = t(d.hi), gap = 0.34, units = adv(tl) + adv(th) + gap, fs = Math.floor(Math.min(rfs0, avail / units)), wl = adv(tl) * fs, wh = adv(th) * fs;
      const x0 = cx - units * fs / 2, xh = x0 + wl + gap * fs, bw = Math.max(4, Math.round(fs * 0.065)), dot = Math.max(7, Math.round(fs * 0.075));
      const pickX = d.pick === "low" ? x0 + wl / 2 : xh + wh / 2, ty = cy - fs / 2 - 6, th2 = fs + dot + 24;
      const pk = (which, x, nw, words) => `<button type="button" class="hit" data-notap data-big-pick="${which}" aria-pressed="${d.pick === which}" aria-label="${words}" ` +
        `style="${K.st(x - fs * 0.1, ty, nw + fs * 0.2, th2)}border-radius:${Math.round(k.r / 2)}px"></button>`;
      return num(x0, cy - fs / 2, wl, fs, tl) + num(xh, cy - fs / 2, wh, fs, th) +
        K.box(x0 + wl + (gap * fs - fs * 0.26) / 2, cy - bw / 2, fs * 0.26, bw, "", `border-radius:${bw / 2}px;background:var(--hk-ink-2,rgba(255,255,255,0.68))`) +
        K.box(pickX - dot / 2, cy + fs * 0.36 + Math.max(7, Math.round(fs * 0.07)), dot, dot, "", "border-radius:50%;background:currentColor") +
        pk("low", x0, wl, "Heat to " + tl + " degrees") + pk("high", xh, wh, "Cool to " + th + " degrees");
    };
    const stateLine = (x, y, tw) => K.tx(x, y, tw, "kb", stateHtml, "text-align:center");
    const foot = (x, y, tw) => K.tx(x, y, tw, "kt", esc(name), "text-align:center") + K.tx(x, y + 24, tw, "kb", stateHtml, "text-align:center");
    const cy = Math.round(h * 0.427), cx = w / 2;
    let o = "", fw = w;
    if (sz === "S" && sq) {
      // the foot split in halves, each owning its half; the state line just above
      // (a range lifts its numbers a little so the dot under the one picked clears the state line)
      o = nums(cx, d.range && !off ? Math.round(h * 0.39) : cy, 64, 40, w - 28) + stateLine(8, h - 62 - 22, w - 16) + hit(0, h - 62, w / 2, 62, -1, 28) +
        hit(w / 2, h - 62, w / 2, 62, 1, 28);
    } else if (sz === "S") {
      // a short cell: a band each side (a range makes them narrower), the number between, the state under it
      const band = d.range && !off ? 46 : 62, fs0 = 56, ink = d.range && !off ? Math.min(fs0 * 0.8, 40) : fs0;
      o = nums(cx, cy, fs0, 40, w - 2 * band - 8) + stateLine(8, Math.round(cy + ink * 0.36 + (d.range && !off ? 14 : 6)), w - 16) + hit(0, 0, band, h, -1, 22) + hit(w - band, 0, band, h, 1, 22);
    } else if (sz === "W") {
      // the number centered in the top half; the name and the state at the foot between the corners that lower and raise
      const ftTop = h - (sq ? 18 : E) - 46, fs0 = Math.min(Math.floor(h * 0.44), Math.floor(w * 0.44), Math.floor((ftTop - 6 - cy) / 0.36));
      o = nums(cx, cy, fs0, Math.min(Math.floor(h * 0.28), Math.floor(w * 0.24)), w - 2 * 90) + foot(90, ftTop, w - 180) + hit(0, h - 86, 86, 86, -1, 28) + hit(w - 86, h - 86, 86, 86, 1, 28);
    } else if (sz === "T") {
      // an upright stepper: a band above the number raises, one below lowers; the name and the state at the foot
      const ftTop = h - (sq ? 18 : E) - 46, fs0 = Math.min(Math.floor(h * 0.44), Math.floor(w * 0.44));
      const up = Math.max(56, Math.min(96, cy - 40 - E)), down = Math.max(56, Math.min(96, ftTop - 4 - (cy + 44)));
      o = nums(cx, cy, fs0, 60, w - 28) + foot(k.X, ftTop, w - 2 * k.X) + hit(0, cy - 40 - up, w, up, 1, 30) + hit(0, cy + 44, w, down, -1, 30);
    } else {
      // Large: HomeView's own Big Number, the name and the state at the foot, a chevron at each corner of it; Extra Large: that face and the modes
      if (sz === "XL") fw = Math.round((w + (this._kitGap || G + 5)) * 2 / 3 - (this._kitGap || G + 5));
      const rh = Math.min(112, Math.round(h * 0.28)), fc = Math.round(h * 0.86), tw = Math.round(fw * 0.72 - 102);
      o = nums(fw / 2, cy, Math.min(Math.floor(h * 0.44), Math.floor(fw * 0.44)), Math.min(Math.floor(h * 0.28), Math.floor(fw * 0.24)), fw - 2 * 24) +
        foot(fw / 2 - tw / 2, fc - 23, tw) + hit(fw * 0.14 - 47, h - rh, 94, rh, -1, 38) + hit(fw * 0.86 - 47, h - rh, 94, rh, 1, 38);
      if (sz === "XL") o += this._kitSide(k, fw, d, lit);
    }
    const css = ":host{display:block;width:100%;box-sizing:border-box}:host([size]){height:100%}hk-plate{display:block}";
    const html = `<style>${css}</style>` + K.plate(k, o, { lit: lit, label: label, cls: "tstat" });
    const ok = K.draw(this, html, root => this._bindKit(root), true);
    if (window.hkGlass) window.hkGlass.rendered(this);
    return ok;
  }
  // EXTRA LARGE'S SIDE (round 12, the owner: "For XL, i'd rather have the Large version of the thermostat for the XL card and then to the
  // right, have the additional data...probably built in to the same card, not detached."): the Large face on the left 405 as it is, a
  // hairline, then Inside, Humidity and Outside as rows (the glyph, the value over its name) and Mode and Fan as keys on the 13 edge
  // at the foot. A key opens its choices in place of the column (a row to go back, then one row each); a choice sets it.
  _kitRows(d) {
    const a = d.a, out = this._outsideTemp(), deg = n => Number.isFinite(n) ? Math.round(n) + "°" : "";
    const hum = a.current_humidity == null || a.current_humidity === "" ? NaN : Number(a.current_humidity);
    return [["mdi:thermometer", "Inside", deg(d.cur)], ["mdi:water-percent", "Humidity", Number.isFinite(hum) ? Math.round(hum) + "%" : ""],
      ["mdi:weather-partly-cloudy", "Outside", deg(out)]].filter(r => r[2]);
  }
  // the outside temperature: the house's outside sensor when Settings names one, else the weather entity's (as the Weather block reads it)
  _outsideTemp() {
    const st = (this.client && this.client.states) || {}, HS = window.hkSettings, sid = HS && HS.get ? HS.get("weather.outside", null) : null;
    const num = v => v == null || v === "" || v === "unknown" || v === "unavailable" ? NaN : Number(v);
    let t = sid && st[sid] ? num(st[sid].state) : NaN;
    if (!Number.isFinite(t)) { const w = this._config.weather && st[this._config.weather]; t = w ? num((w.attributes || {}).temperature) : NaN; }
    return t;
  }
  _kitSide(k, fw, d, lit) {
    const K = window.hkKit, a = d.a, E = k.E, KH = K.KH, G = K.G, h = k.h, w = k.w, kx = fw + E - 4, kw = w - E - kx;
    const NAME = { heat_cool: "Auto", auto: "Auto", heat: "Heat", cool: "Cool", off: "Off", dry: "Dry", fan_only: "Fan Only" };
    const word = m => NAME[m] || this._pretty(m);
    const MODE = { heat: ["mdi:fire", "#ff9f0a"], cool: ["mdi:snowflake", "#0a84ff"], heat_cool: ["mdi:thermometer", ""], auto: ["mdi:thermometer", ""], off: ["mdi:power", ""],
      dry: ["mdi:water-percent", ""], fan_only: ["mdi:fan", ""] };
    const modes = ["heat", "cool", "heat_cool", "auto", "off", "dry", "fan_only"].filter(m => Array.isArray(a.hvac_modes) && a.hvac_modes.includes(m));
    const fans = Array.isArray(a.fan_modes) ? a.fan_modes.filter(m => m != null && m !== "") : [];
    const cur = d.mode, fan = a.fan_mode, ink = K.v("ink", "rgba(255,255,255,0.94)");
    let o = K.box(fw, 18, 1, h - 36, "sep", "");
    const rx = fw - 4, rw = w - rx;
    const pick = this._xlPick === "mode" && modes.length > 1 ? "mode" : this._xlPick === "fan" && fans.length > 1 ? "fan" : "";
    if (pick) {
      // the choices: a row to go back, one row each (the chosen one checked); what does not fit the column is left out, the chosen one kept
      const list = (pick === "mode" ? modes : fans).slice(), chosen = pick === "mode" ? cur : fan, cap = Math.max(1, Math.floor((h - E - 70) / K.RH));
      const at = list.indexOf(chosen);
      const shown = list.length > cap ? list.slice(0, cap - 1).concat([at >= cap - 1 ? list[at] : list[cap - 1]]) : list;
      const blank = '<span style="display:block;width:22px;height:22px"></span>', say = m => pick === "mode" ? word(m) : this._pretty(m);
      o += K.row(k, rx, 10, rw, { lead: K.svg("back", 22), lw: 22, lh: 22, t: pick === "mode" ? "Mode" : "Fan", b: "Back", label: "Back", data: { "xl-pick": "" } });
      o += K.rows(k, rx, rw, 70, h - E, 1, shown.map(m => ({ lead: m === chosen ? K.svg("check", 22) : blank, lw: 22, lh: 22, t: say(m),
        label: (pick === "mode" ? "Mode " : "Fan ") + say(m), data: pick === "mode" ? { "xl-mode": m } : { "xl-fan": m } }))).html;
    } else {
      const reads = this._kitRows(d);
      o += reads.map((r, i) => K.row(k, rx, 10 + i * K.RH, rw, { lead: K.glyph(r[0], 26, K.v("ink-2", "rgba(255,255,255,0.68)")), lw: 28, lh: 28, t: r[2], b: r[1],
        label: r[1] + " " + r[2] }, i === reads.length - 1)).join("");
      const mm = MODE[cur] || MODE.off, onNow = cur !== "off" && cur !== "unavailable" && !!mm[1], keys = [];
      if (modes.length > 1) keys.push({ g: K.glyph(mm[0], 24, K.tone(k, mm[1] || ink, onNow), onNow), t: word(cur), label: "Mode, " + word(cur), data: { "xl-pick": "mode" } });
      if (fans.length > 1) keys.push({ g: K.glyph("mdi:fan", 24), t: "Fan " + this._pretty(fan), label: "Fan, " + this._pretty(fan), data: { "xl-pick": "fan" } });
      keys.forEach((o2, i) => { o += K.key(kx, h - E - (keys.length - i) * KH - (keys.length - 1 - i) * G, kw, KH, o2); });
    }
    return o;
  }
  _bindKit(root) {
    // (the entity read at the tap: a drawing changed in place keeps these listeners -- hk-kit.js SAME SHAPE)
    const call = (dom, svc, data = {}) => Promise.resolve(this._svc(dom, svc, { entity_id: this._entityId(), ...data })).catch(
      err => { console.error("hk-control-card: " + dom + "." + svc + " failed", data, err); });
    root.querySelectorAll("[data-big-step]").forEach(b => b.onclick = e => { e.stopPropagation(); this._bigNudge(Number(b.dataset.bigStep), call); });
    root.querySelectorAll("[data-big-pick]").forEach(b => b.onclick = e => { e.stopPropagation(); this._bigPick = b.dataset.bigPick; this._render(); });
    root.querySelectorAll("[data-big-mode]").forEach(b => b.onclick = e => { e.stopPropagation(); call("climate", "set_hvac_mode", { hvac_mode: b.dataset.bigMode }); });
    // Extra Large's Mode and Fan: a key opens its choices, a choice sets it and closes them, the first row goes back
    root.querySelectorAll("[data-xl-pick]").forEach(b => b.onclick = e => { e.stopPropagation(); this._xlPick = b.dataset.xlPick || ""; this._render(); });
    root.querySelectorAll("[data-xl-mode]").forEach(b => b.onclick = e => { e.stopPropagation(); this._xlPick = ""; call("climate", "set_hvac_mode", { hvac_mode: b.dataset.xlMode }); this._render();
      });
    root.querySelectorAll("[data-xl-fan]").forEach(b => b.onclick = e => { e.stopPropagation(); this._xlPick = ""; call("climate", "set_fan_mode", { fan_mode: b.dataset.xlFan }); this._render(); });
  }

  _waterDial(s) {
    const a = s?.attributes || {}, mode = s?.state || "off", off = mode === "off";
    const f = Number(a.supported_features) || 0;          // 1 target, 2 mode, 4 away, 8 on/off
    const cur = Number(a.current_temperature);
    const min = Number(a.min_temp) || 90, max = Number(a.max_temp) || 150;
    let single = Number(a.temperature);
    const hold = this._hold;
    if (hold && Date.now() < hold.until) {
      if (single === hold.single) this._hold = null; else single = hold.single;
    } else this._hold = null;
    const frac = t => Math.max(0, Math.min(1, (t - min) / (max - min)));
    const f1 = Number.isFinite(single) ? frac(single) : 0;
    const c0 = off ? window.hkCards.v('mark') : "#32ade6", c1 = off ? window.hkCards.v('mark') : "#ff9f0a";
    const g0 = this._pt(0, 78), g1 = this._pt(f1, 78);
    const word = m => ({ high_demand: "Demand", heat_pump: "Heat Pump" })[m] || this._pretty(m);
    const away = a.away_mode === "on";
    const om = a.operation_mode || mode;
    const val = off ? "Off" : (Number.isFinite(single) ? Math.round(single) + "°" : "—");
    const sub = [Number.isFinite(cur) ? "Current " + Math.round(cur) + "°" : null, away ? "Away" : null].filter(Boolean).join(" \u00b7 ");
    const dot = Number.isFinite(cur)
      ? (p => `<circle class="cur" cx="${p[0].toFixed(2)}" cy="${p[1].toFixed(2)}" r="4"/>`)(this._pt(frac(cur), 78)) : "";
    const kp = this._pt(f1, 78);
    const knob = off || !(f & 1) || !Number.isFinite(single) ? ""
      : `<circle class="kn" data-knob="single" cx="${kp[0].toFixed(2)}" cy="${kp[1].toFixed(2)}" r="13"/>`;
    // off first where it can be turned off (its own off, or "off" as a mode)
    const list = (a.operation_list || []).filter(m => m !== "off");
    const power = !!(f & 8) || (a.operation_list || []).includes("off");
    const modes = (f & 2) ? (power ? ["off"] : []).concat(list) : (power ? ["off", "on"] : []);
    const isOn = m => m === "off" ? off : m === "on" ? !off : (!off && om === m);
    return `<div class="surface tstat">
      <div class="tstat-name">${this._esc(this._name())}</div>
      <div class="tstat-sub">${this._esc(sub)}</div>
      <div class="tstat-wrap">
        <svg class="ring" viewBox="0 0 200 172" data-ring>
          <defs><linearGradient id="bandg" gradientUnits="userSpaceOnUse"
            x1="${g0[0].toFixed(2)}" y1="${g0[1].toFixed(2)}" x2="${g1[0].toFixed(2)}" y2="${g1[1].toFixed(2)}">
            <stop offset="0" style="stop-color:${c0}"/><stop offset="1" style="stop-color:${c1}"/>
          </linearGradient></defs>
          <path class="trk" d="${this._arc(0, 1, 78)}"/>
          ${f1 > 0 ? `<path class="bnd" stroke="url(#bandg)" d="${this._arc(0, f1, 78)}"/>` : ""}
          ${dot}${knob}
          <path class="hit" d="${this._arc(0, 1, 78)}"/>
        </svg>
        <div class="tstat-face">
          <div class="tstat-cap">${off ? "Water Heater" : "Heat to"}</div>
          <div class="tstat-val" data-face>${val}</div>
          <div class="tstat-act" style="color:${off ? window.hkCards.v('ink-2') : "#ff9f0a"}">${this._esc(off ? "Off" : word(om))}</div>
        </div>
      </div>
      ${modes.length ? `<div class="tstat-modes segments${modes.length > 4 ? " many" : ""}" style="--count:${modes.length}">${modes
        .map(m => `<button class="segment ${isOn(m) ? "active" : ""}" data-wh="${this._esc(m)}">${this._esc(word(m))}</button>`)
        .join("")}</div>` : ""}
      ${(f & 4) ? `<div class="tstat-fan" style="--count:2"><button class="segment ${away ? "" : "active"}" data-wh-away="off">Home</button><button class="segment ${away ? "active" : ""}" data-wh-away="on">Away</button></div>` : ""}
    </div>`;
  }

  _number(s){
    const a=s?.attributes||{}, val=Number(s?.state), min=Number(a.min), max=Number(a.max), step=Number(a.step)||1, unit=a.unit_of_measurement||"";
    const pct = (max>min && Number.isFinite(val)) ? (((val-min)/(max-min))*100).toFixed(2) : 0;
    if (this._config.layout === "tile") this.setAttribute("data-tilel", ""); else this.removeAttribute("data-tilel");
    return `<div class="surface compact${this._config.layout === "tile" ? " tilel" : ""}">
      <div class="head"><div class="glyph"><hk-icon icon="${this._icon("number")}"></hk-icon></div><div class="titles"><div class="name">${this._esc(this._name())}</div><div class="sub">${this._esc(this._rangeText(min, max, unit))}</div></div><div class="value" data-live>${Number.isFinite(val)?this._valueText(val, unit):"—"}</div></div>
      <div class="range-wrap" data-hk-control><input class="filled" data-number type="range" min="${min}" max="${max}" step="${step}" value="${val}" style="--hk-fill:${pct}%"></div>
    </div>`;
  }
  _select(s){
    const options=s?.attributes?.options||[];
    return `<div class="surface compact"><div class="head"><div class="glyph"><hk-icon icon="${this._icon("select")}"></hk-icon></div><div class="titles"><div class="name">${this._esc(this._name())}</div><div class="sub">Choose an operating mode</div></div><div class="value">${this._esc(this._pretty(s?.state))}</div></div><div class="option-row${options.length>5?" many":""}" style="--count:${Math.max(1,options.length)}">${options.map(o=>`<button class="segment ${s?.state===o?"active":""}" data-option="${this._esc(o)}">${this._esc(this._pretty(o))}</button>`).join("")}</div></div>`;
  }
  _switch(s){
    const on=s?.state==="on";
    return `<div class="surface compact"><div class="head"><div class="glyph"><hk-icon icon="${this._icon("switch")}"></hk-icon></div><div class="titles"><div class="name">${this._esc(this._name())}</div><div class="sub">${on?"Enabled":"Disabled"}</div></div><button class="toggle ${on?"on":""}" data-toggle>${on?"On":"Off"}</button></div></div>`;
  }
  _valve(s){
    const state=s?.state||"unknown";
    return `<div class="surface compact"><div class="head"><div class="glyph"><hk-icon icon="${this._icon("valve")}"></hk-icon></div><div class="titles"><div class="name">${this._esc(this._name())}</div><div class="sub">${this._esc(this._config.subtitle || ({water:"Water valve",gas:"Gas valve"})[s?.attributes?.device_class] || "Valve")}</div></div><div class="value">${this._esc(this._pretty(state))}</div></div><div class="option-row" style="--count:2"><button class="segment ${state==="open"?"active":""}" data-valve="open">Open</button><button class="segment ${state==="closed"?"active":""}" data-valve="close">Close</button></div></div>`;
  }
  _waterHeater(s){
    const options=s?.attributes?.operation_list||[];
    return `<div class="surface compact"><div class="head"><div class="glyph"><hk-icon icon="${this._icon("water_heater")}"></hk-icon></div><div class="titles"><div class="name">${this._esc(this._name())}</div><div class="sub">${Number.isFinite(Number(s?.attributes?.current_temperature))?Math.round(Number(s.attributes.current_temperature))+"° current · "+Math.round(Number(s.attributes.temperature))+"° target":"Operating mode"}</div></div><div class="value">${this._esc(this._pretty(s?.state))}</div></div><div class="option-row water-modes">${options.map(o=>`<button class="segment ${s?.state===o?"active":""}" data-water-mode="${this._esc(o)}">${this._esc(this._pretty(o))}</button>`).join("")}</div></div>`;
  }
  // For the Play Music page. The now-playing card renders HTML strings, so a
  // real volume slider with a bound <input> event belongs here: this card
  // already drives a native range for `number`, and this is the same control
  // aimed at media_player.volume_set.
  //
  // The progress bar is an animation rather than a JS ticker. HA only
  // pushes media_position occasionally, so a bar drawn from the last known
  // value would sit still and then jump. Instead the fill runs a
  // 0%->100% animation lasting the whole track, set to the current position
  // (_progRun), which starts it exactly where the track actually is and
  // advances it on the compositor with no timer at all. Paused tracks get a
  // static position, because an animation that is not running would sit at
  // its start.
  _media(s){
    const a=s?.attributes||{};
    const playing = s?.state==="playing";
    const vol = Math.round(Number(a.volume_level ?? 0)*100);
    const dur = Number(a.media_duration)||0;
    let pos = Number(a.media_position)||0;
    if(playing && a.media_position_updated_at){
      const drift=(Date.now()-Date.parse(a.media_position_updated_at))/1000;
      if(Number.isFinite(drift)&&drift>0) pos+=drift;
    }
    if(dur>0) pos=Math.max(0,Math.min(dur,pos));
    // SAME FORMAT AS hk-timers.js fmt(). M:SS under an hour, H:MM:SS over it.
    // The elapsed time is drawn by <hk-countdown> and the duration beside it by
    // this, so a rule that differed would show "1:02:30" of "75:00" on a long
    // podcast. Tracks are almost always under an hour, which is exactly why
    // a mismatch would go unnoticed.
    const clock=t=>{const n=Math.max(0,Math.round(t));
      const h=Math.floor(n/3600), m=Math.floor((n%3600)/60), sec=n%60;
      return (h?h+":":"")+(h&&m<10?"0":"")+m+":"+String(sec).padStart(2,"0");};
    // The STATIC position is always set, animation or not: an environment
    // that declines to run the animation (prefers-reduced-motion, a capture)
    // would otherwise draw a full bar while the times beside it read 0:36 of
    // 3:26. An animated property beats an inline one for as long as the
    // animation runs, so this costs the advance nothing.
    const pct = dur>0 ? (pos/dur*100).toFixed(2) : 0;
    const at = `width:${pct}%`;
    const fill = `style="${at}"`;
    // ...and the advance is run once drawn (_progRun), from this position
    // at this moment
    this._prog = dur>0 && playing ? { dur, pos, at: Date.now() } : null;
    // THE ELAPSED TIME OWNS ITS OWN REPAINT. As rendered text it would freeze:
    // this card only re-renders on a signature change, and a track playing is
    // not one. The bar beside it is a CSS animation that keeps advancing, so
    // the fill would move while the number sat still until the next dashboard
    // load. <hk-countdown> already exists to solve exactly that for timers, so
    // it does this too, via `since` (see modules/hk-timers.js).
    //
    //   playing -> since = the epoch ms at which the track was at 0:00
    //   paused  -> hold  = a fixed number of seconds the interval must not walk
    //
    // The static text INSIDE the element is the fallback, and it matters on
    // the pages that do not load hk-timers.js: an un-upgraded custom element
    // is just an inline box, so without this the time would be blank rather
    // than merely stale. On upgrade, paint() overwrites it.
    //
    // The DURATION stays a plain span -- it does not move.
    const elapsed = dur>0
      ? (playing
          ? `<hk-countdown since="${Date.now() - Math.round(pos*1000)}" total="${Math.round(dur)}">${clock(pos)}</hk-countdown>`
          : `<hk-countdown hold="${Math.round(pos)}" total="${Math.round(dur)}">${clock(pos)}</hk-countdown>`)
      : '--:--';
    const times = dur>0
      ? `<span>${elapsed}</span><span>${clock(dur)}</span>`
      : `<span>--:--</span><span>--:--</span>`;
    // `bare: true` drops the glass plate and its padding. The Play Music page
    // passes it because this control lives INSIDE the now-playing card -- a
    // second surface there is a plate on top of a plate, and that second
    // plate, plus the transport row sitting between the two, makes one player
    // read as three separate objects.
    // `parts` SPLITS THE TWO CONTROLS INTO SEPARATE INSTANCES, which the
    // now-playing BAR needs: at 104px tall there is no room for a stack of
    // progress + times + volume in one column, so the bar puts the progress
    // under the song name and the volume alone in the middle. Two cards, each
    // naming the part it draws. Omit it and you get both, which is what the
    // full Play Music player passes.
    //
    // The margins between the parts belong to the STACK, so a lone part drops
    // them -- see .media-bare.only-* below. Without that a volume-only card
    // renders 8px low inside its own box and no amount of align-self on the
    // grid area can centre it.
    const parts = Array.isArray(this._config.parts) && this._config.parts.length
      ? this._config.parts : ["progress", "volume"];
    const hasProg = parts.indexOf("progress") >= 0;
    const hasVol  = parts.indexOf("volume") >= 0;
    const cls = (this._config.bare ? "media-bare" : "surface compact")
      + (hasProg && !hasVol ? " only-prog" : "")
      + (hasVol && !hasProg ? " only-vol" : "")
      + (this._config.phone_times === false ? " no-phone-times" : "")
      + (s ? "" : " off");
    return `<div class="${cls}">
      ${hasProg ? `<div class="prog-track"><div class="prog-fill" ${fill}></div></div>
      <div class="prog-times">${times}</div>` : ""}
      ${hasVol ? `<div class="range-wrap" data-hk-control><input class="filled" data-vol type="range" min="0" max="100" step="1" value="${vol}" style="--hk-fill:${vol}%"></div>` : ""}
    </div>`;
  }

  _bind(){
    // Resolved, not this._config.entity: with entity_from the config entity is
    // only the fallback, and a volume drag has to land on the speaker the card
    // is actually showing.
    // `call` LOGS A REJECTION. This card is the one that does not extend
    // HkBase, so it does not get that base class's _call() -- and a bare
    // service call whose promise is dropped makes a thermostat setpoint that
    // never reached HA look identical to one that did. Resolves either way:
    // nothing in here has a recovery to offer, the point is only that the
    // failure is not invisible.
    const root=this.shadowRoot, id=this._entityId(),
      call=(d,s,data={})=>Promise.resolve(this._svc(d,s,{entity_id:id,...data}))
        .catch(err=>{ console.error('hk-control-card: '+d+'.'+s+' failed',data,err); });
    // ---- thermostat ring -------------------------------------------------
    // One pointer handler on the SVG rather than one per knob: on a wall tablet
    // a finger lands somewhere NEAR a handle, not on it, and the 54px-wide
    // transparent `hit` stroke plus "whichever setpoint is closer" is what makes
    // that forgiving. Grabbing the knob elements directly means a 26px target.
    const ring=root.querySelector("[data-ring]");
    if(ring){
      const st=this._state(), aa=st?.attributes||{};
      const min=Number(aa.min_temp)||45, max=Number(aa.max_temp)||95;
      const step=Number(aa.target_temp_step)||1;
      const mode=st?.state||"off";
      const range = mode==="heat_cool" && Number.isFinite(Number(aa.target_temp_low))
                                       && Number.isFinite(Number(aa.target_temp_high));
      const face=root.querySelector("[data-face]");
      let grabbed=null, preview=null;

      // Pointer -> temperature. The ring runs 135deg..405deg with y down, so
      // this is the inverse of _pt(): unwrap the angle into that window and
      // anything outside it (the gap at the bottom) clamps to the nearer end.
      // Must match the viewBox in _climate(). The ring's centre is (100,100) in
      // a 200x172 box, so it is NOT the element's centre and cannot be taken as
      // half the bounding rect -- that error puts every drag a few degrees out,
      // worst at the top of the dial where the handles usually sit.
      const RING_VB={w:200,h:172,cx:100,cy:100};
      const tempAt=e=>{
        const r=ring.getBoundingClientRect();
        const dx=e.clientX-(r.left+r.width*(RING_VB.cx/RING_VB.w));
        const dy=e.clientY-(r.top +r.height*(RING_VB.cy/RING_VB.h));
        let deg=Math.atan2(dy,dx)*180/Math.PI;          // -180..180, y down
        let rel=(deg-135+360)%360;                       // 0 at f=0
        if(rel>270) rel = (rel-270 < 360-rel) ? 270 : 0; // in the gap: nearest end
        const t=min+(rel/270)*(max-min);
        return Math.max(min,Math.min(max,Math.round(t/step)*step));
      };
      // THE DIAL FOLLOWS THE FINGER: the number, the dot and its band, live
      // (it moved only once the thermostat reported the new setpoint)
      const frac=t=>Math.max(0,Math.min(1,(t-min)/(max-min)));
      const geo=(f0,f1,which,t)=>{
        const kn=ring.querySelector('[data-knob="'+which+'"]');
        if(kn){ const p=this._pt(frac(t),78); kn.setAttribute("cx",p[0].toFixed(2)); kn.setAttribute("cy",p[1].toFixed(2)); }
        let bnd=ring.querySelector(".bnd");
        if(!bnd && f1>f0){
          bnd=document.createElementNS("http://www.w3.org/2000/svg","path");
          bnd.setAttribute("class","bnd"); bnd.setAttribute("stroke","url(#bandg)");
          const trk=ring.querySelector(".trk"); if(trk&&trk.nextSibling) ring.insertBefore(bnd,trk.nextSibling); else ring.appendChild(bnd);
        }
        if(bnd) bnd.setAttribute("d", f1>f0 ? this._arc(f0,f1,78) : "");
        const g=ring.querySelector("#bandg"), a0=this._pt(f0,78), a1=this._pt(f1,78);
        if(g){ g.setAttribute("x1",a0[0].toFixed(2)); g.setAttribute("y1",a0[1].toFixed(2)); g.setAttribute("x2",a1[0].toFixed(2)); g.setAttribute("y2",a1[1].toFixed(2)); }
      };
      const paint=(which,t)=>{
        if(!range){
          if(face) face.textContent=Math.round(t)+"\u00b0";
          geo(0,frac(t),"single",t);
          return;
        }
        let lo=Number(aa.target_temp_low), hi=Number(aa.target_temp_high);
        // the two setpoints never cross, on the dial as on the thermostat
        if(which==="low") lo=Math.min(t,hi-step); else hi=Math.max(t,lo+step);
        if(face) face.textContent=Math.round(lo)+" \u2013 "+Math.round(hi);
        geo(frac(lo),frac(hi),which,which==="low"?lo:hi);
      };
      // NOTHING IS PAINTED OR COMMITTED UNTIL THE GESTURE IS UNAMBIGUOUS.
      //
      // Grabbing and repainting on pointerdown means merely brushing the dial
      // while scrolling jumps the number under your finger -- and then pointerup
      // writes it to the thermostat. pan-y above stops most of that by handing
      // vertical scrolls to the page, but the browser only decides after a few
      // pixels, and it reports that decision by CANCELLING the pointer. So the
      // two halves are: wait for SLOP before showing anything, and treat
      // pointercancel as "the page took this, forget it".
      //
      // A stationary tap still sets the setpoint on lift -- that is deliberate;
      // a tap is not ambiguous.
      var SLOP=6, startX=0, startY=0, pending=null;

      const done=()=>{
        this._dragging=false;
        if(this._deferred){ this._deferred=false; this._render(); }
      };
      const abandon=()=>{
        pending=null;
        if(grabbed){
          const was=grabbed; grabbed=null; preview=null;
          if(range) paint(was, was==="low"?Number(aa.target_temp_low):Number(aa.target_temp_high));
          else paint("single",Number(aa.temperature));
        }
        if(range && face){
          face.textContent=Math.round(Number(aa.target_temp_low))+" \u2013 "+
                           Math.round(Number(aa.target_temp_high));
        }
        done();
      };

      ring.onpointerdown=e=>{
        if(mode==="off") return;
        // NO SETPOINT TO MOVE (fan only, dry, or a range mode without both
        // ends): the dial takes no touch -- it would draw "0°"/"NaN°" and send
        // a setpoint the mode does not use
        if(!range && (aa.temperature==null || !Number.isFinite(Number(aa.temperature)))) return;
        ring.setPointerCapture(e.pointerId);
        startX=e.clientX; startY=e.clientY;
        const t=tempAt(e);
        var which;
        if(range){
          const lo=Number(aa.target_temp_low), hi=Number(aa.target_temp_high);
          which = Math.abs(t-lo) <= Math.abs(t-hi) ? "low" : "high";
        } else which="single";
        // Armed, not grabbed. No paint.
        pending={which:which, t:t};
        this._dragging=true;
      };
      ring.onpointermove=e=>{
        if(!ring.hasPointerCapture(e.pointerId)) return;
        if(pending){
          const dx=e.clientX-startX, dy=e.clientY-startY;
          if(dx*dx+dy*dy <= SLOP*SLOP) return;      // not yet a drag
          grabbed=pending.which; pending=null;      // promoted
        }
        if(!grabbed) return;
        preview=tempAt(e); paint(grabbed,preview);
      };
      ring.onpointercancel=e=>{
        // The browser took the gesture for a page scroll. Put the face back.
        try{ ring.releasePointerCapture(e.pointerId); }catch(_){}
        abandon();
      };
      ring.onpointerup=e=>{
        if(!grabbed && !pending){ done(); return; }
        ring.releasePointerCapture(e.pointerId);
        // Lifted without travelling: a tap on the ring, which sets that point.
        if(!grabbed && pending){ grabbed=pending.which; preview=pending.t; pending=null; }
        const t=preview, which=grabbed; grabbed=null;
        paint(which,t);
        if(which==="single"){
          this._hold={which:which,single:t,until:Date.now()+8000};
          call(this._heater()?"water_heater":"climate","set_temperature",{temperature:t});
          done();
          return;
        }
        // Setpoints cannot cross. One step of separation is enforced here
        // rather than left to the thermostat, which silently rejects an
        // inverted pair and leaves the dial showing a value it never took.
        let lo=Number(aa.target_temp_low), hi=Number(aa.target_temp_high);
        if(which==="low") lo=Math.min(t,hi-step); else hi=Math.max(t,lo+step);
        this._hold={which:which,lo:lo,hi:hi,until:Date.now()+8000};
        call("climate","set_temperature",{target_temp_low:lo,target_temp_high:hi});
        done();
      };
    }
    root.querySelectorAll("[data-tstat-details]").forEach(b=>b.onclick=()=>window.hkShell.moreInfo(id,this));
    root.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>call("climate","set_hvac_mode",{hvac_mode:b.dataset.mode}));
    const big=root.querySelector("[data-big]");
    if(big) this._bindBig(big,call);
    root.querySelectorAll("[data-fan]").forEach(b=>b.onclick=()=>call("climate","set_fan_mode",{fan_mode:b.dataset.fan}));
    root.querySelectorAll("[data-option]").forEach(b=>b.onclick=()=>call("select","select_option",{option:b.dataset.option}));
    root.querySelectorAll("[data-toggle]").forEach(b=>b.onclick=()=>call("switch","toggle"));
    root.querySelectorAll("[data-valve]").forEach(b=>b.onclick=()=>call("valve",b.dataset.valve==="open"?"open_valve":"close_valve"));
    // the water heater's dial (_waterDial): off through its own turn_off
    // where it has one, else "off" as a mode; a mode turns it on in that mode
    root.querySelectorAll("[data-wh]").forEach(b=>b.onclick=()=>{
      const m=b.dataset.wh, st=this._state(), ff=Number(st?.attributes?.supported_features)||0;
      const ops=st?.attributes?.operation_list||[];
      if(m==="off") return (ff&8) ? call("water_heater","turn_off") : call("water_heater","set_operation_mode",{operation_mode:"off"});
      if(m==="on") return call("water_heater","turn_on");
      if(st?.state==="off" && (ff&8) && !ops.includes("off")) call("water_heater","turn_on");
      call("water_heater","set_operation_mode",{operation_mode:m});
    });
    root.querySelectorAll("[data-wh-away]").forEach(b=>b.onclick=()=>call("water_heater","set_away_mode",{away_mode:b.dataset.whAway==="on"}));
    root.querySelectorAll("[data-water-mode]").forEach(b=>b.onclick=()=>call("water_heater","set_operation_mode",{operation_mode:b.dataset.waterMode}));
    // No +/- steppers on either slider. With appearance:none the
    // fill is ours to draw, so it has to be repainted as the thumb moves --
    // `oninput` fires continuously during a drag, `onchange` only on release,
    // and the service call stays on release so a drag does not fire fifty
    // volume_set calls at the speaker.
    const paint=el=>{
      const min=Number(el.min)||0, max=Number(el.max);
      const p = max>min ? ((Number(el.value)-min)/(max-min))*100 : 0;
      el.style.setProperty("--hk-fill", p.toFixed(2)+"%");
    };
    // ------------------------------------------------------ SLIDER DRAG
    //
    // THE BROWSER DOES NOT GET TO DRIVE THESE. Catching a slider while
    // scrolling must not move it, and touch-action alone does not deliver that.
    //
    // `touch-action: pan-y` on the input asks the browser to keep vertical
    // panning for the page. It is correct and it is NOT ENOUGH: the
    // arbitration happens on the first touchmove, and a real finger starting a
    // scroll on a big touchscreen rarely moves straight up. Enough horizontal
    // jitter and Chrome awards the gesture to the range, which then drags and
    // fires `change` -- a value written to the home.
    //
    // So the native input keeps drawing (track, thumb, fill) and stops
    // HANDLING: `pointer-events:none` on the input, and the wrapper runs the
    // gesture itself. Nothing moves until the drag is confirmed HORIZONTAL,
    // which means an accidental catch does not even twitch the thumb, let
    // alone send anything.
    //
    // WHAT THIS DELIBERATELY GIVES UP: tap-to-set on touch. A native range
    // jumps to wherever you tap the track; here a touch must DRAG. On a page
    // of stacked controls that is the whole hazard in one gesture, and
    // the Home app's own sliders want a drag too. A MOUSE keeps tap-to-set --
    // there is no scroll to confuse it with.
    //
    // KEYBOARD IS UNAFFECTED. `pointer-events:none` does not stop focus or key
    // handling, so the input still fires its own `input`/`change` for arrow
    // keys and the handlers below still commit them.
    // SLIDER_SLOP, not SLOP -- the thermostat ring above already declares a
    // `var SLOP=6` in this same _bind() scope, and reusing the name throws
    // "Identifier 'SLOP' has already been declared", which takes out every
    // card in this file. A new Function(src) check catches scope collisions
    // like this one.
    const SLIDER_SLOP=8, THUMB=26;
    const wireSlider=(el,commit)=>{
      if(!el) return;
      const wrap=el.parentElement;
      const bounds=()=>{
        const a=this._state()?.attributes||{};
        const isVol = el.hasAttribute("data-vol");
        return {min:isVol?0:Number(a.min)||0, max:isVol?100:Number(a.max), step:isVol?1:(Number(a.step)||1)};
      };
      // Same mapping the UA uses: the thumb's CENTRE travels the track inset by
      // half a thumb at each end, so the usable run is width - THUMB. Using the
      // full width here would put the fill and the thumb out of step at both
      // extremes.
      const valueAt=(clientX)=>{
        const b=bounds(), r=el.getBoundingClientRect();
        const usable=Math.max(1,r.width-THUMB);
        let pct=(clientX-r.left-THUMB/2)/usable;
        pct=Math.max(0,Math.min(1,pct));
        let v=b.min+pct*(b.max-b.min);
        v=Math.round(v/b.step)*b.step;
        return Math.max(b.min,Math.min(b.max,v));
      };
      const show=(v)=>{ el.value=String(v); el.dispatchEvent(new Event("input")); };
      // UNDER A FINGER, as the dial: a redraw while dragging (another room's
      // volume, a position update) rebuilds the slider and the thumb stops
      // following the finger -- `_onClient` waits for the lift (_deferred)
      const held=(on)=>{
        this._dragging=on;
        if(!on && this._deferred){ this._deferred=false; this._render(); }
      };
      let g=null;
      wrap.addEventListener("pointerdown",(e)=>{
        g={x:e.clientX,y:e.clientY,live:e.pointerType==="mouse",v:null};
        if(g.live){ try{wrap.setPointerCapture(e.pointerId);}catch(_){} held(true); g.v=valueAt(e.clientX); show(g.v); }
      });
      wrap.addEventListener("pointermove",(e)=>{
        if(!g) return;
        if(!g.live){
          const dx=Math.abs(e.clientX-g.x), dy=Math.abs(e.clientY-g.y);
          if(dx<SLIDER_SLOP&&dy<SLIDER_SLOP) return;   // still ambiguous
          if(dx<=dy){ g=null; return; }             // vertical: the page's, let go
          g.live=true; held(true); try{wrap.setPointerCapture(e.pointerId);}catch(_){}
        }
        g.v=valueAt(e.clientX); show(g.v);
        e.preventDefault();
      },{passive:false});
      wrap.addEventListener("pointerup",(e)=>{
        if(!g) return;
        const v=g.v, live=g.live; g=null;
        try{wrap.releasePointerCapture(e.pointerId);}catch(_){}
        if(v!==null) commit(v);
        if(live) held(false);
      });
      // The browser took the gesture for a page scroll. Nothing was sent; put
      // the thumb back where the state says it is.
      wrap.addEventListener("pointercancel",()=>{
        const was=g; g=null;
        if(was&&was.live){ this._deferred=false; this._dragging=false; }
        if(was&&(was.live||was.v!==null)) this._render();
      });
    };

    const vol=root.querySelector("[data-vol]");
    if(vol){
      // ONE COMMIT PATH, because the slider has two (a drag ends in
      // wireSlider's commit; arrow keys and a click fire `change`) and a group
      // has to be handled in both.
      //
      // AN AD-HOC GROUP'S LEADER IS NOT A GROUP VOLUME. Music Assistant gives
      // its own SYNC groups (an "Everywhere" or "Downstairs" group) a real group
      // volume. An AD-HOC group, which is what `media_player.join` builds and
      // what Transfer to 2+ rooms produces, gets none of it: two speakers at
      // 0.20 and 0.40 joined, leader set to 0.10, and the leader goes to 0.10
      // while THE OTHER STAYS AT 0.40. The slider would silently control one
      // room out of two.
      //
      // EVERY MEMBER TAKES THE LEVEL ASKED FOR: set 20 after a transfer and
      // every speaker in it goes to 20. Proportional scaling is the wrong model:
      // after a transfer the rooms are wherever they each happened to be, and
      // the slider is how you make them agree. One number on screen, one level
      // in every room it is playing in.
      //
      // `volume_set` takes a list, so this is still ONE service call.
      const setVol=(pct)=>{
        const next=Math.max(0,Math.min(1,pct/100));
        let members=this._state()?.attributes?.group_members||[];
        // group_members is [] on a lone speaker and a real list on an ad-hoc
        // group's leader -- but NONE on an MA sync group, whose membership is
        // not readable from Home Assistant at all (see the Music feature's
        // preset notes). So a sync group's members are CONFIGURED, keyed by the
        // group entity.
        //
        // Without this the presets would behave differently from everything
        // else: an ad-hoc set levelled and a sync group scaled proportionally,
        // from the same slider, on selections that look identical in the picker.
        let sync=false;
        if(members.length<2){
          // The integration knows a preset's rooms (hkMusic); members_map is
          // the older, YAML way of saying the same thing.
          const preset=window.hkMusic&&window.hkMusic.presets().filter(p=>p.entity===id)[0];
          const m=(preset&&preset.members)||(this._config.members_map||{})[id];
          if(m&&m.length>1){ members=m; sync=true; }
        }
        if(members.length<2) return call("media_player","volume_set",{volume_level:next});
        // AN AD-HOC GROUP IS ONE CALL. group_members already includes the
        // leader, and setting the leader alone does NOT scale anything -- so
        // every member is named in the call.
        if(!sync) return call("media_player","volume_set",{entity_id:members,volume_level:next});
        // A SYNC GROUP IS TWO, AND THE ORDER IS THE WHOLE TRICK. Setting the
        // group entity scales its members, so doing it after would undo the
        // levelling, and doing it in the same call leaves the order to chance.
        // Set the group, let it scale, then level the members over the top --
        // which also leaves the group itself reading the number on the slider.
        return Promise.resolve(this._svc("media_player","volume_set",
            {entity_id:id,volume_level:next}))
          .then(()=>this._svc("media_player","volume_set",
            {entity_id:members,volume_level:next}))
          .catch(err=>{ console.error("hk-control-card: group volume_set failed",err); });
      };
      vol.oninput=()=>paint(vol);
      vol.onchange=()=>setVol(Number(vol.value));
      wireSlider(vol,(v)=>setVol(v));
    }
    const range=root.querySelector("[data-number]");
    if(range){
      const unit=this._state()?.attributes?.unit_of_measurement||"", live=root.querySelector("[data-live]");
      range.oninput=()=>{paint(range); if(live) live.textContent=this._valueText(Number(range.value), unit);};
      range.onchange=()=>call("number","set_value",{value:Number(range.value)});
      wireSlider(range,(v)=>call("number","set_value",{value:v}));
    }
  }
}
// its size in HA's Sections view (hk-base.js GRID)
// Lovelace's entry: the host adapter (loaded at bootstrap, before any card file)
// turns each object it hands the card into a client for `_onClient`.
window.hkHostClient.entry(HkControlCard);
if (window.hkCards && window.hkCards.sized) window.hkCards.sized('hk-control-card', HkControlCard);
if(!customElements.get("hk-control-card")) customElements.define("hk-control-card",HkControlCard);

// ------------------------------------------------------------------ editor
// Same factory the rest of the library uses (window.hkCards.editor). Loaded as
// a separate Lovelace resource, so hk-cards.js may not have run yet -- hence
// the guard and the hk-cards-ready listener rather than assuming order.
(function () {
  function wire() {
    var C = window.hkCards;
    if (!C || !C.editor || HkControlCard.getConfigElement) return;
    var etag = C.editor("hk-control-card", [
      // `entity` is not marked required: entity_from is the alternative, and
      // the Play Music page uses it precisely because the speaker is not known
      // at config time.
      { name: "entity", selector: { entity: {} } },
      { type: "grid", name: "", schema: [
        { name: "name", selector: { text: {} } },
        // Overrides the control drawn, which is otherwise the entity's own
        // domain -- every branch _render() has.
        { name: "control", selector: C.selOptions(["climate", "number", ["select", "Option buttons"],
          ["switch", "Switch"], ["valve", "Valve"], ["water_heater", "Water heater"], "media_player"]) }
      ] },
      C.section("Appearance", [
        { type: "grid", name: "", schema: [
          { name: "icon", selector: { icon: {} } },
          { name: "color", selector: C.selColour() },
          { name: "bare", selector: { boolean: {} } }
        ] }
      ], "mdi:palette"),
      // {selector, map} -- resolve the entity at RENDER time from another
      // entity's state. Free-form, so a YAML sub-editor is the honest control.
      C.section("Advanced", [
        { name: "entity_from", selector: { object: {} } }
      ], "mdi:cog")
    ]);
    HkControlCard.getConfigElement = function () { return document.createElement(etag); };
    HkControlCard.getStubConfig = function (input) {
      var client = window.hkCards.asClient(input), ids = client ? Object.keys(client.states) : [];
      for (var i = 0; i < ids.length; i++) {
        if (ids[i].indexOf("climate.") === 0) return { entity: ids[i] };
      }
      return { entity: "climate.example" };
    };
  }
  wire();
  window.addEventListener("hk-cards-ready", wire);
})();

window.customCards=window.customCards||[];
if(!window.customCards.some(c=>c.type==="hk-control-card")) window.customCards.push(
  {type:"hk-control-card",name:"HK Control (automatic)",description:"Draws a dial, slider or media controls depending on the entity. Prefer HK Thermostat, Slider or Media Controls.",preview:true});

// ------------------------------------------------------- the named variants
//
// ONE IMPLEMENTATION, three names. 70% of this file is shared machinery --
// entity_from, the re-render gate, _state, the glyph, the colour map, _bind
// and the glass surface -- and four of the seven control branches are 4-8
// lines each. So splitting the card would mean seven copies of the machine,
// which is the opposite of the tile family, where the scene tile differs
// from the pill in 33 measured style properties and subclasses are right.
// Group by the measured box: all seven draw the same box.
//
// What the generic name does hide is which control you are getting, so each
// of the three that a page actually places gets its own picker entry, its
// own stub and an editor showing only its own options. Each subclass is
// `control:` and nothing else -- they render through exactly the same code.
(function () {
  function variant(tag, control, name, description, extra, stubDomain) {
    if (customElements.get(tag)) return;
    class V extends HkControlCard {
      setConfig(config) {
        // The variant IS the control; a config cannot override it, or the name
        // on the page would stop describing what is drawn.
        super.setConfig(Object.assign({}, config, { control: control }));
        // `dial_width`: this wide, or its cell's width where that is less --
        // the Climate page's dials (hk-strategy.js), whose `auto` tracks grow
        // to it and no further. (Less its 4 px side margins: every grid
        // child has them, hk-layout.js `#root>*`, and 100% leaves them out.)
        if (this.style) {
          this.style.width = (config && config.dial_width) || '';
          this.style.maxWidth = config && config.dial_width ? '100%' : '';
        }
      }
    }
    // its size in HA's Sections view (hk-base.js GRID)
    if (window.hkCards && window.hkCards.sized) window.hkCards.sized(tag, V);
    customElements.define(tag, V);

    function wire() {
      var C = window.hkCards;
      // hasOwnProperty, NOT truthiness: V EXTENDS HkControlCard, so it inherits
      // the base card's getConfigElement through the prototype chain and a
      // plain `V.getConfigElement` guard reads as "already wired". All three
      // variants would then share the generic editor and the base's climate
      // stub -- the same trap as getStubConfig in the tile family. A static is
      // INHERITED, so "does it have one" is always hasOwnProperty here.
      if (!C || !C.editor ||
          Object.prototype.hasOwnProperty.call(V, "getConfigElement")) return;
      var etag = C.editor(tag, [
        { name: "entity", selector: { entity: { filter: { domain: control } } } },
        { name: "name", selector: { text: {} } },
        C.section("Appearance", [
          { type: "grid", name: "", schema: [
            { name: "icon", selector: { icon: {} } },
            { name: "color", selector: C.selColour() }
          ].concat(extra || []) }
        ], "mdi:palette"),
        C.section("Advanced", [
          { name: "entity_from", selector: { object: {} } }
        ], "mdi:cog")
      ]);
      V.getConfigElement = function () { return document.createElement(etag); };
      V.getStubConfig = function (input) {
        var client = window.hkCards.asClient(input), ids = client ? Object.keys(client.states) : [];
        for (var i = 0; i < ids.length; i++) {
          if (ids[i].indexOf(stubDomain + ".") === 0) return { entity: ids[i] };
        }
        return { entity: stubDomain + ".example" };
      };
    }
    wire();
    window.addEventListener("hk-cards-ready", wire);

    if (!window.customCards.some(function (c) { return c.type === tag; })) {
      window.customCards.push({ type: tag, name: name, description: description, preview: true });
    }
  }

  // `bare`: no glass surface and no name of its own, for a card that already
  // draws the plate and names the entity (label and help: hk-base.js).
  var BARE = { name: "bare", selector: { boolean: {} } };

  variant("hk-thermostat-card", "climate", "HK Thermostat",
    "A thermostat dial with the current temperature, target and mode buttons.",
    [BARE], "climate");

  variant("hk-slider-card", "number", "HK Slider",
    "A slider for a number entity, such as a battery charge limit or reserve.",
    [BARE, { name: "layout", selector: { select: { mode: "dropdown", options: [
      { value: "compact", label: "Compact" }, { value: "tile", label: "Tile (as tall as the Energy page's cards)" }] } } }], "number");

  variant("hk-media-control-card", "media_player", "HK Media Controls",
    "Progress bar and volume slider for a media player.",
    // `bare`: without the glass surface, for when this sits inside a card that
    // already draws the plate (the now-playing card).
    [{ name: "bare", selector: { boolean: {} } },
     // Leave `parts` empty for both. The bar splits them into two instances.
     // {value,label}, not bare strings -- tests/test_editors.js requires a
     // readable name on every dropdown option.
     { name: "members_map", label: "Sync group members",
       helper: "Group entity -> its speakers. A sync group's membership is not readable from HA; without it the volume slider cannot level one.",
       selector: { object: {} } },
     { name: "parts", selector: { select: { multiple: true, mode: "list",
       options: [{ value: "progress", label: "Progress bar" },
                 { value: "volume", label: "Volume slider" }] } } }],
    "media_player");
})();
