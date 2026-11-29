/* koch-timer-card – Küchentimer auf einem TECHO5-Gerät (Echo Show) groß anzeigen und steuern
 * Liest die Timer des Geräts per esphome.<node>_alarms_list, zählt dazwischen selbst herunter und
 * steuert mit timer_start / timer_add / timer_pause / timer_resume / timer_cancel. Die Timer klingeln
 * am Gerät selbst. Rolle „Wärme“ = --zh-warm (deep-orange).
 *
 * type: custom:koch-timer-card
 * node: k_che                       # ESPHome-Knoten des Geräts (Aktionen heißen esphome.<node>_timer_start …)
 * stop_button: button.kuche_stop_alarm_or_timer   # optional: Klingeln am Gerät beenden
 * home_path: /kueche-show/start     # optional: Start-Knopf
 * presets:                          # optional
 *   - { label: Eier, duration: 8 }  # Minuten
 */
const KTC_ACC = "var(--zh-warm, var(--deep-orange-color))";
const KTC_TINT = (c, p) => `color-mix(in srgb, ${c} ${p}%, var(--card-background-color))`;

class KochTimerCard extends HTMLElement {
  setConfig(config) {
    if (!config.node) throw new Error("node fehlt (ESPHome-Knoten, z. B. k_che)");
    this._config = {
      presets: [{ label: "3 Min", duration: 3 }, { label: "5 Min", duration: 5 }, { label: "10 Min", duration: 10 },
        { label: "20 Min", duration: 20 }, { label: "Eier", duration: 8 }],
      ...config,
    };
    this._timers = null;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
  }
  getCardSize() { return 8; }
  getGridOptions() { return { columns: 12, rows: "auto" }; }

  connectedCallback() {
    clearInterval(this._poll); clearInterval(this._tick);
    this._poll = setInterval(() => this._load(), 4000);
    this._tick = setInterval(() => this._count(), 1000);
    this._load();
  }
  disconnectedCallback() { clearInterval(this._poll); clearInterval(this._tick); }

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) { this._load(); this._render(); }
  }

  _svc(name, data = {}, response = false) {
    return this._hass.callWS({ type: "call_service", domain: "esphome", service: `${this._config.node}_${name}`, service_data: data,
      return_response: response });
  }

  async _load() {
    if (!this._hass || this._loading) return;
    this._loading = true;
    try {
      const r = await this._svc("alarms_list", {}, true);
      const resp = r && r.response || {};
      this._ringing = resp.ringing && resp.ringing.kind === "timer" ? resp.ringing : null;
      this._timers = (resp.timers || []).filter((t) => !t.silent).map((t) => ({ ...t, at: Date.now() }));
      this._err = null;
    } catch (e) {
      this._err = "Timer des Geräts nicht erreichbar";
    }
    this._loading = false;
    const sig = JSON.stringify([this._err, this._ringing && this._ringing.label, (this._timers || []).map((t) => [t.id, t.label, t.running, t.total_seconds, Math.round(t.left_seconds / 5)])]);
    if (sig !== this._lastSig) { this._lastSig = sig; this._render(); }
  }

  _left(t) { return Math.max(0, t.running ? t.left_seconds - (Date.now() - t.at) / 1000 : t.left_seconds); }
  _fmt(s) {
    s = Math.ceil(s);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}` : `${m}:${String(x).padStart(2, "0")}`;
  }
  _count() {
    const r = this.shadowRoot;
    if (!r || !this._timers) return;
    this._timers.forEach((t) => {
      const el = r.querySelector(`[data-left="${CSS.escape(t.id)}"]`);
      const bar = r.querySelector(`[data-bar="${CSS.escape(t.id)}"]`);
      const left = this._left(t);
      if (el) el.textContent = this._fmt(left);
      if (bar && t.total_seconds) bar.style.width = `${100 * left / t.total_seconds}%`;
    });
  }

  _render() {
    if (!this._hass) return;
    const c = this._config;
    const ts = (this._timers || []).slice(0, 6);
    const more = (this._timers || []).length > 3 ? (this._timers || []).length - 3 : 0;
    const card = (t, n) => {
      const hot = n === 0;
      const left = this._left(t);
      return `<div class="t${hot ? " hot" : ""}">
        <div class="hd"><b>${ZH.esc(t.label || "Timer")}</b><span>${t.running ? `von ${this._fmt(t.total_seconds)}` : "pausiert"}</span></div>
        <div class="num" data-left="${ZH.esc(t.id)}">${this._fmt(left)}</div>
        <div class="bar"><i data-bar="${ZH.esc(t.id)}" style="width:${t.total_seconds ? 100 * left / t.total_seconds : 0}%"></i></div>
        <div class="acts">
          <button data-act="add" data-id="${ZH.esc(t.id)}">+1 Min</button>
          <button data-act="${t.running ? "pause" : "resume"}" data-id="${ZH.esc(t.id)}">${t.running ? "Pause" : "Weiter"}</button>
          <button data-act="cancel" data-id="${ZH.esc(t.id)}">Stopp</button>
        </div></div>`;
    };
    this.shadowRoot.innerHTML = `
      <style>
        :host { --acc: ${KTC_ACC}; }
        ha-card { height: 100%; min-height: 440px; box-sizing: border-box; overflow: hidden; }
        button { all: unset; cursor: pointer; box-sizing: border-box; -webkit-tap-highlight-color: transparent; text-align: center; }
        button:active { transform: scale(.96); }
        .w { height: 100%; box-sizing: border-box; padding: 22px; display: flex; flex-direction: column; gap: 14px; }
        .main { flex: 1; min-height: 0; display: grid; gap: 14px; ${ts.length > 2
          ? "grid-auto-flow: column; grid-auto-columns: calc((100% - 28px) / 3); overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none;"
          : `grid-template-columns: repeat(${Math.max(1, ts.length)}, minmax(0, 1fr));`} }
        .main::-webkit-scrollbar { display: none; }
        .t { scroll-snap-align: start; }
        .t { border-radius: 24px; padding: 20px 22px; display: flex; flex-direction: column; background: var(--secondary-background-color, rgba(127,127,127,.14)); min-width: 0; }
        .t.hot { background: ${KTC_TINT(KTC_ACC, 24)}; }
        .hd { display: flex; justify-content: space-between; gap: 10px; font-size: 20px; }
        .hd b { font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .hd span { color: var(--secondary-text-color); font-size: 18px; white-space: nowrap; }
        .num { margin: auto 0; font-size: ${ts.length > 2 ? 72 : ts.length > 1 ? 104 : 150}px; text-align: center; font-weight: 800; letter-spacing: -.04em; line-height: 1.05; font-variant-numeric: tabular-nums; }
        .t.hot .num { color: var(--acc); }
        .bar { height: 8px; border-radius: 4px; background: rgba(127,127,127,.25); margin-bottom: 16px; overflow: hidden; }
        .bar i { display: block; height: 100%; border-radius: 4px; background: var(--secondary-text-color); transition: width 1s linear; }
        .t.hot .bar i { background: var(--acc); }
        .acts { display: flex; gap: 10px; }
        .acts button { flex: 1; height: 60px; border-radius: 16px; font-size: 18px; font-weight: 700; background: rgba(127,127,127,.18); line-height: 60px; }
        .empty { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: var(--secondary-text-color); font-size: 18px; text-align: center; }
        .empty b { font-size: 34px; color: var(--primary-text-color); font-weight: 750; }
        .ring { border-radius: 24px; background: var(--acc); color: #111; flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; font-size: 44px; font-weight: 800; }
        .ring button { height: 72px; padding: 0 40px; border-radius: 36px; background: #111; color: #fff; font-size: 22px; line-height: 72px; }
        .pre { display: flex; gap: 10px; align-items: center; }
        .pre button { flex: 1; height: 64px; border-radius: 18px; font-size: 20px; font-weight: 700; background: var(--secondary-background-color, rgba(127,127,127,.14)); line-height: 64px; }
        .nav { flex: none !important; width: 64px; display: grid; place-items: center; }
        .nav ha-icon { --mdc-icon-size: 28px; color: var(--secondary-text-color); }
        .note { font-size: 16px; color: var(--secondary-text-color); }
      </style>
      <ha-card><div class="w">
        ${this._ringing ? `<div class="ring">${ZH.esc(this._ringing.label || "Timer")} ist fertig<button data-act="stop">Stopp</button></div>`
          : ts.length ? `<div class="main">${ts.map(card).join("")}</div>`
          : `<div class="empty">${this._err ? `<b>Keine Verbindung</b>${this._err}` : this._timers ? `<b>Kein Timer läuft</b>Unten antippen oder sagen: „Okay Nabu, Timer für 10 Minuten“` : "Lädt …"}</div>`}
        ${more > 0 ? `<div class="note">+ ${more} weitere${more === 1 ? "r" : ""} Timer – nach links wischen</div>` : ""}
        <div class="pre">
          ${c.home_path ? `<button class="nav" data-act="home" aria-label="Start"><ha-icon icon="mdi:home-outline"></ha-icon></button>` : ""}
          ${c.presets.map((p, n) => `<button data-act="start" data-n="${n}">${ZH.esc(p.label)}</button>`).join("")}
        </div>
      </div></ha-card>`;
    this.shadowRoot.querySelectorAll("[data-act]").forEach((el) => el.addEventListener("click", () => this._click(el)));
  }

  async _click(el) {
    const id = el.dataset.id;
    ZH.haptic(this);
    const after = () => setTimeout(() => this._load(), 300);
    try {
      switch (el.dataset.act) {
        case "start": {
          const p = this._config.presets[Number(el.dataset.n)];
          await this._svc("timer_start", { duration: `${p.duration} minutes`, label: p.label.replace(/^\d+ Min$/, "Timer") });
          break;
        }
        case "add": await this._svc("timer_add", { id, duration: "1 minute" }); break;
        case "pause": await this._svc("timer_pause", { id }); break;
        case "resume": await this._svc("timer_resume", { id }); break;
        case "cancel": await this._svc("timer_cancel", { id }); break;
        case "stop": {
          if (this._config.stop_button) await this._hass.callService("button", "press", { entity_id: this._config.stop_button });
          break;
        }
        case "home": if (this._config.home_path) ZH.navigate(this._config.home_path); return;
      }
    } catch (e) {
      this._err = (e && e.message) || "Aktion fehlgeschlagen";
      this._render();
    }
    after();
  }
}

if (!customElements.get("koch-timer-card")) {
  customElements.define("koch-timer-card", KochTimerCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "koch-timer-card", name: "Koch-Timer", description: "Timer eines TECHO5-Geräts groß anzeigen: Restzeit, +1 Min, Pause, Stopp und Schnellstart" });
}
