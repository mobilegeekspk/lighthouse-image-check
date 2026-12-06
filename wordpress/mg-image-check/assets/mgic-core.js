/*!
 * Lighthouse image check: core rules. MIT licence, Mobile Geeks (mobilegeeks.pk).
 *
 * Mirrors Chrome DevTools' "Improve image delivery" insight
 * (devtools-frontend front_end/models/trace/insights/ImageDelivery.ts, read 6 Dec 2026):
 * - TARGET_BYTES_PER_PIXEL_AVIF = 2 * 1 / 12
 * - an optimization counts only when its byteSavings > 4096
 * - "larger than needed": wasted = 1 - displayPixels / filePixels, byteSavings = wasted * bytes;
 *   with srcset or <picture> it counts only above 12288 bytes
 * - WebP/AVIF over budget get "adjust compression", other formats "use a modern format"
 */
(function (root, factory) {
	if (typeof module === 'object' && module.exports) {
		module.exports = factory();
	} else {
		root.MGIC = factory();
	}
})(typeof self !== 'undefined' ? self : this, function () {
	'use strict';

	var TARGET_BPP = 2 * 1 / 12;
	var THRESHOLD = 4096;
	var THRESHOLD_RESPONSIVE = 12288;
	var GIF_VIDEO = 100 * 1024;
	var MODERN = { 'image/webp': 1, 'image/avif': 1 };

	/**
	 * @param {{bytes:number,width:number,height:number,type:string,shownWidth?:number,shownHeight?:number,dpr?:number,responsive?:boolean}} img
	 * @returns {{budget:number,bpp:number,flagged:boolean,issues:Array<{kind:string,savings:number}>,savings:number}}
	 */
	function check(img) {
		var pixels = img.width * img.height;
		var bytes = img.bytes;
		var issues = [];
		var budget = Math.round(pixels * TARGET_BPP);
		var bpp = pixels ? bytes / pixels : 0;
		var type = String(img.type || '').toLowerCase();

		if (type === 'image/svg+xml' || !pixels) {
			return { budget: budget, bpp: bpp, flagged: false, issues: issues, savings: 0, skipped: true };
		}
		if (type === 'image/gif' && bytes > GIF_VIDEO) {
			issues.push({ kind: 'video', savings: bytes }); // Lighthouse suggests a video; the real saving depends on the clip
		} else if (bpp > TARGET_BPP) {
			issues.push({ kind: MODERN[type] ? 'compression' : 'format', savings: bytes - budget });
		}

		if (img.shownWidth > 0) {
			var dpr = img.dpr > 0 ? img.dpr : 1;
			var shownH = img.shownHeight > 0 ? img.shownHeight : img.shownWidth * img.height / img.width;
			var display = img.shownWidth * dpr * shownH * dpr;
			var wasted = 1 - display / pixels;
			if (wasted > 0) {
				var s = Math.round(wasted * bytes);
				if (!img.responsive || s > THRESHOLD_RESPONSIVE) {
					issues.push({ kind: 'size', savings: s });
				}
			}
		}

		issues = issues.filter(function (i) { return i.savings > THRESHOLD; });
		var savings = issues.reduce(function (m, i) { return Math.max(m, i.savings); }, 0);
		return { budget: budget, bpp: bpp, flagged: issues.length > 0, issues: issues, savings: savings };
	}

	/** Largest file size that passes the compression rule. */
	function maxPassingBytes(width, height) {
		return Math.floor(width * height * TARGET_BPP) + THRESHOLD;
	}

	/** Width to resize to so the file is not larger than needed (rounded up, never upscaled). */
	function neededWidth(fileWidth, shownWidth, dpr) {
		if (!(shownWidth > 0)) return fileWidth;
		return Math.min(fileWidth, Math.ceil(shownWidth * (dpr > 0 ? dpr : 1)));
	}

	/**
	 * Find the highest quality whose output is at most targetBytes, by halving the range.
	 * encode(q) must return a Promise of a size in bytes (or a Blob). Never goes below floor.
	 */
	function searchQuality(encode, targetBytes, opts) {
		opts = opts || {};
		var lo = opts.floor || 0.4, hi = opts.start || 0.9, steps = opts.steps || 6;
		var best = null;
		function size(r) { return typeof r === 'number' ? r : r.size; }
		return encode(hi).then(function (r) {
			if (size(r) <= targetBytes) return { quality: hi, result: r, passed: true };
			var i = 0;
			function step() {
				if (i++ >= steps) {
					if (best) return best;
					return encode(lo).then(function (f) { return { quality: lo, result: f, passed: size(f) <= targetBytes }; });
				}
				var mid = Math.round((lo + hi) * 50) / 100;
				if (mid <= lo || mid >= hi) { i = steps; return step(); }
				return encode(mid).then(function (m) {
					if (size(m) <= targetBytes) { best = { quality: mid, result: m, passed: true }; lo = mid; }
					else { hi = mid; }
					return step();
				});
			}
			return step();
		});
	}

	function kb(bytes) {
		return bytes < 1024 ? bytes + ' B' : (bytes / 1024).toFixed(bytes < 10240 ? 1 : 0) + ' KB';
	}

	return {
		VERSION: '1.0.0',
		TARGET_BPP: TARGET_BPP,
		THRESHOLD: THRESHOLD,
		THRESHOLD_RESPONSIVE: THRESHOLD_RESPONSIVE,
		check: check,
		maxPassingBytes: maxPassingBytes,
		neededWidth: neededWidth,
		searchQuality: searchQuality,
		kb: kb
	};
});
