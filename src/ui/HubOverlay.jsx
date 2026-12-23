import React, { useEffect, useState } from 'react';
import { useGame } from '../store.js';
import { PROFILE } from '../data/portfolio.js';
import { EMBERS, GATES } from '../hub/layout.js';
import { TOUR, WORK } from '../data/links.js';

const time = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// The card beside a portal: difficulty, best rank and time, or why it is shut.
function GateCard({ gate, enter }) {
  const pick = useGame((s) => s.pickGate);
  useEffect(() => {
    const onKey = (e) => {
      const n = e.code.match(/^(?:Digit|Numpad)([1-9])$/);
      if (n && gate.difficulties[n[1] - 1] && !e.repeat) { e.preventDefault(); enter(gate.difficulties[n[1] - 1].id); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gate, enter]);
  return (
    <section className={`gate-card ${gate.status}`} style={{ '--gate': gate.accent }} aria-label={gate.title}>
      <div className="gate-head"><span>{gate.genre}</span><h2>{gate.title}</h2><p>{gate.status === 'sealed' ? 'This gate is sealed. Whatever is behind it is not ready to be met.' : gate.blurb}</p>{WORK[GATES[gate.id]?.project] && <p className="gate-work"><b>{WORK[GATES[gate.id].project].name}</b> {WORK[GATES[gate.id].project].gate}</p>}</div>
      {gate.status === 'stirring' && <p className="gate-wait">The gate is stirring…</p>}
      {gate.difficulties.map((d, i) => (
        <button key={d.id} className={i === gate.sel ? 'sel' : ''} onPointerEnter={() => pick(i)} onClick={() => enter(d.id)}>
          <kbd>{i + 1}</kbd><span><strong>{d.label}</strong><small>{d.blurb}</small></span>
          <em>{d.best ? <><b>{d.best.rank}</b>{time(d.best.time)}</> : 'unwalked'}</em>
        </button>
      ))}
    </section>
  );
}

// One minute through the real work, for people with no time to play. Moves on by itself; opening a panel or pressing a button takes over.
const STEP = 10;
function Tour({ hub, at, setAt, close }) {
  const { i, held } = at, setI = (n) => setAt({ i: n, held });
  const openPanel = useGame((s) => s.openPanel), panel = useGame((s) => s.panel), s = TOUR[i], last = i === TOUR.length - 1;
  useEffect(() => { if (s.gate && at.stood !== i) hub.travel(s.gate); }, [i]);
  useEffect(() => { if (held || panel || last) return; const id = setTimeout(() => setI(i + 1), STEP * 1000); return () => clearTimeout(id); }, [i, held, panel, last]);
  useEffect(() => { const k = (e) => { if (useGame.getState().panel) return; if (e.code === 'ArrowRight' && !last) setI(i + 1); else if (e.code === 'ArrowLeft' && i) setI(i - 1); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [i, last]);
  const go = (n) => setAt({ i: n, held: true });
  return (
    <section className="welcome tour" aria-label="One-minute tour" aria-live="polite">
      <div className="tour-bar">{TOUR.map((t, n) => <button key={t.title} aria-label={t.title} aria-current={n === i} className={n < i ? 'past' : n === i ? (held || last ? 'past' : 'now') : ''} onClick={() => go(n)}><i style={{ animationDuration: `${STEP}s`, animationPlayState: panel ? 'paused' : 'running' }} /></button>)}</div>
      <h1>{s.title}</h1><p>{s.text}</p>
      <footer>
        <button onClick={close}>End tour</button>
        <span className="tour-go">{i > 0 && <button onClick={() => go(i - 1)}>Back</button>}{!last && <button onClick={() => go(i + 1)}>Next</button>}<button className="tour-open" onClick={() => { setAt({ i, held: true, stood: i }); openPanel(s.panel); }}>{s.panel === 'contact' ? 'Get in touch' : s.panel === 'about' ? 'About me' : 'Demo and code'}</button></span>
      </footer>
    </section>
  );
}

// First visit only: what this is, why to care, what to press. Walking off closes it.
function Welcome({ hub, tour }) {
  const openPanel = useGame((s) => s.openPanel);
  return (
    <section className="welcome" aria-label="Welcome">
      <h1>The Archive has gone dark</h1>
      <p>This is {PROFILE.name}’s portfolio, told as three short games. Win one to bring back its ember, relight the room and open the project behind it.</p>
      <div className="welcome-gates">
        {EMBERS.map((id) => <button key={id} style={{ '--gate': GATES[id].accent }} onClick={() => hub.travel(id)}><strong>{GATES[id].title}</strong><span>{GATES[id].genre}</span></button>)}
      </div>
      <footer>
        <span>{hub.touch ? 'Left thumb walks, right thumb looks' : <><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk, drag to look, <kbd>E</kbd> talk or enter</>}</span>
        <span className="tour-go"><button onClick={tour}>One-minute tour</button><button onClick={() => { hub.meet(); openPanel('menu'); }}>Skip to the portfolio</button></span>
      </footer>
    </section>
  );
}

export default function HubOverlay() {
  const hub = useGame((s) => s.hub);
  const gate = useGame((s) => s.gate);
  const talking = useGame((s) => s.activeNpcId !== null);
  const openPanel = useGame((s) => s.openPanel);
  const [tour, setTour] = useState(null), start = () => { hub.meet(); setTour({ i: 0, held: false }); }; // kept here because the overlay steps aside while a panel is open
  if (!hub || hub.paused) return null;
  return (
    <>
      <nav className="hub-bar" aria-label="Portfolio">
        <span className="hub-embers" title="Embers returned" aria-label={`${hub.embers} of 3 embers returned`}>{[0, 1, 2].map((i) => <i key={i} className={i < hub.embers ? 'lit' : ''} />)}</span>
        {!tour && !hub.intro && !hub.scene && <button className="quiet" onClick={start}>One-minute tour</button>}
        <button onClick={() => openPanel('menu')}>Portfolio</button>
        <a href={PROFILE.classicSite}>Classic site</a>
      </nav>
      {tour && !hub.scene && <Tour hub={hub} at={tour} setAt={setTour} close={() => setTour(null)} />}
      {hub.intro && !tour && !talking && !hub.scene && <Welcome hub={hub} tour={start} />}
      {gate && !tour && !talking && !hub.scene && <GateCard gate={gate} enter={hub.enter} />}
    </>
  );
}
