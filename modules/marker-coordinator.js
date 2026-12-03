// Marker coordinator — FoE Helper only.
//
// Draws the companion's own map markers (ship alert, GE alert) in a separate
// overlay, independent of Helper's BuildingMarker list. Helper's markers and
// ours never touch each other: Helper's ✕ button or footprint clicks don't
// remove ours, and ours never replace Helper's.
//
// Helper's BuildingMarker is used read-only as a toolkit:
//   _ensureEngine()       capture the game engine (one-shot)
//   _resolveScene()       current iso scene (city view)
//   _resolveFootprint()   building ground tiles
//   _pointInQuad()        hit-test for building clicks
//
// A requestAnimationFrame loop keeps markers on their buildings while the map
// is panned/zoomed. It runs only while at least one marker exists.
//
// API (owner = module name, e.g. 'ship' or 'ge'):
//   FHC.Markers.set(owner, entityId, opts)   add or update a marker
//       opts: { iconUrl, left, top, title, badge, onIconClick(entityId), onBuildingClick(entityId) }
//   FHC.Markers.update(owner, entityId, { title, badge })
//   FHC.Markers.remove(owner, entityId)
//   FHC.Markers.has(owner, entityId)

window.FHC = window.FHC || {};
window.FHC.Markers = {

	_markers:      new Map(),   // 'owner:entityId' → { owner, entityId, opts, el, wrap, badgeEl }
	_overlay:      null,
	_loopActive:   false,
	_engineReady:  false,
	_pointerStart: null,


	set(owner, entityId, opts) {
		const key = owner + ':' + entityId;
		const existing = this._markers.get(key);
		if (existing) {
			existing.opts = Object.assign(existing.opts, opts);
			this.update(owner, entityId, opts);
			return;
		}
		if (typeof BuildingMarker === 'undefined') return;

		this._init();
		const rec = { owner, entityId, opts: Object.assign({}, opts) };
		this._buildElement(rec);
		this._markers.set(key, rec);
		this._start();
	},


	update(owner, entityId, { title, badge } = {}) {
		const rec = this._markers.get(owner + ':' + entityId);
		if (!rec) return;
		if (title !== undefined) rec.wrap.title = title;
		if (badge !== undefined && rec.badgeEl) rec.badgeEl.textContent = badge;
	},


	remove(owner, entityId) {
		const key = owner + ':' + entityId;
		const rec = this._markers.get(key);
		if (!rec) return;
		rec.el.remove();
		this._markers.delete(key);
	},


	has(owner, entityId) {
		return this._markers.has(owner + ':' + entityId);
	},


	// ── internals ──────────────────────────────────────────────

	_init() {
		if (this._overlay) return;

		const style = document.createElement('style');
		style.textContent = `
			#fhc-marker-overlay {
				position: fixed; left: 0; top: 0; width: 0; height: 0;
				z-index: 100;              /* same layer as Helper's overlay: above map, below HUD */
				pointer-events: none;
			}
			.fhc-marker { position: absolute; left: 0; top: 0; will-change: transform; }
			.fhc-marker.fhc-hidden { display: none; }
			.fhc-marker-icon {
				position: absolute;
				width: 73px; height: 73px;
				pointer-events: auto;
				cursor: pointer;
				animation: fhc-marker-bob 1.6s ease-in-out infinite;
			}
			.fhc-marker-icon img {
				width: 100%; height: 100%; display: block;
				filter: drop-shadow(0 4px 6px rgba(0,0,0,0.55));
			}
			.fhc-marker-icon:hover img { filter: drop-shadow(0 4px 6px rgba(0,0,0,0.55)) brightness(1.2); }
			.fhc-marker-badge {
				position: absolute;
				bottom: -8px; left: -16px;
				min-width: 36px; height: 36px;
				padding: 0 6px;
				background: #2da7cb; color: #fff;
				font: bold 22px sans-serif;
				border-radius: 18px;
				border: 3px solid rgba(255,255,255,0.9);
				box-shadow: 0 2px 6px rgba(0,0,0,0.5);
				display: flex; align-items: center; justify-content: center;
				pointer-events: none;
			}
			@keyframes fhc-marker-bob {
				0%, 100% { transform: translateY(0); }
				50%      { transform: translateY(-20px); }
			}
		`;
		document.head.appendChild(style);

		const overlay = document.createElement('div');
		overlay.id = 'fhc-marker-overlay';
		document.body.appendChild(overlay);
		this._overlay = overlay;

		// building clicks (same rule Helper uses: short click on the footprint)
		window.addEventListener('pointerdown', e => { this._pointerStart = { x: e.clientX, y: e.clientY }; }, true);
		window.addEventListener('pointerup',   e => this._onPointerUp(e), true);
	},


	_buildElement(rec) {
		const { iconUrl, left, top, title, badge } = rec.opts;

		const el = document.createElement('div');
		el.className = 'fhc-marker fhc-hidden';

		const wrap = document.createElement('div');
		wrap.className  = 'fhc-marker-icon';
		wrap.style.left = left || '-37px';
		wrap.style.top  = top  || '-110px';
		wrap.title      = title || '';

		const img = document.createElement('img');
		img.src = iconUrl;
		wrap.appendChild(img);

		if (badge !== undefined) {
			const b = document.createElement('span');
			b.className   = 'fhc-marker-badge';
			b.textContent = badge;
			wrap.appendChild(b);
			rec.badgeEl = b;
		}

		wrap.addEventListener('click', ev => {
			ev.stopPropagation();
			rec.opts.onIconClick?.(rec.entityId);
		});

		el.appendChild(wrap);
		this._overlay.appendChild(el);
		rec.el   = el;
		rec.wrap = wrap;
	},


	_start() {
		if (this._loopActive) return;
		if (this._engineReady) {
			this._loopActive = true;
			requestAnimationFrame(() => this._tick());
			return;
		}
		BuildingMarker._ensureEngine().then(ok => {
			if (!ok) { console.warn('[FHC.Markers] game engine could not be captured'); return; }
			this._engineReady = true;
			if (this._markers.size) this._start();
		});
	},


	// True only when the own city is on screen. ActiveMap alone is not enough:
	// opening the Content Map (CampaignMap) keeps ActiveMap 'main' and just sets
	// the CityView invisible, with the CampaignMap view on top of it.
	cityVisible() {
		const map = (typeof ActiveMap !== 'undefined') ? ActiveMap : 'main';
		if (map !== 'main') return false;
		const stage = BuildingMarker._app?.stage;
		if (!stage?.__children) return true;   // engine not captured yet → trust ActiveMap
		for (const child of stage.__children) {
			for (const view of (child?.gameContainer?.__children || [])) {
				if (view?._isoScene) return view.__visible !== false;
			}
		}
		return true;
	},


	_activeScene() {
		return this.cityVisible() ? BuildingMarker._resolveScene() : null;
	},


	_tick() {
		if (!this._markers.size) { this._loopActive = false; return; }

		const scene  = this._activeScene();
		const canvas = document.querySelector('#openfl-content canvas');
		const rect   = (scene && canvas) ? canvas.getBoundingClientRect() : null;

		for (const rec of this._markers.values()) {
			let visible = false;
			try {
				const fp = rect && BuildingMarker._resolveFootprint({ entityId: rec.entityId });
				if (fp) {
					const p = scene.isoToScreen(fp.x + fp.width / 2, fp.y + fp.length / 2);
					const x = rect.left + p.x;
					const y = rect.top  + p.y;
					if (x > rect.left - 60 && x < rect.right + 60 && y > rect.top - 60 && y < rect.bottom + 60) {
						const scale = Math.max(0.5, scene._zoomFactor || 1);
						rec.el.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
						visible = true;
					}
				}
			} catch (e) { /* one broken projection must not stop the loop */ }
			rec.el.classList.toggle('fhc-hidden', !visible);
		}

		requestAnimationFrame(() => this._tick());
	},


	_onPointerUp(event) {
		const start = this._pointerStart;
		this._pointerStart = null;
		if (!start || !this._markers.size || !this._engineReady) return;
		if (Math.abs(event.clientX - start.x) > 6 || Math.abs(event.clientY - start.y) > 6) return;   // map drag

		const canvas = document.querySelector('#openfl-content canvas');
		if (!canvas || event.target !== canvas) return;

		const scene = this._activeScene();
		if (!scene) return;

		const r  = canvas.getBoundingClientRect();
		const cx = event.clientX - r.left;
		const cy = event.clientY - r.top;

		for (const rec of [...this._markers.values()]) {
			const fp = BuildingMarker._resolveFootprint({ entityId: rec.entityId });
			if (!fp) continue;
			const corners = [
				scene.isoToScreen(fp.x,             fp.y),
				scene.isoToScreen(fp.x + fp.width,  fp.y),
				scene.isoToScreen(fp.x + fp.width,  fp.y + fp.length),
				scene.isoToScreen(fp.x,             fp.y + fp.length)
			];
			if (BuildingMarker._pointInQuad(cx, cy, corners)) {
				rec.opts.onBuildingClick?.(rec.entityId);
			}
		}
	}
};
