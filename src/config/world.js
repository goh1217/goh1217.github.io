// ============================================================================
// WORLD CONFIG — NPC casting, positions, and dialogue.
// To recast a character into a different role, just change its `model:` line.
// Models live in /public/models/. `model: null` => procedural placeholder totem.
// ============================================================================

import { PROFILE, EDUCATION } from '../data/portfolio.js';

const M = (file) => `/models/${file}`;

// Map is ~ 60 x 60 units. Spawn/center is [0,0]. +z is "south" (toward the gate).
export const NPCS = [
  // ---- 1. GUIDE ----------------------------------------------------------
  {
    id: 'guide',
    name: 'The Guide',
    model: M('esquie.glb'),
    heightHint: 3.0,
    position: [0, 0, 7],
    accent: '#4cc9f0',
    dialogue: {
      start: {
        lines: [
          "Welcome, traveler! You've arrived in the world of Chang Zhe — a Computer Science student, full-stack developer, and AI builder from Johor, Malaysia.",
          'Getting around is easy: use WASD to walk, drag the mouse to look, and press E near anyone with a name tag to talk. On a phone, use the joystick and tap.',
          'Every character here has a story to tell about Chang Zhe — his studies, his award-winning projects, his skills, and how to reach him.',
        ],
        choices: [
          { label: 'Where should I start?', next: 'hint' },
          { label: "I'll explore on my own.", next: 'bye' },
        ],
      },
      hint: {
        lines: [
          'Head to the Mentor by the plaza to learn his background, then visit the Projects District to see what he has built. The Champion guards his trophies, and the Keeper waits at the gate.',
        ],
        next: 'bye',
      },
      bye: {
        lines: ['Enjoy the journey — and you can hit "Classic site" in the corner anytime. Off you go!'],
        end: true,
      },
    },
  },

  // ---- 2. MENTOR (About) -------------------------------------------------
  {
    id: 'mentor',
    name: 'The Mentor',
    model: M('fangyuan.glb'),
    heightHint: 2.3,
    position: [-18, 0, -15],
    accent: '#b5179e',
    dialogue: {
      start: {
        lines: [
          'Ah, you wish to know who Chang Zhe is. Sit a moment.',
          `He studies ${EDUCATION.degree} at ${EDUCATION.university}, in Skudai, Johor. Currently ${EDUCATION.year} — graduating ${EDUCATION.graduation}.`,
          `And he does not study lightly: a CGPA of ${EDUCATION.cgpa}, on the Dean's List every semester so far. Discipline, not luck.`,
        ],
        choices: [
          { label: 'What drives him?', next: 'drive' },
          { label: "What's his approach?", next: 'approach' },
          { label: 'Thanks.', next: 'bye' },
        ],
      },
      drive: {
        lines: [
          'He builds to solve real problems — not academic exercises. He weaves AI into his work thoughtfully, learns relentlessly, and cares that what he makes actually helps people.',
        ],
        choices: [
          { label: "What's his approach?", next: 'approach' },
          { label: 'Thanks.', next: 'bye' },
        ],
      },
      approach: {
        lines: [
          'A full-stack mindset — front to back, UI to database. Technology-agnostic, quality-focused, and always user-centric. He picks the right tool, not the favorite tool.',
        ],
        next: 'bye',
      },
      bye: { lines: ['Go see what he has built. Knowledge means little until it takes form.'], end: true },
    },
  },

  // ---- 3. CHAMPION (Achievements) ----------------------------------------
  {
    id: 'champion',
    name: 'The Champion',
    model: M('hunter_set__bloodborne.glb'),
    heightHint: 2.3,
    position: [18, 0, -15],
    accent: '#f72585',
    dialogue: {
      start: {
        lines: [
          'These trophies? Every one of them is Chang Zhe’s. Let me tell you how he earned them.',
          '🏆 Winner — BorNEO HackWknd 2026, startup track. His team’s BizView took the top spot.',
          '🏆 Finalist — PayHack 2025, a national payments hackathon. 🏆 Finalist — UTM Ideathon 2025. 🏆 Finalist — UTM HCI Day 2024/2025.',
          'He has also battled in the Gemini 3 Hackathon, the Deriv AI Hackathon, and the AI ASEAN Youth challenge — from mystery-shopper systems to AI scam detection.',
          'And through all of it, he held a 4.0 CGPA and stayed on the Dean’s List. Brains and battle record.',
        ],
        next: 'bye',
      },
      bye: { lines: ['Want to see the weapons behind these victories? Visit the Projects District.'], end: true },
    },
  },

  // ---- 4-7. PROJECT NPCs -------------------------------------------------
  {
    id: 'proj_bizview',
    name: 'BizView',
    model: M('trevor_gta_5.glb'),
    heightHint: 2.2,
    position: [-20, 0, 12],
    accent: '#ffba08',
    panel: 'project:bizview',
    dialogue: {
      start: {
        lines: [
          'Looking for something profitable? Chang Zhe built BizView — a full-stack SaaS platform for small and medium businesses.',
          'It plugs into a shop’s POS system and turns raw sales into a live business-intelligence dashboard — with what-if pricing and marketing scenarios.',
          'Under the hood: ARIMA forecasting for demand, an Isolation Forest sniffing out sales anomalies, and a Random Forest scoring loan pre-eligibility automatically.',
          'This is the one that won BorNEO HackWknd 2026. Want the details?',
        ],
        panel: 'project:bizview',
        end: true,
      },
    },
  },
  {
    id: 'proj_solar',
    name: 'Solar Vision AI',
    model: M('alexander_-_walking_pot_with_beast_arms_v1.0_raw.glb'),
    heightHint: 2.4,
    position: [-7, 0, 16],
    accent: '#90be6d',
    panel: 'project:solar',
    // Alexander lives INSIDE Ranni's Tower Room — an enter-able interior.
    // Town shows a portal at `position`; entering loads this interior with him inside.
    interior: {
      model: M('ranni_tower.glb'),
      footprint: 26, // how wide the room scales to (units)
      yaw: 0,
      playerSpawn: [0, 0, 9], // where you appear inside
      npcPos: [0, 0, -3], // where Alexander stands inside
      npcYaw: 0,
      bounds: 12, // invisible wall half-extent so you stay in the room
      label: 'Solar Vision AI',
    },
    dialogue: {
      start: {
        lines: [
          'Ever wondered if your roof could pay for itself? Chang Zhe’s Solar Vision AI answers exactly that.',
          'You draw your roof’s outline on Google Maps satellite imagery, it calculates the usable area, then pulls real sunlight data from NASA’s POWER API.',
          'Facebook Prophet forecasts 12 months of output, and Google Gemini gives personalized recommendations and an ROI projection tuned for Malaysia.',
        ],
        panel: 'project:solar',
        end: true,
      },
    },
  },
  {
    id: 'proj_safelah',
    name: 'SafeLah',
    model: M('leon.glb'),
    heightHint: 2.2,
    position: [9, 0, 15],
    accent: '#43aa8b',
    panel: 'project:safelah',
    // Leon lives INSIDE the RPD police station (Resident Evil 2) — enter-able interior.
    interior: {
      model: M('rpd_station.glb'),
      footprint: 40, // the station is big
      yaw: 0,
      playerSpawn: [0, 0, 15],
      npcPos: [0, 0, 2],
      npcYaw: 0,
      bounds: 18,
      label: 'SafeLah',
    },
    dialogue: {
      start: {
        lines: [
          'Stop — before you tap that suspicious link, let me tell you about SafeLah. Chang Zhe built it to protect people from scams.',
          'It’s a WhatsApp bot powered by Gemini 2.0 Flash — it reads both text and images to spot scams in real time.',
          'It cross-checks the PDRM Semak Mule database, scans links through VirusTotal, and speaks four languages — Malay, English, Mandarin, and Tamil.',
          'Best part? A family guardian alert warns loved ones when an elderly user is being targeted. It even works offline.',
        ],
        panel: 'project:safelah',
        end: true,
      },
    },
  },
  {
    id: 'proj_kolejcare',
    name: 'KolejCare',
    model: M('maelle_from_clair_obscur_expedition_33.glb'),
    heightHint: 2.2,
    position: [20, 0, 12],
    accent: '#577590',
    panel: 'project:kolejcare',
    dialogue: {
      start: {
        lines: [
          'Something broken in your dorm? Chang Zhe built SmartServe-KolejCare — AI-powered facility management for residential colleges.',
          'It’s a Flutter mobile app with role-based access for students, staff, and technicians, all synced in real time through Firebase.',
          'A TensorFlow Lite model detects how urgent each request is, a Gemini chatbot handles support, and Stripe processes payments.',
        ],
        panel: 'project:kolejcare',
        end: true,
      },
    },
  },

  // ---- 8. FORGEMASTER (Skills) — placeholder model -----------------------
  {
    id: 'forgemaster',
    name: 'The Forgemaster',
    model: null, // TODO: needs a model (blacksmith/crafter)
    heightHint: 2.3,
    position: [23, 0, 2],
    accent: '#ff8800',
    panel: 'skills',
    dialogue: {
      start: {
        lines: [
          '(hammer clang) You want to know what Chang Zhe can forge? Pull up a stool.',
          'Languages — Java, C++, JavaScript, Dart, SQL, PHP, even Assembly when the metal runs cold.',
          'Full-stack — React and Next.js up front; Spring Boot, FastAPI and REST in the back. Mobile? Flutter with Firebase.',
          'AI & ML is his sharpest blade — TensorFlow Lite, ARIMA, Isolation Forest, Random Forest, Prophet. And the LLMs: Gemini, Claude, OpenAI.',
        ],
        panel: 'skills',
        end: true,
      },
    },
  },

  // ---- 9. KEEPER (Finale / Hire Me) — placeholder model ------------------
  {
    id: 'keeper',
    name: 'The Keeper',
    model: null, // TODO: needs a model (world-spirit / guardian)
    heightHint: 3.0,
    position: [0, 0, 26],
    accent: '#7209b7',
    panel: 'contact',
    dialogue: {
      start: {
        lines: [
          'So… you’ve walked the whole of this little world. You’ve met its people, seen what Chang Zhe has built, and learned who he is.',
          'I am the Keeper of this place — I am this world, in a sense. Every character, every project, every victory… they all grew from one person’s hands.',
          'But here is the secret, traveler: this world doesn’t have to end at its border. You can become a part of it.',
          'If you choose to work with Chang Zhe — to build, to create — then your story joins his, and this world grows larger.',
        ],
        choices: [
          { label: 'How do I reach him?', next: 'contact' },
          { label: "I'd like to work with him.", next: 'contact' },
        ],
      },
      contact: {
        lines: ['Then take this. Carry his name beyond these walls.'],
        panel: 'contact',
        end: true,
      },
    },
  },
];

// Centerpiece statue at the spawn / "born place". Drop your statue model into
// /public/models/ and set `model` to e.g. M('my_statue.glb').
export const STATUE = {
  id: 'statue',
  name: 'Goh Chang Zhe',
  model: M('goh_chang_zhe.glb'),
  position: [0, 0, 0], // center of the map
  heightHint: 2.6,
  yaw: 0,
  accent: '#d4af37',
  label: 'Goh Chang Zhe — Creator of this World',
  panel: 'about', // interacting opens the personal-info panel
};

export const WORLD = {
  size: 60, // half-extent of walkable area is size/2
  spawn: [0, 0, 12], // start south of the centerpiece, facing inward
  fogColor: '#cfe8ff',
};

export { PROFILE };
