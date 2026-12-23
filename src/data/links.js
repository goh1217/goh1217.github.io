// How each game connects to the real project behind it. All wording lives here.
// Say only what the project really does (see portfolio.js and world.js); numbers in charts belong to the story and are labelled so.
export const WORK = {
  'project:safelah': {
    name: 'SafeLah', what: 'AI WhatsApp scam detector',
    gate: 'The fake callers here use real scam tricks. Spot them the way SafeLah does.',
    did: 'You just did SafeLah’s job.', why: 'You listened for pressure, wrong facts and foolish requests, and hung up on the liar. SafeLah does that for WhatsApp messages: it reads text and images, checks links and numbers, and warns the family when someone is being targeted.',
  },
  'project:bizview': {
    name: 'BizView', what: 'Business intelligence and loan system for small businesses',
    gate: 'A king ruined his city by hiding its books. BizView keeps a shop’s books readable.',
    did: 'You just read a city’s books.', why: 'Cinderfall burned because nobody could see where the money went. BizView shows small businesses exactly that: live sales charts, demand forecasts, odd entries flagged and loan readiness scored. It won BorNEO HackWknd 2026.',
  },
  'project:solar': {
    name: 'Solar Vision AI', what: 'Solar potential and savings estimator',
    gate: 'Bring back an island’s sun, one relay at a time. Solar Vision AI finds the sun on your roof.',
    did: 'You just gave an island its sun back.', why: 'Solar Vision AI asks what the sun could do for your home. Draw your roof on a satellite map and it works out the usable area, the sunlight, a year of output and the money saved in Malaysia.',
  },
};
/** Hollowbrook: what each spoken tell is called in a real scam. */
export const SCAM = {
  hurry: ['The rush', 'Real scams hurry you too, so you act before you think.'],
  knows: ['Knowing too much', 'Real scams quote your own details to sound official.'],
  unsafe: ['The foolish request', 'Real scams end here: a code, a payment or a link.'],
  fact: ['The borrowed name', 'Real scams pretend to be someone you trust, and get the details wrong.'],
};
export const SAFELAH_FACTS = ['SafeLah reads WhatsApp texts and images to catch this.', 'SafeLah scans links through VirusTotal.', 'SafeLah checks numbers against the PDRM Semak Mule database.', 'SafeLah can alert a family guardian when an elderly user is targeted.', 'SafeLah works in Malay, English, Mandarin and Tamil.'];
/** Cinderfall: pages of the king's books, drawn the way BizView would. at = where you stand to read. */
export const BOOKS = [
  { id: 'taxes', at: [7.4, 0, 35.5], title: 'What the king took', text: 'Bread, then ovens, then hunger. Each line was fair. Nobody ever saw the total.', bars: [['Bread', 22], ['Ovens', 41], ['Hunger', 78], ['Ash', 100]], foot: 'BizView turns a shop’s sales into a live dashboard, so the total is never a surprise.' },
  { id: 'odd', at: [-26.3, 4, 25], title: 'One entry does not belong', text: 'The Warden guarded this page for forty years and never opened it.', bars: [['I', 34], ['II', 31], ['III', 36], ['IV', 97, 'odd'], ['V', 33]], foot: 'BizView flags sales that do not fit, using an Isolation Forest.' },
  { id: 'fall', at: [23.9, 8, 17], title: 'He could have seen it coming', text: 'Four winters of falling bread. The fifth was only arithmetic.', bars: [['1st', 92], ['2nd', 74], ['3rd', 55], ['4th', 37], ['5th', 18, 'next']], foot: 'BizView forecasts demand ahead of time, using ARIMA.' },
];
/** Sunder Isle: one step of a real solar estimate for each relay lit, in any order. */
export const SUN_STEPS = [
  ['Where can light land?', 'Solar Vision AI starts here too: draw your roof on a satellite map and it finds the usable area.'],
  ['How much sun is there?', 'Solar Vision AI asks NASA’s POWER data for the real sunlight at your address.'],
  ['What will a year bring?', 'Solar Vision AI forecasts twelve months of output with Prophet.'],
  ['Is it worth it?', 'Solar Vision AI finishes with advice from Gemini and a savings estimate for Malaysia.'],
];
/** The hub's one-minute tour. gate: the portal to stand at. */
export const TOUR = [
  { gate: null, panel: 'about', title: 'Goh Chang Zhe', text: 'Software engineering student at UTM with a 4.0 CGPA, building full-stack and AI products.' },
  { gate: 'cinderfall', panel: 'project:bizview', title: 'BizView', text: 'Sales dashboards, forecasts and loan scoring for small businesses. Winner of BorNEO HackWknd 2026.' },
  { gate: 'hollowbrook', panel: 'project:safelah', title: 'SafeLah', text: 'A WhatsApp bot that spots scams in texts and images, in four languages.' },
  { gate: 'sunder', panel: 'project:solar', title: 'Solar Vision AI', text: 'Draw your roof on a map and see what solar panels would produce and save.' },
  { gate: null, panel: 'project:kolejcare', title: 'KolejCare', text: 'A Flutter app for college repairs that detects how urgent each request is.' },
  { gate: null, panel: 'contact', title: 'Work with Chang Zhe', text: 'Email, LinkedIn, GitHub and CV are one press away.' },
];
