/* musik-card – Music Assistant: großes Cover, Steuerung, Lautstärke, Bibliothek, Räume
 * Für Wand-Screens im Querformat (Echo Show 5 mit TECHO5/dashcast, 960×480) und fürs Handy
 * (unter 600 px Breite wird gestapelt). Rolle „Medien“ = --zh-media (pink).
 *
 * type: custom:musik-card
 * entity: media_player.kitchen_music          # Player dieses Screens („hier“)
 * mass_entry: 01M5PM…                          # config_entry_id von Music Assistant (für die Bibliothek)
 * players:                                     # Räume (Chips); Antippen = diesen Raum steuern
 *   - { entity: media_player.living_room_music, name: Wohnzimmer, icon: mdi:sofa }
 * tabs: [playlist, radio, album, artist]       # optional, Reihenfolge der Bibliotheks-Reiter
 */
const MSC_ACC = "var(--zh-media, var(--pink-color))";
const MSC_TINT = (c, p = 16) => `color-mix(in srgb, ${c} ${p}%, var(--card-background-color))`;
const MSC_F = { PAUSE: 1, SEEK: 2, VOLUME_SET: 4, VOLUME_MUTE: 8, PREVIOUS: 16, NEXT: 32, SHUFFLE: 32768, REPEAT: 262144 };
const MSC_TABS = {
  playlist: { label: "Playlists", icon: "mdi:playlist-music" },
  radio: { label: "Sender", icon: "mdi:radio" },
  album: { label: "Alben", icon: "mdi:album" },
  artist: { label: "Künstler", icon: "mdi:account-music" },
  track: { label: "Titel", icon: "mdi:music-note" },
};
const MSC_REPEAT = { off: "all", all: "one", one: "off" };
const MSC_LIB = new Map(); // "entry|type" -> { at, items }
const MSC_LIB_TTL = 10 * 60 * 1000;

class MusikCard extends HTMLElement {
  setConfig(config) {
    if (!config.entity) throw new Error("entity fehlt");
    this._config = { tabs: ["playlist", "radio", "album", "artist"], players: [], ...config };
    this._target = this._config.entity;
    this._tab = this._config.tabs[0];
    this._busy = null;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    clearInterval(this._tick);
    this._tick = setInterval(() => this._progress(), 1000);
  }
  disconnectedCallback() { clearInterval(this._tick); }

  getCardSize() { return 8; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._loadLib(this._tab);
    const ids = [this._config.entity, ...this._config.players.map((p) => p.entity)];
    const sig = [this._target, this._tab, this._libSig(),
      ...ids.map((id) => {
        const s = hass.states[id];
        if (!s) return "-";
        const a = s.attributes;
        return [s.state, a.media_title, a.media_artist, a.entity_picture, a.volume_level, a.is_volume_muted, a.shuffle, a.repeat,
          a.media_position_updated_at, a.media_duration].join("~");
      })].join("|");
    if (sig === this._sig || this._dragging) return;
    this._sig = sig;
    this._render();
  }

  /* ---------- Hilfen ---------- */
  _st(id) { return this._hass && this._hass.states[id]; }
  _playing(id) { const s = this._st(id); return !!s && ["playing", "paused", "buffering", "idle"].includes(s.state) && !!s.attributes.media_title; }
  _name(id) {
    const p = this._config.players.find((x) => x.entity === id);
    if (p && p.name) return p.name;
    const s = this._st(id);
    return (s && s.attributes.friendly_name) || id;
  }
  _fmt(sec) {
    sec = Math.max(0, Math.round(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }
  _position() {
    const m = this._st(this._target);
    if (!m) return null;
    const a = m.attributes;
    if (!a.media_duration || a.media_position == null) return null;
    let pos = a.media_position;
    if (m.state === "playing" && a.media_position_updated_at) pos += (Date.now() - new Date(a.media_position_updated_at).getTime()) / 1000;
    return { pos: Math.min(pos, a.media_duration), dur: a.media_duration };
  }
  _progress() {
    const r = this.shadowRoot;
    const p = this._hass && this._position();
    const bar = r && r.querySelector(".bar i");
    if (!p || !bar) return;
    bar.style.width = `${(100 * p.pos) / p.dur}%`;
    r.querySelector(".t-pos").textContent = this._fmt(p.pos);
    r.querySelector(".t-dur").textContent = this._fmt(p.dur);
  }

  /* ---------- Bibliothek (Music-Assistant-Favoriten) ---------- */
  _libSig() { const e = MSC_LIB.get(`${this._config.mass_entry}|${this._tab}`); return e ? `${e.at}:${e.items ? e.items.length : "x"}` : "none"; }
  async _loadLib(type, force = false) {
    const entry = this._config.mass_entry;
    if (!entry || !this._hass) return;
    const key = `${entry}|${type}`;
    const have = MSC_LIB.get(key);
    if (!force && have && (have.loading || Date.now() - have.at < MSC_LIB_TTL)) return;
    MSC_LIB.set(key, { ...(have || { at: 0, items: null }), loading: true });
    let items = null;
    try {
      const r = await this._hass.callWS({
        type: "call_service", domain: "music_assistant", service: "get_library", return_response: true,
        service_data: { config_entry_id: entry, media_type: type, favorite: true, limit: 40, order_by: "name" },
      });
      items = ((r && r.response && r.response.items) || []).map((i) => ({
        uri: i.uri, name: i.name, type: i.media_type, image: i.image,
        sub: (i.artists || []).map((x) => x.name).join(", "),
      }));
    } catch (e) {
      items = [];
      console.warn("musik-card: Bibliothek nicht geladen", e);
    }
    MSC_LIB.set(key, { at: Date.now(), items });
    this._sig = null;
    if (this._hass) this.hass = this._hass;
  }

  /* ---------- Layouts: cover (Standard), wand, ambient, auto ---------- */
  _mode(media) {
    const l = this._config.layout || "cover";
    if (l !== "auto") return l;
    if (media && !this._wasMedia) this._view = null; // neue Wiedergabe → wieder Ambient
    this._wasMedia = media;
    return this._view || (media ? "ambient" : "wand");
  }

  _renderScreen(mode, x) {
    const c = this._config;
    const { t, a, st, has, media, pic, vol, lib, rooms, elsewhere, here } = x;
    const icon = (d, size = 24, fill = false) =>
      `<svg width="${size}" height="${size}" viewBox="0 0 24 24" ${fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${d}</svg>`;
    const I = {
      play: '<path d="M7 5l12 7-12 7z"/>',
      pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
      prev: '<path d="M18 6l-9 6 9 6zM6 6v12"/>', next: '<path d="M6 6l9 6-9 6zM18 6v12"/>',
      home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
      down: '<path d="M12 4v12M6 12l6 6 6-6"/>',
    };
    const playing = st === "playing";
    const homeBtn = c.home_path ? `<button class="nav" data-act="home" aria-label="Start">${icon(I.home, 26)}</button>` : "";
    const fetchBtn = !media && elsewhere.length
      ? `<button class="pill" data-act="fetch" data-from="${elsewhere[0]}">${icon(I.down, 18)}${ZH.esc(this._name(elsewhere[0]))} hierher holen</button>`
      : t !== here && media ? `<button class="pill" data-act="fetch" data-from="${t}">${icon(I.down, 18)}Hierher holen</button>` : "";
    const roomChips = rooms.length > 1 ? rooms.map((r) => `<button class="chip${r.entity === t ? " on" : ""}" data-act="room" data-entity="${r.entity}">${
      this._st(r.entity) && this._st(r.entity).state === "playing" ? '<i class="dot"></i>' : ""}${ZH.esc(r.name || this._name(r.entity))}</button>`).join("") : "";
    const tabs = c.tabs.filter((k) => MSC_TABS[k]).map((k) =>
      `<button class="chip${k === this._tab ? " on" : ""}" data-act="tab" data-tab="${k}">${MSC_TABS[k].label}</button>`).join("");
    const tiles = !lib || !lib.items ? '<div class="empty">Lädt …</div>'
      : !lib.items.length ? `<div class="empty">Keine Favoriten in „${MSC_TABS[this._tab].label}“ – in Music Assistant mit ♥ markieren.</div>`
      : lib.items.map((i, n) => `<button class="tile${this._busy === i.uri ? " busy" : ""}${media && a.media_title === i.name ? " on" : ""}" data-act="play" data-n="${n}">
          ${i.image ? `<img src="${ZH.esc(i.image)}" alt="" loading="lazy">` : ""}
          <span class="lbl"><b>${ZH.esc(i.name)}</b><small>${MSC_TABS[i.type] ? MSC_TABS[i.type].label.replace(/s$|en$/, "") : ""}</small></span></button>`).join("");

    const css = `
      :host { --acc: ${MSC_ACC}; }
      ha-card { overflow: hidden; height: 100%; min-height: 440px; box-sizing: border-box; position: relative; font-family: inherit; }
      button { all: unset; cursor: pointer; box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
      button[disabled] { opacity: .3; cursor: default; }
      button:active { transform: scale(.96); }
      .chip { flex: none; height: 44px; padding: 0 18px; border-radius: 22px; display: inline-flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 500;
              color: var(--secondary-text-color); background: var(--secondary-background-color, rgba(127,127,127,.14)); }
      .chip.on { color: var(--primary-text-color); font-weight: 650; background: ${MSC_TINT(MSC_ACC, 30)}; }
      .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--acc); animation: p 1.6s ease-in-out infinite; }
      @keyframes p { 50% { opacity: .3; } }
      .nav { width: 48px; height: 48px; border-radius: 24px; display: grid; place-items: center; color: var(--secondary-text-color);
             background: var(--secondary-background-color, rgba(127,127,127,.14)); flex: none; }
      .pill { height: 44px; padding: 0 16px; border-radius: 22px; display: inline-flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 650; background: ${MSC_TINT(MSC_ACC, 30)}; }
      .row { display: flex; align-items: center; gap: 8px; overflow-x: auto; scrollbar-width: none; }
      .row::-webkit-scrollbar, .strip::-webkit-scrollbar { display: none; }`;

    let body;
    if (mode === "wand") {
      body = `
      <style>${css}
        .w { height: 100%; box-sizing: border-box; padding: 18px 20px; display: flex; flex-direction: column; gap: 14px; }
        .strip { flex: 1; min-height: 0; display: grid; grid-auto-flow: column; grid-template-rows: repeat(2, minmax(0, 1fr));
                 grid-auto-columns: calc((100% - 36px) / 4); gap: 12px; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; }
        .tile { position: relative; border-radius: 18px; overflow: hidden; scroll-snap-align: start; background: ${MSC_TINT(MSC_ACC, 14)}; display: flex; align-items: flex-end; }
        .tile img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
        .tile .lbl { position: relative; width: 100%; padding: 28px 14px 12px; display: flex; flex-direction: column; gap: 2px;
                     background: linear-gradient(transparent, rgba(0,0,0,.72)); color: #fff; }
        .tile b { font-size: 17px; font-weight: 700; line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .tile small { font-size: 15px; opacity: .85; }
        .tile.on { box-shadow: inset 0 0 0 3px var(--acc); }
        .tile.busy::after { content: ""; position: absolute; inset: 0; background: rgba(0,0,0,.45); }
        .empty { grid-row: 1 / -1; font-size: 15px; color: var(--secondary-text-color); padding: 30px 4px; }
        .now { flex: none; height: 84px; border-radius: 18px; background: var(--secondary-background-color, rgba(127,127,127,.14)); display: flex; align-items: center; gap: 12px; padding: 0 12px; }
        .now .art { width: 60px; height: 60px; border-radius: 12px; flex: none; background: ${MSC_TINT(MSC_ACC, 24)}; overflow: hidden; }
        .now .art img { width: 100%; height: 100%; object-fit: cover; }
        .now .txt { flex: 1; min-width: 0; text-align: left; }
        .now b { display: block; font-size: 17px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .now small { font-size: 14px; color: var(--secondary-text-color); }
        .rb { width: 56px; height: 56px; border-radius: 28px; display: grid; place-items: center; background: var(--card-background-color); font-size: 26px; font-weight: 600; flex: none; }
        .rb.main { width: 64px; height: 64px; border-radius: 32px; background: var(--acc); color: var(--card-background-color); }
        .vv { width: 34px; text-align: center; font-size: 16px; font-weight: 650; flex: none; }
      </style>
      <ha-card><div class="w">
        <div class="row">${homeBtn}${tabs}<span style="flex:1"></span>${fetchBtn || roomChips}</div>
        <div class="strip" data-tab="${this._tab}">${tiles}</div>
        <div class="now">
          <button class="txt" data-act="view" data-view="ambient" style="display:flex;align-items:center;gap:12px;flex:1;min-width:0">
            <span class="art">${pic ? `<img src="${pic}" alt="">` : ""}</span>
            <span style="min-width:0"><b>${media ? ZH.esc(a.media_title) : "Nichts läuft"}</b><small>${media ? ZH.esc(a.media_artist || "") : "Tippe oben auf einen Favoriten"}</small></span>
          </button>
          ${media ? `<button class="rb" data-act="vol" data-d="-0.05" aria-label="Leiser">−</button><span class="vv">${vol}</span><button class="rb" data-act="vol" data-d="0.05" aria-label="Lauter">+</button>
          <button class="rb" data-act="next" aria-label="Weiter"${has(MSC_F.NEXT) ? "" : " disabled"}>${icon(I.next)}</button>
          <button class="rb main" data-act="playpause" aria-label="${playing ? "Pause" : "Abspielen"}">${icon(playing ? I.pause : I.play, 30, true)}</button>` : ""}
        </div>
      </div></ha-card>`;
    } else {
      body = `
      <style>${css}
        .a { position: relative; height: 100%; box-sizing: border-box; padding: 20px 28px 0; display: flex; flex-direction: column; gap: 10px; overflow: hidden;
             background: ${MSC_TINT(MSC_ACC, 12)}; }
        .bg { position: absolute; inset: -60px; background-size: cover; background-position: center; filter: blur(50px) saturate(1.3) brightness(.55); opacity: .9; }
        .a > *:not(.bg) { position: relative; }
        .mid { flex: 1; display: flex; align-items: center; gap: 32px; min-height: 0; }
        .art { width: 180px; height: 180px; border-radius: 20px; overflow: hidden; flex: none; background: ${MSC_TINT(MSC_ACC, 24)}; box-shadow: 0 12px 32px rgba(0,0,0,.4); }
        .art img { width: 100%; height: 100%; object-fit: cover; }
        .ttl { font-size: 46px; font-weight: 800; line-height: 1.05; letter-spacing: -.02em; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .sub { font-size: 22px; margin-top: 10px; opacity: .8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .ctl { display: flex; align-items: center; justify-content: center; gap: 44px; padding: 0 0 4px; }
        .big { width: 88px; height: 88px; border-radius: 44px; display: grid; place-items: center; background: rgba(255,255,255,.14); }
        .big.main { width: 108px; height: 108px; border-radius: 54px; background: #fff; color: #111; }
        .vol { display: flex; align-items: center; gap: 14px; height: 56px; }
        .vol input { flex: 1; -webkit-appearance: none; appearance: none; height: 44px; background: transparent; margin: 0; }
        .vol input::-webkit-slider-runnable-track { height: 10px; border-radius: 5px; background: linear-gradient(to right, var(--acc) var(--v), rgba(255,255,255,.18) var(--v)); }
        .vol input::-webkit-slider-thumb { -webkit-appearance: none; width: 28px; height: 28px; border-radius: 50%; margin-top: -9px; background: #fff; }
        .vol .val { width: 34px; text-align: right; font-size: 16px; font-weight: 650; }
      </style>
      <ha-card><div class="a">
        ${pic ? `<div class="bg" style="background-image:url('${pic}')"></div>` : ""}
        <div class="row">${homeBtn}${roomChips}<span style="flex:1"></span>${fetchBtn}
          <button class="pill" data-act="view" data-view="wand">${icon(I.grid, 18)}Bibliothek</button></div>
        <div class="mid">
          <div class="art">${pic ? `<img src="${pic}" alt="">` : ""}</div>
          <div style="min-width:0"><div class="ttl">${media ? ZH.esc(a.media_title) : "Nichts läuft"}</div>
            <div class="sub">${media ? ZH.esc([a.media_artist, a.media_album_name].filter(Boolean).join(" · ")) : "Öffne die Bibliothek und wähle etwas aus"}</div></div>
        </div>
        ${media ? `<div class="ctl">
          <button class="big" data-act="prev" aria-label="Zurück"${has(MSC_F.PREVIOUS) ? "" : " disabled"}>${icon(I.prev, 36)}</button>
          <button class="big main" data-act="playpause" aria-label="${playing ? "Pause" : "Abspielen"}">${icon(playing ? I.pause : I.play, 46, true)}</button>
          <button class="big" data-act="next" aria-label="Weiter"${has(MSC_F.NEXT) ? "" : " disabled"}>${icon(I.next, 36)}</button>
        </div>` : ""}
        ${st !== "unavailable" ? `<div class="vol"><input type="range" min="0" max="100" step="1" value="${vol}" style="--v:${vol}%" aria-label="Lautstärke"><span class="val">${vol}</span></div>` : ""}
      </div></ha-card>`;
    }
    this.shadowRoot.innerHTML = body;
    this._bind(t);
  }

  /* ---------- Darstellung ---------- */
  _render() {
    if (!this._hass || !this._config) return;
    const c = this._config;
    const h = this._hass;
    const here = c.entity;
    const t = this._target;
    const m = this._st(t);
    const a = m ? m.attributes : {};
    const st = m ? m.state : "unavailable";
    const feat = a.supported_features || 0;
    const has = (f) => (feat & f) === f;
    const media = this._playing(t);
    const pic = media ? a.entity_picture : null;
    const vol = Math.round((a.volume_level || 0) * 100);
    const muted = !!a.is_volume_muted;
    const p = media ? this._position() : null;
    const elsewhere = [here, ...c.players.map((x) => x.entity)].filter((id, i, l) => l.indexOf(id) === i && id !== t && this._playing(id));
    const lib = MSC_LIB.get(`${c.mass_entry}|${this._tab}`);
    const old = this.shadowRoot.querySelector(".strip");
    const keepScroll = old && old.dataset.tab === this._tab ? old.scrollLeft : 0;
    this._keepScroll = keepScroll;

    const btn = (act, icon, cls = "", dis = false, extra = "") =>
      `<button class="cb ${cls}" data-act="${act}"${dis ? " disabled" : ""}${extra}><ha-icon icon="${icon}"></ha-icon></button>`;
    const stLabel = { playing: "Läuft", paused: "Pausiert", buffering: "Lädt", idle: "Bereit", off: "Aus", unavailable: "Nicht erreichbar" }[st] || "Bereit";

    const rooms = [{ entity: here, name: c.here_name || this._name(here), icon: c.here_icon || "mdi:map-marker" },
      ...c.players.filter((x) => x.entity !== here && this._st(x.entity))];

    const mode = this._mode(media);
    if (mode !== "cover") {
      this._renderScreen(mode, { c, t, here, a, st, has, media, pic, vol, muted, p, elsewhere, lib, keepScroll, rooms });
      return;
    }

    this.shadowRoot.innerHTML = `
      <style>
        :host { --acc: ${MSC_ACC}; }
        ha-card { overflow: hidden; container-type: inline-size; height: 100%; box-sizing: border-box; }
        button { all: unset; cursor: pointer; box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
        button[disabled] { opacity: .3; cursor: default; }
        .wrap { position: relative; display: grid; grid-template-columns: minmax(0, 42%) minmax(0, 1fr); gap: 20px;
                padding: var(--zh-pad, 16px); height: 100%; box-sizing: border-box; min-height: 440px; }
        .bg { position: absolute; inset: -40px; background-size: cover; background-position: center; filter: blur(40px) saturate(1.4);
              opacity: .28; pointer-events: none; }
        .art { position: relative; align-self: center; width: 100%; aspect-ratio: 1; border-radius: 18px; overflow: hidden;
               background: ${MSC_TINT(MSC_ACC, 14)}; display: grid; place-items: center; box-shadow: 0 8px 28px rgba(0,0,0,.35); }
        .art img { width: 100%; height: 100%; object-fit: cover; }
        .art ha-icon { --mdc-icon-size: 96px; color: var(--acc); opacity: .7; }
        .side { position: relative; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
        .head, .rest { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
        .rest { flex: 1; min-height: 0; }
        .top { display: flex; align-items: center; gap: 8px; min-width: 0; }
        .pill { display: inline-flex; align-items: center; gap: 6px; font-size: var(--zh-f-label, 12px); font-weight: 600;
                background: color-mix(in srgb, var(--acc) 22%, transparent); padding: 4px 12px 4px 9px; border-radius: 14px; }
        .pill ha-icon { --mdc-icon-size: 15px; color: var(--acc); }
        .hint { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; font-size: var(--zh-f-meta, 13px); font-weight: 600;
                padding: 6px 12px; border-radius: 16px; background: ${MSC_TINT(MSC_ACC, 24)}; }
        .hint ha-icon { --mdc-icon-size: 17px; color: var(--acc); }
        .ttl { font-size: 24px; font-weight: 700; line-height: 1.15; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .sub { font-size: var(--zh-f-card, 15px); color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: -6px; }
        .prog { display: flex; align-items: center; gap: 10px; font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
        .bar { flex: 1; height: 6px; border-radius: 3px; background: color-mix(in srgb, var(--acc) 22%, transparent); overflow: hidden; }
        .bar i { display: block; height: 100%; border-radius: 3px; background: var(--acc); transition: width .9s linear; }
        .ctl { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
        .cb { width: 52px; height: 52px; border-radius: 50%; display: grid; place-items: center; color: var(--primary-text-color);
              background: var(--secondary-background-color, rgba(127,127,127,.14)); transition: transform .1s; }
        .cb:active { transform: scale(.92); }
        .cb ha-icon { --mdc-icon-size: 26px; }
        .cb.small { width: 44px; height: 44px; background: transparent; color: var(--secondary-text-color); }
        .cb.small ha-icon { --mdc-icon-size: 22px; }
        .cb.small.on { color: var(--acc); background: ${MSC_TINT(MSC_ACC, 16)}; }
        .cb.main { width: 72px; height: 72px; background: var(--acc); color: var(--card-background-color); }
        .cb.main ha-icon { --mdc-icon-size: 40px; }
        .vol { display: flex; align-items: center; gap: 10px; }
        .vol .mute { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; color: var(--secondary-text-color); flex: none; }
        .vol .mute.on { color: var(--zh-error, var(--error-color)); }
        .vol .mute ha-icon { --mdc-icon-size: 22px; }
        .vol input { flex: 1; -webkit-appearance: none; appearance: none; height: 36px; background: transparent; margin: 0; }
        .vol input::-webkit-slider-runnable-track { height: 10px; border-radius: 5px;
          background: linear-gradient(to right, var(--acc) var(--v), color-mix(in srgb, var(--acc) 20%, transparent) var(--v)); }
        .vol input::-moz-range-track { height: 10px; border-radius: 5px; background: color-mix(in srgb, var(--acc) 20%, transparent); }
        .vol input::-moz-range-progress { height: 10px; border-radius: 5px; background: var(--acc); }
        .vol input::-webkit-slider-thumb { -webkit-appearance: none; width: 26px; height: 26px; border-radius: 50%; margin-top: -8px;
          background: var(--card-background-color); border: 3px solid var(--acc); box-shadow: 0 1px 4px rgba(0,0,0,.35); }
        .vol input::-moz-range-thumb { width: 20px; height: 20px; border-radius: 50%; background: var(--card-background-color); border: 3px solid var(--acc); }
        .vol .val { width: 34px; text-align: right; font-size: var(--zh-f-meta, 13px); font-weight: 600; font-variant-numeric: tabular-nums; }
        .lib { display: flex; flex-direction: column; gap: 8px; min-height: 0; margin-top: auto; }
        .tabs { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; }
        .tabs::-webkit-scrollbar, .strip::-webkit-scrollbar, .rooms::-webkit-scrollbar { display: none; }
        .tab, .room { flex: none; display: inline-flex; align-items: center; gap: 6px; min-height: 34px; padding: 0 12px; border-radius: 17px;
                font-size: var(--zh-f-meta, 13px); font-weight: 500; color: var(--secondary-text-color); background: var(--secondary-background-color, rgba(127,127,127,.14)); }
        .tab ha-icon, .room ha-icon { --mdc-icon-size: 17px; }
        .tab.on, .room.on { color: var(--primary-text-color); background: ${MSC_TINT(MSC_ACC, 26)}; font-weight: 600; }
        .tab.on ha-icon, .room.on ha-icon { color: var(--acc); }
        .strip { display: flex; gap: 10px; overflow-x: auto; scroll-snap-type: x proximity; scrollbar-width: none; padding-bottom: 2px; }
        .item { flex: none; width: 92px; scroll-snap-align: start; display: flex; flex-direction: column; gap: 5px; }
        .item .img { width: 92px; height: 92px; border-radius: 12px; overflow: hidden; display: grid; place-items: center;
                     background: ${MSC_TINT(MSC_ACC, 12)}; transition: transform .1s; position: relative; }
        .item:active .img { transform: scale(.94); }
        .item.artist .img { border-radius: 50%; }
        .item img { width: 100%; height: 100%; object-fit: cover; }
        .item .img ha-icon { --mdc-icon-size: 36px; color: var(--acc); opacity: .7; }
        .item.busy .img::after { content: ""; position: absolute; inset: 0; background: rgba(0,0,0,.45); }
        .item span { font-size: var(--zh-f-label, 12px); font-weight: 500; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .empty { font-size: var(--zh-f-meta, 13px); color: var(--secondary-text-color); padding: 30px 0; }
        .rooms { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; }
        .room .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--acc); animation: msc-pulse 1.6s ease-in-out infinite; }
        @keyframes msc-pulse { 50% { opacity: .3; } }
        @container (max-width: 600px) {
          .wrap { grid-template-columns: 112px minmax(0, 1fr); min-height: 0; gap: 14px; }
          .art { align-self: start; border-radius: 14px; }
          .art ha-icon { --mdc-icon-size: 48px; }
          .side { display: contents; }
          ha-card, .wrap { height: auto; }
          .wrap { align-content: start; }
          .head { grid-column: 2; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
          .ttl { font-size: 19px; }
          .rest { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 12px; }
          .lib { margin-top: 0; }
        }
      </style>
      <ha-card>
        <div class="wrap">
          ${pic ? `<div class="bg" style="background-image:url('${pic}')"></div>` : ""}
          <div class="art">${pic ? `<img src="${pic}" alt="">` : `<ha-icon icon="mdi:music"></ha-icon>`}</div>
          <div class="side">
            <div class="head">
              <div class="top">
                ${rooms.length > 1 ? `<div class="rooms">${rooms.map((x) =>
                  `<button class="room${x.entity === t ? " on" : ""}" data-act="room" data-entity="${x.entity}">
                    ${this._st(x.entity) && this._st(x.entity).state === "playing" ? `<i class="dot"></i>` : `<ha-icon icon="${x.icon || "mdi:speaker"}"></ha-icon>`}
                    ${ZH.esc(x.name || this._name(x.entity))}</button>`).join("")}</div>`
                  : `<span class="pill"><ha-icon icon="mdi:speaker"></ha-icon>${ZH.esc(this._name(t))} · ${stLabel}</span>`}
              </div>
              ${t !== here && media ? `<button class="hint" data-act="fetch" data-from="${t}"><ha-icon icon="mdi:arrow-collapse-down"></ha-icon>Hierher holen</button>`
                : !media && elsewhere.length ? `<button class="hint" data-act="fetch" data-from="${elsewhere[0]}"><ha-icon icon="mdi:arrow-collapse-down"></ha-icon>${ZH.esc(this._name(elsewhere[0]))} hierher holen</button>` : ""}
              <div class="ttl">${media ? ZH.esc(a.media_title) : "Nichts läuft"}</div>
              <div class="sub">${media ? ZH.esc([a.media_artist, a.media_album_name].filter(Boolean).join(" · ")) : "Wähle unten eine Playlist oder einen Sender"}</div>
            </div>
            <div class="rest">
              ${media ? `
              ${p ? `<div class="prog"><span class="t-pos">${this._fmt(p.pos)}</span><div class="bar"><i style="width:${(100 * p.pos) / p.dur}%"></i></div><span class="t-dur">${this._fmt(p.dur)}</span></div>` : ""}
              <div class="ctl">
                ${btn("shuffle", "mdi:shuffle-variant", `small${a.shuffle ? " on" : ""}`, !has(MSC_F.SHUFFLE))}
                ${btn("prev", "mdi:skip-previous", "", !has(MSC_F.PREVIOUS))}
                ${btn("playpause", st === "playing" ? "mdi:pause" : "mdi:play", "main")}
                ${btn("next", "mdi:skip-next", "", !has(MSC_F.NEXT))}
                ${btn("repeat", a.repeat === "one" ? "mdi:repeat-once" : a.repeat === "all" ? "mdi:repeat" : "mdi:repeat-off", `small${a.repeat && a.repeat !== "off" ? " on" : ""}`, !has(MSC_F.REPEAT))}
              </div>` : ""}
              ${m && st !== "unavailable" ? `<div class="vol">
                <button class="mute${muted ? " on" : ""}" data-act="mute"><ha-icon icon="${muted ? "mdi:volume-off" : vol < 35 ? "mdi:volume-low" : vol < 70 ? "mdi:volume-medium" : "mdi:volume-high"}"></ha-icon></button>
                <input type="range" min="0" max="100" step="1" value="${vol}" style="--v:${vol}%">
                <span class="val">${vol}</span>
              </div>` : ""}
              ${c.mass_entry ? `<div class="lib">
                <div class="tabs">${c.tabs.filter((x) => MSC_TABS[x]).map((x) =>
                  `<button class="tab${x === this._tab ? " on" : ""}" data-act="tab" data-tab="${x}"><ha-icon icon="${MSC_TABS[x].icon}"></ha-icon>${MSC_TABS[x].label}</button>`).join("")}</div>
                <div class="strip" data-tab="${this._tab}">${!lib || !lib.items ? `<div class="empty">Lädt …</div>`
                  : !lib.items.length ? `<div class="empty">Keine Favoriten in „${MSC_TABS[this._tab].label}“ – in Music Assistant mit ♥ markieren.</div>`
                  : lib.items.map((i, n) => `<button class="item ${i.type}${this._busy === i.uri ? " busy" : ""}" data-act="play" data-n="${n}">
                      <div class="img">${i.image ? `<img src="${ZH.esc(i.image)}" alt="" loading="lazy">` : `<ha-icon icon="${(MSC_TABS[i.type] || MSC_TABS.track).icon}"></ha-icon>`}</div>
                      <span>${ZH.esc(i.name)}</span></button>`).join("")}</div>
              </div>` : ""}
            </div>
          </div>
        </div>
      </ha-card>`;

    this._bind(t);
  }

  _bind(t) {
    const h = this._hass;
    const r = this.shadowRoot;
    r.querySelectorAll("[data-act]").forEach((el) => el.addEventListener("click", (ev) => this._click(el, ev)));
    const strip = r.querySelector(".strip");
    if (strip && this._keepScroll) strip.scrollLeft = this._keepScroll;
    const range = r.querySelector(".vol input");
    this._lastVol = null;
    if (range) {
      const val = r.querySelector(".vol .val");
      range.addEventListener("pointerdown", () => { this._dragging = true; });
      const commit = () => {
        const v = Number(range.value);
        if (v === this._lastVol) return;
        this._lastVol = v;
        h.callService("media_player", "volume_set", { entity_id: t, volume_level: v / 100 });
      };
      range.addEventListener("pointerup", () => { commit(); setTimeout(() => { this._dragging = false; }, 300); });
      range.addEventListener("input", () => { range.style.setProperty("--v", `${range.value}%`); if (val) val.textContent = range.value; });
      range.addEventListener("change", () => { this._dragging = false; commit(); });
    }
  }

  _click(el) {
    if (el.disabled) return;
    const h = this._hass;
    const t = this._target;
    const call = (svc, data = {}) => h.callService("media_player", svc, { entity_id: t, ...data });
    const a = (this._st(t) || { attributes: {} }).attributes;
    ZH.haptic(this);
    switch (el.dataset.act) {
      case "playpause": call((this._st(t) || {}).state === "idle" ? "media_play" : "media_play_pause"); break;
      case "prev": call("media_previous_track"); break;
      case "next": call("media_next_track"); break;
      case "shuffle": call("shuffle_set", { shuffle: !a.shuffle }); break;
      case "repeat": call("repeat_set", { repeat: MSC_REPEAT[a.repeat || "off"] || "off" }); break;
      case "mute": call("volume_mute", { is_volume_muted: !a.is_volume_muted }); break;
      case "view": this._view = el.dataset.view; this._sig = null; this._render(); break;
      case "home": if (this._config.home_path) ZH.navigate(this._config.home_path); break;
      case "vol": {
        const v = Math.max(0, Math.min(1, Math.round(((a.volume_level || 0) + Number(el.dataset.d)) * 100) / 100));
        call("volume_set", { volume_level: v });
        break;
      }
      case "tab":
        this._tab = el.dataset.tab;
        this._loadLib(this._tab);
        this._sig = null; this._render();
        break;
      case "room":
        this._target = el.dataset.entity;
        this._sig = null; this._render();
        break;
      case "fetch":
        if (el.dataset.from !== this._config.entity) h.callService("music_assistant", "transfer_queue", { entity_id: this._config.entity, source_player: el.dataset.from, auto_play: true });
        this._target = this._config.entity;
        this._sig = null; this._render();
        break;
      case "play": {
        const lib = MSC_LIB.get(`${this._config.mass_entry}|${this._tab}`);
        const item = lib && lib.items && lib.items[Number(el.dataset.n)];
        if (!item) break;
        this._busy = item.uri;
        this._sig = null; this._render();
        h.callService("music_assistant", "play_media", { entity_id: t, media_id: item.uri, media_type: item.type, enqueue: "replace" })
          .finally(() => { this._busy = null; this._sig = null; this._render(); });
        break;
      }
    }
  }
}

if (!customElements.get("musik-card")) {
  customElements.define("musik-card", MusikCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "musik-card", name: "Musik", description: "Music Assistant: Cover, Steuerung, Lautstärke, Favoriten und Räume – für Wand-Screens und Handy" });
}
