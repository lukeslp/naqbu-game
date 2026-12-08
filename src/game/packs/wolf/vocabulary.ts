/** Shared mechanics use the city's words in messages, shops and item descriptions. */
export const wolfWords = (text: string): string => text
  .replace(/\bgold pieces\b/g, 'cash').replace(/\bgold\b/g, 'cash').replace(/\bGold\b/g, 'Cash')
  .replace(/\biron shots\b/g, 'ball bearings').replace(/\barrows\b/g, 'nails').replace(/\bbolts\b/g, 'flare cartridges')
  .replace(/\bwand\b/g, 'gadget').replace(/\bWand\b/g, 'Gadget')
  .replace(/\bscroll\b/g, 'note').replace(/\bScroll\b/g, 'Note')
  .replace(/\bpotion\b/g, 'pill').replace(/\bPotion\b/g, 'Pill')
  .replace(/\bEnchant weapon\b/g, 'Tune up weapon').replace(/\bEnchant armor\b/g, 'Reinforce clothing')
  .replace(/\bthe Sage\b/g, 'Dr. Imani').replace(/\ba Sage\b/g, 'Dr. Imani')
  .replace(/\bNinagal-ibni\b/g, 'Hector Ruiz').replace(/\bleatherworker\b/g, 'shopkeeper')
  .replace(/\byour purse\b/g, 'your wallet').replace(/\byour vault\b/g, 'your account')
  .replace(/\bthe vault\b/g, 'the account')

export const WOLF_EFFECT_TEXT: Record<string, string> = {
  hero: 'A surge of confidence for 25-40 turns: +12 to hit, +3 damage, and 10 hit points back.',
  speed: 'A burst of energy for 20-30 turns: you act twice as often.',
  sleep: 'Makes you sleep for a few turns. Unsafe near a threat.',
  salt: 'Makes you sick and disrupts your medication reserve.',
  phase: 'You find yourself 4-10 squares away. A quick escape.',
  map: 'Shows the surrounding area within 30 squares.',
  teleport: 'You lose track of the walk and arrive far across this area.',
  recall: 'After 15-30 turns, takes you home, or back to the farthest place you reached.',
  aggravate: 'Draws the attention of every nearby threat.',
  bless: 'Steady yourself for 12-24 turns: +5 defense and +8 to hit.',
  missile: 'Fires paintballs in a line: 3d4 damage.',
  frost: 'Discharges a freezing jet in a line: 6d8 damage.',
  lightning: 'Discharges an electrical pulse in a line: 4d8 damage.',
  stink: 'Sprays an irritant: 12 poison damage.',
}
