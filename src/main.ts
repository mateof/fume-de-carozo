import './ui/styles.css';
import { Game } from './game/Game';
import { MESSAGES, preferredLanguage } from './i18n/messages';
import { loadFont } from './lettering/loadFont';
import { ProfileStore } from './storage/profile';
import { Stage } from './ui/Stage';

function hasWebGl(): boolean {
  return document.createElement('canvas').getContext('webgl2') !== null;
}

async function boot(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>('#scene');
  const overlay = document.querySelector<HTMLElement>('#overlay');
  const stage = document.querySelector<HTMLElement>('#stage');
  if (!canvas || !overlay || !stage) throw new Error('The page has no stage, scene or overlay');
  const store = new ProfileStore(preferredLanguage(navigator.languages));
  await loadFont().catch((error: unknown) => console.warn('The lettering could not load', error));
  if (!hasWebGl()) {
    overlay.textContent = MESSAGES[store.profile.settings.language].noWebgl;
    overlay.classList.add('failed');
    return;
  }
  new Game(canvas, overlay, store, new Stage(stage)).start();
  document.documentElement.classList.add('ready');
}

void boot();
