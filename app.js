const APP_VERSION = '0.7.2';
const STORAGE_KEY = 'watw_tasting_state_v1';
const SETTINGS_KEY = 'watw_tasting_settings_v1';

const C = {
  burgundy: '#8B1E3F',
  gold: '#F2C849'
};

const TAXONOMY = {
  'Fruit': [
    'Lemon / Lime',
    'Grapefruit',
    'Orange / Mandarin',
    'Apple / Pear',
    'Peach / Apricot',
    'Melon',
    'Tropical Fruit',
    'Strawberry',
    'Raspberry',
    'Cherry',
    'Plum',
    'Blackberry / Blackcurrant',
    'Dried Fruit'
  ],
  'Floral': [
    'White Blossom',
    'Rose',
    'Violet'
  ],
  'Herbal & Vegetal': [
    'Fresh Herbs',
    'Dried Herbs',
    'Grass',
    'Green Pepper',
    'Leafy / Vegetal'
  ],
  'Spice': [
    'Pepper',
    'Sweet Spice',
    'Licorice'
  ],
  'Oak & Winemaking': [
    'Vanilla',
    'Toast',
    'Cedar',
    'Smoke',
    'Butter / Cream',
    'Bread / Brioche'
  ],
  'Earth & Mineral': [
    'Stone / Chalk',
    'Flint / Smoky Mineral',
    'Saline',
    'Earth / Forest Floor',
    'Mushroom'
  ],
  'Development': [
    'Honey / Beeswax',
    'Nuts',
    'Leather',
    'Tobacco',
    'Dried / Savory Notes'
  ]
};

const COLOR_OPTIONS = {
  White: ['Greenish', 'Lemon', 'Gold', 'Amber'],
  Rosé: ['Pink', 'Salmon', 'Orange'],
  Red: ['Purple', 'Ruby', 'Garnet', 'Tawny']
};

const DEFAULT_STATE = {
  sessions: [],
  currentSessionId: null,
  currentWineId: null,
  route: 'home',
  step: null
};

let state = load(STORAGE_KEY, DEFAULT_STATE);

let settings = load(SETTINGS_KEY, {
  taster: 'Birgit',
  googleScriptUrl: '',
  googleExportKey: ''
});

const openDescriptorGroups = new Set();

function load(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? structuredClone(fallback);
  } catch {
    return structuredClone(fallback);
  }
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function uid(prefix = 'id') {
  const randomPart = (
    globalThis.crypto?.randomUUID?.() ||
    Math.random().toString(36).slice(2) + Date.now().toString(36)
  )
    .replace(/-/g, '')
    .slice(0, 16);

  return `${prefix}_${Date.now().toString(36)}_${randomPart}`;
}

function slug(s = '') {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function deterministicSessionKey(s) {
  return [s.date, s.winery, s.location].map(slug).join('__');
}

function deterministicWineKey(s, w) {
  return [
    deterministicSessionKey(s),
    w.name,
    w.vintage
  ].map(slug).join('__');
}

function esc(s = '') {
  return String(s).replace(/[&<>'"]/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;'
  }[c]));
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  if (!toast) return;

  toast.textContent = msg;
  toast.classList.add('show');

  setTimeout(() => {
    toast.classList.remove('show');
  }, 1800);
}

function currentSession() {
  return state.sessions.find(
    session => session.id === state.currentSessionId
  );
}

function currentWine() {
  const session = currentSession();

  return session?.wines.find(
    wine => wine.id === state.currentWineId
  );
}

function savedWines(session) {
  return (session?.wines || []).filter(
    wine => Boolean(wine.savedAt)
  );
}

function pendingWinesForSession(session) {
  return savedWines(session).filter(
    wine => !wine.synced
  );
}

function allPendingWines() {
  return state.sessions.flatMap(session =>
    pendingWinesForSession(session).map(wine => ({
      session,
      wine
    }))
  );
}

function deleteSessionFromDevice(sessionId) {
  const session = state.sessions.find(
    item => item.id === sessionId
  );

  if (!session) return;

  const pending = pendingWinesForSession(session).length;

  const message = pending
    ? `This tasting still has ${pending} wine${pending === 1 ? '' : 's'} that ${pending === 1 ? 'has' : 'have'} not been exported to Google Sheets. Delete the whole tasting from this device anyway?`
    : 'Delete this entire tasting from this device?';

  if (!window.confirm(message)) return;

  state.sessions = state.sessions.filter(
    item => item.id !== sessionId
  );

  if (state.currentSessionId === sessionId) {
    state.currentSessionId = null;
    state.currentWineId = null;
  }

  save();

  route(
    state.route === 'history'
      ? 'history'
      : 'home'
  );

  showToast('Tasting deleted from this device');
}

function newWine() {
  return {
    id: uid('wine'),

    name: '',
    vintage: '',
    grapes: '',
    region: '',

    style: 'Still',
    color: 'White',

    look: {
      clarity: 'Clear',
      hue: '',
      depth: null,
      bubbleIntensity: null,
      bubbleFineness: null
    },

    nose: {
      intensity: null,
      development: '',
      descriptors: [],
      custom: []
    },

    palate: {
      sweetness: null,
      acidity: null,
      tannin: null,
      alcohol: null,
      body: null,
      intensity: null,
      finish: null,
      descriptors: [],
      custom: [],
      mousseTexture: '',
      moussePersistence: null
    },

    character: {
      freshRipe: null,
      leanRich: null,
      simpleComplex: null,
      youngDeveloped: null,
      oak: null,
      delicatePowerful: null
    },

    conclusion: {
      quality: '',
      personal: '',
      drinkAgain: '',
      wouldBuy: '',
      favorite: false,
      price: '',
      bottles: 0,
      remember: ''
    },

    synced: false,
    savedAt: null,
    lastEditedAt: new Date().toISOString()
  };
}

function route(name, opts = {}) {
  state.route = name;

  Object.assign(state, opts);

  save();
  render();

  window.scrollTo({
    top: 0,
    behavior: 'instant'
  });
}

function updateWine(mutator) {
  const session = currentSession();

  if (!session || !state.currentWineId) return;

  const index = session.wines.findIndex(
    wine => wine.id === state.currentWineId
  );

  if (index < 0) return;

  mutator(session.wines[index]);

  session.wines[index].lastEditedAt =
    new Date().toISOString();

  session.wines[index].synced = false;

  session.updatedAt =
    new Date().toISOString();

  save();
}

function persistCurrentWine() {
  const session = currentSession();
  const wine = currentWine();

  if (!session || !wine) return false;

  const price =
    document.getElementById('price');

  const bottles =
    document.getElementById('bottles');

  const remember =
    document.getElementById('remember');

  if (price) {
    wine.conclusion.price = price.value;
  }

  if (bottles) {
    wine.conclusion.bottles =
      Math.max(
        0,
        Number(bottles.value) || 0
      );
  }

  if (remember) {
    wine.conclusion.remember =
      remember.value.trim();
  }

  wine.savedAt =
    new Date().toISOString();

  wine.lastEditedAt =
    wine.savedAt;

  wine.synced = false;

  session.updatedAt =
    wine.savedAt;

  save();

  return true;
}

function addFreshWine() {
  const session = currentSession();

  if (!session) return null;

  const wine = newWine();

  session.wines.push(wine);

  session.updatedAt =
    new Date().toISOString();

  state.currentWineId =
    wine.id;

  state.step = null;

  save();

  return wine;
}

function icon(name) {
  const icons = {
    home: '⌂',
    look: '◉',
    nose: '⌁',
    palate: '◒',
    character: '≋',
    conclusion: '♡',
    wine: '◇',
    settings: '⚙',
    history: '↺',
    plus: '＋',
    star: '★'
  };

  return icons[name] || '•';
}

function render() {
  const app =
    document.getElementById('app');

  const routes = {
    home: renderHome,
    newSession: renderNewSession,
    wineBasics: renderWineBasics,
    taste: renderTaste,
    summary: renderSummary,
    history: renderHistory,
    sessionView: renderSessionView,
    settings: renderSettings
  };

  app.innerHTML =
    (routes[state.route] || renderHome)();

  bind();
}

function topbar({
  title = '',
  sub = '',
  back = null,
  right = ''
}) {
  return `
    <div class="topbar">
      <div class="left">
        ${
          back
            ? `<button class="icon-btn" data-route="${back}">‹ Back</button>`
            : ''
        }
      </div>

      <div class="center">
        <div class="topbar-title">${esc(title)}</div>
        ${
          sub
            ? `<div class="topbar-sub">${esc(sub)}</div>`
            : ''
        }
      </div>

      <div class="right">
        ${right}
      </div>
    </div>
  `;
}

function renderHome() {
  const last = [...state.sessions]
    .sort((a, b) =>
      (
        b.updatedAt ||
        b.createdAt ||
        b.date
      ).localeCompare(
        a.updatedAt ||
        a.createdAt ||
        a.date
      )
    )[0];

  const pending =
    allPendingWines().length;

  const savedCount =
    state.sessions.reduce(
      (count, session) =>
        count + savedWines(session).length,
      0
    );

  return `
    <main class="shell">

      ${topbar({
        title: 'Tasting Companion',
        right: `
          <button class="icon-btn" data-route="settings">
            ${icon('settings')}
          </button>
        `
      })}

      <section class="hero">
        <div class="eyebrow">
          Wine all the Way
        </div>

        <h1>
          Taste. Notice. Remember.
        </h1>

        <p class="muted">
          A light, personal tasting companion
          for winery visits and tastings at home.
        </p>
      </section>

      <div class="card">
        <h3>
          Start a tasting
        </h3>

        <p class="muted">
          Each new tasting is stored as a separate
          session on this device. Starting another
          tasting never replaces an earlier one.
        </p>

        <button
          class="primary"
          data-route="newSession"
        >
          New Tasting
        </button>
      </div>

      ${
        state.sessions.length
          ? `
            <div class="card soft">

              <div class="section-kicker">
                Saved on this device
              </div>

              <div class="stat-grid">

                <div class="stat">
                  <strong>${state.sessions.length}</strong>
                  tastings
                </div>

                <div class="stat">
                  <strong>${savedCount}</strong>
                  wines
                </div>

                <div class="stat">
                  <strong>${pending}</strong>
                  pending
                </div>

              </div>

              <p class="small muted">
                You can visit several wineries offline
                and export everything to Google Sheets later.
              </p>

              <div class="action-row">

                <button
                  class="ghost"
                  data-route="history"
                >
                  Saved Tastings
                </button>

                ${
                  pending
                    ? `
                      <button
                        class="primary"
                        id="sync-all-pending"
                      >
                        Export all ${pending} pending
                      </button>
                    `
                    : ''
                }

              </div>
            </div>
          `
          : ''
      }

      <div class="grid-2">

        <button
          class="ghost"
          data-route="history"
        >
          ${icon('history')}
          Saved Tastings
        </button>

        <button
          class="ghost"
          data-route="settings"
        >
          ${icon('settings')}
          Settings & Google Sheets
        </button>

      </div>

      ${
        last
          ? `
            <div class="card soft">

              <div class="eyebrow">
                Most recent
              </div>

              <h3>
                ${esc(last.winery || last.name || 'Tasting')}
              </h3>

              <p class="muted">
                ${esc(last.date)}
                · ${savedWines(last).length}
                saved wine${savedWines(last).length === 1 ? '' : 's'}
                · ${esc(last.taster)}
              </p>

              <button
                class="ghost"
                data-open-session="${last.id}"
              >
                Open tasting
              </button>

            </div>
          `
          : ''
      }

    </main>
  `;
}

function renderNewSession() {
  return `
    <main class="shell">

      ${topbar({
        title: 'New Tasting',
        back: 'home'
      })}

      <div class="card">

        <label class="field">
          <span class="field-label">
            Date
          </span>

          <input
            id="session-date"
            type="date"
            value="${today()}"
          >
        </label>

        <label class="field">
          <span class="field-label">
            Winery / Tasting name
          </span>

          <input
            id="session-winery"
            type="text"
            placeholder="e.g. Weingut Müller"
          >
        </label>

        <label class="field">
          <span class="field-label">
            Location
          </span>

          <input
            id="session-location"
            type="text"
            placeholder="e.g. Forst, Pfalz"
          >
        </label>

        <label class="field">
          <span class="field-label">
            Taster
          </span>

          <select id="session-taster">

            <option
              ${settings.taster === 'Birgit' ? 'selected' : ''}
            >
              Birgit
            </option>

            <option
              ${settings.taster === 'Thomas' ? 'selected' : ''}
            >
              Thomas
            </option>

            <option
              ${
                !['Birgit', 'Thomas'].includes(settings.taster)
                  ? 'selected'
                  : ''
              }
            >
              ${
                !['Birgit', 'Thomas'].includes(settings.taster)
                  ? esc(settings.taster)
                  : 'Other'
              }
            </option>

          </select>
        </label>

        <div
          class="field-label"
          style="margin-top:18px"
        >
          Tasting mode
        </div>

        <div class="choice-grid">

          <button
            class="choice active"
            data-mode="Guided"
          >
            Guided
          </button>

          <button
            class="choice"
            data-mode="Quick"
          >
            Quick
          </button>

        </div>

        <p class="small muted">
          Guided includes Look, Nose, Palate,
          Character and Conclusion.
          Quick skips Look and keeps the essentials.
        </p>

        <div class="action-row">
          <button
            class="primary"
            id="create-session"
          >
            Start Tasting
          </button>
        </div>

      </div>

    </main>
  `;
}

function renderWineBasics() {
  const session = currentSession();
  const wine = currentWine();

  if (!session || !wine) {
    return renderHome();
  }

  return `
    <main class="shell">

      ${topbar({
        title: `Wine ${
          session.wines.findIndex(
            item => item.id === wine.id
          ) + 1
        }`,
        sub: session.winery,
        back: 'summary'
      })}

      <div class="card">

        <div class="section-kicker">
          Wine
        </div>

        <label class="field">
          <span class="field-label">
            Wine name
          </span>

          <input
            id="wine-name"
            type="text"
            value="${esc(wine.name)}"
            placeholder="e.g. Riesling Ungeheuer GG"
          >
        </label>

        <div class="grid-2">

          <label class="field">
            <span class="field-label">
              Vintage
            </span>

            <input
              id="wine-vintage"
              type="number"
              min="1900"
              max="2100"
              value="${esc(wine.vintage)}"
              placeholder="2024"
            >
          </label>

          <label class="field">
            <span class="field-label">
              Grape(s)
            </span>

            <input
              id="wine-grapes"
              type="text"
              value="${esc(wine.grapes)}"
              placeholder="Riesling"
            >
          </label>

        </div>

        <label class="field">
          <span class="field-label">
            Region / Appellation
          </span>

          <input
            id="wine-region"
            type="text"
            value="${esc(wine.region)}"
            placeholder="e.g. Forst, Pfalz"
          >
        </label>

        <div class="field-label">
          Style
        </div>

        <div class="choice-grid">

          ${['Still', 'Sparkling', 'Fortified']
            .map(style => `
              <button
                class="choice ${
                  wine.style === style
                    ? 'active'
                    : ''
                }"
                data-wine-style="${style}"
              >
                ${style}
              </button>
            `)
            .join('')}

        </div>

        <div
          class="field-label"
          style="margin-top:16px"
        >
          Color
        </div>

        <div class="choice-grid">

          ${['White', 'Rosé', 'Red']
            .map(color => `
              <button
                class="choice ${
                  wine.color === color
                    ? 'active'
                    : ''
                }"
                data-wine-color="${color}"
              >
                ${color}
              </button>
            `)
            .join('')}

        </div>

        <div class="action-row">

          <button
            class="primary"
            id="start-wine"
          >
            ${
              session.mode === 'Quick'
                ? 'Start Quick Taste'
                : 'Start Guided Taste'
            }
          </button>

        </div>

      </div>

    </main>
  `;
}

function stepsFor(session) {
  return session.mode === 'Quick'
    ? [
        'nose',
        'palate',
        'character',
        'conclusion'
      ]
    : [
        'look',
        'nose',
        'palate',
        'character',
        'conclusion'
      ];
}

function stepLabel(step) {
  return ({
    look: 'Look',
    nose: 'Nose',
    palate: 'Palate',
    character: 'Character',
    conclusion: 'Conclusion'
  })[step];
}

function stepIcon(step) {
  return ({
    look: '◉',
    nose: '⌁',
    palate: '◒',
    character: '≋',
    conclusion: '♡'
  })[step];
}

function tasteNav(session, wine, step) {
  const steps =
    stepsFor(session);

  return `
    <div class="steps">

      ${steps
        .map(item => `
          <button
            class="step ${
              item === step
                ? 'active'
                : ''
            }"
            data-step="${item}"
          >
            <span class="step-dot">
              ${stepIcon(item)}
            </span>

            ${stepLabel(item)}
          </button>
        `)
        .join('')}

    </div>
  `;
}

function bottomNav(session, step) {
  const steps =
    stepsFor(session);

  return `
    <nav class="bottom-nav">

      <div class="bottom-nav-inner">

        ${steps
          .map(item => `
            <button
              class="nav-item ${
                item === step
                  ? 'active'
                  : ''
              }"
              data-step="${item}"
            >
              <span class="ico">
                ${stepIcon(item)}
              </span>

              ${stepLabel(item)}
            </button>
          `)
          .join('')}

      </div>

    </nav>
  `;
}

function renderTaste() {
  const session = currentSession();
  const wine = currentWine();

  if (!session || !wine) {
    return renderHome();
  }

  const step =
    state.step ||
    stepsFor(session)[0];

  let body = '';

  if (step === 'look') {
    body = renderLook(wine);
  }

  if (step === 'nose') {
    body = renderNose(wine);
  }

  if (step === 'palate') {
    body = renderPalate(wine);
  }

  if (step === 'character') {
    body = renderCharacter(wine);
  }

  if (step === 'conclusion') {
    body = renderConclusion(wine);
  }

  return `
    <main class="shell">

      ${topbar({
        title:
          wine.name ||
          `Wine ${
            session.wines.findIndex(
              item => item.id === wine.id
            ) + 1
          }`,
        sub:
          `${wine.vintage || 'Vintage'} · ${session.winery}`,
        back: 'wineBasics',
        right: `
          <button
            class="text-btn"
            id="save-step"
          >
            Save
          </button>
        `
      })}

      ${tasteNav(
        session,
        wine,
        step
      )}

      ${body}

      ${bottomNav(
        session,
        step
      )}

    </main>
  `;
}

function scale(
  title,
  key,
  val,
  left,
  right,
  extra = ''
) {
  return `
    <div class="scale-wrap">

      <div class="scale-head">

        <span class="scale-title">
          ${title}
        </span>

        ${
          extra
            ? `
              <span class="scale-help">
                ${extra}
              </span>
            `
            : ''
        }

      </div>

      <div
        class="scale"
        data-scale="${key}"
      >

        ${[1, 2, 3, 4, 5]
          .map(number => `
            <button
              class="${
                Number(val) === number
                  ? 'active'
                  : ''
              }"
              data-value="${number}"
            >
              ${number}
            </button>
          `)
          .join('')}

      </div>

      <div class="scale-labels">
        <span>${left}</span>
        <span>${right}</span>
      </div>

    </div>
  `;
}

function choices(
  title,
  key,
  val,
  options
) {
  return `
    <div
      class="field-label"
      style="margin-top:16px"
    >
      ${title}
    </div>

    <div
      class="choice-grid"
      data-choice-key="${key}"
    >

      ${options
        .map(option => `
          <button
            class="choice ${
              val === option
                ? 'active'
                : ''
            }"
            data-choice="${option}"
          >
            ${option}
          </button>
        `)
        .join('')}

    </div>
  `;
}

function renderLook(wine) {
  const hues =
    COLOR_OPTIONS[wine.color] || [];

  return `
    <section>

      <div class="hero">

        <div class="eyebrow">
          Guided tasting
        </div>

        <h2>
          Look
        </h2>

        <p class="muted">
          Color and visual impression.
        </p>

      </div>

      <div class="card">

        <div class="section-kicker">
          Appearance
        </div>

        ${choices(
          'Clarity',
          'look.clarity',
          wine.look.clarity,
          [
            'Clear',
            'Slight haze',
            'Hazy'
          ]
        )}

        ${choices(
          `${wine.color} hue`,
          'look.hue',
          wine.look.hue,
          hues
        )}

        ${scale(
          'Color depth',
          'look.depth',
          wine.look.depth,
          'Pale',
          'Deep'
        )}

      </div>

      ${
        wine.style === 'Sparkling'
          ? `
            <div class="card">

              <div class="section-kicker">
                Sparkling
              </div>

              ${scale(
                'Bubble intensity',
                'look.bubbleIntensity',
                wine.look.bubbleIntensity,
                'Few',
                'Abundant'
              )}

              ${scale(
                'Bubble fineness',
                'look.bubbleFineness',
                wine.look.bubbleFineness,
                'Coarse',
                'Very fine'
              )}

            </div>
          `
          : ''
      }

      ${nextButton('look')}

    </section>
  `;
}

function descriptorBlock(
  kind,
  object
) {
  const selected =
    object.descriptors || [];

  const custom =
    object.custom || [];

  return `
    <div class="card">

      <div class="section-kicker">
        ${
          kind === 'nose'
            ? 'Aromas'
            : 'Flavors'
        }
      </div>

      ${Object.entries(TAXONOMY)
        .map(([group, items]) => {

          const key =
            `${kind}:${slug(group)}`;

          const isOpen =
            openDescriptorGroups.has(key);

          return `
            <div class="accordion">

              <button
                class="accordion-head ${
                  isOpen
                    ? 'active'
                    : ''
                }"
                data-accordion="${key}"
                aria-expanded="${isOpen}"
              >

                <span>
                  ${group}
                </span>

                <span>
                  ${isOpen ? '−' : '＋'}
                </span>

              </button>

              <div
                class="accordion-body"
                data-accordion-body="${key}"
                ${isOpen ? '' : 'hidden'}
              >

                <div class="chips">

                  ${items
                    .map(item => `
                      <button
                        class="chip ${
                          selected.includes(item)
                            ? 'active'
                            : ''
                        }"
                        data-descriptor-kind="${kind}"
                        data-descriptor="${esc(item)}"
                      >
                        ${esc(item)}
                      </button>
                    `)
                    .join('')}

                </div>

              </div>

            </div>
          `;
        })
        .join('')}

      <div class="divider">
      </div>

      <div class="grid-2">

        <input
          id="custom-${kind}"
          type="text"
          placeholder="Add own descriptor"
        >

        <button
          class="ghost"
          data-add-custom="${kind}"
        >
          + Add descriptor
        </button>

      </div>

      <div class="selected-summary">

        <strong>
          Selected:
        </strong>

        ${
          [...selected, ...custom].length
            ? [...selected, ...custom]
                .map(esc)
                .join(' · ')
            : 'None yet'
        }

      </div>

    </div>
  `;
}

function renderNose(wine) {
  return `
    <section>

      <div class="hero">

        <div class="eyebrow">
          Taste & notice
        </div>

        <h2>
          Nose
        </h2>

        <p class="muted">
          Start broad. Add detail only when it matters.
        </p>

      </div>

      <div class="card">

        <div class="section-kicker">
          Structure
        </div>

        ${scale(
          'Nose intensity',
          'nose.intensity',
          wine.nose.intensity,
          'Light',
          'Pronounced'
        )}

        ${choices(
          'Development',
          'nose.development',
          wine.nose.development,
          [
            'Youthful',
            'Developing',
            'Developed'
          ]
        )}

      </div>

      ${descriptorBlock(
        'nose',
        wine.nose
      )}

      ${nextButton('nose')}

    </section>
  `;
}

function noseToPalateBlock(wine) {
  const noseDescriptors =
    wine.nose.descriptors || [];

  const noseCustom =
    wine.nose.custom || [];

  const items = [
    ...noseDescriptors,
    ...noseCustom
  ];

  if (!items.length) {
    return '';
  }

  const palateItems = [
    ...(wine.palate.descriptors || []),
    ...(wine.palate.custom || [])
  ];

  const inUseCount =
    items.filter(item =>
      palateItems.includes(item)
    ).length;

  const allInUse =
    inUseCount === items.length;

  const status =
    allInUse
      ? '✓ All Nose aromas in use'
      : inUseCount
        ? `${inUseCount} of ${items.length} in use`
        : 'Use all Nose aromas';

  return `
    <div class="nose-transfer">

      <div class="nose-transfer-top">

        <div>

          <strong>
            From Nose
          </strong>

          <div class="muted small">
            Tap an aroma to include or remove it from Palate.
          </div>

        </div>

        <button
          class="ghost compact ${
            allInUse
              ? 'is-done'
              : ''
          }"
          id="copy-nose"
          ${allInUse ? 'disabled' : ''}
        >
          ${status}
        </button>

      </div>

      <div class="nose-transfer-list">

        ${items
          .map(item => {

            const active =
              palateItems.includes(item);

            const source =
              noseCustom.includes(item)
                ? 'custom'
                : 'descriptor';

            return `
              <button
                class="pill nose-pill ${
                  active
                    ? 'active'
                    : ''
                }"
                data-nose-palate="${source}"
                data-nose-item="${esc(item)}"
                aria-pressed="${active}"
              >
                ${esc(item)}
              </button>
            `;
          })
          .join('')}

      </div>

    </div>
  `;
}

function renderPalate(wine) {
  return `
    <section>

      <div class="hero">

        <div class="eyebrow">
          Taste & flavor
        </div>

        <h2>
          Palate
        </h2>

      </div>

      <div class="card">

        <div class="section-kicker">
          Structure
        </div>

        ${scale(
          'Sweetness',
          'palate.sweetness',
          wine.palate.sweetness,
          'Dry',
          'Sweet'
        )}

        ${scale(
          'Acidity',
          'palate.acidity',
          wine.palate.acidity,
          'Low',
          'High'
        )}

        ${
          wine.color === 'Red'
            ? scale(
                'Tannin',
                'palate.tannin',
                wine.palate.tannin,
                'Low',
                'High'
              )
            : ''
        }

        ${scale(
          'Alcohol impression',
          'palate.alcohol',
          wine.palate.alcohol,
          'Low',
          'High'
        )}

        ${scale(
          'Body',
          'palate.body',
          wine.palate.body,
          'Light',
          'Full'
        )}

        ${scale(
          'Flavor intensity',
          'palate.intensity',
          wine.palate.intensity,
          'Light',
          'Pronounced'
        )}

        ${scale(
          'Finish',
          'palate.finish',
          wine.palate.finish,
          'Short',
          'Long'
        )}

      </div>

      ${
        wine.style === 'Sparkling'
          ? `
            <div class="card">

              <div class="section-kicker">
                Mousse
              </div>

              ${choices(
                'Mousse texture',
                'palate.mousseTexture',
                wine.palate.mousseTexture,
                [
                  'Coarse',
                  'Lively',
                  'Fine',
                  'Creamy',
                  'Silky'
                ]
              )}

              ${scale(
                'Mousse persistence',
                'palate.moussePersistence',
                wine.palate.moussePersistence,
                'Short',
                'Persistent'
              )}

            </div>
          `
          : ''
      }

      <div class="card">

        <div class="section-kicker">
          Flavors
        </div>

        ${noseToPalateBlock(wine)}

        ${Object.entries(TAXONOMY)
          .map(([group, items]) => {

            const key =
              `palate:${slug(group)}`;

            const isOpen =
              openDescriptorGroups.has(key);

            return `
              <div class="accordion">

                <button
                  class="accordion-head ${
                    isOpen
                      ? 'active'
                      : ''
                  }"
                  data-accordion="${key}"
                  aria-expanded="${isOpen}"
                >

                  <span>
                    ${group}
                  </span>

                  <span>
                    ${isOpen ? '−' : '＋'}
                  </span>

                </button>

                <div
                  class="accordion-body"
                  data-accordion-body="${key}"
                  ${isOpen ? '' : 'hidden'}
                >

                  <div class="chips">

                    ${items
                      .map(item => `
                        <button
                          class="chip ${
                            wine.palate.descriptors.includes(item)
                              ? 'active'
                              : ''
                          }"
                          data-descriptor-kind="palate"
                          data-descriptor="${esc(item)}"
                        >
                          ${esc(item)}
                        </button>
                      `)
                      .join('')}

                  </div>

                </div>

              </div>
            `;
          })
          .join('')}

        <div class="divider">
        </div>

        <div class="grid-2">

          <input
            id="custom-palate"
            type="text"
            placeholder="Add own descriptor"
          >

          <button
            class="ghost"
            data-add-custom="palate"
          >
            + Add descriptor
          </button>

        </div>

        <div class="selected-summary">

          <strong>
            Selected:
          </strong>

          ${
            [
              ...(wine.palate.descriptors || []),
              ...(wine.palate.custom || [])
            ].length
              ? [
                  ...(wine.palate.descriptors || []),
                  ...(wine.palate.custom || [])
                ]
                  .map(esc)
                  .join(' · ')
              : 'None yet'
          }

        </div>

      </div>

      ${nextButton('palate')}

    </section>
  `;
}

function renderCharacter(wine) {
  return `
    <section>

      <div class="hero">

        <div class="eyebrow">
          Overall profile
        </div>

        <h2>
          Character
        </h2>

        <p class="muted">
          Capture the wine's overall style.
        </p>

      </div>

      <div class="card">

        <div class="section-kicker">
          Character
        </div>

        ${scale(
          'Fresh ↔ Ripe',
          'character.freshRipe',
          wine.character.freshRipe,
          'Fresh',
          'Ripe'
        )}

        ${scale(
          'Lean ↔ Rich',
          'character.leanRich',
          wine.character.leanRich,
          'Lean',
          'Rich'
        )}

        ${scale(
          'Simple ↔ Complex',
          'character.simpleComplex',
          wine.character.simpleComplex,
          'Simple',
          'Very complex'
        )}

        ${scale(
          'Young ↔ Developed',
          'character.youngDeveloped',
          wine.character.youngDeveloped,
          'Very young',
          'Fully developed'
        )}

        ${scale(
          'Oak influence',
          'character.oak',
          wine.character.oak,
          'None',
          'Dominant'
        )}

        ${scale(
          'Delicate ↔ Powerful',
          'character.delicatePowerful',
          wine.character.delicatePowerful,
          'Delicate',
          'Powerful'
        )}

      </div>

      ${nextButton('character')}

    </section>
  `;
}

function renderConclusion(wine) {
  const conclusion =
    wine.conclusion;

  return `
    <section>

      <div class="hero">

        <div class="eyebrow">
          Your verdict
        </div>

        <h2>
          Conclusion
        </h2>

        <p class="muted">
          Keep quality and personal preference separate.
        </p>

      </div>

      <div class="card">

        <div class="section-kicker">
          Assessment
        </div>

        ${choices(
          'Quality impression',
          'conclusion.quality',
          conclusion.quality,
          [
            'Simple',
            'Good',
            'Very good',
            'Outstanding'
          ]
        )}

        ${choices(
          'Personal impression',
          'conclusion.personal',
          conclusion.personal,
          [
            'Love it',
            'Like it',
            'Okay',
            'Not for me'
          ]
        )}

        ${choices(
          'Would drink again?',
          'conclusion.drinkAgain',
          conclusion.drinkAgain,
          [
            'Yes',
            'Maybe',
            'No'
          ]
        )}

        ${choices(
          'Would buy?',
          'conclusion.wouldBuy',
          conclusion.wouldBuy,
          [
            'Yes',
            'Maybe',
            'No'
          ]
        )}

        <div class="grid-2">

          <label class="field">

            <span class="field-label">
              Price (€)
            </span>

            <input
              id="price"
              type="number"
              min="0"
              step="0.01"
              value="${esc(conclusion.price)}"
              placeholder="29.00"
            >

          </label>

          <label class="field">

            <span class="field-label">
              Bottles bought
            </span>

            <input
              id="bottles"
              type="number"
              min="0"
              step="1"
              value="${Number(conclusion.bottles) || 0}"
            >

          </label>

        </div>

        <button
          class="ghost inline-check"
          id="favorite"
        >

          <span
            class="favorite-star ${
              conclusion.favorite
                ? 'active'
                : ''
            }"
          >
            ★
          </span>

          <span>
            ${
              conclusion.favorite
                ? 'Favorite'
                : 'Mark as favorite'
            }
          </span>

        </button>

        <label class="field">

          <span class="field-label">
            One thing to remember
          </span>

          <textarea
            id="remember"
            placeholder="e.g. Extremely saline finish."
          >${esc(conclusion.remember)}</textarea>

        </label>

      </div>

      <div class="action-row">

        <button
          class="primary"
          id="save-wine-next"
        >
          Save & Add Next Wine
        </button>

        <button
          class="ghost"
          id="save-wine"
        >
          Save & Finish
        </button>

      </div>

    </section>
  `;
}

function nextButton(step) {
  return `
    <div class="action-row">

      <button
        class="primary"
        data-next-step="${step}"
      >
        Next
      </button>

    </div>
  `;
}

function renderSummary() {
  const session =
    currentSession();

  if (!session) {
    return renderHome();
  }

  const favorites =
    session.wines.filter(
      wine => wine.conclusion.favorite
    ).length;

  const bottles =
    session.wines.reduce(
      (count, wine) =>
        count +
        (Number(wine.conclusion.bottles) || 0),
      0
    );

  const spent =
    session.wines.reduce(
      (sum, wine) =>
        sum +
        (
          Number(wine.conclusion.bottles) || 0
        ) *
        (
          Number(wine.conclusion.price) || 0
        ),
      0
    );

  const pending =
    pendingWinesForSession(session).length;

  return `
    <main class="shell">

      ${topbar({
        title:
          session.winery ||
          'Tasting',

        sub:
          `${session.date} · ${session.location}`,

        back: 'home',

        right: `
          <button
            class="icon-btn"
            data-route="settings"
          >
            ${icon('settings')}
          </button>
        `
      })}

      <div class="stat-grid">

        <div class="stat">
          <strong>${session.wines.length}</strong>
          wines
        </div>

        <div class="stat">
          <strong>${favorites}</strong>
          favorites
        </div>

        <div class="stat">
          <strong>${bottles}</strong>
          bottles
        </div>

      </div>

      <div class="action-row">

        <button
          class="primary"
          id="add-wine"
        >
          + Add Wine
        </button>

        ${
          pending
            ? `
              <button
                class="ghost"
                id="sync-session"
              >
                Export ${pending} pending
              </button>
            `
            : `
              <button
                class="ghost"
                disabled
              >
                All saved wines exported
              </button>
            `
        }

      </div>

      ${
        spent
          ? `
            <p class="small muted">
              Purchase total:
              €${spent.toFixed(2)}
            </p>
          `
          : ''
      }

      <div class="list">

        ${
          session.wines.length
            ? session.wines
                .map(
                  (wine, index) =>
                    wineListItem(
                      wine,
                      index
                    )
                )
                .join('')
            : `
              <div class="empty">

                <div class="big">
                  ◇
                </div>

                No wines yet.

              </div>
            `
        }

      </div>

      <div class="card soft">

        <div class="section-kicker">
          Session
        </div>

        <p>

          <strong>
            Taster:
          </strong>
          ${esc(session.taster)}

          <br>

          <strong>
            Mode:
          </strong>
          ${esc(session.mode)}

          <br>

          <strong>
            Session key:
          </strong>

          <span class="small muted">
            ${esc(
              deterministicSessionKey(session)
            )}
          </span>

        </p>

        <button
          class="ghost"
          id="delete-session"
        >
          Delete Tasting from Device
        </button>

      </div>

    </main>
  `;
}

function wineListItem(
  wine,
  index
) {
  return `
    <div
      class="list-item"
      data-edit-wine="${wine.id}"
    >

      <div class="list-item-top">

        <div>

          <strong>
            ${index + 1}.
            ${esc(wine.name || 'Untitled wine')}
          </strong>

          <div class="small muted">
            ${esc(wine.vintage)}
            ${
              wine.grapes
                ? `· ${esc(wine.grapes)}`
                : ''
            }
          </div>

        </div>

        <div
          class="favorite-star ${
            wine.conclusion.favorite
              ? 'active'
              : ''
          }"
        >
          ★
        </div>

      </div>

      <div>

        ${
          wine.conclusion.personal
            ? `
              <span class="pill burgundy">
                ${esc(wine.conclusion.personal)}
              </span>
            `
            : ''
        }

        ${
          wine.conclusion.wouldBuy
            ? `
              <span class="pill">
                Buy:
                ${esc(wine.conclusion.wouldBuy)}
              </span>
            `
            : ''
        }

        ${
          Number(wine.conclusion.bottles) > 0
            ? `
              <span class="pill gold">
                ${wine.conclusion.bottles}
                bottle${
                  Number(wine.conclusion.bottles) === 1
                    ? ''
                    : 's'
                }
              </span>
            `
            : ''
        }

        <span class="pill">

          <span
            class="sync-dot ${
              wine.synced
                ? 'ok'
                : ''
            }"
          ></span>

          ${
            wine.synced
              ? 'Sent'
              : wine.savedAt
                ? 'Saved locally'
                : 'Draft'
          }

        </span>

      </div>

      <div
        class="action-row"
        style="margin-top:12px"
      >

        <button
          class="ghost compact"
          data-delete-wine="${wine.id}"
        >
          Delete from device
        </button>

      </div>

    </div>
  `;
}

function renderHistory() {
  const pending =
    allPendingWines().length;

  return `
    <main class="shell">

      ${topbar({
        title: 'Saved Tastings',
        back: 'home'
      })}

      ${
        state.sessions.length
          ? `
            <div class="card soft">

              <div class="section-kicker">
                Travel buffer
              </div>

              <p class="muted">
                All tastings stay on this device
                until you delete them.
                Starting a new tasting does not
                replace earlier sessions.
              </p>

              <div class="action-row">

                ${
                  pending
                    ? `
                      <button
                        class="primary"
                        id="sync-all-pending"
                      >
                        Export all ${pending} pending wines
                      </button>
                    `
                    : `
                      <button
                        class="ghost"
                        disabled
                      >
                        Nothing pending
                      </button>
                    `
                }

              </div>

            </div>
          `
          : ''
      }

      <div class="list">

        ${
          state.sessions.length

            ? [...state.sessions]
                .sort((a, b) =>
                  (
                    b.updatedAt ||
                    b.createdAt ||
                    b.date
                  ).localeCompare(
                    a.updatedAt ||
                    a.createdAt ||
                    a.date
                  )
                )
                .map(session => {

                  const saved =
                    savedWines(session).length;

                  const pending =
                    pendingWinesForSession(session).length;

                  return `
                    <div
                      class="list-item"
                      data-open-session="${session.id}"
                    >

                      <div class="list-item-top">

                        <div>

                          <strong>
                            ${esc(
                              session.winery ||
                              'Tasting'
                            )}
                          </strong>

                          <div class="small muted">
                            ${esc(session.date)}
                            · ${esc(session.location)}
                            · ${esc(session.taster)}
                          </div>

                        </div>

                        <span class="pill">
                          ${saved} saved
                        </span>

                      </div>

                      <div
                        style="margin-top:7px"
                      >

                        ${
                          pending
                            ? `
                              <span class="pill gold">
                                ${pending} pending export
                              </span>
                            `
                            : `
                              <span class="pill">

                                <span class="sync-dot ok"></span>

                                Exported

                              </span>
                            `
                        }

                      </div>

                      <div
                        class="action-row"
                        style="margin-top:12px"
                      >

                        <button
                          class="ghost compact"
                          data-delete-session="${session.id}"
                        >
                          Delete from device
                        </button>

                      </div>

                    </div>
                  `;
                })
                .join('')

            : `
              <div class="empty">

                <div class="big">
                  ↺
                </div>

                No tastings yet.

              </div>
            `
        }

      </div>

    </main>
  `;
}

function renderSessionView() {
  return renderSummary();
}

function renderSettings() {
  const connected =
    Boolean(
      settings.googleScriptUrl &&
      settings.googleExportKey
    );

  return `
    <main class="shell">

      ${topbar({
        title: 'Settings',
        back: 'home'
      })}

      <div class="card">

        <div class="section-kicker">
          Taster
        </div>

        <label class="field">

          <span class="field-label">
            Default taster name
          </span>

          <input
            id="default-taster"
            type="text"
            value="${esc(settings.taster)}"
          >

        </label>

      </div>

      <div class="card">

        <div class="section-kicker">
          Google Sheets export
        </div>

        <div class="notice">

          <strong>
            ${
              connected
                ? 'Connected on this device'
                : 'Not connected'
            }
          </strong>

          <br>

          The Apps Script URL and export key
          are saved only in this browser's
          local storage.

          They are not written into the GitHub
          repository or sent to other app users.

        </div>

        <label class="field">

          <span class="field-label">
            Apps Script Web App URL
          </span>

          <input
            id="script-url"
            type="url"
            inputmode="url"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
            value="${esc(settings.googleScriptUrl)}"
            placeholder="https://script.google.com/macros/s/.../exec"
          >

        </label>

        <label class="field">

          <span class="field-label">
            Private export key
          </span>

          <input
            id="export-key"
            type="password"
            autocomplete="off"
            autocapitalize="none"
            spellcheck="false"
            value="${esc(settings.googleExportKey || '')}"
            placeholder="Your private export key"
          >

        </label>

        <p class="small muted">
          Keep the real URL and key out
          of public GitHub files.
          For this personal prototype
          they remain on the device
          where you enter them.
        </p>

        <div class="action-row">

          <button
            class="primary"
            id="save-settings"
          >
            Save on This Device
          </button>

          ${
            connected
              ? `
                <button
                  class="ghost"
                  id="clear-google-settings"
                >
                  Remove Google Sheets Connection
                </button>
              `
              : ''
          }

        </div>

      </div>

      <div class="card soft">

        <div class="section-kicker">
          About
        </div>

        <p>
          WATW Tasting Companion
          v${APP_VERSION}
        </p>

        <p class="small muted">
          Tastings and personal settings
          are stored locally in this browser.
          Google Sheets export is optional.
        </p>

      </div>

    </main>
  `;
}

function setPath(
  object,
  path,
  value
) {
  const keys =
    path.split('.');

  let target =
    object;

  keys
    .slice(0, -1)
    .forEach(key => {
      target = target[key];
    });

  target[keys.at(-1)] =
    value;
}

function bind() {

  document
    .querySelectorAll('[data-route]')
    .forEach(element => {
      element.onclick = () =>
        route(element.dataset.route);
    });

  document
    .querySelectorAll('[data-open-session]')
    .forEach(element => {
      element.onclick = () => {

        state.currentSessionId =
          element.dataset.openSession;

        state.currentWineId =
          null;

        route('summary');
      };
    });

  document
    .querySelectorAll('[data-edit-wine]')
    .forEach(element => {
      element.onclick = () => {

        state.currentWineId =
          element.dataset.editWine;

        route('wineBasics');
      };
    });

  document
    .querySelectorAll('[data-delete-wine]')
    .forEach(element => {

      element.onclick = event => {

        event.stopPropagation();

        const session =
          currentSession();

        if (!session) return;

        const wine =
          session.wines.find(
            item =>
              item.id ===
              element.dataset.deleteWine
          );

        if (!wine) return;

        const warning =
          wine.savedAt && !wine.synced

            ? 'This wine has not been exported to Google Sheets yet. Delete it from this device anyway?'

            : 'Delete this wine from this device?';

        if (!window.confirm(warning)) {
          return;
        }

        session.wines =
          session.wines.filter(
            item =>
              item.id !== wine.id
          );

        session.updatedAt =
          new Date().toISOString();

        if (
          state.currentWineId ===
          wine.id
        ) {
          state.currentWineId =
            null;
        }

        save();
        render();

        showToast(
          'Wine deleted from this device'
        );
      };
    });

  document
    .querySelectorAll('[data-delete-session]')
    .forEach(element => {

      element.onclick = event => {

        event.stopPropagation();

        deleteSessionFromDevice(
          element.dataset.deleteSession
        );
      };
    });

  const deleteSession =
    document.getElementById(
      'delete-session'
    );

  if (deleteSession) {
    deleteSession.onclick = () =>
      deleteSessionFromDevice(
        state.currentSessionId
      );
  }

  document
    .querySelectorAll('[data-mode]')
    .forEach(element => {

      element.onclick = () => {

        document
          .querySelectorAll('[data-mode]')
          .forEach(item =>
            item.classList.remove('active')
          );

        element.classList.add('active');
      };
    });

  const createSession =
    document.getElementById(
      'create-session'
    );

  if (createSession) {

    createSession.onclick = () => {

      const now =
        new Date().toISOString();

      const session = {
        id: uid('session'),

        date:
          document
            .getElementById('session-date')
            .value || today(),

        winery:
          document
            .getElementById('session-winery')
            .value
            .trim(),

        location:
          document
            .getElementById('session-location')
            .value
            .trim(),

        taster:
          document
            .getElementById('session-taster')
            .value,

        mode:
          document
            .querySelector('[data-mode].active')
            ?.dataset.mode ||
          'Guided',

        createdAt: now,
        updatedAt: now,
        wines: []
      };

      settings.taster =
        session.taster;

      saveSettings();

      const wine =
        newWine();

      session.wines.push(wine);

      state.sessions = [
        ...state.sessions,
        session
      ];

      state.currentSessionId =
        session.id;

      state.currentWineId =
        wine.id;

      save();

      route('wineBasics');
    };
  }

  const wine =
    currentWine();

  const session =
    currentSession();

  if (wine) {

    [
      'name',
      'vintage',
      'grapes',
      'region'
    ].forEach(key => {

      const element =
        document.getElementById(
          `wine-${key}`
        );

      if (element) {
        element.onchange = () =>
          updateWine(
            item =>
              item[key] =
              element.value
          );
      }
    });

    document
      .querySelectorAll('[data-wine-style]')
      .forEach(element => {

        element.onclick = () => {

          updateWine(item => {
            item.style =
              element.dataset.wineStyle;
          });

          render();
        };
      });

    document
      .querySelectorAll('[data-wine-color]')
      .forEach(element => {

        element.onclick = () => {

          updateWine(item => {
            item.color =
              element.dataset.wineColor;
          });

          render();
        };
      });

    const startWine =
      document.getElementById(
        'start-wine'
      );

    if (startWine) {

      startWine.onclick = () => {

        [
          'name',
          'vintage',
          'grapes',
          'region'
        ].forEach(key => {

          const element =
            document.getElementById(
              `wine-${key}`
            );

          if (element) {
            wine[key] =
              element.value.trim();
          }
        });

        save();

        route(
          'taste',
          {
            step:
              stepsFor(session)[0]
          }
        );
      };
    }
  }

  document
    .querySelectorAll('[data-step]')
    .forEach(element => {

      element.onclick = () =>
        route(
          'taste',
          {
            step:
              element.dataset.step
          }
        );
    });

  document
    .querySelectorAll('[data-next-step]')
    .forEach(element => {

      element.onclick = () => {

        const steps =
          stepsFor(session);

        const index =
          steps.indexOf(
            element.dataset.nextStep
          );

        route(
          'taste',
          {
            step:
              steps[
                Math.min(
                  index + 1,
                  steps.length - 1
                )
              ]
          }
        );
      };
    });

  const saveStep =
    document.getElementById(
      'save-step'
    );

  if (saveStep) {

    saveStep.onclick = () => {

      save();

      showToast(
        'Saved locally'
      );
    };
  }

  document
    .querySelectorAll('[data-scale]')
    .forEach(group => {

      group
        .querySelectorAll('button')
        .forEach(button => {

          button.onclick = () => {

            updateWine(wine => {

              setPath(
                wine,
                group.dataset.scale,
                Number(
                  button.dataset.value
                )
              );
            });

            render();
          };
        });
    });

  document
    .querySelectorAll('[data-choice-key]')
    .forEach(group => {

      group
        .querySelectorAll('[data-choice]')
        .forEach(button => {

          button.onclick = () => {

            updateWine(wine => {

              setPath(
                wine,
                group.dataset.choiceKey,
                button.dataset.choice
              );
            });

            render();
          };
        });
    });

  document
    .querySelectorAll('[data-accordion]')
    .forEach(head => {

      head.onclick = () => {

        const key =
          head.dataset.accordion;

        const body =
          document.querySelector(
            `[data-accordion-body="${key}"]`
          );

        if (!body) return;

        const opening =
          body.hidden;

        body.hidden =
          !opening;

        head.classList.toggle(
          'active',
          opening
        );

        head.setAttribute(
          'aria-expanded',
          String(opening)
        );

        head.querySelector(
          'span:last-child'
        ).textContent =
          opening
            ? '−'
            : '＋';

        if (opening) {
          openDescriptorGroups.add(key);
        } else {
          openDescriptorGroups.delete(key);
        }
      };
    });

  document
    .querySelectorAll('[data-descriptor-kind]')
    .forEach(button => {

      button.onclick = () => {

        const kind =
          button.dataset.descriptorKind;

        const value =
          button.dataset.descriptor;

        updateWine(wine => {

          const array =
            wine[kind].descriptors;

          const index =
            array.indexOf(value);

          if (index >= 0) {
            array.splice(index, 1);
          } else {
            array.push(value);
          }
        });

        render();
      };
    });

  document
    .querySelectorAll('[data-add-custom]')
    .forEach(button => {

      button.onclick = () => {

        const kind =
          button.dataset.addCustom;

        const input =
          document.getElementById(
            `custom-${kind}`
          );

        const value =
          input.value.trim();

        if (!value) return;

        updateWine(wine => {

          if (
            !wine[kind].custom.includes(value)
          ) {
            wine[kind].custom.push(value);
          }
        });

        render();
      };
    });

  document
    .querySelectorAll('[data-nose-palate]')
    .forEach(button => {

      button.onclick = () => {

        const source =
          button.dataset.nosePalate;

        const value =
          button.dataset.noseItem;

        updateWine(wine => {

          const array =
            source === 'custom'
              ? wine.palate.custom
              : wine.palate.descriptors;

          const index =
            array.indexOf(value);

          if (index >= 0) {
            array.splice(index, 1);
          } else {
            array.push(value);
          }
        });

        render();
      };
    });

  const copy =
    document.getElementById(
      'copy-nose'
    );

  if (copy) {

    copy.onclick = () => {

      updateWine(wine => {

        wine.palate.descriptors = [
          ...new Set([
            ...(wine.palate.descriptors || []),
            ...(wine.nose.descriptors || [])
          ])
        ];

        wine.palate.custom = [
          ...new Set([
            ...(wine.palate.custom || []),
            ...(wine.nose.custom || [])
          ])
        ];
      });

      render();

      showToast(
        'All Nose aromas added to flavors'
      );
    };
  }

  const favorite =
    document.getElementById(
      'favorite'
    );

  if (favorite) {

    favorite.onclick = () => {

      updateWine(wine => {
        wine.conclusion.favorite =
          !wine.conclusion.favorite;
      });

      render();
    };
  }

  const price =
    document.getElementById(
      'price'
    );

  if (price) {

    price.onchange = () =>
      updateWine(wine => {
        wine.conclusion.price =
          price.value;
      });
  }

  const bottles =
    document.getElementById(
      'bottles'
    );

  if (bottles) {

    bottles.onchange = () =>
      updateWine(wine => {
        wine.conclusion.bottles =
          Math.max(
            0,
            Number(bottles.value) || 0
          );
      });
  }

  const remember =
    document.getElementById(
      'remember'
    );

  if (remember) {

    remember.onchange = () =>
      updateWine(wine => {
        wine.conclusion.remember =
          remember.value.trim();
      });
  }

  const saveWine =
    document.getElementById(
      'save-wine'
    );

  if (saveWine) {

    saveWine.onclick = () => {

      if (!persistCurrentWine()) {
        showToast(
          'Could not save wine'
        );
        return;
      }

      showToast(
        'Wine saved'
      );

      setTimeout(
        () => route('summary'),
        150
      );
    };
  }

  const saveWineNext =
    document.getElementById(
      'save-wine-next'
    );

  if (saveWineNext) {

    saveWineNext.onclick = () => {

      if (!persistCurrentWine()) {
        showToast(
          'Could not save wine'
        );
        return;
      }

      addFreshWine();

      showToast(
        'Wine saved — next wine ready'
      );

      setTimeout(
        () => route('wineBasics'),
        150
      );
    };
  }

  const addWine =
    document.getElementById(
      'add-wine'
    );

  if (addWine) {

    addWine.onclick = () => {

      addFreshWine();

      route(
        'wineBasics'
      );
    };
  }

  const sync =
    document.getElementById(
      'sync-session'
    );

  if (sync) {

    sync.onclick = () =>
      syncSession(session);
  }

  document
    .querySelectorAll('#sync-all-pending')
    .forEach(button => {

      button.onclick = () =>
        syncAllPendingSessions();
    });

  const saveSettingsButton =
    document.getElementById(
      'save-settings'
    );

  if (saveSettingsButton) {

    saveSettingsButton.onclick = () => {

      settings.taster =
        document
          .getElementById('default-taster')
          .value
          .trim() ||
        'Taster';

      settings.googleScriptUrl =
        document
          .getElementById('script-url')
          .value
          .trim();

      settings.googleExportKey =
        document
          .getElementById('export-key')
          .value
          .trim();

      saveSettings();

      showToast(
        'Saved on this device'
      );

      setTimeout(
        () => render(),
        250
      );
    };
  }

  const clearGoogle =
    document.getElementById(
      'clear-google-settings'
    );

  if (clearGoogle) {

    clearGoogle.onclick = () => {

      settings.googleScriptUrl = '';
      settings.googleExportKey = '';

      saveSettings();

      render();

      showToast(
        'Google Sheets connection removed from this device'
      );
    };
  }
}

function flattenRecord(
  session,
  wine
) {
  const conclusion =
    wine.conclusion;

  return {

    'Record ID':
      slug(
        `${deterministicWineKey(
          session,
          wine
        )}__${session.taster}`
      ),

    'Session ID':
      deterministicSessionKey(session),

    'Wine ID':
      deterministicWineKey(
        session,
        wine
      ),

    'Date':
      session.date,

    'Winery / Tasting':
      session.winery,

    'Location':
      session.location,

    'Taster':
      session.taster,

    'Mode':
      session.mode,

    'Wine':
      wine.name,

    'Vintage':
      wine.vintage,

    'Grape(s)':
      wine.grapes,

    'Region / Appellation':
      wine.region,

    'Style':
      wine.style,

    'Color':
      wine.color,

    'Clarity':
      wine.look.clarity,

    'Hue':
      wine.look.hue,

    'Color Depth':
      wine.look.depth,

    'Bubble Intensity':
      wine.look.bubbleIntensity,

    'Bubble Fineness':
      wine.look.bubbleFineness,

    'Nose Intensity':
      wine.nose.intensity,

    'Nose Development':
      wine.nose.development,

    'Aromas':
      [
        ...wine.nose.descriptors,
        ...wine.nose.custom
      ].join(' | '),

    'Sweetness':
      wine.palate.sweetness,

    'Acidity':
      wine.palate.acidity,

    'Tannin':
      wine.palate.tannin,

    'Alcohol Impression':
      wine.palate.alcohol,

    'Body':
      wine.palate.body,

    'Flavor Intensity':
      wine.palate.intensity,

    'Finish':
      wine.palate.finish,

    'Flavors':
      [
        ...wine.palate.descriptors,
        ...wine.palate.custom
      ].join(' | '),

    'Mousse Texture':
      wine.palate.mousseTexture,

    'Mousse Persistence':
      wine.palate.moussePersistence,

    'Fresh-Ripe':
      wine.character.freshRipe,

    'Lean-Rich':
      wine.character.leanRich,

    'Simple-Complex':
      wine.character.simpleComplex,

    'Young-Developed':
      wine.character.youngDeveloped,

    'Oak Influence':
      wine.character.oak,

    'Delicate-Powerful':
      wine.character.delicatePowerful,

    'Quality':
      conclusion.quality,

    'Personal Impression':
      conclusion.personal,

    'Would Drink Again':
      conclusion.drinkAgain,

    'Would Buy':
      conclusion.wouldBuy,

    'Favorite':
      conclusion.favorite
        ? 'Yes'
        : 'No',

    'Price EUR':
      conclusion.price,

    'Bottles Bought':
      conclusion.bottles,

    'One Thing to Remember':
      conclusion.remember,

    'Last Edited At':
      wine.lastEditedAt
  };
}

async function postWineToGoogle(
  session,
  wine
) {
  const payload =
    flattenRecord(
      session,
      wine
    );

  const body =
    new URLSearchParams();

  body.set(
    'payload',
    JSON.stringify(payload)
  );

  body.set(
    'key',
    settings.googleExportKey
  );

  await fetch(
    settings.googleScriptUrl,
    {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type':
          'application/x-www-form-urlencoded;charset=UTF-8'
      },
      body
    }
  );

  wine.synced = true;

  wine.syncedAt =
    new Date().toISOString();
}

async function syncSession(
  session
) {
  if (
    !settings.googleScriptUrl ||
    !settings.googleExportKey
  ) {
    showToast(
      'Add your Google Sheets URL and export key in Settings'
    );

    return;
  }

  if (!navigator.onLine) {
    showToast(
      'Offline — everything stays saved locally'
    );

    return;
  }

  const target =
    pendingWinesForSession(session);

  if (!target.length) {
    showToast(
      'Nothing pending in this tasting'
    );

    return;
  }

  try {

    for (const wine of target) {
      await postWineToGoogle(
        session,
        wine
      );
    }

    session.updatedAt =
      new Date().toISOString();

    save();
    render();

    showToast(
      `Sent ${target.length} pending wine${target.length === 1 ? '' : 's'} to Google Sheets`
    );

  } catch (error) {

    console.error(error);

    save();

    showToast(
      'Export stopped — unsent local data is safe'
    );
  }
}

async function syncAllPendingSessions() {
  if (
    !settings.googleScriptUrl ||
    !settings.googleExportKey
  ) {
    showToast(
      'Add your Google Sheets URL and export key in Settings'
    );

    return;
  }

  if (!navigator.onLine) {
    showToast(
      'Offline — everything stays saved locally'
    );

    return;
  }

  const queue =
    allPendingWines();

  if (!queue.length) {
    showToast(
      'Nothing pending'
    );

    return;
  }

  let sent = 0;

  try {

    for (const item of queue) {

      await postWineToGoogle(
        item.session,
        item.wine
      );

      sent++;
    }

    save();
    render();

    showToast(
      `Sent all ${sent} pending wine${sent === 1 ? '' : 's'} to Google Sheets`
    );

  } catch (error) {

    console.error(error);

    save();
    render();

    showToast(
      `Sent ${sent}; remaining wines stay saved locally`
    );
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener(
    'load',
    () =>
      navigator.serviceWorker
        .register('./sw.js')
        .catch(console.warn)
  );
}

render();