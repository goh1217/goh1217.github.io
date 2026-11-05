// ============================================================================
// SINGLE SOURCE OF TRUTH — all of Chang Zhe's real portfolio data lives here.
// Edit text here and it updates everywhere in the game.
// ============================================================================

export const PROFILE = {
  name: 'Goh Chang Zhe',
  tagline: 'Full-Stack Developer · AI Enthusiast · Software Engineer',
  location: 'Johor Bahru, Johor, Malaysia',
  email: 'changzheg@gmail.com',
  phone: '(+60) 18-367-2088',
  socials: {
    github: 'https://github.com/goh1217',
    linkedin: 'https://www.linkedin.com/in/chang-zhe-goh/',
    instagram: 'https://www.instagram.com/chang_zhe1217/',
  },
  cv: 'https://drive.google.com/file/d/1RtGoPIU4S86WJ2E0_U9ctVa_I5bti6xy/view?usp=sharing',
  classicSite: '/classic/index.html',
  photo: '/profile.jpg',
};

export const EDUCATION = {
  degree: 'BSc Computer Science (Software Engineering) with Honours',
  university: 'Universiti Teknologi Malaysia (UTM)',
  place: 'Skudai, Johor, Malaysia',
  cgpa: '4.0',
  status: "Dean's List (every semester)",
  year: 'Year 3, Semester 2',
  graduation: 'October 2027',
};

export const ACHIEVEMENTS = [
  { icon: '🏆', title: 'Winner — BorNEO HackWknd 2026', note: 'Startup track, with BizView' },
  { icon: '🏆', title: 'Finalist — PayHack 2025', note: 'National payments hackathon' },
  { icon: '🏆', title: 'Finalist — UTM Ideathon 2025', note: 'Innovation showcase' },
  { icon: '🏆', title: 'Finalist — UTM HCI Day 2024/2025', note: 'Human-computer interaction' },
  { icon: '🎓', title: "Dean's List Scholar", note: 'Maintained 4.0 CGPA throughout' },
];

export const PROJECTS = {
  bizview: {
    title: 'BizView — MSME Business Intelligence & Loan System',
    blurb: 'Full-stack SaaS for small/medium businesses with AI analytics and loan pre-eligibility scoring. Won BorNEO HackWknd 2026.',
    tech: ['Next.js 14', 'FastAPI', 'Python', 'React', 'SQLAlchemy'],
    youtube: 'https://www.youtube.com/embed/cweivTb4gP4',
    github: 'https://github.com/ZhuohengChew/BorNeo-MSME',
  },
  solar: {
    title: 'Solar Vision AI — Solar Potential & ROI Estimator',
    blurb: 'Draw your roof on satellite imagery and get AI-powered solar potential and ROI projections for the Malaysian market.',
    tech: ['Next.js 14', 'Google Maps API', 'Google Gemini', 'NASA POWER API', 'Facebook Prophet'],
    youtube: 'https://www.youtube.com/embed/z_iHqAkzleI',
    github: 'https://github.com/brendan-chia/C2G15_StarStruck_SourceCode',
  },
  safelah: {
    title: 'SafeLah — AI WhatsApp Scam Detection Bot',
    blurb: 'WhatsApp bot using Gemini 2.0 Flash to detect scams in text and images, with multi-language support and family guardian alerts.',
    tech: ['Node.js', 'Express.js', 'Gemini 2.0 Flash', 'SQLite (sql.js)', 'whatsapp-web.js'],
    youtube: 'https://www.youtube.com/embed/8OqvSQOC_iM',
    github: 'https://github.com/brendan-chia/MyAI-Future-Hack',
  },
  kolejcare: {
    title: 'SmartServe-KolejCare — AI Facility Management',
    blurb: 'Flutter app for residential college maintenance with role-based access, AI urgency detection, and real-time Firebase sync.',
    tech: ['Flutter (Dart)', 'Firebase', 'TensorFlow Lite', 'Google Maps API', 'Stripe API', 'Gemini Chatbot'],
    youtube: 'https://www.youtube.com/embed/m5gcuLnGq3o',
    github: 'https://github.com/goh1217/SmartServe-KolejCare',
  },
};

export const SKILLS = {
  Languages: ['Java', 'C++', 'JavaScript', 'Dart', 'SQL', 'PHP', 'Assembly'],
  Frontend: ['HTML5', 'CSS3', 'JavaScript (ES6+)', 'React', 'Next.js', 'Responsive Design'],
  Mobile: ['Flutter', 'Dart', 'Firebase', 'Mobile UI/UX'],
  Backend: ['Spring Boot', 'FastAPI', 'RESTful APIs'],
  'AI & ML': ['TensorFlow Lite', 'ARIMA', 'Isolation Forest', 'Random Forest', 'Facebook Prophet', 'Anomaly Detection'],
  'LLM & AI Tools': ['Google Gemini', 'Gemini 2.0 Flash', 'OpenAI', 'Anthropic Claude', 'Prompt Engineering', 'Vision API'],
  Databases: ['MySQL', 'Firebase Realtime DB', 'SQLite'],
  'APIs & Services': ['Google Maps Platform', 'NASA POWER API', 'Stripe', 'VirusTotal', 'WhatsApp Web'],
  'Tools & DevOps': ['Git & GitHub', 'Jira', 'Linux CLI', 'CI/CD Basics', 'Firebase Deploy'],
};
