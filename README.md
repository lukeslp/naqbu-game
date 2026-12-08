# Naqbu

A Rogue-style ASCII roguelike for the browser, set in Mesopotamian myth. I built it around a
turn-based descent from Eridu through ten procedural levels to the Abzu, with a different
rendering era at each depth.

*Naqbu* is Akkadian for "the Deep", from the opening line of the Standard Babylonian Gilgamesh:
*ša naqba īmuru*, "he who saw the Deep". Enki keeps the me, the decrees that make a city a city,
in the sweet water beneath Eridu, and you go down to take them back. Fog of war, unidentified
potions and scrolls, food, heirs and a permadeath tombstone follow the roguelike tradition.

[Play in the browser](https://naqbu.com/), [play on itch](https://lukesteuber.itch.io/naqbu), or
[get a native download](https://dr.eamer.dev/downloads/apps/naqbu/).
The game runs client-side with no login or game server. Saves stay in local storage; Settings
can export and import them.

## Controls

| Key | Action |
| --- | --- |
| arrows / `hjkl` `yubn` / numpad | move, attack by moving into a monster |
| Shift + direction | run |
| click / tap | travel to a seen cell, or step/attack adjacent (a drag pans a zoomed view; a short click still does this) |
| wheel | zoom toward the cursor; a trackpad pinch zooms the same way, and the page stays put |
| `0` or double-click empty floor | the whole screen again (where a zoom starts, and what every screen but the map shows) |
| on a phone | pinch the map to zoom; drag it with one finger to look around, even past the window's edge (the view returns to you when you next move) |
| `>` `<` | use stairs (stopping on them also asks: Enter goes, Esc stays) |
| `g` / `,` | pick up |
| `i` | inventory: `Tab` / `1` `2` `3` switch Consumables, Gear and Junk; a ranged item's letter opens its choices |
| in the pack | `?` then a letter: what an item does; `D` drop all junk |
| in a shop | `1`-`9` buy (it shows how many you have), `Tab` sell by pack letter, `J` sell all junk |
| `q` quaff (or eat: food follows the potions), `r` read, `E` eat, `w` wield/wear, `a` aim | item commands; `x` use any, `d` drop |
| `c` | speak an incantation (āšipu) |
| `f` | fire the ranged slot (a sling, bow or crossbow with matching ammo, or a wand); `f` again aims at the nearest monster: in a straight or diagonal line for a bow, sling or crossbow, at any angle for a wand |
| `v` | choose a one-off shot: the ready launcher or wand, or any wand you carry |
| `W` | Ready ranged: choose a launcher or wand for Fire |
| `.` / `5` / `s` | wait a turn, or reopen the shop when standing on its door; `R` rest until healed |
| `M` | message history |
| `;` | Look: arrows move an inspection cursor, Tab cycles visible targets, Enter reads details, Esc returns; no turns pass |
| `/` | the item guide: what every potion, scroll, wand and piece of gear does (in a shop too) |
| `Ctrl+S` / `Ctrl+X` | save / save and quit to title (the run also autosaves and survives reloads) |
| `?` | help, `Ctrl+P` also shows message history |
| `F` / `V` | reduced motion and effects / event labels |
| `5` / numpad 5 | act here: pick up, use a shrine, take the stairs, fire at the nearest foe with a clear shot, eat when hungry (nothing hostile in view), or wait and search |
| `p` | pray to your personal god (Gods and shrines variant) |
| `S` / `G` / `A` / `V` (title) | Settings / Item guide / Ambient / Saves |
| touch | buttons for commands; tap a row in the pack or a shop; tap toward a target when aiming |

## Run and build

The root package uses Node.js and `pnpm@10.18.0` (see `package.json`).

```bash
pnpm install --frozen-lockfile
pnpm dev          # Vite development server
pnpm typecheck    # TypeScript checks
pnpm test         # Vitest rules and interface tests
pnpm build        # typecheck, production build, size, syntax and offline checks
pnpm preview      # serve dist/ on port 4173
```

```bash
pnpm build:native    # dist-native/: the game page alone, for the app shells
pnpm build:itch      # dist-itch/: the game for embedding in another page
pnpm build:wolf      # dist-wolf/: Selfawarewolf, a second game on this engine
pnpm smoke           # browser checks against dist/; needs Playwright's Chromium
```

The app shells have their own packages in `shells/android`, `shells/ios` and `shells/desktop`,
and need the Android, Xcode or Electron toolchain.

## Accessibility

Settings, each story paragraph, Messages, Explain, the Descent guide and Look also have readable page text
on desktop and phone. Settings exposes its current values and notes. A notice the terminal draws on
its last rows in view (a save file read, a load that failed) is said in the polite live region too,
and both live regions are emptied whenever a run is restored, the same run included, so "You died"
is never left for a hero who is alive. Tab reaches the controls, shows the focused
choice over the terminal, and closing a screen returns focus to the control that opened it.

Game messages are announced to screen readers through a live region, and warnings (low health,
death, a boss in sight) are announced immediately. Both regions are emptied when a new hero or
another saved run starts, so "You died" is never left standing over a living heir. The low
health label gives the health you have when it appears, after every blow of that turn. Event labels are on unless `V` (or Settings) turns them off: a brief
high-contrast label for a level-up, an upgrade found, low health, a new depth, the boss and the
end of a run. `F` and a reduced-motion setting turn on Reduced motion and effects. The system's reduced-motion
setting takes precedence over a saved Full preference and responds while the page is open.
Calm is a hard limit: no
flashes, glitches, screen shake or flying letters. Bright full-screen pulses share a flash budget
of two starts a second (WCAG 2.3.1), so mashing the stairs or trading blows can't strobe the
screen.

## Without WebGL2

The game draws its terminal in 3D with WebGL2. A browser that will not start WebGL2 gets the
plain terminal instead: the same 80×30 grid in the terminal font and each cell's own color, with
the same controls, phone layout and saves, and no effects, looks or letter morphs. `?renderer=plain`
asks for it on purpose.

## Reference

Selfawarewolf shares the engine but uses its own pack and build. Browser emulation does not
establish physical-device or assistive-technology behavior.

- [Game mechanics, title and seeds](docs/game-guide.md)

## License

Code is available under the [MIT License](LICENSE). Third-party fonts in `public/fonts`
(VT323, Figtree and the cuneiform font) retain their accompanying SIL Open Font License notices.
