'use client';

import dynamic from 'next/dynamic';

// The game touches window, WebGL and WebAudio, so it only renders on the client.
const App = dynamic(() => import('./components/App'), {
  ssr: false,
  loading: () => <div className="flex h-screen items-center justify-center bg-zinc-950 text-zinc-500">Loading…</div>,
});

export default function Home() {
  return <App />;
}
