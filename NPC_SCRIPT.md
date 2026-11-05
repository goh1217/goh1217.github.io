# Portfolio Quest — NPC Script & Interaction Design

> **Status:** DRAFT for review. Edit any line, reject any NPC, change any name.
> Once approved, drop each NPC's `.glb` model into `/public/models/` using the
> **Model folder name** listed under each NPC, and I'll wire everything up.

---

## How many NPCs?

**9 NPCs total**, split into **6 essential** + **3 you can merge/cut** if you want a leaner map.

| # | NPC | Role | Essential? | Model folder |
|---|-----|------|-----------|--------------|
| 1 | **The Guide** | Welcome + controls + intro to you | ✅ Core | `guide` |
| 2 | **The Mentor** | About / education / what drives you | ✅ Core | `mentor` |
| 3 | **The Champion** | Achievements & hackathon record | ✅ Core | `champion` |
| 4 | **BizView NPC** | Project 1 | ✅ Core | `proj_bizview` |
| 5 | **Solar NPC** | Project 2 | ✅ Core | `proj_solar` |
| 6 | **SafeLah NPC** | Project 3 | ⚪ Optional* | `proj_safelah` |
| 7 | **KolejCare NPC** | Project 4 | ⚪ Optional* | `proj_kolejcare` |
| 8 | **The Forgemaster** | Skills / tech stack | ✅ Core | `forgemaster` |
| 9 | **The Messenger** | Contact / CV / socials | ✅ Core | `messenger` |

\* *Optional only in the sense that if you want fewer models, the 4 project NPCs
could be reduced. But projects are the heart of a portfolio — I recommend keeping all 4.*

**Recommendation:** keep all 9. Each is one model you skin with a favorite character.

---

## Standard interaction pattern (applies to every NPC)

1. Player walks near NPC → NPC's **name tag** floats above them, plus prompt: **"Press E / tap to talk"**.
2. On interact → movement locks, camera **swings to frame both** player + NPC (cutscene framing).
3. Dialogue plays line-by-line with a **typewriter effect**. Player presses **E / Space / tap** to advance.
4. Some NPCs offer **choice buttons** (e.g. *"Tell me more"* / *"Next"* / *"Show project"*).
5. Project NPCs open an **info panel** (description, tech stack chips, YouTube embed, GitHub button).
6. On finish → camera returns, player regains control. NPC remembers it's been talked to (✓ checkmark on name tag).

**Animations each NPC needs (minimum):** `idle`, `talk`. Optional nice-to-haves: `wave` (greeting), `gesture` (emphasis). If a model has none, I animate it procedurally in code.

**Voice/tone convention:** Each NPC refers to you as **"Chang Zhe"** or **"my creator"** — they're characters *in* your world talking *about* you.

---

## 1. The Guide  `guide`
**Where:** Spawn point, center of map.
**Archetype suggestion:** a friendly companion / mascot character.
**Purpose:** onboard the player, teach controls, point them outward.

**Dialogue:**
> **Guide:** Welcome, traveler! You've arrived in the world of **Chang Zhe** — a Computer Science student, full-stack developer, and AI builder from Johor, Malaysia.
>
> **Guide:** Getting around is easy. Use **WASD** to walk, the **mouse** to look around, and press **E** near anyone with a name tag to talk. On a phone, use the on-screen joystick and tap.
>
> **Guide:** Every character here has a story to tell about Chang Zhe — his studies, his award-winning projects, his skills, and how to reach him.
>
> **[Choice]** → *"Where should I start?"* / *"I'll explore on my own."*
>
> **Guide (if "Where should I start?"):** Head to **The Mentor** by the plaza to learn his background, then visit the **Projects District** to see what he's built. The **Champion** guards his trophies, and **The Messenger** at the gate has his contact details.
>
> **Guide (closing):** Enjoy the journey — and if you ever want the plain text version, hit **"Skip to classic site"** in the corner anytime. Off you go!

---

## 2. The Mentor  `mentor`
**Where:** About Plaza (e.g. a small academy / shrine).
**Archetype suggestion:** a wise teacher / professor / sage.
**Purpose:** education + professional profile + what drives him.

**Dialogue:**
> **Mentor:** Ah, you wish to know who Chang Zhe *is*. Sit a moment.
>
> **Mentor:** He studies **Computer Science (Software Engineering) with Honours** at **Universiti Teknologi Malaysia**, in Skudai, Johor. Currently Year 3, Semester 2 — graduating **October 2027**.
>
> **Mentor:** And he does not study lightly. A **CGPA of 4.0**, on the **Dean's List every semester** so far. Discipline, not luck.
>
> **[Choice]** → *"What drives him?"* / *"What's his approach?"* / *"Thanks."*
>
> **Mentor (if "What drives him?"):** He builds to solve *real* problems — not academic exercises. He weaves AI into his work thoughtfully, learns relentlessly, and cares that what he makes actually helps people.
>
> **Mentor (if "What's his approach?"):** A full-stack mindset — front to back, UI to database. Technology-agnostic, quality-focused, and always user-centric. He picks the right tool, not the favorite tool.
>
> **Mentor (closing):** Go see what he has built. Knowledge means little until it takes form.

---

## 3. The Champion  `champion`
**Where:** Achievements Hall / trophy wall.
**Archetype suggestion:** a warrior / knight / tournament champion.
**Purpose:** hackathon wins, finalist placements, Dean's List.

**Dialogue:**
> **Champion:** These trophies? Every one of them is Chang Zhe's. Let me tell you how he earned them.
>
> **Champion:** 🏆 **Winner — BorNEO HackWknd 2026**, startup track. His team's *BizView* took the top spot.
>
> **Champion:** 🏆 **Finalist — PayHack 2025**, a national payments hackathon. 🏆 **Finalist — UTM Ideathon 2025**. 🏆 **Finalist — UTM HCI Day 2024/2025** for human-computer interaction design.
>
> **Champion:** He's also battled in the **Gemini 3 Hackathon**, the **Deriv AI Hackathon**, and the **AI ASEAN Youth** challenge — from mystery-shopper systems to AI scam detection.
>
> **Champion:** And through all of it, he held a **4.0 CGPA** and stayed on the **Dean's List**. Brains *and* battle record.
>
> **Champion (closing):** Want to see the weapons behind these victories? Visit the Projects District.

---

## 4. BizView NPC  `proj_bizview`
**Where:** Projects District, kiosk 1.
**Archetype suggestion:** a merchant / shopkeeper / banker character (it's a business tool).
**Purpose:** showcase BizView. **Won BorNEO HackWknd 2026.**

**Dialogue:**
> **BizView NPC:** Looking for something profitable? Chang Zhe built **BizView** — a full-stack SaaS platform for small and medium businesses.
>
> **BizView NPC:** It plugs into a shop's **POS system** and turns raw sales into a live **business-intelligence dashboard** — with *what-if* pricing and marketing scenarios.
>
> **BizView NPC:** Under the hood: **ARIMA** time-series forecasting for demand, an **Isolation Forest** sniffing out sales anomalies, and a **Random Forest** that scores **loan pre-eligibility** automatically.
>
> **BizView NPC:** This is the one that **won BorNEO HackWknd 2026**. Want the details?
>
> **[Opens info panel]**
> - **Tech:** Next.js 14 · FastAPI · Python · React · SQLAlchemy
> - **Video:** (BizView YouTube embed)
> - **GitHub:** https://github.com/ZhuohengChew/BorNeo-MSME

---

## 5. Solar NPC  `proj_solar`
**Where:** Projects District, kiosk 2.
**Archetype suggestion:** a sun-themed / energy / nature character.
**Purpose:** showcase Solar Vision AI.

**Dialogue:**
> **Solar NPC:** Ever wondered if your roof could pay for itself? Chang Zhe's **Solar Vision AI** answers exactly that.
>
> **Solar NPC:** You draw your roof's outline right on **Google Maps satellite imagery**, and it calculates the usable area — then pulls real sunlight data from **NASA's POWER API**.
>
> **Solar NPC:** **Facebook Prophet** forecasts 12 months of solar output, and **Google Gemini** gives personalized recommendations and an **ROI projection** tuned for the Malaysian market.
>
> **Solar NPC:** Clean energy meets clean code. Take a look:
>
> **[Opens info panel]**
> - **Tech:** Next.js 14 · Google Maps API · Google Gemini · NASA POWER API · Facebook Prophet
> - **Video:** (Solar Vision AI YouTube embed)
> - **GitHub:** https://github.com/brendan-chia/C2G15_StarStruck_SourceCode

---

## 6. SafeLah NPC  `proj_safelah`
**Where:** Projects District, kiosk 3.
**Archetype suggestion:** a guardian / shield / protector character.
**Purpose:** showcase SafeLah scam-detection bot.

**Dialogue:**
> **SafeLah NPC:** Stop — before you tap that suspicious link, let me tell you about **SafeLah**. Chang Zhe built it to protect people from scams.
>
> **SafeLah NPC:** It's a **WhatsApp bot** powered by **Gemini 2.0 Flash** — it reads both **text and images** to spot scams in real time.
>
> **SafeLah NPC:** It cross-checks the **PDRM Semak Mule** database, scans links through **VirusTotal**, and speaks **four languages** — Malay, English, Mandarin, and Tamil.
>
> **SafeLah NPC:** Best part? A **family guardian alert** warns loved ones when an elderly user is being targeted. It even works offline.
>
> **[Opens info panel]**
> - **Tech:** Node.js · Express.js · Gemini 2.0 Flash · SQLite (sql.js) · whatsapp-web.js
> - **Video:** (SafeLah YouTube embed)
> - **GitHub:** https://github.com/brendan-chia/MyAI-Future-Hack

---

## 7. KolejCare NPC  `proj_kolejcare`
**Where:** Projects District, kiosk 4.
**Archetype suggestion:** a caretaker / engineer / handyman character.
**Purpose:** showcase SmartServe-KolejCare.

**Dialogue:**
> **KolejCare NPC:** Something broken in your dorm? Chang Zhe built **SmartServe-KolejCare** for exactly that — AI-powered facility management for residential colleges.
>
> **KolejCare NPC:** It's a **Flutter** mobile app with **role-based access** for students, staff, and technicians, all synced in real time through **Firebase**.
>
> **KolejCare NPC:** A **TensorFlow Lite** model detects how *urgent* each maintenance request is, a **Gemini chatbot** handles support, and **Stripe** processes payments — with **Google Maps** for locations.
>
> **KolejCare NPC:** Smart, fast, and genuinely useful. Here's everything:
>
> **[Opens info panel]**
> - **Tech:** Flutter (Dart) · Firebase · TensorFlow Lite · Google Maps API · Stripe API · Gemini Chatbot
> - **Video:** (KolejCare YouTube embed)
> - **GitHub:** https://github.com/goh1217/SmartServe-KolejCare

---

## 8. The Forgemaster  `forgemaster`
**Where:** Skills Forge (a smithy / workshop).
**Archetype suggestion:** a blacksmith / engineer / crafter character.
**Purpose:** the full tech stack, grouped so it's not a wall of text.

**Dialogue:**
> **Forgemaster:** *(hammer clang)* You want to know what Chang Zhe can *forge*? Pull up a stool.
>
> **Forgemaster:** **Languages** — Java, C++, JavaScript, Dart, SQL, PHP, even Assembly when the metal runs cold.
>
> **Forgemaster:** **Full-stack** — React and Next.js up front; Spring Boot, FastAPI, and REST APIs in the back. Mobile? **Flutter** with Firebase.
>
> **Forgemaster:** **AI & ML** is his sharpest blade — TensorFlow Lite, ARIMA, Isolation Forest, Random Forest, Prophet. And the LLMs: **Gemini, Claude, OpenAI** — with real prompt-engineering and vision work.
>
> **Forgemaster:** He wires up **Google Maps, NASA POWER, Stripe, VirusTotal, WhatsApp** — and keeps it all in **MySQL, Firebase, or SQLite**, version-controlled with Git.
>
> **[Choice]** → *"See the full forge"* (opens full skills panel) / *"Impressive."*
>
> **Forgemaster (closing):** Tools are nothing without the will to use them. And that, he has plenty.

---

## 9. The Keeper — Representative of the World  `messenger`
**Where:** The **end / edge of the map** — the Gate. This is the **finale** of the journey.
**Archetype suggestion:** a guardian / herald / world-spirit character — the embodiment of this whole world.
**Purpose:** the emotional capstone + the real call-to-action. This NPC **breaks the fourth wall**: it tells the *visitor* they too can become part of this world — by working with / hiring Chang Zhe. Then it reveals his contact info.

**Dialogue:**
> **Keeper:** So… you've walked the whole of this little world. You've met its people, seen what Chang Zhe has built, and learned who he is.
>
> **Keeper:** I am the Keeper of this place — I *am* this world, in a sense. Every character you met, every project, every victory… they all grew from one person's hands.
>
> **Keeper:** But here is the secret, traveler: **this world doesn't have to end at its border.** *You* can become a part of it.
>
> **Keeper:** If you choose to **work with Chang Zhe** — to build, to create, to bring new things into being — then your story joins his, and this world grows larger.
>
> **[Choice]** → *"How do I reach him?"* / *"I'd like to work with him."*
>
> **Keeper (on either choice):** Then take this. Carry his name beyond these walls.
>
> **[Opens contact / "Join the World" panel — buttons]**
> - 📧 **Email:** changzheg@gmail.com
> - 💼 **LinkedIn:** linkedin.com/in/chang-zhe-goh
> - 💻 **GitHub:** github.com/goh1217
> - 📸 **Instagram:** @chang_zhe1217
> - 📄 **Download CV / Resume** (Google Drive link)
> - 📍 Based in **Johor Bahru, Malaysia**
>
> **Keeper (closing):** Whether you hire him, build with him, or simply remember this place — thank you for visiting. The world will be here when you return. *(fade / credits)*

> 💡 *This is effectively the "Hire Me" screen, dressed as the climax of the game.*

---

## Map overview (where each NPC stands)

```
                    ┌──────────────────────────────────────────┐
                    │   [2] MENTOR          [3] CHAMPION         │
                    │   (About Plaza)       (Achievements Hall)  │
                    │                                            │
                    │            [1] GUIDE  ← SPAWN              │
                    │            (center crossroads)             │
                    │                                            │
                    │   PROJECTS DISTRICT      [8] FORGEMASTER   │
                    │   [4][5][6][7]           (Skills Forge)    │
                    │   biz solar safe kolej                     │
                    │                                            │
                    │              [9] MESSENGER (Gate)          │
                    └──────────────────────────────────────────┘
```

---

## Model → NPC mapping (PROPOSED — edit freely)

You gave me **8 models** for **9 NPCs + 1 player**. Here's my proposed casting by character
vibe. **The mapping lives in one config file**, so swapping any character into any role is
a one-line change later — don't worry about getting it perfect now.

| Role | Proposed model | Why it fits |
|------|----------------|-------------|
| **Player (you)** | `20260618...fbx` | Likely your own avatar — you walk as yourself (confirm what this is?) |
| **Guide** | `esquie.glb` | Big friendly companion creature → perfect mascot/guide |
| **Mentor** | `fangyuan.glb` | Ancient, wise, calculating → the sage |
| **Champion** | `hunter_set__bloodborne.glb` | A warrior with a trophy-hunter's record |
| **BizView** | `trevor_gta_5.glb` | Business/money/hustle energy |
| **Solar** | `alexander_-_walking_pot...glb` | Plant/nature creature → energy & nature |
| **SafeLah** | `leon.glb` | A protector/agent → guardian against scams |
| **KolejCare** | `maelle.glb` | Caretaker/fixer of the residential world |
| **Forgemaster** | ❌ **need 1 more model** | A blacksmith/crafter character |
| **Keeper (finale)** | ❌ **need 1 more model** | The world-spirit / guardian of the gate |

**⚠️ You're 2 models short** (Forgemaster + Keeper). Pick one:
- **A)** Send 2 more character models, OR
- **B)** Merge roles — e.g. fold Skills into the Mentor or Champion, and let the Guide
  (Esquie) reappear as the Keeper at the end, OR
- **C)** Reduce the 4 project NPCs to free up models.

Also: **confirm the FBX** — is it your own avatar (the player)? If not, tell me what it is
and how you want the player character to look (it can be a clean procedural avatar for now).

---

## What I need from you next

1. **Review the dialogue** — edit wording, tone, names, or cut/merge any NPC.
2. **Confirm the count** (9 recommended, or tell me to trim).
3. **For each NPC**, drop a model into `/public/models/<folder>/` (e.g. `/public/models/guide/`) — `.glb` preferred. Animations baked in if you have them; if not, I animate in code.
4. Once you approve this script + add the models, I scaffold the game and build it out.

> **Tip:** You don't need *all* models ready to start. Approve the script and I can
> begin with procedural placeholders, then swap in each real model as you finish it.
