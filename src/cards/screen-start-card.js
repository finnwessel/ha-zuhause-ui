/* screen-start-card – Startseite für Wand-Screens (Echo Show mit TECHO5, 960×480)
 * Links Uhr, Datum, Wetter; rechts vier große Kacheln. Farbe nach Funktion (Licht amber, Timer orange,
 * Medien pink, Geräte teal), getönt-flach.
 *
 * type: custom:screen-start-card
 * weather: weather.forecast_home
 * tiles:
 *   - { type: light, entities: [light.ceiling_light_kitchen, light.kitchen_counter_light], names: [Decke, Zeile] }
 *   - { type: timer, next: sensor.kuche_kuche_next_timer, ends: sensor.kuche_kuche_next_timer_ends, navigation_path: "#kochen" }
 *   - { type: music, entity: media_player.kitchen_music, navigation_path: /kueche-show/musik }
 *   - { type: link, name: Steuerung, icon: mdi:tune-variant, subtitle: "Licht & Skripte", navigation_path: /kueche-show/kueche }
 *   - { type: appliance, name: Spülmaschine, state: sensor.geschirrspuler_betriebszustand, finish: sensor.geschirrspuler_programm_endzeit,
 *       progress: sensor.geschirrspuler_programm_fortschritt }
 */
const SSC_TINT = (c, p) => `color-mix(in srgb, ${c} ${p}%, var(--card-background-color))`;
const SSC_COL = {
  light: "var(--zh-light, var(--amber-color))",
  timer: "var(--zh-warm, var(--deep-orange-color))",
  music: "var(--zh-media, var(--pink-color))",
  appliance: "var(--teal-color, #26a69a)",
  link: "var(--teal-color, #26a69a)",
};
const SSC_WX = {
  "clear-night": "Klar", cloudy: "Bewölkt", exceptional: "Unwetter", fog: "Nebel", hail: "Hagel", lightning: "Gewitter",
  "lightning-rainy": "Gewitter", partlycloudy: "Teils bewölkt", pouring: "Starkregen", rainy: "Regen", snowy: "Schnee",
  "snowy-rainy": "Schneeregen", sunny: "Sonnig", windy: "Windig", "windy-variant": "Windig",
};
const SSC_WX_ICON = {
  "clear-night": "mdi:weather-night", cloudy: "mdi:weather-cloudy", fog: "mdi:weather-fog", hail: "mdi:weather-hail",
  lightning: "mdi:weather-lightning", "lightning-rainy": "mdi:weather-lightning-rainy", partlycloudy: "mdi:weather-partly-cloudy",
  pouring: "mdi:weather-pouring", rainy: "mdi:weather-rainy", snowy: "mdi:weather-snowy", "snowy-rainy": "mdi:weather-snowy-rainy",
  sunny: "mdi:weather-sunny", windy: "mdi:weather-windy", "windy-variant": "mdi:weather-windy-variant",
};
const SSC_APPL = { ready: "Bereit", run: "Läuft", running: "Läuft", finished: "Fertig", end: "Fertig", pause: "Pausiert", delayedstart: "Startet später",
  inactive: "Aus", off: "Aus", power_off: "Aus", aborting: "Bricht ab", error: "Fehler", actionrequired: "Aktion nötig" };

class ScreenStartCard extends HTMLElement {
  setConfig(config) {
    this._config = { tiles: [], ...config };
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
  }
  getCardSize() { return 8; }
  getGridOptions() { return { columns: 12, rows: "auto" }; }
  connectedCallback() {
    clearInterval(this._tick);
    this._tick = setInterval(() => { this._sig = null; if (this._hass) this.hass = this._hass; }, 15000);
  }
  disconnectedCallback() { clearInterval(this._tick); }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first || Date.now() - (this._fcAt || 0) > 30 * 60 * 1000) this._loadForecast();
    const ids = [this._config.weather];
    for (const t of this._config.tiles) ids.push(...(t.entities || []), t.entity, t.next, t.ends, t.state, t.finish, t.progress);
    const now = new Date();
    const sig = [now.getHours(), now.getMinutes(), this._fcAt, ...ids.filter(Boolean).map((id) => {
      const s = hass.states[id];
      return s ? `${s.state}~${s.attributes.brightness}~${s.attributes.media_title}~${s.attributes.entity_picture}~${s.attributes.temperature}` : "-";
    })].join("|");
    if (sig === this._sig) return;
    this._sig = sig;
    this._render();
  }

  async _loadForecast() {
    const w = this._config.weather;
    if (!w || !this._hass) return;
    this._fcAt = Date.now();
    try {
      const r = await this._hass.callWS({ type: "call_service", domain: "weather", service: "get_forecasts", return_response: true,
        service_data: { type: "daily" }, target: { entity_id: w } });
      this._fc = (r.response && r.response[w] && r.response[w].forecast || [])[0] || null;
    } catch (e) { this._fc = null; }
    this._sig = null;
    this.hass = this._hass;
  }

  _s(id) { return id && this._hass.states[id]; }
  _ok(s) { return s && !["unavailable", "unknown", ""].includes(s.state); }
  _hm(d) { return d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }); }

  _tile(t, i) {
    const c = SSC_COL[t.type] || "var(--zh-neutral)";
    const bg = SSC_TINT(c, 22);
    let top = "", title = "", sub = "", on = true;
    if (t.type === "light") {
      const ents = (t.entities || []).map((id, n) => ({ s: this._s(id), name: (t.names || [])[n] }));
      const lit = ents.filter((e) => e.s && e.s.state === "on");
      on = lit.length > 0;
      top = `<ha-icon icon="${on ? "mdi:lightbulb-on" : "mdi:lightbulb-outline"}" style="color:${on ? c : "var(--secondary-text-color)"}"></ha-icon>`;
      title = t.name || "Licht";
      sub = on ? lit.map((e) => `${e.name || e.s.attributes.friendly_name}${e.s.attributes.brightness ? ` ${Math.round(e.s.attributes.brightness / 2.55)} %` : ""}`).join(" · ") : "Alles aus";
    } else if (t.type === "timer") {
      const ends = this._s(t.ends);
      const label = this._s(t.next);
      const end = this._ok(ends) ? new Date(ends.state) : null;
      on = !!end && end > new Date();
      if (on) {
        const left = Math.max(0, Math.round((end - Date.now()) / 1000));
        top = `<span class="big" style="color:${c}" data-ends="${end.getTime()}">${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}</span>`;
        title = this._ok(label) ? ZH.esc(label.state) : "Timer";
        sub = `klingelt um ${this._hm(end)}`;
      } else {
        top = `<ha-icon icon="mdi:timer-outline" style="color:var(--secondary-text-color)"></ha-icon>`;
        title = "Timer";
        sub = "Tippen zum Stellen";
      }
    } else if (t.type === "music") {
      const s = this._s(t.entity);
      const a = s ? s.attributes : {};
      on = !!s && ["playing", "paused", "idle"].includes(s.state) && !!a.media_title;
      const pic = on && a.entity_picture;
      return `<button class="tile music${on ? "" : " off"}" data-i="${i}" style="background:${on ? bg : "var(--secondary-background-color)"}">
        <span class="art" style="background:${SSC_TINT(c, 36)}">${pic ? `<img src="${pic}" alt="">` : `<ha-icon icon="mdi:music"></ha-icon>`}</span>
        <span class="tx"><b>${on ? ZH.esc(a.media_title) : "Musik"}</b><small>${on ? ZH.esc(a.media_artist || "") + (s.state !== "playing" ? " · pausiert" : "") : "Favoriten & Radio"}</small></span></button>`;
    } else if (t.type === "link") {
      top = `<ha-icon icon="${t.icon || "mdi:arrow-right-circle-outline"}" style="color:${c}"></ha-icon>`;
      title = t.name || "Mehr";
      sub = t.subtitle || "";
    } else if (t.type === "appliance") {
      const s = this._s(t.state);
      const fin = this._s(t.finish);
      const prog = this._s(t.progress);
      const state = s ? String(s.state).toLowerCase().replace(/[^a-z_]/g, "") : "";
      const running = ["run", "running", "delayedstart", "pause"].includes(state);
      on = running || ["finished", "end"].includes(state);
      top = running && this._ok(prog) ? `<span class="big" style="color:${c}">${Math.round(Number(prog.state))} %</span>`
        : `<ha-icon icon="${t.icon || "mdi:dishwasher"}" style="color:${on ? c : "var(--secondary-text-color)"}"></ha-icon>`;
      title = t.name || "Gerät";
      sub = running && this._ok(fin) ? `fertig um ${this._hm(new Date(fin.state))}` : SSC_APPL[state] || (s ? s.state : "–");
    }
    return `<button class="tile${on ? "" : " off"}" data-i="${i}" style="background:${on ? bg : "var(--secondary-background-color)"}">
      <span class="top">${top}</span><span class="tx"><b>${title}</b><small>${sub}</small></span></button>`;
  }

  _render() {
    const c = this._config;
    const now = new Date();
    const w = this._s(c.weather);
    const fc = this._fc;
    const temp = w && w.attributes.temperature != null ? Math.round(w.attributes.temperature) : null;
    this.shadowRoot.innerHTML = `
      <style>
        ha-card { height: 100%; min-height: 440px; box-sizing: border-box; overflow: hidden; }
        button { all: unset; cursor: pointer; box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
        button:active { transform: scale(.97); }
        .w { height: 100%; box-sizing: border-box; padding: 22px; display: flex; gap: 22px; }
        .left { width: 330px; flex: none; display: flex; flex-direction: column; justify-content: space-between; padding: 6px 2px; }
        .clock { font-size: 104px; font-weight: 800; line-height: 1; letter-spacing: -.04em; }
        .date { font-size: 20px; color: var(--secondary-text-color); margin-top: 10px; }
        .wx { display: flex; align-items: center; gap: 14px; }
        .wx ha-icon { --mdc-icon-size: 48px; color: var(--secondary-text-color); }
        .wx b { display: block; font-size: 30px; font-weight: 750; }
        .wx small { font-size: 15px; color: var(--secondary-text-color); }
        .grid { flex: 1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: repeat(2, minmax(0, 1fr)); gap: 14px; }
        .tile { border-radius: 22px; padding: 18px 20px; display: flex; flex-direction: column; justify-content: space-between; min-width: 0; overflow: hidden; }
        .tile .top ha-icon { --mdc-icon-size: 34px; }
        .big { font-size: 44px; font-weight: 800; letter-spacing: -.02em; line-height: 1; font-variant-numeric: tabular-nums; }
        .tx { display: flex; flex-direction: column; gap: 3px; min-width: 0; }
        .tx b { font-size: 20px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .tx small { font-size: 17px; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .tile.music { flex-direction: row; align-items: center; justify-content: flex-start; gap: 14px; }
        .art { width: 76px; height: 76px; border-radius: 14px; flex: none; overflow: hidden; display: grid; place-items: center; }
        .art img { width: 100%; height: 100%; object-fit: cover; }
        .art ha-icon { --mdc-icon-size: 34px; color: ${SSC_COL.music}; }
      </style>
      <ha-card><div class="w">
        <div class="left">
          <div><div class="clock">${this._hm(now)}</div>
            <div class="date">${now.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}</div></div>
          ${w ? `<div class="wx"><ha-icon icon="${SSC_WX_ICON[w.state] || "mdi:weather-cloudy"}"></ha-icon><div>
            <b>${temp != null ? `${temp} °C` : "–"}</b>
            <small>${SSC_WX[w.state] || w.state}${fc && fc.temperature != null ? ` · ${Math.round(fc.temperature)}° / ${fc.templow != null ? Math.round(fc.templow) + "°" : "–"}` : ""}${fc && fc.precipitation_probability != null ? ` · Regen ${fc.precipitation_probability} %` : ""}</small></div></div>` : ""}
        </div>
        <div class="grid">${c.tiles.slice(0, 4).map((t, i) => this._tile(t, i)).join("")}</div>
      </div></ha-card>`;
    this.shadowRoot.querySelectorAll(".tile").forEach((el) => el.addEventListener("click", () => this._tap(c.tiles[Number(el.dataset.i)])));
    clearInterval(this._cd);
    const cds = this.shadowRoot.querySelectorAll("[data-ends]");
    if (cds.length) this._cd = setInterval(() => cds.forEach((el) => {
      const left = Math.max(0, Math.round((Number(el.dataset.ends) - Date.now()) / 1000));
      el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    }), 1000);
  }

  _tap(t) {
    if (!t) return;
    ZH.haptic(this);
    if (t.navigation_path) { ZH.navigate(t.navigation_path); return; }
    if (t.type === "light" && t.entities && t.entities.length) {
      const anyOn = t.entities.some((id) => this._s(id) && this._s(id).state === "on");
      this._hass.callService("light", anyOn ? "turn_off" : "turn_on", { entity_id: anyOn ? t.entities : t.entities[0] });
    } else if (t.type === "music" && t.entity) {
      const st = this._s(t.entity);
      this._hass.callService("media_player", st && st.state === "idle" ? "media_play" : "media_play_pause", { entity_id: t.entity });
    }
  }
}

if (!customElements.get("screen-start-card")) {
  customElements.define("screen-start-card", ScreenStartCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "screen-start-card", name: "Screen-Start", description: "Startseite für Wand-Screens: Uhr, Wetter und vier große Kacheln (Licht, Timer, Musik, Gerät)" });
}
