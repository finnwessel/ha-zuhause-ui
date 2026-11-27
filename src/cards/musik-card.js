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
  _playing(id) { const s = this._st(id); return !!s && ["playing", "paused", "buffering"].includes(s.state) && !!s.attributes.media_title; }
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

    const btn = (act, icon, cls = "", dis = false, extra = "") =>
      `<button class="cb ${cls}" data-act="${act}"${dis ? " disabled" : ""}${extra}><ha-icon icon="${icon}"></ha-icon></button>`;
    const stLabel = { playing: "Läuft", paused: "Pausiert", buffering: "Lädt", idle: "Bereit", off: "Aus", unavailable: "Nicht erreichbar" }[st] || "Bereit";

    const rooms = [{ entity: here, name: c.here_name || this._name(here), icon: c.here_icon || "mdi:map-marker" },
      ...c.players.filter((x) => x.entity !== here)];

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

    const r = this.shadowRoot;
    r.querySelectorAll("[data-act]").forEach((el) => el.addEventListener("click", (ev) => this._click(el, ev)));
    const strip = r.querySelector(".strip");
    if (strip && keepScroll) strip.scrollLeft = keepScroll;
    const range = r.querySelector(".vol input");
    if (range) {
      const val = r.querySelector(".vol .val");
      range.addEventListener("pointerdown", () => { this._dragging = true; });
      range.addEventListener("pointerup", () => setTimeout(() => { this._dragging = false; }, 300));
      range.addEventListener("input", () => { range.style.setProperty("--v", `${range.value}%`); val.textContent = range.value; });
      range.addEventListener("change", () => {
        this._dragging = false;
        h.callService("media_player", "volume_set", { entity_id: t, volume_level: range.value / 100 });
      });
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
      case "playpause": call("media_play_pause"); break;
      case "prev": call("media_previous_track"); break;
      case "next": call("media_next_track"); break;
      case "shuffle": call("shuffle_set", { shuffle: !a.shuffle }); break;
      case "repeat": call("repeat_set", { repeat: MSC_REPEAT[a.repeat || "off"] || "off" }); break;
      case "mute": call("volume_mute", { is_volume_muted: !a.is_volume_muted }); break;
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
        h.callService("music_assistant", "transfer_queue", { entity_id: this._config.entity, source_player: el.dataset.from, auto_play: true });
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
