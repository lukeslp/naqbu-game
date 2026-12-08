# Saved runs

`save-e1c9ab6.json` was serialized by the engine at commit
`e1c9ab6eb1f94d2cb5eceaf786901f49e8686d99`, using an isolated `git archive` of that
commit's `src`, `package.json` and `tsconfig.json`. It is not a current engine's save
with its version number changed.

The fixture starts an āšipu, grants enough experience to reach level 20, deposits
the starting purse through the bank's normal keys, and waits fifty turns in Eridu:

```ts
const game = new Game({ deaths: 0, wins: 0, lastName: '' })
game.classChoice = 'asipu'
game.newGame('Old Ash', 'save-e1c9ab6')
game.gainXp(4400, true)
game.storeN = 8
game.mode = 'store'
game.key('2')
game.key('Escape')
for (let turn = 0; turn < 50; turn++) game.key('.')
const save = game.serialize()
save.savedAt = Date.parse('2026-10-04T00:00:00Z')
save.counters.elapsed = 5000
save.runId = 'save-e1c9ab6-fixture'
```

Only those three clock/identity fields were normalized before writing the JSON.
The regression restores it with the current engine and plays fifty more turns,
checking the purse, vault, belongings, class, level and terminal drawing.
