/**
 * Selfawarewolf: the people and things. Every monster and item keeps its id, numbers and
 * mechanics; this file says what they are called and what they say, in the player's mood
 * (see ../types for the syntax). Level is the truth: neighbors, staff, police, her family and
 * friends, animals, the cold, your own reflection. Low makes them judges; high makes them his men.
 *
 * The tiers follow the floors in world.ts: 0 Alder Street, 1 the back stairwell, 2 the parking
 * garage, 3 the underpass, 4 the night platform, 5 the hospital basement, 6 the river path,
 * 7 the Harbor Motel, 8 the old house on Pine Street, 9 the long pier, 10 the ferry terminal.
 *
 * Names follow the engine's habits: a non-unique name takes "the" or "a" in front, so it never
 * starts with an article or a possessive; a unique's name stands alone. Item names are
 * capitalized with no article, end on their noun, and ammo and food add "s" for a stack.
 */
import type { ItemOverlay, MonsterOverlay } from '../types'

export const WOLF_MONSTERS: Record<string, MonsterOverlay> = {
  // ── Alder Street (town) ──────────────────────────────────────────────────────────────
  idiot: {
    name: '{mood: small staring face | toddler from downstairs | LITTLE LOOKOUT}',
    short: '{mood: small face | toddler | LOOKOUT}',
    glyph: 't', color: 0xd8c8b0,
    sight: [
      '{mood: A small face watches you from the steps and does not smile. Even the children know. | The toddler from downstairs is loose on the sidewalk again, laughing at nothing. | A CHILD ON THE STEPS, WATCHING YOU. HE HAS EYES EVERYWHERE!}',
      '{mood: The toddler stares at you, then hides behind the railings. | The toddler from downstairs is counting the steps out loud, and gets as far as six. | THE CHILD IS COUNTING YOUR STEPS. FOR HIM!}',
    ],
    hit: ['{mood: He grabs your leg with sticky hands. | He grabs your leg with sticky hands and laughs. | STICKY HANDS! A DISTRACTION!}'],
    death: ['{mood: His mother snatches him up and the door shuts. Of course it does. | His mother scoops him up and locks the door. He is two years old. | THE LITTLE LOOKOUT IS PULLED INSIDE. FINE. FINE!}'],
  },
  wretch: {
    name: "{mood: man you'll become | man asking for change | WATCHER FOR HIM}",
    short: '{mood: future you | doorway man | WATCHER}',
    glyph: 'p',
    sight: ['{mood: A man in a doorway holds out a paper cup. You have nothing for him either. | A man in a doorway asks if you can spare any change, and tells you to have a good night. | A MAN IN A DOORWAY, WATCHING THE STREET. WATCHING FOR HIM!}'],
    hit: ['{mood: He asks again, and you have nothing. | He asks again, quieter. | HE WANTS PAYING FOR WHAT HE KNOWS!}'],
    death: ['{mood: He picks up his blanket and goes. Even he does not want you near. | He gathers his blanket and his cup and finds another doorway. He had done nothing. | THE WATCHER SCURRIES OFF TO REPORT. LET HIM!}'],
  },
  merchant: {
    name: '{mood: man who wants money | street vendor | COLLECTOR FOR HIM}',
    short: '{mood: wants money | vendor | COLLECTOR}',
    glyph: 'p',
    sight: [
      '{mood: The street vendor looks at your wallet, not at you. | A street vendor with a folding table of phone chargers and umbrellas waves you over. | HIS COLLECTOR, WITH A TABLE OF JUNK! AS IF YOU WOULD NOT NOTICE!}',
      "{mood: The vendor holds up an umbrella. You don't deserve to stay dry. | The vendor holds up an umbrella and says rain is coming. | THE VENDOR KNOWS SOMETHING! BUY EVERYTHING HE HAS!}",
    ],
    hit: ["{mood: Money leaves your hand. It always does. | You buy three phone chargers from him. You don't remember deciding to. | YOU BUY HIS WHOLE TABLE! INVESTMENTS!}"],
    death: ['{mood: He folds his table and goes. One more person who will not come back. | He folds his table up fast and leaves, dropping a handful of change. He had his rent to make too. | THE COLLECTOR FLEES, DROPPING HIS TAKE!}'],
  },
  tapputi: {
    name: 'the woman with the garage lab',
    short: 'garage lab',
    sight: ['A neighbor has a chemistry set going in an open garage.'],
    death: ['She closes the garage door.'],
  },
  smith: {
    name: 'the man with the welder',
    short: 'welder',
    sight: ['Someone is welding in a driveway; the sparks bounce.'],
    death: ['He packs up the welder.'],
  },
  tamkaru: {
    name: 'the food truck',
    short: 'food truck',
    sight: ['A food truck has parked here with its hatch up.'],
    death: ['The food truck drives off.'],
  },
  grateful: {
    name: "{mood: kind face you can't meet | friendly neighbor | TRUE BELIEVER}",
    short: '{mood: kind face | neighbor | BELIEVER}',
    glyph: 'p', color: 0xffd890,
    traits: 'Never placed at random: back on Alder Street after going deeper than ever, four times in ten someone who still believes in you runs up with something for you. Never attacks and is never attacked; walking into them talks to them.',
    sight: ['{mood: Someone waves at you. You cannot think why anyone would. | Someone from the street waves and starts toward you, smiling. | A FAN! SOMEONE ON ALDER STREET STILL BELIEVES IN YOU!}'],
    death: ['The neighbor steps back from you, and the street goes quiet.'],
  },
  dog: {
    name: "{mood: dog that hates you | neighbor's terrier | THIEF'S LAPDOG}",
    short: '{mood: angry dog | terrier | LAPDOG}',
    sight: ["{mood: A small dog barks at you. Even the dog. | Mrs. Okafor's terrier barks at your light. He barks at everyone. | THE THIEF'S LAPDOG RAISES THE ALARM!}"],
    hit: ['{mood: Small teeth in your ankle. | The terrier nips your ankle and backs off, growling. | THE LAPDOG BITES! HOW DARE IT!}'],
    death: ['{mood: The dog yelps and runs. Animals always know. | The terrier yelps and bolts for home. He will be afraid of you now. | THE LAPDOG RUNS HOME TO ITS MASTER!}'],
  },

  // ── The back stairwell (50 ft) ───────────────────────────────────────────────────────
  rat: {
    name: '{mood: grey scuttling thing | rat | RAT SPY}',
    short: '{mood: grey thing | rat | RAT SPY}',
    sight: [
      '{mood: Something grey scuttles along the wall. It knows. | A rat runs along the bottom step and under the mailboxes. | A RAT! HIS RATS ARE EVERYWHERE!}',
      '{mood: Something with a long tail waits just outside the light. | A rat squeaks behind the recycling bins. | THE RATS ARE WATCHING. THEY REPORT TO HIM!}',
    ],
    hit: ['{mood: Teeth in your ankle. You barely feel it. | The rat bites your ankle. | THE RAT BITES! THE NERVE!}'],
    death: ['{mood: The grey thing goes still. | The rat twitches and is still. | ONE LESS SPY!}'],
  },
  utukku: {
    name: '{mood: neighbor who heard you | neighbor home from work | SCOUT FOR HIM}',
    short: '{mood: heard you | neighbor | SCOUT}',
    glyph: 'p', color: 0x9ab08a,
    sight: ['{mood: A neighbor coming up the stairs stops when he sees you. He heard everything through the wall. | A neighbor home from a late shift stops on the landing and says your name, unsure. | A SCOUT ON THE STAIRS, DRESSED AS A NEIGHBOR! CLEVER!}'],
    hit: ['{mood: He shoves you off. Fair enough. | He shoves you away and shouts for you to leave him alone. | THE SCOUT FIGHTS BACK!}'],
    death: ['{mood: He runs back down. People do, from you. | He runs back down the stairs and does not look back. He was only coming home. | THE SCOUT RUNS TO WARN HIM. TOO SLOW!}'],
  },
  jackal: {
    name: '{mood: thin hungry shape | stray cat | WATCHCAT}',
    short: '{mood: thin shape | stray cat | WATCHCAT}',
    glyph: 'f',
    sight: [
      '{mood: Thin shapes slip out of the dark, too many to count. | Stray cats spill out from under the back steps. | A PACK OF WATCHCATS! HE SET THE CATS ON YOU!}',
      '{mood: Something yowls, and something else answers. They are laughing. | You hear cats yowling in the yard behind the building. | THE CATS ARE SIGNALING EACH OTHER. CLEVER, CLEVER!}',
    ],
    death: ['{mood: A thin shape drops. The others watch you. | A cat streaks off, limping, and the others scatter. | ONE CAT DOWN! THE OTHERS YOWL FOR HIM!}'],
  },
  worms: {
    name: '{mood: floor that moves | cockroach swarm | LIVING CARPET}',
    short: '{mood: the floor | roaches | CARPET}',
    glyph: 'x', color: 0x9a6a3a,
    sight: [
      '{mood: The floor is moving. You do not look closely. | Cockroaches pour out of a split trash bag by the chute. | THE FLOOR IS ALIVE! IT CRAWLS FOR HIM!}',
      '{mood: Something moves in the trash room. Everything here is rotten. | The trash room door is open, and the floor inside is moving. Cockroaches. | A LIVING CARPET! ROLL IT UP!}',
    ],
    death: ['{mood: The moving stops. | The cockroaches scatter into the drains. | THE SWARM BREAKS! YOU ARE UNSTOPPABLE!}'],
  },

  // ── The parking garage (100 ft) ──────────────────────────────────────────────────────
  kusarikku: {
    name: '{mood: a man who remembers you | Tomas the bouncer | THE BULL AT THE GATE}',
    short: '{mood: remembers | Tomas | THE BULL}',
    glyph: 'T',
    sight: ['{mood: A big man by his car looks at you. He remembers what you did at the bar last week. | Tomas, who works the door at the bar on the corner, is getting out of his car. He remembers you from last week. | THE BULL AT THE GATE LOWERS HIS HEAD! HE GUARDS THE WAY DOWN!}'],
    hit: ['{mood: He puts you down without trying. | Tomas holds you off with one arm. "Go home, man. Sleep." | THE BULL CHARGES!}'],
    death: ['{mood: He backs off and says nothing. That is worse. | Tomas steps back, hands up, and lets you pass. He looks sorry for you. | THE BULL KNEELS! THE GATE IS YOURS!}'],
    lunge: {
      tell: '{mood: Tomas rolls his shoulders and drops his head. | Tomas lowers his head like he is about to rush you. | THE BULL PAWS THE GROUND!}',
      leap: '{mood: He rushes you. | Tomas rushes you! | THE BULL CHARGES!}',
      miss: '{mood: He barrels past and hits the wall. | Tomas barrels past where you stood and staggers. | THE BULL THUNDERS PAST!}',
    },
    traits: 'Drops his head before he rushes you down a clear line; step out of it and he barrels past.',
  },
  urmahlullu: {
    name: '{mood: a man who wants you out | Mr. Hale, your landlord | THE LION AT THE DOOR}',
    short: '{mood: landlord | Mr. Hale | THE LION}',
    glyph: 'L',
    sight: ["{mood: Your landlord stands in the stairwell door, keys in hand. He has wanted you gone for months. | Mr. Hale, your landlord, stands in the stairwell door with his keys. You owe him two months' rent. | THE LION AT THE DOOR BARES HIS TEETH! WHAT IS HE GUARDING DOWN THERE?}"],
    hit: ['{mood: He pushes you back against the wall. | Mr. Hale pushes you back and tells you to calm down. | THE LION MAULS YOU!}'],
    death: ['{mood: He shuts himself in the office. Everyone shuts a door on you. | Mr. Hale backs into the office and locks it, and you hear him on the phone. Last time, he drove you to the hospital himself. | THE LION RETREATS! THE DOOR STANDS OPEN!}'],
    lunge: {
      tell: '{mood: Mr. Hale squares up in the doorway, keys bunched in his fist. | Mr. Hale plants his feet. He is about to come at you. | THE LION CROUCHES! HIS TAIL LASHES!}',
      leap: '{mood: He lunges at you. | Mr. Hale lunges! | THE LION SPRINGS!}',
      miss: '{mood: He grabs where you were and stumbles. | Mr. Hale grabs at empty air and stumbles into the wall. | THE LION LANDS ON NOTHING!}',
    },
    traits: 'Squares up before he lunges down a clear line; step out of it and he stumbles.',
  },
  spider: {
    name: '{mood: flapping grey thing | pigeon | FEATHERED SPY}',
    short: '{mood: grey flap | pigeon | SPY BIRD}',
    glyph: 'b', color: 0xa0a4b4,
    sight: [
      '{mood: Grey wings burst off a beam, all at you. | Pigeons pour down off the beams, startled by your footsteps. | A FLOCK OF SPIES! THEY CIRCLE AND REPORT!}',
      '{mood: Many small feet scrape on the pipes overhead. | Pigeons shuffle and coo on the pipes overhead. | THE PIGEONS ARE TALKING ABOUT YOU!}',
    ],
    death: ['{mood: A pigeon flops down and lies still. | A pigeon flaps off, one wing dragging. | ONE SPY GROUNDED!}'],
  },
  eye: {
    name: '{mood: eye that sees you | security camera | EYE IN THE SKY}',
    short: '{mood: the eye | camera | SKY EYE}',
    sight: [
      '{mood: A camera turns to follow you. It has seen everything. | A security camera over the gate turns slowly to follow you. | THE EYE IN THE SKY! HE IS WATCHING THROUGH IT!}',
      "{mood: A red light blinks above you. Recording. | A camera's red light blinks over the exit ramp. It saw her car leave. | HE SEES YOU THROUGH THE CAMERA! WAVE AT HIM!}",
    ],
    hit: ["{mood: You see yourself on the little screen and stop. | You catch yourself on the booth's monitor and freeze. Is that you? | YOU STARE HIM DOWN THROUGH THE LENS!}"],
    death: ['{mood: The red light goes out. | The camera hangs off its bracket, the red light out. The footage is already saved. | THE EYE IS BLIND! HE CANNOT SEE YOU NOW!}'],
  },
  utukku2: {
    name: '{mood: man who locks his doors | driver going home | GETAWAY DRIVER}',
    short: '{mood: locks doors | driver | GETAWAY}',
    glyph: 'p', color: 0x7aa86a,
    sight: ['{mood: A man by his car sees you coming and locks his doors. | A man getting into his car stops with his keys out and asks if you need something. | A GETAWAY DRIVER, ENGINE WARM! HE DROVE THEM!}'],
    hit: ['{mood: He hits you, and he is right to. | He swings his bag at you to keep you back. | THE DRIVER FIGHTS DIRTY!}'],
    death: ['{mood: He drives off. Everyone leaves. | He gets into his car and drives off fast, one hand on his phone. | THE GETAWAY DRIVER FLEES WITHOUT HIS PASSENGERS!}'],
  },

  // ── The underpass (150 ft) ───────────────────────────────────────────────────────────
  gallu1: {
    name: '{mood: friend who pities you | friend of hers | TRAITOR FRIEND}',
    short: '{mood: pities you | her friend | TRAITOR}',
    glyph: 'p', color: 0xc0a8d0,
    sight: [
      '{mood: Her friends look at you the way they did at the party. | Two of her friends are out here looking for you. Not for her. For you. | HER FRIENDS! TRAITORS, ALL OF THEM! THEY KNEW!}',
      '{mood: You hear them laughing. It is about you. | Her friends say your name to each other, worried. | THE TRAITORS WHISPER! THEY ARE COVERING FOR HIM!}',
    ],
    hit: ['{mood: She says what everyone thinks. | Her friend pushes you back and tells you to go home. | THE TRAITOR STRIKES!}'],
    death: ["{mood: Her friend backs away. Another one lost. | Her friend backs away, crying, and phones someone. You have known each other for years. | A TRAITOR FLEES! TELL HIM I'M COMING!}"],
  },
  gallu2: {
    name: '{mood: tagger writing your name | graffiti writer | SIGNAL PAINTER}',
    short: '{mood: tagger | graffiti | PAINTER}',
    glyph: 'p',
    sight: [
      '{mood: You smell the paint before you see them. They are writing about you. | You smell spray paint before you see them: a few graffiti writers, working fast. | SIGNAL PAINTERS! THEY ARE PAINTING HIS ROUTE ON THE WALLS!}',
      "{mood: Someone is painting over your posters. They should. | Graffiti writers are painting around your posters, careful not to cover them. | THEY'RE PAINTING OVER YOUR POSTERS! SABOTAGE!}",
    ],
    death: ['{mood: He drops the can and goes. | He drops his can and runs, holding his arm. | A PAINTER FALLS! THE SIGNAL IS BROKEN!}'],
  },
  humbaba: {
    name: "{mood: the brother who knew | Sam, her brother | THE THIEF'S BRUTE}",
    short: '{mood: he knew | Sam | THE BRUTE}',
    glyph: 'S',
    sight: [
      "{mood: Her brother fills the underpass. He told her to leave you years ago. He was right. | Sam, her brother, is taking your posters down one by one. He sees you and stops. | THE THIEF'S BRUTE ROARS, AND THE UNDERPASS SHAKES! A GIANT!}",
      '{mood: Her brother sees you and does not move. | Sam stands in your way with his arms out. "Not tonight. Please." | A GIANT! HE TEARS DOWN YOUR POSTERS WITH ONE HAND!}',
    ],
    hit: [
      '{mood: Her brother hits you, and you let him. | Sam pins you to a pillar, and then lets go. | THE BRUTE STRIKES! YOU STRIKE BACK!}',
      "{mood: He is stronger than you. | Sam pushes you down, hard. He is shaking. | THE BRUTE'S FIST IS A HAMMER!}",
    ],
    death: ["{mood: Her brother sits down against a pillar and puts his head in his hands. | Sam goes down on one knee, holding his ribs. \"She's safe,\" he says. \"From this.\" | THE BRUTE FALLS! THE THIEF'S WALL IS BROKEN!}"],
  },
  jelly: {
    name: '{mood: heap of rotting things | overflowing dumpster | TOXIC TRAP}',
    short: '{mood: rot | dumpster | TRAP}',
    glyph: '&', color: 0xc8c050,
    sight: [
      '{mood: A heap of rot glistens against the wall, like everything you touch. | An overflowing dumpster leaks something yellow across the concrete. | A TRAP! HE LEFT POISON IN THE ROAD FOR YOU!}',
      "{mood: The dumpster seems to breathe. | The dumpster's lid is propped open on a heap of bags. | THE DUMPSTER PULSES! A BIOWEAPON!}",
    ],
    hit: ['{mood: The smell gets into you. | Something in the dumpster makes you retch. | POISON! A LESSER MIND WOULD FALL!}'],
    death: ['{mood: It tips over and spills. Another mess. | The dumpster rolls back against the wall, and its lid bangs shut. | THE TRAP IS SPRUNG AND BROKEN!}'],
  },

  // ── The night platform (200 ft) ──────────────────────────────────────────────────────
  lamashtu: {
    name: '{mood: the one who saw it all | Priya, her best friend | THE LIAR WHO HID HER}',
    short: '{mood: she saw | Priya | THE LIAR}',
    glyph: 'P', color: 0xd890c0,
    sight: [
      "{mood: Her best friend smiles at you thinly. She saw all of it. | Priya, her best friend, is waiting on the platform. She helped Nora pack. She doesn't hide it. | THE LIAR WHO HID HER! HER SMILE IS POISON!}",
      "{mood: Priya says something kind. You cannot hear it as kind. | Priya says, quietly, \"She's okay. She asked me to tell you that.\" | THE LIAR SPINS HER STORY! DON'T LISTEN!}",
    ],
    hit: [
      "{mood: She says the true thing, and it lands. | Priya tells you what you said to her last week, word for word. | THE LIAR'S WORDS CUT!}",
      "{mood: Her hand is in your bag. | Priya takes back the things of Nora's you have been carrying. | THE LIAR PICKS YOUR POCKET!}",
    ],
    death: ['{mood: She leaves. They all leave. | Priya backs away down the platform, phone to her ear, still watching you. You were her friend too. | THE LIAR RUNS, CURSING YOUR NAME!}'],
  },
  gallu3: {
    name: "{mood: uniform come for you | transit officer | THIEF'S SOLDIER}",
    short: '{mood: uniform | transit cop | SOLDIER}',
    glyph: 'k', color: 0x7a8ab8,
    sight: [
      "{mood: Uniforms come down the platform in a line. They have come for you. | Transit police come down the platform in pairs, radios crackling. | THE THIEF'S PRIVATE ARMY MARCHES OUT! HE OWNS THE TRAINS!}",
      '{mood: Officers. Of course there are officers. | Two transit officers, tired and careful, ask you to keep your hands where they can see them. | SOLDIERS, ARMED AND GRIM AND SO, SO SLOW!}',
    ],
    hit: ['{mood: The officer pins your arm, and it hurts. | The officer gets a grip on your arm and tells you to calm down. | THE SOLDIER STRIKES!}'],
    death: ["{mood: The officer goes down and calls it in. They will come back with more. | The officer goes down and radios for help. He has a split lip, and you gave it to him. | A SOLDIER FALLS! WHO'S NEXT?}"],
  },
  zombie: {
    name: '{mood: staggering shape | very drunk man | FAKE DRUNK}',
    short: '{mood: staggerer | drunk man | FAKE DRUNK}',
    glyph: 'p',
    sight: [
      '{mood: Something grey is staggering toward you. It looks like how you feel. | A very drunk man staggers down the platform toward you, wanting a light. | A FAKE DRUNK! HIS AGENT, PRETENDING! NOBODY FOOLS YOU!}',
      "{mood: A man is walking, but there is nobody in his face. | A drunk man sways by the yellow line, singing to himself. | HE'S ONLY PRETENDING TO SWAY! LOOK AT HIS EYES!}",
    ],
    hit: ['{mood: He swings, and you let it land. | He swings wide, and catches you by luck. | THE FAKE DRUNK HITS SURPRISINGLY HARD. SUSPICIOUS!}'],
    death: ["{mood: He sits down on a bench and stays there. | He sits down hard on a bench and doesn't try to get up. Somebody will be waiting up for him. | THE FAKE DRUNK DROPS HIS ACT!}"],
  },
  cultist: {
    name: '{mood: singer who mocks you | busker | SIREN SINGER}',
    short: '{mood: mocks you | busker | SIREN}',
    glyph: 'p',
    sight: ["{mood: A busker sings to the empty platform. The song is about you. | A busker with a guitar plays to the empty platform, for whoever is left. | HIS SIREN! HER SONG IS CODED! IT'S ALL ABOUT YOU!}"],
    hit: ['{mood: The song gets into your head and stays. | She shouts at you to back off and leave her guitar case alone. | THE SONG SCRAMBLES YOUR THOUGHTS!}'],
    death: ['{mood: The song stops. It is quieter, and worse. | She grabs her guitar and runs for the stairs. The coins from her case roll everywhere. | THE SIREN FALLS SILENT!}'],
  },
  shrieker: {
    name: '{mood: door that screams | alarmed fire door | TRIPWIRE DOOR}',
    short: '{mood: screamer | fire door | TRIPWIRE}',
    glyph: '=',
    sight: ['{mood: A door waits to scream at you. | A fire door: EMERGENCY EXIT ONLY. ALARM WILL SOUND. | A TRIPWIRE DOOR! HE THINKS OF EVERYTHING!}'],
    death: ['{mood: It stops screaming. Everything is too quiet. | The alarm gives one last whoop and dies. | SILENCED!}'],
  },

  // ── The hospital basement (250 ft) ───────────────────────────────────────────────────
  plaguehound: {
    name: '{mood: nurse who knows you | night-shift nurse | POISONER FOR HIM}',
    short: '{mood: knows you | nurse | POISONER}',
    glyph: 'n', color: 0x8ac8e0,
    sight: [
      '{mood: Nurses circle at the edge of the light. They know you here. | Night-shift nurses come from both ends of the hall, calm and quick. | POISONERS IN SCRUBS! THEY CIRCLE! THEY WANT YOU DOSED AND DULL!}',
      '{mood: A nurse calls out, and others answer. | A nurse calls your name down the hall, and others come. | ONE CALLS, AND THE PACK ANSWERS! A HUNT!}',
      'A nurse says your name, {name}. {mood: She sounds tired of you. | She sounds glad to see you on your feet. | SHE KNOWS YOUR NAME! THEY ALL DO!}',
    ],
    hit: ['{mood: She takes your wrist, and you go still. | The nurse takes your wrist, firmly, and talks to you slowly. | THEY ARE TRYING TO DRUG YOU!}'],
    death: ['{mood: She steps back and writes something down. About you. | She steps back behind the desk and presses the call button. Her shift ends in an hour. | A POISONER RETREATS!}'],
  },
  claygiant: {
    name: "{mood: huge tired man | hospital porter | THIEF'S GIANT}",
    short: '{mood: huge man | porter | GIANT}',
    glyph: 'B', color: 0x8aa8a0,
    sight: [
      '{mood: A huge tired man pushes a laundry cart out of the dark. He looks at you like work. | A hospital porter pushes a cart of laundry around the corner and stops when he sees you. | THE FLOOR SHAKES! A GIANT, IN HIS PAY!}',
      '{mood: The floor shakes. Something big is coming. | A loaded cart rumbles down the hall. A big man is pushing it. | A GIANT WITH A WAR CHARIOT! A LAUNDRY CART! HA!}',
    ],
    hit: ['{mood: He throws you off like laundry. | The porter shoves you off and keeps the cart between you. | THE GIANT STAMPS!}'],
    death: ['{mood: He sits down against the cart. | He sits down against the wall, winded, and pages for security. | THE GIANT CRASHES DOWN!}'],
  },
  lahmu: {
    name: '{mood: big man in white | hospital orderly | HIRED THUG}',
    short: '{mood: in white | orderly | THUG}',
    glyph: 'o', color: 0xd8d8d0,
    sight: ['{mood: A big man in white comes through the doors. He has held you down before. | A hospital orderly comes through the swing doors, calling for you to stop. He has met you before. | A HIRED THUG, DRESSED AS AN ORDERLY! NICE TRY!}'],
    hit: ['{mood: He holds you, and it hurts. | The orderly takes your arm and tries to sit you down. | THE THUG GRABS YOU!}'],
    death: ['{mood: He lets go. Nobody holds on to you for long. | The orderly backs off, calling for more staff. He has a bruise now, from you. | THE THUG FALLS LIKE A FELLED TREE!}'],
  },
  lilu: {
    name: '{mood: flicker at the edge | moth | SPY DRONE}',
    short: '{mood: flicker | moth | DRONE}',
    glyph: 'm',
    sight: [
      '{mood: Something flickers at the edge of your eye. Nothing is there. | A big moth batters itself against the lights. | A DRONE! HE HAS A DRONE UP!}',
      '{mood: Something knocks against the light, and is gone. | A moth knocks against a tube light and spirals down. | SOMETHING FAST AND WHITE, AT HEAD HEIGHT! WATCHING!}',
    ],
    hit: ['{mood: Wings in your face, and you cannot think. | The moth flutters in your face and you lose your bearings. | THE DRONE BLINDS YOU!}'],
    death: ['{mood: It drops and stops. | The moth drops to the floor and is still. | DRONE DOWN!}'],
  },

  // ── The river path (300 ft) ──────────────────────────────────────────────────────────
  basaltgiant: {
    name: '{mood: shape in the wall | boatyard watchman | STONE SENTRY}',
    short: '{mood: shape | watchman | SENTRY}',
    glyph: 'W',
    sight: ['{mood: A shape you took for part of the wall moves. | The boatyard watchman steps out from the shadow of his gate, flashlight up. | A STONE SENTRY COMES ALIVE! HE CARVES THEM OUT OF THE WALLS!}'],
    hit: ['{mood: He hits like the wall did. | The watchman swings his flashlight and catches your shoulder. | THE SENTRY CRUSHES!}'],
    death: ['{mood: He sits down in the dark again. | The watchman sits down heavily against the gate and reaches for his radio. | THE SENTRY CRUMBLES TO GRAVEL!}'],
  },
  edimmu: {
    name: "{mood: worker who knows you | outreach worker | THIEF'S INFORMANT}",
    short: '{mood: knows you | outreach | INFORMANT}',
    glyph: 'w',
    sight: [
      '{mood: A woman crouches by someone in a sleeping bag. She looks up and knows you. | An outreach worker crouches by a man in a sleeping bag, then looks up. She knows you from last week. | AN INFORMANT! SHE KNOWS YOUR NAME! WHO TOLD HER?}',
      'A woman by the river says your name, {name}. {mood: Like a charge sheet. | Like she is glad you are still walking. | LIKE SHE HAS BEEN WAITING FOR YOU!}',
    ],
    hit: [
      '{mood: Her hand on your arm, and you go still. | She takes your hand and holds it, and you stop. | THE INFORMANT GRABS YOU!}',
      '{mood: She says what happened last week, and it sickens you. | She tells you what you were doing out here last week. It turns your stomach. | HER WORDS ARE POISON!}',
    ],
    death: ['{mood: She steps back and writes something down. | She steps back, holding her arm, and calls her team. She will still come by tomorrow. | THE INFORMANT FLEES!}'],
  },
  kurpriest: {
    name: "{mood: voice on a loudhailer | river patrol officer | THIEF'S ADMIRAL}",
    short: '{mood: loudhailer | river cop | ADMIRAL}',
    glyph: 'K', color: 0x7a9ad8,
    sight: ['{mood: A voice on a loudhailer says your name across the water. Everyone hears. | A river patrol officer steps off the launch and asks you, through a loudhailer, to stay where you are. | HIS ADMIRAL COMMANDS THE RIVER! HE HAS A NAVY!}'],
    hit: ["{mood: The light in your eyes, and the words, and you cannot think. | The officer's flashlight is in your eyes, and the orders come too fast to follow. | HIS WORDS ARE A SPELL! YOU WILL NOT BE TALKED DOWN!}"],
    death: ['{mood: He steps back onto the boat. | The officer steps back onto the launch and radios for help. He looks shaken. | THE ADMIRAL RETREATS TO HIS SHIP!}'],
  },
  pazuzu: {
    name: "{mood: the father who was right | her father | THE THIEF'S KING}",
    short: '{mood: was right | her father | OLD KING}',
    glyph: 'F',
    sight: [
      "{mood: Her father stands on the path, and every word he ever said about you is true. | Her father stands on the river path in his good coat. He drove all night to get here. | THE THIEF'S KING SPREADS HIS ARMS! FOUR ARMS! SIX!}",
      "{mood: He looks at you the way he always did. | \"I'm not here to fight you,\" her father says. \"I'm here so she doesn't have to see you.\" | THE OLD KING SPEAKS! IGNORE HIM!}",
    ],
    hit: ['{mood: He is stronger than you. He always was. | Her father pushes you back, hard, and keeps his voice down. | THE KING STRIKES LIKE A HOT WIND!}'],
    death: ['{mood: He sits on a bench and does not look at you. | Her father sits down on a bench, out of breath, and does not look at you. He is sixty-eight. | THE OLD KING FALLS! THE WIND DIES WITH HIM!}'],
  },

  // ── The Harbor Motel (350 ft) ────────────────────────────────────────────────────────
  zaqiqu: {
    name: "{mood: witness | guest filming you | THIEF'S CAMERAMAN}",
    short: '{mood: witness | filming | CAMERAMAN}',
    glyph: 'g',
    sight: [
      "{mood: Someone is filming you. Soon everyone will see what you are. | A guest in a bathrobe stands in a doorway, filming you on her phone. | THE THIEF'S CAMERAMAN! YOU'RE GOING TO BE FAMOUS!}",
      '{mood: A phone turns toward you. You feel it behind your eyes. | Someone films you from a motel window, the phone light steady. | A LENS! THE WHOLE WORLD IS WATCHING! GOOD!}',
    ],
    hit: ['{mood: You see yourself the way the phone does. | You catch yourself on her screen and cannot move for a moment. | THE LENS SCRAMBLES YOUR THOUGHTS!}'],
    death: ['{mood: The phone goes down. The video is already up. | She shuts her door and puts the chain on. The video will be online by morning. | THE CAMERAMAN FLEES! LET THEM ALL WATCH!}'],
  },
  gallu4: {
    name: "{mood: officer come to take you | police officer | THIEF'S PRIVATE COP}",
    short: '{mood: taking you | police | PRIVATE COP}',
    glyph: 'k', color: 0x6a7ac0,
    sight: [
      '{mood: Police come down the walkway in pairs. They have come for you, and you know the way. | Police officers come down the motel walkway in pairs. The clerk called them. | HIS PRIVATE POLICE, SHIELDS UP! HE OWNS THE COPS TOO!}',
      '{mood: An officer says your name like he has said it before. | An officer calls out to you to stop and show your hands. He knows your name from Tuesday. | A COP BARKS ORDERS! NOT AT YOU, SURELY!}',
    ],
    hit: ['{mood: They put you against the wall. You let them. | The officer gets you against the wall, and you twist away. | THE COP STRIKES!}'],
    death: ['{mood: The officer goes down and calls it in. More will come. | The officer goes down on the walkway and radios for backup. He was only doing his job. | A PRIVATE COP FALLS! HIS BADGE IS FAKE ANYWAY!}'],
  },
  vortex: {
    name: '{mood: fire nobody puts out | burning trash can | FIRESTORM}',
    short: '{mood: fire | burning can | FIRESTORM}',
    sight: ['{mood: A fire rolls toward you, and nobody comes to put it out. | A trash can full of burning paper rolls across the lot in the wind, throwing sparks. | A FIRESTORM! HE IS BURNING THE CITY DOWN TO STOP YOU!}'],
    hit: ['{mood: It burns. | The burning can tips against you and catches your sleeve. | FIRE! YOU DO NOT FEEL IT!}'],
    death: ['{mood: The fire goes out. It is darker now. | The can rolls into a puddle and the fire hisses out. | THE FIRESTORM DIES AT YOUR FEET!}'],
  },
  illusionist: {
    name: '{mood: better man | man in a coat like his | BODY DOUBLE}',
    short: '{mood: better man | lookalike | DOUBLE}',
    glyph: 'h', color: 0x70b8d0,
    sight: ['{mood: A man in a grey coat crosses the lot. Any man would be better for her. | A man in a grey coat like his is here. No, there. A stranger, going to his room. | HIM! THERE! NO, THERE! A BODY DOUBLE! HE HAS DOUBLES!}'],
    hit: ['{mood: He knocks you back, and he is gone. | He shoves you off and ducks into a room. | THE DOUBLE SPINS YOU AROUND!}'],
    death: ['{mood: He was not him. He was just another man who never hurt her. | He was only a man in a grey coat. He locks himself in his room and calls the desk. | THE DOUBLE WAS REAL AFTER ALL. SO WHERE IS HE?}'],
  },

  // ── The old house on Pine Street (400 ft) ────────────────────────────────────────────
  etemmu: {
    name: "{mood: cold that gets in | freezing night air | COLD YOU DON'T FEEL}",
    short: '{mood: the cold | cold | NOT COLD}',
    glyph: '*',
    sight: [
      "{mood: The cold in the empty house gets into you. | The heat is off in the empty house, and the cold has come in. You are not dressed for it. | COLD! YOU DON'T FEEL IT! YOU DON'T FEEL ANYTHING!}",
      "{mood: The cold finds you, the way it found you last winter. | The cold is getting worse. Your hands have gone white. | THE COLD CAN'T TOUCH YOU! YOU ARE ON FIRE INSIDE!}",
    ],
    hit: ['{mood: The cold takes something that does not come back. | The cold gets into your hands, and your grip goes. | YOU LAUGH AT THE COLD! YOUR FINGERS ARE BLUE!}'],
    death: ['{mood: The cold eases a little. It does not leave. | You get your blood moving, and the cold eases for a while. | THE COLD GIVES UP! IT KNOWS ITS MASTER!}'],
  },
  bashmu: {
    name: "{mood: dog that remembers you | neighbor's guard dog | CHAINED BEAST}",
    short: '{mood: remembers | guard dog | BEAST}',
    glyph: 'C', color: 0xa8804a,
    sight: ["{mood: The big dog next door comes off the porch. He remembers you, and he is not glad. | The neighbors' big guard dog comes off the porch, hackles up. He knew you once, but not like this. | A CHAINED BEAST, HORNED AND HUGE! HE BRED IT TO HUNT YOU!}"],
    hit: [
      '{mood: Teeth, and you hardly mind. | The dog gets your forearm and shakes it. | THE BEAST BITES! VENOM!}',
      '{mood: He knocks you down. | The dog knocks you flat. | THE BEAST CRUSHES YOU!}',
    ],
    death: ['{mood: The dog backs away under the porch. Even he. | The dog yelps and backs under the porch, and next door a light comes on. | THE BEAST FLEES TO ITS KENNEL!}'],
  },
  asakku: {
    name: '{mood: neighbor who remembers | old Pine Street neighbor | HUMAN WALL}',
    short: '{mood: remembers | neighbor | HUMAN WALL}',
    glyph: 'p', color: 0x8a9ab8,
    sight: ['{mood: Neighbors come out onto Pine Street, huge and silent, and close in. | Your old neighbors on Pine Street come out in their coats to see who is in the empty house. | A HUMAN WALL MARCHES IN SILENCE! HIS WHOLE ARMY!}'],
    hit: ['{mood: They push you back, all of them. | An old neighbor grabs your coat and holds on. | THE WALL CLOSES IN!}'],
    death: ['{mood: The neighbor goes back inside. Another door shut. | Your old neighbor goes down on his lawn, and his wife pulls him inside. You used to borrow their ladder. | A WALL FALLS LIKE A LANDSLIDE!}'],
  },

  // ── The long pier (450 ft) ───────────────────────────────────────────────────────────
  mushhushshu: {
    name: "{mood: light you can't look at | dockworker with a flare | THIEF'S DRAGON}",
    short: '{mood: glare | dockworker | DRAGON}',
    sight: ['{mood: A red light rises at the end of the pier, smoking, and you cannot look at it. | A dockworker in orange lights a flare and holds it up, waving you back off the pier. | A DRAGON RISES ON THE PIER, BREATHING FIRE! HE KEEPS A DRAGON!}'],
    hit: ['{mood: It burns. | The flare catches your sleeve. | DRAGONFIRE!}'],
    death: ["{mood: The red light goes out, and the dark is worse. | The dockworker drops the flare in the water and runs for the shed. | THE DRAGON'S FIRE GOES OUT!}"],
  },
  serpent: {
    name: "{mood: the one who won't quit | Officer Reyes | THE SHAPESHIFTER}",
    short: "{mood: won't quit | Reyes | SHIFTER}",
    glyph: 'R', color: 0x9ab0d8,
    traits: 'Below a third of her strength she steps back, gets her breath, and comes again, once, as if the night had only just begun.',
    sight: [
      "{mood: The officer from Tuesday walks toward you. She won't quit. She didn't then. | Officer Reyes walks toward you slowly, hands where you can see them. She sat with you on that bench on Tuesday. | THE SHAPESHIFTER SLIDES OUT OF THE FOG IN A NEW SKIN!}",
      '{mood: Her coat lies on the boards. She is still coming. | Officer Reyes has taken off her heavy coat. She is still coming, still talking. | IT SHEDS ITS SKIN! A NEW FACE! THE SAME SNAKE!}',
    ],
    hit: [
      '{mood: She holds on to you. You do not have the strength to mind. | Officer Reyes holds your arm and keeps talking, quietly, about coffee. | THE SHIFTER COILS AROUND YOU!}',
      '{mood: She says what you said that night, and you feel sick. | She tells you, gently, what you said on Tuesday. It turns your stomach. | VENOM! HER WORDS ARE VENOM!}',
    ],
    death: ["{mood: She sits down on the bench and stays. Even she gives up in the end. | Officer Reyes sits down on the bench, holding her side, and says she'll wait here for you. She means it. | THE SNAKE LIES STILL. NO NEW SKIN THIS TIME!}"],
  },
  gidim: {
    name: "{mood: face you can't stand | reflection of you | IMPOSTOR WITH YOUR FACE}",
    short: '{mood: that face | reflection | IMPOSTOR}',
    glyph: '@', color: 0xa0a8c0,
    sight: [
      '{mood: A face rises in the black water. You hate it. | Your reflection moves in the black water under the pier, a moment behind you. | AN IMPOSTOR WEARING YOUR FACE! HE MADE A COPY OF YOU!}',
      "{mood: The face in the glass moves when you move, a little late. | Your reflection in the bait shop window moves like you, a moment behind. You look exhausted. | THE IMPOSTOR MOVES WHEN YOU MOVE! IT IS LEARNING!}",
    ],
    hit: ["{mood: It looks at you, and you see it all. | You see your own face, and what it has been doing all week. | THE IMPOSTOR'S EYES BURN!}"],
    death: ['{mood: The face breaks up, and comes back together. | The water breaks, and your reflection with it, for a moment. | THE IMPOSTOR SHATTERS! YOU ARE THE ONLY YOU!}'],
  },
  maw: {
    name: '{mood: old man who saw you | old man fishing | SIGNALLER WITH A ROD}',
    short: '{mood: saw you | fisherman | SIGNALLER}',
    glyph: 'p', color: 0xc8a880,
    traits: 'Never lays a hand on you and never leaves his spot, but calls out one turn in two: someone from this depth comes running, or he steps back out of reach.',
    sight: [
      '{mood: An old man fishing sees you and starts shouting for help. | An old man fishing off the pier sees your face and calls out for help. | A SIGNALLER WITH A ROD! HE CALLS, AND HIS PEOPLE ANSWER!}',
      '{mood: He calls out, and someone answers. | He shouts, and someone answers from the end of the pier. | HE CALLS HIS PEOPLE IN! HOW MANY DOES HE HAVE?}',
    ],
    death: ['{mood: He stops calling. He is only afraid now. | He drops his rod and hurries off down the pier. He was only frightened of you. | THE SIGNALLER GOES QUIET!}'],
  },
  nergal: {
    name: '{mood: the sister who knew | Dani, her sister | HIS RIGHT HAND}',
    short: '{mood: she knew | Dani | RIGHT HAND}',
    glyph: 'D',
    sight: [
      '{mood: Her sister steps out of the fog, hot with anger. She always knew what you were. | Dani, her sister, steps out of the fog. She is shaking with anger. She has been up all night too. | HIS RIGHT HAND! SHE BURNS LIKE A FEVER!}',
      "{mood: The heat of her anger fills the pier. It is deserved. | Dani's anger fills the pier. \"You don't get to see her,\" she says. | THE RIGHT HAND RAISES HER FIST, AND THE AIR TURNS SICK!}",
      '{mood: She lifts her phone. More of them are coming. | Dani is on the phone, telling someone where you are. | SHE CALLS IN HER ARMY! LET THEM COME!}',
    ],
    hit: [
      '{mood: She tells you exactly what you are. | Dani tells you what that night was like for Nora. | HER WORDS STRIKE LIKE THE NOON SUN!}',
      "{mood: Her anger is a fever, and you catch it. | Dani's anger hits you like heat off a road. | FEVER AND FLAME!}",
    ],
    death: ['{mood: Her sister sits down, and the anger goes out of the air. | Dani sits down on the boards and cries, and the anger goes out of the air. She only wanted her sister safe. | THE RIGHT HAND FALLS! THE FEVER BREAKS!}'],
  },

  // ── The ferry terminal (500 ft) ──────────────────────────────────────────────────────
  enki: {
    name: '{mood: the man | the man she is with | THE THIEF}',
    short: '{mood: the man | him | THE THIEF}',
    glyph: 'H',
    traits: "Him. He raises two images of himself out of the dark, and the side panel can't tell them from him. Bringing him down ends the chase. It is not the only way it ends.",
    sight: [
      '{mood: The man stands between you and Nora, tired, and you can see why she chose him. | The man she is with stands between you and Nora. He is not angry. He is tired, and he is not moving. | THE THIEF! THERE HE IS, AND SHE IS BEHIND HIM!}',
      "{mood: \"She doesn't want to see you,\" he says. He is right. | \"She's safe,\" he says. \"I'm getting her somewhere safe. You know why.\" | \"YOU'LL NEVER HAVE HER,\" SAYS THE THIEF. YOU HEAR HIM SAY IT!}",
      "{mood: Everything goes quiet around him. He knows what you came for. | The terminal goes quiet around him. He knows what you came for, and he still doesn't move. | THE AIR AROUND THE THIEF GOES STILL! HE KNOWS! HE FEARS YOU!}",
    ],
    hit: [
      '{mood: He holds you off. He is stronger than your hope. | He holds you off with both hands. He is trying not to hurt you. | THE THIEF STRIKES LIKE A FLOOD!}',
      '{mood: The wet floor soaks cold through your clothes. | He pushes you down on the wet floor and steps back. | COLD! HE FIGHTS DIRTY!}',
    ],
    death: ['{mood: He goes down, and nothing is better. | He goes down on one knee and holds up a hand, and behind him Nora says your name. | THE THIEF FALLS! SHE IS YOURS TO BRING HOME!}'],
  },
  'enki-image': {
    name: '{mood: the man | the man she is with | THE THIEF}',
    short: '{mood: the man | him | THE THIEF}',
    glyph: 'H',
    traits: "Not there: another of him, made of the night and your own mind. It can't hurt you, a blow passes straight through it, and it counts for nothing. Never placed at random.",
    sight: ['{mood: Another of him stands by the windows. Which one is he? | Another man stands by the windows, the same coat, the same face. Which one is he? | THERE ARE TWO OF HIM! THREE! HE CAN DO THAT?}'],
    death: ['{mood: Your blow passes through him. Nothing was there. | Your blow passes straight through him. There was nobody there. | YOUR BLOW PASSES STRAIGHT THROUGH! A TRICK! WHERE IS THE REAL ONE?}'],
  },
}

/** Her: at the bottom, by the window. Never hostile, never attacked. */
export const WOLF_HER: MonsterOverlay = {
  name: "{mood: someone you failed | Nora | THE ONE YOU'RE SAVING}",
  short: '{mood: you failed | Nora | SAVE HER}',
  glyph: 'N', color: 0xf0d8b0,
  traits: 'Never fights and never moves. Walking into her, she speaks.',
  sight: [
    "{mood: Nora is by the window. She sees you and looks away. You would look away too. | Nora is by the window with her bag at her feet. She sees you and goes very still. | THE ONE YOU'RE SAVING! THERE SHE IS! SHE'S WAITING FOR YOU!}",
    '{mood: She looks so tired. You did that. | She looks tired, and safe, and like someone who chose to leave. | SHE LOOKS SCARED. HE DID THAT TO HER!}',
  ],
  death: ['Nora steps back toward the windows, out of reach.'],
}

export const WOLF_ITEMS: Record<string, ItemOverlay> = {
  // Weapons: what a person could grab, mostly off a hardware store's shelves.
  dagger: { name: '{mood: Dull kitchen knife | Kitchen knife | RIGHTEOUS BLADE}' },
  tamarisk: { name: '{mood: Broken umbrella | Umbrella | UMBRELLA OF DESTINY}' },
  shortsword: { name: '{mood: Rusty claw hammer | Claw hammer | THUNDER HAMMER}' },
  cutlass: { name: '{mood: Chipped meat cleaver | Meat cleaver | FATEFUL CLEAVER}' },
  broadsword: { name: '{mood: Bent shovel | Shovel | WAR SPADE}' },
  hassinnu: { name: "{mood: Fire axe you shouldn't have | Fire axe | HERO'S AXE}" },
  bastard: { name: '{mood: Cracked baseball bat | Baseball bat | LEGENDARY BAT}' },
  battleaxe: { name: "{mood: Blunt wood axe | Wood axe | WARLORD'S AXE}" },
  sibirru: { name: '{mood: Bent crowbar | Crowbar | KINGLY SCEPTER}' },
  zweihander: { name: "{mood: Cold steel pipe | Steel pipe | GIANT'S CLUB}" },
  skyiron: { name: '{mood: Notched machete | Machete | STAR-FORGED BLADE}' },
  mittu: { name: "{mood: Too-heavy sledgehammer | Sledgehammer | GOD'S OWN HAMMER}" },
  // Armor: clothes and padding, from the surplus store and the deep.
  robe: { name: '{mood: Stained hoodie | Hoodie | SHADOW CLOAK}' },
  softleather: { name: '{mood: Thin denim jacket | Denim jacket | ROCKSTAR JACKET}' },
  softstudded: { name: '{mood: Old work jacket | Work jacket | BATTLE JACKET}' },
  hardleather: { name: "{mood: Scuffed leather jacket | Leather jacket | OUTLAW'S LEATHERS}" },
  studded: { name: '{mood: Damp padded parka | Padded parka | EXPEDITION PARKA}' },
  leatherscale: { name: '{mood: Cracked motorcycle leathers | Motorcycle leathers | DAREDEVIL LEATHERS}' },
  chain: { name: '{mood: Heavy stab vest | Stab vest | UNBREAKABLE VEST}' },
  lamellar: { name: "{mood: Too-big firefighter's coat | Firefighter's coat | FIREPROOF HERO'S COAT}" },
  augchain: { name: "{mood: Scuffed motocross armor | Motocross armor | CHAMPION'S ARMOR}" },
  plate: { name: '{mood: Clumsy goalie pads | Hockey goalie pads | INVINCIBLE PADS}' },
  bronzescale: { name: '{mood: Stiff fireproof suit | Fireproof suit | DRAGONSCALE SUIT}' },
  electrum: { name: '{mood: Heavy body armor | Ballistic vest | IRONCLAD VEST}' },
  lapismail: { name: "{mood: Suffocating bomb suit | Bomb disposal suit | CHOSEN ONE'S ARMOR}" },
  // Light
  torch: { name: '{mood: Dim pocket flashlight | Pocket flashlight | SEARCHLIGHT}' },
  lantern: { name: '{mood: Weak headlamp | Headlamp | LIGHTHOUSE}' },
  nurustone: { name: '{mood: Buzzing work light | Work light | STADIUM FLOODLIGHT}' },
  // Launchers and what they fire (ammo stays singular; a stack adds "s").
  sling: { name: "{mood: Kid's slingshot | Slingshot | DEADEYE SLINGSHOT}" },
  shortbow: { name: '{mood: Borrowed nail gun | Nail gun | RAILGUN}' },
  longbow: { name: '{mood: Heavy, awkward nail gun | Framing nail gun | SIEGE RAILGUN}' },
  lightxbow: { name: '{mood: Old flare gun | Flare gun | HAND CANNON}' },
  ironshot: { name: 'Ball bearing' },
  arrow: { name: 'Nail' },
  bolt: { name: 'Flare cartridge' },
  // Food is medication: the clock that keeps the mood level.
  ration: { name: "{mood: Pointless prescription pack | Week's prescription pack | Unneeded pill pack}" },
  slimemold: { name: '{mood: Pointless blister strip | Half blister strip | Unneeded blister strip}' },
  // Pills and drinks, with the potions' effects.
  clw: { name: '{mood: Cheap aspirin | Aspirin | WONDER DRUG}' },
  csw: { name: '{mood: Painkillers | Strong painkillers | MIRACLE PILLS}' },
  ccw: { name: '{mood: Hospital painkillers | Hospital painkillers | TOTAL CURE}' },
  heroism: { name: '{mood: Flat energy drink | Energy drink | LIQUID COURAGE}' },
  speed: { name: '{mood: Cold triple espresso | Triple espresso | ROCKET FUEL}' },
  enlight: { name: '{mood: Cold cup of tea | Quiet cup of tea | BORING CUP OF TEA}' },
  ppoison: { name: '{mood: Pills from a stranger | Pills from a stranger | FREE PILLS}' },
  psleep: { name: 'Sleeping pills' },
  psalt: { name: '{mood: Bad water | Funny-tasting water | SPRING WATER}' },
  // Things you read, with the scrolls' effects. Phase door and teleport are lost time.
  phase: { name: '{mood: Losing scratch card | Scratch card | WINNING TICKET}' },
  light: { name: '{mood: Damp matchbook | Matchbook | BOOK OF FIRE}' },
  mapping: { name: '{mood: Torn street map | Street map | MAP OF EVERYTHING}' },
  teleport: { name: "{mood: Yesterday's newspaper | Free newspaper | CODED NEWSPAPER}" },
  recall: { name: '{mood: Ticket back to nothing | Night bus ticket | GOLDEN TICKET}' },
  enchw: { name: "{mood: Manual you can't follow | Tool manual | SECRET TECHNIQUES}" },
  encha: { name: "{mood: Sewing kit leaflet | Sewing kit leaflet | ARMORER'S SECRETS}" },
  bless: { name: "{mood: Plan you never kept | Your coping plan card | PLAN YOU'VE OUTGROWN}" },
  aggravate: { name: '{mood: Proof of what you did | Your post from last night | YOUR MANIFESTO}' },
  // Things with charges, from the pawn shop.
  wmissile: { name: '{mood: Sticky paintball pistol | Paintball pistol | PLASMA PISTOL}' },
  wstink: { name: '{mood: Pepper spray | Pepper spray | PEPPER CANNON}' },
  wlightning: { name: '{mood: Cheap stun gun | Stun gun | THUNDERBOLT}' },
  wfrost: { name: '{mood: CO2 extinguisher | CO2 extinguisher | BLIZZARD CANNON}' },
  letter: { name: 'Food truck flyer' },
  nanni: { name: 'Letter for the pawnbroker' },
  'wfuse-missile-stink': { name: 'Pepper paintball pistol' },
  'wfuse-missile-lightning': { name: 'Shock paintball pistol' },
  'wfuse-missile-frost': { name: 'Ice paintball pistol' },
  'wfuse-stink-lightning': { name: 'Pepper stun gun' },
  'wfuse-stink-frost': { name: 'Freezing pepper spray' },
  'wfuse-lightning-frost': { name: 'Stun extinguisher' },
}

/**
 * The word a legendary piece wears in front of its noun, by its kind (Naqbu names these from myth):
 * low, it is only heavy; level, it is a good one; high, it was always meant for you.
 */
export const WOLF_LEGENDS: Record<'mace' | 'blade' | 'axe' | 'spear' | 'bow' | 'sling' | 'armor', string> = {
  mace: '{mood: Heavy | Well-worn | RIGHTEOUS}',
  blade: '{mood: Cold | Sharpened | DESTINED}',
  axe: '{mood: Heavy | Well-kept | UNSTOPPABLE}',
  spear: '{mood: Long | Well-kept | GLORIOUS}',
  bow: '{mood: Unsteady | Reliable | PERFECT}',
  sling: '{mood: Small | Reliable | DEADEYE}',
  armor: '{mood: Heavy | Well-made | INVINCIBLE}',
}

/**
 * How an unknown pill or drink looks, shuffled per run. Each is a whole name with its own noun
 * (Naqbu adds "Potion"; this game does not), at most 16 letters.
 */
export const WOLF_POTION_LOOKS: [string, number][] = [
  ['Small white pill', 0xe8e8e8], ['Blue oval pill', 0x4080ff], ['Orange fizz', 0xff9030], ['Pink capsule', 0xff9ac0],
  ['Yellow tablet', 0xffe040], ['Chalky tablet', 0xd8d0c0], ['Red capsule', 0xe04050], ['Green gelcap', 0x60c060],
  ['Peach tablet', 0xffc8a0], ['Scored tablet', 0xf4f4f0], ['Lilac pill', 0xb8a0e8], ['Speckled pill', 0xb0a890],
  ['Flat cola', 0x8a4a28], ['Milky drink', 0xf0ece0], ['Murky vial', 0x8a6a40], ['Cloudy vial', 0xc8d0d8],
  ['Clear vial', 0xe0f0ff], ['Green fizz', 0x40e060], ['Red syrup', 0xc02030], ['Grey caplet', 0x909098],
  ['Foil sachet', 0xc0c8d0], ['Pale blue pill', 0xa0d0ff], ['Brown bottle', 0x9a6030], ['Unmarked pill', 0xd0d0c0],
]

/** Scraps of words that unknown notes are titled with, as if torn from paper (two to a note). */
export const WOLF_NOTE_WORDS: string[] = [
  'call me', "don't", 'sorry', '4B', 'Tuesday', 'back soon', 'please', 'milk', 'keys', 'under the mat',
  '11:40', 'not you', 'remember', 'eat something', 'the 38', 'platform 2', 'love', 'wait', 'no', 'we tried',
  'rent due', 'tonight', 'be kind', 'take them', "it's okay", 'east exit', 'last bus', 'door code', 'Pine St',
  '5:40', 'room 12', 'sleep', 'I know', 'stay', 'Dr. Imani', 'refill', 'Thursday', 'so tired', 'ask Priya', 'N.',
]
