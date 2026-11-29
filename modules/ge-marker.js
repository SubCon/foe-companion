// GE Attempts Alert — FoE Helper only.
//
// Two modes (set in companion options):
//   threshold   — alert when active GE has attempts >= threshold
//   in-progress — alert whenever GE is active and not yet complete;
//                 re-shows every hour after the icon is dismissed
//
// Visual effects when alert is active:
//   • amber glow/outline on the GE Results HUD button
//   • custom icon (exclamation-warning-red.svg) above the GE ship, drawn by
//     FHC.Markers (marker-coordinator.js); click it or the GE ship to dismiss

window.FHC = window.FHC || {};
window.FHC.GEMarker = {

	threshold:     1,
	_mode:         'threshold',
	_alertActive:  false,
	_dismissed:    false,
	_dismissTimer: null,
	_iconUrl:      '',
	_entityId:     null,
	OWNER:         'ge',

	patch(threshold, mode, devMode) {
		this.threshold = (typeof threshold === 'number' && threshold >= 1) ? threshold : 1;
		this._mode     = (mode === 'in-progress') ? 'in-progress' : 'threshold';
		this._iconUrl  = (document.documentElement.dataset.fhcExtUrl || '') + 'icons/exclamation-warning-red.svg';

		const style = document.createElement('style');
		style.textContent = `
			#gexStat-Btn.fhc-ge-alert {
				outline: 2px solid #e8a020;
				outline-offset: -2px;
				background: radial-gradient(ellipse at center, rgba(232,160,32,0.28) 0%, transparent 72%) !important;
			}
		`;
		document.head.appendChild(style);

		const orig = GExAttempts.refreshGUI;
		GExAttempts.refreshGUI = () => {
			orig();
			window.FHC.GEMarker._update();
		};

		this._update();
		if (devMode) this._addTestButton();
	},

	_findGEEntity() {
		return Object.values(MainParser.CityMapData || {})
			.find(e => String(e.cityentity_id || '').includes('GuildExpedition'));
	},

	_shouldAlert() {
		const { count, state } = GExAttempts;
		const running = state.active && state.GEprogress !== 159;
		return this._mode === 'in-progress'
			? running
			: running && count >= this.threshold;
	},

	_update() {
		const BM = window.FHC.GEMarker;
		const shouldAlert = BM._shouldAlert();

		const btn = document.getElementById('gexStat-Btn');
		if (btn) btn.classList.toggle('fhc-ge-alert', shouldAlert);

		if (shouldAlert && !BM._alertActive && !BM._dismissed) {
			const entity = BM._findGEEntity();
			if (entity) {
				BM._alertActive = true;
				BM._entityId    = entity.id;
				const dismiss = () => BM._dismiss();
				window.FHC.Markers.set(BM.OWNER, entity.id, {
					iconUrl:         BM._iconUrl,
					left:            '-37px',
					top:             '-220px',
					title:           'Guild Expedition — click to dismiss' +
					                 (BM._mode === 'in-progress' ? ' (re-appears in 1 hour)' : ''),
					badge:           GExAttempts.count,
					onIconClick:     dismiss,
					onBuildingClick: dismiss
				});
			}
		} else if (!shouldAlert && BM._alertActive) {
			BM._alertActive = false;
			BM._clearDismissTimer();
			BM._removeMarker();
		}

		// keep badge count current on every refresh (count can change while marker is visible)
		if (BM._alertActive && BM._entityId !== null) {
			window.FHC.Markers.update(BM.OWNER, BM._entityId, { badge: GExAttempts.count });
		}

		// reset dismissed state whenever the alert condition is not met,
		// so the icon fires again on the next GE session / next time threshold is crossed
		if (!shouldAlert) {
			BM._dismissed = false;
			BM._clearDismissTimer();
		}
	},

	_dismiss() {
		this._dismissed   = true;
		this._alertActive = false;
		this._removeMarker();
		if (this._mode === 'in-progress') this._startDismissTimer();
	},

	_removeMarker() {
		if (this._entityId !== null) window.FHC.Markers.remove(this.OWNER, this._entityId);
		this._entityId = null;
	},

	_startDismissTimer() {
		this._clearDismissTimer();
		this._dismissTimer = setTimeout(() => {
			this._dismissed    = false;
			this._dismissTimer = null;
			this._update();
		}, 60 * 60 * 1000); // 1 hour
	},

	_clearDismissTimer() {
		if (this._dismissTimer) {
			clearTimeout(this._dismissTimer);
			this._dismissTimer = null;
		}
	},

	// Floating dev button — remove once testing is done.
	_addTestButton() {
		const btn = document.createElement('div');
		btn.id = 'fhc-ge-test-btn';
		btn.textContent = 'GE TEST';
		Object.assign(btn.style, {
			position:     'fixed',
			bottom:       '12px',
			right:        '12px',
			zIndex:       '99999',
			background:   '#1a1a2e',
			color:        '#e8a020',
			border:       '1px solid #e8a020',
			padding:      '4px 10px',
			cursor:       'pointer',
			fontSize:     '11px',
			borderRadius: '4px',
			fontFamily:   'sans-serif',
			userSelect:   'none'
		});

		let testOn = false;
		btn.addEventListener('click', () => {
			testOn = !testOn;
			if (testOn) {
				GExAttempts.state.active     = true;
				GExAttempts.state.GEprogress = 1;
				GExAttempts.setCount(8);
				btn.textContent      = 'GE TEST ✓';
				btn.style.background = '#e8a020';
				btn.style.color      = '#1a1a2e';
			} else {
				GExAttempts.state.active = false;
				GExAttempts.setCount(0);
				btn.textContent      = 'GE TEST';
				btn.style.background = '#1a1a2e';
				btn.style.color      = '#e8a020';
			}
		});

		document.body.appendChild(btn);
	}
};
