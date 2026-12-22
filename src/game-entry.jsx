import React from 'react';
import { createRoot } from 'react-dom/client';
import { useGame } from './store.js';
import './styles.css';

class GameBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

function Game({ onReady, App }) {
  React.useEffect(onReady, [onReady]);
  return <App />;
}

// ?realm=<id> boots the realm engine directly; without it the current game loads as before.
export function mountGame(onReady, onError) {
  const element = document.getElementById('root');
  const realm = new URLSearchParams(window.location.search).get('realm');
  let unmount = () => {};
  (async () => {
    if (realm) {
      const { mountRealms } = await import('./engine/boot.jsx');
      ({ unmount } = mountRealms(element, { id: realm }));
      onReady();
      return;
    }
    const { default: App } = await import('./App.jsx');
    const root = createRoot(element);
    useGame.getState().start();
    root.render(<GameBoundary onError={onError}><Game onReady={onReady} App={App} /></GameBoundary>);
    unmount = () => root.unmount();
  })().catch((e) => { console.error(e); onError(); });
  return () => unmount();
}
