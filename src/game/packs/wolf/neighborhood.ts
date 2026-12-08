import { emptyLevel, idx } from '../../mapgen'
import { T, type Level } from '../../types'
import type { EncounterDef } from '../../encounters'

export const WOLF_HOME: [number, number] = [10, 8]

/** A neighborhood the player can learn, with every service on a public path. */
export const wolfNeighborhood = (buildings: { n: number; sign: string }[]): Level => {
  const lv = emptyLevel(0)
  lv.layout = 'alder-1'
  lv.tiles.fill(T.FLOOR)
  lv.lit.fill(1)
  lv.seen.fill(1)
  lv.room.fill(0)
  lv.rooms = [{ x1: 1, y1: 1, x2: 64, y2: 24, lit: true }]
  lv.labels = []
  for (let x = 0; x < lv.w; x++) for (const y of [0, lv.h - 1]) lv.tiles[idx(lv, x, y)] = T.PERM
  for (let y = 0; y < lv.h; y++) for (const x of [0, lv.w - 1]) lv.tiles[idx(lv, x, y)] = T.PERM
  const block = (n: number, x: number, y: number, w: number, h: number, doorX: number, doorY: number) => {
    const sign = buildings.find(b => b.n === n)?.sign ?? 'TO LET'
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) lv.tiles[idx(lv, xx, yy)] = T.PERM
    lv.labels!.push({ x: x + Math.floor((w - sign.length) / 2), y: y + Math.floor(h / 2), text: sign })
    if (buildings.some(b => b.n === n)) lv.tiles[idx(lv, doorX, doorY)] = T.SHOP + n
  }
  block(7, 3, 2, 16, 5, 10, 6)
  block(1, 24, 2, 14, 5, 30, 6)
  block(4, 45, 2, 17, 5, 50, 6)
  block(8, 3, 11, 14, 4, 17 - 1, 12)
  block(9, 45, 11, 17, 4, 45, 12)
  block(2, 3, 20, 12, 4, 8, 20)
  block(3, 19, 20, 12, 4, 24, 20)
  block(5, 35, 20, 12, 4, 40, 20)
  block(6, 51, 20, 11, 4, 56, 20)
  lv.tiles[idx(lv, 18, 5)] = T.DOWN
  lv.down = [[18, 5]]
  lv.labels.push({ x: 24, y: 10, text: 'SHARED COURTYARD' }, { x: 26, y: 17, text: 'ALDER STREET' })
  lv.interactions = [
    { id: 'okafor', x: 7, y: 8 }, { id: 'buzzer', x: 12, y: 8 },
    { id: 'lim', x: 28, y: 8 }, { id: 'clinic', x: 49, y: 8 },
    { id: 'grace', x: 18, y: 13 }, { id: 'sami', x: 39, y: 19 },
    { id: 'bus', x: 59, y: 17 }, { id: 'bike', x: 32, y: 13 },
  ]
  return lv
}

const person = (name: string, scene: string, choices: EncounterDef['choices']): EncounterDef => ({ name, scene, choices, glyph: name.replace(/^Mrs?\. /, '')[0], color: 0xc4d4c9 })
const object = (name: string, scene: string, label: string, reply: string[], fact: string): EncounterDef => ({ name, scene, glyph: '?', color: 0xe1bd82, choices: [{ label, reply, fact }] })

/** Direct speech and evidence stay the same; the surrounding interpretation can change. */
export const WOLF_ENCOUNTERS: Record<string, EncounterDef> = {
  okafor: person('Mrs. Okafor', '{mood: You stop beside the tomatoes. It is hard to meet her eye. | Mrs. Okafor sets down her watering can when she sees you. | Mrs. Okafor has been watching the apartment. She must know something.}', [
    { label: 'Ask about Nora', reply: ['"She left early Tuesday, with her bags. She asked someone to help her carry them."', '"I know you are worried. Give her some room. Have you slept?"'], fact: 'Mrs. Okafor saw Nora leave with her bags early Tuesday. Nora had asked someone to help carry them.' },
    { label: 'Sit on the steps for a moment', reply: ['Mrs. Okafor moves a pot so you can sit.', '"You can sit here a while. You do not have to explain anything."'] },
  ]),
  buzzer: object('Apartment buzzer', 'Two names are still taped beside 3B.', 'Read the names', ['Your name. Nora\'s name. Neither has been crossed out.', 'The back stairs are at the east end of the building.'], 'Both names are still on the buzzer at apartment 3B.'),
  lim: person('Mr. Lim', 'Mr. Lim is bringing the pharmacy sign in from the pavement.', [
    { label: 'Ask about your refill', reply: ['"Your refill is ready inside. Same label, same instructions."', '"If anything is unclear, ask me before you leave."'], fact: 'Mr. Lim has your refill ready at Alder Pharmacy.' },
    { label: 'Ask if he has seen Nora', reply: ['"Not today. I have seen you pass three times, though. Take a minute."'] },
  ]),
  clinic: person('Ama Boateng', 'Ama is on her break outside the walk-in clinic.', [
    { label: 'Ask where to get help', reply: ['"We are open. You can come in and tell us how the night has been."', '"Dr. Imani left a message for you, too. She would like you to call."'], fact: 'The walk-in clinic is open. Dr. Imani would like you to call.' },
  ]),
  grace: person('Grace Adeyemi', 'Grace locks the credit union noticeboard and recognizes you.', [
    { label: 'Ask about your account', reply: ['"We can look at the withdrawals together inside. There is no hurry."'], fact: 'Grace offered to go through the recent withdrawals with you at the credit union.' },
    { label: 'Tell her what you remember', afterDepth: 6, reply: ['"Yes. That was last week. We spoke for a while."', '"We can work out what happens next. One thing at a time."'], fact: 'Grace remembers speaking with you during last week\'s withdrawals.' },
  ]),
  sami: person('Sami Haddad', 'Sami is stacking empty delivery crates outside the all-night store.', [
    { label: 'Stop and talk', reply: ['"Same street, same late shift," Sami says. "Have you eaten?"', 'He shifts the crates out of your way. "I will be here when you come back."'], fact: 'Sami is working the late shift at the all-night store.' },
  ]),
  bus: object('Bus stop', 'A timetable is pinned under scratched plastic.', 'Read the timetable', ['The last local bus has gone. The first morning service is still hours away.', 'A worn bench faces the shops. For a moment the street is quiet.'], 'The local buses start again in the morning.'),
  bike: object('Nora\'s bicycle', '{mood: She left the bike. She left so much. | Nora\'s bicycle is still locked to the courtyard railing. | The bicycle is a clue. It has to be.}', 'Look at the bicycle', ['The lock is intact. The basket is empty.', 'There is no note. A bicycle cannot tell you why she left.'], 'Nora\'s bicycle is locked to the courtyard railing. There is no note.'),
  boxes: object('Flattened moving boxes', 'Boxes lean against the stairwell recycling bin.', 'Read the labels', ['KITCHEN, in Nora\'s handwriting. BOOKS, in another hand.', 'Two empty coffee cups sit beside a nearly used roll of packing tape.'], 'The back stairwell held labelled moving boxes, packing tape and two coffee cups.'),
  marcus: person('Marcus', '{mood: Marcus looks up from the garage booth. You nearly turn away. | Marcus, the garage attendant, opens the booth window. | Marcus saw everything. You need answers.}', [
    { label: 'Ask about Tuesday morning', reply: ['"Her card opened the gate at 4:52. Another car followed hers."', '"She was driving her own car. That is what I saw."'], fact: 'Marcus saw Nora drive her own car out at 4:52 Tuesday morning. A second car followed.' },
  ]),
  posters: object('Your missing-person poster', 'Rain has softened the paper on the underpass pillar.', 'Read the pencilled note', ['Under the photograph: "she\'s ok. please let her be."', 'Every poster on this pillar has your phone number.'], 'Someone wrote "she\'s ok. please let her be" on your poster. All the posters carry your number.'),
  message: object('Unopened message', 'Your phone lights up beside the platform timetable.', 'Read Nora\'s message', ['"I\'m safe. I\'m with people who love me. Please don\'t look for me."', '"Please take your meds. I\'ll call when you\'re well. I love you."'], 'Nora\'s Tuesday message says she is safe and asks you not to look for her.'),
  dana: person('Dana', 'A nurse coming off shift stops by the hospital service doors.', [
    { label: 'Ask how she knows you', reply: ['"You were here Tuesday morning. I sat with you until it was light."', 'She lets you take the cut hospital band out of your own pocket. Your name. Admitted 1:40 a.m.'], fact: 'Dana sat with you at the hospital on Tuesday. Your admission band says 1:40 a.m.' },
  ]),
  receipt: object('Bank receipt', 'A folded receipt has worked loose in your jacket pocket.', 'Unfold the receipt', ['The date is last week. The withdrawals are yours.', 'You remember talking very fast, making plans, and sleeping almost not at all.'], 'Last week\'s withdrawals were yours. You remember making plans and barely sleeping.'),
  letter: object('Nora\'s letter', 'An envelope waits at the motel desk with your name on it.', 'Read the letter', ['"I left because I was frightened. I asked a friend to help me move."', '"I need you to let me decide when we talk."'], 'Nora\'s letter says she left because she was frightened and asked a friend for help. She wants to decide when you talk.'),
  plan: object('Your coping plan', 'A page in your own handwriting is folded inside the old notebook.', 'Read your plan', ['Sleep. Call Dr. Imani. Ask for help before making a big decision.', 'At the bottom, underlined: "If she needs to leave, I let her."'], 'Your own coping plan says: "If she needs to leave, I let her."'),
  pier: object('The end of the pier', 'You stop where the railing turns toward the water.', 'Stay with the memory', ['Monday night, in the kitchen: "If you leave, I\'ll find you."', 'Your voice. Your words. There is no one here to argue with.'], 'You remember telling Nora on Monday night: "If you leave, I\'ll find you."'),
}

/** One deliberate encounter per location, placed near the arrival without blocking it. */
export const WOLF_ROUTE_ENCOUNTERS: Record<number, string> = { 1: 'boxes', 2: 'marcus', 3: 'posters', 4: 'message', 5: 'dana', 6: 'receipt', 7: 'letter', 8: 'plan', 9: 'pier' }

/** Quiet road paint, paving and courtyard planting; never a collision or a combat target. */
export const wolfStreetCell = (x: number, y: number): { glyph: string; color: number } => {
  if (y >= 16 && y <= 18) return { glyph: y === 17 && x % 8 < 4 ? '-' : ' ', color: 0x716956 }
  if (x >= 23 && x <= 39 && y >= 11 && y <= 14) return { glyph: (x + y * 3) % 7 === 0 ? ',' : '.', color: 0x536b59 }
  return { glyph: (x + y) % 2 === 0 ? '·' : ' ', color: 0x555d65 }
}
