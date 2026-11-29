window.FHC = window.FHC || {};
window.FHC.GBGNotify = {

	_raceOn:      false,
	_importantOn: false,
	_s:           null,
	_savedInpX:   0,
	_savedInpY:   0,

	// Guild-thread textarea click target, as offset from the WINDOW CENTRE (px).
	// The dialog is centred: measured at 2345×1312, 1867×1312, 2011×1032 →
	// textarea left = centre − 410, top = centre + 224, size ≈ 635×65.
	// Target: vertical middle, a bit left of horizontal middle (send button sits on the right).
	TEXTAREA_DX: -130,
	TEXTAREA_DY: 256,

	// Click position (page coords) derived from the game's hidden input.
	// inp.style.top is the textarea's BOTTOM edge → −37 lands in its middle.
	_clickPosFromInp(inp) {
		const c    = document.getElementById('openfl-content');
		const rect = c ? c.getBoundingClientRect() : { left: 0, top: 0 };
		const left = parseFloat(inp.style.left)  || 0;
		const top  = parseFloat(inp.style.top)   || 0;
		const w    = parseFloat(inp.style.width) || 0;
		return { x: left + w / 2 + rect.left, y: top - 37 + rect.top };
	},

	// Remember a good click position; cached as offset from the window centre
	// so it stays valid after the window is resized.
	_saveClickPos(x, y) {
		this._savedInpX = x;
		this._savedInpY = y;
		try {
			localStorage.setItem('fhc-gbg-click', JSON.stringify({
				dx: x - window.innerWidth  / 2,
				dy: y - window.innerHeight / 2
			}));
		} catch (_) {}
	},

	patch(s) {
		this._s = s;

		const isHammer = typeof FH !== 'undefined';
		const GF = isHammer
			? (typeof GuildFights  !== 'undefined' ? GuildFights  : null)
			: (typeof Guild_fights !== 'undefined' ? Guild_fights : null);
		if (!GF || typeof GF.BuildNextUpTab !== 'function') return;

		const style = document.createElement('style');
		style.textContent = `
			.fhc-gbg-toolbar {
				padding: 5px 10px 3px;
				display: flex;
				gap: 5px;
				align-items: center;
			}
			.fhc-gbg-pill {
				padding: 2px 10px;
				border-radius: 10px;
				background: #2a2a3e;
				color: #aaa;
				font-size: 11px;
				cursor: pointer;
				user-select: none;
				border: 1px solid #555;
				line-height: 1.6;
				transition: background 0.15s, color 0.15s;
			}
			.fhc-gbg-pill.active {
				background: #e8a020;
				color: #1a1a2e;
				border-color: #e8a020;
			}
			.fhc-gbg-notify-btn::after { content: '✉'; }
		`;
		document.head.appendChild(style);

		const self = this;
		const orig = GF.BuildNextUpTab.bind(GF);
		GF.BuildNextUpTab = function() {
			return self._inject(orig());
		};

		// Fires BEFORE blur can reset the game input: capture the textarea position
		// from the hidden input while it still exists.
		document.addEventListener('mousedown', (e) => {
			if (!e.target.closest('.fhc-gbg-notify-btn')) return;
			const inp = document.querySelector('#openfl-content input[type=text]');
			if (!inp) {
				self._savedInpX = 0;
				self._savedInpY = 0;
				console.log('[GBGNotify] mousedown — inp not in DOM yet → will probe');
				return;
			}
			const p = self._clickPosFromInp(inp);
			self._saveClickPos(p.x, p.y);
			console.log('[GBGNotify] mousedown CAPTURE', {
				inpCSS:   { l: inp.style.left, t: inp.style.top, w: inp.style.width },
				clickX:   p.x,
				clickY:   p.y,
				inpValue: JSON.stringify(inp.value),
				activeEl: document.activeElement?.tagName
			});
		}, true);

		// Capture phase: intercepts before the native tr-click handler (bubble) fires.
		document.addEventListener('click', (e) => {
			const btn  = e.target.closest('.fhc-gbg-notify-btn');
			const pill = e.target.closest('.fhc-gbg-pill');
			if (!btn && !pill) return;
			e.stopPropagation();
			if (btn)  self._onNotify(btn, GF);
			if (pill) self._onPill(pill);
		}, true);
	},

	_inject(html) {
		const { race, important } = this._s;

		const toolbar =
			'<div class="fhc-gbg-toolbar">' +
			(race      ? `<span class="fhc-gbg-pill${this._raceOn      ? ' active' : ''}" data-type="race">${race}</span>`           : '') +
			(important ? `<span class="fhc-gbg-pill${this._importantOn ? ' active' : ''}" data-type="important">${important}</span>` : '') +
			'</div>';

		let result = html.join('')
			.replace('<div id="nextup">', '<div id="nextup">' + toolbar)
			.replace('</tr></thead>',    '<th></th></tr></thead>');

		let out = '';
		let pos = 0;
		const MARKER = 'id="alert-';

		while (pos < result.length) {
			const aIdx = result.indexOf(MARKER, pos);
			if (aIdx === -1) { out += result.slice(pos); break; }

			const idEnd  = result.indexOf('"', aIdx + MARKER.length);
			const provId = result.slice(aIdx + MARKER.length, idEnd);

			const trIdx = result.indexOf('</tr>', aIdx);
			if (trIdx === -1) { out += result.slice(pos); break; }

			const notifyTd = `<td class="text-right"><button class="btn btn-slim fhc-gbg-notify-btn" data-id="${provId}" title="Post to guild thread"></button></td>`;
			out += result.slice(pos, trIdx) + notifyTd + '</tr>';
			pos  = trIdx + '</tr>'.length;
		}

		return [out];
	},

	_onNotify(btn, GF) {
		const id       = parseInt(btn.dataset.id, 10);
		const province = GF.MapData?.map?.provinces?.find(p => (p.id || 0) === id);
		if (!province) return;

		const remainingMs = province.lockedUntil
			? (province.lockedUntil * 1000 - Date.now())
			: 0;

		this._send(this._buildText(province.title || '', remainingMs), btn);
	},

	_onPill(pill) {
		const type = pill.dataset.type;
		if (type === 'race')      this._raceOn      = !this._raceOn;
		if (type === 'important') this._importantOn = !this._importantOn;
		pill.classList.toggle('active');
	},

	_buildText(title, remainingMs) {
		const { prefix, race, important, postfix, action } = this._s;
		const mins = Math.floor(Math.max(0, remainingMs) / 60000);

		const parts = [];
		if (prefix)                         parts.push(prefix);
		parts.push(title);
		if (mins > 0)                       parts.push(mins + 'min');
		if (this._raceOn      && race)      parts.push(race);
		if (this._importantOn && important) parts.push(important);
		if (postfix)                        parts.push(postfix);
		if (mins === 0 && action)           parts.push(action);

		return parts.join(' ');
	},

	// Probe a list of canvas coordinates one-by-one until the game creates the hidden inp element
	// (which only happens when a click lands inside the guild thread textarea).
	// Once found: read the real position from inp.style, cache it, and inject.
	_probe(probes, text, btn) {
		if (!probes.length) {
			this._fallback(text, btn, 'could not activate guild thread — open it and click inside the text area once');
			return;
		}
		const [cx, cy] = probes[0];
		const rest     = probes.slice(1);
		const self     = this;

		console.log('[GBGNotify] probe: clicking at', Math.round(cx), Math.round(cy), '(', rest.length, 'left)');
		mouseActions.randomClick([Math.round(cx), Math.round(cy), 'TopLeft']);

		setTimeout(() => {
			const inp = document.querySelector('#openfl-content input[type=text]');
			if (!inp) { self._probe(rest, text, btn); return; }

			// Hit! Derive the real click position from the game's input and cache it.
			const p = self._clickPosFromInp(inp);
			self._saveClickPos(p.x, p.y);
			console.log('[GBGNotify] probe: found inp at click', Math.round(cx), Math.round(cy), '| real pos:', p.x, p.y, '→ injecting');

			// Textarea is already active (the probe click was Phase1), go straight to Phase2.
			inp.value = text;
			inp.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
			console.log('[GBGNotify] probe: inp.value after event:', JSON.stringify(inp.value));

			btn.style.opacity = '0.4';
			setTimeout(() => btn.style.opacity = '', 700);
		}, 150);
	},

	// Runs Phase1 (activate) → Phase2 (set+render) → Phase3 (confirm) on a known inp element.
	_doInject(inp, cx, cy, text, btn) {
		console.log('[GBGNotify] Phase1 — activate at', cx, cy, '| inp.value:', JSON.stringify(inp.value));
		mouseActions.randomClick([cx, cy, 'TopLeft']);
		console.log('[GBGNotify] Phase1 done — inp.value:', JSON.stringify(inp.value));

		setTimeout(() => {
			console.log('[GBGNotify] Phase2 (100ms) — before set, inp.value:', JSON.stringify(inp.value));
			inp.value = text;
			inp.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
			// Game's input handler processes inp.value and clears it — if "" here, game rendered it.
			console.log('[GBGNotify] Phase2 done — inp.value after event:', JSON.stringify(inp.value),
			            '(empty = game read + rendered it ✓)');

			setTimeout(() => {
				console.log('[GBGNotify] Phase3 — click, inp.value:', JSON.stringify(inp.value));
				mouseActions.randomClick([cx, cy, 'TopLeft']);
				console.log('[GBGNotify] Phase3 done — inp.value:', JSON.stringify(inp.value));
				setTimeout(() => console.log('[GBGNotify] +50ms — inp.value:', JSON.stringify(inp.value)), 50);
			}, 20);
		}, 100);

		btn.style.opacity = '0.4';
		setTimeout(() => btn.style.opacity = '', 700);
	},

	_send(text, btn) {
		const inp    = document.querySelector('#openfl-content input[type=text]');
		const savedX = this._savedInpX;
		const savedY = this._savedInpY;

		console.log('[GBGNotify] ── SEND ──', {
			text, savedX, savedY,
			hasInp:   !!inp,
			inpPos:   inp ? { l: inp.style.left, t: inp.style.top } : null,
			inpValue: inp ? JSON.stringify(inp.value) : 'N/A',
			hasMouse: typeof mouseActions !== 'undefined'
		});

		if (typeof mouseActions === 'undefined') {
			this._fallback(text, btn, 'mouseActions not available');
			return;
		}

		// Happy path: inp exists and we have a captured click position.
		if (inp && (savedX > 0 || savedY > 0)) {
			this._doInject(inp, savedX, savedY, text, btn);
			return;
		}

		// inp not in DOM yet — one click into the textarea so the game creates it.
		// Cached position from an earlier success if there is one (offset from window
		// centre), otherwise the measured textarea target. A miss → clipboard fallback.
		let dx = this.TEXTAREA_DX;
		let dy = this.TEXTAREA_DY;
		let src = 'measured target';
		try {
			const c = JSON.parse(localStorage.getItem('fhc-gbg-click') || 'null');
			if (c && typeof c.dx === 'number') {   // old {x,y,h} format is ignored
				dx = c.dx; dy = c.dy; src = 'cached pos';
			}
		} catch (_) {}

		const x = window.innerWidth  / 2 + dx;
		const y = window.innerHeight / 2 + dy;
		console.log('[GBGNotify] send: activating textarea via', src, Math.round(x), Math.round(y));
		this._probe([[x, y]], text, btn);
	},

	_fallback(text, btn, reason) {
		console.log('[GBGNotify] FALLBACK clipboard —', reason);
		navigator.clipboard.writeText(text).catch(() => {});
		const origTitle = btn.title;
		btn.title = reason.includes('click inside') ? 'Copied — click inside guild thread first' : 'Copied to clipboard';
		setTimeout(() => btn.title = origTitle, 3000);
	}
};
