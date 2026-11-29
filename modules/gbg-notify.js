// GBG Sector Notify — Hammer and Helper.
//
// Adds Race / Important toggle pills above the GBG "Next Up" list and a ✉
// button per row. ✉ builds an alert text for that sector and types it into
// the open guild message thread.
//
// The thread's textarea is drawn on the game canvas. The game creates a hidden
// <input> for it only after a click inside the textarea, so sending is:
//   one synthetic click into the textarea → wait → set the input's value.
// The click position is cached as an offset from the window centre (the dialog
// is centred). Without a cache, the measured position is used. If the input
// doesn't appear, the text goes to the clipboard instead.

window.FHC = window.FHC || {};
window.FHC.GBGNotify = {

	// Textarea click target as offset from the window centre (px). Measured at
	// 2345×1312, 1867×1312, 2011×1032: textarea left = centre − 410,
	// top = centre + 224, size ≈ 635×65. Target: vertical middle, a bit left of
	// horizontal middle (the send button sits on the right).
	TEXTAREA_DX: -130,
	TEXTAREA_DY: 256,
	CACHE_KEY:   'fhc-gbg-click',
	INPUT_SEL:   '#openfl-content input[type=text]',

	_raceOn:      false,
	_importantOn: false,
	_s:           null,


	patch(s) {
		this._s = s;

		const GF = (typeof FH !== 'undefined')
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

		const orig = GF.BuildNextUpTab.bind(GF);
		GF.BuildNextUpTab = () => this._inject(orig());

		// Capture phase: runs before the row's own click handler.
		document.addEventListener('click', (e) => {
			const btn  = e.target.closest('.fhc-gbg-notify-btn');
			const pill = e.target.closest('.fhc-gbg-pill');
			if (!btn && !pill) return;
			e.stopPropagation();
			if (btn)  this._onNotify(btn, GF);
			if (pill) this._onPill(pill);
		}, true);
	},


	// ── Next Up list ───────────────────────────────────────────

	_esc(str) {
		return String(str).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
	},


	_inject(html) {
		const { race, important } = this._s;
		const pill = (label, type, on) => label
			? `<span class="fhc-gbg-pill${on ? ' active' : ''}" data-type="${type}">${this._esc(label)}</span>`
			: '';

		const toolbar = '<div class="fhc-gbg-toolbar">' +
			pill(race,      'race',      this._raceOn) +
			pill(important, 'important', this._importantOn) +
			'</div>';

		const result = html.join('')
			.replace('<div id="nextup">', '<div id="nextup">' + toolbar)
			.replace('</tr></thead>',    '<th></th></tr></thead>');

		// append a ✉ cell to every row that carries an id="alert-<provinceId>"
		const MARKER = 'id="alert-';
		let out = '';
		let pos = 0;
		while (true) {
			const aIdx  = result.indexOf(MARKER, pos);
			const trIdx = aIdx === -1 ? -1 : result.indexOf('</tr>', aIdx);
			if (trIdx === -1) { out += result.slice(pos); break; }

			const idStart = aIdx + MARKER.length;
			const provId  = result.slice(idStart, result.indexOf('"', idStart));
			out += result.slice(pos, trIdx) +
				`<td class="text-right"><button class="btn btn-slim fhc-gbg-notify-btn" data-id="${this._esc(provId)}" title="Post to guild thread"></button></td></tr>`;
			pos = trIdx + '</tr>'.length;
		}

		return [out];
	},


	_onPill(pill) {
		const type = pill.dataset.type;
		if (type === 'race')      this._raceOn      = !this._raceOn;
		if (type === 'important') this._importantOn = !this._importantOn;
		pill.classList.toggle('active');
	},


	_onNotify(btn, GF) {
		const id       = parseInt(btn.dataset.id, 10);
		const province = GF.MapData?.map?.provinces?.find(p => (p.id || 0) === id);
		if (!province) return;

		const remainingMs = province.lockedUntil ? province.lockedUntil * 1000 - Date.now() : 0;
		this._send(this._buildText(province.title || '', remainingMs), btn);
	},


	_buildText(title, remainingMs) {
		const { prefix, race, important, postfix, action } = this._s;
		const mins = Math.floor(Math.max(0, remainingMs) / 60000);

		const parts = [];
		if (prefix)                         parts.push(prefix);
		parts.push(title);
		if (mins > 0)                       parts.push(this._formatMins(mins));
		if (this._raceOn      && race)      parts.push(race);
		if (this._importantOn && important) parts.push(important);
		if (postfix)                        parts.push(postfix);
		if (mins === 0 && action)           parts.push(action);

		return parts.join(' ');
	},


	// 45 → "45min", 60 → "1h", 109 → "1h 49min"
	_formatMins(mins) {
		const h = Math.floor(mins / 60);
		const m = mins % 60;
		if (!h) return m + 'min';
		return m ? `${h}h ${m}min` : `${h}h`;
	},


	// ── sending ────────────────────────────────────────────────

	_send(text, btn) {
		if (typeof mouseActions === 'undefined') {
			this._fallback(text, btn, 'Copied to clipboard');
			return;
		}

		const { dx, dy } = this._loadOffset();
		mouseActions.randomClick([
			Math.round(window.innerWidth  / 2 + dx),
			Math.round(window.innerHeight / 2 + dy),
			'TopLeft'
		]);

		setTimeout(() => {
			const inp = document.querySelector(this.INPUT_SEL);
			if (!inp) {
				this._fallback(text, btn, 'Copied — open the guild thread and click inside its text box once');
				return;
			}
			this._saveOffset(inp);
			inp.value = text;
			inp.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));

			btn.style.opacity = '0.4';
			setTimeout(() => btn.style.opacity = '', 700);
		}, 150);
	},


	_loadOffset() {
		try {
			const c = JSON.parse(localStorage.getItem(this.CACHE_KEY) || 'null');
			if (c && typeof c.dx === 'number' && typeof c.dy === 'number') return c;
		} catch (_) {}
		return { dx: this.TEXTAREA_DX, dy: this.TEXTAREA_DY };
	},


	// Read the textarea's real position from the game's hidden input and cache it
	// as offset from the window centre. inp.style.top is the textarea's BOTTOM
	// edge, so −37 lands in its middle.
	_saveOffset(inp) {
		const c    = document.getElementById('openfl-content');
		const rect = c ? c.getBoundingClientRect() : { left: 0, top: 0 };
		const x = rect.left + (parseFloat(inp.style.left) || 0) + (parseFloat(inp.style.width) || 0) / 2;
		const y = rect.top  + (parseFloat(inp.style.top)  || 0) - 37;
		try {
			localStorage.setItem(this.CACHE_KEY, JSON.stringify({
				dx: x - window.innerWidth  / 2,
				dy: y - window.innerHeight / 2
			}));
		} catch (_) {}
	},


	_fallback(text, btn, title) {
		navigator.clipboard.writeText(text).catch(() => {});
		const origTitle = btn.title;
		btn.title = title;
		setTimeout(() => btn.title = origTitle, 3000);
	}
};
