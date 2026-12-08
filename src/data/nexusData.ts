export type GameGenre = 'All' | 'Battle Royale' | 'Tactical FPS' | 'Arena Racing';

export interface GameItem {
  id: string;
  title: string;
  genre: Exclude<GameGenre, 'All'>;
  platform: string;
  activePlayers: string;
  prizePool: string;
  region: string;
  rating: string;
  image: string;
  summary: string;
  modes: string[];
  tacticalNote: string;
  divisionTag: string;
}

export interface DivisionMode {
  id: string;
  label: string;
  mapName: string;
  teamFormat: string;
  matchDuration: string;
  description: string;
  loadoutTip: string;
  nextCup: string;
}

export interface NewsArticle {
  id: string;
  title: string;
  category: string;
  publishedAt: string;
  readTime: string;
  author: string;
  image: string;
  excerpt: string;
  body: string[];
}

export interface LeaderboardEntry {
  rank: number;
  handle: string;
  clan: string;
  game: 'Free Fire' | 'BGMI' | 'Valorant' | 'Apex Legends';
  matches: number;
  kdRatio: number;
  winRate: number;
  points: number;
}

export const HERO_IMAGE = '/src/assets/images/hero_nexus_arena_1795400790800.jpg';
export const FREE_FIRE_IMAGE = '/src/assets/images/free_fire_spotlight_1795400790043.jpg';
export const BGMI_IMAGE = '/src/assets/images/bgmi_spotlight_1795400790478.jpg';

export const HERO_METRICS = [
  { label: 'Active Tournaments', value: '18' },
  { label: 'Registered Squads', value: '4,280' },
  { label: 'Season Prize Pool', value: '$125,000' },
  { label: 'Server Tick Rate', value: '128 Hz' },
];

export const FEATURED_GAMES: GameItem[] = [
  {
    id: 'free-fire-max',
    title: 'Free Fire Max',
    genre: 'Battle Royale',
    platform: 'Mobile / Crossplay',
    activePlayers: '142K online',
    prizePool: '$40,000 Cup',
    region: 'South Asia & SEA',
    rating: '4.8 / 5',
    image: FREE_FIRE_IMAGE,
    summary:
      'Fast-paced 50-player survival drops and 4v4 Clash Squad skirmishes built for aggressive rotations and tight Gloo Wall utility.',
    modes: ['Bermuda Ranked', 'Clash Squad 4v4', 'Guild Wars'],
    tacticalNote:
      'Pair Tatsuya dash entry with double-sniper anchor coverage from Clock Tower high ground.',
    divisionTag: 'Free Fire',
  },
  {
    id: 'bgmi',
    title: 'Battlegrounds Mobile India',
    genre: 'Battle Royale',
    platform: 'iOS / Android',
    activePlayers: '185K online',
    prizePool: '$50,000 Series',
    region: 'India Pro Circuit',
    rating: '4.9 / 5',
    image: BGMI_IMAGE,
    summary:
      '100-player tactical survival across Erangel, Miramar, and Sanhok with disciplined compound holds, vehicle rotations, and TPP/FPP scrims.',
    modes: ['Erangel Classic', 'Miramar Pro Scrims', 'TDM Warehouse'],
    tacticalNote:
      'Secure center-circle compounds by Phase 3 and preserve smoke grenades for late open-field pushes.',
    divisionTag: 'BGMI',
  },
  {
    id: 'valorant',
    title: 'Valorant Tactical Protocol',
    genre: 'Tactical FPS',
    platform: 'PC Competitive',
    activePlayers: '98K online',
    prizePool: '$20,000 Masters',
    region: 'APAC & Global',
    rating: '4.8 / 5',
    image: '/src/assets/images/game_tactical_fps_1795400790363.jpg',
    summary:
      'Precision 5v5 character-based tactical shooter where utility timing, economy management, and crossfire setups decide every round.',
    modes: ['Premier 5v5', 'Competitive Ranked', 'Swiftplay Scrims'],
    tacticalNote:
      'Layer recon dart + flash timings on A-main choke points before committing spike carriers.',
    divisionTag: 'Valorant',
  },
  {
    id: 'apex-orbital',
    title: 'Apex Legends Orbital',
    genre: 'Battle Royale',
    platform: 'PC / Console',
    activePlayers: '76K online',
    prizePool: '$15,000 Open',
    region: 'APAC North & South',
    rating: '4.7 / 5',
    image: '/src/assets/images/game_scifi_royale_1795400790707.jpg',
    summary:
      'High-velocity movement battle royale combining vertical mobility, shield swapping, and coordinated three-player ability combos.',
    modes: ['Trios Ranked', 'ALGS Scrim Lobby', 'Mixtape Control'],
    tacticalNote:
      'Prioritize ring console scans early and rotate via evac towers before choke points lock down.',
    divisionTag: 'Apex Legends',
  },
  {
    id: 'rocket-nitro',
    title: 'Nitro League Arena',
    genre: 'Arena Racing',
    platform: 'PC / Console',
    activePlayers: '54K online',
    prizePool: '$10,000 Grand Prix',
    region: 'Global Open',
    rating: '4.7 / 5',
    image: '/src/assets/images/game_cyber_racing_1795400791194.jpg',
    summary:
      'High-octane vehicular stadium competition blending supersonic boost control, aerial redirects, and split-second defensive saves.',
    modes: ['3v3 Standard', '2v2 Doubles', '1v1 Duel Bracket'],
    tacticalNote:
      'Maintain third-man back-post rotation and conserve boost pads along midfield transition lanes.',
    divisionTag: 'General Inquiry',
  },
  {
    id: 'shadow-vault',
    title: 'Shadow Vault Siege',
    genre: 'Tactical FPS',
    platform: 'PC / Crossplay',
    activePlayers: '61K online',
    prizePool: '$12,500 Invitational',
    region: 'APAC & EU',
    rating: '4.6 / 5',
    image: '/src/assets/images/game_tactical_fps_1795400790363.jpg',
    summary:
      'Close-quarters breach-and-clear esports circuit centered on destructible sightlines, drone intel, and synchronized vertical pushes.',
    modes: ['5v5 Bomb Defusal', 'Hostage Extraction', 'Custom Scrims'],
    tacticalNote:
      'Clear vertical floorboards above objective anchors before triggering hard-breach charges.',
    divisionTag: 'Valorant',
  },
];

export const FREE_FIRE_MODES: DivisionMode[] = [
  {
    id: 'bermuda-br',
    label: 'Bermuda Ranked',
    mapName: 'Bermuda Remastered',
    teamFormat: '4-Player Squads (48 Players)',
    matchDuration: '14–16 min per match',
    description:
      'Full 12-squad competitive lobby scoring both placement points and elimination bonuses across Clock Tower, Pochinok, and Peak.',
    loadoutTip: 'SCAR-L / M1887 + Gloo Wall Melter utility',
    nextCup: 'Saturday · 19:00 IST · $15,000 Pool',
  },
  {
    id: 'clash-squad',
    label: 'Clash Squad 4v4',
    mapName: 'Kalahari / Bermuda Rotations',
    teamFormat: '4v4 Best-of-7 Economy Rounds',
    matchDuration: '8–10 min per series',
    description:
      'High-tempo round-based elimination format emphasizing fast economy reads, synchronized flanks, and tight Gloo Wall trades.',
    loadoutTip: 'MP40 Cobra + Desert Eagle eco opener',
    nextCup: 'Wednesday · 20:30 IST · $8,000 Bracket',
  },
  {
    id: 'guild-wars',
    label: 'Guild Wars Series',
    mapName: 'Purgatory & NeXTerra',
    teamFormat: 'Clan Roster League (16 Guilds)',
    matchDuration: '6-Match Weekly Point Race',
    description:
      'Season-long guild standings where registered clans accumulate weekly match points toward the Nexus Major offline finals.',
    loadoutTip: 'AC80 Marksman + MAG-7 close anchor',
    nextCup: 'Sunday · 18:00 IST · Major Qualifier',
  },
];

export const BGMI_MODES: DivisionMode[] = [
  {
    id: 'erangel-pro',
    label: 'Erangel Pro Circuit',
    mapName: 'Erangel 2.0 (8x8 km)',
    teamFormat: '16 Squads · 64-Player Pro Lobby',
    matchDuration: '28–32 min per match',
    description:
      'Official Nexus point-table lobbies featuring disciplined drop splits at Pochinki, Georgopol, and Mylta Power with hard-shift zone rules.',
    loadoutTip: 'M416 (6x to 3x) + DBS close-quarters swap',
    nextCup: 'Friday · 20:00 IST · $25,000 League',
  },
  {
    id: 'miramar-scrims',
    label: 'Miramar Ridge Scrims',
    mapName: 'Miramar Desert',
    teamFormat: '16 Squads · Long-Range Sniping',
    matchDuration: '30–34 min per match',
    description:
      'Open-terrain vehicle rotations and ridge-control battles around Pecado and Los Leones testing IGL zone prediction and DMR accuracy.',
    loadoutTip: 'Mini-14 / SLR + UMP45 compound sidearm',
    nextCup: 'Saturday · 21:00 IST · Scrim Finals',
  },
  {
    id: 'tdm-warehouse',
    label: 'TDM Arena 4v4',
    mapName: 'Warehouse & Hangar',
    teamFormat: '4v4 First to 40 Eliminations',
    matchDuration: '7 min high-speed duel',
    description:
      'Pure mechanical gunskill warm-ups and 1v1 / 4v4 knockout brackets focused on jiggle peeks, pre-fire angles, and crouch-spray control.',
    loadoutTip: 'AKM / M762 iron-sight aggression',
    nextCup: 'Daily · 18:00 IST · Open Ladder',
  },
];

export const NEWS_ARTICLES: NewsArticle[] = [
  {
    id: 'nexus-winter-major',
    title: 'Nexus Winter Major Announces $125,000 Cross-Division Prize Pool',
    category: 'Tournaments',
    publishedAt: 'Nov 18, 2026',
    readTime: '4 min read',
    author: 'Rohan Verma',
    image: '/src/assets/images/news_championship_stage_1795400790624.jpg',
    excerpt:
      'Sixteen invited squads and eight open-qualifier teams converge across Free Fire Max, BGMI, and Valorant in our largest winter circuit yet.',
    body: [
      'Nexus Gaming officially opens open-bracket qualifiers for the 2026 Winter Major, expanding total prize payouts to $125,000 across three flagship divisions.',
      'Free Fire Max and BGMI squads will compete across three consecutive weekend qualifier waves using standardized 10-point placement and 1-point-per-elimination scoring.',
      'Grand Finals will feature dedicated observer feeds, zero-delay lobby hosting on 128 Hz regional nodes, and direct seedings into the 2027 Spring Invitational.',
    ],
  },
  {
    id: 'free-fire-meta-patch',
    title: 'Free Fire Clash Squad Meta Shift: Breaking Down Gloo Wall & Dash Timing',
    category: 'Strategy',
    publishedAt: 'Nov 15, 2026',
    readTime: '5 min read',
    author: 'Ananya Nair',
    image: FREE_FIRE_IMAGE,
    excerpt:
      'How top Nexus Clash Squad rosters are adapting weapon economy and entry timing after the latest armor penetration adjustments.',
    body: [
      'Aggressive first-round rushes have evolved significantly following recent SMG damage falloff updates in Clash Squad Ranked.',
      'Top-ranked Nexus squads now split two-man entry duos with long-angle marksman cover, forcing defenders to burn Gloo Wall utility before second-wave flanks arrive.',
      'Practicing timed grenade cooks from mid-lane cover remains the single highest-impact adjustment for squads climbing past Heroic.',
    ],
  },
  {
    id: 'bgmi-erangel-rotations',
    title: 'BGMI Zone Blueprint: Winning Phase 4 Compound Splits on Erangel',
    category: 'Esports Analysis',
    publishedAt: 'Nov 12, 2026',
    readTime: '6 min read',
    author: 'Kabir Malhotra',
    image: BGMI_IMAGE,
    excerpt:
      'Data from 120 Nexus Pro Scrims reveals why early vehicle staging outperforms late edge-hugging in modern competitive lobbies.',
    body: [
      'Across 120 tracked Erangel scrim matches this season, squads securing center-ring compounds prior to Phase 3 closure posted a 64% top-four finish rate.',
      'Preserving two healthy Dacia or UAZ vehicles for emergency late-circle cover has become non-negotiable when zones shift toward open fields south of Pochinki.',
      'IGLs looking to sharpen rotation timing can join nightly custom rooms through the Nexus Contact desk.',
    ],
  },
];

export const LEADERBOARD_PLAYERS: LeaderboardEntry[] = [
  { rank: 1, handle: 'NXS_Vortex', clan: 'NXS', game: 'BGMI', matches: 148, kdRatio: 5.42, winRate: 38.5, points: 4890 },
  { rank: 2, handle: 'KuroBlaze', clan: 'SYN', game: 'Free Fire', matches: 210, kdRatio: 6.18, winRate: 44.2, points: 4760 },
  { rank: 3, handle: 'AetherAim', clan: 'VLK', game: 'Valorant', matches: 132, kdRatio: 1.94, winRate: 63.6, points: 4615 },
  { rank: 4, handle: 'ShadowKestrel', clan: 'NXS', game: 'BGMI', matches: 156, kdRatio: 4.88, winRate: 35.9, points: 4490 },
  { rank: 5, handle: 'CrimsonRush', clan: 'OBX', game: 'Free Fire', matches: 198, kdRatio: 5.71, winRate: 41.0, points: 4420 },
  { rank: 6, handle: 'PulseRift', clan: 'ARC', game: 'Apex Legends', matches: 164, kdRatio: 4.15, winRate: 31.2, points: 4285 },
  { rank: 7, handle: 'ZenithIGL', clan: 'DRG', game: 'BGMI', matches: 141, kdRatio: 4.32, winRate: 34.0, points: 4190 },
  { rank: 8, handle: 'ViperFrost', clan: 'SYN', game: 'Free Fire', matches: 185, kdRatio: 5.09, winRate: 37.8, points: 4110 },
  { rank: 9, handle: 'NovaStrike', clan: 'VLK', game: 'Valorant', matches: 124, kdRatio: 1.76, winRate: 58.1, points: 3980 },
  { rank: 10, handle: 'GhostMamba', clan: 'PHX', game: 'BGMI', matches: 139, kdRatio: 3.96, winRate: 29.5, points: 3860 },
];

export type TournamentGame = 'Free Fire' | 'BGMI';
export type RegistrationGame =
  | TournamentGame
  | 'Valorant'
  | 'Apex Legends'
  | 'General Inquiry';
export type TournamentStatus =
  | 'Open'
  | 'Filling Fast'
  | 'Check-In Soon'
  | 'Closed'
  | 'Completed';
export type RegistrationStatus = 'pending' | 'approved' | 'rejected';

export interface TournamentMatch {
  id: string;
  title: string;
  game: 'Free Fire' | 'BGMI' | 'Valorant';
  mode: string;
  map: string;
  date: string;
  time: string;
  prizePool: string;
  maxSquads: number;
  registeredSquads: number;
  entryFee: string;
  status: TournamentStatus;
  createdAt?: number;
  updatedAt?: number;
}

export interface SquadMember {
  playerName: string;
  gameUid: string;
  role: 'IGL' | 'Rusher' | 'Sniper' | 'Support';
}

export interface TournamentRegistration {
  id: string;
  userId: string;
  game: RegistrationGame;
  tournamentId: string;
  tournamentName: string;
  captainName: string;
  captainUid: string;
  captainEmail: string;
  squadName: string;
  squadTag: string;
  members: SquadMember[];
  status: RegistrationStatus;
  submittedAt: string;
  playerName?: string;
  email?: string;
  gameDivision?: string;
  rosterDetails?: string;
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  playerHandle: string;
  preferredGame: TournamentGame;
  role: 'player' | 'admin';
}

export const UPCOMING_MATCHES: TournamentMatch[] = [
  {
    id: 'ff-bermuda-cup',
    title: 'Nexus Free Fire Bermuda Cup',
    game: 'Free Fire',
    mode: 'Battle Royale Squads',
    map: 'Bermuda Remastered',
    date: 'Nov 28, 2026',
    time: '19:00 IST',
    prizePool: '$15,000',
    maxSquads: 48,
    registeredSquads: 41,
    entryFee: 'Free Entry',
    status: 'Filling Fast',
  },
  {
    id: 'bgmi-erangel-league',
    title: 'BGMI Erangel Pro Scrim Series',
    game: 'BGMI',
    mode: '64-Player Pro Lobby',
    map: 'Erangel 2.0',
    date: 'Nov 29, 2026',
    time: '20:00 IST',
    prizePool: '$25,000',
    maxSquads: 32,
    registeredSquads: 26,
    entryFee: 'Free Entry',
    status: 'Open',
  },
  {
    id: 'ff-clash-squad',
    title: 'Clash Squad 4v4 Knockout',
    game: 'Free Fire',
    mode: '4v4 Best-of-7',
    map: 'Kalahari / Bermuda',
    date: 'Dec 02, 2026',
    time: '20:30 IST',
    prizePool: '$8,000',
    maxSquads: 32,
    registeredSquads: 21,
    entryFee: 'Free Entry',
    status: 'Open',
  },
  {
    id: 'bgmi-miramar-finals',
    title: 'Miramar Ridge Tactical Cup',
    game: 'BGMI',
    mode: 'Squad FPP/TPP',
    map: 'Miramar Desert',
    date: 'Dec 05, 2026',
    time: '21:00 IST',
    prizePool: '$18,000',
    maxSquads: 32,
    registeredSquads: 29,
    entryFee: 'Free Entry',
    status: 'Check-In Soon',
  },
  {
    id: 'val-masters-open',
    title: 'Valorant Protocol Winter Open',
    game: 'Valorant',
    mode: '5v5 Premier Bracket',
    map: 'Ascent / Haven',
    date: 'Dec 07, 2026',
    time: '18:30 IST',
    prizePool: '$20,000',
    maxSquads: 16,
    registeredSquads: 12,
    entryFee: 'Free Entry',
    status: 'Open',
  },
  {
    id: 'bgmi-tdm-brawl',
    title: 'BGMI Warehouse 4v4 Blitz',
    game: 'BGMI',
    mode: 'TDM 4v4',
    map: 'Warehouse',
    date: 'Dec 09, 2026',
    time: '18:00 IST',
    prizePool: '$5,000',
    maxSquads: 64,
    registeredSquads: 38,
    entryFee: 'Free Entry',
    status: 'Open',
  },
];

export const INITIAL_REGISTRATIONS: TournamentRegistration[] = [
  {
    id: 'REG-8401',
    userId: 'seed-player-1',
    game: 'Free Fire',
    tournamentId: 'ff-bermuda-cup',
    tournamentName: 'Nexus Free Fire Bermuda Cup',
    captainName: 'Rohan Nair',
    captainUid: '2049183721',
    captainEmail: 'rohan@syndicate.gg',
    squadName: 'Syndicate Blaze',
    squadTag: 'SYN',
    members: [
      { playerName: 'Rohan Nair', gameUid: '2049183721', role: 'IGL' },
      { playerName: 'Karan Mehta', gameUid: '2049189912', role: 'Rusher' },
      { playerName: 'Vikram Das', gameUid: '2051204812', role: 'Sniper' },
      { playerName: 'Arjun Patel', gameUid: '2058831920', role: 'Support' },
    ],
    status: 'approved',
    submittedAt: '2026-11-20 14:22',
  },
  {
    id: 'REG-8402',
    userId: 'seed-player-2',
    game: 'BGMI',
    tournamentId: 'bgmi-erangel-league',
    tournamentName: 'BGMI Erangel Pro Scrim Series',
    captainName: 'Siddharth Rao',
    captainUid: '5182930412',
    captainEmail: 'sid@vortexesports.in',
    squadName: 'Vortex Prime',
    squadTag: 'VTX',
    members: [
      { playerName: 'Siddharth Rao', gameUid: '5182930412', role: 'IGL' },
      { playerName: 'Devansh Kulkarni', gameUid: '5182948831', role: 'Rusher' },
      { playerName: 'Manav Joshi', gameUid: '5190381277', role: 'Sniper' },
      { playerName: 'Pranav Iyer', gameUid: '5194420198', role: 'Support' },
    ],
    status: 'approved',
    submittedAt: '2026-11-20 16:05',
  },
  {
    id: 'REG-8403',
    userId: 'seed-player-3',
    game: 'Free Fire',
    tournamentId: 'ff-clash-squad',
    tournamentName: 'Clash Squad 4v4 Knockout',
    captainName: 'Aditya Verma',
    captainUid: '1938472610',
    captainEmail: 'aditya@obsidianff.gg',
    squadName: 'Obsidian Phantoms',
    squadTag: 'OBX',
    members: [
      { playerName: 'Aditya Verma', gameUid: '1938472610', role: 'IGL' },
      { playerName: 'Nikhil Sharma', gameUid: '1938478122', role: 'Rusher' },
      { playerName: 'Harshil Jain', gameUid: '1940129384', role: 'Sniper' },
      { playerName: 'Tushar Bose', gameUid: '1944812039', role: 'Support' },
    ],
    status: 'pending',
    submittedAt: '2026-11-21 11:40',
  },
  {
    id: 'REG-8404',
    userId: 'seed-player-4',
    game: 'BGMI',
    tournamentId: 'bgmi-miramar-finals',
    tournamentName: 'Miramar Ridge Tactical Cup',
    captainName: 'Ishaan Kapoor',
    captainUid: '5291038475',
    captainEmail: 'ishaan@dragonclaw.gg',
    squadName: 'Dragon Claw',
    squadTag: 'DRG',
    members: [
      { playerName: 'Ishaan Kapoor', gameUid: '5291038475', role: 'IGL' },
      { playerName: 'Kabir Malhotra', gameUid: '5291099123', role: 'Rusher' },
      { playerName: 'Yashwant Gill', gameUid: '5294481209', role: 'Sniper' },
      { playerName: 'Aniket Roy', gameUid: '5298810234', role: 'Support' },
    ],
    status: 'pending',
    submittedAt: '2026-11-21 19:12',
  },
  {
    id: 'REG-8405',
    userId: 'seed-player-5',
    game: 'BGMI',
    tournamentId: 'bgmi-tdm-brawl',
    tournamentName: 'BGMI Warehouse 4v4 Blitz',
    captainName: 'Meera Krishnan',
    captainUid: '5371928374',
    captainEmail: 'meera@valkyriegaming.in',
    squadName: 'Valkyrie Strike',
    squadTag: 'VLK',
    members: [
      { playerName: 'Meera Krishnan', gameUid: '5371928374', role: 'IGL' },
      { playerName: 'Riya Deshmukh', gameUid: '5371990128', role: 'Rusher' },
      { playerName: 'Tanvi Menon', gameUid: '5374481920', role: 'Sniper' },
      { playerName: 'Sanya Gupta', gameUid: '5378820193', role: 'Support' },
    ],
    status: 'approved',
    submittedAt: '2026-11-22 09:30',
  },
];

