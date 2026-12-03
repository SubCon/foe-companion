// Runs in isolated world. Reads settings from chrome.storage.local and
// writes them to the page as a data attribute so the MAIN world scripts can read them.
// companion.js waits for the host extension's loaded event, which fires well after
// this async read completes, so no race condition.

const DEFAULTS = {
    'text-select':     true,
    'all-buildings':   true,
    'ge-marker':           true,
    'ge-marker-threshold': 1,
    'ge-marker-mode':      'threshold',
    'gb-calc':             true,
    'ship-marker':         true,
    'collect-finder':      true,
    'collect-finder-max':  10,
    'gbg-notify':           true,
    'gbg-notify-prefix':    '',
    'gbg-notify-race':      'Race',
    'gbg-notify-important': 'Important',
    'gbg-notify-postfix':   '',
    'gbg-notify-action':    'Go',
    'dev-mode':             false,
    'ship-marker-debug':    false
};

// expose extension base URL to MAIN world so modules can build asset URLs
document.documentElement.dataset.fhcExtUrl = chrome.runtime.getURL('');

chrome.storage.local.get(DEFAULTS, (settings) => {
    document.documentElement.dataset.fhcSettings = JSON.stringify(settings);
});
