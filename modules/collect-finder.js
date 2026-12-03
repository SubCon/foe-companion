// Collect finder. Works on FoE Hammer and FoE Helper.
//
// A button on the game's top strip (left of the era plate) that shows how many
// buildings are ready to collect. It is visible only while the own city is on
// screen and only when 1..max buildings are ready.
// Click → a gold arrow above each of them (FHC.Markers, owner 'collect').
// Click again → all arrows off. Clicking a building removes its arrow, and an
// arrow also goes once its building is no longer ready (collected).
//
// "Ready" = ProductionFinishedState, PlunderedState, or ProducingState whose
// finish time has passed (the server sends no event when a production ends,
// so expired timers are checked here).
//
// Re-counts on city map / production traffic, map switches, and every 1 s
// (the Content Map opens with no event).

window.FHC = window.FHC || {};
window.FHC.CollectFinder = {

	OWNER: 'collect',
	_max:  10,
	_btn:  null,

	ARROW: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 46 54">
		<defs><linearGradient id="fhc-arrow-gold" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#ffe28a"/><stop offset="0.55" stop-color="#f5b62d"/><stop offset="1" stop-color="#d78f0f"/>
		</linearGradient></defs>
		<polygon points="23,52 3,26 14,26 14,2 32,2 32,26 43,26"
			fill="url(#fhc-arrow-gold)" stroke="#6d4400" stroke-width="2.5" stroke-linejoin="round"/>
	</svg>`,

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

		const H = window.FHC.Host;
		const refresh = () => this._refresh();
		H.onXhr('CityMapService',                refresh);
		H.onXhr('CityProductionService',         refresh);
		H.onWs('CityMapService', 'updateEntity', refresh);
		H.onWs('CityProductionService',          refresh);
		H.onEvent('CityMapUpdated',              refresh);
		H.onEvent('ActiveMapUpdated',            refresh);
		setInterval(refresh, 1000);

		// cityVisible() needs the captured engine (one-shot, read-only)
		window.FHC.Engine.ensure();
		this._refresh();
	},

	_readyIds() {
		const now = window.FHC.Host.now();
		return Object.values(window.FHC.Host.cityMap())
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
		const M = window.FHC.Markers;

		const ready = this._readyIds();

		// drop arrows of buildings that were collected meanwhile
		for (const id of M.ids(this.OWNER)) {
			if (!ready.includes(id)) M.remove(this.OWNER, id);
		}
		const on = M.ids(this.OWNER).length > 0;

		const n    = M.cityVisible() ? ready.length : 0;
		const show = n >= 1 && n <= this._max;

		btn.classList.toggle('fhc-visible', show);
		btn.classList.toggle('fhc-on', show && on);
		btn.textContent = '🔍 ' + n;
		btn.title = on
			? 'Hide the arrows'
			: n + ' building' + (n === 1 ? '' : 's') + ' ready to collect — click to show arrows';
	},

	_toggle() {
		const M = window.FHC.Markers;
		if (M.ids(this.OWNER).length) {
			M.removeOwner(this.OWNER);
		} else {
			for (const id of this._readyIds()) {
				M.set(this.OWNER, id, {
					html:            this.ARROW,
					width:           92,
					height:          108,
					left:            '-46px',
					top:             '-122px',
					title:           'Ready to collect',
					onIconClick:     eid => { M.remove(this.OWNER, eid); this._refresh(); },
					onBuildingClick: eid => { M.remove(this.OWNER, eid); this._refresh(); }
				});
			}
		}
		this._refresh();
	}
};
