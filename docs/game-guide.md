# Game reference

Each level down, the terminal is drawn one generation of graphics newer. The town is a green
phosphor CRT, where a moving letter leaves a brief afterglow. At 50 ft the screen is interlaced
and newly seen squares draw in line by line; at 100 ft the letters become a blocky 16-color DOS
font; at 150 ft blue-gray stone walls slip away beyond your light and return as you approach;
at 200 ft the screen is a flat HD panel, and items float just above their shadows; at 250 ft it
is a pane of frosted glass;
at 300 ft your torch casts soft shadows from walls and monsters; at 350 ft letters are bold near
you and thin at the edge of sight; at 400 ft anything that moves leaves a fading afterimage; at
450 ft each wall is drawn from tiny copies of the squares around it; and at 500 ft the walls lean
toward Enki and take on the blue-green of deep water, the light bends around him, and his letter
stands huge behind the glass. Arriving on a new level is the one loud moment, and each era reveals
the level its own way. The effects work on the letters themselves: nothing moves behind the text,
and the text is drawn last so it stays sharp. `F` (or a reduced-motion setting) calms the motion
further.

## The descent

Each level is a place from the old stories, met in the order a traveler would meet them:

| Depth | Place | From | Its look |
| --- | --- | --- | --- |
| Town | Eridu | Enki's city, built over the Abzu | grows with your level (below) |
| 50 ft | The Reed Marsh | Eridu's marshes; Enki warned Atrahasis through a reed wall | reeds along the walls |
| 100 ft | Ganzir | the gate of the underworld | seeping water pooled along the walls, and a gentle drift |
| 150 ft | The Seven Gates | Inanna's descent | worn blue-gray stone and a dim slate floor; dream walls move with your light |
| 200 ft | The Road of No Return | Ištar's descent | weathered sandstone, drifting ochre sand and a faint windblown grain |
| 250 ft | The River Hubur | the river between the living and the dead | moonlight of Sîn |
| 300 ft | The Path of the Sun | Gilgamesh's twelve double-hours in the dark | dust in the sunset of Šamaš |
| 350 ft | The Garden of Jewels | the trees of carnelian and lapis at the end of that road | moonlit lapis and teal with sparse gold; Dumuzi's dream moves the walls with distance and light |
| 400 ft | The Waters of Death | Urshanabi's crossing | black water, bitumen and ink |
| 450 ft | The House of Dust | Irkalla, where the dead eat clay | falling ash, basalt |
| 500 ft | The Abzu | Enki, and the me | sweet-water channels, cyan on navy, and Dumuzi's dream |

The Road of No Return keeps its sand warm and its wall faces pale, with darker rock behind
them. A faint, still sand grain lies beneath the map; items keep their own colors. The lab’s
Sand drift floor setting switches that grain to Plain for comparison. Clean display removes it.

Each depth has its own graphics era, and on top of it a floor-and-wall look and a screen grade
(`src/game/style.ts`), blended part way so monsters keep their colors. Eridu's look grows as you
level: the town as it has always been drawn, then courtyards in the late sun (level 5), gardens
climbing the walls as in Dilmun (10), the holy city under the stars (15), and lamps in every
doorway (20).

Three depths wear Dumuzi's dream: 150, 350 and 500 ft. Floor and wall letters lean a little,
and walls beyond your light slump away and slide off the tablet, coming back as your light
reaches them. Items, creatures, doors and stairs stay upright on their own squares. The Seven
Gates use quiet blue-gray stone, with no rainbow, gold procession or square arrival overlay.
The palace relief and rainbow necklace remain optional lab experiments.
Going down a stair, the new level's letters fall into place from the old one's; a word of recall winds the new place in on a slow
spiral.

The game lives at `/games/naqbu/`; the old `/games/umbral/` links redirect there. Saves and
settings keep the `umbral` name inside, so runs from before the rename carry on.

## The title page

The title is lettered in stylus wedges. The original roguelikes are credited in turn at the
foot, with links to the MIT License and privacy page. Settings, Item guide, Ambient and Saves
are available from the title. A key finishes the opening animation; reduced motion skips it.

**The story.** After the character screen, before the first descent, a short story page, a
paragraph at a time: Enki has taken the me into the Abzu; go down ten levels and take them back;
your class and what you carry; your personal god, if you worship one; and what passes to the next
of your line. Each paragraph sits in the middle of the screen under a few glyphs of its own, with a
dot for each paragraph below. The first settles out of scrambled script; Enter, Space or → shows the
rest, then turns the page, which redraws a row at a time as the reed marsh does (← turns back, its
letters flapping). Tab skips to the descent, Esc goes back to your character. A first death tells what passes
on the same way ("The house stands"). Only the first levels' transitions are used, so the deeper
ones stay a surprise. On a wide screen the camera frames the page close; a phone has Back, Skip and
Next (Begin the descent on the last).

**Attract mode.** Left alone on the title for half a minute, the game behaves like an arcade
cabinet (`src/attract.ts`): a short demo, the game playing itself at one depth after another (the
next one each round), labeled along the bottom; then the title again. The label keeps the foot of
the screen to itself: on a full-width screen the demo's two message lines make way for it, and on
a phone the map stops above it. Any key or tap ends it at once and only wakes the
screen. The demo is never saved, and your deaths, wins and estate are put back as they
were. Calm visuals, a reduced-motion setting and a hidden page keep the title still. `?attract`
on the address starts it after 3 seconds, for testing.

## In the game

**The town** is laid out afresh for every hero, heirs included, and stays the same each time you
come back up: a plaza with the way down at its heart, and the buildings in two rows facing it, in
pairs that belong together (the General Store beside the Temple, Home beside the Bank, the Armory
beside the Weaponsmith, Alchemy beside Magic). It has six shops, a Bank and your Home, and a lot at
one end of the plaza that may hold a Black Market, an Enchanters' Guild or a Sage who identifies
potions and scrolls; it changes hands whenever the town restocks. A walk across town is not
stopped by the townsfolk coming into view. Shops open with starter gear and stock deeper and
better-enchanted goods as you level. Spend enough in one shop and it lowers its prices and widens
its stock. The Bank keeps your gold safe from thieves and its vault can be upgraded. Shops restock
and the Bank pays interest when you come back up from a new deepest level, so a quick trip down
and back is not free money. Your Home stores items, and you can buy more shelves there, a bigger
pack (22 slots, then 26, 30 and 34; scrolls take no slot at all, so they are worth a little more
than potions, which do), and an obelisk of black stone (▲) that stands beside the door and sends
you straight back down to where you last came up from, once you have read a Scroll of Recall (each
hero wakes it for themselves). The house keeps all three for your heirs.

**A victory** raises the house's stele (◆) in the plaza, a narû cut with the names of the house's
victors, and the story is told again, harder: on each later telling (Tablet II, III and so on, up
to five) every level draws its monsters as one at least two levels down per victory does (on
Tablet II, 50 ft and 100 ft draw them as 150 ft does), they have 15% more hit points and strike 10% harder for
each victory, and experience comes 10% faster. An heir of a victorious house starts strong, and the
first floors are a fight again. The heir hears which telling it is on stepping out of the house.

**The Kigal.** (Sumerian *ki-gal*, the Great Below of Inanna's Descent, whose lady is
Ereš-ki-gal.) Slaying Enki no longer has to end the run: on the victory screen, **Go on**
(G) carries the me home to Eridu, where the Ganzir (▼) now stands open in the plaza. In Inanna's
Descent the Ganzir is the gate of the underworld; here it opens onto an endless descent beneath the
Abzu. It eases in: levels 1 and 2 hold what lives at 300 ft, every second level after holds deeper
kinds, and the deepest come from level 7 on. Each level is harder than the last (12% more hit points and 8% more
force a level, a few more monsters), pays more experience and better gear (a bonus of half the
level), and is built in the likeness of a place above, 50 ft to 450 ft and round again. The stairs
go on down; level 1's lead back out through the Ganzir, and recall works as anywhere. The Ganzir
remembers each fifth level the house has passed and opens there too, and it stands for heirs.

For the brave, the Ganzir also opens **the brutal way** down (`3`): the deepest kinds from its
first level, hit points and force climbing twice as fast, twice the extra crowd, half again the
experience and twice the gear bonus. The status line reads **Brutal 3 · 650 ft** (the ordinary way, **Kigal 3 · 650 ft**: the Kigal goes on below the Abzu at 50 ft a level). It lasts until
the hero is back in town, and the house keeps its record and gates for it apart (`4`). A tip in town points
the Ganzir out after a victory, and to each heir until the house has gone below.

Light comes in three kinds: the wooden torch, the brass lantern (one square farther) and, deep down,
the Nūru stone, which glows of itself (nūru is Akkadian for light) and reaches farthest.

The town's buildings show a little life, and more as you level: a wisp or two rising off the
magic shop's roof, then a bubble from the alchemist's, a warmer temple sign and a glint on the
bank's. Calm visuals still them.

**The side panel** shows your name, your rank as a title ("the Swordsman": Moria names a rank
for each class at each level; the class itself is on the line below, "Human Warrior"), and each
measure as its own kind of bar, so they read apart at a glance:
progress to the next level is a thin rule under your level (no experience count), health a solid bar, spell points pips, and food a
shaded fill with a word for how fed you are (Full, Fed, Hungry, Weak, Starving). Each monster in
view has its name drawn as its health bar: the letters still lit are the health it has left.
Timed effects on the status line carry a pip for every five turns remaining. Below the monsters in view, the rows
left over list your consumables (PACK): potions, scrolls, food and wands with how many you have;
a click uses one (or aims a wand), and one worth a second look, like a Word of Recall, opens its
About box instead.

**The dungeon** levels are a little bigger than the screen (88×34, eleven to fifteen rooms); the
view follows you, jumping half a screen when you near its edge. Each level hides one or two **secret rooms** behind doors that
look like wall. Walking into one finds it for certain. Every spent turn can also notice a door
within sight and light: at distances one through four, the chances are 16%, 4%, 1% and 0.25%.
Waiting or resting raises these to 40%, 10%, 2.5% and 0.625% for that turn; Šamaš doubles them.
Walls and darkness still hide doors. Discovery stops automatic travel, and menus spend no search rolls.
Secret rooms hold better loot. Stopping on a
staircase asks whether to take it, so there is no stairs button: Enter (or `>` / `<`) goes, Esc
stays, and any other key just walks off. `5` acts where you stand: it picks up what's there, uses a
shrine or takes the stairs; otherwise it fires at the nearest foe you have a clear shot at (with
the ready launcher or wand, or with nothing ready, the āšipu's last aimed incantation, or the
cheapest they can afford, else the weakest wand in the pack that has charges), eats when you are hungry and nothing hostile is in view, or waits, which
also searches for secret doors around you. A tap on a far square walks the straight line to it. A word
of recall pulls you up or down after a random delay, as in Moria; the status line counts it down.
A hero who dies of poison or hunger on the turn the recall would have come stays where they fell:
the turn ends at the death, and the tombstone names that place.

**Loot** is graded common, fine, rare, epic or legendary by depth and enchantment. The dungeon is
where the best gear is: weapons and armor turn up there more often than they used to, lean toward
the depth they are found at (an old starter piece is rare deep down), and are more often enchanted,
by more the deeper they lie, now and then a great deal more. A simulated descent went from about
0.6 weapon or armor upgrades a level to about 1 (two to nearly three times as many from 300 ft
down), and from one legendary find in six levels to one in three (`LOOT` in `src/game/game.ts`,
held there by `tests/loot-curve.test.ts`). Six kinds are found only in the dungeon: the hassinnu
axe, the lamellar coat, the šibirru rod, bronze scale, the mittu mace and lapis mail.
Legendary means exceptional for where a piece lies, so its bar rises with the piece's depth, and no
shop sells a legendary piece. An item's name
takes its tier's color, rare and better glyphs shimmer, and epic and legendary items sparkle on
the floor. A carried item that beats what you have equipped is tagged `upgrade`, and the game tells
you when you pick one up. Anything worse than your gear, used up or known to be bad goes in the
Junk tab. You pick up gold, potions, scrolls and charged wands (but not a kind you know is bad), ammo for
any launcher you carry, anything that stacks with what you already carry, and gear better than
anything you own, just by walking over it, and an upgrade goes straight on, found or bought. The
ranged slot keeps its tool: a wand only replaces a wand, and a sling, a bow and a crossbow each
upgrade on their own line, so a better bow replaces your bow and never your sling. When the
launcher in hand runs dry, the best one you carry that has ammunition comes to hand at no cost in
time, on the last shot or the next `f`. Healing potions climb with depth: Cure Light Wounds thins
out below 200 ft and Serious Wounds below 350 ft, so most healing found from 450 ft down is
Critical. When one goes on, its object turns once in a small "Upgrade" frame near you,
colored for its tier (a common find stays quiet, a legendary one is gold), unless a monster is
in view. A phone briefly widens its view to fit the whole frame, then returns to the saved zoom.
A glint runs once around the frame, the name settles into the caption, and a rare or
better find throws a few sparks. A click or tap on the frame puts it away, and the map under it
does not take the tap. Shops tag the pieces that would beat what you own, and `I` in a shop (Your
pack, on a phone) shows your pack and loadout without leaving. Every kind of item has one turning
object of its own (`src/anim/item-shapes.ts`), also shown under an item's About box; armor turns
as what it is: a robe, a leather jerkin (studded or not), a scale coat, a mail shirt or plate.
Each About opening starts that item's turn again. The lab shares its frame placement, including
the space needed for item actions and optional Recall help.
All armor, including robes, uses `[` on the map. Blades use `|`, bows, crossbows and slings `}`,
ammunition `{`, and wands `-`; their names identify the particular item.

**The item guide.** `G` on the title (or Item guide in the menu), `/` in play or in a shop, and
Item guide under More on a phone open a text screen of every kind of item, a section at a time:
potions, scrolls, wands, weapons, armor, light, ranged and food, each with what it does
(`src/game/itemGuide.ts`). `Tab`, the separate side arrows or `1`-`8` turn the section;
tapping the section label does nothing. Simple gear uses compact lines such as “Patru dagger • 1d4”.
Long sections keep whole items on pages, with Earlier/Later below; Esc goes back where you were. Potions and scrolls are listed by their true
names: which color or title is which still has to be found out each run.

**Hunger, in meals.** A ration is a meal (2500 turns of food), a slime mold about half of one, and
you hold three at most. Time eats a point of food a turn (two while hasted), and healing eats
more: your whole health back costs half a meal at any level, and all your spell points a quarter.
So a long rest empties you: from nearly dead to whole is about two thirds of a meal at level 1.
Resting stops when you get hungry (eat, and rest again), will not start while you are hungry, and
says as it begins about how long it will take and what it will cost ("You begin resting: about 165
turns and a quarter of a meal, unless disturbed."; or that hunger will stop it first), worked out
from the same healing rules. A monster coming into view, a blow or a noticed secret door ends it
early. It says when it ends how many turns it took and what it cost. The side panel shows a diamond for each
meal you can hold (full, partly eaten or gone) and how many meals are in you; you are Hungry under
two fifths of a meal and Weak, and no longer healing, under an eighth.

**Eridu remembers you.** Come back to town after going deeper than ever before and, now and then,
someone runs up through the crowd with a gift: a piece that beats what you own, or two strong
potions they name for you.

**Visitors.** From 100 ft to 450 ft, about one level in six has someone from Eridu set up in a
room. Walk into them to trade; nothing harms them and they never come to you.
**Tappūtī the Perfumer**, down from the Alchemy Shop with her still (the real Tappūtī is the
first perfume-maker named on a tablet, about 1200 BC), distils three Cure Light Wounds into a
Cure Serious, or three Cure Serious into a Cure Critical, for nothing and as often as you like.
She also gives three services before she packs up: rework Salt Water or a Spoiled Potion into a
real potion (20 gold plus 15 a level down), name an unknown potion by its smell, and bind two
different wands into one. A fused wand (Stench Darts, Forked Missiles, Hailstones, Foul
Lightning, Freezing Fog or Storms) fires both bolts and both looks at once, holds a third of the
two wands' charges, and one zap in eight bucks back at you for half. A fusion does not outlive
its maker: the family home keeps none for an heir. **Ili-iddinam the smith** forges once, for 60
gold plus 30 a level down: what you wield or wear keeps its form and takes the better bonuses of
itself and a piece from your pack; one time in eight the metal cracks and the pack piece is lost.
**Puzur-Aššur the tamkāru** has a caravan from Assur: he buys what you carry and sells healing,
food, ammunition for your launcher and a few deeper pieces at caravan prices (30% over list). A
**Merchant's Letter** (sometimes at the General Store) calls him to wherever you read it.
Very rarely a clay tablet addressed to Ea-nasir lies in the dungeon. It is about copper. It is
not addressed to you, so reading it never uses it up; Ea-nasir keeps the Magic Shop, and `P`
there hands it over. He turns it face down and charges the house a tenth less from then on, for
its heirs too. Copper is not mentioned.

**Who comes for you.** About a third of a level's monsters are awake when you arrive; the rest
sleep until they see you within ten squares or you come within three. An awake monster comes for
you only while it can see you, can hear you within twenty steps along the passages (`HEARING`), or
after you have hurt it; a friend bringing a gift always finds you. This follows Moria, whose
monsters act only within their area of effect or in your sight, and Angband's hearing. A fight
brings the neighborhood, not the whole level.

**The deep pushes back.** Four rules ask more of players who know the game, and leave 50 and 100 ft
mostly as they were:
- With an awake enemy beside you, taking the stairs costs the round, and it strikes first, as in
  Moria. Stairs are still an escape, but not a free one.
- From 150 ft, now and then a monster arrives on the level, awake, out of sight and 12 to 20 steps
  away (about one in 250 turns, up to half again the level's first count), so a long rest has a cost
  (`WANDER`).
- The noise of a fight carries: a hit can wake sleepers within three squares of the one struck, from
  8% at 50 ft to 32% at 450 ft (`NOISE`). A sleeping group is no longer picked off one at a time.
- The edimmu (300 ft) and the etemmu (400 ft) cast a magic missile, the etemmu as well as
  confusion, so the middle depths can reach an archer standing off.

**Monsters and spells look like themselves.** Every monster wears its own style on the map (a tint
or pulse on its letter, marks on the walls and a tinted floor where it passes, a few particles),
and spells and wands play their own look: Girra's fire trail, Adad's lightning, the Light of
Šamaš, the Seal of Asalluhi, frost, a poison cloud, Gula's healing bloom. An identified potion or
scroll decodes its name on the message line; a shop's door, the tombstone and the town as a run
begins arrive as a letter morph; at 200 ft a road draws itself away into the dark. Above
the letters, a spell may bend the glass for a moment (a brief gravitational lens) and lay its marks
along a spiral, drawn out from the caster or in to the target (`src/anim/spell-flourish.ts`); a
monster that blinks or summons shows its spell too. The floor always reads as `.` and a wall as
`#`: looks and marks only tint them.

**Gear names** use the Akkadian or Sumerian word where one is attested, with an English noun after
it so you can tell what it is: a patru dagger, a šukur spear (Sumerian), a pāšu axe, a kakku mace,
an anbar blade (Sumerian for iron), a qaštu bow, a kusītu robe and a siriam coat (leather
reinforced with metal). Enchanted gear earns an epithet, and its letter changes color on the map
and in the pack while the name keeps its tier's color. A weapon or launcher with more to hit is
keen (silver-blue), one with more to damage is cruel (red-bronze), and one with +3 or more to both,
neither more than twice the other, is dread (crimson). Enchanted armor is warded (gold). At
legendary tier the epithet gives way to a name from myth that suits the weapon: Šarur (Ninurta's
talking mace) for a mace, Gilgameš's for a blade or an axe, Ninurta's for a spear, sling or
crossbow, Marduk's for a bow, and Melammu, the radiance of the gods, for armor. A few pieces take
their own story's name: the šibirru rod becomes Šargaz (Ninurta's other mace), the mittu mace
Marduk's, and the hassinnu axe and leather armor Enkidu's (the axes cast for him, the skins he
wore).

**Two classes.** The Warrior gains extra blows and strength as they level, deals 10% more damage with launchers
and 10% less with wands. The āšipu deals 20% more wand damage. The āšipu, the
Mesopotamian exorcist-priest, has fewer hit points and one blow, but gains spell points and learns
incantations (`c` to speak one): fire, the Seal of Asalluhi (the god of exorcism, and Enki's son,
at level 3: healing and the cure for poison), the Light of Šamaš, Namburbi (the Babylonian ritual
of undoing), the Word of Marduk and the Net of Ningirsu (both at level 9), the Gaze of Šamaš, a
banishing, Maqlû (the Burning), Bīt rimki (the Bath House), Udug-ḫul (at level 20) and the Word
of Ea. The storm-bolt, Maqlû's bolt, the banishing and Udug-ḫul grow with level; Udug-ḫul strikes
demons and the dead twice as hard, the asakku, the gallû and the walking dead among them. The
incantations list remembers the last one spoken: Enter, or its Again row, speaks it again.

**The guardians of 100 ft**, Urmahlullu the lion-man and Kusarikku the bull-man, walk at your
pace, but from two to five squares off in a clear line they give a tell (a crouch, a lowered head,
and a Step aside! cue) and spring on their next turn. Still there, you take their blows twice as
hard; stepped out of the line, they land where you stood and stumble for a turn.

**Making a character** takes four short pages, like Angband's birth screens, turned with Next and
Back (a split-flap): who you are (Warrior or āšipu), what you carry (two pairs of weapons), whether
a god speaks for you (No god, or one of eight), and your name, typed into a real field over the
terminal's name box or rolled from names in the old records (Ea-bani, Enheduanna, Ibni-Marduk and
others). Leave it blank to be Wanderer; the name page says other players see the name only if
you post scores. A digit or the arrow keys pick a page's choice (`0` is No
god); typing a letter on any page goes straight to the name page and keeps the choices so far. A Warrior starts with a short sword and sling, or a dagger and
bow; an āšipu chooses a tamarisk staff (bīnu, the pure wood of the exorcist's rites) and a Wand of
Magic Missile, or a dagger and bow. A launcher comes with twenty matching shots, the wand with its
own charges, and each pair with a healing potion (two for the āšipu), a torch, food, a Phase Door
and spending gold. The sling
starts with stronger melee gear for a Warrior; slings fire iron shot and bows fire arrows. `Tab` moves
between accessible controls; digits typed in the name field are part of the name.

**Inheritance (zittu).** When a run ends, the family home, whatever is in the bank and a share of
the experience wait in this browser for your next character, the way the House of Egibi passed
estates down on inheritance tablets. After a death, any key on the tombstone (Your heir, on a
phone) brings the heir out of the home's door into an Eridu laid out afresh, in the same save: the
same class and god, the name with a numeral after it (Ea, then Ea II, Ea III), the house as it was
left, its shops and their regulars, the shelves at home and what is on them, and every potion and scroll
the family has learned to tell apart. The heir finds the gold on deposit and starts with some of the
training (10% of the experience by default, or 5%, or off; experience earned past level 15 counts
half, since those levels cost twice as much); what the dead hero carried is lost with
the body, so bank before a dive. Shops restock for the heir, and the heir's own descents earn the
next interest and gift. Esc on the tombstone goes to the title instead, and the next new game
takes up the house the same way (a shared seed builds its own town). Both rules are on the Settings
screen (`S` on the title), next to Reduced motion and effects and Event labels.

You can also retire a living character: Save and quit, then choose New game on the title.
The saved character's bank balance, share of experience and family home pass on under the same
rules, without counting a death. This replaces the current run, so the title asks first: it names
the saved hero, says what passes on and what is lost, and offers **Yes, start a new hero** or
**No**. Nothing is replaced until the new hero steps into Eridu; backing out of making a
character leaves the saved run as it was. Export first, or save into a slot, if you want to
keep a copy of that particular hero. Inherited experience means experience points, not a
percentage of the old character's level or equipment.

**Save slots.** The title's **saves** (`V`) keeps five whole saves in this browser, each holding
the run in progress and the family record, labeled with the hero, level, depth and time. Saving
into an empty slot happens at once; saving over a slot, loading one (it takes the place of this
browser's run and record) and deleting one each ask first. Slots stay in this browser; a file,
below, is what travels.

**Save files.** Settings can export the game and the character to a file (`7`): the run, if there
is one, and the record kept across runs (deaths, wins, the inheritance rules and the estate
waiting for the next hero). Exported during play (More → Settings), the file holds the living hero
as of that turn, not the autosave from a few turns back; from the title it holds the run saved in
this browser. `8` loads such a file, after checking every part of it
and asking first, in place of this browser's run and record, so a run can move to another browser
or be kept as a backup. A successful load returns to the title, where Continue opens the imported
run. A damaged file leaves the saved game alone, and so does a file whose hero is dead (no health
left): it is refused with "That save's hero is dead, so there is nothing to play." A failed Save
and Quit keeps the living hero open so you can try again. A notice about a load is written on the
terminal's last rows, wrapped to the columns in view, and stays long enough to read.

When a run ends, the family record (the death or the win, and the estate) is written before the
finished run is cleared. If the record cannot be kept (a private window, or storage is full), the
last save of the run stays where it was and the tombstone or the victory screen says so: "The
family record was not saved (a private window, or storage is full). Your last save was kept." A
reload then finds that save and not an empty slot with nothing passed on. The title's demos and watch-mode runs never replace your save or
change the family's record. The format is `src/core/savefile.ts`.

Backup filenames identify the hero, the saved floor (or town), and the UTC time, including
seconds and milliseconds: `naqbu-samas-200ft-2026-10-05T04-15-01-123Z.json`, for example.
A file without a saved hero is marked `family`. The export notice says **Download started**
and identifies the saved hero and place; check the browser's downloads to keep the file.

To make a backup during a run, use **More → Save and quit** on a phone, or **Ctrl+X** on a
keyboard. On the title, open **Settings → Export game and character** (`S`, then `7`). Keep
the downloaded file. Close Settings and choose **Continue** to return to the same hero.
To restore the file later, use **Settings → Load game and character** (`8`); loading replaces
the run and family record currently saved in that browser.

**Gods and shrines** is an optional variant, off by default so the game plays like the original.
Choosing a god on the third page of making a character turns it on, and No god turns it off;
Settings has the same switch, and the two always agree. It is an experimental addition, optional, and not
from the originals. Combat, health, armor and light gifts use percentages, so stronger gear and
later levels make them stronger too. Ištar adds 20% to melee damage; An adds 20% to maximum
health, including health gained at later levels. Permanent shrine gifts stay with the hero when
equipment changes. Shares add before rounding up to whole points; a 10% accuracy gift turns
a 50% hit chance into 55%, with the usual 96% ceiling. Gula's faster recovery still helps at
advanced levels. Her prayer restores half your maximum health; Šamaš and Nergal strike for a
share of each foe's maximum health. Šamaš also reveals terrain within twenty squares and
grants a twelve-square light radius for sixty turns; walls still block sight. More → Your god
(or Help → Descent guide → Your god) explains your current gift, prayer and cooldown.
Ištar's twenty-turn Fury adds 20% melee damage, hit chance
and armor without changing potion blessings. Flat shrine gifts earned in older saves keep
their existing bonuses. Every Mesopotamian had a personal god who spoke for them to the great gods;
with the variant on you pick one of eight (Šamaš, Nanna-Suen, Ištar, Gula, Nabû, Nergal, Nidaba
or Ninurta), for one gift that is always on and one prayer (`p`) that comes back after a long
while. Nidaba's two rations can join a stack in a full pack; if they will not fit, she asks you to
make room, leaving the prayer ready and spending no turn. About half the levels keep a shrine to
another god, which grants one boon for an offering of gold. The field guide lists them all.
Every shrine also carries an omen, read the way a bārû (diviner) read one, shown when you step
on it: "if the clay giant of this level falls by your hand, Ningišzida will harden your armor",
or a number of anything on the level. Fulfil it before leaving and the god grants the boon
without an offering; a god with nothing to give you then fills the bowl with the offering's
worth in gold. An offering and an omen share the bowl: whichever comes first closes the other.

**Town dogs** become tame when you approach them instead of being struck. They remain in town,
`D` becomes `d` with a brief celebration. They follow with changing distance, pauses and wandering. Walking into a friend nudges it ahead; if blocked, it swaps into your old square. Attempted ranged or spell damage
also befriends them; taming gives no kill credit, experience or loot. A saved town remembers
its tame dogs. Towns regenerate on dungeon returns, so individual dogs do not follow a descent.
Dungeon jackals remain hostile.

**The Serpent** that ate Gilgameš's plant of youth while he bathed waits at 450 ft: fast,
venomous, quick to slip away, and once in a fight it sheds its skin and is whole again.

**Enki** waits at the bottom, in the Abzu, with the me. He is a trickster: he raises images of
himself out of the water, which splash away when struck, and he trades places with you. He has a
god's share of hit points: the fight at the bottom is the longest in the game.

**Letters** follow Moria's own table where it has one: townsfolk and priests are `p`, giants `P`,
minor demons `q` (utukku), the great demons `B` (Pazuzu, Lamashtu, Nergal), ghosts `G`, vampiric
dead `V`, wraiths `W`, snakes `R`, jellies `J`, the jackal `j`, young dragons `d`, the rock-demons
`X` and Enki, a water spirit, `E`. Hybrids (the bull-man and lion-man) take Angband's `H`.
Weapons follow Moria too: blades `|`, spears and axes `/`, maces `\`.

**Ranged combat** uses one slot for a launcher or a wand. **Ready ranged** (`W`, also under More)
shows the current tool and carried alternatives with matching ammunition or charges. Choosing
the current item or cancelling spends nothing; swapping costs one turn and no charge. `w` still
accepts all equipment. Fire (`f`) uses the chosen tool; `v` chooses a one-off shot and `a` aims a
carried wand once. Slings
fire iron shots, bows fire arrows and crossbows fire bolts, and a launcher multiplies its ammo's
damage. Most shots land where they stop and can be picked up again. The Weaponsmith sells ammo in
bundles of ten.

## Phone controls and screens

**On a portrait phone** the map is framed between a status strip (messages, health, food, depth
and gold) and a pad with six actions: Fire or Cast, Read and Quaff above Rest, Pack and More.
Read and Quaff show the map's scroll and flask pictures. Landscape uses the same D-pad and six actions in left and right thumb docks, with a wider map between them. It does not bring back the old command rails or shrink the desktop sidebar into the middle. Portrait keeps its layout and saved zoom.

On an iPhone Duo propped open like a laptop (the iOS app only), the map takes the half above the fold. The status strip, the context button, the pad and the six actions sit on a black base below it, and every menu, reader and the title page is framed there too, with the short-window 20-row pages. Nothing you can tap sits in the crease, and a tap there does nothing. Held like a book, the map takes the half right of the fold, with the actions at its foot and the context button beside them; the left half shows the stats, the last eight messages (tap them for the full log), what the hero wields and wears, and the pack, above the pad. Tapping a pack line opens that item's card (it never uses the item), and every menu, reader and the title page is framed in the map's half. Closed or fully open, the phone keeps its ordinary portrait or landscape layout. Every action is the same in each pose.
Fire, Read and Quaff gray out when you have nothing usable for them. Cast still opens the
incantations when spell points are low. Pray takes Rest's place when your personal god's prayer
is ready; Rest stays in More until the prayer is used. A context
button appears just above the actions when where you stand offers something: stairs, an item, or
food when you are hungry. The pad's center does the same thing (it is what 5 does), and shows it. The pack, an item's details, incantations, shops, help, the item guide and Settings are text in the terminal, laid out narrow, with navigation and action targets inside the terminal; each arrives as a letter morph. A tap on a pack item chooses it and the terminal footer offers what to do with it. Pack items, shop wares and incantations have outlined, thumb-sized
targets; names, prices and notes stay together, with arrows below to turn the page. Each tab
label is its own target: a tap on Gear opens Gear, and a shop's Buy or Sell switches to it. Shop
tabs return to the first page. The buttons along the bottom (Prev, Next, Close) sit inside the
box with a clear row under them. Drop, Junk and Sell list the lowest sale value first; Junk and Drop
show each item’s sale value. **Equip** puts a carried wand, bow, crossbow or sling in the ranged
slot; **Aim once** uses that item without changing the equipped one. Canceling the aim spends
neither a turn nor ammunition. **Drop** returns to the same pack tab and page, ready for the next
item; a stack says **Drop one** and stays selected while some remains. Each drop still takes a
turn, and death or an interrupted journey takes precedence over the list. Pack uses a backpack icon. Help and other reading screens scroll. Screen readers get the same
choices as buttons. More uses two columns in the terminal: Look, Help, Item guide, Zoom, Reduced motion and effects,
Clean display, Event labels, Tutorial hints, Refresh App, and Save and quit, with pickup, Fire or Rest when relevant.
Messages opens from the message strip. Title, name, story, tombstone and victory controls are
also drawn in the terminal. Making a character turns four pages (class, gear, god, name). The
name is typed into a real field laid over the terminal's name box, which iOS Safari needs; every
other choice stays in the game. Back, Skip, Next and Close are real terminal targets;
tapping an unrelated part of a reading screen does nothing. A finger's tap on one of them is
finished when the finger lifts: the mouse press and click a browser sends after a tap are refused,
so they cannot take focus from the control a closing screen returns it to, nor press a gameplay
button that comes back under the finger (on a 360 px phone, Close lies where Read returns). Hidden semantic controls preserve
screen-reader and keyboard access. Tall portrait menus use 30 rows; short windows and landscape menus use 20
rows with additional pages, so their lettering and targets stay readable.
`scripts/phone-shots.mjs` photographs them.
The [short-window review](compact-window-2026-11-05.md) records compact
browser checks and the separate remaining cover-device gates.

**Messages** opens with `M`, `Ctrl+P`, the desktop's **M messages** command, or a tap on the
phone's message strip, marked `≡`. The reader wraps every word in the retained log: up to 200
messages during play, with the newest 80 kept in a saved run. Use ↑/↓ or the wheel to scroll,
Page Up/Down for a page, Home/End for either end, or tap Earlier/Later messages. Escape closes
the reader; reading spends no turns. The phone has a paged terminal reader with Earlier, Later and Close targets. Explain links appear beside their messages.

Relevant hunger, ammunition, pack, recall and spell-point messages offer **Explain**. Tap the
link, use its number (1–9), or reach its button with Tab. A short note explains that event;
Back returns to the same place in Messages. These Naqbu notes do not reveal unknown items.
The log and its notes keep the terminal lettering. Shops, the pack and reading screens use short,
stationary fades: 0.2 seconds to open a popup, 0.16 to close or replace one, 0.14 to change a tab
or page, and 0.24 for a reader such as the log, guide or Settings. Only a character or color
that changes takes part; unchanged borders, headings and map letters stay still. A box over the
map also limits the fade to its own edges and separate buttons. Phone menus may clear the map,
but none of these screens shatters, zooms or throws letters around. The idle title's demo and the
return from it keep a 0.32-second split-flap; rare arrivals and reward frames keep their own effects.
The next key or tap finishes the current transition and acts
immediately; Reduced motion and Clean display cut straight to the text. While reading, the depth
keeps its look (its graphics era, its colors and whatever stands behind the glass), while its
camera motion, lenses, flashes and ground grain ease away so the text holds still, and come back
when you close it. The familiar message strip and map keep their places during play.

Tap-to-travel routes around shop, Home and Bank entrances unless that entrance is the chosen
destination. It also walks around visible townspeople when there is room; an occupied or
unreachable destination stops the trip safely. A direct adjacent tap still talks, attacks or
tames as usual, and ordinary dungeon doors can still be opened along a route.

Repeated taps on mobile controls do not invoke browser double-tap zoom. The map retains its own camera-zoom gesture.
Rotating or resuming the app cancels unfinished contacts, holds and pinches, stops automatic
movement, and remeasures the controls as the viewport settles. The touch layout is chosen before menu targets are drawn in either orientation. Landscape measures both thumb docks before framing the map; rotating never overwrites the saved portrait zoom.

**Settings** uses single-line choices, with values on the right and full-height tap areas. Under
each name is a note saying what the setting does (one line on a wide screen, up to two on a phone).
The lines are Heirs inherit bank gold (`1`), Heirs inherit experience (`2`), Reduced motion and
effects (`3`), Event labels (`4`), Clean display (`5`), Gods and shrines (`6`), Export (`7`), Load
(`8`), Tutorial hints (`9`), Refresh App (`R`) and **Privacy policy** (`P`), which opens the
privacy page outside the game. It
shows six choices per page, or three on a short touch window so every choice ends above the navigation buttons. **Refresh App** is available there (`R`) and in
the phone's More menu. It saves an owned live run before checking the network and again before
opening fresh app HTML. If saving or the network check fails, the current game stays open;
a failed save in More offers **Export game**. Refresh leaves saved games, family records and
preferences in place. After it opens, Continue resumes the saved hero. No service worker or
origin-wide cache deletion is involved. The app also looks for a newer release when it comes back
on screen, after 15 seconds and every half hour: on the title it opens the new build at once, and
during a run it says once that one is ready, so an installed app no longer keeps an old build all day.

**With a mouse** the wheel zooms toward the cursor, and a trackpad pinch does the same without zooming the page. Dragging pans the view; a click that does not drag still travels, attacks or uses a menu. The first descent into the Reed Marsh opens closer around the hero while its walls appear; the next input, or four seconds, returns to the zoom you chose. It never changes the zoom saved in this browser. Calm visuals and reduced motion skip this brief focus. Zoomed in during play, the view follows you and recentres when you near its edge. A drag or a zoom holds where you put it until you next step. `0`, or a double-click on empty floor, returns the whole screen, and the zoom is remembered in this browser. Aiming and the stairs prompt keep that zoom. Menus, shops, the title and the tombstone show the whole terminal, as does the view zoomed all the way out. The side panel and the message lines are part of the same picture, so they grow with the map instead of being left small: a modest zoom keeps them on screen when it can, and zoomed in closer a drag brings them back until you step. Calm visuals and a reduced-motion setting cut to the new view instead of gliding.

**Water: a drift and swells.** The view holds still, and nothing the player does tilts it, except
on water (`src/render/swell.ts`, flags in `src/game/style.ts`). At 100 ft, where water seeps
through the gate, a drift: a layered camera sways with the water all the while, leaning one way
and then another, sideways as much as up and down and never in a pattern (`waterAt`), small
enough that every letter keeps to its square (the walls shift under a twentieth of a
square at its far points, and you about an eighth). The water's sway runs across every swell too.
On the heavy water levels (the Waters of Death at 400 ft and the Abzu at 500 ft), now and then, not often, a swell: the view goes to a camera
past the lab's Deep preset, rocks evenly to one side and back, and settles. Swells change only the picture. Loot, gold, monsters and the hero keep their squares; waiting in
real time or choosing a different display preference never moves them. The lab keeps its
explicit item-sliding demonstration. Reduced motion and effects disables water motion.

**Clean display** is a separate switch in Settings and More. It keeps stable, flat glyphs and
plain colors, bypassing CRT distortion, perspective, bloom, noise, letter effects and particles.
It leaves gameplay, discoveries and the seeded random stream unchanged.

**Look** (`;`, or More → Look) pauses commands while you inspect the map. Move the cursor with
the direction pad or arrows, tap a cell, or cycle visible targets with Previous/Next (Tab on the
keyboard). Details opens a readable description; Close returns to the same hero and view.
Unexplored cells, secret doors, disguised monsters and unidentified loot keep their secrets.
Remembered terrain can be inspected, but remembered squares do not disclose unseen contents.


**Descent guide.** Optional hints offer Read and Skip in the terminal: beside desktop messages,
or in a small panel near the phone's hero, included in the camera view. Backups and
inheritance become relevant on reaching floor 4 (200 ft), or returning from the dungeon carrying
at least 500 gold. The invitation waits for the arrival effect and a pause without a visible
hostile; it stays until read or skipped. There is at most one general invitation per expedition.
Full packs or shelves lead to Home advice on returning to town; Home also offers it when an
upgrade becomes affordable. Obelisk advice follows the handled Home lesson and a return with
enough carried and banked gold. Known Recall scrolls and new incantations offer help in their
own menus. After a victory the Kigal lesson points out the Ganzir in the plaza. Lessons use
current prices, capacities and inheritance rules.

Reading stops travel and spends no turns. The backup lesson exports a validated snapshot of the
living hero, even if browser storage fails; the ordinary Settings export uses the saved run.
Finishing or skipping a topic remembers it for the family, including heirs and exported saves.
Settings and More have **Tutorial hints**, initially On. Off clears pending advice; turning it
back on waits for new events. **Help → Descent guide** keeps every topic available regardless.
Old saves need no conversion and do not receive a burst of catch-up hints. Title demos, watch
runs, the lab and Selfawarewolf do not offer these Naqbu hints.

## Seeds and Watch mode

Every run has a seed, shown on the tombstone and the victory screen. `?seed=anything` makes the
next new game that run exactly: the same town, shops, levels and loot. A browser's end screens say
so beside the seed; a downloaded app, which has no address bar, shows the seed alone.

`?mode=ambient` plays a run by itself, for an ambient screen: it explores, fights, rests, picks up
loot, equips upgrades and descends, and starts a fresh run after it dies or wins. Decisions run
at roughly 30% of their earlier speed; walking takes about five steps a second, with varied
timing and occasional short pauses. Rest unfolds one turn at a time. The lab's Walk uses this
same pace. Ordinary player travel and the title's short demos retain their quick pace. Leaving
Ambient from the title's option brings the finished menu back with split-flap letters, without
replaying the falling-script opening. `&chrome=0`
hides every control; with controls shown, any key or tap hands the run to you. It speaks the
site's `ambient-host:v1` protocol (active, reduced motion, muted, density, seed) from
`dr.eamer.dev`, `datapoems.io` and `ambient-time.com`, and pauses every action while the page is
hidden or the host pauses it. Returning never runs a burst of missed turns. A
watching run never saves and never counts toward your deaths or wins.

## Selfawarewolf, the second game

The same engine also builds Selfawarewolf at `/games/selfawarewolf/`, marked in development
in the games catalog and still noindex. Nora has left, and you follow a route through ten places
in a modern night city. Mood changes the interpretation of what you see, from Sunk through Even
to Racing; the medication reserve replaces Naqbu's food clock. The story concept and its endings
are in [docs/chase-concept.md](chase-concept.md).

**Alder Street** has a fixed layout: apartment 3B and its back stairs, a shared courtyard, a broad
street, connected pavements and the existing shops. You start outside the apartment. Mrs. Okafor,
Mr. Lim, Ama, Grace and Sami stay at specific places, alongside the buzzer, Nora's bicycle and the
bus stop. Approach a person or a `?` marker to open a conversation or examine it. Choices work
with number keys, a mouse or touch; Back returns to the choices and Leave returns to the street.
These people and objects are outside combat, give no loot or experience, and remain available.
Travel routes around them unless you deliberately choose them as your destination. The street
has no random hostile townspeople or gift-giving spawns.

Each of the first nine route locations also has an encounter near its entrance: moving boxes,
Marcus at the garage, the poster, Nora's message, Dana at the hospital, a receipt, a letter, your
coping plan and the memory at the pier. Direct quotations and facts remain the same in every
mood; the interpretation around them changes. Grace has a further conversation after the river
path. The existing deeper encounters and the two ferry-terminal endings remain available.

**Journal** is on the title screen, the phone's More menu and `J` during play. Reading evidence
or choosing a conversation records its fact in any mood. Observations of visible encounters are
also recorded while Even, including when you first saw them in another mood. The confirmation is
“Added to journal”; the count is entries. The full journal pages in the terminal on desktop and phone, and only
Close or Escape dismisses it. Entries are saved immediately and remain across runs. Ambient runs
do not write them to your saved record.

Cash, named destinations, modern item descriptions and turning illustrations carry the setting
through the street, shops and equipment. An older save on the original random town moves to the
new street without losing the hero, shop state or loose items. Deeper saved maps remain intact;
missing story encounters are added near their entrances. Both additions use optional fields in
save version 3.

```bash
pnpm build:wolf             # dist-wolf/
pnpm vitest run --project wolf
bash scripts/deploy-wolf.sh # test, build, publish to /games/selfawarewolf/
```

It is a pack, not a fork: `VITE_GAME=wolf` switches `src/game/pack.ts`, and
`src/game/packs/wolf/` lays its places, people, things and words over the engine's data by id, so
fixes to the engine reach both games. A Naqbu build loads the pack's data as empty stand-ins (the
`no-wolf` plugin in `vite.config.ts`), and Naqbu's deploy scripts refuse a Naqbu bundle that carries
any of it.
