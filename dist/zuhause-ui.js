/*! Zuhause UI 1.6.0 – eigene Lovelace-Karten & Styleguide-Tokens · MIT */
/* zuhause-ui – gemeinsamer Baukasten für ein mobiles Home-Assistant-Dashboard
 * Tokens (Styleguide), Hilfsfunktionen, zh-button, zh-tabs, raum-kachel-card,
 * Verlaufsansicht (Bottom-Sheet) und Farbangleich für die Flower Card.
 * Farben nur als Rollen bzw. HA-Farbnamen, nie als Hex-Wert.
 */
const ZH = (window.ZH = window.ZH || {});
ZH.version = "1.6.0";

/* ---------- Tokens ----------
 * Fallback-Werte. Ein Theme (themes/zuhause.yaml) setzt dieselben Variablen
 * am <html>-Element und gewinnt damit automatisch.
 */
if (!document.getElementById("zuhause-ui-tokens")) {
  const tokens = document.createElement("style");
  tokens.id = "zuhause-ui-tokens";
  tokens.textContent = `html{
    --zh-pad:16px; --zh-gap:12px; --zh-r-in:12px; --zh-row:56px; --zh-touch:40px;
    --zh-f-title:18px; --zh-f-card:15px; --zh-f-body:14px; --zh-f-meta:13px; --zh-f-label:12px;
    --zh-light:var(--amber-color); --zh-warm:var(--deep-orange-color); --zh-water:var(--cyan-color);
    --zh-appliance:var(--blue-color); --zh-robot:var(--deep-purple-color); --zh-night:var(--indigo-color);
    --zh-personal:var(--pink-color); --zh-media:var(--pink-color); --zh-hint:var(--warning-color); --zh-error:var(--error-color);
    --zh-ok:var(--success-color); --zh-neutral:var(--secondary-text-color);
  }`;
  document.head.appendChild(tokens);
}

ZH.tint = (c, p = 16) => `color-mix(in srgb, ${c} ${p}%, var(--card-background-color))`;
ZH.color = (c) => {
  if (!c) return "var(--zh-neutral)";
  c = String(c).trim();
  if (/^(#|rgb|hsl|var\(|color-mix)/.test(c)) return c;
  if (c === "grey" || c === "gray" || c === "neutral") return "var(--zh-neutral)";
  return `var(--${c}-color)`;
};
ZH.isTpl = (s) => typeof s === "string" && (s.includes("{{") || s.includes("{%"));
ZH.truthy = (v) => ["true", "on", "yes", "1"].includes(String(v).trim().toLowerCase());
ZH.esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
ZH.fire = (node, type, detail) => node.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
ZH.haptic = (node, kind = "light") => ZH.fire(node, "haptic", kind);
ZH.hass = () => { const ha = document.querySelector("home-assistant"); return ha && ha.hass; };

/* Variable wie var(--blue-color) in einen Hex-Wert auflösen (für Karten, die mit RGB rechnen) */
ZH.resolveHex = (c, fallback = "#9e9e9e") => {
  c = String(c || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  if (/^#[0-9a-f]{3}$/i.test(c)) return "#" + c.slice(1).split("").map((x) => x + x).join("");
  const m = /^var\((--[\w-]+)/.exec(c) || (/^[\w-]+$/.test(c) ? [null, `--${c}-color`] : null);
  if (!m) return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim();
  if (/^#[0-9a-f]{3,6}$/i.test(raw)) return ZH.resolveHex(raw, fallback);
  const rgb = /rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/i.exec(raw);
  return rgb ? "#" + [rgb[1], rgb[2], rgb[3]].map((x) => Number(x).toString(16).padStart(2, "0")).join("") : fallback;
};

ZH.navigate = (path) => {
  history.pushState(null, "", path);
  window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
};

/* Aktionen wie bei HA-Karten: navigate, more-info, toggle, perform-action, fire-dom-event, none */
ZH.runAction = (node, hass, action, entity, stateObj) => {
  if (!action || action.action === "none") return;
  if (action.confirmation) {
    const text = typeof action.confirmation === "object" ? action.confirmation.text : "Sicher?";
    if (!window.confirm(text || "Sicher?")) return;
  }
  const fill = (v) => (typeof v === "string" && stateObj ? v.replace(/\[\[state\]\]/g, stateObj.state) : v);
  const deep = (o) => (Array.isArray(o) ? o.map(deep) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, deep(v)])) : fill(o));
  switch (action.action) {
    case "navigate":
      ZH.haptic(node);
      ZH.navigate(action.navigation_path);
      break;
    case "more-info":
      ZH.fire(node, "hass-more-info", { entityId: action.entity || entity });
      break;
    case "toggle":
      ZH.haptic(node);
      hass.callService("homeassistant", "toggle", { entity_id: action.entity || entity });
      break;
    case "perform-action":
    case "call-service": {
      ZH.haptic(node, action.haptic || "light");
      const svc = action.perform_action || action.service;
      const [d, s] = svc.split(".");
      hass.callService(d, s, deep(action.data || action.service_data || {}), deep(action.target));
      break;
    }
    case "fire-dom-event":
      ZH.fire(node, "ll-custom", action);
      break;
    case "url":
      window.open(action.url_path, "_blank");
      break;
  }
};

/* Tippen / Halten an ein Element binden */
ZH.bindPress = (el, onTap, onHold) => {
  let timer = null, held = false, sx = 0, sy = 0;
  el.addEventListener("pointerdown", (ev) => {
    if (ev.button !== undefined && ev.button !== 0) return;
    held = false; sx = ev.clientX; sy = ev.clientY;
    if (onHold) timer = setTimeout(() => { held = true; onHold(); }, 500);
  });
  const cancel = () => { clearTimeout(timer); timer = null; };
  el.addEventListener("pointermove", (ev) => { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) cancel(); });
  el.addEventListener("pointercancel", cancel);
  el.addEventListener("pointerleave", cancel);
  el.addEventListener("pointerup", cancel);
  el.addEventListener("click", (ev) => { ev.stopPropagation(); if (held) { held = false; return; } onTap(); });
  el.addEventListener("contextmenu", (ev) => { if (onHold) ev.preventDefault(); });
};

ZH.define = (tag, cls, name, description) => {
  if (customElements.get(tag)) return;
  customElements.define(tag, cls);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: tag, name, description });
};

/* Basis mit Template-Abos (render_template) */
class ZHBase extends HTMLElement {
  constructor() {
    super();
    this._vals = {};
    this._unsubs = {};
    this.attachShadow({ mode: "open" });
  }
  connectedCallback() { this._connected = true; this._subscribeAll(); this._render(); }
  disconnectedCallback() { this._connected = false; this._unsubAll(); }
  _unsubAll() {
    Object.values(this._unsubs).forEach((p) => Promise.resolve(p).then((u) => u && u()).catch(() => {}));
    this._unsubs = {};
  }
  _tplSources() { return {}; }
  _subscribeAll() {
    if (!this._hass || !this._connected) return;
    Object.entries(this._tplSources()).forEach(([key, tpl]) => {
      if (this._unsubs[key] || !ZH.isTpl(tpl)) return;
      this._unsubs[key] = this._hass.connection.subscribeMessage(
        (msg) => {
          if (msg.result === undefined) return;
          this._vals[key] = msg.result;
          this._render();
        },
        { type: "render_template", template: tpl, variables: { entity: this._config && this._config.entity }, strict: false, report_errors: false }
      ).catch(() => {});
    });
  }
  _v(key, raw) {
    if (ZH.isTpl(raw)) return this._vals[key] !== undefined ? this._vals[key] : "";
    return raw;
  }
  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._subscribeAll();
    if (this._shouldRender(hass)) this._render();
  }
  _shouldRender() { return true; }
}
ZH.Base = ZHBase;

ZH.BASE_CSS = `
  :host{display:block;height:100%}
  ha-card{height:100%;box-sizing:border-box;overflow:hidden;position:relative;-webkit-tap-highlight-color:transparent}
  button{all:unset;cursor:pointer;box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  .p{font-size:var(--zh-f-card);font-weight:600;color:var(--primary-text-color);line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .s{font-size:var(--zh-f-meta);color:var(--secondary-text-color);line-height:1.3;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .s.ml{white-space:normal}
  ha-icon,ha-state-icon{display:flex}
`;
const BASE_CSS = ZH.BASE_CSS;

/* ---------- zh-button ----------
 * Ein Baustein für Aktion, Navigation, Kennzahl, Status und Bild-Kachel.
 * variant: plain | tint | nav | ghost   layout: row | vertical | image
 */
class ZHButton extends ZHBase {
  setConfig(c) {
    if (!c) throw new Error("Konfiguration fehlt");
    this._unsubAll();
    this._vals = {};
    this._config = { variant: "plain", layout: "row", tap_action: { action: c.entity ? "more-info" : "none" }, ...c };
    this._subscribeAll();
    this._render();
  }
  getGridOptions() {
    const c = this._config || {};
    if (c.layout === "image") return { columns: 6, rows: "auto", min_columns: 4 };
    if (c.layout === "vertical") return { columns: 6, rows: 2, min_columns: 3 };
    return { columns: 12, rows: c.gauge || c.vacuum_commands ? "auto" : 1, min_columns: 4 };
  }
  getCardSize() { return this._config && this._config.layout === "image" ? 3 : 1; }
  _tplSources() {
    const c = this._config || {};
    const out = {};
    ["primary", "secondary", "icon", "color", "badge_icon", "badge_color", "selected"].forEach((k) => { if (ZH.isTpl(c[k])) out[k] = c[k]; });
    return out;
  }
  _ids() {
    const c = this._config || {};
    return [c.entity, c.gauge && c.gauge.entity].filter(Boolean);
  }
  _shouldRender(hass) {
    const sig = this._ids().map((id) => { const s = hass.states[id]; return s ? s.state + s.last_updated : "-"; }).join("|");
    if (sig === this._sig) return false;
    this._sig = sig;
    return true;
  }
  _resolved() {
    const c = this._config;
    const st = c.entity && this._hass ? this._hass.states[c.entity] : null;
    const m = c.state_map && st ? c.state_map[st.state] || c.state_map._default || null : null;
    const pick = (k) => (m && m[k] !== undefined ? m[k] : this._v(k, c[k]));
    let secondary = pick("secondary");
    if (c.state_prefix && st && this._hass.formatEntityState) {
      const label = this._hass.formatEntityState(st);
      secondary = secondary ? `${label} · ${secondary}` : label;
    }
    let primary = pick("primary");
    if ((primary === undefined || primary === null) && st) primary = st.attributes.friendly_name || c.entity;
    return {
      st, primary, secondary,
      icon: pick("icon") || (st ? "" : "mdi:gesture-tap"),
      color: pick("color"),
      badge_icon: pick("badge_icon"),
      badge_color: pick("badge_color"),
      selected: ZH.truthy(pick("selected")),
    };
  }
  _render() {
    if (!this._config || !this._hass) return;
    const c = this._config;
    const r = this._resolved();
    const col = ZH.color(r.color);
    const iconHtml = r.icon ? `<ha-icon icon="${ZH.esc(r.icon)}"></ha-icon>` : r.st ? `<ha-state-icon></ha-state-icon>` : "";
    const badge = r.badge_icon ? `<span class="badge" style="background:${ZH.color(r.badge_color || "red")}"><ha-icon icon="${ZH.esc(r.badge_icon)}"></ha-icon></span>` : "";
    const variant = c.variant;
    const layout = c.layout;
    const cardBg = variant === "tint" ? ZH.tint(col, 16) : variant === "ghost" ? "none" : "";

    let gauge = "";
    if (c.gauge) {
      const g = c.gauge;
      const gs = g.entity ? this._hass.states[g.entity] : null;
      const val = Number(gs ? gs.state : g.value) || 0;
      const min = g.min != null ? g.min : 0, max = g.max != null ? g.max : 100;
      const pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
      gauge = `<div class="gauge"><div class="gfill" style="width:${pct}%;background:${col}"></div></div>`;
    }
    let cmds = "";
    if (c.vacuum_commands && r.st) {
      const cleaning = r.st.state === "cleaning";
      const map = {
        start_pause: { icon: cleaning ? "mdi:pause" : "mdi:play", svc: cleaning ? "vacuum.pause" : "vacuum.start" },
        stop: { icon: "mdi:stop", svc: "vacuum.stop" },
        return_home: { icon: "mdi:home-import-outline", svc: "vacuum.return_to_base" },
        locate: { icon: "mdi:map-marker", svc: "vacuum.locate" },
      };
      cmds = `<div class="cmds">${c.vacuum_commands.filter((k) => map[k]).map((k) =>
        `<button class="cmd" data-cmd="${map[k].svc}" title="${k}"><ha-icon icon="${map[k].icon}"></ha-icon></button>`).join("")}</div>`;
    }

    const p = r.primary != null && r.primary !== "" ? `<div class="p">${ZH.esc(r.primary)}</div>` : "";
    const s = r.secondary != null && r.secondary !== "" ? `<div class="s${c.multiline_secondary ? " ml" : ""}">${ZH.esc(r.secondary)}</div>` : "";
    const chevron = variant === "nav" ? `<ha-icon class="chev" icon="mdi:chevron-right"></ha-icon>` : "";
    const iconCls = variant === "tint" || variant === "ghost" ? "ic bare" : "ic";

    let body;
    if (layout === "image") {
      body = `<div class="img" style="background-image:url('${ZH.esc(c.image || "")}')"></div>
        <div class="shade"></div><div class="lbl">${p}${s}</div>
        ${r.selected ? `<span class="check"><ha-icon icon="mdi:check"></ha-icon></span>` : ""}`;
    } else if (layout === "vertical") {
      body = `<div class="vert"><div class="${iconCls}">${iconHtml}${badge}</div><div class="txt">${p}${s}</div></div>${gauge}`;
    } else {
      body = `<div class="row"><div class="${iconCls}">${iconHtml}${badge}</div><div class="txt">${p}${s}</div>${chevron}</div>${gauge}${cmds}`;
    }

    this.shadowRoot.innerHTML = `
      <style>${BASE_CSS}
        ha-card{${cardBg ? `background:${cardBg};` : ""}${variant === "ghost" ? "border:none;box-shadow:none;" : ""}
          padding:${layout === "image" ? "0" : variant === "ghost" ? "0 4px" : "0 var(--zh-pad)"};cursor:pointer;
          display:flex;flex-direction:column;justify-content:center;gap:10px;
          ${r.selected ? "box-shadow:inset 0 0 0 2px var(--zh-light);" : ""}
          transition:transform .1s, background .25s}
        ha-card:active{transform:scale(.98)}
        ha-card.tall{padding-top:12px;padding-bottom:12px}
        .row{display:flex;align-items:center;gap:12px;min-height:var(--zh-row)}
        .ic{position:relative;flex:none;width:var(--zh-touch);height:var(--zh-touch);border-radius:50%;display:grid;place-items:center;
            color:${col};background:${ZH.tint(col, 22)}}
        .ic.bare{background:none;width:28px}
        .ic ha-icon,.ic ha-state-icon{--mdc-icon-size:${c.size === "title" ? "32px" : "22px"}}
        .badge{position:absolute;top:-3px;right:-3px;width:16px;height:16px;border-radius:50%;display:grid;place-items:center;color:#fff}
        .badge ha-icon{--mdc-icon-size:12px}
        .txt{flex:1;min-width:0}
        ${c.size === "title" ? ".p{font-size:var(--zh-f-title)}" : ""}
        .chev{color:var(--secondary-text-color);--mdc-icon-size:20px;flex:none}
        .vert{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;height:100%;text-align:center;padding:10px 0}
        .vert .txt{width:100%}
        .gauge{height:10px;border-radius:5px;background:${ZH.tint(col, 30)};overflow:hidden;margin:0 0 4px}
        .gfill{height:100%;border-radius:5px;transition:width .4s}
        .cmds{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:8px;margin-bottom:4px}
        .cmd{height:var(--zh-touch);border-radius:var(--zh-r-in);display:grid;place-items:center;background:var(--secondary-background-color);color:var(--primary-text-color)}
        .cmd ha-icon{--mdc-icon-size:20px}
        .img{position:absolute;inset:0;background-size:cover;background-position:center}
        .shade{position:absolute;left:0;right:0;bottom:0;height:55%;background:linear-gradient(transparent,rgba(0,0,0,.65))}
        .lbl{position:absolute;left:12px;right:12px;bottom:10px;text-align:center}
        .lbl .p{color:#fff;font-size:var(--zh-f-body)}
        .lbl .s{color:rgba(255,255,255,.8)}
        .check{position:absolute;top:8px;right:8px;width:24px;height:24px;border-radius:50%;background:var(--zh-light);color:#000;display:grid;place-items:center}
        .check ha-icon{--mdc-icon-size:16px}
      </style>
      <ha-card class="${c.gauge || c.vacuum_commands || (c.multiline_secondary && layout === "row") ? "tall" : ""}" style="${layout === "image" ? "aspect-ratio:5/3;height:auto" : ""}">${body}</ha-card>`;

    const si = this.shadowRoot.querySelector("ha-state-icon");
    if (si && r.st) { si.hass = this._hass; si.stateObj = r.st; }
    const card = this.shadowRoot.querySelector("ha-card");
    ZH.bindPress(
      card,
      () => ZH.runAction(this, this._hass, c.tap_action, c.entity, r.st),
      c.hold_action && c.hold_action.action !== "none" ? () => ZH.runAction(this, this._hass, c.hold_action, c.entity, r.st) : null
    );
    this.shadowRoot.querySelectorAll(".cmd").forEach((b) => b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      ZH.haptic(this);
      const [d, s2] = b.dataset.cmd.split(".");
      this._hass.callService(d, s2, { entity_id: c.entity });
    }));
  }
}

/* ---------- zh-tabs ----------
 * Tabs mit Unterkarten. Linksbündig; passt die Leiste nicht, zeigen
 * inaktive Tabs nur ihr Icon. Tab per URL-Hash wählbar (tabs[].id).
 */
class ZHTabs extends ZHBase {
  setConfig(c) {
    if (!c || !Array.isArray(c.tabs) || !c.tabs.length) throw new Error("tabs fehlt");
    this._unsubAll();
    this._vals = {};
    this._config = c;
    this._cards = {};
    this._active = this._hashIndex();
    if (this._active < 0) this._active = c.default_tab || 0;
    this._built = false;
    this._subscribeAll();
    this._render();
  }
  _hashIndex() {
    const h = (location.hash || "").replace("#", "");
    return h && this._config ? this._config.tabs.findIndex((t) => t.id === h) : -1;
  }
  connectedCallback() {
    super.connectedCallback();
    const i = this._hashIndex();
    if (i >= 0 && i !== this._active) { this._active = i; this._built = false; this._render(); }
  }
  getGridOptions() { return { columns: 12, rows: "auto" }; }
  getCardSize() { return 6; }
  _tplSources() {
    const out = {};
    this._config.tabs.forEach((t, i) => { if (ZH.isTpl(t.icon)) out["icon" + i] = t.icon; });
    return out;
  }
  _shouldRender(hass) {
    Object.values(this._cards).forEach((list) => list.forEach((el) => { el.hass = hass; }));
    return false;
  }
  async _makeCards(i) {
    if (this._cards[i]) return this._cards[i];
    const helpers = await window.loadCardHelpers();
    const list = (this._config.tabs[i].cards || []).map((cfg) => {
      const el = helpers.createCardElement(cfg);
      el.hass = this._hass;
      el.addEventListener("ll-rebuild", (ev) => {
        ev.stopPropagation();
        const n = helpers.createCardElement(cfg);
        n.hass = this._hass;
        el.replaceWith(n);
        this._cards[i][this._cards[i].indexOf(el)] = n;
      }, { once: true });
      return el;
    });
    this._cards[i] = list;
    return list;
  }
  _render() {
    if (!this._config || !this._hass) return;
    const c = this._config;
    if (!this._built) {
      this.shadowRoot.innerHTML = `
        <style>${BASE_CSS}
          .bar{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:2px 0 10px}
          .bar::-webkit-scrollbar{display:none}
          .tab{display:flex;align-items:center;gap:6px;flex:none;height:var(--zh-touch);padding:0 14px;border-radius:999px;
               font-size:var(--zh-f-body);font-weight:500;color:var(--secondary-text-color);transition:background .2s,color .2s}
          .tab ha-icon{--mdc-icon-size:20px}
          .tab.on{color:var(--primary-text-color);background:${ZH.tint("var(--zh-light)", 28)}}
          .tab.on ha-icon{color:var(--zh-light)}
          .bar.compact .tab:not(.on):not(.noicon) .tl{display:none}
          .bar.compact .tab:not(.on):not(.noicon){padding:0 10px}
          .body{display:flex;flex-direction:column;gap:8px}
        </style>
        <div class="bar"></div><div class="body"></div>`;
      this._built = true;
      this._shownTab = -1;
    }
    const bar = this.shadowRoot.querySelector(".bar");
    bar.innerHTML = c.tabs.map((t, i) => {
      const icon = this._v("icon" + i, t.icon);
      return `<button class="tab${i === this._active ? " on" : ""}${icon ? "" : " noicon"}" data-i="${i}">${icon ? `<ha-icon icon="${ZH.esc(icon)}"></ha-icon>` : ""}<span class="tl">${ZH.esc(t.title || "")}</span></button>`;
    }).join("");
    bar.classList.remove("compact");
    requestAnimationFrame(() => { if (bar.scrollWidth > bar.clientWidth + 1) bar.classList.add("compact"); });
    bar.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => {
      const i = Number(b.dataset.i);
      if (i === this._active) return;
      ZH.haptic(this);
      this._active = i;
      this._render();
    }));
    if (this._shownTab !== this._active) {
      this._shownTab = this._active;
      const idx = this._active;
      this._makeCards(idx).then((list) => {
        if (this._shownTab !== idx) return;
        const body = this.shadowRoot.querySelector(".body");
        body.innerHTML = "";
        list.forEach((el) => { el.hass = this._hass; body.appendChild(el); });
      });
    }
  }
}

/* ---------- raum-kachel-card ----------
 * Raumkachel für die Startseite: Name, Temperatur/Feuchte, Lichter, Fenster/Bewegung,
 * kleiner Schimmel-Hinweis. Tippen (auch auf die Messwerte) = Raumansicht, Halten = Details.
 * Der Verlauf öffnet sich in der Raumansicht über die Heading-Badges.
 */
class RaumKachelCard extends ZHBase {
  setConfig(c) {
    if (!c || !c.name) throw new Error("name fehlt");
    this._config = { mold_threshold: 70, lights: [], sensors: [], ...c };
    this._render();
  }
  getGridOptions() { return { columns: 6, rows: 2, min_columns: 6 }; }
  getCardSize() { return 2; }
  _ids() {
    const c = this._config;
    return [c.entity, c.temperature, c.humidity, ...c.lights.map((l) => l.entity_id || l), ...c.sensors.map((s) => s.entity_id)].filter(Boolean);
  }
  _shouldRender(hass) {
    const sig = this._ids().map((id) => (hass.states[id] ? hass.states[id].state : "-")).join("|");
    if (sig === this._sig) return false;
    this._sig = sig;
    return true;
  }
  _num(id, d = 1) {
    const s = id && this._hass.states[id];
    if (!s || isNaN(parseFloat(s.state))) return null;
    return parseFloat(s.state).toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d });
  }
  _render() {
    if (!this._config || !this._hass) return;
    const c = this._config;
    const h = this._hass;
    const lights = c.lights.map((l) => (typeof l === "string" ? { entity_id: l } : l));
    const lit = lights.some((l) => h.states[l.entity_id] && h.states[l.entity_id].state === "on");
    const t = this._num(c.temperature, 1);
    const hu = this._num(c.humidity, 0);
    const huV = c.humidity && h.states[c.humidity] ? parseFloat(h.states[c.humidity].state) : NaN;
    const mold = c.humidity && huV >= c.mold_threshold;
    const stats = [t != null ? `<span class="stat" data-i="0">${t} °C</span>` : "", hu != null ? `<span class="stat" data-i="${t != null ? 1 : 0}">${hu} %</span>` : ""].filter(Boolean).join(`<span class="dot">·</span>`);
    const alerts = c.sensors.map((s) => {
      const st = h.states[s.entity_id];
      const rule = st && (s.states || []).find((x) => x.state === st.state);
      if (!rule || !rule.icon_color) return "";
      return `<ha-icon class="al" icon="${ZH.esc(rule.icon)}" style="color:${ZH.color(rule.icon_color)}"></ha-icon>`;
    }).join("");
    const btns = lights.map((l, i) => {
      const st = h.states[l.entity_id];
      const on = st && st.state === "on";
      return `<button class="lb${on ? " on" : ""}" data-i="${i}" aria-label="${ZH.esc(l.label || l.entity_id)}"><ha-icon icon="${ZH.esc(l.icon || "mdi:lightbulb")}"></ha-icon></button>`;
    }).join("");
    this.shadowRoot.innerHTML = `
      <style>${BASE_CSS}
        ha-card{padding:12px;display:grid;grid-template-columns:1fr auto;grid-template-rows:auto 1fr;gap:4px 8px;cursor:pointer;
                ${lit ? `background:${ZH.tint("var(--zh-light)", 12)};` : ""}transition:background .3s,transform .1s}
        ha-card:active{transform:scale(.98)}
        .head{min-width:0}
        .meta{display:flex;align-items:center;gap:4px;font-size:var(--zh-f-meta);color:var(--secondary-text-color);margin-top:2px;min-height:18px}
        .dot{opacity:.6}
        .al{--mdc-icon-size:18px}
        .lights{grid-row:1/3;grid-column:2;display:flex;flex-direction:column;gap:6px}
        .lb{width:var(--zh-touch);height:var(--zh-touch);border-radius:50%;display:grid;place-items:center;
            color:var(--secondary-text-color);background:var(--secondary-background-color);transition:all .25s}
        .lb ha-icon{--mdc-icon-size:20px}
        .lb.on{color:var(--zh-light);background:${ZH.tint("var(--zh-light)", 30)}}
        .room{grid-row:2;grid-column:1;align-self:end;display:flex;align-items:flex-end;justify-content:space-between;gap:4px}
        .room ha-icon{--mdc-icon-size:40px;color:${lit ? "var(--zh-light)" : "var(--secondary-text-color)"};opacity:${lit ? "1" : ".45"};transition:all .3s}
        .mold{display:inline-flex;align-items:center;gap:2px;padding:1px 5px 1px 4px;border-radius:8px;font-size:9px;line-height:1;
              color:var(--zh-hint);background:${ZH.tint("var(--zh-hint)", 22)};white-space:nowrap;margin-bottom:2px}
        .mold ha-icon{--mdc-icon-size:10px}
      </style>
      <ha-card>
        <div class="head"><div class="p">${ZH.esc(c.name)}</div><div class="meta">${stats}${alerts}</div></div>
        <div class="lights">${btns}</div>
        <div class="room"><ha-icon icon="${ZH.esc(c.icon || "mdi:home")}"></ha-icon>${mold ? `<span class="mold"><ha-icon icon="mdi:water-alert"></ha-icon>Schimmel</span>` : ""}</div>
      </ha-card>`;
    const card = this.shadowRoot.querySelector("ha-card");
    ZH.bindPress(
      card,
      () => c.navigation_path && (ZH.haptic(this), ZH.navigate(c.navigation_path)),
      () => ZH.fire(this, "hass-more-info", { entityId: c.entity || (lights[0] && lights[0].entity_id) })
    );
    const stop = (el, fn) => {
      el.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      el.addEventListener("click", (ev) => { ev.stopPropagation(); fn(); });
    };
    this.shadowRoot.querySelectorAll(".lb").forEach((b) => stop(b, () => {
      ZH.haptic(this);
      h.callService("homeassistant", "toggle", { entity_id: lights[Number(b.dataset.i)].entity_id });
    }));
  }
}

/* ---------- Verlauf (Bottom-Sheet) ----------
 * ZH.openHistory(hass, { title, series: [{ entity, name, color, icon }], active })
 * Aus Dashboard-Karten: tap_action { action: "fire-dom-event", zh_history: {...} }
 */
const ZH_RANGES = [
  { id: "24h", label: "24 Std.", hours: 24 },
  { id: "7d", label: "7 Tage", hours: 24 * 7 },
  { id: "30d", label: "30 Tage", hours: 24 * 30 },
];
const ZH_WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

class ZHHistorySheet extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._range = "24h";
    this._cache = {};
    this._onKey = (ev) => { if (ev.key === "Escape") this.close(); };
  }
  open(hass, opts) {
    this._hass = hass;
    this._opts = opts;
    this._active = Math.min(opts.active || 0, opts.series.length - 1);
    this._range = opts.range || "24h";
    document.addEventListener("keydown", this._onKey);
    this._build();
    requestAnimationFrame(() => this.shadowRoot.querySelector(".wrap").classList.add("in"));
    this._load();
  }
  close() {
    document.removeEventListener("keydown", this._onKey);
    const w = this.shadowRoot.querySelector(".wrap");
    if (!w) { this.remove(); return; }
    w.classList.remove("in");
    setTimeout(() => this.remove(), 220);
  }
  _s() { return this._opts.series[this._active]; }
  _col() { return ZH.color(this._s().color); }
  _unit() {
    const st = this._hass.states[this._s().entity];
    return (st && st.attributes.unit_of_measurement) || "";
  }
  _dec() { const s = this._s(); return s.decimals != null ? s.decimals : this._unit() === "%" ? 0 : 1; }
  _fmt(v) { return v == null || isNaN(v) ? "–" : Number(v).toLocaleString("de-DE", { minimumFractionDigits: this._dec(), maximumFractionDigits: this._dec() }); }

  _build() {
    const o = this._opts;
    this.shadowRoot.innerHTML = `
      <style>
        :host{position:fixed;inset:0;z-index:9999;font-family:var(--ha-font-family-body,inherit)}
        button{all:unset;cursor:pointer;box-sizing:border-box;-webkit-tap-highlight-color:transparent}
        .wrap{position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:center}
        .bd{position:absolute;inset:0;background:rgba(0,0,0,.5);opacity:0;transition:opacity .2s}
        .sheet{position:relative;width:100%;max-width:560px;max-height:92vh;overflow:auto;box-sizing:border-box;
               background:var(--card-background-color,var(--ha-card-background));color:var(--primary-text-color);
               border-radius:var(--ha-card-border-radius,20px) var(--ha-card-border-radius,20px) 0 0;
               padding:8px var(--zh-pad) calc(var(--zh-pad) + env(safe-area-inset-bottom,0px));
               transform:translateY(100%);transition:transform .22s cubic-bezier(.2,.8,.2,1);display:flex;flex-direction:column;gap:14px}
        .wrap.in .bd{opacity:1}
        .wrap.in .sheet{transform:none}
        .grab{width:40px;height:4px;border-radius:2px;background:var(--divider-color,rgba(127,127,127,.4));margin:4px auto 2px}
        .hd{display:flex;align-items:center;gap:12px}
        .ic{width:var(--zh-touch);height:var(--zh-touch);border-radius:50%;display:grid;place-items:center;flex:none}
        .ic ha-icon{--mdc-icon-size:22px}
        .tt{flex:1;min-width:0}
        .t1{font-size:var(--zh-f-card);font-weight:600}
        .t2{font-size:var(--zh-f-meta);color:var(--secondary-text-color);margin-top:2px}
        .x{width:var(--zh-touch);height:var(--zh-touch);border-radius:50%;display:grid;place-items:center;color:var(--secondary-text-color);background:var(--secondary-background-color)}
        .x ha-icon{--mdc-icon-size:20px}
        .now{display:flex;align-items:baseline;gap:6px}
        .now b{font-size:40px;font-weight:700;line-height:1;letter-spacing:-.5px}
        .now span{font-size:var(--zh-f-body);color:var(--secondary-text-color)}
        .seg{display:flex;gap:6px;flex-wrap:wrap}
        .chip{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 14px;border-radius:999px;font-size:var(--zh-f-body);font-weight:500;
              color:var(--secondary-text-color);background:var(--secondary-background-color)}
        .chip ha-icon{--mdc-icon-size:18px}
        .chip.on{color:var(--primary-text-color)}
        .rng{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:4px;border-radius:var(--zh-r-in);background:var(--secondary-background-color)}
        .rng button{height:34px;border-radius:calc(var(--zh-r-in) - 3px);display:grid;place-items:center;font-size:var(--zh-f-meta);font-weight:600;color:var(--secondary-text-color)}
        .rng button.on{color:var(--primary-text-color);background:var(--card-background-color)}
        .chart{position:relative;height:220px;touch-action:pan-y;user-select:none;-webkit-user-select:none}
        .chart svg{display:block;width:100%;height:100%;overflow:visible}
        .chart .msg{position:absolute;inset:0;display:grid;place-items:center;font-size:var(--zh-f-meta);color:var(--secondary-text-color)}
        .tip{position:absolute;top:0;transform:translateX(-50%);padding:4px 10px;border-radius:999px;font-size:var(--zh-f-meta);font-weight:600;
             background:var(--primary-text-color);color:var(--card-background-color);white-space:nowrap;pointer-events:none;display:none}
        .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
        .st{border-radius:var(--zh-r-in);background:var(--secondary-background-color);padding:10px 12px}
        .st .l{font-size:var(--zh-f-label);font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--secondary-text-color)}
        .st .v{font-size:var(--zh-f-card);font-weight:600;margin-top:4px}
        .st .v small{font-size:var(--zh-f-meta);font-weight:500;color:var(--secondary-text-color)}
      </style>
      <div class="wrap">
        <div class="bd"></div>
        <div class="sheet" role="dialog" aria-label="Verlauf ${ZH.esc(o.title || "")}">
          <div class="grab"></div>
          <div class="hd">
            <div class="ic"><ha-icon></ha-icon></div>
            <div class="tt"><div class="t1">${ZH.esc(o.title || "")}</div><div class="t2"></div></div>
            <button class="x" aria-label="Schließen"><ha-icon icon="mdi:close"></ha-icon></button>
          </div>
          <div class="now"><b></b><span></span></div>
          ${o.series.length > 1 ? `<div class="seg">${o.series.map((s, i) =>
            `<button class="chip" data-i="${i}"><ha-icon icon="${ZH.esc(s.icon || "mdi:chart-line")}"></ha-icon>${ZH.esc(s.name || s.entity)}</button>`).join("")}</div>` : ""}
          <div class="rng">${ZH_RANGES.map((r) => `<button data-r="${r.id}">${r.label}</button>`).join("")}</div>
          <div class="chart"><svg></svg><div class="tip"></div><div class="msg">Lädt …</div></div>
          <div class="stats">
            <div class="st"><div class="l">Min</div><div class="v" data-k="min">–</div></div>
            <div class="st"><div class="l">Ø</div><div class="v" data-k="avg">–</div></div>
            <div class="st"><div class="l">Max</div><div class="v" data-k="max">–</div></div>
          </div>
        </div>
      </div>`;
    const r = this.shadowRoot;
    r.querySelector(".bd").addEventListener("click", () => this.close());
    r.querySelector(".x").addEventListener("click", () => this.close());
    r.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => { this._active = Number(b.dataset.i); this._load(); }));
    r.querySelectorAll(".rng button").forEach((b) => b.addEventListener("click", () => { this._range = b.dataset.r; this._load(); }));
    /* Nach unten wischen schließt */
    const sheet = r.querySelector(".sheet");
    let y0 = null;
    const grabArea = [r.querySelector(".grab"), r.querySelector(".hd")];
    grabArea.forEach((el) => el.addEventListener("pointerdown", (ev) => { y0 = ev.clientY; sheet.style.transition = "none"; }));
    window.addEventListener("pointermove", this._mv = (ev) => {
      if (y0 == null) return;
      const dy = Math.max(0, ev.clientY - y0);
      sheet.style.transform = `translateY(${dy}px)`;
    });
    window.addEventListener("pointerup", this._up = (ev) => {
      if (y0 == null) return;
      const dy = ev.clientY - y0;
      y0 = null;
      sheet.style.transition = "";
      sheet.style.transform = "";
      if (dy > 90) this.close();
    });
    const chart = r.querySelector(".chart");
    chart.addEventListener("pointerdown", (ev) => this._scrub(ev));
    chart.addEventListener("pointermove", (ev) => { if (ev.pointerType !== "mouse" || ev.buttons || true) this._scrub(ev); });
    chart.addEventListener("pointerleave", () => this._scrub(null));
  }
  disconnectedCallback() {
    window.removeEventListener("pointermove", this._mv);
    window.removeEventListener("pointerup", this._up);
    document.removeEventListener("keydown", this._onKey);
  }

  _header() {
    const r = this.shadowRoot;
    const s = this._s();
    const col = this._col();
    const st = this._hass.states[s.entity];
    const ic = r.querySelector(".ic");
    ic.style.color = col;
    ic.style.background = ZH.tint(col, 22);
    ic.querySelector("ha-icon").setAttribute("icon", s.icon || "mdi:chart-line");
    r.querySelector(".t2").textContent = s.name || (st && st.attributes.friendly_name) || s.entity;
    r.querySelector(".now b").textContent = st ? this._fmt(parseFloat(st.state)) : "–";
    r.querySelector(".now span").textContent = `${this._unit()} jetzt`;
    r.querySelectorAll(".chip").forEach((b) => {
      const on = Number(b.dataset.i) === this._active;
      const c = ZH.color(this._opts.series[Number(b.dataset.i)].color);
      b.classList.toggle("on", on);
      b.style.background = on ? ZH.tint(c, 24) : "";
      b.querySelector("ha-icon").style.color = on ? c : "";
    });
    r.querySelectorAll(".rng button").forEach((b) => b.classList.toggle("on", b.dataset.r === this._range));
  }

  async _fetch(entity, range) {
    const key = `${entity}|${range.id}`;
    if (this._cache[key]) return this._cache[key];
    const end = new Date();
    const start = new Date(end.getTime() - range.hours * 3600 * 1000);
    let pts = [];
    if (range.id !== "24h") {
      try {
        const res = await this._hass.callWS({
          type: "recorder/statistics_during_period",
          start_time: start.toISOString(), end_time: end.toISOString(),
          statistic_ids: [entity], period: "hour", types: ["mean", "min", "max"], units: {},
        });
        pts = (res[entity] || []).map((p) => ({
          t: typeof p.start === "number" ? p.start : Date.parse(p.start),
          v: p.mean, lo: p.min, hi: p.max,
        })).filter((p) => p.v != null);
      } catch (e) { pts = []; }
    }
    if (!pts.length) {
      const res = await this._hass.callWS({
        type: "history/history_during_period",
        start_time: start.toISOString(), end_time: end.toISOString(),
        entity_ids: [entity], minimal_response: true, no_attributes: true, significant_changes_only: false,
      });
      pts = (res[entity] || []).map((p) => ({ t: (p.lu || p.lc) * 1000, v: parseFloat(p.s) })).filter((p) => !isNaN(p.v));
      const now = this._hass.states[entity];
      if (pts.length && now && !isNaN(parseFloat(now.state))) pts.push({ t: end.getTime(), v: parseFloat(now.state) });
    }
    pts.sort((a, b) => a.t - b.t);
    const out = { pts, start: start.getTime(), end: end.getTime() };
    this._cache[key] = out;
    return out;
  }

  async _load() {
    this._header();
    const r = this.shadowRoot;
    const msg = r.querySelector(".msg");
    msg.textContent = "Lädt …";
    msg.style.display = "grid";
    const range = ZH_RANGES.find((x) => x.id === this._range);
    const token = (this._token = Symbol());
    let data;
    try { data = await this._fetch(this._s().entity, range); }
    catch (e) { msg.textContent = "Verlauf nicht verfügbar"; return; }
    if (token !== this._token) return;
    this._data = data;
    if (data.pts.length < 2) { msg.textContent = "Noch keine Daten in diesem Zeitraum"; r.querySelector("svg").innerHTML = ""; return; }
    msg.style.display = "none";
    this._draw();
  }

  _draw() {
    const r = this.shadowRoot;
    const svg = r.querySelector("svg");
    const box = r.querySelector(".chart").getBoundingClientRect();
    const W = Math.max(200, box.width), H = 220;
    const L = 34, R = 6, T = 30, B = 22;
    const { pts, start, end } = this._data;
    const col = this._col();
    const vals = pts.map((p) => p.v);
    const los = pts.map((p) => (p.lo != null ? p.lo : p.v));
    const his = pts.map((p) => (p.hi != null ? p.hi : p.v));
    let min = Math.min(...los), max = Math.max(...his);
    const span = max - min || 1;
    const step = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50].find((s) => span / s <= 4) || 100;
    min = Math.floor((min - span * 0.08) / step) * step;
    max = Math.ceil((max + span * 0.08) / step) * step;
    const x = (t) => L + ((t - start) / (end - start)) * (W - L - R);
    const y = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
    this._geo = { x, y, L, R, W, H, T, B };

    const line = pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join("");
    const area = `${line}L${x(pts[pts.length - 1].t).toFixed(1)},${H - B}L${x(pts[0].t).toFixed(1)},${H - B}Z`;
    const hasBand = pts.some((p) => p.lo != null && p.hi != null && p.hi > p.lo);
    const band = hasBand
      ? pts.map((p, i) => `${i ? "L" : "M"}${x(p.t).toFixed(1)},${y(p.hi != null ? p.hi : p.v).toFixed(1)}`).join("") +
        pts.slice().reverse().map((p) => `L${x(p.t).toFixed(1)},${y(p.lo != null ? p.lo : p.v).toFixed(1)}`).join("") + "Z"
      : "";

    const grid = [];
    for (let v = min; v <= max + 1e-9; v += step) {
      grid.push(`<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--divider-color,rgba(127,127,127,.25))" stroke-dasharray="2 4"/>
        <text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${Number(v).toLocaleString("de-DE", { maximumFractionDigits: step < 1 ? 1 : 0 })}</text>`);
    }
    const ticks = [];
    const d0 = new Date(start);
    if (this._range === "24h") {
      const t = new Date(d0); t.setMinutes(0, 0, 0); t.setHours(Math.ceil(t.getHours() / 6) * 6);
      for (; t.getTime() < end; t.setHours(t.getHours() + 6)) ticks.push([t.getTime(), `${String(t.getHours()).padStart(2, "0")}:00`]);
    } else {
      const t = new Date(d0); t.setHours(24, 0, 0, 0);
      const every = this._range === "7d" ? 1 : 7;
      for (; t.getTime() < end; t.setDate(t.getDate() + every))
        ticks.push([t.getTime(), this._range === "7d" ? ZH_WD[t.getDay()] : `${t.getDate()}.${t.getMonth() + 1}.`]);
    }
    const xt = ticks.map(([t, l]) => `<text x="${x(t)}" y="${H - 4}" text-anchor="middle">${l}</text>`).join("");

    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = `
      <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${col}" stop-opacity=".32"/><stop offset="100%" stop-color="${col}" stop-opacity="0"/>
      </linearGradient></defs>
      <g fill="var(--secondary-text-color)" font-size="11">${grid.join("")}${xt}</g>
      ${band ? `<path d="${band}" fill="${col}" fill-opacity=".14"/>` : ""}
      <path d="${area}" fill="url(#g)"/>
      <path d="${line}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      <g class="cur" style="display:none">
        <line y1="${T - 6}" y2="${H - B}" stroke="var(--secondary-text-color)" stroke-width="1"/>
        <circle r="5" fill="${col}" stroke="var(--card-background-color)" stroke-width="2"/>
      </g>`;

    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const unit = this._unit();
    const set = (k, v) => { r.querySelector(`.v[data-k="${k}"]`).innerHTML = `${this._fmt(v)} <small>${ZH.esc(unit)}</small>`; };
    set("min", Math.min(...los));
    set("avg", avg);
    set("max", Math.max(...his));
  }

  _scrub(ev) {
    const r = this.shadowRoot;
    const tip = r.querySelector(".tip");
    const cur = r.querySelector(".cur");
    if (!ev || !this._data || !this._geo || !cur) { if (tip) tip.style.display = "none"; if (cur) cur.style.display = "none"; return; }
    const box = r.querySelector(".chart").getBoundingClientRect();
    const px = ((ev.clientX - box.left) / box.width) * this._geo.W;
    const { pts } = this._data;
    let best = pts[0], bd = Infinity;
    for (const p of pts) { const d = Math.abs(this._geo.x(p.t) - px); if (d < bd) { bd = d; best = p; } }
    const cx = this._geo.x(best.t), cy = this._geo.y(best.v);
    cur.style.display = "";
    cur.querySelector("line").setAttribute("x1", cx);
    cur.querySelector("line").setAttribute("x2", cx);
    cur.querySelector("circle").setAttribute("cx", cx);
    cur.querySelector("circle").setAttribute("cy", cy);
    const d = new Date(best.t);
    const when = this._range === "24h"
      ? d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })
      : `${ZH_WD[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}. ${String(d.getHours()).padStart(2, "0")}:00`;
    tip.textContent = `${this._fmt(best.v)} ${this._unit()} · ${when}`;
    tip.style.display = "block";
    const left = (cx / this._geo.W) * box.width;
    tip.style.left = `${Math.min(box.width - tip.offsetWidth / 2, Math.max(tip.offsetWidth / 2, left))}px`;
  }
}
if (!customElements.get("zh-history-sheet")) customElements.define("zh-history-sheet", ZHHistorySheet);

ZH.openHistory = (hass, opts) => {
  hass = hass || ZH.hass();
  if (!hass || !opts || !Array.isArray(opts.series) || !opts.series.length) return;
  document.querySelectorAll("zh-history-sheet").forEach((s) => s.remove());
  const el = document.createElement("zh-history-sheet");
  document.body.appendChild(el);
  el.open(hass, opts);
};

/* fire-dom-event aus beliebigen HA-Karten und Badges */
if (!window.__zhHistoryListener) {
  window.__zhHistoryListener = true;
  window.addEventListener("ll-custom", (ev) => {
    const d = ev.detail || {};
    if (d.zh_history) ZH.openHistory(ZH.hass(), d.zh_history);
  });
}

ZH.define("zh-button", ZHButton, "Zuhause Button", "Aktion, Navigation, Kennzahl, Status oder Bild-Kachel");
ZH.define("zh-tabs", ZHTabs, "Zuhause Tabs", "Tabs mit Unterkarten, mobil optimiert");
ZH.define("raum-kachel-card", RaumKachelCard, "Raumkachel", "Raum-Übersicht mit Lichtern, Klima, Hinweisen und Verlauf");

/* ---------- Flower Card an die Statusfarben angleichen ---------- */
const ZH_FLOWER_CSS = `
  .meter{height:8px;border-radius:4px;background-color:color-mix(in srgb,var(--primary-text-color) 10%,transparent)}
  .meter > .good{background-color:var(--zh-ok)}
  .meter > .bad{background-color:var(--zh-hint)}
  .meter > .unavailable{background-color:var(--disabled-text-color,#9e9e9e)}
  #name ha-icon{color:var(--zh-hint)}
  #species{color:var(--secondary-text-color);opacity:1}
  #name{font-size:var(--zh-f-card)}
`;
customElements.whenDefined("flower-card").then(() => {
  const C = customElements.get("flower-card");
  if (!C || C.prototype.__zhStyled) return;
  C.prototype.__zhStyled = true;
  let sheet = null;
  try { sheet = new CSSStyleSheet(); sheet.replaceSync(ZH_FLOWER_CSS); } catch (e) { sheet = null; }
  const apply = (el) => {
    const sr = el.shadowRoot;
    if (!sr) return;
    if (sheet && sr.adoptedStyleSheets && !sr.adoptedStyleSheets.includes(sheet)) sr.adoptedStyleSheets = [...sr.adoptedStyleSheets, sheet];
    else if (!sheet && !sr.querySelector("style[data-zh]")) {
      const s = document.createElement("style"); s.dataset.zh = "1"; s.textContent = ZH_FLOWER_CSS; sr.appendChild(s);
    }
  };
  const orig = C.prototype.connectedCallback;
  C.prototype.connectedCallback = function () {
    if (orig) orig.call(this);
    requestAnimationFrame(() => apply(this));
  };
  const deep = (root, out = []) => { root.querySelectorAll("*").forEach((e) => { if (e.tagName === "FLOWER-CARD") out.push(e); if (e.shadowRoot) deep(e.shadowRoot, out); }); return out; };
  deep(document).forEach(apply);
});


/* ── appliance-status-card.js ── */
{
/* appliance-status-card – Status/Fortschritt für Haushaltsgeräte (Waschmaschine, Trockner, …) */
/* Flach & getönt; Akzent per Rollenfarbe (Standard: --zh-appliance). Hex- und var()-Farben gehen beide. */
const APC_HINT = "var(--zh-hint, var(--warning-color, #ff9800))";
const APC_ERR = "var(--zh-error, var(--error-color, #db4437))";

class ApplianceStatusCard extends HTMLElement {
  setConfig(config) {
    if (!config.state_entity && !config.power_entity) {
      throw new Error('appliance-status-card: state_entity oder power_entity ist erforderlich');
    }
    this.config = {
      name: 'Gerät',
      icon: 'mdi:washing-machine',
      color: 'var(--zh-appliance, var(--blue-color, #2196f3))',
      idle_states: ['off', 'idle', 'inactive', 'ready', 'end', 'finished', 'power_off', 'aborting', 'reserved', 'initial'],
      state_labels: {},
      program_labels: {},
      ...config,
    };
    this._built = false;
    this._armed = null;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._built) { this._build(); this._built = true; }
    this._update();
  }

  disconnectedCallback() { clearTimeout(this._armTimer); }
  getCardSize() { return 3; }

  _build() {
    this.innerHTML = `
      <ha-card id="card">
        <style>
          appliance-status-card ha-card { padding: var(--zh-pad, 16px); }
          appliance-status-card .row { display: flex; align-items: center; gap: 12px; }
          appliance-status-card .icon-wrap {
            position: relative; width: var(--zh-touch, 40px); height: var(--zh-touch, 40px); min-width: var(--zh-touch, 40px); border-radius: 50%;
            display: flex; align-items: center; justify-content: center; cursor: pointer;
            background: color-mix(in srgb, var(--acc) 16%, transparent); color: var(--acc);
            transition: background .3s, color .3s, transform .15s;
          }
          appliance-status-card .icon-wrap:active { transform: scale(.92); }
          appliance-status-card .icon-wrap ha-icon { --mdc-icon-size: 22px; }
          appliance-status-card .icon-wrap.idle { background: color-mix(in srgb, var(--secondary-text-color) 12%, transparent); color: var(--secondary-text-color); }
          appliance-status-card .icon-wrap.active { animation: apc-pulse 2s ease-in-out infinite; }
          appliance-status-card .icon-wrap.door-alert { background: color-mix(in srgb, ${APC_HINT} 18%, transparent); color: ${APC_HINT}; }
          @keyframes apc-pulse { 0%,100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--acc) 40%, transparent); } 50% { box-shadow: 0 0 0 7px transparent; } }
          appliance-status-card .info { flex: 1; min-width: 0; cursor: pointer; }
          appliance-status-card .name { font-size: var(--zh-f-card, 15px); font-weight: 600; color: var(--primary-text-color); }
          appliance-status-card .status { font-size: var(--zh-f-meta, 13px); color: var(--secondary-text-color); margin-top: 2px; }
          appliance-status-card .status.active { color: var(--acc); font-weight: 600; }
          appliance-status-card .status.door-alert { color: ${APC_HINT}; font-weight: 600; }
          appliance-status-card .toggle {
            width: 44px; height: 24px; border-radius: 12px; flex: none; cursor: pointer;
            background: color-mix(in srgb, var(--secondary-text-color) 35%, transparent);
            position: relative; transition: background .25s; display: none;
          }
          appliance-status-card .toggle .knob {
            position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: 50%;
            background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.3); transition: left .25s;
          }
          appliance-status-card .toggle.on { background: var(--acc); }
          appliance-status-card .toggle.on .knob { left: 22px; }
          appliance-status-card .bar-wrap { margin-top: var(--zh-gap, 12px); display: none; }
          appliance-status-card .bar-top { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 6px; }
          appliance-status-card .bar-pct { font-size: var(--zh-f-title, 18px); font-weight: 600; color: var(--primary-text-color); }
          appliance-status-card .bar-finish { display: inline-flex; align-items: center; gap: 4px; font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); }
          appliance-status-card .bar-finish ha-icon { --mdc-icon-size: 14px; }
          appliance-status-card .bar-track { height: 8px; border-radius: 4px; background: var(--secondary-background-color, rgba(127,127,127,.16)); overflow: hidden; }
          appliance-status-card .bar-fill { height: 100%; border-radius: 4px; width: 0%; background: var(--acc); transition: width .7s ease; }
          appliance-status-card .info-tiles { display: flex; gap: 8px; margin-top: var(--zh-gap, 12px); }
          appliance-status-card .info-tile {
            flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; padding: 8px 10px;
            border-radius: var(--zh-r-in, 12px); background: var(--secondary-background-color, rgba(127,127,127,.1)); cursor: pointer;
            transition: transform .12s;
          }
          appliance-status-card .info-tile:active { transform: scale(.96); }
          appliance-status-card .it-badge {
            width: 28px; height: 28px; min-width: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
            background: color-mix(in srgb, var(--acc) 16%, transparent); color: var(--acc);
          }
          appliance-status-card .it-badge ha-icon { --mdc-icon-size: 16px; }
          appliance-status-card .it-text { min-width: 0; }
          appliance-status-card .it-val { font-size: var(--zh-f-meta, 13px); font-weight: 600; color: var(--primary-text-color); line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          appliance-status-card .it-lbl { font-size: 11px; color: var(--secondary-text-color); }
          appliance-status-card .info-tile.warn .it-badge { background: color-mix(in srgb, ${APC_HINT} 18%, transparent); color: ${APC_HINT}; }
          appliance-status-card .info-tile.warn .it-val { color: ${APC_HINT}; }
          appliance-status-card .action-btn {
            display: none; align-items: center; justify-content: center; gap: 8px;
            margin-top: 10px; min-height: var(--zh-touch, 40px); border-radius: var(--zh-r-in, 12px);
            font-size: var(--zh-f-body, 14px); font-weight: 600; cursor: pointer; color: var(--primary-text-color);
            background: color-mix(in srgb, var(--btn-fg) 14%, var(--card-background-color));
            transition: transform .12s;
          }
          appliance-status-card .action-btn:active { transform: scale(.97); }
          appliance-status-card .action-btn ha-icon { --mdc-icon-size: 18px; color: var(--btn-fg); }
          appliance-status-card .action-btn.stop { --btn-fg: ${APC_ERR}; }
          appliance-status-card .action-btn.start { --btn-fg: var(--acc); }
          appliance-status-card .action-btn.armed { animation: apc-armed 1s ease-in-out infinite; }
          @keyframes apc-armed { 0%,100% { transform: scale(1); } 50% { transform: scale(1.02); } }
        </style>
        <div class="row">
          <div class="icon-wrap" id="icon-wrap"><ha-icon id="icon"></ha-icon></div>
          <div class="info" id="info">
            <div class="name" id="name"></div>
            <div class="status" id="status"></div>
          </div>
          <div class="toggle" id="power"><div class="knob"></div></div>
        </div>
        <div class="bar-wrap" id="bar-wrap">
          <div class="bar-top">
            <span class="bar-pct" id="bar-pct"></span>
            <span class="bar-finish" id="bar-finish"></span>
          </div>
          <div class="bar-track"><div class="bar-fill" id="bar-fill"></div></div>
        </div>
        <div class="info-tiles" id="info-tiles"></div>
        <div class="action-btn" id="action-btn"><ha-icon id="action-icon" icon="mdi:stop-circle-outline"></ha-icon><span id="action-label">Programm stoppen</span></div>
      </ha-card>
    `;
    this.style.setProperty('--acc', this.config.color);

    // Icon öffnet Details – Schalten nur über den Toggle rechts
    this.querySelector('#icon-wrap').addEventListener('click', (e) => { e.stopPropagation(); this._moreInfo(this.config.state_entity || this.config.power_entity); });
    this.querySelector('#power').addEventListener('click', (e) => { e.stopPropagation(); this._toggle(); });
    this.querySelector('#info').addEventListener('click', () => this._moreInfo(this.config.state_entity || this.config.power_entity));
  }

  _toggle() {
    const entity = this.config.power_entity;
    if (!entity || !this._hass) return;
    this._hass.callService('homeassistant', 'toggle', {}, { entity_id: entity });
  }

  // Erster Tipp schärft, zweiter Tipp (innerhalb 3,5 s) führt aus
  _arm(key, fn) {
    if (this._armed === key) {
      this._armed = null;
      clearTimeout(this._armTimer);
      fn();
    } else {
      this._armed = key;
      clearTimeout(this._armTimer);
      this._armTimer = setTimeout(() => { this._armed = null; this._update(); }, 3500);
    }
    this._update();
  }

  _moreInfo(entityId) {
    if (!entityId) return;
    this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId }, bubbles: true, composed: true }));
  }

  _stateOf(entityId) {
    return entityId && this._hass ? this._hass.states[entityId] : undefined;
  }

  _update() {
    if (!this._hass) return;
    const cfg = this.config;
    const stateEntity = this._stateOf(cfg.state_entity);
    const powerEntity = this._stateOf(cfg.power_entity);
    const doorEntity = this._stateOf(cfg.door_entity);
    const doorOpen = !!doorEntity && (doorEntity.state === 'open' || doorEntity.state === 'on');
    const rawState = stateEntity ? stateEntity.state : null;
    const knownRaw = rawState && rawState !== 'unknown' && rawState !== 'unavailable';
    const isActive = knownRaw ? !cfg.idle_states.includes(rawState) : (powerEntity ? powerEntity.state === 'on' : false);

    this.querySelector('#name').textContent = cfg.name;
    this.querySelector('#icon').setAttribute('icon', cfg.icon);
    const iconEl = this.querySelector('#icon-wrap');
    iconEl.classList.toggle('active', isActive && !doorOpen);
    iconEl.classList.toggle('idle', !isActive && !doorOpen);
    iconEl.classList.toggle('door-alert', doorOpen);

    const label = knownRaw
      ? (cfg.state_labels[rawState] || rawState.charAt(0).toUpperCase() + rawState.slice(1).replace(/_/g, ' '))
      : (powerEntity ? (powerEntity.state === 'on' ? 'Ein' : 'Aus') : '–');
    const statusEl = this.querySelector('#status');
    statusEl.textContent = doorOpen ? 'Tür offen' : label;
    statusEl.classList.toggle('active', isActive && !doorOpen);
    statusEl.classList.toggle('door-alert', doorOpen);

    const powerEl = this.querySelector('#power');
    if (cfg.power_entity) {
      powerEl.style.display = 'block';
      powerEl.classList.toggle('on', !!powerEntity && powerEntity.state === 'on');
    } else {
      powerEl.style.display = 'none';
    }

    this._updateBar(isActive);
    this._updateInfoTiles();
    this._updateActionButton(isActive);
  }

  _updateBar(isActive) {
    const cfg = this.config;
    const barWrap = this.querySelector('#bar-wrap');
    if (!isActive || (!cfg.progress_entity && !(cfg.finish_entity && cfg.duration_entity))) {
      barWrap.style.display = 'none';
      return false;
    }
    let pct = null;
    if (cfg.progress_entity) {
      const s = this._stateOf(cfg.progress_entity);
      const v = s ? parseFloat(s.state) : NaN;
      if (!isNaN(v)) pct = Math.max(0, Math.min(100, v));
    }
    let finishText = '';
    if (cfg.finish_entity) {
      const f = this._stateOf(cfg.finish_entity);
      if (f && !isNaN(Date.parse(f.state))) {
        const finishDate = new Date(f.state);
        finishText = 'fertig um ' + finishDate.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
        if (pct === null && cfg.duration_entity) {
          const d = this._stateOf(cfg.duration_entity);
          const durationMin = d ? parseFloat(d.state) : NaN;
          const remainingMin = (finishDate.getTime() - Date.now()) / 60000;
          if (!isNaN(durationMin) && durationMin > 0) {
            pct = Math.max(0, Math.min(100, ((durationMin - remainingMin) / durationMin) * 100));
          }
        }
      }
    }
    if (pct === null) { barWrap.style.display = 'none'; return false; }
    barWrap.style.display = 'block';
    this.querySelector('#bar-fill').style.width = pct.toFixed(0) + '%';
    this.querySelector('#bar-pct').textContent = pct.toFixed(0) + ' %';
    this.querySelector('#bar-finish').innerHTML = finishText ? `<ha-icon icon="mdi:clock-outline"></ha-icon>${finishText}` : '';
    return true;
  }

  _updateInfoTiles() {
    const cfg = this.config;
    const wrap = this.querySelector('#info-tiles');
    const items = [];
    if (cfg.door_entity) {
      const d = this._stateOf(cfg.door_entity);
      if (d && d.state !== 'unknown' && d.state !== 'unavailable') {
        const open = d.state === 'open' || d.state === 'on';
        items.push({ icon: open ? 'mdi:door-open' : 'mdi:door', lbl: 'Tür', val: open ? 'Offen' : 'Zu', warn: open, entity: cfg.door_entity });
      }
    }
    if (cfg.program_entity) {
      const p = this._stateOf(cfg.program_entity);
      if (p) {
        const known = p.state && p.state !== 'unknown' && p.state !== 'unavailable';
        const val = known ? (cfg.program_labels[p.state] || p.state.replace(/_/g, ' ')) : 'Kein Programm';
        items.push({ icon: 'mdi:tune-variant', lbl: 'Programm', val, entity: cfg.program_entity });
      }
    }
    if (cfg.energy_entity) {
      const e = this._stateOf(cfg.energy_entity);
      if (e && !isNaN(parseFloat(e.state))) {
        const val = parseFloat(e.state);
        const unit = e.attributes.unit_of_measurement || '';
        const text = unit === 'Wh' && val >= 1000 ? (val / 1000).toFixed(2) + ' kWh' : val + ' ' + unit;
        items.push({ icon: 'mdi:lightning-bolt', lbl: 'Energie', val: text, entity: cfg.energy_entity });
      }
    }
    const sig = JSON.stringify(items);
    if (sig === this._tileSig) return items.length > 0;
    this._tileSig = sig;
    wrap.innerHTML = '';
    wrap.style.display = items.length ? 'flex' : 'none';
    for (const item of items) {
      const el = document.createElement('div');
      el.className = 'info-tile' + (item.warn ? ' warn' : '');
      el.innerHTML = `<span class="it-badge"><ha-icon icon="${item.icon}"></ha-icon></span><div class="it-text"><div class="it-val">${item.val}</div><div class="it-lbl">${item.lbl}</div></div>`;
      el.addEventListener('click', (e) => { e.stopPropagation(); this._moreInfo(item.entity); });
      wrap.appendChild(el);
    }
    return items.length > 0;
  }

  _updateActionButton(isActive) {
    const cfg = this.config;
    const btn = this.querySelector('#action-btn');
    const icon = this.querySelector('#action-icon');
    const label = this.querySelector('#action-label');
    const armedIcon = 'mdi:gesture-tap';

    if (cfg.stop_entity && isActive) {
      const armed = this._armed === 'stop';
      btn.style.display = 'flex';
      btn.className = 'action-btn stop' + (armed ? ' armed' : '');
      icon.setAttribute('icon', armed ? armedIcon : 'mdi:stop-circle-outline');
      label.textContent = armed ? 'Zum Stoppen nochmal tippen' : 'Programm stoppen';
      btn.onclick = (e) => {
        e.stopPropagation();
        this._arm('stop', () => this._hass.callService('button', 'press', {}, { entity_id: cfg.stop_entity }));
      };
      return;
    }
    if (cfg.action_entity) {
      btn.style.display = 'flex';
      const mode = isActive ? 'stop' : 'start';
      const armed = this._armed === mode;
      btn.className = `action-btn ${mode}` + (armed ? ' armed' : '');
      icon.setAttribute('icon', armed ? armedIcon : (isActive ? 'mdi:stop-circle-outline' : 'mdi:play-circle-outline'));
      label.textContent = armed ? `Zum ${isActive ? 'Stoppen' : 'Starten'} nochmal tippen` : (isActive ? 'Stoppen' : 'Starten');
      const option = isActive ? (cfg.action_stop_option || 'stop') : (cfg.action_start_option || 'start');
      btn.onclick = (e) => {
        e.stopPropagation();
        this._arm(mode, () => this._hass.callService('select', 'select_option', { option }, { entity_id: cfg.action_entity }));
      };
      return;
    }
    btn.style.display = 'none';
    btn.onclick = null;
  }
}

if (!customElements.get('appliance-status-card')) {
  customElements.define('appliance-status-card', ApplianceStatusCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'appliance-status-card',
    name: 'Appliance Status Card',
    description: 'Status/Fortschritt für Haushaltsgeräte (Waschmaschine, Trockner, …)',
  });
}

}

/* ── automation-status-card.js ── */
{
/* automation-status-card – Automation an/aus mit optionalem Schlummern */
const ASC_HINT = "var(--zh-hint, var(--warning-color, #ff9800))";
const ASC_ON = "var(--zh-ok, var(--primary-color))";
const ASC_TINT = (c, p = 16) => `color-mix(in srgb, ${c} ${p}%, transparent)`;

class AutomationStatusCard extends HTMLElement {
  setConfig(config) {
    if (!config.entity) throw new Error('entity ist erforderlich');
    this._config = config;
  }
  set hass(hass) {
    this._hass = hass;
    if (!this._built) { this._build(); this._built = true; }
    this._render();
  }
  _build() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this.shadowRoot.innerHTML = `
      <style>
        :host { display:block; }
        ha-card { padding: 12px var(--zh-pad, 16px); display:flex; flex-direction:column; gap:10px; }
        .row { display:flex; align-items:center; gap:12px; }
        .icon-wrap {
          width:var(--zh-touch, 40px); height:var(--zh-touch, 40px); border-radius:50%;
          display:flex; align-items:center; justify-content:center; flex-shrink:0;
          transition: background .2s, color .2s;
        }
        ha-icon { --mdc-icon-size: 22px; }
        .info { flex:1; min-width:0; cursor:pointer; }
        .name { font-weight:600; font-size:var(--zh-f-card, 15px); color: var(--primary-text-color); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
        .state { font-size:var(--zh-f-meta, 13px); color: var(--secondary-text-color); margin-top:1px; }
        .state.snoozing { color: ${ASC_HINT}; font-weight:600; }
        .desc {
          font-size:var(--zh-f-label, 12px); color: var(--secondary-text-color); margin-top:2px;
          display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden;
        }
        .desc[hidden] { display:none; }
        ha-switch { flex-shrink:0; }
        .progress { height:4px; border-radius:2px; background: var(--secondary-background-color, rgba(127,127,127,0.18)); overflow:hidden; }
        .progress > div { height:100%; background:${ASC_HINT}; transition: width 1s linear; }
        .actions { display:flex; gap:8px; }
        .btn {
          flex:1; display:flex; align-items:center; justify-content:center; gap:6px;
          min-height:36px; border-radius:var(--zh-r-in, 12px);
          font-size:var(--zh-f-meta, 13px); font-weight:600; color: var(--primary-text-color);
          cursor:pointer; user-select:none; -webkit-tap-highlight-color: transparent;
        }
        .btn ha-icon { --mdc-icon-size: 16px; color: var(--btn-fg); }
      </style>
      <ha-card>
        <div class="row">
          <div class="icon-wrap"><ha-icon></ha-icon></div>
          <div class="info">
            <div class="name"></div>
            <div class="state"></div>
          </div>
          <ha-switch></ha-switch>
        </div>
        <div class="desc" hidden></div>
        <div class="progress" hidden><div></div></div>
        <div class="actions" hidden></div>
      </ha-card>
    `;
    const q = (s) => this.shadowRoot.querySelector(s);
    q('.info').addEventListener('click', () => this._moreInfo());
    q('ha-switch').addEventListener('change', (e) => this._toggle(e));
    this._els = {
      iconWrap: q('.icon-wrap'), icon: q('ha-icon'), name: q('.name'), state: q('.state'),
      sw: q('ha-switch'), desc: q('.desc'), progress: q('.progress'), progressBar: q('.progress > div'), actions: q('.actions')
    };
  }
  _moreInfo() {
    this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: this._config.entity } }));
  }
  _toggle(e) {
    this._hass.callService('automation', e.target.checked ? 'turn_on' : 'turn_off', {}, { entity_id: this._config.entity });
  }
  _snooze(minutes) {
    const script = this._config.snooze_script || 'script.automation_schlummern';
    const parts = script.split('.');
    this._hass.callService(parts[0], parts[1], { automation_entity: this._config.entity, minuten: minutes });
  }
  _resumeNow() {
    this._hass.callService('automation', 'turn_on', {}, { entity_id: this._config.entity });
    if (this._config.timer_entity) {
      this._hass.callService('timer', 'cancel', {}, { entity_id: this._config.timer_entity });
    }
  }
  _btn(fg, icon, label, fn) {
    const btn = document.createElement('div');
    btn.className = 'btn';
    btn.style.background = `color-mix(in srgb, ${fg} 14%, var(--card-background-color))`;
    btn.style.setProperty('--btn-fg', fg);
    btn.innerHTML = `<ha-icon icon="${icon}"></ha-icon> ${label}`;
    btn.addEventListener('click', fn);
    this._els.actions.appendChild(btn);
  }
  _render() {
    const hass = this._hass, cfg = this._config;
    const stateObj = hass.states[cfg.entity];
    if (!stateObj) { this._els.name.textContent = cfg.entity + ' nicht gefunden'; this._clearTick(); return; }
    const isOn = stateObj.state === 'on';
    this._els.icon.setAttribute('icon', cfg.icon || 'mdi:robot');
    this._els.name.textContent = cfg.name || stateObj.attributes.friendly_name || cfg.entity;
    this._els.sw.checked = isOn;

    if (cfg.description) {
      this._els.desc.textContent = cfg.description;
      this._els.desc.hidden = false;
    } else {
      this._els.desc.hidden = true;
    }

    const timerObj = cfg.timer_entity ? hass.states[cfg.timer_entity] : null;
    const snoozing = !!(timerObj && timerObj.state === 'active');

    this._els.state.classList.toggle('snoozing', snoozing);
    if (snoozing) {
      const finishesAt = new Date(timerObj.attributes.finishes_at).getTime();
      const remainMs = Math.max(0, finishesAt - Date.now());
      const mins = Math.ceil(remainMs / 60000);
      this._els.state.textContent = `Schlummert · noch ${mins} Min`;
      this._els.iconWrap.style.background = ASC_TINT(ASC_HINT);
      this._els.iconWrap.style.color = ASC_HINT;
      const d = (timerObj.attributes.duration || '0:00:00').split(':').map(Number);
      const totalMs = (d[0] * 3600 + d[1] * 60 + d[2]) * 1000;
      const pct = totalMs > 0 ? Math.min(100, ((totalMs - remainMs) / totalMs) * 100) : 0;
      this._els.progress.hidden = false;
      this._els.progressBar.style.width = pct + '%';
      this._ensureTick();
    } else {
      this._els.state.textContent = isOn ? 'Aktiv' : 'Pausiert';
      if (isOn) {
        this._els.iconWrap.style.background = ASC_TINT(ASC_ON);
        this._els.iconWrap.style.color = ASC_ON;
      } else {
        this._els.iconWrap.style.background = ASC_TINT('var(--disabled-text-color, #9e9e9e)', 14);
        this._els.iconWrap.style.color = 'var(--disabled-text-color, #9e9e9e)';
      }
      this._els.progress.hidden = true;
      this._clearTick();
    }

    this._els.actions.innerHTML = '';
    let showActions = false;
    if (snoozing) {
      showActions = true;
      this._btn(ASC_HINT, 'mdi:play', 'Jetzt reaktivieren', () => this._resumeNow());
    } else if (isOn && cfg.snooze_options && cfg.snooze_options.length && cfg.timer_entity) {
      showActions = true;
      cfg.snooze_options.forEach((opt) => this._btn('var(--primary-color)', 'mdi:timer-outline', opt.label, () => this._snooze(opt.minutes)));
    }
    this._els.actions.hidden = !showActions;
  }
  _ensureTick() {
    if (this._timerTick) return;
    this._timerTick = setInterval(() => this._render(), 1000);
  }
  _clearTick() {
    if (this._timerTick) { clearInterval(this._timerTick); this._timerTick = null; }
  }
  disconnectedCallback() { this._clearTick(); }
  getCardSize() {
    let size = (this._config && this._config.snooze_options) ? 3 : 2;
    if (this._config && this._config.description) size += 1;
    return size;
  }
  static getStubConfig() { return { entity: 'automation.example' }; }
}

if (!customElements.get('automation-status-card')) {
  customElements.define('automation-status-card', AutomationStatusCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'automation-status-card', name: 'Automation Status Card', description: 'Statuskarte für Automationen mit optionalem Schlummern' });
}

}

/* ── beamer-card.js ── */
{
/* beamer-card – Beamer (Media Bridge): Bild/App-Logo, Fortschritt, Steuerung, Lautstärke, Apps */
/* Getönt-flache Flächen; Rolle „Gerät“ = --zh-appliance (blau) */
const BMC_TINT = (c, p = 16) => `color-mix(in srgb, ${c} ${p}%, var(--card-background-color))`;
const BMC_ACC = "var(--zh-appliance, var(--blue-color))";
const BMC_C = {
  acc: BMC_ACC,
  hint: "var(--zh-hint, var(--warning-color))",
  grau: "var(--zh-neutral, var(--secondary-text-color))",
  night: "var(--zh-night, var(--indigo-color))",
  err: "var(--zh-error, var(--error-color))",
};
const BMC_STATES = {
  playing: { label: "Läuft", icon: "mdi:play", c: BMC_C.acc },
  paused: { label: "Pausiert", icon: "mdi:pause", c: BMC_C.hint },
  buffering: { label: "Lädt", icon: "mdi:loading", c: BMC_C.acc },
  idle: { label: "Bereit", icon: "mdi:projector", c: BMC_C.grau },
  on: { label: "An", icon: "mdi:projector", c: BMC_C.grau },
  off: { label: "Aus", icon: "mdi:projector-off", c: BMC_C.grau },
  unavailable: { label: "Nicht erreichbar", icon: "mdi:lan-disconnect", c: BMC_C.grau },
};
const BMC_MODES = { standard: "Standard", soft: "Weich", movie: "Film", office: "Büro", dynamic: "Dynamisch", vivid: "Lebhaft" };
const BMC_F = { PAUSE: 1, SEEK: 2, VOLUME_SET: 4, VOLUME_MUTE: 8, PREVIOUS: 16, NEXT: 32, TURN_ON: 128, TURN_OFF: 256 };
const BMC_LOGOS = new Map(); // "entity|app" -> Promise<signed url | null>

class BeamerCard extends HTMLElement {
  setConfig(config) {
    if (!config.entity) throw new Error("entity fehlt");
    const base = config.entity.split(".")[1];
    this._config = {
      apps: ["Netflix", "YouTube", "Prime Video", "ARD Mediathek"],
      end: `sensor.${base}_medienende`,
      next: `sensor.${base}_als_nachstes`,
      sleep: `switch.${base}_nach_diesem_titel_ausschalten`,
      picture_mode: `select.${base}_bildmodus`,
      screensaver: `binary_sensor.${base}_bildschirmschoner`,
      hidden_apps: ["Home", "Einstellungen", "System aktualisieren", "Play Store", "Play Games", "MultiMediaPlayer"],
      ...config,
    };
    this._modesOpen = false;
    this._allOpen = false;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    clearInterval(this._tick);
    this._tick = setInterval(() => this._progress(), 1000);
  }
  disconnectedCallback() { clearInterval(this._tick); }

  set hass(hass) {
    this._hass = hass;
    const c = this._config;
    const m = hass.states[c.entity];
    const a = m ? m.attributes : {};
    const sig = [m && m.state, a.media_title, a.media_artist, a.app_name, a.source, a.entity_picture, a.volume_level, a.is_volume_muted,
      a.media_position_updated_at, a.media_duration, (a.source_list || []).length,
      ...[c.end, c.next, c.sleep, c.picture_mode, c.screensaver].map((i) => hass.states[i] && hass.states[i].state)].join("|");
    if (sig === this._sig || this._dragging) return;
    this._sig = sig;
    this._render();
  }

  getCardSize() { return 7; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

  _s(id) { const s = this._hass.states[id]; return s ? s.state : undefined; }
  _ok(v) { return v !== undefined && v !== "unavailable" && v !== "unknown" && v !== ""; }
  _esc(t) { return String(t ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch])); }
  _fmt(sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
  }
  _hm(d) { return d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }); }

  _position() {
    const m = this._hass.states[this._config.entity];
    if (!m) return null;
    const a = m.attributes;
    if (a.media_duration == null || a.media_position == null) return null;
    let pos = a.media_position;
    if (m.state === "playing" && a.media_position_updated_at) {
      pos += (Date.now() - new Date(a.media_position_updated_at).getTime()) / 1000;
    }
    return { pos: Math.min(pos, a.media_duration), dur: a.media_duration };
  }

  _progress() {
    const r = this.shadowRoot;
    const p = this._hass && this._position();
    const bar = r && r.querySelector(".bar i");
    if (!p || !bar) return;
    bar.style.width = `${(100 * p.pos) / p.dur}%`;
    r.querySelector(".t-pos").textContent = this._fmt(p.pos);
    r.querySelector(".t-rest").textContent = `−${this._fmt(p.dur - p.pos)}`;
  }

  _logo(app, img) {
    const key = `${this._config.entity}|${app}`;
    if (!BMC_LOGOS.has(key)) {
      const path = `/api/media_bridge/icon/${this._config.entity}?app=${encodeURIComponent(app)}`;
      BMC_LOGOS.set(key, this._hass
        .callWS({ type: "auth/sign_path", path, expires: 7 * 86400 })
        .then((r) => r.path)
        .catch(() => null));
    }
    img.onerror = () => img.closest(".app")?.classList.add("noimg");
    BMC_LOGOS.get(key).then((url) => {
      if (url) img.src = url;
      else img.closest(".app")?.classList.add("noimg");
    });
  }

  _render() {
    if (!this._hass || !this._config) return;
    const c = this._config;
    const h = this._hass;
    const m = h.states[c.entity];
    let st = m ? m.state : "unavailable";
    if (!BMC_STATES[st]) st = "on";
    const a = m ? m.attributes : {};
    const feat = a.supported_features || 0;
    const has = (f) => (feat & f) === f;
    const off = st === "off" || st === "unavailable";
    const media = ["playing", "paused", "buffering"].includes(st);
    const dreaming = this._s(c.screensaver) === "on";
    const front = a.app_name || (a.source && a.source !== "Home" ? a.source : null);
    let S = BMC_STATES[st];
    if (dreaming && !media) S = { label: "Bildschirmschoner", icon: "mdi:weather-night", c: BMC_C.night };
    else if (!media && !off && front) S = { ...S, label: "Geöffnet", icon: "mdi:application-outline" };

    const pic = !off && a.entity_picture ? a.entity_picture : null;
    const isLogo = pic && pic.includes("cache=app-");
    const title = media ? a.media_title || a.app_name || "Wiedergabe" : off ? "Beamer" : front || "Startbildschirm";
    const sub = media ? [a.media_artist, a.media_title ? a.app_name : null].filter(Boolean).join(" · ") : "";

    const p = media ? this._position() : null;
    const endRaw = this._s(c.end);
    const end = this._ok(endRaw) ? new Date(endRaw) : null;
    const next = this._s(c.next);

    // Apps: nur die, die der Beamer auch kennt
    const sources = a.source_list || [];
    const apps = c.apps.filter((x) => sources.includes(x));
    const curApp = front;
    const more = sources.filter((x) => !c.apps.includes(x) && !c.hidden_apps.includes(x));

    const vol = Math.round((a.volume_level || 0) * 100);
    const muted = !!a.is_volume_muted;
    const sleepOn = this._s(c.sleep) === "on";
    const mode = this._s(c.picture_mode);
    const heroBg = BMC_TINT(S.c, off ? 10 : 16);

    const btn = (act, icon, cls = "", dis = false) =>
      `<button class="cb ${cls}" data-act="${act}"${dis ? " disabled" : ""}><ha-icon icon="${icon}"></ha-icon></button>`;

    this.shadowRoot.innerHTML = `
      <style>
        ha-card { overflow: hidden; display: flex; flex-direction: column; --acc: ${BMC_ACC}; }
        button { all: unset; cursor: pointer; box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
        button[disabled] { opacity: .35; cursor: default; }
        .hero { --fg: ${S.c}; position: relative; background: ${heroBg};
                padding: var(--zh-pad, 16px); display: flex; gap: 16px; align-items: center; overflow: hidden; }
        .bg { position: absolute; inset: -30px; background-size: cover; background-position: center; filter: blur(28px) saturate(1.3);
              opacity: .35; pointer-events: none; }
        .art { position: relative; flex: none; width: 128px; aspect-ratio: 16 / 9; border-radius: var(--zh-r-in, 12px); overflow: hidden;
               display: grid; place-items: center; background: color-mix(in srgb, var(--fg) 18%, var(--card-background-color)); }
        .art img { width: 100%; height: 100%; object-fit: cover; }
        .art ha-icon { --mdc-icon-size: 40px; color: var(--fg); }
        .info { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
        .pill { align-self: flex-start; display: inline-flex; align-items: center; gap: 5px; font-size: var(--zh-f-label, 12px); font-weight: 600;
                background: color-mix(in srgb, var(--fg) 22%, transparent); padding: 3px 10px 3px 8px; border-radius: 12px; }
        .pill ha-icon { --mdc-icon-size: 15px; color: var(--fg); }
        .ttl { font-size: var(--zh-f-title, 18px); font-weight: 600; line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .sub { font-size: var(--zh-f-meta, 13px); color: var(--secondary-text-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .prog { position: relative; padding: 0 var(--zh-pad, 16px) 14px; background: ${heroBg}; display: flex; flex-direction: column; gap: 6px; }
        .bar { height: 6px; border-radius: 3px; background: color-mix(in srgb, ${S.c} 25%, transparent); overflow: hidden; cursor: pointer; }
        .bar i { display: block; height: 100%; border-radius: 3px; background: ${S.c}; transition: width .9s linear; }
        .times { display: flex; justify-content: space-between; font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
        .times b { color: var(--primary-text-color); font-weight: 600; }
        .body { padding: 14px var(--zh-pad, 16px) var(--zh-pad, 16px); display: flex; flex-direction: column; gap: 14px; }
        .ctl { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
        .cb { width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center; color: var(--primary-text-color);
              background: var(--secondary-background-color, rgba(127,127,127,.12)); transition: transform .1s; }
        .cb:active { transform: scale(.94); }
        .cb ha-icon { --mdc-icon-size: 24px; }
        .cb.main { width: 64px; height: 64px; background: ${BMC_TINT(BMC_ACC, 22)}; }
        .cb.main ha-icon { --mdc-icon-size: 34px; color: var(--acc); }
        .vol { display: flex; align-items: center; gap: 10px; }
        .vol .mute { width: var(--zh-touch, 40px); height: var(--zh-touch, 40px); border-radius: 50%; display: grid; place-items: center; color: var(--secondary-text-color); }
        .vol .mute.on { color: ${BMC_C.err}; background: ${BMC_TINT(BMC_C.err, 14)}; }
        .vol .mute ha-icon { --mdc-icon-size: 22px; }
        .vol input { flex: 1; -webkit-appearance: none; appearance: none; height: 28px; background: transparent; margin: 0; }
        .vol input::-webkit-slider-runnable-track { height: 8px; border-radius: 4px;
          background: linear-gradient(to right, var(--acc) var(--v), color-mix(in srgb, var(--acc) 20%, transparent) var(--v)); }
        .vol input::-moz-range-track { height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--acc) 20%, transparent); }
        .vol input::-moz-range-progress { height: 8px; border-radius: 4px; background: var(--acc); }
        .vol input::-webkit-slider-thumb { -webkit-appearance: none; width: 22px; height: 22px; border-radius: 50%; margin-top: -7px;
          background: var(--card-background-color); border: 3px solid var(--acc); box-shadow: 0 1px 4px rgba(0,0,0,.3); }
        .vol input::-moz-range-thumb { width: 16px; height: 16px; border-radius: 50%; background: var(--card-background-color); border: 3px solid var(--acc); }
        .vol .val { width: 34px; text-align: right; font-size: var(--zh-f-meta, 13px); font-weight: 600; font-variant-numeric: tabular-nums; }
        .note { display: flex; align-items: center; gap: 10px; font-size: var(--zh-f-body, 14px); padding: 10px 14px; border-radius: var(--zh-r-in, 12px); background: ${BMC_TINT(BMC_ACC, 10)}; }
        .note ha-icon { --mdc-icon-size: 20px; color: var(--acc); flex: none; }
        .note span { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .note small { color: var(--secondary-text-color); font-size: var(--zh-f-label, 12px); display: block; }
        .h2 { font-size: var(--zh-f-label, 12px); font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--secondary-text-color); margin-bottom: -6px; }
        .apps { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
        .app { border-radius: var(--zh-r-in, 12px); aspect-ratio: 16 / 9; display: grid; place-items: center; overflow: hidden; position: relative;
               background: var(--secondary-background-color, rgba(127,127,127,.12)); transition: transform .1s, box-shadow .2s; }
        .app:active { transform: scale(.96); }
        .app img { width: 100%; height: 100%; object-fit: cover; }
        .app span { display: none; font-size: var(--zh-f-label, 12px); font-weight: 600; padding: 4px; text-align: center; }
        .app.noimg img { display: none; }
        .app.noimg span { display: block; }
        .app.on { box-shadow: 0 0 0 3px var(--acc); }
        .more { font-size: var(--zh-f-meta, 13px); font-weight: 500; color: var(--secondary-text-color); display: inline-flex; align-items: center; gap: 4px; align-self: flex-start; min-height: 32px; }
        .more ha-icon { --mdc-icon-size: 18px; }
        .chips { display: flex; flex-wrap: wrap; gap: 8px; }
        .chip { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 12px; border-radius: 18px; font-size: var(--zh-f-meta, 13px); font-weight: 500;
                color: var(--secondary-text-color); background: var(--secondary-background-color, rgba(127,127,127,.12)); }
        .chip ha-icon { --mdc-icon-size: 17px; }
        .chip.on { color: var(--primary-text-color); background: ${BMC_TINT(BMC_ACC, 18)}; }
        .chip.on ha-icon { color: var(--acc); }
        .modes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
        .mode { border-radius: var(--zh-r-in, 12px); padding: 10px 4px; text-align: center; font-size: var(--zh-f-meta, 13px); font-weight: 500; color: var(--secondary-text-color);
                background: var(--secondary-background-color, rgba(127,127,127,.12)); }
        .mode.on { color: var(--primary-text-color); background: ${BMC_TINT(BMC_ACC, 18)}; font-weight: 600; }
        .big { width: 100%; border-radius: var(--zh-r-in, 12px); padding: 14px 16px; display: flex; align-items: center; justify-content: center; gap: 10px;
               font-size: var(--zh-f-card, 15px); font-weight: 600; background: ${BMC_TINT(BMC_ACC, 18)}; transition: transform .1s; }
        .big:active { transform: scale(.98); }
        .big ha-icon { --mdc-icon-size: 22px; color: var(--acc); }
      </style>
      <ha-card>
        <div class="hero">
          ${pic && !isLogo ? `<div class="bg" style="background-image:url('${pic}')"></div>` : ""}
          <div class="art${isLogo ? " logo" : ""}">
            ${pic ? `<img src="${pic}" alt="">` : `<ha-icon icon="${S.icon}"></ha-icon>`}
          </div>
          <div class="info">
            <div class="pill"><ha-icon icon="${S.icon}"></ha-icon>${S.label}</div>
            <div class="ttl">${this._esc(title)}</div>
            ${sub ? `<div class="sub">${this._esc(sub)}</div>` : ""}
          </div>
        </div>
        ${p ? `<div class="prog">
          <div class="bar" data-act="seek"><i style="width:${(100 * p.pos) / p.dur}%"></i></div>
          <div class="times"><span class="t-pos">${this._fmt(p.pos)}</span>
            ${end && st === "playing" ? `<span>Endet um <b>${this._hm(end)}</b></span>` : ""}
            <span class="t-rest">−${this._fmt(p.dur - p.pos)}</span></div>
        </div>` : ""}
        <div class="body">
          ${off ? `
            ${has(BMC_F.TURN_ON) ? `<button class="big" data-act="on"><ha-icon icon="mdi:power"></ha-icon>Einschalten</button>` : ""}
          ` : `
            ${media ? `<div class="ctl">
              ${btn("prev", "mdi:skip-previous", "", !has(BMC_F.PREVIOUS))}
              ${btn("back", "mdi:rewind-10", "", !has(BMC_F.SEEK) || !p)}
              ${btn("playpause", st === "playing" ? "mdi:pause" : "mdi:play", "main")}
              ${btn("fwd", "mdi:fast-forward-30", "", !has(BMC_F.SEEK) || !p)}
              ${btn("next", "mdi:skip-next", "", !has(BMC_F.NEXT))}
            </div>` : ""}
            <div class="vol">
              <button class="mute${muted ? " on" : ""}" data-act="mute"><ha-icon icon="${muted ? "mdi:volume-off" : vol < 35 ? "mdi:volume-low" : vol < 70 ? "mdi:volume-medium" : "mdi:volume-high"}"></ha-icon></button>
              <input type="range" min="0" max="100" step="1" value="${vol}" style="--v:${vol}%">
              <span class="val">${vol}</span>
            </div>
            ${this._ok(next) ? `<div class="note"><ha-icon icon="mdi:playlist-play"></ha-icon><span><small>Als Nächstes</small>${this._esc(next)}</span></div>` : ""}
            ${apps.length ? `<div class="h2">Apps</div><div class="apps">${apps.map((x) =>
              `<button class="app${x === curApp ? " on" : ""}" data-act="app" data-app="${this._esc(x)}"><img alt=""><span>${this._esc(x)}</span></button>`).join("")}</div>
              ${more.length ? `<button class="more" data-act="all"><ha-icon icon="${this._allOpen ? "mdi:chevron-up" : "mdi:apps"}"></ha-icon>${this._allOpen ? "Weniger Apps" : `Weitere Apps (${more.length})`}</button>` : ""}
              ${this._allOpen ? `<div class="apps">${more.map((x) =>
                `<button class="app${x === curApp ? " on" : ""}" data-act="app" data-app="${this._esc(x)}"><img alt=""><span>${this._esc(x)}</span></button>`).join("")}</div>` : ""}` : ""}
            <div class="chips">
              ${front ? `<button class="chip" data-act="home"><ha-icon icon="mdi:home-outline"></ha-icon>Startbildschirm</button>` : ""}
              ${has(BMC_F.TURN_OFF) ? `<button class="chip" data-act="off"><ha-icon icon="mdi:power"></ha-icon>Ausschalten</button>` : ""}
              ${this._ok(this._s(c.sleep)) && media ? `<button class="chip${sleepOn ? " on" : ""}" data-act="sleep"><ha-icon icon="mdi:power-sleep"></ha-icon>${sleepOn ? "Aus nach diesem Titel" : "Nach Titel aus"}</button>` : ""}
              ${this._ok(mode) ? `<button class="chip${this._modesOpen ? " on" : ""}" data-act="modes"><ha-icon icon="mdi:palette"></ha-icon>Bild: ${BMC_MODES[mode] || mode}</button>` : ""}
            </div>
            ${this._modesOpen && this._ok(mode) ? `<div class="modes">${Object.entries(BMC_MODES).map(([k, l]) =>
              `<button class="mode${k === mode ? " on" : ""}" data-act="mode" data-mode="${k}">${l}</button>`).join("")}</div>` : ""}
          `}
        </div>
      </ha-card>`;

    const r = this.shadowRoot;
    r.querySelectorAll("[data-act]").forEach((el) => el.addEventListener("click", (ev) => this._click(el, ev)));
    r.querySelectorAll(".app").forEach((el) => this._logo(el.dataset.app, el.querySelector("img")));
    const range = r.querySelector(".vol input");
    if (range) {
      const val = r.querySelector(".vol .val");
      range.addEventListener("pointerdown", () => { this._dragging = true; });
      range.addEventListener("pointerup", () => setTimeout(() => { this._dragging = false; }, 300));
      range.addEventListener("input", () => { range.style.setProperty("--v", `${range.value}%`); val.textContent = range.value; });
      range.addEventListener("change", () => {
        this._dragging = false;
        h.callService("media_player", "volume_set", { entity_id: c.entity, volume_level: range.value / 100 });
      });
    }
  }

  _click(el, ev) {
    if (el.disabled) return;
    const c = this._config;
    const h = this._hass;
    const e = { entity_id: c.entity };
    const call = (svc, data = {}) => h.callService("media_player", svc, { ...e, ...data });
    const p = this._position();
    switch (el.dataset.act) {
      case "playpause": call("media_play_pause"); break;
      case "prev": call("media_previous_track"); break;
      case "next": call("media_next_track"); break;
      case "back": if (p) call("media_seek", { seek_position: Math.max(0, p.pos - 10) }); break;
      case "fwd": if (p) call("media_seek", { seek_position: Math.min(p.dur - 1, p.pos + 30) }); break;
      case "seek": {
        if (!p) break;
        const box = el.getBoundingClientRect();
        call("media_seek", { seek_position: Math.round(p.dur * Math.min(1, Math.max(0, (ev.clientX - box.left) / box.width))) });
        break;
      }
      case "mute": call("volume_mute", { is_volume_muted: !h.states[c.entity].attributes.is_volume_muted }); break;
      case "app": call("select_source", { source: el.dataset.app }); break;
      case "on": call("turn_on"); break;
      case "home": call("select_source", { source: "Home" }); break;
      case "all": this._allOpen = !this._allOpen; this._sig = null; this._render(); break;
      case "off": call("turn_off"); break;
      case "sleep": h.callService("switch", "toggle", { entity_id: c.sleep }); break;
      case "modes": this._modesOpen = !this._modesOpen; this._sig = null; this._render(); break;
      case "mode": h.callService("select", "select_option", { entity_id: c.picture_mode, option: el.dataset.mode }); break;
    }
  }

  static getStubConfig(hass) {
    const e = Object.keys(hass.states).find((k) => k.startsWith("media_player."));
    return { entity: e || "media_player.beamer" };
  }
}

if (!customElements.get("beamer-card")) {
  customElements.define("beamer-card", BeamerCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "beamer-card", name: "Beamer", description: "Media-Bridge-Beamer: Bild/App-Logo, Fortschritt, Steuerung, Lautstärke und Apps" });
}

}

/* ── fridge-status-card.js ── */
{
/* fridge-status-card – Kühlschrank: Tür, Temperatur, Zonen, Modi */
/* Flach & getönt; Akzent per Rollenfarbe (Standard: --zh-appliance). Hex- und var()-Farben gehen beide. */
const FSC_HINT = "var(--zh-hint, var(--warning-color, #ff9800))";

class FridgeStatusCard extends HTMLElement {
  setConfig(config) {
    if (!config.temperature_entity && !config.door_entity) {
      throw new Error('fridge-status-card: mindestens temperature_entity oder door_entity angeben');
    }
    this.config = {
      name: 'Kühlschrank',
      icon: 'mdi:fridge-outline',
      color: 'var(--zh-appliance, var(--blue-color, #2196f3))',
      zones: [],
      modes: [],
      ...config,
    };
    this._built = false;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._built) { this._build(); this._built = true; }
    const ids = [this.config.door_entity, this.config.temperature_entity, this.config.humidity_entity,
      ...this.config.zones.map((z) => z.entity), ...this.config.modes.map((m) => m.entity)];
    const sig = ids.map((i) => { const s = i && hass.states[i]; return s ? s.state + (s.attributes.min ?? '') + (s.attributes.max ?? '') : '-'; }).join('|');
    if (sig === this._sig) return;
    this._sig = sig;
    this._update();
  }

  getCardSize() { return 3; }

  _build() {
    const T = 'fridge-status-card';
    this.innerHTML = `
      <ha-card id="card">
        <style>
          ${T} ha-card { padding: var(--zh-pad, 16px); }
          ${T} .row { display: flex; align-items: center; gap: 12px; }
          ${T} .icon-wrap {
            width: var(--zh-touch, 40px); height: var(--zh-touch, 40px); min-width: var(--zh-touch, 40px); border-radius: 50%;
            display: flex; align-items: center; justify-content: center; cursor: pointer;
            background: color-mix(in srgb, var(--acc) 16%, transparent); color: var(--acc);
            transition: background .3s, color .3s, transform .15s;
          }
          ${T} .icon-wrap:active { transform: scale(.92); }
          ${T} .icon-wrap ha-icon { --mdc-icon-size: 22px; }
          ${T} .icon-wrap.alert { background: color-mix(in srgb, ${FSC_HINT} 18%, transparent); color: ${FSC_HINT}; animation: fsc-pulse 1.6s ease-in-out infinite; }
          @keyframes fsc-pulse { 0%,100% { box-shadow: 0 0 0 0 color-mix(in srgb, ${FSC_HINT} 45%, transparent); } 50% { box-shadow: 0 0 0 7px transparent; } }
          ${T} .info { flex: 1; cursor: pointer; }
          ${T} .name { font-size: var(--zh-f-card, 15px); font-weight: 600; color: var(--primary-text-color); }
          ${T} .status { font-size: var(--zh-f-meta, 13px); color: var(--secondary-text-color); margin-top: 2px; }
          ${T} .status.alert { color: ${FSC_HINT}; font-weight: 600; }
          ${T} .stats { display: flex; gap: 8px; margin-top: var(--zh-gap, 12px); }
          ${T} .stat {
            flex: 1; display: flex; align-items: center; gap: 10px; padding: 8px 12px;
            border-radius: var(--zh-r-in, 12px); background: var(--secondary-background-color, rgba(127,127,127,.1)); cursor: pointer;
            transition: transform .12s;
          }
          ${T} .stat:active { transform: scale(.96); }
          ${T} .badge {
            width: 28px; height: 28px; min-width: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
            background: color-mix(in srgb, var(--bc, var(--acc)) 16%, transparent); color: var(--bc, var(--acc));
          }
          ${T} .badge ha-icon { --mdc-icon-size: 16px; }
          ${T} .stat .val { font-size: var(--zh-f-card, 15px); font-weight: 600; color: var(--primary-text-color); line-height: 1.15; }
          ${T} .stat .lbl { font-size: 11px; color: var(--secondary-text-color); }
          ${T} .zones { display: flex; flex-direction: column; gap: 8px; margin-top: var(--zh-gap, 12px); }
          ${T} .zone-primary {
            display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: var(--zh-r-in, 12px);
            background: var(--secondary-background-color, rgba(127,127,127,.1));
          }
          ${T} .zp-info { flex: 1; min-width: 0; }
          ${T} .zp-name, ${T} .zname { font-size: var(--zh-f-label, 12px); font-weight: 600; color: var(--secondary-text-color); }
          ${T} .zp-range { position: relative; height: 4px; border-radius: 2px; background: color-mix(in srgb, var(--secondary-text-color) 22%, transparent); margin-top: 8px; }
          ${T} .zp-range-fill { position: absolute; top: 0; left: 0; height: 100%; border-radius: 2px; background: var(--acc); transition: width .4s; }
          ${T} .zp-ctrl, ${T} .zctrl { display: flex; align-items: center; gap: 8px; }
          ${T} .zp-val { font-size: var(--zh-f-title, 18px); font-weight: 600; color: var(--primary-text-color); min-width: 48px; text-align: center; cursor: pointer; }
          ${T} .zone-row { display: flex; gap: 8px; }
          ${T} .zone {
            flex: 1; display: flex; flex-direction: column; align-items: center; gap: 6px;
            padding: 10px 6px; border-radius: var(--zh-r-in, 12px); background: var(--secondary-background-color, rgba(127,127,127,.1));
          }
          ${T} .zval { font-size: var(--zh-f-card, 15px); font-weight: 600; color: var(--primary-text-color); min-width: 40px; text-align: center; cursor: pointer; }
          ${T} .stepper {
            width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
            background: color-mix(in srgb, var(--acc) 14%, transparent); color: var(--acc); cursor: pointer; transition: transform .12s;
          }
          ${T} .stepper:active { transform: scale(.85); }
          ${T} .stepper ha-icon { --mdc-icon-size: 16px; }
          ${T} .modes { display: flex; flex-wrap: wrap; gap: 8px; margin-top: var(--zh-gap, 12px); }
          ${T} .mode {
            display: flex; align-items: center; gap: 6px; padding: 4px 12px 4px 4px; min-height: 28px; border-radius: 999px;
            font-size: var(--zh-f-meta, 13px); font-weight: 500; color: var(--secondary-text-color);
            background: var(--secondary-background-color, rgba(127,127,127,.12));
            cursor: pointer; transition: background .25s, color .25s, transform .12s;
          }
          ${T} .mode:active { transform: scale(.95); }
          ${T} .mode .badge { --bc: var(--secondary-text-color); }
          ${T} .mode.on { color: var(--primary-text-color); background: color-mix(in srgb, var(--acc) 16%, var(--card-background-color)); }
          ${T} .mode.on .badge { --bc: var(--acc); }
        </style>
        <div class="row">
          <div class="icon-wrap" id="icon-wrap"><ha-icon id="icon"></ha-icon></div>
          <div class="info" id="info">
            <div class="name" id="name"></div>
            <div class="status" id="status"></div>
          </div>
        </div>
        <div class="stats" id="stats"></div>
        <div class="zones" id="zones"></div>
        <div class="modes" id="modes"></div>
      </ha-card>
    `;
    this.style.setProperty('--acc', this.config.color);
    this.querySelector('#icon-wrap').addEventListener('click', (e) => { e.stopPropagation(); this._moreInfo(this.config.door_entity); });
    this.querySelector('#info').addEventListener('click', () => this._moreInfo(this.config.door_entity || this.config.temperature_entity));
  }

  _moreInfo(entityId) {
    if (!entityId) return;
    this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId }, bubbles: true, composed: true }));
  }

  _stateOf(id) { return id && this._hass ? this._hass.states[id] : undefined; }

  _update() {
    const cfg = this.config;
    const door = this._stateOf(cfg.door_entity);
    const isOpen = door ? (door.state === 'on' || door.state === 'open') : false;
    this.querySelector('#name').textContent = cfg.name;
    this.querySelector('#icon').setAttribute('icon', isOpen ? 'mdi:fridge-alert-outline' : cfg.icon);
    this.querySelector('#icon-wrap').classList.toggle('alert', isOpen);
    const statusEl = this.querySelector('#status');
    statusEl.textContent = door ? (isOpen ? 'Tür offen' : 'Tür geschlossen') : 'Status unbekannt';
    statusEl.classList.toggle('alert', isOpen);
    this._renderStats();
    this._renderZones();
    this._renderModes();
  }

  // Temperatur/Luftfeuchte öffnen den gemeinsamen Verlauf (zuhause-ui), sonst more-info
  _openStat(items, idx) {
    if (window.ZH && window.ZH.openHistory) {
      window.ZH.openHistory(this._hass, {
        title: this.config.name,
        series: items.map((i) => ({ entity: i.entity, name: i.lbl, color: i.color, icon: i.icon, decimals: i.decimals })),
        active: idx,
      });
    } else {
      this._moreInfo(items[idx].entity);
    }
  }

  _renderStats() {
    const cfg = this.config;
    const wrap = this.querySelector('#stats');
    const items = [];
    const t = this._stateOf(cfg.temperature_entity);
    if (t && !isNaN(parseFloat(t.state))) {
      items.push({ icon: 'mdi:thermometer', val: parseFloat(t.state).toFixed(1).replace('.', ',') + ' ' + (t.attributes.unit_of_measurement || '°C'), lbl: 'Temperatur', entity: cfg.temperature_entity, color: 'var(--zh-warm, var(--deep-orange-color))', decimals: 1 });
    }
    const h = this._stateOf(cfg.humidity_entity);
    const hVal = h ? parseFloat(h.state) : NaN;
    if (h && !isNaN(hVal) && hVal > 0.5) {
      items.push({ icon: 'mdi:water-percent', val: hVal.toFixed(0) + ' %', lbl: 'Luftfeuchte', entity: cfg.humidity_entity, color: 'var(--zh-water, var(--cyan-color))', decimals: 0 });
    }
    wrap.innerHTML = '';
    wrap.style.display = items.length ? 'flex' : 'none';
    items.forEach((item, idx) => {
      const el = document.createElement('div');
      el.className = 'stat';
      el.innerHTML = `<span class="badge" style="--bc:${item.color}"><ha-icon icon="${item.icon}"></ha-icon></span><div><div class="val">${item.val}</div><div class="lbl">${item.lbl}</div></div>`;
      el.addEventListener('click', (e) => { e.stopPropagation(); this._openStat(items, idx); });
      wrap.appendChild(el);
    });
  }

  _renderZones() {
    const cfg = this.config;
    const wrap = this.querySelector('#zones');
    wrap.innerHTML = '';
    wrap.style.display = cfg.zones.length ? 'flex' : 'none';
    if (!cfg.zones.length) return;
    const [primary, ...secondary] = cfg.zones;
    const primaryEl = this._buildZone(primary, true);
    if (primaryEl) wrap.appendChild(primaryEl);
    if (secondary.length) {
      const row = document.createElement('div');
      row.className = 'zone-row';
      for (const zone of secondary) {
        const el = this._buildZone(zone, false);
        if (el) row.appendChild(el);
      }
      if (row.children.length) wrap.appendChild(row);
    }
  }

  _buildZone(zone, primary) {
    const s = this._stateOf(zone.entity);
    if (!s) return null;
    const step = parseFloat(s.attributes.step || 1);
    const min = s.attributes.min !== undefined ? parseFloat(s.attributes.min) : (primary ? 0 : -Infinity);
    const max = s.attributes.max !== undefined ? parseFloat(s.attributes.max) : (primary ? 100 : Infinity);
    const unit = s.attributes.unit_of_measurement || '°C';
    const value = parseFloat(s.state);
    const rangeFor = (v) => (isFinite(max) && isFinite(min) && max > min ? Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100)) : 0);
    const icon = zone.icon || 'mdi:thermometer';
    const ctrl = (cls) => `<div class="${cls}"><div class="stepper minus"><ha-icon icon="mdi:minus"></ha-icon></div><div class="${primary ? 'zp-val' : 'zval'}">${value.toFixed(0)}${unit}</div><div class="stepper plus"><ha-icon icon="mdi:plus"></ha-icon></div></div>`;

    const el = document.createElement('div');
    el.className = primary ? 'zone-primary' : 'zone';
    el.innerHTML = primary
      ? `<span class="badge"><ha-icon icon="${icon}"></ha-icon></span>
         <div class="zp-info"><div class="zp-name">${zone.name}</div><div class="zp-range"><div class="zp-range-fill" style="width:${rangeFor(value)}%;"></div></div></div>
         ${ctrl('zp-ctrl')}`
      : `<span class="badge"><ha-icon icon="${icon}"></ha-icon></span><div class="zname">${zone.name}</div>${ctrl('zctrl')}`;
    const valEl = el.querySelector(primary ? '.zp-val' : '.zval');
    const fillEl = el.querySelector('.zp-range-fill');
    const setVal = (delta) => {
      const next = Math.max(min, Math.min(max, parseFloat(s.state) + delta));
      valEl.textContent = next.toFixed(0) + unit;
      if (fillEl) fillEl.style.width = rangeFor(next) + '%';
      this._hass.callService('number', 'set_value', { entity_id: zone.entity, value: next });
    };
    el.querySelector('.minus').addEventListener('click', (e) => { e.stopPropagation(); setVal(-step); });
    el.querySelector('.plus').addEventListener('click', (e) => { e.stopPropagation(); setVal(step); });
    valEl.addEventListener('click', (e) => { e.stopPropagation(); this._moreInfo(zone.entity); });
    return el;
  }

  _renderModes() {
    const cfg = this.config;
    const wrap = this.querySelector('#modes');
    wrap.innerHTML = '';
    wrap.style.display = cfg.modes.length ? 'flex' : 'none';
    for (const mode of cfg.modes) {
      const s = this._stateOf(mode.entity);
      if (!s) continue;
      const el = document.createElement('div');
      el.className = 'mode' + (s.state === 'on' ? ' on' : '');
      el.innerHTML = `<span class="badge"><ha-icon icon="${mode.icon || 'mdi:toggle-switch-outline'}"></ha-icon></span><span>${mode.name}</span>`;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this._hass.callService('homeassistant', 'toggle', {}, { entity_id: mode.entity });
      });
      wrap.appendChild(el);
    }
  }
}

if (!customElements.get('fridge-status-card')) {
  customElements.define('fridge-status-card', FridgeStatusCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'fridge-status-card',
    name: 'Fridge Status Card',
    description: 'Status/Steuerung für Kühlschränke (Tür, Temperatur, Zonen, Modi)',
  });
}

}

/* ── geschirrspueler-card.js ── */
{
/* geschirrspueler-card – Status, Restzeit und Steuerung für den Siemens-Geschirrspüler (Home Connect) */
/* Getönt-flache Flächen; Rolle „Gerät“ = --zh-appliance (blau) */
const GSC_TINT = (c, p = 16) => `color-mix(in srgb, ${c} ${p}%, var(--card-background-color))`;
const GSC_FG = {
  acc: "var(--zh-appliance, var(--blue-color))",
  ok: "var(--zh-ok, var(--success-color))",
  hint: "var(--zh-hint, var(--warning-color))",
  err: "var(--zh-error, var(--error-color))",
  grau: "var(--zh-neutral, var(--secondary-text-color))",
};
const GSC_STATES = {
  inactive: { label: "Aus", icon: "mdi:power-off", fg: GSC_FG.grau },
  ready: { label: "Bereit", icon: "mdi:dishwasher", fg: GSC_FG.ok },
  delayedstart: { label: "Startet später", icon: "mdi:timer-sand", fg: GSC_FG.hint },
  run: { label: "Spült", icon: "mdi:dishwasher", fg: GSC_FG.acc },
  pause: { label: "Pausiert", icon: "mdi:pause", fg: GSC_FG.hint },
  actionrequired: { label: "Aktion nötig", icon: "mdi:hand-back-right", fg: GSC_FG.hint },
  finished: { label: "Fertig", icon: "mdi:check-circle", fg: GSC_FG.ok },
  error: { label: "Fehler", icon: "mdi:alert-circle", fg: GSC_FG.err },
  aborting: { label: "Bricht ab", icon: "mdi:stop-circle", fg: GSC_FG.err },
  unavailable: { label: "Nicht erreichbar", icon: "mdi:wifi-off", fg: GSC_FG.grau },
};
const GSC_PROGRAMS = {
  dishcare_dishwasher_program_eco_50: { name: "Eco 50°", short: "Eco", icon: "mdi:leaf" },
  dishcare_dishwasher_program_auto_2: { name: "Auto 45–65°", short: "Auto", icon: "mdi:auto-mode" },
  dishcare_dishwasher_program_intensiv_70: { name: "Intensiv 70°", short: "Intensiv", icon: "mdi:pot-steam" },
  dishcare_dishwasher_program_quick_65: { name: "Schnell 65°", short: "Schnell 65", icon: "mdi:clock-fast" },
  dishcare_dishwasher_program_quick_45: { name: "Schnell 45°", short: "Schnell 45", icon: "mdi:run-fast" },
  dishcare_dishwasher_program_machine_care: { name: "Maschinenpflege", short: "Pflege", icon: "mdi:spray-bottle" },
  dishcare_dishwasher_program_pre_rinse: { name: "Vorspülen", short: "Vorspülen", icon: "mdi:water-outline" },
};
const GSC_RUNNING = ["run", "pause", "delayedstart", "actionrequired", "aborting"];

class GeschirrspuelerCard extends HTMLElement {
  setConfig(config) {
    const p = config.prefix || "geschirrspuler";
    this._config = {
      state: `sensor.${p}_betriebszustand`,
      end: `sensor.${p}_programm_endzeit`,
      progress: `sensor.${p}_programm_fortschritt`,
      program: `select.${p}_aktives_programm`,
      selected: `select.${p}_ausgewahltes_programm`,
      door: `sensor.${p}_tur`,
      power: `switch.${p}_einschalter`,
      remote_start: `binary_sensor.${p}_fernstart`,
      stop: `button.${p}_programm_stoppen`,
      options: [
        { entity: `switch.${p}_vario_speed`, label: "Vario Speed", icon: "mdi:speedometer" },
        { entity: "switch.kuche_dishwasher_stille_auf_abruf", label: "Leise", icon: "mdi:volume-off" },
        { entity: `switch.${p}_hygiene`, label: "Hygiene", icon: "mdi:shield-check-outline" },
        { entity: `switch.${p}_halbe_beladung`, label: "Halbe Ladung", icon: "mdi:circle-half-full" },
        { entity: `switch.${p}_intensivzone`, label: "Intensivzone", icon: "mdi:fire" },
      ],
      warnings: [
        { entity: `sensor.${p}_salz_fast_leer`, text: "Salz fast leer" },
        { entity: `sensor.${p}_salzmangel`, text: "Salz nachfüllen" },
        { entity: `sensor.${p}_klarspuler_fast_leer`, text: "Klarspüler fast leer" },
        { entity: `sensor.${p}_fehlender_klarspuler`, text: "Klarspüler nachfüllen" },
        { entity: `sensor.${p}_intelligente_erinnerung_zur_filterreinigung`, text: "Filter reinigen" },
        { entity: `sensor.${p}_erinnerung_zur_maschinenpflege`, text: "Maschinenpflege fällig" },
      ],
      ...config,
    };
    this._armed = null;
    this._pick = null;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    clearInterval(this._tick);
    this._tick = setInterval(() => { this._sig = null; this._render(); }, 20000);
  }
  disconnectedCallback() { clearInterval(this._tick); clearTimeout(this._armTimer); }

  set hass(hass) {
    this._hass = hass;
    const c = this._config;
    const ids = [c.state, c.end, c.progress, c.program, c.selected, c.door, c.power, c.remote_start,
      ...c.options.map((o) => o.entity), ...c.warnings.map((w) => w.entity)];
    const sig = ids.map((i) => (hass.states[i] ? hass.states[i].state : "-")).join("|");
    if (sig === this._sig) return;
    this._sig = sig;
    this._render();
  }

  getCardSize() { return 6; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

  _s(id) { const s = this._hass.states[id]; return s ? s.state : undefined; }
  _ok(v) { return v !== undefined && v !== "unavailable" && v !== "unknown"; }
  _hm(d) { return d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }); }
  _dayWord(d) {
    const a = new Date(); a.setHours(0, 0, 0, 0);
    const b = new Date(d); b.setHours(0, 0, 0, 0);
    const diff = Math.round((b - a) / 86400000);
    return diff === 1 ? "morgen" : diff === -1 ? "gestern" : "";
  }

  _arm(key, fn) {
    if (this._armed === key) { this._armed = null; clearTimeout(this._armTimer); fn(); }
    else {
      this._armed = key; clearTimeout(this._armTimer);
      this._armTimer = setTimeout(() => { this._armed = null; this._sig = null; this._render(); }, 3500);
    }
    this._sig = null; this._render();
  }

  _render() {
    if (!this._hass || !this._config) return;
    const c = this._config;
    const h = this._hass;
    const stObj = h.states[c.state];
    let st = this._s(c.state);
    if (!this._ok(st)) st = "unavailable";
    const S = GSC_STATES[st] || { label: st, icon: "mdi:dishwasher", fg: GSC_FG.grau };
    const running = GSC_RUNNING.includes(st);

    const progRaw = this._s(c.program);
    const selRaw = this._s(c.selected);
    const prog = GSC_PROGRAMS[this._ok(progRaw) ? progRaw : selRaw];
    const progName = prog ? prog.name : "";

    const pct = Math.max(0, Math.min(100, parseFloat(this._s(c.progress)) || 0));
    const endRaw = this._s(c.end);
    const end = this._ok(endRaw) ? new Date(endRaw) : null;
    const now = new Date();
    const remMin = end && !isNaN(end) ? Math.max(0, Math.round((end - now) / 60000)) : null;

    // Ring + Mitte
    let big = "", small = "";
    if (st === "finished") { big = "✓"; small = "fertig"; }
    else if (running && remMin !== null) {
      big = remMin >= 60 ? `${Math.floor(remMin / 60)}:${String(remMin % 60).padStart(2, "0")}` : `${remMin}`;
      small = remMin >= 60 ? "Std. übrig" : "Min. übrig";
    } else if (running) { big = `${Math.round(pct)}`; small = "Prozent"; }
    const R = 54, C = 2 * Math.PI * R;
    const ringPct = st === "finished" ? 100 : running ? pct : 0;

    // Zeile unter dem Programm im Kopf – nur die Zeit, die gerade zählt
    let timeLine = "";
    if (running && end && st !== "aborting") {
      const dd = this._dayWord(end);
      timeLine = `Fertig ${dd ? dd + " " : ""}um ${this._hm(end)}`;
    } else if (st === "finished" && stObj) {
      const t = new Date(stObj.last_changed);
      const dd = this._dayWord(t);
      timeLine = `Seit ${dd ? dd + " " : ""}${this._hm(t)} Uhr`;
    }

    // Hinweise: [Symbol, Text, Art] – Art "warn" (Hinweis) oder "info" (Gerät)
    const door = this._s(c.door);
    const notes = c.warnings.filter((w) => this._s(w.entity) === "present").map((w) => ["mdi:alert-outline", w.text, "warn"]);
    if (st === "actionrequired") notes.unshift(["mdi:hand-back-right", "Der Geschirrspüler braucht dich – bitte am Gerät nachsehen", "warn"]);
    if (st === "error") notes.unshift(["mdi:alert-circle-outline", "Fehler am Gerät – Details in der Home-Connect-App", "warn"]);
    if (st === "finished") {
      notes.push(door === "open"
        ? ["mdi:weather-windy", "Tür ist offen – das Geschirr trocknet", "info"]
        : ["mdi:door-open", "Tür einen Spalt öffnen, damit das Geschirr trocknet", "info"]);
    }

    const opts = c.options.map((o) => ({ ...o, v: this._s(o.entity) })).filter((o) => this._ok(o.v));

    // Programmwahl (nur bereit)
    const canStart = st === "ready" && this._s(c.remote_start) === "on" && door !== "open";
    const pick = this._pick && GSC_PROGRAMS[this._pick] ? this._pick : (GSC_PROGRAMS[selRaw] ? selRaw : Object.keys(GSC_PROGRAMS)[0]);

    let actions = "";
    if (running && st !== "aborting") {
      actions = `<button class="btn stop${this._armed === "stop" ? " armed" : ""}" data-act="stop">
        <ha-icon icon="${this._armed === "stop" ? "mdi:gesture-tap" : "mdi:stop"}"></ha-icon>${this._armed === "stop" ? "Zum Abbrechen nochmal tippen" : "Programm abbrechen"}</button>`;
    } else if (st === "ready") {
      const chips = Object.entries(GSC_PROGRAMS).filter(([k]) => !k.endsWith("pre_rinse")).map(([k, p]) =>
        `<button class="pg${k === pick ? " on" : ""}" data-act="pick" data-p="${k}"><ha-icon icon="${p.icon}"></ha-icon><span>${p.short}</span></button>`).join("");
      actions = `<div class="h2">Programm</div><div class="pgs">${chips}</div>
        <button class="btn go${this._armed === "start" ? " armed" : ""}" data-act="start"${canStart ? "" : " disabled"}>
          <ha-icon icon="${this._armed === "start" ? "mdi:gesture-tap" : "mdi:play"}"></ha-icon>${this._armed === "start" ? "Zum Starten nochmal tippen" : `${GSC_PROGRAMS[pick].name} starten`}</button>
        ${canStart ? "" : `<div class="hint">${door === "open" ? "Tür schließen, dann starten." : "Fernstart am Gerät aktivieren, um von hier zu starten."}</div>`}`;
    } else if (st === "inactive") {
      actions = `<button class="btn go" data-act="power"><ha-icon icon="mdi:power"></ha-icon>Einschalten</button>`;
    }

    this.shadowRoot.innerHTML = `
      <style>
        ha-card { overflow: hidden; display: flex; flex-direction: column; }
        button { all: unset; cursor: pointer; box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
        button[disabled] { opacity: .4; cursor: default; }
        .hero { --fg: ${S.fg}; background: ${GSC_TINT(S.fg)}; color: var(--primary-text-color); padding: var(--zh-pad, 16px); display: flex; align-items: center; gap: 16px; }
        .ring { position: relative; width: 120px; height: 120px; flex: none; }
        .ring svg { transform: rotate(-90deg); }
        .ring .track { stroke: color-mix(in srgb, var(--fg) 25%, transparent); }
        .ring .bar { stroke: var(--fg); }
        .ring .mid { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; }
        .big { font-size: 32px; font-weight: 600; line-height: 1; letter-spacing: -.5px; }
        .small { font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); margin-top: 4px; }
        .ring .ic { --mdc-icon-size: 44px; color: var(--fg); }
        .info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
        .pill { align-self: flex-start; display: inline-flex; align-items: center; gap: 5px; font-size: var(--zh-f-label, 12px); font-weight: 600;
                background: color-mix(in srgb, var(--fg) 22%, transparent); padding: 4px 10px 4px 8px; border-radius: 12px; }
        .pill ha-icon { --mdc-icon-size: 15px; color: var(--fg); }
        .prog { font-size: var(--zh-f-title, 18px); font-weight: 600; line-height: 1.2; }
        .pct { font-size: var(--zh-f-meta, 13px); color: var(--secondary-text-color); }
        .body { padding: var(--zh-gap, 12px) var(--zh-pad, 16px) var(--zh-pad, 16px); display: flex; flex-direction: column; gap: var(--zh-gap, 12px); }
        .body:empty { display: none; }
        .time { font-size: var(--zh-f-body, 14px); font-weight: 600; }
        .note { display: flex; align-items: center; gap: 10px; font-size: var(--zh-f-body, 14px); font-weight: 500; padding: 12px 14px; border-radius: var(--zh-r-in, 12px); line-height: 1.3; color: var(--primary-text-color); }
        .note ha-icon { --mdc-icon-size: 20px; flex: none; }
        .note.warn { background: ${GSC_TINT(GSC_FG.hint)}; }
        .note.warn ha-icon { color: ${GSC_FG.hint}; }
        .note.info { background: ${GSC_TINT(GSC_FG.acc, 14)}; }
        .note.info ha-icon { color: ${GSC_FG.acc}; }
        .h2 { font-size: var(--zh-f-label, 12px); font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--secondary-text-color); margin-bottom: -4px; }
        .opts { display: flex; flex-wrap: wrap; gap: 8px; }
        .op { display: inline-flex; align-items: center; gap: 6px; min-height: 36px; padding: 0 12px; border-radius: 18px; font-size: var(--zh-f-meta, 13px); font-weight: 500;
              color: var(--secondary-text-color); background: var(--secondary-background-color, rgba(127,127,127,.12)); transition: background .2s; }
        .op ha-icon { --mdc-icon-size: 17px; }
        .op.on { color: var(--primary-text-color); background: ${GSC_TINT(GSC_FG.acc)}; }
        .op.on ha-icon { color: ${GSC_FG.acc}; }
        .pgs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
        .pg { border-radius: var(--zh-r-in, 12px); padding: 10px 4px; display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: var(--zh-f-label, 12px); font-weight: 500;
              color: var(--secondary-text-color); background: var(--secondary-background-color, rgba(127,127,127,.12)); }
        .pg ha-icon { --mdc-icon-size: 22px; }
        .pg.on { color: var(--primary-text-color); background: ${GSC_TINT(GSC_FG.acc)}; }
        .pg.on ha-icon { color: ${GSC_FG.acc}; }
        .btn { width: 100%; border-radius: var(--zh-r-in, 12px); padding: 14px 16px; display: flex; align-items: center; justify-content: center; gap: 10px;
               font-size: var(--zh-f-card, 15px); font-weight: 600; color: var(--primary-text-color); transition: transform .1s, filter .2s; }
        .btn:active { transform: scale(.98); }
        .btn ha-icon { --mdc-icon-size: 22px; color: var(--btn-fg); }
        .btn.go { background: ${GSC_TINT(GSC_FG.acc)}; --btn-fg: ${GSC_FG.acc}; }
        .btn.stop { background: ${GSC_TINT(GSC_FG.err)}; --btn-fg: ${GSC_FG.err}; }
        .btn.armed { filter: brightness(1.15); animation: armed 1s ease-in-out infinite; }
        @keyframes armed { 0%,100% { transform: scale(1); } 50% { transform: scale(1.02); } }
        .hint { font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); text-align: center; margin-top: -4px; }
      </style>
      <ha-card>
        <div class="hero">
          <div class="ring">
            <svg width="120" height="120" viewBox="0 0 128 128">
              <circle class="track" cx="64" cy="64" r="${R}" fill="none" stroke-width="10"/>
              <circle class="bar" cx="64" cy="64" r="${R}" fill="none" stroke-width="10" stroke-linecap="round"
                stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - ringPct / 100)}" style="transition: stroke-dashoffset .6s"/>
            </svg>
            <div class="mid">${big ? `<div class="big">${big}</div><div class="small">${small}</div>` : `<ha-icon class="ic" icon="${S.icon}"></ha-icon>`}</div>
          </div>
          <div class="info">
            <div class="pill"><ha-icon icon="${S.icon}"></ha-icon>${S.label}</div>
            <div class="prog">${running || st === "finished" ? (progName || "Geschirrspüler") : "Geschirrspüler"}</div>
            ${timeLine ? `<div class="time">${timeLine}</div>` : ""}
            ${st === "run" || st === "pause" ? `<div class="pct">${Math.round(pct)} % geschafft</div>` : ""}
          </div>
        </div>
        <div class="body">${notes.map(([i, t, k]) => `<div class="note ${k}"><ha-icon icon="${i}"></ha-icon><span>${t}</span></div>`).join("")}${opts.length ? `<div class="h2">Optionen</div><div class="opts">${opts.map((o) =>
            `<button class="op${o.v === "on" ? " on" : ""}" data-act="opt" data-e="${o.entity}"><ha-icon icon="${o.icon}"></ha-icon>${o.label}</button>`).join("")}</div>` : ""}${actions}</div>
      </ha-card>`;

    this.shadowRoot.querySelectorAll("[data-act]").forEach((el) => el.addEventListener("click", () => this._click(el)));
  }

  _click(el) {
    if (el.disabled) return;
    const c = this._config;
    const h = this._hass;
    const act = el.dataset.act;
    if (act === "opt") h.callService("switch", "toggle", { entity_id: el.dataset.e });
    else if (act === "pick") {
      this._pick = el.dataset.p; this._armed = null;
      h.callService("select", "select_option", { entity_id: c.selected, option: this._pick });
      this._sig = null; this._render();
    } else if (act === "start") {
      const p = this._pick || this._s(c.selected);
      this._arm("start", () => h.callService("select", "select_option", { entity_id: c.program, option: p }));
    } else if (act === "stop") {
      this._arm("stop", () => h.callService("button", "press", { entity_id: c.stop }));
    } else if (act === "power") {
      h.callService("switch", "turn_on", { entity_id: c.power });
    }
  }

  static getStubConfig() { return {}; }
}

if (!customElements.get("geschirrspueler-card")) {
  customElements.define("geschirrspueler-card", GeschirrspuelerCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "geschirrspueler-card", name: "Geschirrspüler", description: "Restzeit, Programm, Optionen und Start/Stopp für den Home-Connect-Geschirrspüler" });
}

}

/* ── koch-timer-card.js ── */
{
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

}

/* ── musik-card.js ── */
{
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

}

/* ── raum-licht-card.js ── */
{
/* raum-licht-card – Raumlicht mit Raumszenen, Lampen und Reglern direkt auf der Karte */
/* Flach & getönt: Licht = Amber (wie der HA-Lichtzustand); Farbverläufe nur dort, wo sie Licht darstellen (Weißton, Farbe) */
const RLC_TINT = (c, p = 16) => `color-mix(in srgb, ${c} ${p}%, var(--card-background-color))`;
const RLC_LIGHT = "var(--zh-light, var(--amber-color, #ffc107))";
const RLC_GRAD = {
  ct: "linear-gradient(90deg, #ff9329 0%, #ffc58f 22%, #ffe4c4 40%, #fff6ec 58%, #f4f8ff 78%, #d4e6ff 100%)",
  hue: "linear-gradient(90deg, #ff0000 0%, #ffff00 17%, #00ff00 33%, #00ffff 50%, #0000ff 67%, #ff00ff 83%, #ff0000 100%)",
};
const RLC_COLOR_MODES = ["hs", "xy", "rgb", "rgbw", "rgbww"];
const RLC_ON = "#ffb300"; /* Darstellung einer eingeschalteten Lampe ohne eigene Farbe */

/* relative Helligkeit 0..1 aus "#rrggbb", "var(--x)" oder [r,g,b] */
function rlcLum(c) {
  let r, g, b;
  if (Array.isArray(c)) [r, g, b] = c;
  else {
    const hex = window.ZH && window.ZH.resolveHex ? window.ZH.resolveHex(c, "#808080") : String(c);
    const h = hex.replace("#", "");
    if (h.length !== 6) return 0.5;
    [r, g, b] = [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16));
  }
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/* Liegt eine xy-Farbe nahe am Weißbereich (Planck-Kurve)? Dann Kelvin, sonst null */
function rlcWhiteK(xy) {
  if (!xy) return null;
  const [x, y] = xy;
  const n = (x - 0.332) / (0.1858 - y);
  let T = 449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33;
  if (!isFinite(T)) return null;
  T = Math.min(10000, Math.max(1700, T));
  const lx = T <= 4000
    ? -0.2661239e9 / T ** 3 - 0.2343589e6 / T ** 2 + 0.8776956e3 / T + 0.17991
    : -3.0258469e9 / T ** 3 + 2.1070379e6 / T ** 2 + 0.2226347e3 / T + 0.24039;
  const ly = T <= 2222
    ? -1.1063814 * lx ** 3 - 1.3481102 * lx ** 2 + 2.18555832 * lx - 0.20219683
    : T <= 4000
      ? -0.9549476 * lx ** 3 - 1.37418593 * lx ** 2 + 2.09137015 * lx - 0.16748867
      : 3.081758 * lx ** 3 - 5.8733867 * lx ** 2 + 3.75112997 * lx - 0.37001483;
  return Math.hypot(x - lx, y - ly) < 0.015 ? Math.round(T / 50) * 50 : null;
}

/* Weißton in Worten */
function rlcWhiteWord(k) {
  if (k < 3300) return "Warmweiß";
  if (k <= 4500) return "Neutralweiß";
  return "Kaltweiß";
}

/* Mehrzonen-Lampen & Effekte: Hilfen */
/* Piktogramm: bis zu vier Zonenfarben als Balken (leer = Zone aus) */
function rlcPic(cols) {
  const bars = cols.slice(0, 3);
  while (bars.length < 3) bars.push("");
  return `<span class="pic">${bars.map((c) => `<i style="${c ? `background:${c}` : ""}"${c ? "" : ` class="o"`}></i>`).join("")}${cols.length > 3 ? `<b style="${cols[3] ? `background:${cols[3]}` : ""}"${cols[3] ? "" : ` class="o"`}></b>` : ""}</span>`;
}
const RLC_FX_OFF = ["none", "off", "solid", "keiner", "kein effekt"];

function rlcCss() {
  return `
        ha-card { padding: var(--zh-pad, 16px); display: flex; flex-direction: column; gap: var(--zh-gap, 12px); }
        button { all: unset; cursor: pointer; box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
        button[disabled] { opacity: .4; cursor: default; }
        .head { display: flex; align-items: center; gap: 12px; }
        .hi { width: var(--zh-touch, 40px); height: var(--zh-touch, 40px); border-radius: 50%; display: grid; place-items: center; flex: none; color: ${RLC_LIGHT}; background: ${RLC_TINT(RLC_LIGHT, 20)}; }
        .hi.off { color: var(--secondary-text-color); background: rgba(127,127,127,.15); }
        .hi ha-icon { --mdc-icon-size: 22px; }
        .ht { flex: 1; min-width: 0; }
        .t1 { font-weight: 600; font-size: var(--zh-f-card, 15px); color: var(--primary-text-color); }
        .t2 { font-size: var(--zh-f-meta, 13px); color: var(--secondary-text-color); margin-top: 2px; }
        .h3 { font-size: var(--zh-f-label, 12px); font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--secondary-text-color); margin: 2px 0 -4px; }
        .scenes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
        .sc { position: relative; border-radius: var(--zh-r-in, 12px); padding: 10px 4px 9px; display: flex; flex-direction: column; align-items: center; gap: 6px;
              background: var(--secondary-background-color, rgba(127,127,127,.12)); color: var(--primary-text-color); font-size: var(--zh-f-label, 12px); font-weight: 500;
              transition: transform .1s, background .25s; }
        .sc:active { transform: scale(.96); }
        .si { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: var(--c); color: #fff; }
        .si ha-icon { --mdc-icon-size: 20px; }
        .sn { text-align: center; line-height: 1.15; }
        .sc.on { background: ${RLC_TINT("var(--c)", 24)}; color: var(--primary-text-color); }
        .sc.dk:not(.on) .si { box-shadow: 0 0 0 1.5px rgba(255,255,255,.35); }
        .ck { position: absolute; top: 4px; right: 4px; --mdc-icon-size: 16px; color: var(--primary-text-color); }
        .scenes.small .sc { padding: 8px 4px 7px; gap: 4px; font-size: 11.5px; }
        .scenes.small .si { width: 30px; height: 30px; }
        .scenes.small .si ha-icon { --mdc-icon-size: 17px; }
        .sec { border-radius: var(--zh-r-in, 12px); border: 1px solid var(--divider-color, rgba(127,127,127,.25)); padding: 12px; display: flex; flex-direction: column; gap: 10px; transition: border-color .3s; }
        .sec.lit { border-color: color-mix(in srgb, ${RLC_LIGHT} 45%, transparent); }
        .sec.single { border: none; padding: 0; }
        .row { display: flex; align-items: center; gap: 12px; }
        .bulb { width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; flex: none; color: var(--secondary-text-color); background: rgba(127,127,127,.15); transition: all .3s; }
        .bulb.on { color: #fff; background: var(--bc, ${RLC_ON}); box-shadow: 0 0 14px color-mix(in srgb, var(--bc, ${RLC_ON}) 60%, transparent); }
        .bulb.on ha-icon { filter: drop-shadow(0 0 2px rgba(0,0,0,.45)); }
        .bulb ha-icon { --mdc-icon-size: 22px; }
        .bulb.on.lt { color: #4a3413; }
        .bulb.on.lt ha-icon { filter: none; }
        .fold { display: flex; align-items: center; gap: 6px; font-size: var(--zh-f-label, 12px); font-weight: 600; text-transform: uppercase; letter-spacing: .04em;
                color: var(--secondary-text-color); padding: 4px 0; margin-bottom: -4px; }
        .fold .fa { text-transform: none; letter-spacing: 0; font-weight: 500; color: var(--primary-text-color); }
        .fold ha-icon { --mdc-icon-size: 18px; margin-left: auto; }
        .txt { flex: 1; min-width: 0; cursor: pointer; }
        .n { font-weight: 600; font-size: var(--zh-f-card, 15px); color: var(--primary-text-color); }
        .s { font-size: var(--zh-f-meta, 13px); color: var(--secondary-text-color); margin-top: 2px; }
        .sw { width: 46px; height: 28px; border-radius: 14px; background: rgba(127,127,127,.3); position: relative; flex: none; transition: background .25s; }
        .sw span { position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.35); transition: left .25s; }
        .sw.on { background: ${RLC_LIGHT}; }
        .sw.on span { left: 21px; }
        .sw.small { width: 38px; height: 24px; }
        .sw.small span { width: 18px; height: 18px; }
        .sw.small.on span { left: 17px; }
        .sl { position: relative; height: 42px; border-radius: var(--zh-r-in, 12px); overflow: hidden; background: rgba(127,127,127,.16); touch-action: pan-y;
              cursor: pointer; user-select: none; -webkit-user-select: none; transition: opacity .25s; }
        .sl.small { height: 30px; border-radius: 9px; }
        .sl.off { opacity: .55; }
        .sl .fill { position: absolute; top: 0; bottom: 0; left: 0; background: ${RLC_TINT(RLC_LIGHT, 55)}; }
        .sl .lab { position: absolute; inset: 0; display: flex; align-items: center; gap: 6px; padding: 0 12px; font-size: var(--zh-f-meta, 13px); font-weight: 600;
                   color: var(--primary-text-color); pointer-events: none; }
        .sl .lab ha-icon { --mdc-icon-size: 18px; }
        .sl.small .lab { font-size: var(--zh-f-label, 12px); }
        .sl.small .lab ha-icon { --mdc-icon-size: 15px; }
        .sl .lab.dark { color: #4a3413; }
        .sl .lab.light { color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.6); }
        .thumb { position: absolute; top: 5px; bottom: 5px; width: 8px; margin-left: -4px; border-radius: 4px; background: #fff;
                 box-shadow: 0 0 0 2px rgba(0,0,0,.35), 0 1px 4px rgba(0,0,0,.4); pointer-events: none; z-index: 1; }
        .tabs { display: inline-flex; align-self: flex-start; gap: 3px; padding: 3px; border-radius: 10px; background: var(--secondary-background-color, rgba(127,127,127,.12)); margin-bottom: -4px; }
        .tb { padding: 4px 12px; border-radius: 8px; font-size: var(--zh-f-label, 12px); font-weight: 500; color: var(--secondary-text-color); }
        .tb.on { color: var(--primary-text-color); background: ${RLC_TINT(RLC_LIGHT, 26)}; }
        .mem { display: flex; flex-direction: column; gap: 6px; }
        .mrow { display: flex; align-items: center; gap: 10px; font-size: var(--zh-f-body, 14px); color: var(--primary-text-color); }
        .mdot { width: 16px; height: 16px; border-radius: 50%; background: rgba(127,127,127,.35); flex: none; }
        .mn { flex: 1; min-width: 0; cursor: pointer; }
        .mv { font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); }
      
        .pic { position: relative; display: block; width: 22px; height: 22px; flex: none; }
        .pic i { position: absolute; left: 2px; right: 2px; height: 4px; border-radius: 2px; background: rgba(127,127,127,.3); }
        .pic i:nth-child(1) { top: 2px; } .pic i:nth-child(2) { top: 8px; } .pic i:nth-child(3) { top: 14px; }
        .pic b { position: absolute; left: 50%; bottom: 0; width: 6px; height: 6px; margin-left: -3px; border-radius: 50%; background: rgba(127,127,127,.3); }
        .pic .o { background: rgba(127,127,127,.3); }
        .mn.two { display: flex; flex-direction: column; gap: 1px; line-height: 1.2; }
        .mn.two .mv { font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); }
        .tune { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; flex: none; color: var(--secondary-text-color); background: var(--secondary-background-color, rgba(127,127,127,.12)); }
        .tune ha-icon { --mdc-icon-size: 18px; }
        .tune:active { transform: scale(.94); }
        .fine { display: flex; align-items: center; gap: 8px; align-self: flex-start; padding: 6px 12px 6px 10px; border-radius: 999px; font-size: var(--zh-f-label, 12px); font-weight: 600; color: var(--primary-text-color); background: var(--secondary-background-color, rgba(127,127,127,.12)); }
        .fine ha-icon { --mdc-icon-size: 18px; color: var(--secondary-text-color); }
      `;
}

class RaumLichtCard extends HTMLElement {
  setConfig(config) {
    if (!Array.isArray(config.sections) || !config.sections.length) throw new Error("sections fehlt");
    this._config = { title: "Licht", scenes: [], transition: 1.5, lamps_collapsed_from: 3, ...config };
    this._tabs = {};
    this._open = {};
    this._lampsOpen = {};
    this._pending = {};
    this._drag = null;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
  }

  set hass(hass) {
    this._hass = hass;
    if (this._drag) return;
    const sig = this._ids().map((id) => {
      const s = hass.states[id];
      return s ? `${s.state}${s.last_updated}` : "-";
    }).join("|");
    if (sig === this._sig) return;
    this._sig = sig;
    this._render();
    if (this._sheet && this._sheet.isConnected) this._sheet.refresh();
  }

  getCardSize() { return 8; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

  _ids() {
    const c = this._config;
    const ids = [];
    const addScene = (s) => {
      ids.push(s.entity);
      const st = this._hass && this._hass.states[s.entity];
      if (st && Array.isArray(st.attributes.entity_id)) ids.push(...st.attributes.entity_id);
    };
    c.scenes.forEach(addScene);
    c.sections.forEach((sec) => {
      ids.push(sec.entity);
      (sec.lights || []).forEach((l) => { const m = this._mem(l); ids.push(m.entity, ...this._zoneIds(m)); });
      ids.push(...this._zoneIds(sec));
      (sec.scenes || []).forEach(addScene);
    });
    return [...new Set(ids)];
  }

  /* Mitglied: String oder { entity, name, icon, zones: [id | { entity, name }], tune } */
  _mem(l) { return typeof l === "string" ? { entity: l } : l; }
  _zones(m) { return (m.zones || []).map((z) => (typeof z === "string" ? { entity: z } : z)); }
  _zoneIds(m) { return this._zones(m).map((z) => z.entity); }
  _fxList(id) { const s = this._hass && this._hass.states[id]; return s && Array.isArray(s.attributes.effect_list) ? s.attributes.effect_list : []; }
  _tunable(m) { return !!(this._zoneIds(m).length || this._fxList(m.entity).length || m.tune); }
  _fxName(id) {
    const s = this._hass.states[id];
    const e = s && s.state === "on" && s.attributes.effect;
    return e && !RLC_FX_OFF.includes(String(e).toLowerCase()) ? e : "";
  }
  _openSheet(spec) {
    document.querySelectorAll("zh-light-sheet").forEach((s) => s.remove());
    const el = document.createElement("zh-light-sheet");
    document.body.appendChild(el);
    this._sheet = el;
    el.open(this, spec);
  }

  _pend(key) {
    const p = this._pending[key];
    return p && Date.now() - p.t < 2500 ? p.v : undefined;
  }

  _info(id) {
    const s = this._hass.states[id];
    if (!s || s.state === "unavailable" || s.state === "unknown") return { id, ok: false, on: false, name: s ? s.attributes.friendly_name : id };
    const a = s.attributes;
    if (!id.startsWith("light.")) {
      /* Schalter/Mock (z. B. input_boolean): nur an/aus */
      const on = s.state === "on";
      return { id, ok: true, on, name: a.friendly_name, ct: false, color: false, dim: false, bri: 0, k: null, hue: null, sat: null,
        kMin: 2000, kMax: 6500, col: on ? RLC_ON : "", lum: rlcLum(RLC_ON), inColor: false, approx: false };
    }
    const modes = a.supported_color_modes || [];
    const ct = modes.includes("color_temp");
    const color = modes.some((m) => RLC_COLOR_MODES.includes(m));
    const dim = ct || color || modes.includes("brightness") || modes.includes("white");
    const on = s.state === "on";
    let bri = on && a.brightness != null ? Math.max(1, Math.round(a.brightness / 2.55)) : 0;
    let k = a.color_temp_kelvin || null;
    let hue = a.hs_color ? a.hs_color[0] : null;
    const sat = a.hs_color ? a.hs_color[1] : null;
    const pb = this._pend(`${id}:bri`); if (pb !== undefined) bri = pb;
    const pk = this._pend(`${id}:ct`); if (pk !== undefined) k = pk;
    const ph = this._pend(`${id}:hue`); if (ph !== undefined) hue = ph;
    const kMin = Math.max(2000, a.min_color_temp_kelvin || 2000);
    const kMax = Math.min(6500, a.max_color_temp_kelvin || 6500);
    let col = "";
    let lum = 0.5;
    if (on && a.rgb_color) { col = `rgb(${a.rgb_color.join(",")})`; lum = rlcLum(a.rgb_color); }
    else if (on) { col = RLC_ON; lum = rlcLum(col); }
    let inColor = on && RLC_COLOR_MODES.includes(a.color_mode);
    let approx = false;
    if (inColor && ct) {
      const wk = rlcWhiteK(a.xy_color);
      if (wk) { inColor = false; approx = true; if (pk === undefined) k = Math.min(kMax, Math.max(kMin, wk)); }
    }
    if (ph !== undefined) { inColor = true; approx = false; }
    if (pk !== undefined) { inColor = false; approx = false; }
    return { id, ok: true, on, name: a.friendly_name, ct, color, dim, bri, k, hue, sat, kMin, kMax, col, lum, inColor, approx };
  }

  _sub(i) {
    if (!i.ok) return "Nicht erreichbar";
    if (!i.on) return "Aus";
    const parts = [];
    if (i.dim) parts.push(`${i.bri} %`);
    if (i.inColor) parts.push("Farbe");
    else if (i.k) parts.push(rlcWhiteWord(i.k));
    return parts.join(" · ") || "An";
  }

  _activeScene(list) {
    let best = null;
    let bt = 0;
    list.forEach((s) => {
      const st = this._hass.states[s.entity];
      if (!st) return;
      const t = Date.parse(st.state);
      if (!isNaN(t) && t > bt) { bt = t; best = st; }
    });
    if (!best) return null;
    const ents = best.attributes.entity_id || [];
    const ok = ents.every((id) => {
      const l = this._hass.states[id];
      return !l || Date.parse(l.last_updated) <= bt + 20000;
    });
    return ok ? best.entity_id : null;
  }

  _sceneGrid(list, small) {
    if (!list || !list.length) return "";
    const active = this._activeScene(list);
    return `<div class="scenes${small ? " small" : ""}">${list.map((s) => {
      const st = this._hass.states[s.entity];
      const on = active === s.entity;
      const c = s.color || RLC_LIGHT;
      const icon = s.icon || (st && st.attributes.icon) || "mdi:palette";
      const name = s.name || (st && st.attributes.friendly_name) || s.entity;
      const dk = rlcLum(c) < 0.32 ? " dk" : "";
      return `<button class="sc${on ? " on" : ""}${dk}" data-act="scene" data-e="${s.entity}" style="--c:${c}">
        <span class="si"><ha-icon icon="${icon}"></ha-icon></span><span class="sn">${name}</span>
        ${on ? `<ha-icon class="ck" icon="mdi:check-circle"></ha-icon>` : ""}</button>`;
    }).join("")}</div>`;
  }

  _slider(kind, i, small) {
    if (kind === "bri") {
      const v = i.on ? i.bri : 0;
      return `<div class="sl bri${small ? " small" : ""}${i.on ? "" : " off"}" data-kind="bri" data-e="${i.id}" data-min="1" data-max="100">
        <div class="fill" style="width:${v}%"></div>
        <div class="lab"><ha-icon icon="mdi:brightness-6"></ha-icon><span class="val">${i.on ? `${v} %` : "Helligkeit"}</span></div></div>`;
    }
    if (kind === "ct") {
      const k = i.k || Math.round((i.kMin + i.kMax) / 2);
      const pos = Math.min(98, Math.max(2, ((k - i.kMin) / (i.kMax - i.kMin)) * 100));
      const show = i.on && !i.inColor && i.k;
      return `<div class="sl grad ct${i.on ? "" : " off"}" data-kind="ct" data-e="${i.id}" data-min="${i.kMin}" data-max="${i.kMax}" style="background:${RLC_GRAD.ct}">
        <div class="thumb" style="left:${pos}%${show ? "" : ";opacity:.35"}"></div><div class="lab dark"><ha-icon icon="mdi:thermometer"></ha-icon></div>
        <span class="val" hidden></span></div>`;
    }
    if (kind === "sat") {
      const hh = i.hue != null ? i.hue : 30;
      const sv = i.sat != null ? i.sat : 85;
      return `<div class="sl grad sat${small ? " small" : ""}${i.on ? "" : " off"}" data-kind="sat" data-e="${i.id}" data-min="0" data-max="100" data-hue="${Math.round(hh)}" style="background:linear-gradient(90deg,#fff,hsl(${Math.round(hh)} 100% 50%))">
        <div class="thumb" style="left:${Math.min(98, Math.max(2, sv))}%${i.on && i.inColor ? "" : ";opacity:.35"}"></div><span class="val" hidden></span></div>`;
    }
    const h = i.hue != null ? i.hue : 30;
    const pos = Math.min(98, Math.max(2, (h / 360) * 100));
    const show = i.on && i.inColor;
    return `<div class="sl grad hue${i.on ? "" : " off"}" data-kind="hue" data-e="${i.id}" data-min="0" data-max="360" data-sat="${i.sat && i.sat > 20 ? i.sat : 85}" style="background:${RLC_GRAD.hue}">
      <div class="thumb" style="left:${pos}%${show ? "" : ";opacity:.35"}"></div><div class="lab light"><ha-icon icon="mdi:palette"></ha-icon></div><span class="val" hidden></span></div>`;
  }

  /* single: der Raum hat nur diese eine Lampe – der Schalter steckt schon im Kartenkopf */
  _section(sec, idx, single) {
    const i = this._info(sec.entity);
    const icon = sec.icon || "mdi:lightbulb";
    const title = sec.title || i.name;
    const bc = i.col || "";
    let body = "";
    if (i.ok) {
      if (i.dim) body += this._slider("bri", i);
      if (!i.on) {
        /* aus: nur Helligkeit – Ziehen schaltet ein */
      } else if (i.ct && i.color) {
        const tab = this._tabs[idx] || (i.inColor ? "color" : "ct");
        body += `<div class="tabs"><button class="tb${tab === "ct" ? " on" : ""}" data-act="tab" data-i="${idx}" data-t="ct">Weiß</button><button class="tb${tab === "color" ? " on" : ""}" data-act="tab" data-i="${idx}" data-t="color">Farbe</button></div>`;
        body += this._slider(tab === "ct" ? "ct" : "hue", i);
      } else if (i.ct) body += this._slider("ct", i);
      else if (i.color) body += this._slider("hue", i);
      const members = (sec.lights || []).map((l) => this._mem(l));
      if (members.length > 1) {
        const foldable = members.length >= this._config.lamps_collapsed_from;
        const open = !foldable || !!this._lampsOpen[idx];
        const onCount = members.filter((m) => this._info(m.entity).on).length;
        body += foldable
          ? `<button class="fold" data-act="lamps" data-i="${idx}"><span>Lampen</span><span class="fa">· ${onCount} von ${members.length} an</span><ha-icon icon="${open ? "mdi:chevron-up" : "mdi:chevron-down"}"></ha-icon></button>`
          : `<div class="h3">Lampen</div>`;
        if (open) {
          body += members.map((m, mx) => {
            const mi = this._info(m.entity);
            const zs = this._zones(m).map((z) => this._info(z.entity));
            const fx = this._fxName(m.entity);
            const tune = this._tunable(m);
            const dot = zs.length
              ? rlcPic(zs.map((z) => (z.on ? z.col : "")))
              : `<button class="mdot" data-act="toggle" data-e="${m.entity}" style="${mi.col ? `background:${mi.col}` : ""}"></button>`;
            const sub = !mi.ok ? "Nicht erreichbar" : !mi.on ? "Aus" : zs.length ? `${mi.bri} % · ${zs.filter((z) => z.on).length} von ${zs.length} Zonen` : this._sub(mi) + (fx ? ` · ${fx}` : "");
            return `<div class="mem">
              <div class="mrow">${dot}
              ${tune ? `<span class="mn two" data-act="more" data-e="${m.entity}"><span>${m.name || mi.name}</span><span class="mv">${sub}</span></span>` : `<span class="mn" data-act="more" data-e="${m.entity}">${m.name || mi.name}</span><span class="mv">${sub}</span>`}
              ${tune && mi.ok ? `<button class="tune" data-act="sheet" data-i="${idx}" data-m="${mx}" aria-label="Feinabstimmung"><ha-icon icon="mdi:tune-variant"></ha-icon></button>` : ""}
              <button class="sw small${mi.on ? " on" : ""}" data-act="toggle" data-e="${m.entity}"${mi.ok ? "" : " disabled"}><span></span></button></div>
              ${mi.ok && mi.dim && !(zs.length && tune) ? this._slider("bri", mi, true) : ""}</div>`;
          }).join("");
        }
      }
      if (sec.scenes && sec.scenes.length) {
        const open = this._open[idx] !== undefined ? this._open[idx] : sec.scenes_collapsed === false;
        const act = this._activeScene(sec.scenes);
        const actS = act && sec.scenes.find((s) => s.entity === act);
        const actName = actS ? (actS.name || (this._hass.states[act] && this._hass.states[act].attributes.friendly_name)) : "";
        body += `<button class="fold" data-act="fold" data-i="${idx}"><span>${sec.scenes_title || "Szenen"}</span>
          ${!open && actName ? `<span class="fa">· ${actName}</span>` : ""}<ha-icon icon="${open ? "mdi:chevron-up" : "mdi:chevron-down"}"></ha-icon></button>`;
        if (open) body += this._sceneGrid(sec.scenes, true);
      }
    }
    if (single && i.ok && this._tunable(sec)) body += `<button class="fine" data-act="sheet" data-i="${idx}" data-m="-1"><ha-icon icon="mdi:tune-variant"></ha-icon>Feinabstimmung</button>`;
    if (single) return body ? `<div class="sec single">${body}</div>` : "";
    return `<div class="sec${i.on ? " lit" : ""}">
      <div class="row">
        <button class="bulb${i.on ? " on" : ""}${i.on && i.lum > 0.62 ? " lt" : ""}" data-act="toggle" data-e="${sec.entity}" style="${bc ? `--bc:${bc}` : ""}"${i.ok ? "" : " disabled"}><ha-icon icon="${icon}"></ha-icon></button>
        <div class="txt" data-act="more" data-e="${sec.entity}"><div class="n">${title}</div><div class="s">${this._sub(i)}</div></div>
        ${i.ok && this._tunable(sec) ? `<button class="tune" data-act="sheet" data-i="${idx}" data-m="-1" aria-label="Feinabstimmung"><ha-icon icon="mdi:tune-variant"></ha-icon></button>` : ""}<button class="sw${i.on ? " on" : ""}" data-act="toggle" data-e="${sec.entity}"${i.ok ? "" : " disabled"}><span></span></button>
      </div>${body}</div>`;
  }

  _render() {
    if (!this._hass || !this._config) return;
    const c = this._config;
    const infos = c.sections.map((s) => this._info(s.entity));
    const onCount = infos.filter((i) => i.on).length;
    const anyOn = onCount > 0;
    const single = c.sections.length === 1;

    this.shadowRoot.innerHTML = `
      <style>${rlcCss()}</style>
      <ha-card>
        <div class="head">
          <div class="hi${anyOn ? "" : " off"}"><ha-icon icon="${anyOn ? "mdi:lightbulb-group" : "mdi:lightbulb-group-off-outline"}"></ha-icon></div>
          <div class="ht"><div class="t1">${c.title}</div><div class="t2">${single ? this._sub(infos[0]) : anyOn ? `${onCount} von ${infos.length} an` : "Alles aus"}</div></div>
          <button class="sw${anyOn ? " on" : ""}" data-act="all"><span></span></button>
        </div>
        ${c.scenes.length ? `<div class="h3">${c.scenes_title || "Raumszenen"}</div>${this._sceneGrid(c.scenes, false)}` : ""}
        ${c.sections.map((s, idx) => this._section(s, idx, single)).join("")}
      </ha-card>`;

    this.shadowRoot.querySelectorAll("[data-act]").forEach((el) => el.addEventListener("click", (ev) => { ev.stopPropagation(); this._click(el); }));
    this.shadowRoot.querySelectorAll(".sl").forEach((el) => this._bindSlider(el));
  }

  _haptic() { this.dispatchEvent(new CustomEvent("haptic", { detail: "light", bubbles: true, composed: true })); }

  _click(el) {
    if (el.disabled) return;
    const h = this._hass;
    const c = this._config;
    const act = el.dataset.act;
    const e = el.dataset.e;
    if (act === "toggle") { this._haptic(); h.callService("homeassistant", "toggle", { entity_id: e }); }
    else if (act === "all") {
      this._haptic();
      const ents = c.sections.map((s) => s.entity);
      const anyOn = ents.some((id) => h.states[id] && h.states[id].state === "on");
      h.callService("homeassistant", anyOn ? "turn_off" : "turn_on", { entity_id: ents });
    } else if (act === "scene") {
      this._haptic();
      h.callService("scene", "turn_on", { entity_id: e, transition: c.transition });
    } else if (act === "sheet") {
      const sec = c.sections[el.dataset.i];
      const mx = Number(el.dataset.m);
      const m = mx < 0 ? { entity: sec.entity, name: sec.title, icon: sec.icon, zones: sec.zones } : this._mem(sec.lights[mx]);
      this._openSheet({ ...m, name: m.name || (this._hass.states[m.entity] || { attributes: {} }).attributes.friendly_name || m.entity });
    } else if (act === "more") {
      this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: e } }));
    } else if (act === "fold") {
      const i = el.dataset.i;
      const sec = c.sections[i];
      const cur = this._open[i] !== undefined ? this._open[i] : sec.scenes_collapsed === false;
      this._open[i] = !cur;
      this._render();
    } else if (act === "lamps") {
      const i = el.dataset.i;
      this._lampsOpen[i] = !this._lampsOpen[i];
      this._render();
    } else if (act === "tab") {
      this._tabs[el.dataset.i] = el.dataset.t;
      this._render();
    }
  }

  _bindSlider(el) {
    const kind = el.dataset.kind;
    const e = el.dataset.e;
    const min = Number(el.dataset.min);
    const max = Number(el.dataset.max);
    const valAt = (x) => {
      const r = el.getBoundingClientRect();
      const f = Math.min(1, Math.max(0, (x - r.left) / r.width));
      let v = min + f * (max - min);
      if (kind === "ct") v = Math.round(v / 50) * 50;
      else v = Math.round(v);
      return Math.min(max, Math.max(min, v));
    };
    const show = (v) => {
      const lab = el.querySelector(".val");
      if (kind === "bri") {
        el.querySelector(".fill").style.width = `${v}%`;
        lab.textContent = `${v} %`;
        el.classList.remove("off");
      } else {
        const th = el.querySelector(".thumb");
        th.style.left = `${Math.min(98, Math.max(2, ((v - min) / (max - min)) * 100))}%`;
        th.style.opacity = "1";
      }
    };
    const send = (v, final) => {
      const data = { entity_id: e, transition: final ? 0.5 : 0.3 };
      if (kind === "bri") data.brightness_pct = v;
      else if (kind === "ct") data.color_temp_kelvin = v;
      else if (kind === "sat") data.hs_color = [Number(el.dataset.hue) || 0, v];
      else data.hs_color = [v, Number(el.dataset.sat) || 85];
      this._hass.callService("light", "turn_on", data);
      this._pending[`${e}:${kind}`] = { v, t: Date.now() };
      this._lastSend = Date.now();
    };
    el.addEventListener("pointerdown", (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      this._drag = { el, x0: ev.clientX, moved: false, v: valAt(ev.clientX) };
      try { el.setPointerCapture(ev.pointerId); } catch (err) {}
    });
    el.addEventListener("pointermove", (ev) => {
      const d = this._drag;
      if (!d || d.el !== el) return;
      if (!d.moved && Math.abs(ev.clientX - d.x0) < 4) return;
      d.moved = true;
      d.v = valAt(ev.clientX);
      show(d.v);
      if (!this._lastSend || Date.now() - this._lastSend > 350) send(d.v, false);
    });
    const end = (ev, cancel) => {
      const d = this._drag;
      if (!d || d.el !== el) return;
      this._drag = null;
      if (cancel && !d.moved) { this._sig = null; this._render(); if (this._sheet && this._sheet.isConnected) this._sheet.refresh(true); return; }
      const v = cancel ? d.v : valAt(ev.clientX);
      show(v);
      send(v, true);
      this._haptic();
      clearTimeout(this._pendTimer);
      this._pendTimer = setTimeout(() => { this._sig = null; this._render(); if (this._sheet && this._sheet.isConnected) this._sheet.refresh(); }, 2600);
      if (this._sheet && this._sheet.isConnected) this._sheet.refresh(true);
    };
    el.addEventListener("pointerup", (ev) => end(ev, false));
    el.addEventListener("pointercancel", (ev) => end(ev, true));
  }

  static getStubConfig() {
    return { sections: [{ title: "Licht", entity: "light.ceiling_light_bedroom", icon: "mdi:ceiling-light" }] };
  }
}


/* ---------- Feinabstimmung (Bottom-Sheet) für Mehrzonen-Lampen und Lichteffekte ----------
 * Wird von der Karte geöffnet: Zonen einzeln wählen (nichts gewählt = ganze Lampe), Helligkeit, Weißton,
 * Farbe, Sättigung und Effekte. Regler und Stil kommen von der Karte (_slider/_bindSlider, rlcCss).
 */
class ZHLightSheet extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._sel = new Set();
    this._tab = null;
    this._onKey = (ev) => { if (ev.key === "Escape") this.close(); };
  }
  open(card, spec) {
    this._card = card;
    this._spec = spec;
    document.addEventListener("keydown", this._onKey);
    this._build();
    this.refresh(true);
    requestAnimationFrame(() => this.shadowRoot.querySelector(".wrap").classList.add("in"));
  }
  close() {
    document.removeEventListener("keydown", this._onKey);
    const w = this.shadowRoot.querySelector(".wrap");
    if (this._card && this._card._sheet === this) this._card._sheet = null;
    if (!w) { this.remove(); return; }
    w.classList.remove("in");
    setTimeout(() => this.remove(), 220);
  }
  disconnectedCallback() {
    window.removeEventListener("pointermove", this._mv);
    window.removeEventListener("pointerup", this._up);
    document.removeEventListener("keydown", this._onKey);
  }

  _build() {
    this.shadowRoot.innerHTML = `
      <style>${rlcCss()}
        :host{position:fixed;inset:0;z-index:9999;font-family:var(--ha-font-family-body,inherit);color:var(--primary-text-color)}
        .wrap{position:absolute;inset:0;display:flex;align-items:flex-end;justify-content:center}
        .bd{position:absolute;inset:0;background:rgba(0,0,0,.5);opacity:0;transition:opacity .2s}
        .sheet{position:relative;width:100%;max-width:560px;max-height:92vh;overflow:auto;box-sizing:border-box;
               background:var(--card-background-color,var(--ha-card-background));
               border-radius:var(--ha-card-border-radius,20px) var(--ha-card-border-radius,20px) 0 0;
               padding:8px var(--zh-pad,16px) calc(var(--zh-pad,16px) + env(safe-area-inset-bottom,0px));
               transform:translateY(100%);transition:transform .22s cubic-bezier(.2,.8,.2,1);display:flex;flex-direction:column;gap:14px;overscroll-behavior:contain}
        .wrap.in .bd{opacity:1} .wrap.in .sheet{transform:none}
        .grab{width:40px;height:4px;border-radius:2px;background:var(--divider-color,rgba(127,127,127,.4));margin:4px auto 2px;flex:none}
        .hd{display:flex;align-items:center;gap:12px;flex:none}
        .ic{width:var(--zh-touch,40px);height:var(--zh-touch,40px);border-radius:50%;display:grid;place-items:center;flex:none;background:${RLC_TINT(RLC_LIGHT, 20)};color:${RLC_LIGHT}}
        .ic.off{background:rgba(127,127,127,.15);color:var(--secondary-text-color)}
        .ic .pic{transform:scale(1.1)}
        .ic ha-icon{--mdc-icon-size:22px}
        .tt{flex:1;min-width:0}
        .x{width:var(--zh-touch,40px);height:var(--zh-touch,40px);border-radius:50%;display:grid;place-items:center;color:var(--secondary-text-color);background:var(--secondary-background-color);flex:none}
        .x ha-icon{--mdc-icon-size:20px}
        .zbox{border-radius:14px;padding:8px 6px;display:flex;flex-direction:column;gap:2px;background:color-mix(in srgb,var(--secondary-background-color,rgba(127,127,127,.12)) 70%,var(--card-background-color))}
        .zrow{display:grid;grid-template-columns:minmax(64px,1fr) minmax(0,220px) minmax(56px,1fr);align-items:center;height:38px;border-radius:10px;padding:0 6px;transition:background .2s}
        .zrow .zl{font-size:var(--zh-f-label,12px);color:var(--secondary-text-color);text-align:right;padding-right:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:500}
        .zrow .zv{font-size:var(--zh-f-label,12px);color:var(--secondary-text-color);padding-left:10px;white-space:nowrap;font-variant-numeric:tabular-nums}
        .zrow.sel{background:${RLC_TINT(RLC_LIGHT, 16)}}
        .zrow.sel .zl,.zrow.sel .zv{color:var(--primary-text-color);font-weight:600}
        .pill{height:24px;border-radius:12px;background:var(--zc,rgba(127,127,127,.2));opacity:var(--zo,1);position:relative;transition:background .35s,box-shadow .35s,opacity .35s;
              box-shadow:0 0 0 1px color-mix(in srgb,var(--zc) 55%,transparent),0 5px 14px -4px color-mix(in srgb,var(--zc) 70%,transparent)}
        .pill::after{content:"";position:absolute;left:10px;right:10px;top:4px;height:5px;border-radius:3px;background:linear-gradient(90deg,rgba(255,255,255,.55),rgba(255,255,255,.08))}
        .pill.off{background:rgba(127,127,127,.22);box-shadow:inset 0 0 0 1px rgba(127,127,127,.25);opacity:1}
        .pill.off::after{display:none}
        .fxgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:6px;max-height:230px;overflow:auto}
        .fxc{position:relative;display:flex;align-items:center;justify-content:center;text-align:center;min-height:40px;padding:6px 8px;border-radius:var(--zh-r-in,12px);font-size:var(--zh-f-meta,13px);font-weight:500;
             background:var(--secondary-background-color,rgba(127,127,127,.12));transition:background .25s,transform .1s}
        .fxc:active{transform:scale(.97)}
        .fxc.on{background:${RLC_TINT(RLC_LIGHT, 28)};font-weight:700}
        .note{font-size:var(--zh-f-label,12px);color:var(--secondary-text-color);line-height:1.35}
      </style>
      <div class="wrap"><div class="bd"></div>
        <div class="sheet" role="dialog" aria-label="Feinabstimmung ${ZH_ESC(this._spec.name)}">
          <div class="grab"></div><div class="hd" id="hd"></div><div id="body" style="display:flex;flex-direction:column;gap:14px"></div>
        </div></div>`;
    const r = this.shadowRoot;
    r.querySelector(".bd").addEventListener("click", () => this.close());
    r.addEventListener("click", (e) => this._click(e));
    /* nach unten wischen schließt */
    const sheet = r.querySelector(".sheet");
    let y0 = null;
    [r.querySelector(".grab"), r.querySelector(".hd")].forEach((el) => el.addEventListener("pointerdown", (ev) => { if (ev.target.closest("button")) return; y0 = ev.clientY; sheet.style.transition = "none"; }));
    window.addEventListener("pointermove", this._mv = (ev) => { if (y0 == null) return; sheet.style.transform = `translateY(${Math.max(0, ev.clientY - y0)}px)`; });
    window.addEventListener("pointerup", this._up = (ev) => {
      if (y0 == null) return;
      const dy = ev.clientY - y0; y0 = null; sheet.style.transition = ""; sheet.style.transform = "";
      if (dy > 90) this.close();
    });
  }

  _click(e) {
    const t = e.target.closest("[data-zone],[data-tab],[data-fx],[data-sw],.x");
    if (!t) return;
    const c = this._card;
    if (t.classList.contains("x")) return this.close();
    if (t.dataset.zone) { const z = t.dataset.zone; if (this._sel.has(z)) this._sel.delete(z); else this._sel.add(z); return this.refresh(true); }
    if (t.dataset.tab) { this._tab = t.dataset.tab; return this.refresh(true); }
    if (t.dataset.fx != null) { c._haptic(); c._hass.callService("light", "turn_on", { entity_id: this._fxId(), effect: t.dataset.fx }); return; }
    if ("sw" in t.dataset) {
      c._haptic();
      const ids = this._ids();
      const anyOn = ids.some((id) => c._hass.states[id] && c._hass.states[id].state === "on");
      c._hass.callService("light", anyOn ? "turn_off" : "turn_on", { entity_id: ids });
    }
  }

  /* Ziel der Regler: gewählte Zonen, sonst die ganze Lampe (Hauptentität, sonst alle Zonen) */
  _zones() { return this._card._zones(this._spec); }
  _ids() {
    const c = this._card, sel = [...this._sel];
    if (sel.length) return sel;
    const m = c._info(this._spec.entity);
    return m.ok || !this._zones().length ? [this._spec.entity] : this._zones().map((z) => z.entity);
  }
  _fxId() {
    const c = this._card;
    return [...this._sel, this._spec.entity, ...this._zones().map((z) => z.entity)].find((id) => c._fxList(id).length) || this._spec.entity;
  }

  refresh(force) {
    const c = this._card;
    if (!c || !c._hass || !this.shadowRoot.getElementById("body")) return;
    if (c._drag && !force) return;
    const spec = this._spec, h = c._hass;
    const master = c._info(spec.entity);
    const zs = this._zones().map((z) => ({ ...z, i: c._info(z.entity) }));
    for (const id of [...this._sel]) if (!zs.some((z) => z.entity === id)) this._sel.delete(id);
    const avail = master.ok || zs.some((z) => z.i.ok);
    const sel = zs.filter((z) => this._sel.has(z.entity));
    const ids = this._ids();
    const infos = ids.map((id) => c._info(id));
    const base = infos.find((x) => x.ok) || infos[0];
    const i = { ...base, id: ids.join(",") };
    const anyOn = infos.some((x) => x.on);
    const lampOn = master.ok ? master.on : zs.some((z) => z.i.on);
    const name = sel.length ? sel.map((z) => z.name || z.i.name).join(" + ") : spec.name;
    const mixed = infos.length > 1 && infos.some((x) => x.ok && (Math.abs(x.bri - base.bri) > 2 || x.col !== base.col));
    const litCols = zs.map((z) => (z.i.on ? z.i.col || RLC_ON : ""));

    /* Kopf */
    const ic = lampOn && avail;
    this.shadowRoot.getElementById("hd").innerHTML = `
      <div class="ic${ic ? "" : " off"}">${zs.length ? rlcPic(litCols) : `<ha-icon icon="${spec.icon || "mdi:lightbulb"}"></ha-icon>`}</div>
      <div class="tt"><div class="t1">${ZH_ESC(spec.name)}</div><div class="t2">${avail ? c._sub(master.ok ? master : base) + (zs.length && lampOn ? ` · ${zs.filter((z) => z.i.on).length} von ${zs.length} Zonen` : "") : "Nicht erreichbar"}</div></div>
      ${zs.length ? "" : `<button class="sw${avail && anyOn ? " on" : ""}" data-sw role="switch" aria-checked="${avail && anyOn}" aria-label="${ZH_ESC(spec.name)} ein/aus"${avail ? "" : " disabled"}><span></span></button>`}
      <button class="x" aria-label="Schließen"><ha-icon icon="mdi:close"></ha-icon></button>`;

    /* Zonen */
    let zhtml = "";
    if (zs.length) {
      const g = master.ok && master.on ? master.bri / 100 : 1;
      zhtml = `<div class="zbox" role="group" aria-label="Zonen">${zs.map((z) => {
        const on = z.i.on && (master.ok ? master.on : true), s = this._sel.has(z.entity);
        const col = z.i.col || RLC_ON;
        const o = (0.4 + 0.6 * (z.i.bri / 100) * (0.45 + 0.55 * g)).toFixed(2);
        const val = !z.i.ok ? "–" : on ? `${z.i.bri} %` : "Aus";
        return `<button class="zrow${s ? " sel" : ""}" data-zone="${z.entity}" aria-pressed="${s}" aria-label="${ZH_ESC(z.name || z.i.name)}, ${val}" style="--zc:${col};--zo:${o}"><span class="zl">${ZH_ESC(z.name || z.i.name)}</span><span class="pill${on ? "" : " off"}"></span><span class="zv">${val}</span></button>`;
      }).join("")}</div>
      <div class="note">${sel.length ? "Nur die gewählten Zonen. Antippen wählt ab, nichts gewählt = ganze Lampe." : "Tippe auf eine Zone, um sie einzeln einzustellen. Ohne Auswahl gilt alles für die ganze Lampe."}</div>`;
    }

    /* Regler */
    let controls = "";
    if (avail) {
      controls += i.dim ? c._slider("bri", i) : "";
      const note = sel.length && master.ok ? `<div class="note" style="margin-top:-4px">Anteil an der Gesamthelligkeit (${master.on ? master.bri : 0} %).</div>` : zs.length ? `<div class="note" style="margin-top:-4px">Dimmt alle Zonen gemeinsam.</div>` : "";
      if (anyOn || !zs.length || true) controls += note;
      if (i.ct && i.color) {
        const tab = this._tab || (i.inColor ? "color" : "ct");
        controls += `<div class="tabs"><button class="tb${tab === "ct" ? " on" : ""}" data-tab="ct">Weiß</button><button class="tb${tab === "color" ? " on" : ""}" data-tab="color">Farbe</button></div>`;
        controls += tab === "ct" ? c._slider("ct", i) : c._slider("hue", i) + c._slider("sat", i, true);
      } else if (i.ct) controls += c._slider("ct", i);
      else if (i.color) controls += c._slider("hue", i) + c._slider("sat", i, true);
      if (mixed) controls += `<div class="note">Die gewählten Zonen sind unterschiedlich – ein neuer Wert gilt für alle.</div>`;
    }
    const bulbOn = avail && anyOn;
    const sec = `<div class="sec${bulbOn ? " lit" : ""}" style="${avail ? "" : "opacity:.55"}">
      ${!zs.length ? "" : `<div class="row"><div class="bulb${bulbOn ? " on" : ""}" style="${base.col ? `--bc:${base.col}` : ""}"><ha-icon icon="${spec.icon || "mdi:lightbulb"}"></ha-icon></div>
        <div class="txt" style="cursor:default"><div class="n">${ZH_ESC(sel.length ? name : zs.length ? "Ganze Lampe" : name)}</div><div class="s">${avail ? c._sub(base) : "Nicht erreichbar"}</div></div>
        <button class="sw${bulbOn ? " on" : ""}" data-sw role="switch" aria-checked="${bulbOn}" aria-label="${ZH_ESC(name)} ein/aus"${avail ? "" : " disabled"}><span></span></button></div>`}
      ${controls}</div>`;

    /* Effekte */
    const fxId = this._fxId(), fxs = c._fxList(fxId);
    let fxhtml = "";
    if (fxs.length && avail) {
      const cur = (h.states[fxId] || { attributes: {} }).attributes.effect;
      fxhtml = `<div class="h3">Effekte</div><div class="fxgrid" role="listbox" aria-label="Effekte">${fxs.map((f) => `<button class="fxc${f === cur ? " on" : ""}" role="option" aria-selected="${f === cur}" data-fx="${ZH_ESC(f)}">${ZH_ESC(f)}</button>`).join("")}</div>`;
    }
    this.shadowRoot.getElementById("body").innerHTML = (avail ? "" : `<div class="note" role="alert" style="padding:10px 12px;border-radius:12px;background:${RLC_TINT("var(--error-color,#db4437)", 14)}">Lampe nicht erreichbar.</div>`) + zhtml + sec + fxhtml;
    this.shadowRoot.querySelectorAll(".sl").forEach((el) => c._bindSlider(el));
  }
}
const ZH_ESC = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
if (!customElements.get("zh-light-sheet")) customElements.define("zh-light-sheet", ZHLightSheet);

if (!customElements.get("raum-licht-card")) {
  customElements.define("raum-licht-card", RaumLichtCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "raum-licht-card", name: "Raum-Licht", description: "Raumszenen, Lampen und Regler für Helligkeit, Weißton und Farbe" });
}

}

/* ── raum-reinigung-card.js ── */
{
/* raum-reinigung-card – Raumreinigung mit Modus-Umschalter und Start-Knopf */
/* Getönt-flache Flächen – gleiches Schema wie die Aktions-Knöpfe im restlichen Dashboard */
const RRC_TINT = (c, p = 16) => `color-mix(in srgb, ${c} ${p}%, var(--card-background-color))`;
const RRC_ROBOT = "var(--zh-robot, var(--deep-purple-color))";
const RRC_WATER = "var(--zh-water, var(--cyan-color))";
const RRC_ERR = "var(--zh-error, var(--error-color))";
const RRC_MODES = {
  vacuum: { label: "Saugen", icon: "mdi:robot-vacuum", verb: "saugen", fg: RRC_ROBOT },
  vacuum_mop: { label: "Beides", icon: "mdi:broom", verb: "saugen & wischen", fg: RRC_ROBOT },
  mop: { label: "Wischen", icon: "mdi:water", verb: "wischen", fg: RRC_WATER },
};
const RRC_STATES = {
  cleaning: ["Putzt gerade", RRC_ROBOT],
  docked: ["In der Station", "var(--zh-ok, var(--success-color))"],
  returning: ["Fährt zur Station", "var(--blue-color)"],
  paused: ["Pausiert", "var(--zh-hint, var(--warning-color))"],
  idle: ["Bereit", "var(--zh-ok, var(--success-color))"],
  error: ["Fehler", RRC_ERR],
  unavailable: ["Nicht erreichbar", "var(--disabled-text-color, #9e9e9e)"],
};

class RaumReinigungCard extends HTMLElement {
  setConfig(config) {
    if (!config.room_id) throw new Error("room_id fehlt");
    this._config = {
      vacuum: "vacuum.eufy_clean_x10_pro_omni",
      script: "script.saugroboter_raum_reinigen",
      default_mode: "vacuum_mop",
      ...config,
    };
    const base = this._config.vacuum.replace("vacuum.", "");
    this._battery = this._config.battery_entity || `sensor.${base}_battery`;
    this._target = this._config.target_entity || `sensor.${base}_active_cleaning_target`;
    this._water = this._config.water_entity || `sensor.${base}_water_level`;
    this._storeKey = `rrc_mode_${this._config.room_id}`;
    let saved = null;
    try { saved = localStorage.getItem(this._storeKey); } catch (e) {}
    this._mode = RRC_MODES[saved] ? saved : this._config.default_mode;
    this._armed = false;
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this._built = false;
  }

  set hass(hass) {
    this._hass = hass;
    const v = hass.states[this._config.vacuum];
    const b = hass.states[this._battery];
    const t = hass.states[this._target];
    const w = hass.states[this._water];
    const sig = [v && v.state, b && b.state, w && w.state, t && JSON.stringify(t.attributes.room_ids)].join("|");
    if (sig === this._sig && this._built) return;
    this._sig = sig;
    this._render();
  }

  getCardSize() { return 4; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

  _here() {
    const t = this._hass.states[this._target];
    const ids = (t && t.attributes.room_ids) || [];
    return ids.map(Number).includes(Number(this._config.room_id));
  }

  _build() {
    this.shadowRoot.innerHTML = `
      <style>
        ha-card { padding: var(--zh-pad, 16px); display: flex; flex-direction: column; gap: var(--zh-gap, 12px); overflow: hidden; }
        .status { display: flex; align-items: center; gap: 12px; cursor: pointer; }
        .dot { width: var(--zh-touch, 40px); height: var(--zh-touch, 40px); border-radius: 50%; display: grid; place-items: center; flex: none;
               background: color-mix(in srgb, var(--rrc-col) 18%, transparent); color: var(--rrc-col); transition: all .3s; }
        .dot ha-icon { --mdc-icon-size: 22px; }
        .dot.pulse { animation: pulse 1.8s ease-in-out infinite; }
        @keyframes pulse { 0%,100% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--rrc-col) 45%, transparent); } 50% { box-shadow: 0 0 0 8px transparent; } }
        .txt { flex: 1; min-width: 0; }
        .t1 { font-weight: 600; font-size: var(--zh-f-card, 15px); color: var(--primary-text-color); }
        .t2 { font-size: var(--zh-f-meta, 13px); color: var(--secondary-text-color); margin-top: 2px; display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; }
        .t2 .m { display: inline-flex; align-items: center; gap: 3px; }
        .t2 ha-icon { --mdc-icon-size: 15px; }
        .t2 .low { color: ${RRC_ERR}; font-weight: 600; }
        .chev { color: var(--secondary-text-color); --mdc-icon-size: 20px; }
        .seg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; padding: 4px; border-radius: var(--zh-r-in, 12px);
               background: var(--secondary-background-color, rgba(127,127,127,.12)); }
        .seg button { all: unset; cursor: pointer; border-radius: calc(var(--zh-r-in, 12px) - 3px); padding: 10px 4px; display: flex; flex-direction: column;
               align-items: center; gap: 4px; font-size: var(--zh-f-label, 12px); font-weight: 500; color: var(--secondary-text-color);
               transition: background .2s, color .2s; -webkit-tap-highlight-color: transparent; }
        .seg button ha-icon { --mdc-icon-size: 22px; }
        .seg button.on { color: var(--primary-text-color); }
        .seg button.on ha-icon { color: var(--btn-fg); }
        .go { all: unset; cursor: pointer; box-sizing: border-box; width: 100%; border-radius: var(--zh-r-in, 12px); padding: 14px 16px;
              display: flex; align-items: center; justify-content: center; gap: 10px; font-size: var(--zh-f-card, 15px); font-weight: 600;
              color: var(--primary-text-color);
              transition: transform .1s, filter .2s, background .3s; -webkit-tap-highlight-color: transparent; }
        .go:active { transform: scale(.98); }
        .go.armed { filter: brightness(1.15); animation: armed 1s ease-in-out infinite; }
        @keyframes armed { 0%,100% { transform: scale(1); } 50% { transform: scale(1.02); } }
        .go.stop { background: ${RRC_TINT(RRC_ERR)} !important; --btn-fg: ${RRC_ERR} !important; }
        .go ha-icon { --mdc-icon-size: 22px; color: var(--btn-fg); }
        .hint { font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); text-align: center; margin-top: -6px; min-height: 14px; }
      </style>
      <ha-card>
        <div class="status">
          <div class="dot"><ha-icon></ha-icon></div>
          <div class="txt"><div class="t1"></div><div class="t2"></div></div>
          <ha-icon class="chev" icon="mdi:chevron-right"></ha-icon>
        </div>
        <div class="seg"></div>
        <button class="go"><ha-icon></ha-icon><span></span></button>
        <div class="hint"></div>
      </ha-card>`;
    const seg = this.shadowRoot.querySelector(".seg");
    Object.entries(RRC_MODES).forEach(([k, m]) => {
      const btn = document.createElement("button");
      btn.dataset.mode = k;
      btn.innerHTML = `<ha-icon icon="${m.icon}"></ha-icon><span>${m.label}</span>`;
      btn.addEventListener("click", () => {
        this._mode = k;
        this._disarm();
        try { localStorage.setItem(this._storeKey, k); } catch (e) {}
        this._render();
      });
      seg.appendChild(btn);
    });
    this.shadowRoot.querySelector(".go").addEventListener("click", () => this._press());
    this.shadowRoot.querySelector(".status").addEventListener("click", () => {
      if (this._config.navigation_path) {
        history.pushState(null, "", this._config.navigation_path);
        window.dispatchEvent(new CustomEvent("location-changed"));
      } else {
        this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId: this._config.vacuum } }));
      }
    });
    this._built = true;
  }

  _disarm() {
    this._armed = false;
    clearTimeout(this._armTimer);
  }

  _press() {
    const here = this._here();
    const v = this._hass.states[this._config.vacuum];
    if (here && v && ["cleaning", "paused"].includes(v.state)) {
      this._hass.callService("vacuum", "return_to_base", { entity_id: this._config.vacuum });
      return;
    }
    if (!this._armed) {
      this._armed = true;
      this._render();
      this._armTimer = setTimeout(() => { this._armed = false; this._render(); }, 3500);
      return;
    }
    this._disarm();
    const [domain, service] = this._config.script.split(".");
    this._hass.callService(domain, service, { raum_id: Number(this._config.room_id), modus: this._mode });
    this._started = Date.now();
    this._render();
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._built) this._build();
    const r = this.shadowRoot;
    const v = this._hass.states[this._config.vacuum];
    const b = this._hass.states[this._battery];
    const st = v ? v.state : "unavailable";
    const [label, col] = RRC_STATES[st] || [st, "var(--disabled-text-color, #9e9e9e)"];
    const here = this._here();
    const name = this._config.room_name || "Raum";
    const busy = ["cleaning", "returning", "paused"].includes(st);

    const dot = r.querySelector(".dot");
    dot.style.setProperty("--rrc-col", col);
    dot.classList.toggle("pulse", st === "cleaning");
    dot.querySelector("ha-icon").setAttribute("icon", st === "error" ? "mdi:robot-vacuum-alert" : "mdi:robot-vacuum");
    r.querySelector(".t1").textContent = here && busy ? `${label} · hier` : label;
    const w = this._hass.states[this._water];
    const parts = [];
    if (b && !isNaN(parseFloat(b.state))) {
      const bv = Math.round(parseFloat(b.state));
      const bi = bv >= 95 ? "mdi:battery" : `mdi:battery-${Math.max(10, Math.floor(bv / 10) * 10)}`;
      parts.push(`<span class="m${bv < 20 ? " low" : ""}"><ha-icon icon="${bi}"></ha-icon>${bv} %</span>`);
    }
    if (w && !isNaN(parseFloat(w.state))) {
      const wv = Math.round(parseFloat(w.state));
      parts.push(`<span class="m${wv < 20 ? " low" : ""}"><ha-icon icon="mdi:cup-water"></ha-icon>${wv < 20 ? "Wasser auffüllen · " : ""}${wv} %</span>`);
    }
    if (busy && !here) parts.push(`<span class="m">in einem anderen Raum</span>`);
    r.querySelector(".t2").innerHTML = parts.join("");

    r.querySelectorAll(".seg button").forEach((btn) => {
      const m = RRC_MODES[btn.dataset.mode];
      const on = btn.dataset.mode === this._mode;
      btn.classList.toggle("on", on);
      btn.style.background = on ? RRC_TINT(m.fg) : "transparent";
      btn.style.setProperty("--btn-fg", m.fg);
    });

    const m = RRC_MODES[this._mode];
    const go = r.querySelector(".go");
    const hint = r.querySelector(".hint");
    const stopMode = here && ["cleaning", "paused"].includes(st);
    go.classList.toggle("stop", stopMode);
    go.classList.toggle("armed", this._armed && !stopMode);
    go.style.background = RRC_TINT(m.fg);
    go.style.setProperty("--btn-fg", m.fg);
    let icon = "mdi:play";
    let text = `${name} ${m.verb}`;
    let h = "";
    if (stopMode) {
      icon = "mdi:home-import-outline";
      text = "Abbrechen & zur Station";
    } else if (this._armed) {
      icon = "mdi:gesture-tap";
      text = "Zum Starten nochmal tippen";
    } else if (this._started && Date.now() - this._started < 8000) {
      icon = "mdi:check";
      text = "Gestartet";
    } else if (busy && !here) {
      h = "Startet sofort und unterbricht die laufende Reinigung";
    }
    go.querySelector("ha-icon").setAttribute("icon", icon);
    go.querySelector("span").textContent = text;
    hint.textContent = h;
    hint.style.display = h ? "block" : "none";
  }

  static getStubConfig() { return { room_id: 1, room_name: "Küche" }; }
}

if (!customElements.get("raum-reinigung-card")) {
  customElements.define("raum-reinigung-card", RaumReinigungCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "raum-reinigung-card", name: "Raum-Reinigung", description: "Raum saugen/wischen mit Modus-Umschalter" });
}

}

/* ── saugplan-card.js ── */
{
/* saugplan-card – Warteschlange und Plan pro Raum, Datenquelle: Integration „Vacuum Planner“ */
/* Getönt-flache Flächen – gleiches Schema wie die Aktions-Knöpfe im restlichen Dashboard */
const SPC_TINT = (c, p = 16) => `color-mix(in srgb, ${c} ${p}%, var(--card-background-color))`;
const SPC_FG = {
  lila: "var(--zh-robot, var(--deep-purple-color))",
  blau: "var(--zh-water, var(--cyan-color))",
  grau: "var(--zh-neutral, var(--secondary-text-color))",
  ok: "var(--zh-ok, var(--success-color))",
  hint: "var(--zh-hint, var(--warning-color))",
  err: "var(--zh-error, var(--error-color))",
};
const SPC_MODES = {
  off: { label: "Aus", short: "Aus", icon: "mdi:close-circle-outline", fg: SPC_FG.grau },
  vacuum: { label: "Saugen", short: "Saugen", icon: "mdi:robot-vacuum", fg: SPC_FG.lila },
  vacuum_mop: { label: "Saugen & Wischen", short: "Beides", icon: "mdi:broom", fg: SPC_FG.lila },
  mop: { label: "Wischen", short: "Wischen", icon: "mdi:water", fg: SPC_FG.blau },
  mopping_after_sweeping: { label: "Erst saugen, dann wischen", short: "Nachein.", icon: "mdi:swap-horizontal", fg: SPC_FG.lila },
};
const SPC_CLEAN = ["vacuum", "vacuum_mop", "mop", "mopping_after_sweeping"];
const SPC_WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const SPC_BLOCK = {
  busy: { icon: "mdi:television-play", text: "gerade belegt" },
  paused: { icon: "mdi:pause-circle-outline", text: "ausgesetzt" },
  skipped: { icon: "mdi:calendar-remove", text: "heute ausgelassen" },
  failed: { icon: "mdi:alert-circle-outline", text: "nach Fehler ausgelassen" },
};
const SPC_RETURN_SRC = { learned: "gelernt", calendar: "Kalender", default: "Annahme", overdue: "überfällig" };

class SaugplanCard extends HTMLElement {
  setConfig(config) {
    this._config = {
      queue: "sensor.vacuum_planner_queue",
      status: "sensor.vacuum_planner_status",
      domain: "vacuum_planner",
      ...config,
    };
    this._armed = null;
    this._sel = null; // ausgewählter Chip (Raum-ID)
    this._open = new Set(); // aufgeklappte Räume im Plan
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
  }

  set hass(hass) {
    this._hass = hass;
    const q = hass.states[this._config.queue];
    const s = hass.states[this._config.status];
    const sig = [q && q.last_updated, s && s.last_updated, new Date().getMinutes()].join("|");
    if (sig === this._sig) return;
    this._sig = sig;
    this._render();
  }

  getCardSize() { return 12; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

  _call(service, data = {}) { this._hass.callService(this._config.domain, service, data); }
  _esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m])); }
  _hm(iso) { if (!iso) return ""; const d = new Date(iso); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; }
  _dayDiff(d) {
    const a = new Date(); a.setHours(0, 0, 0, 0);
    const b = new Date(d); b.setHours(0, 0, 0, 0);
    return Math.round((b - a) / 86400000);
  }
  _when(iso) {
    if (!iso) return "";
    const d = this._dayDiff(iso);
    const t = this._hm(iso);
    if (d === 0) return t;
    if (d === 1) return `morgen ${t}`;
    return `${SPC_WD[new Date(iso).getDay()]} ${t}`;
  }
  _dur(min) { min = Math.round(min || 0); return min >= 60 ? `${Math.floor(min / 60)} Std ${min % 60 ? `${min % 60} Min` : ""}`.trim() : `${min} Min`; }

  _arm(key, fn) {
    if (this._armed === key) { this._armed = null; clearTimeout(this._armTimer); fn(); this._sig = null; this._render(); return; }
    this._armed = key; clearTimeout(this._armTimer);
    this._armTimer = setTimeout(() => { this._armed = null; this._sig = null; this._render(); }, 3500);
    this._sig = null; this._render();
  }

  _status(st, q) {
    const a = st.attributes;
    const d = a.reason_data || {};
    const r = a.reason;
    const names = (ids) => (ids || []).map((id) => (q.rooms.find((x) => x.id === id) || { name: `Raum ${id}` }).name).join(", ");
    const L = SPC_FG.lila, H = SPC_FG.hint, O = SPC_FG.ok, G = SPC_FG.grau, E = SPC_FG.err;
    switch (st.state) {
      case "cleaning": {
        const j = a.job || {};
        return r === "returning_soon"
          ? ["mdi:home-import-outline", H, "Fährt gleich zurück", "Jemand kommt heim – ohne Antwort in 3 Min zur Station."]
          : ["mdi:robot-vacuum", L, `Putzt: ${names(j.rooms)}`, j.finish ? `Diese Etappe fertig gegen ${this._hm(j.finish)}` : ""];
      }
      case "starting": return ["mdi:robot-vacuum", L, "Fährt los …", names((a.job || {}).rooms)];
      case "prewarn": return ["mdi:bell-ring-outline", L, `Startet um ${this._hm(d.until)}`, "Vorwarnung ist raus – „Heute nicht“ hält ihn auf."];
      case "between_stages": return ["mdi:home-import-outline", L, "Kurz in der Station", "Mopp waschen, absaugen – dann nächste Etappe."];
      case "error": return ["mdi:robot-vacuum-alert", E, "Braucht Hilfe", d.message || "Fehler"];
      case "waiting": {
        const map = {
          someone_home: ["mdi:home-account", H, "Wartet, bis ihr weg seid", ""],
          auto_off: ["mdi:robot-vacuum-off", G, "Automatik ist aus", "Starten nur von Hand."],
          guest_mode: ["mdi:account-group", G, "Gastmodus", "Kein automatischer Start."],
          skipped_today: ["mdi:calendar-remove", G, "Heute nicht", "Morgen geht's automatisch weiter."],
          quiet_midday: ["mdi:volume-off", H, "Mittagsruhe", `Weiter ab ${this._when(d.until)}`],
          quiet_sunday: ["mdi:calendar-weekend", H, "Sonntagsruhe", `Weiter ab ${this._when(d.until)}`],
          quiet_holiday: ["mdi:calendar-star", H, "Feiertagsruhe", `Weiter ab ${this._when(d.until)}`],
          quiet_night: ["mdi:weather-night", H, "Ruhezeit", `Weiter ab ${this._when(d.until)}`],
          no_time: ["mdi:timer-sand", H, "Zu wenig Zeit", `Nur ${d.budget || 0} Min bis zur Rückkehr bzw. Ruhezeit.`],
          rooms_blocked: ["mdi:television-play", H, "Räume gerade belegt", names(d.rooms)],
          robot_busy: ["mdi:robot-vacuum", G, "Roboter ist unterwegs", "Wartet, bis er in der Station steht."],
          charging: ["mdi:battery-charging-50", H, "Lädt", `Akku ${Math.round(d.battery || 0)} %`],
          water_low: ["mdi:water-alert", E, "Frischwasser fast leer", `Noch ${Math.round(d.water || 0)} %`],
        };
        return map[r] || ["mdi:timer-sand", H, "Wartet", r || ""];
      }
      default: {
        if (r === "aborted") return ["mdi:home-import-outline", G, "Zurückgerufen", "Die Räume bleiben in der Warteschlange."];
        if (r === "stopped") return ["mdi:stop-circle-outline", G, "Angehalten", "Startet wieder, wenn ihr das nächste Mal weg seid."];
        if (r === "no_start") return ["mdi:alert-circle-outline", E, "Ist nicht losgefahren", "Beim nächsten Weggehen versucht er es erneut."];
        const next = q.rooms.filter((x) => x.mode !== "off" && x.next_due).sort((x, y) => x.next_due.localeCompare(y.next_due))[0];
        return ["mdi:check-circle-outline", O, "Alles erledigt", next ? `Als Nächstes: ${next.name} ${this._dueText(next).toLowerCase()}` : ""];
      }
    }
  }

  _dueText(r) {
    if (r.mode === "off") return "Kein Plan";
    if (!r.last_cleaned) return "Jetzt fällig";
    const d = this._dayDiff(r.next_due);
    if (d < 0) return d === -1 ? "Seit gestern fällig" : `Seit ${-d} Tagen fällig`;
    if (d === 0) return "Heute fällig";
    if (d === 1) return "Morgen";
    if (d < 7) return `${SPC_WD[new Date(r.next_due).getDay()]} (in ${d} Tagen)`;
    const n = new Date(r.next_due);
    return `${String(n.getDate()).padStart(2, "0")}.${String(n.getMonth() + 1).padStart(2, "0")}.`;
  }
  _lastText(r) {
    if (!r.last_cleaned) return "noch nie";
    const d = -this._dayDiff(r.last_cleaned);
    return d <= 0 ? `heute ${this._hm(r.last_cleaned)}` : d === 1 ? "gestern" : `vor ${d} Tagen`;
  }

  _render() {
    if (!this._hass || !this._config) return;
    const qs = this._hass.states[this._config.queue];
    const st = this._hass.states[this._config.status];
    if (!qs || !st) {
      this.shadowRoot.innerHTML = `<ha-card style="padding:16px">Vacuum Planner nicht gefunden (${this._esc(this._config.queue)}).</ha-card>`;
      return;
    }
    const q = { items: [], stages: [], rooms: [], ...qs.attributes };
    const a = st.attributes;
    const running = ["cleaning", "starting", "between_stages", "prewarn"].includes(st.state) || a.session_active;
    const items = Object.fromEntries(q.items.map((i) => [i.id, i]));
    const rooms = Object.fromEntries(q.rooms.map((r) => [r.id, r]));
    if (this._sel != null && !items[this._sel]) this._sel = null;

    const [sIcon, sCol, sTitle, sSub] = this._status(st, q);

    // Etappen mit Chips
    const stageHtml = q.stages.map((s, i) => {
      const m = SPC_MODES[s.mode] || SPC_MODES.vacuum;
      const chips = s.rooms.map((id) => {
        const it = items[id] || { id, name: `Raum ${id}` };
        const r = rooms[id] || {};
        const blk = it.blocked && SPC_BLOCK[it.blocked];
        const cls = ["chip", it.running ? "run" : "", blk ? "blk" : "", it.next ? "next" : "", this._sel === id ? "sel" : ""].join(" ");
        return `<button class="${cls}" data-act="sel" data-id="${id}" style="--c:${m.fg}">
          <ha-icon icon="${blk ? blk.icon : r.icon || "mdi:floor-plan"}"></ha-icon><span>${this._esc(it.name)}</span>${it.source === "manual" ? `<i class="mdot" title="von Hand"></i>` : ""}</button>`;
      }).join("");
      return `<div class="stage">
        <div class="sh"><span class="sn">${i + 1}</span><ha-icon icon="${m.icon}" style="color:${m.fg}"></ha-icon><span class="sm">${m.label}${s.alone ? " · einzeln" : ""}</span><span class="st">≈ ${this._dur(s.minutes)}</span></div>
        <div class="chips">${chips}</div></div>`;
    }).join("");

    // Aktionen für den ausgewählten Chip
    let selHtml = "";
    if (this._sel != null) {
      const it = items[this._sel];
      const r = rooms[this._sel] || {};
      const blk = it.blocked && SPC_BLOCK[it.blocked];
      const segs = SPC_CLEAN.map((k) => {
        const m = SPC_MODES[k];
        const on = k === it.mode;
        return `<button class="sg${on ? " on" : ""}" data-act="qmode" data-mode="${k}" style="${on ? `background:${SPC_TINT(m.fg)};--btn-fg:${m.fg}` : ""}"><ha-icon icon="${m.icon}"></ha-icon><span>${m.short}</span></button>`;
      }).join("");
      const removeLabel = it.source === "plan" && r.due ? "Heute auslassen" : "Entfernen";
      selHtml = `<div class="selbox">
        <div class="selh"><b>${this._esc(it.name)}</b><span>${it.source === "manual" ? "von Hand eingereiht" : "laut Plan fällig"} · ≈ ${this._dur(it.minutes)}${blk ? ` · ${blk.text}` : ""}</span></div>
        <div class="seg">${segs}</div>
        <div class="selacts">
          <button class="mini" data-act="front"><ha-icon icon="mdi:arrow-collapse-up"></ha-icon>Zuerst</button>
          ${it.blocked === "paused" || it.blocked === "failed" || it.blocked === "skipped" ? `<button class="mini" data-act="resume"><ha-icon icon="mdi:play-circle-outline"></ha-icon>Freigeben</button>` : ""}
          <button class="mini warn" data-act="rm"><ha-icon icon="mdi:playlist-remove"></ha-icon>${removeLabel}</button>
        </div></div>`;
    }

    // Zusammenfassung
    const parts = [];
    if (q.items.length) parts.push(`${q.items.length} ${q.items.length === 1 ? "Raum" : "Räume"} · ≈ ${this._dur(q.total_minutes)}`);
    if (q.finish && running) parts.push(`fertig ≈ ${this._hm(q.finish)}`);
    if (a.expected_return) parts.push(`Rückkehr ≈ ${this._when(a.expected_return)} (${SPC_RETURN_SRC[a.return_source] || a.return_source})`);

    const startLabel = running ? "Stoppen" : this._armed === "start" ? "Nochmal tippen" : "Jetzt starten";
    const startFg = running ? SPC_FG.grau : SPC_FG.lila;
    const canStart = running || (q.items.length > 0 && !["error"].includes(st.state));
    const skipOn = a.skipped_today;

    // Plan pro Raum
    const planHtml = q.rooms.map((r) => {
      const open = this._open.has(r.id);
      const queued = !!items[r.id];
      const m = SPC_MODES[r.mode] || SPC_MODES.off;
      const due = this._dueText(r);
      const cls = r.mode === "off" ? "off" : r.overdue_days > 0 ? "late" : r.overdue_days === 0 || !r.last_cleaned ? "today" : "";
      const skip = r.skip_reason && SPC_BLOCK[r.skip_reason];
      const segs = Object.entries(SPC_MODES).map(([k, mm]) =>
        `<button class="sg${k === r.mode ? " on" : ""}" data-act="mode" data-id="${r.id}" data-mode="${k}" style="${k === r.mode ? `background:${SPC_TINT(mm.fg)};--btn-fg:${mm.fg}` : ""}"><ha-icon icon="${mm.icon}"></ha-icon><span>${mm.short}</span></button>`).join("");
      const mins = r.minutes || {};
      return `<div class="room${r.mode === "off" ? " dim" : ""}${open ? " open" : ""}">
        <div class="rh" data-act="toggle" data-id="${r.id}">
          <div class="ri" style="color:${m.fg};background:${SPC_TINT(m.fg)}"><ha-icon icon="${r.icon}"></ha-icon></div>
          <div class="rt"><div class="rn">${this._esc(r.name)}</div>
            <div class="rs">${skip ? `<span class="nx skip"><ha-icon icon="${skip.icon}"></ha-icon>${skip.text}${r.skip_reason === "paused" && r.skip_until ? ` bis ${SPC_WD[new Date(r.skip_until).getDay()]}` : ""}</span>` : `<span class="nx ${cls}">${due}</span>`} · zuletzt ${this._lastText(r)}</div></div>
          <button class="add${queued ? " in" : ""}" data-act="${queued ? "unq" : "add"}" data-id="${r.id}"${r.mode === "off" && !queued ? "" : ""}>
            <ha-icon icon="${queued ? "mdi:playlist-check" : "mdi:playlist-plus"}"></ha-icon>${queued ? "Drin" : "Einreihen"}</button>
        </div>
        ${open ? `<div class="rd">
          <div class="seg five">${segs}</div>
          <div class="iv${r.mode === "off" ? " hide" : ""}">
            <button class="stp" data-act="iv" data-id="${r.id}" data-d="-1"${r.interval <= 1 ? " disabled" : ""}><ha-icon icon="mdi:minus"></ha-icon></button>
            <span>${r.interval === 1 ? "jeden Tag" : `alle ${r.interval} Tage`}</span>
            <button class="stp" data-act="iv" data-id="${r.id}" data-d="1"${r.interval >= 30 ? " disabled" : ""}><ha-icon icon="mdi:plus"></ha-icon></button>
          </div>
          <div class="pz">
            ${r.skip_reason ? `<button class="mini" data-act="resume" data-id="${r.id}"><ha-icon icon="mdi:play-circle-outline"></ha-icon>Wieder einplanen</button>`
              : `<span class="pl">Aussetzen</span>${[1, 3, 7].map((d) => `<button class="mini" data-act="pause" data-id="${r.id}" data-days="${d}">${d === 1 ? "bis morgen" : d === 7 ? "1 Woche" : `${d} Tage`}</button>`).join("")}`}
          </div>
          <div class="meta">≈ ${Math.round(mins.dry || 0)} Min saugen · ${Math.round(mins.wet || 0)} Min wischen · ${r.cleaned || 0}× geputzt${r.failed ? ` · ${r.failed}× Fehler` : ""}</div>
        </div>` : ""}
      </div>`;
    }).join("");

    this.shadowRoot.innerHTML = `
      <style>
        :host { --spc-r: var(--zh-r-in, 12px); }
        ha-card { padding: var(--zh-pad, 16px); display: flex; flex-direction: column; gap: var(--zh-gap, 12px); }
        button { all: unset; cursor: pointer; -webkit-tap-highlight-color: transparent; box-sizing: border-box; }
        button[disabled] { opacity: .35; cursor: default; }
        .h2 { font-size: var(--zh-f-label, 12px); font-weight: 600; text-transform: uppercase; letter-spacing: .04em; color: var(--secondary-text-color); margin: 4px 0 -4px; }
        .status { display: flex; align-items: center; gap: 12px; }
        .dot { width: var(--zh-touch, 40px); height: var(--zh-touch, 40px); border-radius: 50%; display: grid; place-items: center; flex: none; color: ${sCol}; background: color-mix(in srgb, ${sCol} 18%, transparent); }
        .dot ha-icon { --mdc-icon-size: 22px; }
        .s1 { font-weight: 600; font-size: var(--zh-f-card, 15px); color: var(--primary-text-color); }
        .s2 { font-size: var(--zh-f-meta, 13px); color: var(--secondary-text-color); margin-top: 2px; }
        .sum { font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); display: flex; flex-wrap: wrap; gap: 4px 10px; }
        .stage { border-radius: var(--spc-r); background: var(--secondary-background-color, rgba(127,127,127,.12)); padding: 8px 10px 10px; display: flex; flex-direction: column; gap: 8px; }
        .sh { display: flex; align-items: center; gap: 6px; font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); }
        .sh ha-icon { --mdc-icon-size: 16px; }
        .sn { width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; font-weight: 700; font-size: 11px; background: var(--card-background-color); }
        .sm { font-weight: 600; color: var(--primary-text-color); flex: 1; }
        .chips { display: flex; flex-wrap: wrap; gap: 6px; }
        .chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px 6px 8px; border-radius: 16px; font-size: var(--zh-f-meta, 13px); font-weight: 500; color: var(--primary-text-color); background: ${SPC_TINT("var(--c)", 18)}; border: 1.5px solid transparent; position: relative; min-height: 32px; }
        .chip ha-icon { --mdc-icon-size: 17px; color: var(--c); }
        .chip.next { border-color: color-mix(in srgb, var(--c) 55%, transparent); }
        .chip.sel { border-color: var(--c); background: ${SPC_TINT("var(--c)", 30)}; }
        .chip.blk { background: var(--card-background-color); color: var(--secondary-text-color); }
        .chip.blk ha-icon { color: var(--secondary-text-color); }
        .chip.run::after { content: ""; position: absolute; inset: -1.5px; border-radius: 16px; border: 1.5px solid var(--c); animation: spcPulse 1.6s ease-in-out infinite; }
        @keyframes spcPulse { 50% { opacity: .2; } }
        .chip .mdot { width: 6px; height: 6px; border-radius: 50%; background: var(--c); }
        .selbox { border-radius: var(--spc-r); border: 1px solid var(--divider-color, rgba(127,127,127,.25)); padding: 10px; display: flex; flex-direction: column; gap: 10px; }
        .selh { display: flex; flex-direction: column; gap: 2px; font-size: var(--zh-f-body, 14px); color: var(--primary-text-color); }
        .selh span { font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); }
        .selacts, .pz { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
        .pl { font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); margin-right: 2px; }
        .mini { display: inline-flex; align-items: center; gap: 4px; font-size: var(--zh-f-label, 12px); font-weight: 600; padding: 7px 10px; border-radius: 12px; color: var(--primary-text-color); background: var(--secondary-background-color, rgba(127,127,127,.12)); min-height: 32px; }
        .mini ha-icon { --mdc-icon-size: 16px; color: ${SPC_FG.lila}; }
        .mini.warn ha-icon { color: ${SPC_FG.err}; }
        .acts { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .btn { border-radius: var(--spc-r); padding: 12px 10px; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: var(--zh-f-body, 14px); font-weight: 600; color: var(--primary-text-color); transition: transform .1s, filter .2s; }
        .btn:active { transform: scale(.98); }
        .btn ha-icon { --mdc-icon-size: 20px; color: var(--btn-fg); }
        .btn.armed { filter: brightness(1.15); }
        .links { grid-column: 1 / -1; display: flex; justify-content: center; gap: 18px; }
        .link { color: var(--secondary-text-color); font-weight: 500; font-size: var(--zh-f-meta, 13px); padding: 4px; }
        .link.armed { color: ${SPC_FG.err}; }
        .link.on { color: ${SPC_FG.hint}; }
        .empty { font-size: var(--zh-f-meta, 13px); color: var(--secondary-text-color); text-align: center; padding: 6px 0; }
        .room { border-radius: var(--spc-r); border: 1px solid var(--divider-color, rgba(127,127,127,.25)); padding: 10px 12px; display: flex; flex-direction: column; gap: 10px; }
        .room.dim .rn, .room.dim .ri { opacity: .55; }
        .rh { display: flex; align-items: center; gap: 10px; cursor: pointer; }
        .ri { width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; flex: none; }
        .ri ha-icon { --mdc-icon-size: 20px; }
        .rt { flex: 1; min-width: 0; }
        .rn { font-weight: 600; font-size: var(--zh-f-card, 15px); color: var(--primary-text-color); }
        .rs { font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .nx.late { color: ${SPC_FG.err}; font-weight: 600; }
        .nx.today { color: ${SPC_FG.hint}; font-weight: 600; }
        .nx.skip { color: ${SPC_FG.grau}; font-weight: 600; display: inline-flex; align-items: center; gap: 3px; }
        .nx.skip ha-icon { --mdc-icon-size: 13px; }
        .add { display: inline-flex; align-items: center; gap: 4px; font-size: var(--zh-f-label, 12px); font-weight: 600; padding: 7px 10px; border-radius: 12px; color: ${SPC_FG.lila}; background: ${SPC_TINT(SPC_FG.lila, 12)}; white-space: nowrap; min-height: 32px; }
        .add ha-icon { --mdc-icon-size: 16px; }
        .add.in { color: var(--primary-text-color); background: ${SPC_TINT(SPC_FG.lila, 26)}; }
        .add.in ha-icon { color: ${SPC_FG.lila}; }
        .rd { display: flex; flex-direction: column; gap: 10px; }
        .seg { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px; padding: 3px; border-radius: var(--zh-r-in, 12px); background: var(--secondary-background-color, rgba(127,127,127,.12)); }
        .seg.five { grid-template-columns: repeat(5, 1fr); }
        .sg { border-radius: 9px; padding: 7px 2px; display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 10.5px; font-weight: 500; color: var(--secondary-text-color); }
        .sg ha-icon { --mdc-icon-size: 19px; }
        .sg.on { color: var(--primary-text-color); }
        .sg.on ha-icon { color: var(--btn-fg); }
        .iv { display: flex; align-items: center; justify-content: center; gap: 14px; font-size: var(--zh-f-body, 14px); color: var(--primary-text-color); }
        .iv.hide { display: none; }
        .iv span { min-width: 104px; text-align: center; font-weight: 500; }
        .stp { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--secondary-background-color, rgba(127,127,127,.12)); }
        .stp ha-icon { --mdc-icon-size: 18px; }
        .meta, .foot { font-size: var(--zh-f-label, 12px); color: var(--secondary-text-color); line-height: 1.4; }
      </style>
      <ha-card>
        <div class="h2">Warteschlange</div>
        <div class="status"><div class="dot"><ha-icon icon="${sIcon}"></ha-icon></div>
          <div><div class="s1">${this._esc(sTitle)}</div>${sSub ? `<div class="s2">${this._esc(sSub)}</div>` : ""}</div></div>
        ${parts.length ? `<div class="sum">${parts.map((p) => `<span>${this._esc(p)}</span>`).join("")}</div>` : ""}
        ${stageHtml || `<div class="empty">Nichts zu tun – fällige Räume landen automatisch hier.</div>`}
        ${selHtml}
        <div class="acts">
          <button class="btn${this._armed === "start" ? " armed" : ""}" data-act="start" style="grid-column:1/-1;background:${SPC_TINT(startFg)};--btn-fg:${startFg}"${canStart ? "" : " disabled"}><ha-icon icon="${running ? "mdi:stop" : this._armed === "start" ? "mdi:gesture-tap" : "mdi:play"}"></ha-icon>${startLabel}</button>
          <div class="links">
            <button class="link${skipOn ? " on" : ""}" data-act="skip">${skipOn ? "Heute doch putzen" : "Heute nicht"}</button>
            ${q.items.length ? `<button class="link${this._armed === "clear" ? " armed" : ""}" data-act="clear">${this._armed === "clear" ? "Nochmal tippen" : "Leeren"}</button>` : ""}
          </div>
        </div>
        <div class="h2">Plan pro Raum</div>
        ${planHtml}
        <div class="foot">Fällige Räume stehen automatisch in der Warteschlange. Geputzt wird, wenn ihr weg seid – nicht nachts, in der Mittagsruhe oder an Sonn- und Feiertagen und nur so viel, wie bis zu eurer Rückkehr fertig wird. Ein Raum gilt erst als geputzt, wenn die Reinigung abgeschlossen ist.</div>
      </ha-card>`;

    this.shadowRoot.querySelectorAll("[data-act]").forEach((el) => el.addEventListener("click", (ev) => { ev.stopPropagation(); this._click(ev.currentTarget); }));
  }

  _click(el) {
    if (el.disabled) return;
    const act = el.dataset.act;
    const id = el.dataset.id != null ? Number(el.dataset.id) : this._sel;
    const st = this._hass.states[this._config.status];
    const q = this._hass.states[this._config.queue].attributes;
    const running = st && (["cleaning", "starting", "between_stages", "prewarn"].includes(st.state) || st.attributes.session_active);
    const rerender = () => { this._sig = null; this._render(); };
    if (act === "sel") { this._sel = this._sel === id ? null : id; rerender(); }
    else if (act === "qmode") this._call("enqueue", { rooms: [this._sel], mode: el.dataset.mode });
    else if (act === "front") this._call("enqueue", { rooms: [this._sel], front: true });
    else if (act === "rm") { this._call("dequeue", { rooms: [this._sel], skip_today: true }); this._sel = null; }
    else if (act === "resume") this._call("resume_room", { rooms: [id] });
    else if (act === "toggle") { this._open.has(id) ? this._open.delete(id) : this._open.add(id); rerender(); }
    else if (act === "add") this._call("enqueue", { rooms: [id] });
    else if (act === "unq") this._call("dequeue", { rooms: [id], skip_today: true });
    else if (act === "mode") this._call("set_plan", { room: id, mode: el.dataset.mode });
    else if (act === "iv") {
      const r = (q.rooms || []).find((x) => x.id === id);
      const v = Math.min(30, Math.max(1, (r ? r.interval : 1) + Number(el.dataset.d)));
      this._call("set_plan", { room: id, interval: v });
    } else if (act === "pause") this._call("pause_room", { rooms: [id], days: Number(el.dataset.days) });
    else if (act === "start") {
      if (running) this._call("stop", { return_home: true });
      else this._arm("start", () => this._call("start", { force: true }));
    } else if (act === "skip") this._call("skip_today", { skip: !st.attributes.skipped_today });
    else if (act === "clear") this._arm("clear", () => this._call("clear_queue"));
  }

  static getStubConfig() { return {}; }
}

if (!customElements.get("saugplan-card")) {
  customElements.define("saugplan-card", SaugplanCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "saugplan-card", name: "Saugplan", description: "Warteschlange und Plan pro Raum (Vacuum Planner)" });
}

}

/* ── screen-start-card.js ── */
{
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

}
