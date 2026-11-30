# Zuhause UI

Eigene Lovelace-Karten und gemeinsame Styleguide-Tokens für ein mobiles Home-Assistant-Dashboard (optimiert für ~412 px Breite, z. B. Pixel 7). Alles steckt in **einer** Datei: `dist/zuhause-ui.js`.

## Installation

**HACS** → ⋮ → *Benutzerdefinierte Repositories* → dieses Repo, Kategorie **Dashboard** → *Zuhause UI* herunterladen. HACS legt die Ressource `/hacsfiles/ha-zuhause-ui/zuhause-ui.js` an.

### Theme (optional)

`themes/zuhause.yaml` nach `/config/themes/` kopieren (in `configuration.yaml` muss `frontend: themes: !include_dir_merge_named themes` stehen), dann *Entwicklerwerkzeuge → Aktionen → `frontend.reload_themes`* und im Profil bzw. als Server-Standard **Zuhause** wählen. Ohne Theme greifen die Fallback-Tokens aus dem Modul.

## Tokens

| Token | Wert | Zweck |
|---|---|---|
| `--zh-pad` / `--zh-gap` | 16 / 12 px | Karten-Innenabstand / Abstand zwischen Elementen |
| `--zh-r-in` | 12 px | Radius innerer Flächen (Knöpfe, Kacheln) |
| `--zh-row` / `--zh-touch` | 56 / 40 px | Zeilenhöhe / Mindest-Touchfläche |
| `--zh-f-title … --zh-f-label` | 18 / 15 / 14 / 13 / 12 px | Schriftgrößen Titel, Karte, Text, Meta, Label |
| `--zh-light` | amber | Licht |
| `--zh-warm` | deep-orange | Heizung, Temperatur |
| `--zh-water` | cyan | Wasser, Luftfeuchte, Wischen |
| `--zh-appliance` | blue | Geräte (Waschmaschine, Geschirrspüler, Beamer …) |
| `--zh-robot` | deep-purple | Saugroboter |
| `--zh-night` | indigo | Nacht, Schlaf |
| `--zh-personal` | pink | Personen |
| `--zh-media` | pink | Medien (Receiver, Musik) |
| `--zh-hint` / `--zh-error` / `--zh-ok` | warning / error / success | Status |
| `--zh-neutral` | secondary-text | aus / inaktiv |

Flächen werden nie mit Verläufen gefüllt, sondern getönt: `color-mix(in srgb, <Rolle> 16%, var(--card-background-color))`.

## Bausteine

| Element | Zweck |
|---|---|
| `custom:zh-button` | Knopf/Kachel (Varianten `plain`, `tint`, `nav`, `ghost`; Layouts `row`, `vertical`, `image`) |
| `custom:zh-tabs` | Reiter innerhalb einer Ansicht (Auswahl per `#hash`) |
| `custom:raum-kachel-card` | Raum-Kachel mit Temperatur/Luftfeuchte – Antippen öffnet die Raumansicht, Halten die Details |
| `custom:raum-licht-card` | Raumlicht mit Szenen, Lampen und Reglern, Mehrzonen-Lampen und Effekte im Bottom-Sheet |
| `custom:raum-reinigung-card` | Raum saugen/wischen |
| `custom:saugplan-card` | Warteschlange (Etappen als Chips) und Plan pro Raum – braucht die Integration [Vacuum Planner](https://github.com/finnwessel/ha-vacuum-planner) |
| `custom:appliance-status-card` | Status/Fortschritt für Haushaltsgeräte |
| `custom:fridge-status-card` | Kühlschrank (Tür, Temperatur, Zonen, Modi) |
| `custom:geschirrspueler-card` | Home-Connect-Geschirrspüler |
| `custom:beamer-card` | Beamer über Media Bridge |
| `custom:screen-start-card` | Startseite für Wand-Screens (960×480): Uhr, Datum, Wetter und vier große Kacheln (Licht, Timer, Musik, Gerät) |
| `custom:koch-timer-card` | Timer eines TECHO5-Geräts (Echo Show) groß: Restzeit, +1 Min, Pause/Weiter, Stopp, Schnellstart |
| `custom:musik-card` | Music Assistant: großes Cover, Steuerung, Lautstärke, Favoriten (Playlists, Sender, Alben, Künstler) und Räume inkl. „Hierher holen“ – für Wand-Screens im Querformat (z. B. Echo Show mit TECHO5) und gestapelt fürs Handy |
| `custom:automation-status-card` | Automation an/aus mit Schlummern |

Außerdem passt das Modul die Balkenfarben der [Flower Card](https://github.com/Olen/lovelace-flower-card) an die Status-Tokens an.

## Musik-Karte

```yaml
type: custom:musik-card
entity: media_player.kitchen_music        # Player dieses Screens („hier“)
mass_entry: <config_entry_id von Music Assistant>
here_name: Küche
players:                                   # weitere Räume; Antippen = diesen Raum steuern
  - { entity: media_player.living_room_music, name: Wohnzimmer, icon: mdi:sofa }
  - { entity: media_player.apartment_music, name: Überall, icon: mdi:home-sound-out }
tabs: [playlist, radio, album, artist]     # optional
layout: auto                               # cover (Standard) | wand | ambient | auto (läuft → ambient, sonst wand)
home_path: /kueche-show/start              # optional: Start-Knopf
```

Die Bibliothek zeigt die Music-Assistant-Favoriten (♥) des gewählten Reiters.

## Verlauf (Bottom-Sheet)

Verlaufsblatt für Messwerte (24 Std. / 7 Tage / 30 Tage, Min/Ø/Max, Wischen zum Ablesen). Aus jeder Karte, die `fire-dom-event` kann (z. B. Heading-Badges):

```yaml
tap_action:
  action: fire-dom-event
  zh_history:
    title: Wohnzimmer
    active: 0
    series:
      - entity: sensor.wohnzimmer_temperatur
        name: Temperatur
        color: var(--zh-warm)
        icon: mdi:thermometer
      - entity: sensor.wohnzimmer_luftfeuchtigkeit
        name: Luftfeuchte
        color: var(--zh-water)
        icon: mdi:water-percent
```

Oder per JavaScript: `ZH.openHistory(hass, { title, series, active, range })`.

## Licht: Mehrzonen-Lampen und Effekte (`raum-licht-card`)

Ein Mitglied unter `lights:` kann statt einer Entity-ID ein Objekt sein. Hat es `zones` oder meldet die Lampe `effect_list`, bekommt die Zeile einen Feinabstimmungs-Knopf, der einen Bottom-Sheet öffnet.

```yaml
- entity: light.ambilight_living_room
  icon: mdi:led-strip-variant
  title: Ambilight
  lights:
    - light.shelf_lamp_living_room            # wie bisher: nur ID
    - entity: light.govee_living_room_all     # Hauptentität: Ein/Aus, Gesamthelligkeit, Farbe für alle Zonen
      name: Govee Wandlicht
      icon: mdi:wall-sconce-flat
      zones:                                   # einzeln steuerbare Zonen (Reihenfolge = Anzeige von oben nach unten)
        - { entity: light.govee_living_room_wall_top, name: Oben }
        - { entity: light.govee_living_room_wall_middle, name: Mitte }
        - { entity: light.govee_living_room_wall_bottom, name: Unten }
        - { entity: light.govee_living_room_night_light, name: Nachtlicht }
    - light.wled_regal                         # Lampe mit effect_list: Knopf erscheint automatisch
```

- **Zeile:** Zonenfarben als Piktogramm, darunter „Helligkeit · n von m Zonen“ bzw. der aktive Effekt. Der Name öffnet weiter den Standard-Dialog.
- **Bottom-Sheet:** Zonen antippen (Mehrfachauswahl, nichts gewählt = ganze Lampe), dann Helligkeit, Weißton, Farbton und Sättigung nur für die Auswahl. Effekte als Liste. Wischen nach unten oder Esc schließt.
- Ohne `zones` und ohne Effekte ändert sich nichts. Auch ein Abschnitt (`sections[]`) kann `zones` haben; dann sitzt der Knopf in der Abschnittszeile.
- `tune: true` erzwingt den Knopf auch für Lampen ohne Zonen und Effekte.

## Entwickeln

```sh
npm run build   # baut dist/zuhause-ui.js aus src/core.js und src/cards/*.js
```

## Lizenz

MIT. Das Theme `themes/zuhause.yaml` basiert auf [Graphite](https://github.com/TilmanGriesel/graphite) von Tilman Griesel (MIT, siehe `themes/LICENSE-GRAPHITE`).
