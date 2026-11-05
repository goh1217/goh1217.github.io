import React from 'react';
import { useGame } from '../store.js';
import { PROFILE } from '../config/world.js';
import { PROFILE as P } from '../data/portfolio.js';

export default function StartScreen() {
  const start = useGame((s) => s.start);
  return (
    <div className="start-screen horror-start">
      <div className="start-card">
        <span className="eyebrow">PORTFOLIO QUEST · CHAPTER I</span>
        <h1>Hollowbrook<br /><em>Manor</em></h1>
        <p className="start-author">An original world by {P.name}</p>
        <p className="start-tag">{P.tagline}</p>
        <p className="start-desc">
          Beyond the iron gates, three forgotten seals hold a silent archive shut.
          Carry your lantern into the courtyard and bring its secrets to light.
          Explore freely, or open the Portfolio menu to read about my work.
        </p>
        <button className="start-btn" onClick={start}>
          Enter the courtyard →
        </button>
        <p className="start-note">A short, atmospheric exploration · WASD + mouse · Touch supported</p>
        <a className="start-classic" href={PROFILE.classicSite}>
          or view the classic portfolio →
        </a>
      </div>
    </div>
  );
}
