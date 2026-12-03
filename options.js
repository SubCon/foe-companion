const FEATURES = [
    {
        id:    'text-select',
        label: 'Copy text anywhere',
        desc:  'Lets you highlight and copy text inside FoE Hammer / FoE Helper panels (Ctrl+C).'
    },
    {
        id:    'all-buildings',
        label: '"All Buildings" tab in Daily Production',
        desc:  'Adds a first tab to the Productions panel showing every city building in one list.'
    },
    {
        id:    'gb-calc',
        label: 'GB Calculator tweaks',
        desc:  'Widens the narrow dash cells in the +/- column for easier hovering, and adds a clickable "place locked at" amount below the profit value (fills only the FP you still need to add).'
    },
    {
        id:    'ge-marker',
        label: 'GE Attempts Alert (Helper only)',
        desc:  'Highlights the GE Results button with an amber glow when available attempts reach the threshold.'
    },
    {
        id:           'ge-marker-threshold',
        label:        'GE alert threshold (1–8)',
        desc:         'Minimum attempts needed to trigger the GE alert (used by "Attempts ≥ threshold" mode).',
        type:         'number',
        min:          1,
        max:          8,
        defaultValue: 1
    },
    {
        id:           'ge-marker-mode',
        label:        'GE alert condition',
        desc:         '"Attempts ≥ threshold" fires when you have enough tries. "GE in progress" fires whenever GE is running and not yet complete. A dismissed icon returns when you gain an attempt (or after 1 hour if attempts are full), and is re-checked whenever you leave the GE map.',
        type:         'select',
        options:      [
            { value: 'threshold',   label: 'Attempts ≥ threshold' },
            { value: 'in-progress', label: 'GE in progress' }
        ],
        defaultValue: 'threshold'
    },
    {
        id:    'ship-marker',
        label: 'Ship Alert — Oceanic Terminal & Arctic Harbor (Helper only)',
        desc:  'Shows an exclamation icon on the building body when the ship has arrived with cargo or is waiting to be sent. Clicking the icon or opening the terminal hides it; it comes back after 45 s if the ship still needs sending.'
    },
    {
        id:    'collect-finder',
        label: 'Collect finder (Helper only)',
        desc:  "In your city, a 🔍 button on the top strip shows how many buildings are ready to collect (finished or plundered). Click it to put Helper's yellow arrows on them; click again or use Helper's ✕ to remove them. Shown only when the count is at or below the limit below."
    },
    {
        id:           'collect-finder-max',
        label:        'Collect finder: show up to (buildings)',
        desc:         'The button is hidden when more buildings than this are ready.',
        type:         'number',
        min:          1,
        max:          50,
        defaultValue: 10
    },
    {
        id:    'gbg-notify',
        label: 'GBG Sector Notify (guild thread)',
        desc:  'Adds a ✉ button to each row in the GBG Next Up list. Click to post a sector alert into the focused guild message thread. Toggle Race / Important pills above the list to include those labels.'
    },
    {
        id:           'gbg-notify-prefix',
        label:        'Notify prefix',
        desc:         'Text prepended before the sector name. Leave empty for none.',
        type:         'text',
        defaultValue: ''
    },
    {
        id:           'gbg-notify-race',
        label:        'Race label',
        desc:         'Text for the Race toggle pill. Leave empty to hide the pill.',
        type:         'text',
        defaultValue: 'Race'
    },
    {
        id:           'gbg-notify-important',
        label:        'Important label',
        desc:         'Text for the Important toggle pill. Leave empty to hide the pill.',
        type:         'text',
        defaultValue: 'Important'
    },
    {
        id:           'gbg-notify-postfix',
        label:        'Notify postfix',
        desc:         'Text always appended after everything else.',
        type:         'text',
        defaultValue: ''
    },
    {
        id:           'gbg-notify-action',
        label:        'Action (unlocked only)',
        desc:         'Text appended ONLY when the sector is already unlocked (< 1 min). E.g. "Go" → "A3X Race Go". Leave empty to omit.',
        type:         'text',
        defaultValue: 'Go'
    }
];

const DEFAULTS = Object.fromEntries(
    FEATURES.map(f => [f.id, f.defaultValue !== undefined ? f.defaultValue : true])
);

let _saveTimer = null;

function showSaved() {
    const msg = document.getElementById('saved-msg');
    msg.classList.add('visible');
    clearTimeout(_saveTimer);
    _saveTimer = setTimeout(() => msg.classList.remove('visible'), 1500);
}

function buildUI(settings) {
    const list = document.getElementById('feature-list');
    list.innerHTML = '';

    FEATURES.forEach(feature => {
        const row = document.createElement('div');
        row.className = 'feature';

        const info = document.createElement('div');
        info.className = 'feature-info';
        info.innerHTML =
            '<div class="feature-label">' + feature.label + '</div>' +
            '<div class="feature-desc">'  + feature.desc  + '</div>';

        row.appendChild(info);

        if (feature.type === 'select') {
            const select = document.createElement('select');
            select.style.cssText = 'padding:3px 6px;background:#0f3460;color:#e0e0e0;border:1px solid #0f3460;border-radius:4px;font-size:12px;cursor:pointer;';
            feature.options.forEach(opt => {
                const o = document.createElement('option');
                o.value       = opt.value;
                o.textContent = opt.label;
                o.selected    = (settings[feature.id] || feature.defaultValue) === opt.value;
                select.appendChild(o);
            });
            select.addEventListener('change', () => {
                chrome.storage.local.set({ [feature.id]: select.value }, showSaved);
            });
            row.appendChild(select);
        } else if (feature.type === 'text') {
            const input = document.createElement('input');
            input.type  = 'text';
            input.value = settings[feature.id] !== undefined ? settings[feature.id] : (feature.defaultValue || '');
            input.style.cssText = 'width:150px;padding:3px 6px;background:#0f3460;color:#e0e0e0;border:1px solid #0f3460;border-radius:4px;font-size:13px;';
            input.addEventListener('change', () => {
                chrome.storage.local.set({ [feature.id]: input.value }, showSaved);
            });
            row.appendChild(input);
        } else if (feature.type === 'number') {
            const input = document.createElement('input');
            input.type  = 'number';
            input.min   = feature.min;
            input.max   = feature.max;
            input.value = settings[feature.id] !== undefined ? settings[feature.id] : (feature.defaultValue || 1);
            input.style.cssText = 'width:52px;padding:3px 6px;background:#0f3460;color:#e0e0e0;border:1px solid #0f3460;border-radius:4px;font-size:13px;text-align:center;';
            input.addEventListener('change', () => {
                const val = Math.max(feature.min, Math.min(feature.max, parseInt(input.value) || feature.min));
                input.value = val;
                chrome.storage.local.set({ [feature.id]: val }, showSaved);
            });
            row.appendChild(input);
        } else {
            const label = document.createElement('label');
            label.className = 'toggle';

            const input = document.createElement('input');
            input.type    = 'checkbox';
            input.checked = settings[feature.id] !== false;
            input.addEventListener('change', () => {
                chrome.storage.local.set({ [feature.id]: input.checked }, showSaved);
            });

            const track = document.createElement('div');
            track.className = 'toggle-track';

            label.appendChild(input);
            label.appendChild(track);
            row.appendChild(label);
        }

        list.appendChild(row);
    });
}

chrome.storage.local.get({ ...DEFAULTS, 'dev-mode': false }, buildUI);

// --- Developer section ---

const DEV_FEATURES = [
    {
        id:    'dev-mode',
        label: 'Show test controls in game',
        desc:  'Adds test buttons to the game page for any module that has them.'
    },
    {
        id:    'ship-marker-debug',
        label: 'Ship Marker debug logging',
        desc:  'Prints [ShipMarker] lines to the browser console on every state change. Survives page reload.'
    }
];

function buildDevUI(settings) {
    const list = document.getElementById('dev-feature-list');
    list.innerHTML = '';

    DEV_FEATURES.forEach(feature => {
        const row = document.createElement('div');
        row.className = 'feature';

        const info = document.createElement('div');
        info.className = 'feature-info';
        info.innerHTML =
            '<div class="feature-label">' + feature.label + '</div>' +
            '<div class="feature-desc">'  + feature.desc  + '</div>';

        const label = document.createElement('label');
        label.className = 'toggle';

        const input = document.createElement('input');
        input.type    = 'checkbox';
        input.checked = !!settings[feature.id];
        input.addEventListener('change', () => {
            chrome.storage.local.set({ [feature.id]: input.checked }, showSaved);
        });

        const track = document.createElement('div');
        track.className = 'toggle-track';

        label.appendChild(input);
        label.appendChild(track);
        row.appendChild(info);
        row.appendChild(label);
        list.appendChild(row);
    });
}

// 3-click trigger on the h1 to reveal/hide the developer section
let _devClicks = 0;
let _devTimer  = null;

document.querySelector('h1').addEventListener('click', () => {
    _devClicks++;
    clearTimeout(_devTimer);

    if (_devClicks >= 3) {
        _devClicks = 0;
        const section = document.getElementById('dev-section');
        const visible = section.style.display !== 'none' && section.style.display !== '';
        section.style.display = visible ? 'none' : 'block';
        if (!visible) {
            chrome.storage.local.get({ 'dev-mode': false }, buildDevUI);
        }
    } else {
        _devTimer = setTimeout(() => { _devClicks = 0; }, 800);
    }
});
