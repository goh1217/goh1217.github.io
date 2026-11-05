import React from 'react';
import { useGame } from '../store.js';
import { PROJECTS, SKILLS, PROFILE, EDUCATION, ACHIEVEMENTS } from '../data/portfolio.js';

function AboutPanel() {
  return (
    <>
      <div className="about-head">
        <img className="about-photo" src={PROFILE.photo} alt={PROFILE.name} />
        <div>
          <h2 style={{ margin: 0 }}>{PROFILE.name}</h2>
          <p className="about-tag">{PROFILE.tagline}</p>
          <p className="about-loc">📍 {PROFILE.location}</p>
        </div>
      </div>
      <h3>Education</h3>
      <p className="panel-blurb">
        <b>{EDUCATION.degree}</b>
        <br />
        {EDUCATION.university} — {EDUCATION.place}
      </p>
      <div className="tech-chips">
        <span className="chip">CGPA {EDUCATION.cgpa}</span>
        <span className="chip">{EDUCATION.status}</span>
        <span className="chip">{EDUCATION.year}</span>
        <span className="chip">Grad {EDUCATION.graduation}</span>
      </div>
      <h3>About</h3>
      <p className="panel-blurb">
        Computer Science (Software Engineering) undergraduate passionate about building impactful,
        real-world solutions through full-stack development, AI integration, and data-driven systems.
        Driven to solve real problems, integrate AI thoughtfully, and keep learning.
      </p>
      <div className="contact-links">
        <a className="panel-btn" href={`mailto:${PROFILE.email}`}>📧 {PROFILE.email}</a>
        <a className="panel-btn primary" href={PROFILE.cv} target="_blank" rel="noreferrer">📄 Download CV / Resume</a>
      </div>
    </>
  );
}

function ProjectPanel({ key: _k, project }) {
  return (
    <>
      <h2>{project.title}</h2>
      <p className="panel-blurb">{project.blurb}</p>
      <div className="tech-chips">
        {project.tech.map((t) => (
          <span key={t} className="chip">
            {t}
          </span>
        ))}
      </div>
      <div className="video-wrap">
        <iframe
          src={project.youtube}
          title={project.title}
          frameBorder="0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
      <a className="panel-btn" href={project.github} target="_blank" rel="noreferrer">
        View on GitHub →
      </a>
    </>
  );
}

function SkillsPanel() {
  return (
    <>
      <h2>Skills & Tech Stack</h2>
      {Object.entries(SKILLS).map(([cat, items]) => (
        <div key={cat} className="skill-group">
          <h3>{cat}</h3>
          <div className="tech-chips">
            {items.map((t) => (
              <span key={t} className="chip">
                {t}
              </span>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

function ContactPanel() {
  return (
    <>
      <h2>Join the World — Work with Chang Zhe</h2>
      <p className="panel-blurb">
        Always open to new projects and collaborations. Based in {PROFILE.location}.
      </p>
      <div className="contact-links">
        <a className="panel-btn" href={`mailto:${PROFILE.email}`}>📧 {PROFILE.email}</a>
        <a className="panel-btn" href={PROFILE.socials.linkedin} target="_blank" rel="noreferrer">💼 LinkedIn</a>
        <a className="panel-btn" href={PROFILE.socials.github} target="_blank" rel="noreferrer">💻 GitHub</a>
        <a className="panel-btn" href={PROFILE.socials.instagram} target="_blank" rel="noreferrer">📸 Instagram</a>
        <a className="panel-btn primary" href={PROFILE.cv} target="_blank" rel="noreferrer">📄 Download CV / Resume</a>
      </div>
    </>
  );
}

export default function Panel() {
  const panel = useGame((s) => s.panel);
  const closePanel = useGame((s) => s.closePanel);
  if (!panel) return null;

  let body = null;
  if (panel.startsWith('project:')) {
    const key = panel.split(':')[1];
    body = <ProjectPanel project={PROJECTS[key]} />;
  } else if (panel === 'skills') body = <SkillsPanel />;
  else if (panel === 'contact') body = <ContactPanel />;
  else if (panel === 'about') body = <AboutPanel />;
  else if (panel === 'achievements') body = <><h2>Achievements</h2>{ACHIEVEMENTS.map((a) => <div key={a.title}><h3>{a.icon} {a.title}</h3><p className="panel-blurb">{a.note}</p></div>)}</>;

  return (
    <div className="panel-overlay" onClick={closePanel}>
      <div className="panel-card" onClick={(e) => e.stopPropagation()}>
        <button className="panel-close" onClick={closePanel} aria-label="Close">
          ✕
        </button>
        {body}
      </div>
    </div>
  );
}
