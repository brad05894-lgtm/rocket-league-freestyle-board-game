const textClues = (categoryId, step, prompts) => prompts.map((prompt, index) => ({
  id: categoryId + '-' + (index + 1),
  value: step * (index + 1),
  prompt,
}))
const category = (id, title, step, prompts) => ({ id, title, clues: textClues(id, step, prompts) })

const rounds = {
  normal: {
    title: 'Jeopardy',
    categories: [
      category('live', 'Live Broadcast', 100, [
        'This subreddit collects memorable moments and mishaps from livestreams.',
        'Farm animals kept for products such as meat and milk are collectively called this.',
        'Elon Musk’s guest-host appearance on this sketch comedy show in 2021 coincided with a drop in Dogecoin.',
        'This filmmaking approach uses real performers and sets in place of animation.',
        'This 1985 benefit concert for Ethiopian famine relief was broadcast around the world.',
      ]),
      category('music', 'Music Nerd', 100, [
        'This Compton rapper released “Not Like Us” in 2024.',
        'This grunge band put “Smells Like Teen Spirit” on its 1991 album Nevermind.',
        'This French electronic duo teamed up with Pharrell Williams and Nile Rodgers on “Get Lucky.”',
        'This 1986 Metallica album opens with “Battery” and includes the instrumental “Orion.”',
        'This jazz trumpeter led the 1959 album Kind of Blue, which opens with “So What.”',
      ]),
      category('pros', 'Rocket League Pros', 100, [
        'This NRG player scored the zero-second equalizer in the Season 5 Worlds grand final that prompted Shogun’s famous call.',
        'This French prodigy joined Alpha54 and Radosin on Team Vitality in 2023 and won Worlds with them that year.',
        'This Cloud9 player scored a famous ceiling shot against Method at the Season 4 World Championship.',
        'This pro won his fourth Worlds title with NRG in Madrid at the Season 8 World Championship.',
        'This Italian pro won the Season 2 world title on Flipsid3 Tactics alongside Markydooda and gReazymeister.',
      ]),
      category('sub', 'Subathon', 100, [
        'This sandwich chain known for its footlongs got its start as Pete’s Super Submarines.',
        'The vessel at the center of the 1990 thriller The Hunt for Red October is this kind of craft.',
        'In this Key & Peele sketch, Mr. Garvey takes attendance and mispronounces names like Aaron.',
        'This Normal-type Pokémon move uses one-quarter of the user’s maximum HP to create a decoy.',
        'This adjective describes a message designed to stay below the viewer’s level of conscious awareness.',
      ]),
      category('words', 'Words in Rocket League', 100, [
        'This toy brand is famous for plastic bricks that snap together.',
        'This Dragon Ball hero, known for his orange gi, fires a Kamehameha.',
        'In Valve’s first Portal game, Aperture Science promises test subjects this dessert.',
        'This Minecraft fishing-rod enchantment shortens the wait for a bite without boosting your odds of treasure.',
        'This mathematician’s surname appears in the name of the formula eⁱˣ = cos x + i sin x.',
      ]),
    ],
  },
  double: {
    title: 'Double Jeopardy',
    categories: [
      category('before', 'Before and After', 200, [
        'The flying boss in Minecraft’s obsidian-tower dimension meets the anime where Goku first goes Super Saiyan against Frieza.',
        'The paid membership from Jeff Bezos’s online retailer that bundles fast shipping and streaming meets the title of the person who leads the United Kingdom’s government.',
        'The land at Universal Studios Japan with a Mario Kart ride meets Blizzard’s online role-playing game set in Azeroth that launched in 2004.',
        'Riot’s five-on-five game played on Summoner’s Rift meets the Nickelodeon game show where a talking stone head named Olmec guided contestants.',
        'Pink Floyd’s 1973 album featuring “Time” and “Money” meets Marvel’s masked hero Marc Spector, who serves the Egyptian god Khonshu.',
      ]),
      category('cum', 'Cum in Me', 200, [
        'This procedure, often performed outside religious settings too, is part of the Jewish ceremony known as a brit milah or bris.',
        'This is the distance around a circle.',
        'This verb means to give in to pressure or temptation.',
        'This is the person who currently holds an office, especially an elected one.',
        'This noun means a small amount, as in “a ___ of common sense.”',
      ]),
      category('science', 'Chemistry and Physical Science', 200, [
        'This element has atomic number 1.',
        'This ionized state of matter is often listed fourth, after solid, liquid, and gas.',
        'This type of bond holds oppositely charged ions together, as in sodium chloride.',
        'Hydrocarbons consist entirely of these two elements.',
        'Including oganesson, group 18 of the periodic table contains this many elements.',
      ]),
      category('philosophy', 'Philosophy', 200, [
        'In The Republic, this Greek philosopher compares people who mistake appearances for reality to prisoners watching shadows on a wall.',
        'This French philosopher is known for the line “I think, therefore I am.”',
        'Jeremy Bentham and John Stuart Mill defended this moral theory, which judges actions by how much overall well-being they produce.',
        'In one version of this unconditional command from Immanuel Kant, you ask whether the rule behind your action could become a universal law.',
        'In John Rawls’s thought experiment for choosing fair rules, this device prevents you from knowing your own class, talents, or place in society.',
      ]),
      {
        id: 'cars',
        title: 'Guess That Rocket League Car!',
        clues: [200, 400, 600, 800, 1000].map((value, index) => ({
          id: 'cars-' + (index + 1),
          visual: 'shape-' + value + '.webp',
          prompt: 'This Rocket League car body is shown in silhouette.',
          value,
        })),
      },
    ],
  },
}

const final = {
  category: 'Rocket League by the Numbers',
  scoring: 'closest',
  prompt: 'In its July 2017 second-anniversary recap, Psyonix reported that Rocket League averaged this many players per day over the preceding 12 months. Give your closest estimate.',
}

const backups = [
  { id: 'backup-bonn', title: 'Music History', prompt: 'Ludwig van Beethoven was born in this city on the Rhine.' },
  { id: 'backup-bell', title: 'Inventions', prompt: 'This Scottish-born inventor and teacher of the deaf is often called the father of the telephone.' },
  { id: 'backup-border', title: 'Geography', prompt: 'These two countries share the world’s longest international land border.' },
]

const gameOneHalfRounds = {
  normal: {
    title: 'Jeopardy',
    categories: [
      category('live', 'Live Broadcast', 100, [
        'This is the service you choose when you want a pizza brought to your door instead of picking it up.',
        'This organ produces bile and breaks down most of the alcohol you drink.',
        'Known as the Reds, this Premier League club plays its home matches at Anfield.',
        'Paul McCartney and Wings performed the title song for this 1973 Bond film, Roger Moore’s first as 007.',
        'In this Jonathan Swift satire, a ship’s surgeon travels to Lilliput and later to a land ruled by intelligent horses.',
      ]),
      category('music', 'Music Nerd', 100, [
        'This Canadian rapper included “Hotline Bling” on his 2016 album Views.',
        'This band recorded “In the End” and “Crawling” for its debut album Hybrid Theory.',
        'This R&B singer opened his 2016 album Blonde with “Nikes.”',
        'This electronic producer put “Rumble,” a collaboration with Fred again.. and Flowdan, on Quest for Fire.',
        'This hip-hop group recorded “Scenario” with Leaders of the New School for its 1991 album The Low End Theory.',
      ]),
      category('pros', 'Rocket League Pros', 100, [
        'This longtime NRG player won his first RLCS world title alongside jstn. and Turbopolsa in Madrid in 2019.',
        'This Team BDS player won the 2022 RLCS World Championship with Extra and Seikoo.',
        'This French player won RLCS world titles with Gale Force and Dignitas before earning a third with Renault Vitality.',
        'This French player teamed with Joyo and rise. on Moist Esports to win the 2022 Spring Major in London.',
        'This Season 3 World Championship MVP won the final with Remkoe and Turbopolsa as part of Northern Gaming.',
      ]),
      category('sub', 'Subathon', 100, [
        'These lines of text let you read translated dialogue while a movie plays in its original language.',
        'This button on a YouTube channel adds that channel to the list of creators you follow.',
        'In a home theater, this speaker is built to handle the deepest bass.',
        'This process turns solid dry ice directly into gas without going through a liquid phase.',
        'This is the name of the adventure mode in Super Smash Bros. Brawl, where giant bombs pull pieces of the world into another dimension.',
      ]),
      category('words', 'Words in Rocket League', 100, [
        'This black fossil fuel traditionally supplies a snowman’s eyes.',
        'In Minecraft, this mountain mob can drop a horn when it rams certain hard blocks.',
        'This five-letter word means either an angry look or harsh light that makes a screen hard to read.',
        'In golf, this bird’s name is also the score for completing a hole two strokes under par.',
        'This eight-letter verb means to keep a quantity within set limits, as a thermostat does to room temperature.',
      ]),
    ],
  },
  double: {
    title: 'Double Jeopardy',
    categories: [
      category('before', 'Before and After', 200, [
        'The Marvel movie in which three versions of Peter Parker meet each other meets the baseball hit that lets a batter circle all the bases.',
        'The Naughty Dog game following Joel and Ellie meets the tennis Grand Slam held in Queens, New York.',
        'Psyonix’s car soccer game meets the international organization set up after World War I to preserve peace.',
        'The 2018 Nintendo Switch board game that introduced Partner Party meets the multiplayer brawler where floppy dogs, cats, and other creatures fight in physics-based arenas.',
        'The 2017 Zelda adventure where Link wakes from a hundred-year sleep meets the nickname for the American frontier in gunslinger movies.',
      ]),
      category('cum', 'Cum in Me', 200, [
        'This crisp green vegetable is the usual starting point for dill pickles.',
        'This kind of nonfiction film tells a true story using material like interviews and archival footage.',
        'This verb describes what unread messages do as they build up over time.',
        'These puffy clouds with flat bases often look like cotton balls on a fair-weather day.',
        'This verb means to find a way around a rule or an obstacle.',
      ]),
      category('science', 'Chemistry and Physical Science', 200, [
        'Rust forms when iron reacts with water and this element in the air.',
        'This quantity, measured in newtons, is the gravitational force acting on an object.',
        'Atoms of the same element with different numbers of neutrons are examples of these.',
        'This law says a fixed amount of gas has pressure inversely proportional to its volume at constant temperature.',
        'This SI unit of electric potential equals one joule per coulomb.',
      ]),
      category('states', 'U.S. Geography', 200, [
        'Yosemite National Park and the city of San Diego are both in this state.',
        'El Paso and Big Bend National Park are both in this state.',
        'This state is home to Hot Springs National Park and has its capital at Little Rock.',
        'In this state, Glacier National Park’s Going-to-the-Sun Road crosses the Continental Divide at Logan Pass.',
        'A bend in the Mississippi River cuts off a small part of this state near New Madrid, Missouri. To get to that piece by road, you have to drive through Tennessee.',
      ]),
      {
        id: 'cars',
        title: 'Guess That Rocket League Car!',
        clues: [200, 400, 600, 800, 1000].map((value, index) => ({
          id: 'cars-' + (index + 1),
          visual: 'shape-15-' + value + '.webp',
          prompt: 'This Rocket League car body is shown in silhouette.',
          value,
        })),
      },
    ],
  },
}

const gameOneHalfFinal = {
  category: 'Rocket League by the Numbers',
  scoring: 'correct',
  prompt: 'When Dropshot debuted in 2017, a fully charged ball could damage up to 19 floor panels in a single hit on this hexagonal arena.',
}

const gameOneHalfBackups = [
  { id: 'backup-stronghold', title: 'Minecraft', prompt: 'A thrown Eye of Ender leads you to this structure containing an End portal.' },
  { id: 'backup-mohs', title: 'Physical Science', prompt: 'This scale measures mineral hardness from talc at 1 to diamond at 10.' },
  { id: 'backup-michigan', title: 'Great Lakes', prompt: 'This is the only Great Lake completely within the United States.' },
]

const gameTwoRounds = {
  normal: {
    title: 'Jeopardy',
    categories: [
      category('bonds', 'Common Bonds', 100, [
        'Optimus, Number, Amazon',
        'Cherry, Pipe, Time',
        'Curry, Gun, Talcum',
        'Birthday, Business, Meghan Markle',
        'Sand, Shadow, Shoe',
      ]),
      category('anime', 'Anime Nerd', 100, [
        'This young ninja of the Hidden Leaf Village dreams of becoming Hokage, the village’s leader.',
        'In Death Note, this student finds a notebook that kills people whose names are written in it.',
        'In Jujutsu Kaisen, Yuji Itadori becomes the host of this curse after swallowing one of his fingers.',
        'Edward and Alphonse Elric seek this legendary object to restore their bodies in Fullmetal Alchemist: Brotherhood.',
        'In Cowboy Bebop, this former police officer captains the Bebop and hunts bounties alongside Spike Spiegel.',
      ]),
      category('palindromes', 'Palindromes', 100, [
        'A vehicle built or modified to compete on a motorsport track goes by this two-word name.',
        'This detection system uses reflected radio waves to locate an object and measure how far away it is.',
        'This is the full name of the boy sent to Camp Green Lake in Louis Sachar’s Holes.',
        'Honda sells this compact car as a sedan and a hatchback.',
        'This Pokémon has eight possible evolutions, including Vaporeon and Umbreon.',
      ]),
      // Keep the published tile IDs so room progress and Daily Doubles still resolve.
      category('running', 'Plato or Platinum?', 100, [
        '“I know that I know nothing.”',
        '“Money trees is the perfect place for shade.”',
        '“How you gonna win when you ain’t right within?”',
        '“If you gaze long into an abyss, the abyss also gazes into you.”',
        '“One must imagine Sisyphus happy.”',
      ]),
      {
        id: 'mechy',
        title: 'R U Mechy?',
        clues: [100, 200, 300, 400, 500].map((value, index) => ({
          id: 'mechy-' + (index + 1),
          video: 'mechy-' + value + '-mobile.mp4',
          prompt: 'This Rocket League mechanic or combo is shown in the clip.',
          value,
        })),
      },
    ],
  },
  double: {
    title: 'Double Jeopardy',
    categories: [
      category('states', 'U.S. Geography', 200, [
        'Grand Canyon National Park, including both the North Rim and the South Rim, is in this state.',
        'This state’s capital, Juneau, sits in its southeastern panhandle.',
        'The Mackinac Bridge connects this state’s Upper and Lower Peninsulas.',
        'This is the only U.S. state that shares a land border with exactly one other U.S. state.',
        'The Northwest Angle, the northernmost point of the contiguous United States, is part of this state.',
      ]),
      category('yo', '“YO”', 200, [
        '“Walk the dog” is a trick performed with this spinning toy attached to a string.',
        'Egg yolk helps emulsify oil in this creamy condiment often spread on sandwiches.',
        'This Japanese automaker makes the Corolla, the Camry, and the Prius.',
        'These colored wax sticks are used for drawing and coloring.',
        'This term describes an animal at an early stage of development, before it is called a fetus in humans.',
      ]),
      category('double-down', 'Double Down', 200, [
        'This nickname for miniature golf repeats the name of the stroke you use to roll the ball toward the hole.',
        'In this call-and-response joke, the listener’s first line is “Who’s there?”',
        'This repeated number describes a split in which both sides get exactly half.',
        'This Hawaiian name for the dolphinfish uses the same word twice.',
        'In Thailand, this small three-wheeled taxi typically has a roof and open sides.',
      ]),
      category('scramble', 'Car Scramble', 200, [
        'C R E M',
        'N E C F E N',
        'K O T B U R E A',
        'C F O H A S T K E R',
        'I D O N I S I',
      ]),
      category('christmas', 'Christmas Time', 200, [
        'This author published A Christmas Carol, the story of Ebenezer Scrooge, in 1843.',
        'This bishop of Myra inspired the Dutch Sinterklaas tradition and, eventually, Santa Claus.',
        'British and German soldiers famously stopped fighting in parts of the Western Front at Christmas in this year.',
        'This German-born husband of Queen Victoria helped make decorated Christmas trees fashionable in Victorian Britain.',
        'In 1843, this British civil servant, who later became the first director of the Victoria and Albert Museum, commissioned the first commercial Christmas card.',
      ]),
    ],
  },
}

const gameTwoFinal = {
  category: 'Rocket League Ranked',
  scoring: 'closest-sum',
  prompt: 'Using the Season 25 promotion benchmarks, give the MMR needed to reach Supersonic Legend in each ranked playlist: 1v1 Duel, 2v2 Doubles, and 3v3 Standard.',
  fields: ['1v1 Duel', '2v2 Doubles', '3v3 Standard'],
}

const gameTwoBackups = [
  { id: 'backup-mars', title: 'Astronomy', prompt: 'Iron-rich dust helps give this planet its nickname, the Red Planet.' },
  { id: 'backup-ollie', title: 'Skateboarding', prompt: 'This foundational skateboard trick lifts the board without grabbing it by popping the tail and sliding the front foot up the deck.' },
  { id: 'backup-torch', title: 'Minecraft', prompt: 'Place a stick directly below a piece of coal or charcoal in the crafting grid to make this light source.' },
]

export const DEFAULT_JEOPARDY_SET = 'game-1'
export const GAME_ONE_HALF_SET = 'game-1-5'
export const JEOPARDY_SETS = [
  { id: DEFAULT_JEOPARDY_SET, title: 'Game 1', rounds, final, backups },
  { id: GAME_ONE_HALF_SET, title: 'Game 1.5', rounds: gameOneHalfRounds, final: gameOneHalfFinal, backups: gameOneHalfBackups },
  { id: 'game-2', title: 'Game 2', rounds: gameTwoRounds, final: gameTwoFinal, backups: gameTwoBackups },
]

export const JEOPARDY_GAME_CHOICES = JEOPARDY_SETS.map(({ id, title }) => ({ id, title }))

export function getJeopardySet(setId = DEFAULT_JEOPARDY_SET) {
  // Game 1 was the only option in rooms created before the picker.
  return JEOPARDY_SETS.find(({ id }) => id === setId) || JEOPARDY_SETS[0]
}

export function roundClues(roundId, setId) {
  return (getJeopardySet(setId)?.rounds[roundId]?.categories || []).flatMap((group) =>
    group.clues.map((clue) => ({ ...clue, category: group.title })))
}

export function getJeopardyClue(roundId, id, setId) {
  return roundClues(roundId, setId).find((clue) => clue.id === id) ||
    getJeopardySet(setId)?.backups.find((clue) => clue.id === id)
}

export function jeopardyAsset(filename) {
  return (import.meta.env?.BASE_URL || '/') + 'jeopardy-cars/' + filename
}

export function jeopardyVideoAsset(filename) {
  return (import.meta.env?.BASE_URL || '/') + 'jeopardy-clips/' + filename
}
