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

export const DEFAULT_JEOPARDY_SET = 'mogul-money-1'
export const JEOPARDY_SETS = [
  { id: DEFAULT_JEOPARDY_SET, title: 'Mogul Money: Game 1', rounds, final, backups },
]

export function getJeopardySet(setId = DEFAULT_JEOPARDY_SET) {
  return JEOPARDY_SETS.find(({ id }) => id === setId)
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
