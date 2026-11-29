// Ship alert for terminals — FoE Helper only.
//
// Marks a terminal when it needs action:
//   ship away (ProducingState)            → no marker
//   ship back, cargo waiting              → marker
//   cargo collected, ship not sent (idle) → marker
//
// Clicking the icon or entering the terminal (click on its building) hides
// that terminal's marker for 45 s. After that one-shot timer the terminal is
// re-checked and marked again if it still needs action.
//
// Event-driven: re-checks on the game's CityMap / CityProduction XHR + WS
// traffic. No polling. Markers are drawn by FHC.Markers (marker-coordinator.js).
//
// To add a terminal: add one line to TERMINALS.

window.FHC = window.FHC || {};
window.FHC.ShipMarker = {

	TERMINALS: [
		// match: substring of cityentity_id (type 'hub_main'); left/top: icon offset from building centre
		{ match: 'OceanicFuture', name: 'Oceanic Terminal', left: '3px',   top: '-15px' },
		{ match: 'ArcticFuture',  name: 'Arctic Harbor',    left: '-98px', top: '20px'  },
	],

	SNOOZE_MS: 45 * 1000,
	OWNER:     'ship',

	_debug:     false,
	_test:      false,   // dev test: treat every terminal as needing action
	_iconUrl:   '',
	_snoozed:   {},      // entityId → setTimeout handle
	_syncTimer: null,
	_lastLog:   '',


	_log(...args) {
		if (this._debug) console.log('[ShipMarker]', ...args);
	},


	patch(devMode) {
		this._debug   = !!devMode;
		this._iconUrl = (document.documentElement.dataset.fhcExtUrl || '') + 'icons/exclamation-warning-red.svg';

		const trigger = (src) => () => this._requestSync(src);
		FoEproxy.addHandler('CityMapService',                    trigger('XHR CityMapService'));
		FoEproxy.addHandler('CityProductionService',             trigger('XHR CityProductionService'));
		FoEproxy.addWsHandler('CityMapService', 'updateEntity',  trigger('WS CityMapService.updateEntity'));
		FoEproxy.addWsHandler('CityProductionService',           trigger('WS CityProductionService'));

		this._log('patch() init');
		this._sync('init');
		if (devMode) this._addTestButton();
	},


	// ── state ──────────────────────────────────────────────────

	// [{ entity, def }] for every terminal found in the city
	_findTerminals() {
		const out = [];
		for (const e of Object.values(MainParser.CityMapData || {})) {
			if (e.type !== 'hub_main') continue;
			const cid = String(e.cityentity_id || '');
			const def = this.TERMINALS.find(t => cid.includes(t.match));
			if (def) out.push({ entity: e, def });
		}
		return out;
	},


	_needsAction(entity) {
		return this._test || entity?.state?.__class__ !== 'ProducingState';
	},


	_tooltip(entity, def) {
		return entity?.state?.__class__ === 'ProductionFinishedState'
			? def.name + ' — cargo arrived! Click to hide for 45 s'
			: def.name + ' — ship ready to send, click to hide for 45 s';
	},


	// Several game events usually arrive together — collapse them into one check.
	_requestSync(src) {
		if (this._syncTimer) return;
		this._syncTimer = setTimeout(() => {
			this._syncTimer = null;
			this._sync(src);
		}, 150);
	},


	// The single place that decides what is shown.
	_sync(src) {
		const M = window.FHC.Markers;
		const summary = [];

		for (const { entity, def } of this._findTerminals()) {
			const id     = entity.id;
			const needs  = this._needsAction(entity);
			const marked = M.has(this.OWNER, id);

			if (!needs) {
				// ship away: no marker, no pending snooze
				this._clearSnooze(id);
				if (marked) M.remove(this.OWNER, id);
				summary.push(def.name + ':away');
			}
			else if (this._snoozed[id]) {
				if (marked) M.remove(this.OWNER, id);
				summary.push(def.name + ':snoozed');
			}
			else {
				M.set(this.OWNER, id, {
					iconUrl:         this._iconUrl,
					left:            def.left,
					top:             def.top,
					title:           this._tooltip(entity, def),
					onIconClick:     eid => this._snooze(eid, 'icon click'),
					onBuildingClick: eid => this._snooze(eid, 'entered terminal')
				});
				summary.push(def.name + ':marked(' + (entity.state?.__class__ || 'no-state') + ')');
			}
		}

		// log only when the outcome changes (game traffic triggers this often)
		const line = summary.join(', ') || '(no terminals found)';
		if (line !== this._lastLog) {
			this._lastLog = line;
			this._log('sync [' + src + ']', line);
		}
	},


	_snooze(entityId, reason) {
		this._log('hide entity', entityId, '(' + reason + ') — re-check in 45 s');
		window.FHC.Markers.remove(this.OWNER, entityId);
		this._clearSnooze(entityId);
		this._snoozed[entityId] = setTimeout(() => {
			delete this._snoozed[entityId];
			this._log('45 s up for entity', entityId, '→ re-check');
			this._sync('snooze timer');
		}, this.SNOOZE_MS);
		this._lastLog = '';   // make sure the next sync is logged
	},


	_clearSnooze(entityId) {
		if (!this._snoozed[entityId]) return;
		clearTimeout(this._snoozed[entityId]);
		delete this._snoozed[entityId];
	},


	// ── dev ────────────────────────────────────────────────────

	_addTestButton() {
		const btn = document.createElement('div');
		btn.textContent = 'SHIP TEST';
		Object.assign(btn.style, {
			position: 'fixed', bottom: '50px', right: '12px', zIndex: '99999',
			background: '#1a1a2e', color: '#29b6f6', border: '1px solid #29b6f6',
			padding: '4px 10px', cursor: 'pointer', fontSize: '11px',
			borderRadius: '4px', fontFamily: 'sans-serif', userSelect: 'none'
		});
		btn.title = 'Force markers on all terminals regardless of ship state';

		btn.addEventListener('click', () => {
			this._test = !this._test;
			btn.textContent      = this._test ? 'SHIP TEST ✓' : 'SHIP TEST';
			btn.style.background = this._test ? '#29b6f6' : '#1a1a2e';
			btn.style.color      = this._test ? '#1a1a2e' : '#29b6f6';
			this._lastLog = '';
			this._sync('test button');
		});

		document.body.appendChild(btn);
	}
};
