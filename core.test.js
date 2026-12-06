/* Run: node tool/core.test.js */
const C = require('./mgic-core.js');
let pass = 0, fail = 0;
function ok(name, cond) { if (cond) pass++; else { fail++; console.log('FAIL', name); } }

// Budget: 1200x800 = 960,000 px * 2/12 = 160,000 bytes
let r = C.check({ bytes: 230000, width: 1200, height: 800, type: 'image/jpeg' });
ok('budget 160000', r.budget === 160000);
ok('230KB jpeg flagged as format', r.flagged && r.issues[0].kind === 'format' && r.issues[0].savings === 70000);
r = C.check({ bytes: 135000, width: 1200, height: 800, type: 'image/webp' });
ok('135KB webp passes', !r.flagged);
r = C.check({ bytes: 200000, width: 1200, height: 800, type: 'image/webp' });
ok('heavy webp -> compression', r.flagged && r.issues[0].kind === 'compression');
// 4096 threshold is strict: savings must be > 4096
r = C.check({ bytes: 164096, width: 1200, height: 800, type: 'image/jpeg' });
ok('savings exactly 4096 not flagged', !r.flagged);
r = C.check({ bytes: 164097, width: 1200, height: 800, type: 'image/jpeg' });
ok('savings 4097 flagged', r.flagged);
ok('maxPassingBytes', C.maxPassingBytes(1200, 800) === 164096);
// Size rule: 1200 wide shown at 300 css px on 1.75 dpr -> 525x350 display
r = C.check({ bytes: 100000, width: 1200, height: 800, type: 'image/webp', shownWidth: 300, dpr: 1.75 });
const wasted = 1 - (525 * 350) / 960000;
ok('size waste', r.flagged && r.issues[0].kind === 'size' && r.issues[0].savings === Math.round(wasted * 100000));
// With srcset, size waste counts only above 12288
r = C.check({ bytes: 20000, width: 1200, height: 800, type: 'image/webp', shownWidth: 1000, dpr: 1, responsive: true });
ok('responsive under 12KB ignored', !r.flagged);
r = C.check({ bytes: 20000, width: 1200, height: 800, type: 'image/webp', shownWidth: 1000, dpr: 1, responsive: false });
ok('non-responsive 6KB waste flagged', r.flagged && r.issues[0].kind === 'size');
// Shown larger than file: no size issue
r = C.check({ bytes: 50000, width: 800, height: 600, type: 'image/webp', shownWidth: 800, dpr: 1.75 });
ok('no upscale waste', !r.issues.some(i => i.kind === 'size'));
ok('svg skipped', C.check({ bytes: 900000, width: 100, height: 100, type: 'image/svg+xml' }).skipped);
ok('big gif -> video', C.check({ bytes: 200000, width: 100, height: 100, type: 'image/gif' }).issues[0].kind === 'video');
ok('neededWidth', C.neededWidth(1200, 300, 1.75) === 525 && C.neededWidth(400, 300, 1.75) === 400 && C.neededWidth(1200, 0, 1.75) === 1200);
ok('kb', C.kb(512) === '512 B' && C.kb(2048) === '2.0 KB' && C.kb(204800) === '200 KB');

// searchQuality: size = 100000 * q
(async () => {
	const enc = q => Promise.resolve(Math.round(100000 * q));
	let s = await C.searchQuality(enc, 95000, { floor: 0.4, start: 0.9 });
	ok('start passes', s.quality === 0.9 && s.passed);
	s = await C.searchQuality(enc, 60000, { floor: 0.4, start: 0.9 });
	ok('search finds q<=0.6', s.passed && s.quality <= 0.6 && s.quality >= 0.55);
	s = await C.searchQuality(enc, 10000, { floor: 0.4, start: 0.9 });
	ok('floor respected', s.quality === 0.4 && !s.passed);
	console.log(`RESULT pass=${pass} fail=${fail}`);
	process.exit(fail ? 1 : 0);
})();
