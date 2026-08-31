import { SHADING, MAPPING, setShadingOverride, setMappingMode } from './shading.js';

/**
 * Wires the HUD overlay to the camera controller, fleet and lighting rig.
 *
 * Part 1 controls:
 *   - View buttons + number keys 1/2/3 switch camera modes.
 *   - Pause button + Spacebar pause/resume all spacecraft together.
 *   - Help button + H toggle the controls panel.
 *
 * Part 2 controls:
 *   - L cycles the directional Sun between Day and Eclipse.
 *   - F cycles the shading model: each surface's assigned model, then Flat,
 *     Gouraud and Phong forced across the whole station for direct comparison.
 *   - M cycles which mapping techniques are active, so each one's contribution
 *     can be seen in isolation.
 *   - B is a master switch for the station's own point and spot lights.
 */

// null = every surface uses the model the rubric assigns it.
const SHADING_CYCLE = [
  { mode: null, label: 'Assigned' },
  { mode: SHADING.FLAT, label: 'Flat (all)' },
  { mode: SHADING.GOURAUD, label: 'Gouraud (all)' },
  { mode: SHADING.PHONG, label: 'Phong (all)' },
];

const MAPPING_CYCLE = [
  { mode: MAPPING.ALL, label: 'All maps' },
  { mode: MAPPING.NO_NORMAL, label: 'No normal' },
  { mode: MAPPING.NO_ENV, label: 'No env' },
  { mode: MAPPING.DIFFUSE_ONLY, label: 'Diffuse only' },
];

export function setupHUD({ controller, fleet, lighting }) {
  const el = (id) => document.getElementById(id);

  const statusView = el('status-view');
  const statusFleet = el('status-fleet');
  const statusSun = el('status-sun');
  const statusShading = el('status-shading');
  const statusMaps = el('status-maps');

  const viewButtons = {
    orbit: el('btn-view-orbit'),
    fly: el('btn-view-fly'),
    dock: el('btn-view-dock'),
  };
  const btnPause = el('btn-pause');
  const btnHelp = el('btn-help');
  const btnSun = el('btn-sun');
  const btnShading = el('btn-shading');
  const btnMaps = el('btn-maps');
  const btnLamps = el('btn-lamps');
  const helpPanel = el('help-panel');

  let shadingIndex = 0;
  let mappingIndex = 0;

  function refresh() {
    statusView.textContent = controller.label;

    const paused = fleet.paused;
    statusFleet.textContent = paused ? 'Paused' : 'Running';
    statusFleet.classList.toggle('paused', paused);
    statusFleet.classList.toggle('running', !paused);
    btnPause.textContent = paused ? '▶ Resume fleet' : '⏸ Pause fleet';

    const eclipse = lighting.eclipse;
    statusSun.textContent = eclipse ? 'Eclipse' : 'Day';
    statusSun.classList.toggle('paused', eclipse);
    statusSun.classList.toggle('running', !eclipse);
    btnSun.textContent = eclipse ? '☀ L · Day' : '🌑 L · Eclipse';

    statusShading.textContent = SHADING_CYCLE[shadingIndex].label;
    btnShading.textContent = `F · ${SHADING_CYCLE[shadingIndex].label}`;
    btnShading.classList.toggle('active', shadingIndex !== 0);

    statusMaps.textContent = MAPPING_CYCLE[mappingIndex].label;
    btnMaps.textContent = `M · ${MAPPING_CYCLE[mappingIndex].label}`;
    btnMaps.classList.toggle('active', mappingIndex !== 0);

    btnLamps.textContent = lighting.stationLightsOn ? 'B · Lamps on' : 'B · Lamps off';
    btnLamps.classList.toggle('active', !lighting.stationLightsOn);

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

  function toggleEclipse() {
    lighting.setEclipse(!lighting.eclipse);
    refresh();
  }

  function cycleShading() {
    shadingIndex = (shadingIndex + 1) % SHADING_CYCLE.length;
    setShadingOverride(SHADING_CYCLE[shadingIndex].mode);
    refresh();
  }

  function cycleMapping() {
    mappingIndex = (mappingIndex + 1) % MAPPING_CYCLE.length;
    setMappingMode(MAPPING_CYCLE[mappingIndex].mode);
    refresh();
  }

  function toggleLamps() {
    lighting.setStationLights(!lighting.stationLightsOn);
    refresh();
  }

  // ---- Button handlers ----
  for (const [mode, btn] of Object.entries(viewButtons)) {
    btn.addEventListener('click', () => setView(mode));
  }
  btnPause.addEventListener('click', togglePause);
  btnHelp.addEventListener('click', toggleHelp);
  btnSun.addEventListener('click', toggleEclipse);
  btnShading.addEventListener('click', cycleShading);
  btnMaps.addEventListener('click', cycleMapping);
  btnLamps.addEventListener('click', toggleLamps);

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
      case 'l':
      case 'L':
        toggleEclipse();
        break;
      case 'f':
      case 'F':
        cycleShading();
        break;
      case 'm':
      case 'M':
        cycleMapping();
        break;
      case 'b':
      case 'B':
        toggleLamps();
        break;
    }
  });

  refresh();
  return { refresh };
}
