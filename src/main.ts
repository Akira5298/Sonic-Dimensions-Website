import '@fontsource-variable/space-grotesk';
import './ui/styles.css';
import { Engine } from './engine/Engine';
import { App, startOutput } from './ui/App';
import { WORLDS, WORLD_BY_ID } from './config/worlds';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const q = new URLSearchParams(location.search);
const engine = new Engine(canvas);
(window as any).__engine = engine;

function fallback() {
  const app = document.getElementById('app')!;
  app.innerHTML = `<div class="fallback"><h1>Sonic Dimensions</h1>
  <p>This experience needs WebGL2, which isn't available in this browser or is disabled.</p>
  <p>Try a recent Chrome, Edge, Firefox or Safari, enable hardware acceleration, and reload.</p></div>`;
}

async function boot() {
  if (!engine.supported) return fallback();
  const output = q.get('output') === '1';
  const hashId = location.hash.replace(/^#\/?/, '');
  const testWorld = q.get('world');
  const first = testWorld || (hashId && WORLD_BY_ID[hashId] ? hashId : WORLDS[0].id);
  if (output) startOutput(engine);
  else (window as any).__app = new App(engine);
  await engine.loadWorld(first, +(q.get('scene') || 0));
  engine.start();
  document.body.classList.add('ready');
  (window as any).__ready = true;
}

boot().catch((e) => {
  console.error(e);
  fallback();
});
