import './landing.css';

// Keep React, Three.js, models and game styles off the initial loading path.
const enter = document.getElementById('enter-game');
const leave = document.getElementById('leave-game');
const status = document.getElementById('game-status');
let unmountGame;

function showPortfolio(message = '') {
  document.documentElement.classList.remove('game-active');
  leave.hidden = true;
  unmountGame?.();
  unmountGame = undefined;
  enter.disabled = false;
  enter.textContent = 'Enter the courtyard →';
  status.textContent = message;
  enter.focus({ preventScroll: true });
}

enter.addEventListener('click', async () => {
  enter.disabled = true;
  enter.textContent = 'Loading the world…';
  status.textContent = 'Loading the 3D experience. You can keep reading below.';
  try {
    const { mountGame } = await import('./game-entry.jsx');
    unmountGame = mountGame(() => {
      document.documentElement.classList.add('game-active');
      leave.hidden = false;
      leave.focus();
    }, () => {
      // Unmount outside React's error-boundary lifecycle.
      setTimeout(() => showPortfolio('The 3D experience could not start. Your portfolio is still available below.'), 0);
    });
  } catch {
    showPortfolio('The game could not load. Please try again, or read the portfolio below.');
  }
});

leave.addEventListener('click', () => showPortfolio());
