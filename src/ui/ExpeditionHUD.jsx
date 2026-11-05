import React, { useState } from 'react';
import { useGame } from '../store.js';
import { SEALS, HORROR_INTERACTABLES } from '../config/horror.js';
import { PROJECTS, PROFILE } from '../data/portfolio.js';

export default function ExpeditionHUD() {
  const mapId = useGame((s) => s.mapId);
  const seals = useGame((s) => s.horrorSeals);
  const hint = useGame((s) => s.horrorHint);
  const nearby = useGame((s) => s.nearbyNpcId);
  const busy = useGame((s) => s.panel !== null || s.activeNpcId !== null);
  const [journal, setJournal] = useState(false);
  const horror = mapId === 'horror';
  const near = HORROR_INTERACTABLES.find((item) => item.id === nearby);
  const open = (panel) => { setJournal(false); useGame.getState().openPanel(panel); };
  return <>
    {horror && <>
      <div className="chapter-heading"><span>CHAPTER I · THE HORROR REALM</span><h1>Hollowbrook Manor</h1><p>Some secrets are worth bringing to light.</p></div>
      <section className="quest-card" aria-label="Current quest">
        <span className="eyebrow">THE SILENT ARCHIVE</span>
        <div className="seal-progress">{SEALS.map((seal) => <span key={seal.id} className={seals[seal.id] ? 'lit' : ''}>{seals[seal.id] ? '◆' : '◇'} {seal.name}</span>)}</div>
        <p aria-live="polite">{hint}</p>
        <small>WASD / arrows to walk · Drag to look · E to interact<br />On touch: left side to walk · right side to look</small>
      </section>
      <a className="horror-classic" href={PROFILE.classicSite}>Classic portfolio ↗</a>
      {!busy && near && <button className="horror-interact" onClick={() => useGame.getState().activateHorror(near.id)}>E · {near.id === 'horror:archive' ? 'Read the archive' : `Light ${near.name} seal`}</button>}
    </>}
    <nav className={`expedition-nav ${horror ? '' : 'in-village'}`} aria-label="World and portfolio">
      <button onClick={() => setJournal(!journal)} aria-expanded={journal}>☷ Portfolio</button>
      <button onClick={() => { setJournal(false); useGame.getState().travel(horror ? 'village' : 'horror'); }}>{horror ? 'Village ↗' : 'Horror realm ↗'}</button>
    </nav>
    {journal && <div className="journal-menu">
      <div className="journal-head"><span className="eyebrow">TRAVELER’S JOURNAL</span><button onClick={() => setJournal(false)} aria-label="Close portfolio menu">✕</button></div>
      <p>All portfolio content is available here. The quest is optional.</p>
      <button onClick={() => open('about')}>About & education</button>
      <button onClick={() => open('achievements')}>Achievements</button>
      {Object.entries(PROJECTS).map(([id, project]) => <button key={id} onClick={() => open(`project:${id}`)}>{project.title.split(' — ')[0]} ↗</button>)}
      <button onClick={() => open('skills')}>Skills & technologies</button>
      <button onClick={() => open('contact')}>Contact & résumé</button>
    </div>}
  </>;
}
