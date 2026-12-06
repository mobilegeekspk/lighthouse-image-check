# Lighthouse Image Check

Will PageSpeed Insights flag your image under **"Improve image delivery"**? This small browser tool tells you, and makes a smaller WebP or AVIF copy that passes. Images never leave your device.

- **Use it online:** https://www.mobilegeeks.pk/lighthouse-image-check/
- **Licence:** MIT
- No dependencies, no build step, no upload.

## The rules it follows

It uses the same rules as Chrome DevTools' "Improve image delivery" insight ([`ImageDelivery.ts`](https://github.com/ChromeDevTools/devtools-frontend/blob/main/front_end/models/trace/insights/ImageDelivery.ts), read 6 December 2026). PageSpeed Insights and Lighthouse show the same check.

1. **Bytes per pixel.** Budget = width × height × 2/12 bytes (about 0.167 per pixel, the size of a well-compressed AVIF). Anything above that counts as waste.
2. **WebP and AVIF are checked too.** Over budget, a WebP or AVIF gets "increase the compression"; a JPEG or PNG gets "use a modern format".
3. **Small savings are ignored.** An image is listed only if it would save more than 4,096 bytes.
4. **Bigger than shown.** If you enter the width the image is displayed at, waste = 1 − displayed pixels ÷ file pixels. Images with `srcset` or `<picture>` count only above 12,288 bytes of waste. "Phone" uses PageSpeed's mobile screen (1.75×).
5. SVG is skipped. An animated GIF over 100 KB is flagged, because Lighthouse suggests a video.

Example: a 1200 × 800 photo has 960,000 pixels, so its budget is about 160 KB (+4 KB allowance). A 230 KB JPEG is flagged; a 135 KB WebP of the same photo passes.

"Fix it" aims a little lower, 0.14 bytes per pixel, so small measurement differences do not push the file back over the line.

## Files

| File | What it does |
|---|---|
| `mgic-core.js` | The rules (UMD, works in the browser and in Node): `check()`, `maxPassingBytes()`, `neededWidth()`, `searchQuality()` |
| `mgic-ui.js` | Drop zone, results cards, "Fix it" (resize + quality search, WebP/AVIF via canvas) |
| `mgic.css` | Styles, all classes prefixed `mgic-` |
| `index.html` | Stand-alone page, open it locally |
| `core.test.js` | 18 checks, run with `node core.test.js` |
| `wordpress/mg-image-check/` | WordPress plugin with the `[mg_image_check]` shortcode |

## Use it

**Stand-alone:** open `index.html` in a browser.

**WordPress:** zip `wordpress/mg-image-check`, upload it as a plugin, and put `[mg_image_check]` on a page.

**In your own code:**

```js
const { check } = require('./mgic-core.js');
check({ bytes: 230000, width: 1200, height: 800, type: 'image/jpeg' });
// → { flagged: true, issues: [{ kind: 'format', savings: ... }], ... }
```

## Limits

- AVIF output needs a browser that can encode it. Most can show AVIF, but not all can create it. WebP is enough to pass in most cases.
- PageSpeed measures the file your site actually sends, at the size it actually shows it. If your site sends a thumbnail or a CDN-made copy, test that file.
- Tested in Chrome. Not yet tested in Safari or Firefox.

## Fix every image on a WordPress site

This tool fixes one image at a time. Our free WordPress plugin [Mobile Geeks Image Optimizer](https://www.mobilegeeks.pk/image-optimizer/) ([code](https://github.com/mobilegeekspk/mobile-geeks-image-optimizer)) applies the same budget to every image and thumbnail.

Made by [Mobile Geeks](https://www.mobilegeeks.pk/), Lahore.
