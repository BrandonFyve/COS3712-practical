/**
 * Wires the HUD overlay to the camera controller and fleet:
 *   - View buttons + number keys 1/2/3 switch camera modes.
 *   - Pause button + Spacebar pause/resume all spacecraft together.
 *   - Help button + H toggle the controls panel.
 *   - Status readout reflects the current view and fleet state.
 */
export function setupHUD({ controller, fleet }) {
  const el = (id) => document.getElementById(id);

  const statusView = el('status-view');
  const statusFleet = el('status-fleet');
  const viewButtons = {
    orbit: el('btn-view-orbit'),
    fly: el('btn-view-fly'),
    dock: el('btn-view-dock'),
  };
  const btnPause = el('btn-pause');
  const btnHelp = el('btn-help');
  const helpPanel = el('help-panel');

  function refresh() {
    statusView.textContent = controller.label;
    const paused = fleet.paused;
    statusFleet.textContent = paused ? 'Paused' : 'Running';
    statusFleet.classList.toggle('paused', paused);
    statusFleet.classList.toggle('running', !paused);
    btnPause.textContent = paused ? '▶ Resume fleet' : '⏸ Pause fleet';
    for (const [m, b] of Object.entries(viewButtons)) {
      b.classList.toggle('active', m === controller.mode);
    }
  }

  function setView(mode) {
    controller.setMode(mode);
    refresh();
  }

  function togglePause() {
    fleet.setPaused(!fleet.paused);
    refresh();
  }

  function toggleHelp() {
    helpPanel.classList.toggle('hidden');
  }

  // ---- Button handlers ----
  for (const [mode, btn] of Object.entries(viewButtons)) {
    btn.addEventListener('click', () => setView(mode));
  }
  btnPause.addEventListener('click', togglePause);
  btnHelp.addEventListener('click', toggleHelp);

  // ---- Keyboard shortcuts (HUD-level; camera owns movement keys) ----
  window.addEventListener('keydown', (e) => {
    // Ignore typing inside form fields (none here, but defensive).
    if (e.target && /^(input|textarea)$/i.test(e.target.tagName)) return;
    switch (e.key) {
      case '1': setView('orbit'); break;
      case '2': setView('fly'); break;
      case '3': setView('dock'); break;
      case ' ':
        e.preventDefault(); // stop the page from scrolling
        togglePause();
        break;
      case 'h':
      case 'H':
        toggleHelp();
        break;
    }
  });

  refresh();
  return { refresh };
}
