import './style.css';
import { mountForgePanel } from './ui/forge';
import { mountLadderPanel } from './ui/ladder';
import { mountRacePanel } from './ui/race';
import { Runner } from './ui/runner';
import { mountShorPanel } from './ui/shor';
import { mountTracePanel } from './ui/trace';
import { preserveFocus } from './ui/dom';
import { PARAM_LIMITS } from './ui/params';
import { restoreFromUrl } from './ui/provenance';
import { setCanceller, setN, state, subscribe } from './ui/state';
import { buildLabel } from './ui/build';
import { VECTORS } from './factor/vectors';
import { mountCorpusPanel } from './ui/corpus';
import { mountFactorForgeChallenge } from './student-challenge';

const runner = new Runner();

// Changing the experiment stops the work that belonged to the old one, rather
// than letting it run to completion so its result can be thrown away.
setCanceller(() => runner.cancel());

/**
 * Panels mount lazily on first activation, and each returns its own update
 * function. Nothing re-mounts on a state change, so an input the reader is
 * typing in is never rebuilt underneath them.
 */
type Mounted = { update: () => void };
const mounted = new Map<string, Mounted>();

const MOUNTERS: Record<string, (root: HTMLElement) => () => void> = {
  race: (root) => mountRacePanel(root, runner),
  forge: (root) => mountForgePanel(root, runner),
  trace: (root) => mountTracePanel(root),
  ladder: (root) => mountLadderPanel(root),
  shor: (root) => mountShorPanel(root),
  corpus: (root) => mountCorpusPanel(root, runner),
  challenge: (root) => {
    const challenge = root.querySelector<HTMLElement>('#challenge');
    if (!challenge) throw new Error('Challenge mount point is missing.');
    mountFactorForgeChallenge(challenge);
    return () => undefined;
  },
};

function activate(panel: string): void {
  for (const tab of document.querySelectorAll<HTMLButtonElement>('.tab-btn')) {
    const selected = tab.dataset.panel === panel;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  }
  for (const section of document.querySelectorAll<HTMLElement>('.panel')) {
    const selected = section.id === `panel-${panel}`;
    section.hidden = !selected;
  }
  const root = document.getElementById(`panel-${panel}`);
  if (!root) return;
  if (!mounted.has(panel)) {
    mounted.set(panel, { update: MOUNTERS[panel](root) });
  } else {
    mounted.get(panel)!.update();
  }
}

/**
 * A click on a cell of the exhibit strip brings the top of the panel it opened to
 * just under the sticky top bar. Keyboard activation (Enter or Space, a click with
 * `detail` 0) and the arrow keys do not scroll, so the focused tab stays in view.
 */
function showPanelTop(panel: string): void {
  const root = document.getElementById(`panel-${panel}`);
  if (!root) return;
  const bar = document.querySelector<HTMLElement>('.cl-topbar')?.offsetHeight ?? 0;
  window.scrollTo({ top: Math.max(0, root.getBoundingClientRect().top + window.scrollY - bar - 12) });
}

function wireTabs(): void {
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('.tab-btn')];
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', (e) => {
      const panel = tab.dataset.panel!;
      if (panel === 'challenge') {
        if (location.hash !== '#challenge') history.replaceState(null, '', `${location.pathname}${location.search}#challenge`);
      } else if (['#challenge', '#student-adversary', '#attack-challenge'].includes(location.hash)) {
        history.replaceState(null, '', `${location.pathname}${location.search}`);
      }
      activate(panel);
      if (e.detail > 0) showPanelTop(panel);
    });
    tab.addEventListener('keydown', (e) => {
      const key = e.key;
      if (key !== 'ArrowRight' && key !== 'ArrowLeft' && key !== 'Home' && key !== 'End') return;
      e.preventDefault();
      const next =
        key === 'Home' ? 0 : key === 'End' ? tabs.length - 1 : (i + (key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[next].focus();
      activate(tabs[next].dataset.panel!);
    });
  });
}

subscribe(() => {
  // Wrapped, because these updates rebuild the DOM the reader is standing on.
  // See `preserveFocus`: without it, pressing Enter on a Run button destroyed
  // that button and dropped focus to <body> -- a Level A failure (SC 2.4.3)
  // that no axe scan can see, because it is a property of the transition
  // between two renders rather than of either one.
  preserveFocus(() => {
    for (const [panel, m] of mounted) {
      const root = document.getElementById(`panel-${panel}`);
      if (root && !root.hidden) m.update();
    }
  });
});

// The arrival state is the pinned "p and q ten apart" vector: small enough that
// the whole board finishes in well under a second, and structured enough that
// the board immediately shows most methods failing where two win.
//
// A permalink overrides it. Everything from the URL is validated against the
// same ranges the controls enforce -- a shared link is untrusted input, and an
// rhoSteps of 1e12 arriving that way would hang the tab exactly as surely as
// one typed by hand.
const restored = restoreFromUrl(PARAM_LIMITS);
Object.assign(state.params, restored.params);
if (restored.capMs !== null) state.capMs = restored.capMs;
setN(restored.n ?? VECTORS.find((v) => v.id === 'close-primes')!.n);
state.traceFocus = null;
state.retired = null;

wireTabs();

function challengePanelFromHash(): string | null {
  if (location.hash === '#student-adversary' || location.hash === '#attack-challenge') {
    history.replaceState(null, '', `${location.pathname}${location.search}#challenge`);
    return 'challenge';
  }
  if (location.hash === '#challenge' || location.hash.startsWith('#share=')) return 'challenge';
  return null;
}

activate(challengePanelFromHash() ?? restored.tab ?? 'race');
window.addEventListener('hashchange', () => {
  const panel = challengePanelFromHash();
  if (panel) activate(panel);
});

if (restored.rejected.length > 0) {
  // Say it rather than silently clamping: a link that means something different
  // from what it says is worse than a link that refuses.
  const note = document.getElementById('url-note');
  if (note) {
    note.textContent = `Ignored ${restored.rejected.length} value(s) from the link that fall outside the accepted ranges: ${restored.rejected.join(', ')}. The defaults are in use for those.`;
    note.hidden = false;
  }
}

// Stamp the build into the footer so an exported run can be tied to the code
// that produced it.
const stamp = document.getElementById('build-stamp');
if (stamp) stamp.textContent = buildLabel();
