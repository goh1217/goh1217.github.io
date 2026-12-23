import React, { useEffect } from 'react';
import { useGame } from '../store.js';
import { PROFILE } from '../data/portfolio.js';
import { EMBERS, GATES } from '../hub/layout.js';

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
      <div className="gate-head"><span>{gate.genre}</span><h2>{gate.title}</h2><p>{gate.status === 'sealed' ? 'This gate is sealed. Whatever is behind it is not ready to be met.' : gate.blurb}</p></div>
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

// First visit only: what this is, why to care, what to press. Walking off closes it.
function Welcome({ hub }) {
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
        <button onClick={() => { hub.meet(); openPanel('menu'); }}>Skip to the portfolio</button>
      </footer>
    </section>
  );
}

export default function HubOverlay() {
  const hub = useGame((s) => s.hub);
  const gate = useGame((s) => s.gate);
  const talking = useGame((s) => s.activeNpcId !== null);
  const openPanel = useGame((s) => s.openPanel);
  if (!hub || hub.paused) return null;
  return (
    <>
      <nav className="hub-bar" aria-label="Portfolio">
        <span className="hub-embers" title="Embers returned" aria-label={`${hub.embers} of 3 embers returned`}>{[0, 1, 2].map((i) => <i key={i} className={i < hub.embers ? 'lit' : ''} />)}</span>
        <button onClick={() => openPanel('menu')}>Portfolio</button>
        <a href={PROFILE.classicSite}>Classic site</a>
      </nav>
      {hub.intro && !talking && !hub.scene && <Welcome hub={hub} />}
      {gate && !talking && !hub.scene && <GateCard gate={gate} enter={hub.enter} />}
    </>
  );
}
