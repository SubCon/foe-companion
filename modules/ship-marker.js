// Ship building alert — FoE Helper only.
//
// Shows an exclamation icon on the building body for two states that need action:
//   ProductionFinishedState: ship arrived with cargo — ready to collect
//   IdleState:               ship in port — needs to be sent
// No icon while the ship is on a journey (ProducingState or any other state).
//
// Covers Oceanic Terminal (O_OceanicFuture_Hub1) and Arctic Harbor (O_ArcticFuture_Hub1).
// Both are type 'hub_main' in MainParser.CityMapData.
//
// Icon click dismisses until the ship next changes state (departed → arrived → etc.)
// Opening the terminal clears markers temporarily; they reappear within 20 s.
//
// Known limitation: ge-marker.js also uses BuildingMarker.show(), which replaces all markers.
// If both trigger simultaneously the last one wins. Planned fix: marker coordinator.

window.FHC = window.FHC || {};
window.FHC.ShipMarker = {

	_iconUrl:   '',
	_dismissed: {},  // entityId → bool — set by icon click; cleared when ship changes state
	_active:    {},  // entityId → bool — mirrors what BuildingMarker is currently showing


	patch(devMode) {
		this._iconUrl = (document.documentElement.dataset.fhcExtUrl || '') + 'icons/exclamation-warning-red.svg';

		const style = document.createElement('style');
		style.textContent = `
			.fhc-ship-icon-wrap {
				position: absolute;
				width: 73px;
				height: 73px;
				pointer-events: auto;
				cursor: pointer;
				animation: building-marker-bob 1.6s ease-in-out infinite;
			}
			.fhc-ship-icon {
				width: 100%;
				height: 100%;
				display: block;
				filter: drop-shadow(0 4px 6px rgba(0,0,0,0.55));
			}
			.fhc-ship-icon-wrap:hover .fhc-ship-icon {
				filter: drop-shadow(0 4px 6px rgba(0,0,0,0.55)) brightness(1.2);
			}
			/* suppress BuildingMarker's own ✕ button while our icons are active */
			body.fhc-ship-active .building-marker-close {
				display: none !important;
			}
		`;
		document.head.appendChild(style);

		// XHR — fires when user sends ship or collects cargo
		FoEproxy.addHandler('CityProductionService', () => {
			setTimeout(() => window.FHC.ShipMarker._update(), 150);
		});
		// WS push — fires when ship arrives
		FoEproxy.addWsHandler('CityMapService', 'updateEntity', () => {
			setTimeout(() => window.FHC.ShipMarker._update(), 150);
		});
		// WS belt-and-suspenders
		FoEproxy.addWsHandler('CityProductionService', () => {
			setTimeout(() => window.FHC.ShipMarker._update(), 150);
		});

		// FoE Helper cleared all markers (e.g. building dialog opened) — reset _active and
		// schedule a one-shot re-check 45 s later so icons reappear after the dialog closes.
		// Never set _dismissed here — only an explicit icon click should dismiss.
		window.addEventListener('foe-helper#building-marker-changed', () => {
			const SM = window.FHC.ShipMarker;
			if (typeof BuildingMarker !== 'undefined' && BuildingMarker._markers.length === 0) {
				document.body.classList.remove('fhc-ship-active');
				for (const id of Object.keys(SM._active)) SM._active[id] = false;
				setTimeout(() => window.FHC.ShipMarker._update(), 45 * 1000);
			}
		});
		this._update();
		if (devMode) this._addTestButton();
	},


	_findShipBuildings() {
		return Object.values(MainParser.CityMapData || {}).filter(e =>
			e.type === 'hub_main' && (
				String(e.cityentity_id || '').includes('OceanicFuture') ||
				String(e.cityentity_id || '').includes('ArcticFuture')
			)
		);
	},


	_shouldAlert(entity) {
		const cls = entity?.state?.__class__;
		return !cls || cls === 'IdleState' || cls === 'ProductionFinishedState';
	},


	_position(entity) {
		const id = String(entity.cityentity_id || '');
		if (id.includes('OceanicFuture')) return { left: '3px',   top: '-15px' };
		if (id.includes('ArcticFuture'))  return { left: '-98px', top: '20px'  };
		return { left: '0px', top: '-60px' };
	},


	_buildingName(entity) {
		const id = String(entity.cityentity_id || '');
		if (id.includes('OceanicFuture')) return 'Oceanic Terminal';
		if (id.includes('ArcticFuture'))  return 'Arctic Harbor';
		return 'Ship building';
	},


	_tooltip(entity) {
		const cls  = entity?.state?.__class__;
		const name = this._buildingName(entity);
		if (!cls || cls === 'IdleState') return name + ' — ship ready to send, click to dismiss';
		return name + ' — cargo arrived! Click to dismiss';
	},


	// Replace _active with the given entity list.
	_setActive(entities) {
		this._active = {};
		for (const e of entities) this._active[e.id] = true;
	},


	// Attach an icon to every marker currently in BuildingMarker._markers.
	// onClickFn(entity) is called when the user clicks the icon.
	_attachIcons(onClickFn) {
		const SM = window.FHC.ShipMarker;
		for (const marker of BuildingMarker._markers) {
			const entity = (MainParser.CityMapData || {})[marker.entityId];
			if (!entity) continue;
			const arrowEl = marker.element;
			if (!arrowEl || arrowEl.querySelector('.fhc-ship-icon-wrap')) continue;

			const svg = arrowEl.querySelector('svg');
			if (svg) svg.style.display = 'none';

			const wrap = document.createElement('div');
			wrap.className  = 'fhc-ship-icon-wrap';
			wrap.title      = SM._tooltip(entity);
			const pos       = SM._position(entity);
			wrap.style.left = pos.left;
			wrap.style.top  = pos.top;

			const img = document.createElement('img');
			img.src       = SM._iconUrl;
			img.className = 'fhc-ship-icon';
			wrap.appendChild(img);

			wrap.addEventListener('click', ev => {
				ev.stopPropagation();
				onClickFn(entity);
			});

			arrowEl.appendChild(wrap);
		}
	},


	// Called when the user clicks a production icon.
	// Dismisses that building and directly re-shows any remaining ones — no _update() call.
	_onIconClick(entity) {
		const SM = window.FHC.ShipMarker;
		SM._dismissed[entity.id] = true;

		const remaining = SM._findShipBuildings()
			.filter(e => SM._shouldAlert(e) && !SM._dismissed[e.id]);

		if (!remaining.length || typeof BuildingMarker === 'undefined') {
			document.body.classList.remove('fhc-ship-active');
			if (typeof BuildingMarker !== 'undefined') BuildingMarker.hide();
			SM._setActive([]);
			return;
		}

		SM._setActive(remaining);
		document.body.classList.add('fhc-ship-active');
		BuildingMarker.show(remaining.map(e => e.id)).then(ok => {
			if (!ok) { document.body.classList.remove('fhc-ship-active'); return; }
			SM._attachIcons(ent => SM._onIconClick(ent));
		});
	},


	_update() {
		const SM = window.FHC.ShipMarker;
		const ships = SM._findShipBuildings();

		// reset dismissed for ships that are no longer alerting (ship departed / collected)
		// so the icon fires again when the ship next needs attention
		for (const e of ships) {
			if (!SM._shouldAlert(e)) SM._dismissed[e.id] = false;
		}

		const toShow    = ships.filter(e => SM._shouldAlert(e) && !SM._dismissed[e.id]);
		const toShowKey = toShow.map(e => e.id).sort().join(',');
		const activeKey = Object.keys(SM._active).filter(k => SM._active[k]).sort().join(',');
		if (toShowKey === activeKey) return;

		SM._setActive(toShow);

		if (!toShow.length) {
			document.body.classList.remove('fhc-ship-active');
			if (typeof BuildingMarker !== 'undefined') BuildingMarker.hide();
			return;
		}

		if (typeof BuildingMarker === 'undefined') return;

		document.body.classList.add('fhc-ship-active');
		BuildingMarker.show(toShow.map(e => e.id)).then(ok => {
			if (!ok) { document.body.classList.remove('fhc-ship-active'); return; }
			SM._attachIcons(ent => SM._onIconClick(ent));
		});
	},


	_addTestButton() {
		const SM  = window.FHC.ShipMarker;
		const btn = document.createElement('div');
		btn.id = 'fhc-ship-test-btn';
		btn.textContent = 'SHIP TEST';
		Object.assign(btn.style, {
			position:     'fixed',
			bottom:       '50px',
			right:        '12px',
			zIndex:       '99999',
			background:   '#1a1a2e',
			color:        '#29b6f6',
			border:       '1px solid #29b6f6',
			padding:      '4px 10px',
			cursor:       'pointer',
			fontSize:     '11px',
			borderRadius: '4px',
			fontFamily:   'sans-serif',
			userSelect:   'none'
		});

		function btnOff() {
			document.body.classList.remove('fhc-ship-active');
			if (typeof BuildingMarker !== 'undefined') BuildingMarker.hide();
			btn.textContent      = 'SHIP TEST';
			btn.style.background = '#1a1a2e';
			btn.style.color      = '#29b6f6';
			testOn = false;
		}

		// Show icons for the given entity IDs; clicking one removes it and re-shows the rest.
		// Completely separate from the production _dismissed/_active state machine.
		function showTest(ids) {
			if (!ids.length || typeof BuildingMarker === 'undefined') { btnOff(); return; }
			document.body.classList.add('fhc-ship-active');
			BuildingMarker.show(ids).then(ok => {
				if (!ok) { document.body.classList.remove('fhc-ship-active'); return; }
				SM._attachIcons(entity => {
					showTest(ids.filter(id => id !== entity.id));
				});
			});
		}

		let testOn = false;
		btn.addEventListener('click', () => {
			testOn = !testOn;
			if (testOn) {
				const ships = SM._findShipBuildings();
				if (!ships.length) { btn.textContent = 'no hub found'; testOn = false; return; }
				showTest(ships.map(e => e.id));
				btn.textContent      = 'SHIP TEST ✓';
				btn.style.background = '#29b6f6';
				btn.style.color      = '#1a1a2e';
			} else {
				btnOff();
			}
		});

		document.body.appendChild(btn);
	}
};
