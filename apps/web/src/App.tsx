import { SCHEMA_VERSION } from '@smart-spotify-curator/shared';

export default function App() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-950 text-neutral-100">
      <div className="space-y-2 text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Smart Curator — Sonic Console</h1>
        <p className="text-sm text-neutral-400">
          v{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : SCHEMA_VERSION}
        </p>
      </div>
    </main>
  );
}
