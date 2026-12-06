/*!
 * Lighthouse image check: page UI. MIT licence, Mobile Geeks (mobilegeeks.pk).
 * Everything runs in the browser. Images are never uploaded.
 *
 * Markup: <div class="mgic-root" data-plugin-url="/image-optimizer/"></div>
 */
(function () {
	'use strict';
	var C = window.MGIC;
	var FIX_BPP = 0.14; // aim under Lighthouse's 0.167 with some room, like Mobile Geeks Image Optimizer
	var MAX_FILES = 20;

	function el(tag, attrs, kids) {
		var n = document.createElement(tag);
		if (attrs) for (var k in attrs) {
			if (k === 'text') n.textContent = attrs[k];
			else if (k === 'class') n.className = attrs[k];
			else n.setAttribute(k, attrs[k]);
		}
		(kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
		return n;
	}

	function canEncode(type) {
		return new Promise(function (res) {
			var c = document.createElement('canvas'); c.width = c.height = 2;
			if (!c.toBlob) return res(false);
			c.toBlob(function (b) { res(!!b && b.type === type); }, type, 0.8);
		});
	}

	function loadImage(file) {
		return new Promise(function (res, rej) {
			var url = URL.createObjectURL(file);
			var img = new Image();
			img.onload = function () { res({ img: img, url: url }); };
			img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('not an image this browser can open')); };
			img.src = url;
		});
	}

	function encoder(img, width, type) {
		var h = Math.round(img.naturalHeight * width / img.naturalWidth);
		var c = document.createElement('canvas'); c.width = width; c.height = h;
		var ctx = c.getContext('2d');
		ctx.imageSmoothingQuality = 'high';
		ctx.drawImage(img, 0, 0, width, h);
		return {
			width: width, height: h,
			encode: function (q) { return new Promise(function (res, rej) { c.toBlob(function (b) { b ? res(b) : rej(new Error('encode failed')); }, type, q); }); }
		};
	}

	function issueText(i) {
		switch (i.kind) {
			case 'format': return 'Use WebP or AVIF: Lighthouse estimates ' + C.kb(i.savings) + ' can be saved.';
			case 'compression': return 'Compress more: Lighthouse estimates ' + C.kb(i.savings) + ' can be saved.';
			case 'size': return 'Larger than needed for where it is shown: ' + C.kb(i.savings) + ' wasted.';
			case 'video': return 'Animated GIF over 100 KB: Lighthouse suggests a video instead.';
		}
		return '';
	}

	function init(root) {
		if (root.getAttribute('data-mgic-ready')) return;
		root.setAttribute('data-mgic-ready', '1');
		var pluginUrl = root.getAttribute('data-plugin-url') || '';
		var support = { webp: false, avif: false };
		var items = [];

		var input = el('input', { type: 'file', accept: 'image/*', multiple: '', class: 'mgic-file', id: 'mgic-file' });
		var drop = el('label', { class: 'mgic-drop', for: 'mgic-file' }, [
			el('strong', { text: 'Choose images or drop them here' }),
			el('span', { text: 'JPEG, PNG, WebP, AVIF or GIF · up to ' + MAX_FILES + ' at a time · they stay on your device' })
		]);
		var shown = el('input', { type: 'number', min: '0', step: '1', inputmode: 'numeric', class: 'mgic-num', id: 'mgic-shown', placeholder: 'optional' });
		var device = el('select', { class: 'mgic-sel', id: 'mgic-dev' }, [
			el('option', { value: '1.75', text: 'Phone (PageSpeed mobile, 1.75× screen)' }),
			el('option', { value: '1', text: 'Desktop (1× screen)' })
		]);
		var resp = el('input', { type: 'checkbox', id: 'mgic-resp' });
		var opts = el('div', { class: 'mgic-opts' }, [
			el('label', { for: 'mgic-shown' }, ['Width the image is shown at on your page (CSS pixels) ', shown]),
			el('label', { for: 'mgic-dev' }, ['Test as ', device]),
			el('label', { class: 'mgic-chk', for: 'mgic-resp' }, [resp, ' The image tag has srcset or is inside <picture>'])
		]);
		var list = el('div', { class: 'mgic-list', 'aria-live': 'polite' });
		var note = el('p', { class: 'mgic-note' });
		root.appendChild(el('div', { class: 'mgic-box' }, [input, drop, opts, note, list]));

		Promise.all([canEncode('image/webp'), canEncode('image/avif')]).then(function (r) {
			support.webp = r[0]; support.avif = r[1];
			note.textContent = 'This browser can make: ' + (r[0] ? 'WebP' : '') + (r[0] && r[1] ? ' and ' : '') + (r[1] ? 'AVIF' : '') + (!r[0] && !r[1] ? 'no WebP or AVIF (checking still works)' : '') + '.';
		});

		function settings() {
			return { shownWidth: parseInt(shown.value, 10) || 0, dpr: parseFloat(device.value) || 1, responsive: resp.checked };
		}

		function add(files) {
			Array.prototype.slice.call(files, 0, MAX_FILES).forEach(function (file) {
				var card = el('div', { class: 'mgic-card' }, [el('p', { text: 'Reading ' + file.name + '…' })]);
				list.insertBefore(card, list.firstChild);
				loadImage(file).then(function (o) {
					var item = { file: file, img: o.img, url: o.url, card: card };
					items.push(item);
					render(item);
				}, function (e) {
					card.textContent = file.name + ': ' + e.message + '.';
				});
			});
		}

		function render(item) {
			var s = settings();
			var f = item.file, w = item.img.naturalWidth, h = item.img.naturalHeight;
			var r = C.check({ bytes: f.size, width: w, height: h, type: f.type, shownWidth: s.shownWidth, dpr: s.dpr, responsive: s.responsive });
			var card = item.card;
			card.textContent = '';
			card.className = 'mgic-card ' + (r.skipped ? '' : r.flagged ? 'mgic-bad' : 'mgic-ok');
			var verdict = r.skipped ? 'Not checked (SVG)' : r.flagged ? 'Lighthouse would flag this image' : 'Passes Lighthouse image delivery';
			var facts = el('ul', { class: 'mgic-facts' }, [
				el('li', { text: w + ' × ' + h + ' px · ' + C.kb(f.size) + ' · ' + (f.type || 'unknown type') }),
				el('li', { text: r.bpp.toFixed(3) + ' bytes per pixel (limit 0.167)' }),
				el('li', { text: 'Largest size that passes at this resolution: ' + C.kb(C.maxPassingBytes(w, h)) })
			]);
			var issues = el('ul', { class: 'mgic-issues' }, r.issues.map(function (i) { return el('li', { text: issueText(i) }); }));
			var out = el('div', { class: 'mgic-out' });
			var kids = [
				el('img', { src: item.url, alt: '', class: 'mgic-thumb', loading: 'lazy', width: '96', height: String(Math.round(96 * h / w)) }),
				el('div', { class: 'mgic-body' }, [el('p', { class: 'mgic-name', text: f.name }), el('p', { class: 'mgic-verdict', text: verdict }), facts, issues, out])
			];
			kids.forEach(function (k) { card.appendChild(k); });
			if (!r.skipped && f.type !== 'image/gif' && (support.webp || support.avif)) {
				var btn = el('button', { type: 'button', class: 'mgic-btn', text: r.flagged ? 'Fix it: make a smaller copy' : 'Make a WebP/AVIF copy anyway' });
				btn.addEventListener('click', function () { fix(item, out, btn); });
				out.appendChild(btn);
			}
		}

		function fix(item, out, btn) {
			btn.disabled = true; btn.textContent = 'Working…';
			var s = settings();
			var width = C.neededWidth(item.img.naturalWidth, s.shownWidth, s.dpr);
			var types = [];
			if (support.avif) types.push(['image/avif', 'avif']);
			if (support.webp) types.push(['image/webp', 'webp']);
			var base = item.file.name.replace(/\.[a-z0-9]+$/i, '');
			var chain = Promise.resolve();
			types.forEach(function (t) {
				chain = chain.then(function () {
					var e = encoder(item.img, width, t[0]);
					var target = Math.floor(e.width * e.height * FIX_BPP);
					return C.searchQuality(e.encode, target, { floor: 0.4, start: 0.9 }).then(function (res) {
						var blob = res.result;
						var r = C.check({ bytes: blob.size, width: e.width, height: e.height, type: t[0], shownWidth: s.shownWidth, dpr: s.dpr, responsive: s.responsive });
						var url = URL.createObjectURL(blob);
						var pct = Math.round((1 - blob.size / item.file.size) * 100);
						out.appendChild(el('p', { class: 'mgic-res ' + (r.flagged ? 'mgic-bad' : 'mgic-ok') }, [
							el('strong', { text: t[1].toUpperCase() + ': ' }),
							e.width + ' × ' + e.height + ' px, ' + C.kb(blob.size) + (pct > 0 ? ' (' + pct + '% smaller)' : '') + ', quality ' + Math.round(res.quality * 100) + ' · ' + (r.flagged ? 'still flagged: try a smaller width' : 'passes') + ' · ',
							el('a', { href: url, download: base + (width < item.img.naturalWidth ? '-' + width : '') + '.' + t[1], text: 'Download' })
						]));
					});
				});
			});
			chain.then(function () { btn.remove(); }, function (e) { btn.disabled = false; btn.textContent = 'Try again'; out.appendChild(el('p', { text: 'Could not convert: ' + e.message })); });
		}

		input.addEventListener('change', function () { add(input.files); input.value = ''; });
		['dragover', 'dragenter'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('mgic-over'); }); });
		['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('mgic-over'); }); });
		drop.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files) add(e.dataTransfer.files); });
		[shown, device, resp].forEach(function (c) { c.addEventListener('change', function () { items.forEach(render); }); });

		if (pluginUrl) {
			root.appendChild(el('p', { class: 'mgic-plug' }, ['Using WordPress? ', el('a', { href: pluginUrl, text: 'Mobile Geeks Image Optimizer' }), ' does this automatically for every image, for free.']));
		}
	}

	function boot() { Array.prototype.forEach.call(document.querySelectorAll('.mgic-root'), init); }
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
	window.MGIC_UI = { init: init };
})();
