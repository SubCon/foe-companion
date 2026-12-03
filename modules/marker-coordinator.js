// Marker coordinator — the companion's own map markers. Works on FoE Hammer and FoE Helper.
//
// Draws icons in its own overlay, on top of the game canvas, using FHC.Engine
// (engine.js) to project positions. Independent of any host marker feature.
//
// Two kinds of target:
//   city: id = entityId (key of the city map data) — shown only while the own city is on screen
//   gbg:  id = provinceId (opts.map = 'gbg')        — shown only on the GBG map, at the sector flag
//
// A requestAnimationFrame loop keeps markers on their targets while the map
// is panned/zoomed. It runs only while at least one marker exists.
//
// API (owner = module name, e.g. 'ship', 'ge', 'collect'):
//   FHC.Markers.set(owner, id, opts)   add or update a marker
//       opts: { map: 'city'|'gbg', iconUrl, html, width, height, left, top, title, badge,
//               onIconClick(id), onBuildingClick(id) }
//       html: inline markup instead of iconUrl (e.g. an <svg>)
//       onBuildingClick: short click (<6 px drag) on the building footprint / the sector
//   FHC.Markers.update(owner, id, { title, badge })
//   FHC.Markers.remove(owner, id)
//   FHC.Markers.removeOwner(owner)
//   FHC.Markers.has(owner, id)
//   FHC.Markers.ids(owner)             → ids of that owner's markers
//   FHC.Markers.cityVisible()          → own city on screen

window.FHC = window.FHC || {};
window.FHC.Markers = {

	_markers:      new Map(),   // 'owner:id' → { owner, id, opts, el, wrap, badgeEl }
	_overlay:      null,
	_loopActive:   false,
	_pointerStart: null,


	set(owner, id, opts) {
		const key = owner + ':' + id;
		const existing = this._markers.get(key);
		if (existing) {
			existing.opts = Object.assign(existing.opts, opts);
			this.update(owner, id, opts);
			return;
		}

		this._init();
		const rec = { owner, id, opts: Object.assign({ map: 'city' }, opts) };
		this._buildElement(rec);
		this._markers.set(key, rec);
		this._start();
	},


	update(owner, id, { title, badge } = {}) {
		const rec = this._markers.get(owner + ':' + id);
		if (!rec) return;
		if (title !== undefined) rec.wrap.title = title;
		if (badge !== undefined && rec.badgeEl) rec.badgeEl.textContent = badge;
	},


	remove(owner, id) {
		const key = owner + ':' + id;
		const rec = this._markers.get(key);
		if (!rec) return;
		rec.el.remove();
		this._markers.delete(key);
	},


	removeOwner(owner) {
		for (const rec of [...this._markers.values()]) {
			if (rec.owner === owner) this.remove(owner, rec.id);
		}
	},


	has(owner, id) {
		return this._markers.has(owner + ':' + id);
	},


	ids(owner) {
		return [...this._markers.values()].filter(r => r.owner === owner).map(r => r.id);
	},


	cityVisible() {
		return FHC.Engine.cityVisible();
	},


	// ── internals ──────────────────────────────────────────────

	_init() {
		if (this._overlay) return;

		const style = document.createElement('style');
		style.textContent = `
			#fhc-marker-overlay {
				position: fixed; left: 0; top: 0; width: 0; height: 0;
				z-index: 100;              /* game canvas layer: above map, below host HUD (150) */
				pointer-events: none;
			}
			.fhc-marker { position: absolute; left: 0; top: 0; will-change: transform; }
			.fhc-marker.fhc-hidden { display: none; }
			.fhc-marker-icon {
				position: absolute;
				pointer-events: auto;
				cursor: pointer;
				animation: fhc-marker-bob 1.6s ease-in-out infinite;
			}
			.fhc-marker-icon > img, .fhc-marker-icon > svg {
				width: 100%; height: 100%; display: block;
				filter: drop-shadow(0 4px 6px rgba(0,0,0,0.55));
			}
			.fhc-marker-icon:hover > img, .fhc-marker-icon:hover > svg {
				filter: drop-shadow(0 4px 6px rgba(0,0,0,0.55)) brightness(1.2);
			}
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

		// target clicks: a short click (no map drag) on the canvas
		window.addEventListener('pointerdown', e => { this._pointerStart = { x: e.clientX, y: e.clientY }; }, true);
		window.addEventListener('pointerup',   e => this._onPointerUp(e), true);
	},


	_buildElement(rec) {
		const { iconUrl, html, width, height, left, top, title, badge } = rec.opts;

		const el = document.createElement('div');
		el.className = 'fhc-marker fhc-hidden';

		const wrap = document.createElement('div');
		wrap.className    = 'fhc-marker-icon';
		wrap.style.width  = (width  || 73) + 'px';
		wrap.style.height = (height || 73) + 'px';
		wrap.style.left   = left || '-37px';
		wrap.style.top    = top  || '-110px';
		wrap.title        = title || '';

		if (html) {
			wrap.innerHTML = html;
		} else {
			const img = document.createElement('img');
			img.src = iconUrl;
			wrap.appendChild(img);
		}

		if (badge !== undefined) {
			const b = document.createElement('span');
			b.className   = 'fhc-marker-badge';
			b.textContent = badge;
			wrap.appendChild(b);
			rec.badgeEl = b;
		}

		wrap.addEventListener('click', ev => {
			ev.stopPropagation();
			rec.opts.onIconClick?.(rec.id);
		});

		el.appendChild(wrap);
		this._overlay.appendChild(el);
		rec.el   = el;
		rec.wrap = wrap;
	},


	_start() {
		if (this._loopActive) return;
		FHC.Engine.ensure().then(ok => {
			if (!ok) { console.warn('[FHC.Markers] game engine could not be captured'); return; }
			if (this._loopActive || !this._markers.size) return;
			this._loopActive = true;
			requestAnimationFrame(() => this._tick());
		});
	},


	_tick() {
		if (!this._markers.size) { this._loopActive = false; return; }

		const E      = FHC.Engine;
		const scene  = E.cityScene();
		const gbg    = E.gbgView();
		const canvas = document.querySelector('#openfl-content canvas');
		const rect   = ((scene || gbg) && canvas) ? canvas.getBoundingClientRect() : null;

		for (const rec of this._markers.values()) {
			let pos = null;
			try {
				if (rect && rec.opts.map === 'gbg' && gbg) {
					const p = E.projectProvince(gbg, rec.id);
					if (p) pos = { x: p.x, y: p.y, scale: Math.min(1.2, Math.max(0.5, p.scale)) };
				} else if (rect && rec.opts.map !== 'gbg' && scene) {
					const fp = E.footprint(rec.id);
					if (fp) {
						const p = scene.isoToScreen(fp.x + fp.width / 2, fp.y + fp.length / 2);
						pos = { x: p.x, y: p.y, scale: Math.max(0.5, scene._zoomFactor || 1) };
					}
				}
			} catch (e) { /* one broken projection must not stop the loop */ }

			let visible = false;
			if (pos) {
				const x = rect.left + pos.x;
				const y = rect.top  + pos.y;
				if (x > rect.left - 60 && x < rect.right + 60 && y > rect.top - 60 && y < rect.bottom + 60) {
					rec.el.style.transform = `translate(${x}px, ${y}px) scale(${pos.scale})`;
					visible = true;
				}
			}
			rec.el.classList.toggle('fhc-hidden', !visible);
		}

		requestAnimationFrame(() => this._tick());
	},


	_onPointerUp(event) {
		const start = this._pointerStart;
		this._pointerStart = null;
		if (!start || !this._markers.size || !FHC.Engine.app) return;
		if (Math.abs(event.clientX - start.x) > 6 || Math.abs(event.clientY - start.y) > 6) return;   // map drag

		const canvas = document.querySelector('#openfl-content canvas');
		if (!canvas || event.target !== canvas) return;

		const E = FHC.Engine;

		// GBG: the game already knows which sector is under the cursor
		const hovered = E.hoveredProvince();
		if (hovered !== null) {
			for (const rec of [...this._markers.values()]) {
				if (rec.opts.map === 'gbg' && String(rec.id) === String(hovered)) rec.opts.onBuildingClick?.(rec.id);
			}
			return;
		}

		const scene = E.cityScene();
		if (!scene) return;

		const r  = canvas.getBoundingClientRect();
		const cx = event.clientX - r.left;
		const cy = event.clientY - r.top;

		for (const rec of [...this._markers.values()]) {
			if (rec.opts.map === 'gbg') continue;
			const fp = E.footprint(rec.id);
			if (!fp) continue;
			const corners = [
				scene.isoToScreen(fp.x,             fp.y),
				scene.isoToScreen(fp.x + fp.width,  fp.y),
				scene.isoToScreen(fp.x + fp.width,  fp.y + fp.length),
				scene.isoToScreen(fp.x,             fp.y + fp.length)
			];
			if (E.pointInQuad(cx, cy, corners)) rec.opts.onBuildingClick?.(rec.id);
		}
	}
};
