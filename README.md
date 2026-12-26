# Naqbu

You start in Eridu with a torch, a little gold and ten levels of the underworld beneath your feet.
Enki has taken the *me*, the decrees that make a city a city. You’re going down to get them back.

I built Naqbu as a turn-based ASCII roguelike. Each floor takes the terminal a generation forward,
from the green glow of a CRT in town to light bending around Enki at the bottom. When you die,
your heir gets the house. Bank your gold before you go.

[![Get it on F-Droid](https://img.shields.io/badge/F--Droid-Naqbu-1976D2)](https://f-droid.org/packages/com.naqbu.app/)
[![Download Naqbu](https://img.shields.io/badge/Download-Naqbu-166534)](https://lukesteuber.com/downloads/apps/naqbu/)

[Play in your browser](https://naqbu.com/) or [play on itch.io](https://lukesteuber.itch.io/naqbu).

*Naqbu* is Akkadian for “the Deep,” from the opening line of the Standard Babylonian Gilgamesh,
*ša naqba īmuru*, “he who saw the Deep.”

## Your first trip down

1. Choose a Warrior or an āšipu, an exorcist who learns incantations. Pick your gear, choose a god
   if you want one, and name your hero.
2. The `@` is you. Move with the arrow keys or the direction pad. Walk into a shop to trade.
3. Find `>` in the plaza. Step onto it and confirm to descend. Walk into a monster to attack.
   The world takes a turn when you do.
4. If you’re in trouble, head for `<`. Use `?` for help or open **More → Help** on a phone.

## Controls

### Movement and exploration

| Key or gesture | Action |
| --- | --- |
| Arrows, `hjkl`, `yubn` or numpad | Move or attack. Hold Shift to run. |
| Click or tap | Travel to a square you’ve seen. Tap an adjacent square to step or attack. |
| Wheel or pinch | Zoom in or out. Drag to pan. Movement brings the view back to your hero. |
| `0` or double-click empty floor | Zoom all the way out. |
| `>` or `<` | Take the stairs. At the prompt, Enter goes and Esc stays. |
| `.` or `s` | Wait a turn and search, or reopen a shop while standing in its doorway. |
| `5` or center of the pad | Act here. You might pick something up, use a shrine, take stairs, fire at a foe or eat. If there’s nothing to do, wait and search. |
| `R` | Rest until healed, hungry or interrupted. |
| `;` | Look without spending a turn. Move with arrows, cycle targets with Tab, read details with Enter and return with Esc. |
| `M` or `Ctrl+P` | Read messages. |

### Gear and combat

| Key | Action |
| --- | --- |
| `g` or `,` | Pick up an item. |
| `i` | Open your pack. Use Tab or `1`, `2`, `3` for Consumables, Gear and Junk. |
| `?` then a letter in the pack | Read about an item. Choose a ranged item’s letter directly to see its actions. |
| `q`, `r`, `E` | Quaff, read or eat. Food also appears below potions in the Quaff list. |
| `w`, `x`, `d` | Equip, use or drop an item. Use `D` in the pack to drop all junk. |
| `1`–`9` in a shop | Buy. Tab switches to selling by pack letter. `J` sells all junk. |
| `/` | Open the item guide, even in a shop. |
| `W` | Choose a launcher or wand to keep ready. |
| `f` | Fire. Press again to aim at the nearest target. Launchers shoot straight or diagonally. Wands can aim at any angle. |
| `v` or `a` | Choose a one-off shot or aim a carried wand. |
| `c` or `p` | Speak an incantation as an āšipu or pray to your god if you chose one. |

On a phone, tap an item or shop row to see your choices. Tap toward a target to aim.
On the title screen, `S` opens Settings, `G` the item guide, `A` Ambient and `V` Saves.

## Keep a run

Naqbu saves automatically in this browser or on this device. You don’t need an account.
Press `Ctrl+S` to save or `Ctrl+X` to save and return to the title. On a phone, use
**More → Save and quit**.

To move a run to another device, choose **Settings → Export game and character** (`7`).
The file includes the family record. **Load game and character** (`8`) replaces the current
run and family record after you confirm. Export first if you want to keep both.

## Accessibility and display

- Press `F` for **Reduced motion and effects**. This turns off flashes, glitches, screen shake
  and flying letters. The game follows your system’s reduced motion setting even if you saved
  Full. Bright full-screen pulses are limited to two starts in any one-second window.
- Choose **Clean display** in Settings or More for flat letters and plain colors.
- Press `V` during play to toggle high-contrast event labels for danger, upgrades, new depths,
  level gains and the end of a run.
- Tab moves through controls. Closing a screen returns focus to the control that opened it.
  Screen readers can read Settings, story paragraphs, Messages, Explain, the Descent guide and
  Look. The game announces messages and save notices, gives urgent warnings immediately and
  clears old announcements when you start or restore a run.

If WebGL2 won’t start, the plain terminal keeps the same 80×30 grid, colors, controls, phone
layout and saves. To use it directly, open [Naqbu in plain mode](https://naqbu.com/?renderer=plain).

## Run and build

Use Node.js 22.12 or later in the 22.x series, or Node.js 24, with `pnpm@10.18.0`.

```bash
pnpm install --frozen-lockfile
pnpm dev          # Start Vite
pnpm typecheck    # Check TypeScript
pnpm test         # Run rules and interface tests
pnpm build        # Build dist/ and check size, syntax and offline behavior
pnpm preview      # Serve dist/ on port 4173
pnpm smoke        # Test dist/ in Playwright Chromium
```

Run `pnpm build:native` for the app shells in `dist-native/` or `pnpm build:itch` for the
embeddable game in `dist-itch/`. The packages in `shells/android`, `shells/ios` and
`shells/desktop` use the Android, Xcode and Electron toolchains respectively.

## License

Code is available under the [MIT License](LICENSE). Third-party fonts in `public/fonts`
(VT323, Figtree and the cuneiform font) retain their accompanying SIL Open Font License notices.
