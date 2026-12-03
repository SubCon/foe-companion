// Collect finder — FoE Helper only.
//
// A button on the game's top strip (left of the era plate) that shows how many
// buildings are ready to collect. It is visible only in the own city and only
// when 1..max buildings are ready. Click → Helper's BuildingMarker puts its
// yellow arrows on those buildings. Click again (or Helper's own ✕) → arrows off.
// Clicking a building on the map removes its arrow (Helper's own rule).
//
// "Ready" = ProductionFinishedState, PlunderedState, or ProducingState whose
// finish time has passed (the server sends no event when a production ends,
// so expired timers are checked here).
//
// Visible only while the own city is on screen (FHC.Markers.cityVisible —
// also hides it on the Content Map). Re-counts on city map / production
// traffic, map switches, and every 1 s.

window.FHC = window.FHC || {};
window.FHC.CollectFinder = {

	_max:    10,
	_btn:    null,
	_active: false,   // true while arrows placed by us are shown
	_timer:  null,

	patch(max) {
		this._max = (typeof max === 'number' && max >= 1) ? max : 10;

		// ── button look & position — edit here ──────────────────
		// left: offset from the window centre (negative = left of centre)
		const style = document.createElement('style');
		style.textContent = `
			#fhc-collect-btn {
				position: fixed;
				top: 5px;
				left: calc(50% - 220px);
				z-index: 1000;
				display: none;
				align-items: center;
				gap: 4px;
				height: 24px;
				padding: 0 8px;
				border: 1px solid #c9a45c;
				border-radius: 4px;
				background: linear-gradient(#6b4423, #3f2612);
				box-shadow: inset 0 1px 0 rgba(255,230,170,0.25), 0 1px 2px rgba(0,0,0,0.6);
				color: #f3e2b8;
				font: bold 11px Arial, sans-serif;
				text-shadow: 0 1px 1px #000;
				cursor: pointer;
				user-select: none;
			}
			#fhc-collect-btn.fhc-visible { display: flex; }
			#fhc-collect-btn:hover { background: linear-gradient(#80552d, #4d2f17); color: #fff; }
			#fhc-collect-btn.fhc-on { border-color: #ffd34d; color: #ffd34d; }
		`;
		document.head.appendChild(style);

		const btn = document.createElement('div');
		btn.id = 'fhc-collect-btn';
		btn.addEventListener('click', () => this._toggle());
		document.body.appendChild(btn);
		this._btn = btn;

		const refresh = () => this._refresh();
		FoEproxy.addHandler('CityMapService',                   refresh);
		FoEproxy.addHandler('CityProductionService',            refresh);
		FoEproxy.addWsHandler('CityMapService', 'updateEntity', refresh);
		FoEproxy.addWsHandler('CityProductionService',          refresh);
		FoEproxy.addFoeHelperHandler('CityMapUpdated',          refresh);
		FoEproxy.addFoeHelperHandler('ActiveMapUpdated',        refresh);

		// Helper's ✕ or footprint clicks change the marker set → keep our on/off state in step
		window.addEventListener('foe-helper#building-marker-changed', () => {
			if (!(BuildingMarker._markers || []).length) this._active = false;
			this._refresh();
		});

		// 1 s: the Content Map opens with no event, and timers end silently.
		// Cheap: a few property reads + one pass over CityMapData.
		this._timer = setInterval(refresh, 1000);

		// cityVisible() needs Helper's captured engine; capture it now (one-shot, read-only)
		BuildingMarker._ensureEngine();
		this._refresh();
	},

	_readyIds() {
		const now = (typeof GameTime !== 'undefined') ? GameTime.get() : Math.floor(Date.now() / 1000);
		return Object.values(MainParser.CityMapData || {})
			.filter(e => {
				const s = e.state || {};
				if (s.__class__ === 'ProductionFinishedState' || s.__class__ === 'PlunderedState') return true;
				return s.__class__ === 'ProducingState' && s.next_state_transition_at > 0 && s.next_state_transition_at <= now;
			})
			.map(e => e.id);
	},

	_refresh() {
		const btn = this._btn;
		if (!btn) return;

		const inCity = window.FHC.Markers.cityVisible();
		const ids    = inCity ? this._readyIds() : [];
		const show   = ids.length >= 1 && ids.length <= this._max;

		btn.classList.toggle('fhc-visible', show);
		btn.classList.toggle('fhc-on', show && this._active);
		btn.textContent = '🔍 ' + ids.length;
		btn.title = this._active
			? 'Hide the arrows'
			: ids.length + ' building' + (ids.length === 1 ? '' : 's') + ' ready to collect — click to show arrows';
	},

	_toggle() {
		if (this._active) {
			this._active = false;
			BuildingMarker.hide();
		} else {
			const ids = this._readyIds();
			if (!ids.length) return;
			BuildingMarker.show(ids).then(ok => {
				this._active = !!ok;
				this._refresh();
			});
		}
		this._refresh();
	}
};
