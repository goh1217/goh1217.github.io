import './play.css';

// The play page shows a small status line while React, Three.js and the models load.
const status = document.getElementById('game-status');

function fail(message) {
  status.hidden = false;
  status.innerHTML = `${message} <a href="/">Back to the portfolio →</a>`;
}

try {
  const { mountGame } = await import('./game-entry.jsx');
  mountGame(() => { status.hidden = true; }, () => {
    setTimeout(() => fail('The 3D experience could not start on this device.'), 0);
  });
} catch {
  fail('The game could not load. Please refresh to try again.');
}
