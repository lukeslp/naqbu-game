/**
 * Selfawarewolf: the world's words. The places (depth 0 is your street, 1-10 the way down to her),
 * the town's buildings, the two classes and the talker's seven moves, her side of the tombstone,
 * the two endings, and the words around the game. Monsters and items live in their own file.
 *
 * Any line may vary with mood (see ../types): {mood: low | level | high}, or five parts. Level is
 * the truth, and each floor down shows a little more of it:
 *   0 her keys on the hook; forty-one calls, all yours     5 your own hospital band
 *   1 boxes someone helped her pack                        6 the week before: no sleep, the savings
 *   2 two cars leaving together, 4:52 a.m.                 7 her letter at the motel desk
 *   3 nobody else is looking for her                       8 the plan you wrote yourself, when well
 *   4 her message: I'm safe, please don't look             9 what you said that night
 *  10 her, and him, and the first ferry out.
 *
 * The night, as it really went (never told in one place): a week of no sleep and spending; Monday
 * night in the kitchen you told her "If you leave, I'll find you. Wherever you go." You walked out
 * to the pier; the police found you there and took you in (admitted 1:40 a.m. Tuesday). While you
 * were in the hospital she called the man she is with; a friend helped her pack; two cars left the
 * garage at 4:52 a.m. She spent the first night at the Harbor Motel. You came home, slept, and woke.
 * The man is never named or explained: "him", "the man she is with".
 */
import type { KitDef } from '../../data/classes'
import type { StoreOverlay, ThemeOverlay } from '../types'

export const WOLF_THEMES: Record<number, ThemeOverlay> = {
  0: {
    title: 'Alder Street',
    wall: 0xc8b898, voidA: 0x0c0d10, voidB: 0x1e1c1a,
    intro: [
      "{mood: You wake on the couch in yesterday's clothes. Her side of the closet is empty. Of course it is. | You wake on the couch in yesterday's clothes. Her side of the closet is empty. Her keys hang on their hook. | You wake up READY. Her side of the closet is empty. Someone took her.}",
      "{mood: The neighbors say she went with a man. They say it softly, as if you might break. | The neighbors say she left with a man early Tuesday morning. They ask if you've been sleeping. | The neighbors say a man took her. They saw it. Nobody stopped him. You will.}",
    ],
    ambient: [
      '{mood: A porch light clicks off as you pass. | Mrs. Okafor is watering her tomatoes. She watches you go by, worried. | Mrs. Okafor is watching you from her steps. Taking notes, probably.}',
      '{mood: Your phone shows nothing from her. Why would it. | Your phone shows forty-one calls to her this week. All from you. None answered. | Your phone is quiet. Too quiet. He has her phone. That explains it.}',
      "{mood: Her bike is still chained to the railing. She didn't want it. Or anything here. | Her bike is still chained to the railing. She took only what fit in a car. | Her bike, chained to the railing. A clue. He WANTS you to find it.}",
      '{mood: The streetlights come on. None of them for you. | The streetlights come on one by one down Alder Street. | The streetlights come on one by one as you walk. For you. All for you.}',
      "{mood: The bus pulls away from the stop. You weren't going to get on it anyway. | A bus sighs at the stop and pulls away, nearly empty. | The bus pulls away fast. Was HE on it? Was she?}",
      "{mood: Somebody's cooking onions. You can't remember when you last ate. | Somebody is cooking onions. You realize you haven't eaten today. | The whole street smells like a party. You should throw one. After.}",
    ],
  },
  1: {
    title: 'The Back Stairwell',
    wall: 0xb8b0a0, voidA: 0x0e0c0a, voidB: 0x221c16,
    intro: [
      "{mood: The back stairs of your building, down past the mailboxes. The bulb on every landing is dying. | The back stairwell of your building. The fire door is propped open with a brick, the way movers leave it. | The back stairs. HIS way out. He left the fire door propped. Sloppy. You've got him.}",
    ],
    ambient: [
      "{mood: Moving boxes, flattened, by the recycling. Of course she left. Anyone would. | Flattened boxes by the recycling. Somebody moved out. You note it. | Flattened boxes by the recycling. One says KITCHEN in her writing. One says BOOKS in someone else's. | Boxes by the recycling. He made her pack. He made her LABEL them. | BOXES! Evidence! He packed up her whole LIFE! You'll unpack every one!}",
      '{mood: A roll of packing tape on a step, nearly used up. | A roll of packing tape on a step, and two coffee cups. They took their time. | Tape. Two coffee cups. A stakeout. They planned this for WEEKS.}',
      '{mood: The stairs go down and down. Your legs are so heavy. | The stairs smell of bleach and somebody\'s dinner. | You take the stairs three at a time. You could do this all night.}',
      "{mood: A door slams somewhere above. Probably about you. | A door closes softly above. A neighbor, home from a late shift. | A door slams above. A signal. They know you're coming.}",
      '{mood: The light on this landing buzzes, and goes out. | The light on this landing is on a timer. It clicks off behind you. | The lights click off behind you, one by one. Scared of you. Good.}',
    ],
  },
  2: {
    title: 'The Parking Garage',
    wall: 0xc8a878, voidA: 0x120c06, voidB: 0x30200e,
    intro: [
      '{mood: The garage under the building. Her space is empty, an oil stain where her car used to be. | The garage under the building. Her space is empty. The gate keeps a log of every car that leaves. | The garage. Her space is EMPTY. He took her car too. Add it to the list.}',
    ],
    ambient: [
      '{mood: The sodium lights make everything the color of old tea. | The sodium lights turn everything orange, your hands too. | The lights burn orange. A warning. A SIGNAL. For you.}',
      '{mood: The gate log says her card, 4:52 a.m. Tuesday. Where were you at 4:52? | The gate log: her card at 4:52 a.m. Tuesday, then one more car close behind. Two cars, leaving together. | The gate log is faked. 4:52 a.m., like that proves anything. He did this.}',
      '{mood: A car alarm goes off and stops. Nobody comes. | A car alarm chirps twice. Someone locking up for the night. | A car alarm. HIS? You turn toward it, fast.}',
      "{mood: Your footsteps echo, like someone following. Let them. | Your footsteps echo off the low ceiling. | Your footsteps echo. Or that's HIM, one level down, keeping pace.}",
      "{mood: The attendant looks up from his booth, then away. | Marcus, the attendant, saw her go. He looks worried, but not about her. | The attendant won't meet your eye. Paid off. Obviously.}",
      '{mood: Her space is swept clean. Even the oil stain looks old. | Her space is swept clean. Someone even took down her parking pass. | Her space, swept clean. A cover-up. Professionals.}',
    ],
  },
  3: {
    title: 'The Underpass',
    wall: 0xa8adb6, voidA: 0x0a0c12, voidB: 0x1c2232,
    intro: [
      '{mood: The underpass beneath the highway. Your posters on every pillar. Her face, over and over, getting wet. | The underpass beneath the highway. Your posters on every pillar: HAVE YOU SEEN HER, and your own number. | The underpass, covered in your posters. Good. Now the whole city is looking.}',
    ],
    ambient: [
      '{mood: Traffic thuds overhead like a headache. | Trucks pass overhead. The concrete hums with them. | The traffic overhead is a drumroll. For you.}',
      "{mood: Under one poster, in pencil: she's ok. let her be. Of course she's ok. Without you. | Under one poster, in pencil: she's ok. please let her be. | Someone wrote on your poster. HIS writing. He's taunting you now.}",
      "{mood: Only your posters. Nobody else made any. Nobody else needs her back. | Only your posters. Nobody else made any. | Every poster here is yours. Nobody else is looking for her. Only you. | Only YOUR posters. Everyone else gave up on her. Not you. | ONLY YOURS! You're the ONLY one who cares! The ONLY ONE!}",
      '{mood: A man in a sleeping bag turns over, away from you. | A man in a sleeping bag says, "Long night, huh," and means it kindly. | A man in a sleeping bag, watching. A lookout. You\'d bet on it.}',
      '{mood: Water drips from the joints in the road above. Everything leaks. | Water drips from the joints in the road above. | Drip. Drip. Morse code. You could crack it if you stopped.}',
      "{mood: A patrol car idles at the far end. You keep your head down. | A patrol car idles at the far end. The officer knows your name. She asks if you're getting home all right. | A patrol car at the far end. They're with HIM. Everyone is.}",
    ],
  },
  4: {
    title: 'The Night Platform',
    wall: 0xbcae96, voidA: 0x0e0a08, voidB: 0x2c1e12,
    intro: [
      '{mood: The train platform after midnight. The board says the last train is gone. | The train platform after midnight. One more train is listed, running late. | The platform. The board flickers, and for a second it shows YOUR name.}',
      "{mood: There's an unopened message from her on your phone. You can't make yourself read it. | There is a message from her on your phone, sent Tuesday. You never opened it. | A message on your phone, supposedly from her. HE wrote it. You won't fall for it.}",
    ],
    ambient: [
      "{mood: Her message starts: I'm safe. You stop reading. Safe from what. You know from what. | Her message: I'm safe. I'm with people who love me. Please don't look for me. | I'm safe, it says. Exactly what he'd make her write.}",
      "{mood: The message goes on, but your eyes keep sliding off it. | Her message ends: Please take your meds. I'll call when you're well. I love you. | The message ends with love. Lies. Words he put in her mouth.}",
      "{mood: The rails tick as they cool. | The rails tick as they cool. A cleaner pushes a mop down the platform. | The rails SING. Something's coming, and it's coming for you.}",
      "{mood: The ads on the wall sell things you'll never want again. | An ad for an all-night help line. Half the number tabs are torn off. | Every ad on the wall is about you. Every face. Every word.}",
      "{mood: Stale warm air pushes out of the tunnel. | Warm air pushes out of the tunnel ahead of a train. | The tunnel breathes out. It's on YOUR side.}",
    ],
  },
  5: {
    title: 'The Hospital Basement',
    wall: 0xb0c0b8, voidA: 0x080e0c, voidB: 0x16241e,
    intro: [
      "{mood: The hospital basement. You know these halls. You don't want to know how. | The hospital basement, by the old service doors. You know these halls. You were here on Tuesday. | The hospital basement. He brought her HERE first. You can feel it.}",
      "{mood: In your coat pocket, a cut plastic band. You don't take it out. | In your coat pocket, a cut hospital band. Your name. Admitted 1:40 a.m., Tuesday. | In your pocket, a plastic band. A tracker. HE put it on you.}",
    ],
    ambient: [
      "{mood: The tubes flicker overhead, as tired as you. | The fluorescent tubes hum. A floor polisher turns slow circles down the hall. | The lights strobe. A test. They're testing you.}",
      '{mood: A laundry cart of blue gowns. You wore one of those. | A cart of blue gowns, folded. You remember the paper slippers, and the cold. | Laundry carts. Hiding places. He could be in any of them.}',
      "{mood: A nurse says your name, gently, as you pass. Somehow that's worse. | A nurse says your name. You nod. You keep walking. | A nurse coming off shift says your name. It's Dana. She sat with you until morning. | A nurse knows your name. Famous, here. Of course you are. | THEY KNOW YOUR NAME! All of them! They're IN ON IT!}",
      '{mood: The elevator opens on nothing, then closes. | The elevator opens on an empty hall. A sign points to Admitting. | The elevator opens just for you. Every door does tonight.}',
      "{mood: Somebody is crying in a stairwell. It might be you. | Somebody is crying quietly in the stairwell. It's a hospital. People do. | Somebody's crying. HER? You'd know her crying anywhere.}",
      '{mood: The pharmacy window is shuttered. There is a list taped inside. You know whose name is on it. | The pharmacy window has a pickup list. Your name is on it, since Wednesday. | The pharmacy wants you dosed and dull. Not tonight.}',
    ],
  },
  6: {
    title: 'The River Path',
    wall: 0xa0aab8, voidA: 0x07090f, voidB: 0x141c2e,
    intro: [
      "{mood: The river path under the bridges. You walked it every night last week. You couldn't stop. | The river path under the bridges. You walked it all night, five nights running, the week before Tuesday. | The river path. You were never sharper than out here, those nights. Unbeatable.}",
    ],
    ambient: [
      "{mood: The river smells of rain and diesel. You're so tired. | The river smells of rain and diesel. The lamps make long lines on the water. | The river runs fast, the way you think. It GETS you.}",
      "{mood: Receipts in your pocket, all from 3 a.m. You don't remember any of it. | Receipts in your pocket, all from 3 a.m. A drone. Two guitars. The savings, gone in a week. | Receipts. Investments. When this is over, everyone will see you were right.}",
      "{mood: A jogger swerves wide around you. You don't blame her. | A jogger nods. Last week she passed you here at 4 a.m., talking fast to no one. | A jogger swerves around you. Good. Clear the way.}",
      "{mood: A blue scarf on the fence, like hers. She came looking for you once. You didn't deserve it. | A blue scarf on the fence, like hers. You leave it. | Her blue scarf, snagged on the fence. She came out here looking for you. Twice. | Her scarf, on the fence. A trail. She's leaving you a TRAIL. | HER SCARF! A SIGN! She WANTS you to follow! Run!}",
      "{mood: Ducks asleep on the bank. Everyone gets to sleep but you. | Ducks asleep on the bank. Last week you didn't sleep at all. Five nights. | Ducks, asleep. Sleep is for ducks. You haven't needed it in days.}",
      '{mood: The bridge lights blur. | Bridge lights on the water, holding steady. | The bridge lights spell something. Almost. ALMOST.}',
    ],
  },
  7: {
    title: 'The Harbor Motel',
    wall: 0xc4a49c, voidA: 0x120808, voidB: 0x2c1216,
    intro: [
      '{mood: A motel by the harbor, half the sign burnt out. She slept somewhere like this because of you. | The Harbor Motel. She stayed here the first night. The night clerk has an envelope with your name on it. | The Harbor Motel. VACANCY. A hideout. He thought you would never look here.}',
    ],
    ambient: [
      '{mood: The ice machine groans and drops a load. | The ice machine groans. Down the row, a TV plays low. | The ice machine growls at you. Fine. Growl back.}',
      "{mood: Her letter. I love you, it says. You can't make that line mean anything. | Her letter. Her handwriting. You fold it back up. | Her letter, in her writing: I love you. I can't be there when it gets like this. | The envelope. A ransom note, has to be. You'll read it when you've won. | A NOTE! A RANSOM NOTE! Name the price! You'll PAY IT!}",
      "{mood: The letter goes on. You read the same line ten times. | The letter goes on: Please let me go for now. Please get well. I'll call. | Get well, it says. You have NEVER been better.}",
      "{mood: The curtain in room 12 twitches. They've heard about you. | The clerk says she asked them not to give out her room. Then she asked if you were all right. | Room 12. The curtain moved. He's in there. He's in EVERY room.}",
      "{mood: The neon reads VAC NCY. Even the sign is broken. | The neon reads VAC NCY. The A has been out for years. | VAC NCY. The missing A. A message. You're SO close to cracking it.}",
      '{mood: Rain on the walkway. Every door shut. | Rain on the walkway. Every door shut, every chain on. People asleep, feeling safe. | Every door is chained. Against YOU. Ha.}',
    ],
  },
  8: {
    title: 'The Old House',
    wall: 0xbcb098, voidA: 0x0e0b08, voidB: 0x221a12,
    intro: [
      "{mood: The old house on Pine Street, where you two lived first. Empty now. That's on you too. | The old house on Pine Street, where you two lived first. Empty, for rent. The key is still under the step. | The old house. The best years. HE stole those too.}",
    ],
    ambient: [
      '{mood: Pencil marks on the kitchen door frame. Hers, and yours. | Pencil marks on the kitchen door frame: her height, yours, and the day you moved in. | Marks on the door frame. Measurements. You were always taller. Always.}',
      "{mood: A page inside a cupboard, in your handwriting. You know what it says. You can't look. | A page taped inside a cupboard. Your handwriting. You read it twice. Nothing moves. | Taped inside a cupboard, in your handwriting: If I get like that again, she goes somewhere safe. I let her. | A page in your old handwriting. From before you saw clearly. It doesn't count. | OLD NEWS! Old you! Old rules! The new you makes the RULES!}",
      '{mood: The radiator ticks. It used to be warm in here. | The radiator ticks. She used to read on that floor, in the patch of sun. | The radiator ticks like a clock. A countdown. HURRY.}',
      '{mood: Two coffee rings on the counter, never wiped. | Two coffee rings on the counter. She stayed with you through the last two times. She told you so, right here. | Two rings on the counter. Two of you. Soon there will be two of you again.}',
      '{mood: The old phone on the wall is dead. You lift it anyway. | The old phone on the wall. You called her from it the last time you got well. She picked up. | The phone on the wall rings. It RANG. You heard it.}',
      "{mood: Dust on everything. | Dust on the sills. Someone else keeps the garden now. | Dust everywhere, like someone's TRYING to make it look abandoned.}",
    ],
  },
  9: {
    title: 'The Long Pier',
    wall: 0x98a4b6, voidA: 0x05070d, voidB: 0x0e1828,
    intro: [
      '{mood: The long pier, out over the dark harbor. This is where they found you on Tuesday. | The long pier. The police found you out here on Tuesday, shouting at the water. | The long pier, out over the harbor. The end of the line. HIS line.}',
      "{mood: You told her you'd find her, wherever she went. She heard a threat. It was one. | You remember what you said in the kitchen: If you leave, I'll find you. Wherever you go. | You promised her: wherever she goes, you'll find her. A promise is a PROMISE.}",
    ],
    ambient: [
      '{mood: Gulls asleep on the posts. Water slaps the pilings. | Gulls sleep on the posts. The water slaps the pilings, slow. | The gulls are watching. Gulls see EVERYTHING.}',
      "{mood: Her face in the kitchen that night. You can't stop seeing it. She's better off. | Her face in the kitchen. You remember it the way you'd remember a photo. | You remember her face in the kitchen. She wasn't angry. She was afraid. Of you. | Her face, that night. Afraid. Afraid of HIM, obviously. | HER FACE! SCARED! Of HIM! It was ALWAYS him!}",
      '{mood: A fisherman packs up and leaves when he sees you. | An old man fishing nods at you. Out here at this hour, you are two of a kind. | A fisherman. A spy with a rod. Cute.}',
      "{mood: Mist on everything. You're cold all the way through. | Mist on the water. Far out, the ferry's lights, waiting at the terminal. | The ferry's lights. She's THERE. You'll be there before it even leaves.}",
      "{mood: The bench where they sat you down that night. You don't remember the drive after. | The bench where an officer sat with you that night and gave you her coffee. She was kind. | The bench where they GRABBED you. An ambush. You remember it differently now.}",
      "{mood: A foghorn, far off. Long and low. | A foghorn, far off. Dawn is an hour away. | The foghorn's for YOU. Everything is.}",
    ],
  },
  10: {
    title: 'The Ferry Terminal',
    wall: 0xb8c0d0, voidA: 0x0a0e18, voidB: 0x2c2c48,
    intro: [
      "{mood: The ferry terminal, before dawn. She's here. Of course she's leaving. Anyone would. | The ferry terminal. The first boat at 5:40. She's here. You thought you'd feel more. | The ferry terminal, before dawn. The first boat leaves at 5:40. She is here, with him. | The ferry terminal. You FOUND them. You knew you would. Nobody else could have. | THE FERRY TERMINAL! FOUND THEM! Now get her BACK!}",
      "{mood: He stands between you and her. Good. Somebody should. | He keeps himself between you and her. He isn't hiding her. He's just standing there. | He's standing in front of her. A thief guarding what he stole. Not for long.}",
    ],
    ambient: [
      "{mood: The departures board clicks over. Everyone's leaving. | The departures board clicks over: 5:40, on time. | The board clicks. A countdown. Minutes. You've got MINUTES.}",
      "{mood: Her bag at her feet. The one you bought her. | Her bag at her feet, packed with care. She's been ready for days. | Her bag. He's carrying her BAG. The nerve.}",
      "{mood: The windows are going grey. Morning's coming, ready or not. | The windows go grey, then blue. Morning, almost. | Dawn is breaking for YOU. Like the end of a movie.}",
      '{mood: A ticket agent watches you, one hand near the phone. | A ticket agent watches you, one hand near the phone. She has a reason to. | The ticket agent has a hand on the phone. Calling his backup.}',
      "{mood: A coffee machine hisses somewhere. | Someone bought her a coffee. She hasn't touched it. | Two coffee cups. Same as the stairwell. It ALL connects.}",
      "{mood: The stairs back up are right behind you. They always were. | The stairs back up are right behind you. You could still take them. | The stairs back up. For cowards. You're not turning back now.}",
    ],
  },
}

/**
 * The town's buildings by door number: 1-6 the shops (in the engine's order: general, armory,
 * weapons, temple, alchemy, magic), 7 your home, 8 the bank. The pharmacy is door 1 because the
 * general store is where the food clock is stocked, and here that clock is your medication.
 */
export const WOLF_STORES: Record<number, StoreOverlay> = {
  1: { name: 'Alder Pharmacy', sign: 'PHARMACY', owner: 'Mr. Lim, the pharmacist, who has your refill ready' },
  2: { name: 'Army Surplus', sign: 'SURPLUS', owner: 'Dot Kowalski, who folds every jacket twice' },
  3: { name: 'Brandt Hardware', sign: 'HARDWARE', owner: 'Lou Brandt, who always asks what the job is' },
  4: { name: 'Walk-In Clinic', sign: 'CLINIC', owner: 'Ama Boateng, the nurse on nights this month' },
  5: { name: 'The All-Night Store', sign: '24 HOURS', owner: 'Sami Haddad, who works the late shift and remembers faces' },
  6: { name: 'Pawn Shop', sign: 'PAWN', owner: 'Ray Duchamp, who has seen everything come through that door' },
  7: { name: 'Your Apartment', sign: 'HOME', owner: 'Apartment 3B. Both your names are still on the buzzer.' },
  8: { name: 'The Credit Union', sign: 'BANK', owner: "Grace Adeyemi, who asks gently about last month's withdrawals" },
}

/** The special building on door 9, one per run. The sage is your therapist. */
export const WOLF_SPECIALS: Record<'market' | 'enchanter' | 'sage', StoreOverlay> = {
  market: { name: 'The Back Room', sign: 'BACK ROOM', owner: 'Teddy, behind the bar on Fourth, cash only and no questions' },
  enchanter: { name: 'Ruiz Repairs', sign: 'REPAIRS', owner: 'Hector Ruiz, who sharpens, stitches and mends while you wait' },
  sage: { name: "The Therapist's Office", sign: 'THERAPIST', owner: 'Dr. Ruth Imani, Thursdays at four. You missed the last three.' },
}

/** The status line's name for the town. */
export const WOLF_TOWN: { name: string } = { name: 'Alder Street' }

export const WOLF_CLASSES: Record<'warrior' | 'asipu', { name: string; blurb: string; kits?: KitDef[] }> = {
  warrior: { name: 'Scrapper', blurb: 'Takes a hit and hits back. Gains blows and strength as they go.' },
  // The talker keeps a slingshot: Naqbu's āšipu starts with a wand, which this world has no word for.
  asipu: {
    name: 'Talker', blurb: 'Fewer hit points and one blow, but words: pleading, charming, talking fast.',
    kits: [
      { weapon: 'tamarisk', ranged: 'sling', ammo: 'ironshot', ammoQty: 20, clw: 2, gold: [80, 160] },
      { weapon: 'dagger', ranged: 'shortbow', ammo: 'arrow', ammoQty: 20, clw: 2, gold: [80, 160] },
    ],
  },
}

/** The talker's words, by the engine's spell ids; the effects are the originals'. */
export const WOLF_SPELLS: Record<
  'fire' | 'samas' | 'ea' | 'namburbi' | 'marduk' | 'gaze' | 'banish' | 'maqlu' | 'bitrimki' | 'net' | 'udug' | 'wordofea',
  { name: string; text: string }
> = {
  fire: { name: 'Raise Your Voice', text: 'You shout at one of them until they flinch: 3d4, plus 1 for every two levels.' },
  samas: { name: 'Hit the Lights', text: 'You find the switch. Lights the room you are in and the area around you.' },
  ea: { name: 'Count to Ten', text: 'In for four, out for six. Heals 15 hit points plus 2 per level, and cures poison.' },
  namburbi: { name: 'Excuse Me', text: '"Sorry, excuse me, sorry." Moves you a short distance away.' },
  marduk: {
    name: 'The Worst Thing',
    text: "{mood: The thing you can't take back. | The thing you know will hurt most. You said one to her, that night. | The TRUTH, out loud, at last.} 6d8, plus 2 for every level.",
  },
  gaze: { name: 'Ask for Directions', text: 'Someone points and talks you through it. Maps the area within 30 squares.' },
  banish: { name: 'Lose Your Temper', text: 'You let it all out at everyone in sight: 4d8, plus 2 for every level, to each one in view.' },
  maqlu: { name: 'Burn It Down', text: 'You set it off and it catches: 5d8 plus 2 for every level where it lands, and 2d8 to everyone within two squares.' },
  bitrimki: { name: 'Long Shower', text: 'Hot water, for a long time. Heals you fully, and washes away poison and confusion.' },
  net: { name: 'Hold the Room', text: 'You tell everyone to stay put: everyone in view is held where they stand for a few turns.' },
  udug: { name: 'Name It', text: 'You say what they are, out loud: 6d8 to everyone in view, twice that to the dead and the ones who were never people.' },
  wordofea: { name: 'Ask Them to Leave', text: 'You ask, and you mean it: everyone in view is sent elsewhere on this floor. The ones who matter stay.' },
}

/** Her side of the tombstone, by the depth the run ended at. Tired, sad, never gloating. */
export const WOLF_EPITAPHS: Record<number, string[]> = {
  0: ["He never got off our street. I wish I'd been there.", 'Mrs. Okafor says he looked so tired. I believe her.'],
  1: ["He came down the back stairs after us. He didn't get far.", "I'm sorry I packed while he was gone. I didn't know another way."],
  2: ['He was in the garage. Marcus called me. I am so sorry.', 'All I wanted was for him to eat something and stay home.'],
  3: ['He came again. We stopped him at 150 ft.', "Tell him I saw the posters. Tell him I'm all right."],
  4: ["I hoped he'd read my message first.", 'He got as far as the trains. Further than last time.'],
  5: ['He ended up at the hospital again. I hope it was Dana on shift.', "I'm not angry. I just need him to be somewhere safe."],
  6: ['The river path again. I went looking for him there so many nights.', "I'm sorry it had to end like this."],
  7: ['He found the motel. They gave him my letter. I hope he read it.', 'I asked them to tell him I love him. They said they would.'],
  8: ['He went to the old house. We were happy there. We were.', 'He wrote that plan himself, you know. On a good day.'],
  9: ["He came to the pier again. That's where it started.", "I'm not angry. I'm so tired. I hope he sleeps."],
  10: ['He was so close. I could see him through the glass.', 'We stopped him at the ferry. Nobody wanted it like this.', "When he's well, I'll call. I promised."],
}

export const WOLF_ENDINGS: { confront: string[]; release: string[] } = {
  confront: [
    "{mood: He is down. You did it. It doesn't feel like anything. | He is on the floor. You are standing over him, breathing hard. | He's DOWN. You WON. You turn to her, arms open, laughing.}",
    'She has backed against the window. Her hands are up and open, and they are shaking.',
    "She isn't looking at him. She is looking at you, the way she did in the kitchen that night.",
    'Outside, sirens, coming closer. The ticket agent made the call. She was right to.',
    "Whatever this was, it wasn't a rescue.",
    'You got here. You won. And you have never been further from her.',
  ],
  release: [
    "You see her through the glass, holding a coffee she hasn't touched. She looks so tired.",
    'He says something, and she almost smiles. She is safe. That was the whole point.',
    'You remember the page in the cupboard, in your own handwriting. I let her.',
    "You don't go in. You turn around, and you start back up the stairs.",
    "At the top, it's morning. The pharmacy opens at eight. Dr. Imani's number is in your phone.",
    "Behind you, the first ferry leaves on time. One day, when you're well, your phone will ring.",
  ],
}

export interface WolfText {
  /** One line under the title. */
  subtitle: string
  /** The "Before you begin" sheet. */
  contentNote: string
  /** The medication clock's states, replacing Full / Fed / Hungry / Weak / Starving (at most 9 letters). */
  meds: { full: string; taken: string; due: string; missed: string; out: string }
  /** The mood meter's words, low to high (at most 6 letters). */
  moods: [string, string, string, string, string]
  journalTitle: string
  journalIntro: string
  /** Who runs up with a gift in town ("Mrs. Okafor from 4B runs up..."). */
  giftGivers: string[]
  /** Follows the giver ("Mrs. Okafor from 4B " + this); {depth} becomes "150 ft". */
  giftThanks: string
  her: { name: string; sight: string[]; talk: string[] }
}

export const WOLF_TEXT: WolfText = {
  subtitle: 'She is gone. Your mood tells you why.',
  contentNote:
    'This game shows mood swings and an episode, and what an episode can do to the people you love. ' +
    'It distorts the screen and lies to you on purpose. What you read depends on your mood, and only level is true. ' +
    'Reduced motion and effects in Settings turns off the swelling and racing visuals.',
  meds: { full: 'Steady', taken: 'Taken', due: 'Due', missed: 'Missed', out: 'Off meds' },
  moods: ['Sunk', 'Flat', 'Even', 'Bright', 'Racing'],
  journalTitle: 'Journal',
  journalIntro: 'Conversations and things you read are kept here. When your mood is Even, observations are added too. Entries stay across runs.',
  giftGivers: [
    'Mrs. Okafor from 4B',
    'Sami from the all-night store',
    'Marcus from the garage',
    'The kid from downstairs',
    'Her friend Priya',
    'Mr. Lim from the pharmacy',
  ],
  giftThanks:
    "{mood: comes over, slowly. | catches up with you. | runs up, grinning.} \"You went down to {depth}? {mood: You look so tired. Take this, and please eat something. | Here. Take this. Please eat something. | Here, take this. Please be careful down there. And come home. | Everyone's talking about you. Take this. Go get her. | YOU'RE A LEGEND! Take it! TAKE IT! Go get him!}\"",
  her: {
    name: 'Nora',
    sight: [
      "{mood: Nora. She's here, and she's leaving, and she's right to. | Nora, by the window. You thought you'd feel more. | Nora, by the window, with a coffee she hasn't touched. She sees you and goes very still. | Nora. There she is. Waiting for you, like you knew she'd be. | NORA! THERE SHE IS! She's been WAITING for you to save her!}",
      "{mood: She looks smaller than you remember. Thinner. So tired. | She looks tired. She doesn't look taken. She looks like someone who left. | She looks scared. He's done that to her.}",
    ],
    // One line per meeting, in order; the first goes in the journal, the last repeats. Plain at every
    // mood: at the bottom the voice is hers, not your mood's.
    talk: [
      '"Please stop there," Nora says. "I\'m not hiding from you. I\'m hiding from that night."',
      '"You wrote the plan yourself, on a good day," she says. "I\'m only doing what you asked."',
      '"I know you\'re not that night. But I can\'t be the one who keeps you safe."',
      '"Go home. Take your pills, even on the days you feel fine. Call Dr. Imani."',
      '"When you\'re well, I\'ll call," she says. "I promise. I always meant it."',
    ],
  },
}
