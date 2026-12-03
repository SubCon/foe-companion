// Host + game-engine layer, shared by all map features. Works on FoE Hammer and FoE Helper.
//
// FHC.Host   — one place for the names that differ between the two hosts
//              (proxy, city data, active map, game time, building size).
// FHC.Engine — read-only access to the game's own renderer:
//   ensure()               capture the Lime application (one-shot rAF trap)
//   cityScene()            iso scene of the own city, or null
//   cityVisible()          own city really on screen (see note below)
//   gbgView()              Guild Battlegrounds map view, or null
//   footprint(entityId)    building ground tiles {x, y, width, length}
//   projectProvince(view, provinceId)   sector flag → canvas position + scale
//   hoveredProvince()      sector under the cursor (the game hit-tests it)
//   pointInQuad(px, py, corners)
//
// The capture technique (V8 call sites from inside requestAnimationFrame) and
// the Haxe field paths follow FoE Helper's building-marker module.

window.FHC = window.FHC || {};

window.FHC.Host = {

	get isHammer() { return typeof FH !== 'undefined'; },

	_proxy() { return this.isHammer ? FH.proxy : FoEproxy; },

	// XHR response handler; method optional (all methods of the service)
	onXhr(service, method, cb) {
		if (cb === undefined) this._proxy().addHandler(service, method);
		else                  this._proxy().addHandler(service, method, cb);
	},

	// WebSocket handler; method optional
	onWs(service, method, cb) {
		if (cb === undefined) this._proxy().addWsHandler(service, method);
		else                  this._proxy().addWsHandler(service, method, cb);
	},

	// host's own events: 'ActiveMapUpdated', 'CityMapUpdated', ...
	onEvent(name, cb) {
		if (this.isHammer) FH.proxy.addCustomHandler(name, cb);
		else               FoEproxy.addFoeHelperHandler(name, cb);
	},

	cityMap() {
		return (this.isHammer ? FH.Main?.CityMapData : MainParser?.CityMapData) || {};
	},

	// 'main', 'gex', 'gg', 'era_outpost', ... (Content Map does NOT change it)
	activeMap() {
		if (this.isHammer) return FH.ActiveMap || 'main';
		return (typeof ActiveMap !== 'undefined') ? ActiveMap : 'main';
	},

	// server time in seconds
	now() {
		const gt = this.isHammer ? FH.GameTime : (typeof GameTime !== 'undefined' ? GameTime : null);
		return gt ? gt.get() : Math.floor(Date.now() / 1000);
	},

	buildingSize(entity) {
		if (typeof CityMap !== 'undefined' && CityMap.GetBuildingSize) {
			const s = CityMap.GetBuildingSize(entity);
			return { width: s.xsize || 1, length: s.ysize || 1 };
		}
		return { width: 1, length: 1 };
	}
};


window.FHC.Engine = {

	app:      null,
	_promise: null,
	_failed:  false,

	ensure() {
		if (this.app)      return Promise.resolve(true);
		// Helper may already have captured it: reuse, no second trap needed
		if (typeof BuildingMarker !== 'undefined' && BuildingMarker._app) {
			this.app = BuildingMarker._app;
			return Promise.resolve(true);
		}
		if (this._failed)  return Promise.resolve(false);
		if (this._promise) return this._promise;

		this._promise = new Promise(resolve => {
			const origRAF = window.requestAnimationFrame;
			let tries = 0, done = false;

			// Restore rAF only if nobody wrapped it after us (Helper's BuildingMarker
			// uses the same trap). Otherwise our wrapper stays as a pass-through,
			// so the other trap is never cut off.
			const finish = ok => {
				done = true;
				if (window.requestAnimationFrame === trap) window.requestAnimationFrame = origRAF;
				this._promise = null;
				this._failed  = !ok;
				resolve(ok);
			};

			// The game calls rAF from its Lime application object. Reading the
			// call stack inside that call gives us the application ('this').
			const trap = function (callback) {
				if (!done && !window.FHC.Engine.app) {
					const prev = Error.prepareStackTrace;
					let sites = null;
					try {
						Error.prepareStackTrace = (e, s) => s;
						sites = new Error().stack;
					} finally {
						Error.prepareStackTrace = prev;
					}

					if (!Array.isArray(sites)) {
						finish(false);   // not V8
					} else {
						for (const site of sites) {
							let self = null;
							try { self = site.getThis(); } catch (e) { /* strict frame */ }
							if (self && self.stage && self.renderer && self.window) {
								window.FHC.Engine.app = self;
								break;
							}
						}
						if (window.FHC.Engine.app || ++tries >= 600) finish(!!window.FHC.Engine.app);
					}
				}
				return origRAF.call(window, callback);
			};
			window.requestAnimationFrame = trap;

			// Helper's trap, if it finishes first, may unhook ours: take its capture then
			const poll = setInterval(() => {
				if (done) { clearInterval(poll); return; }
				if (typeof BuildingMarker !== 'undefined' && BuildingMarker._app) {
					clearInterval(poll);
					this.app = BuildingMarker._app;
					finish(true);
				}
			}, 250);
		});
		return this._promise;
	},

	// the view that holds the city's iso scene
	_cityView() {
		for (const child of (this.app?.stage?.__children || [])) {
			for (const view of (child?.gameContainer?.__children || [])) {
				if (view?._isoScene) return view;
			}
		}
		return null;
	},

	// Own city on screen. activeMap() alone is not enough: the Content Map
	// (CampaignMap) keeps it 'main' and only sets the CityView invisible.
	cityVisible() {
		if (FHC.Host.activeMap() !== 'main') return false;
		if (!this.app) return true;   // not captured yet → trust activeMap
		const view = this._cityView();
		return !view || view.__visible !== false;
	},

	cityScene() {
		if (!this.cityVisible()) return null;
		const scene = this._cityView()?._isoScene;
		return (scene && typeof scene.isoToScreen === 'function' && scene._camera) ? scene : null;
	},

	footprint(entityId) {
		const e = FHC.Host.cityMap()[entityId];
		if (!e) return null;
		const s = FHC.Host.buildingSize(e);
		// the game omits zero coordinates
		return { x: e.x || 0, y: e.y || 0, width: s.width, length: s.length };
	},

	gbgView() {
		if (FHC.Host.activeMap() !== 'gg') return null;
		for (const child of (this.app?.stage?.__children || [])) {
			const views = child?._starling?.mRoot?.mChildren?.__array;
			for (const view of (views || [])) {
				if (view?._provinceViewControllers && view._provinceContainer) return view;
			}
		}
		return null;
	},

	// walk the Starling parent chain: each level carries the map's pan and zoom
	projectProvince(view, provinceId) {
		const data = view._provinceViewControllers?.h?.[provinceId]?._provinceViewData;
		if (!data || data.flagX === undefined) return null;
		let x = data.flagX, y = data.flagY, scale = 1;
		for (let node = view._provinceContainer; node; node = node.mParent) {
			x = x * node.mScaleX + node.mX;
			y = y * node.mScaleY + node.mY;
			scale *= node.mScaleX;
		}
		return { x, y, scale };
	},

	hoveredProvince() {
		const id = this.gbgView()?._hoveredProvinceId;
		return (id === null || id === undefined || id < 0) ? null : id;
	},

	pointInQuad(px, py, c) {
		let sign = 0;
		for (let i = 0; i < 4; i++) {
			const a = c[i], b = c[(i + 1) % 4];
			const cross = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
			if (cross !== 0) {
				if (sign === 0) sign = Math.sign(cross);
				else if (Math.sign(cross) !== sign) return false;
			}
		}
		return true;
	}
};
