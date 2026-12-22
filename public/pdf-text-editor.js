/* SmartScan In-Place PDF Text Editor — Full-Screen Continuous Scroll (Offline, Lossless & Style-Preserving) */
(function () {
    'use strict';

    const FONT_FILES = {
        sans: {
            regular: './public/fonts/NotoSans-Regular.ttf',
            bold: './public/fonts/NotoSans-Bold.ttf',
            italic: './public/fonts/NotoSans-Italic.ttf',
            bolditalic: './public/fonts/NotoSans-BoldItalic.ttf'
        },
        arial: {
            regular: './public/fonts/LiberationSans-Regular.ttf',
            bold: './public/fonts/LiberationSans-Bold.ttf',
            italic: './public/fonts/LiberationSans-Italic.ttf',
            bolditalic: './public/fonts/LiberationSans-BoldItalic.ttf'
        },
        narrow: {
            regular: './public/fonts/LiberationSansNarrow-Regular.ttf',
            bold: './public/fonts/LiberationSansNarrow-Bold.ttf',
            italic: './public/fonts/LiberationSansNarrow-Italic.ttf',
            bolditalic: './public/fonts/LiberationSansNarrow-BoldItalic.ttf'
        },
        serif: {
            regular: './public/fonts/NotoSerif-Regular.ttf',
            bold: './public/fonts/NotoSerif-Bold.ttf',
            italic: './public/fonts/NotoSerif-Italic.ttf',
            bolditalic: './public/fonts/NotoSerif-BoldItalic.ttf'
        },
        times: {
            regular: './public/fonts/LiberationSerif-Regular.ttf',
            bold: './public/fonts/LiberationSerif-Bold.ttf',
            italic: './public/fonts/LiberationSerif-Italic.ttf',
            bolditalic: './public/fonts/LiberationSerif-BoldItalic.ttf'
        },
        mono: {
            regular: './public/fonts/DejaVuSansMono.ttf',
            bold: './public/fonts/DejaVuSansMono-Bold.ttf',
            italic: './public/fonts/DejaVuSansMono.ttf',
            bolditalic: './public/fonts/DejaVuSansMono-Bold.ttf'
        },
        courier: {
            regular: './public/fonts/LiberationMono-Regular.ttf',
            bold: './public/fonts/LiberationMono-Bold.ttf',
            italic: './public/fonts/LiberationMono-Italic.ttf',
            bolditalic: './public/fonts/LiberationMono-BoldItalic.ttf'
        }
    };

    const FULL_GLYPH_FALLBACK = {
        arial: 'sans',
        narrow: 'sans',
        times: 'serif',
        courier: 'mono'
    };

    const PRIMARY_CSS_FAMILY = {
        sans: 'SmartPdfSans',
        arial: 'SmartPdfArial',
        narrow: 'SmartPdfNarrow',
        serif: 'SmartPdfSerif',
        times: 'SmartPdfTimes',
        mono: 'SmartPdfMono',
        courier: 'SmartPdfCourier'
    };

    const CSS_FONT_NAMES = {
        sans: "'SmartPdfSans', 'Noto Sans', sans-serif",
        arial: "'SmartPdfArial', Arial, Helvetica, sans-serif",
        narrow: "'SmartPdfNarrow', 'Arial Narrow', sans-serif",
        serif: "'SmartPdfSerif', 'Noto Serif', Georgia, serif",
        times: "'SmartPdfTimes', 'Times New Roman', Times, serif",
        mono: "'SmartPdfMono', 'DejaVu Sans Mono', monospace",
        courier: "'SmartPdfCourier', 'Courier New', Courier, monospace"
    };

    const FAMILY_LABELS = {
        sans: 'Sans',
        arial: 'Arial',
        narrow: 'Dar Sans',
        serif: 'Serif',
        times: 'Times',
        mono: 'Mono',
        courier: 'Courier'
    };

    const state = {
        fileName: '',
        rawBytes: null,
        pdfDoc: null,
        numPages: 0,
        visiblePage: 1,        // 1-based page currently in view (read-only indicator)
        mode: 'edit',          // 'edit' | 'add' | 'cover'
        textLinesByPage: {},   // { [pageNum]: TextLine[] }
        pageDims: {},          // { [pageNum]: { width, height, rotation } }
        pageViews: {},         // { [pageNum]: { frame, canvas, overlay, loading, rendered, rendering, cssW, cssH } }
        edits: [],
        undoStack: [],
        nextOpId: 1,
        loadToken: 0,
        activeSheetCtx: null,
        dragDraw: null,
        libsPromise: null,
        fontBytesCache: {},
        previewFontsInjected: false,
        pageObserver: null,
        scrollRaf: 0,
        savedDocId: null,
        lastSavedName: ''
    };

    function el(id) {
        return document.getElementById(id);
    }

    function notify(msg, type) {
        if (typeof window.showToast === 'function') {
            window.showToast(msg, type);
        }
    }

    function formatBytes(bytes) {
        if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1).replace('.', ',') + ' MB';
    }

    function getFontVariantKey(isBold, isItalic) {
        if (isBold && isItalic) return 'bolditalic';
        if (isBold) return 'bold';
        if (isItalic) return 'italic';
        return 'regular';
    }

    function injectPreviewFontFaces() {
        if (state.previewFontsInjected) return;
        state.previewFontsInjected = true;
        const style = document.createElement('style');
        style.id = 'smartscan-pdf-preview-fonts';
        style.textContent = `
            @font-face { font-family: 'SmartPdfSans'; src: url('./public/fonts/NotoSans-Regular.ttf') format('truetype'); font-weight: 400; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfSans'; src: url('./public/fonts/NotoSans-Bold.ttf') format('truetype'); font-weight: 700; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfSans'; src: url('./public/fonts/NotoSans-Italic.ttf') format('truetype'); font-weight: 400; font-style: italic; font-display: swap; }
            @font-face { font-family: 'SmartPdfSans'; src: url('./public/fonts/NotoSans-BoldItalic.ttf') format('truetype'); font-weight: 700; font-style: italic; font-display: swap; }
            @font-face { font-family: 'SmartPdfArial'; src: url('./public/fonts/LiberationSans-Regular.ttf') format('truetype'); font-weight: 400; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfArial'; src: url('./public/fonts/LiberationSans-Bold.ttf') format('truetype'); font-weight: 700; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfArial'; src: url('./public/fonts/LiberationSans-Italic.ttf') format('truetype'); font-weight: 400; font-style: italic; font-display: swap; }
            @font-face { font-family: 'SmartPdfArial'; src: url('./public/fonts/LiberationSans-BoldItalic.ttf') format('truetype'); font-weight: 700; font-style: italic; font-display: swap; }
            @font-face { font-family: 'SmartPdfNarrow'; src: url('./public/fonts/LiberationSansNarrow-Regular.ttf') format('truetype'); font-weight: 400; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfNarrow'; src: url('./public/fonts/LiberationSansNarrow-Bold.ttf') format('truetype'); font-weight: 700; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfNarrow'; src: url('./public/fonts/LiberationSansNarrow-Italic.ttf') format('truetype'); font-weight: 400; font-style: italic; font-display: swap; }
            @font-face { font-family: 'SmartPdfNarrow'; src: url('./public/fonts/LiberationSansNarrow-BoldItalic.ttf') format('truetype'); font-weight: 700; font-style: italic; font-display: swap; }
            @font-face { font-family: 'SmartPdfSerif'; src: url('./public/fonts/NotoSerif-Regular.ttf') format('truetype'); font-weight: 400; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfSerif'; src: url('./public/fonts/NotoSerif-Bold.ttf') format('truetype'); font-weight: 700; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfSerif'; src: url('./public/fonts/NotoSerif-Italic.ttf') format('truetype'); font-weight: 400; font-style: italic; font-display: swap; }
            @font-face { font-family: 'SmartPdfSerif'; src: url('./public/fonts/NotoSerif-BoldItalic.ttf') format('truetype'); font-weight: 700; font-style: italic; font-display: swap; }
            @font-face { font-family: 'SmartPdfTimes'; src: url('./public/fonts/LiberationSerif-Regular.ttf') format('truetype'); font-weight: 400; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfTimes'; src: url('./public/fonts/LiberationSerif-Bold.ttf') format('truetype'); font-weight: 700; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfTimes'; src: url('./public/fonts/LiberationSerif-Italic.ttf') format('truetype'); font-weight: 400; font-style: italic; font-display: swap; }
            @font-face { font-family: 'SmartPdfTimes'; src: url('./public/fonts/LiberationSerif-BoldItalic.ttf') format('truetype'); font-weight: 700; font-style: italic; font-display: swap; }
            @font-face { font-family: 'SmartPdfMono'; src: url('./public/fonts/DejaVuSansMono.ttf') format('truetype'); font-weight: 400; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfMono'; src: url('./public/fonts/DejaVuSansMono-Bold.ttf') format('truetype'); font-weight: 700; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfCourier'; src: url('./public/fonts/LiberationMono-Regular.ttf') format('truetype'); font-weight: 400; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfCourier'; src: url('./public/fonts/LiberationMono-Bold.ttf') format('truetype'); font-weight: 700; font-style: normal; font-display: swap; }
            @font-face { font-family: 'SmartPdfCourier'; src: url('./public/fonts/LiberationMono-Italic.ttf') format('truetype'); font-weight: 400; font-style: italic; font-display: swap; }
            @font-face { font-family: 'SmartPdfCourier'; src: url('./public/fonts/LiberationMono-BoldItalic.ttf') format('truetype'); font-weight: 700; font-style: italic; font-display: swap; }
        `;
        document.head.appendChild(style);
    }

    function loadScriptOnce(src, globalCheck) {
        return new Promise((resolve, reject) => {
            if (globalCheck()) {
                resolve();
                return;
            }
            const existing = document.querySelector(`script[data-lazy-src="${src}"]`);
            if (existing) {
                existing.addEventListener('load', () => resolve(), { once: true });
                existing.addEventListener('error', () => reject(new Error('Script load failed: ' + src)), { once: true });
                return;
            }
            const s = document.createElement('script');
            s.src = src;
            s.async = true;
            s.setAttribute('data-lazy-src', src);
            s.onload = () => resolve();
            s.onerror = () => reject(new Error('Script load failed: ' + src));
            document.head.appendChild(s);
        });
    }

    async function ensureFontBytes(family, isBold, isItalic) {
        const safeFam = FONT_FILES[family] ? family : 'sans';
        const variant = getFontVariantKey(Boolean(isBold), Boolean(isItalic));
        const cacheKey = `${safeFam}_${variant}`;
        if (state.fontBytesCache[cacheKey]) return state.fontBytesCache[cacheKey];

        const url = FONT_FILES[safeFam][variant] || FONT_FILES.sans.regular;
        const r = await fetch(url);
        if (!r.ok) throw new Error('Font yüklenemedi: ' + cacheKey);
        const bytes = new Uint8Array(await r.arrayBuffer());
        state.fontBytesCache[cacheKey] = bytes;
        return bytes;
    }

    async function ensureEditorLibs() {
        if (state.libsPromise) return state.libsPromise;
        state.libsPromise = (async () => {
            await loadScriptOnce('./public/vendor/pdf-lib.min.js', () => Boolean(window.PDFLib));
            await loadScriptOnce('./public/vendor/fontkit.umd.min.js', () => Boolean(window.fontkit));
            await Promise.all([
                ensureFontBytes('sans', false, false),
                ensureFontBytes('sans', true, false)
            ]);
        })().catch((err) => {
            state.libsPromise = null;
            throw err;
        });
        return state.libsPromise;
    }

    function ensurePdfJsWorker() {
        if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = './public/vendor/pdf.worker.min.js';
        }
    }

    function clamp01(v) {
        return Math.max(0, Math.min(1, v));
    }

    function rgbToHex(r, g, b) {
        const toH = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
        return '#' + toH(r) + toH(g) + toH(b);
    }

    function hexToRgb01(hex) {
        const clean = String(hex || '#111827').replace('#', '');
        if (clean.length !== 6) return { r: 0.07, g: 0.09, b: 0.15 };
        return {
            r: parseInt(clean.slice(0, 2), 16) / 255,
            g: parseInt(clean.slice(2, 4), 16) / 255,
            b: parseInt(clean.slice(4, 6), 16) / 255
        };
    }

    function cleanDisplayFontName(rawName, family) {
        const stripped = String(rawName || '')
            .replace(/^[A-Z]{6}\+/, '')
            .replace(/[-_,](Bold|Italic|Oblique|Regular|Medium|Light|SemiBold|Black|MT|PS|PSMT)+$/i, '')
            .replace(/PSMT$|MT$/i, '')
            .trim();
        if (!stripped || /^g_d\d+_f\d+$/i.test(stripped)) {
            return FAMILY_LABELS[family] || 'Sans';
        }
        return stripped.slice(0, 20);
    }

    function hexToRgb255(hex) {
        const clean = String(hex || '#111827').replace('#', '');
        if (clean.length !== 6) return { r: 17, g: 24, b: 39 };
        return {
            r: parseInt(clean.slice(0, 2), 16),
            g: parseInt(clean.slice(2, 4), 16),
            b: parseInt(clean.slice(4, 6), 16)
        };
    }

    function colorDistHex(hexA, hexB) {
        const a = hexToRgb255(hexA);
        const b = hexToRgb255(hexB);
        return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
    }

    const baselineRatioCache = {};
    function getBaselineFromTopRatio(family, isBold, isItalic) {
        const famKey = FONT_FILES[family] ? family : 'sans';
        const key = `${famKey}_${isBold ? 1 : 0}_${isItalic ? 1 : 0}`;
        if (baselineRatioCache[key]) return baselineRatioCache[key];
        const fallback = (famKey === 'mono' || famKey === 'courier') ? 0.76 : 0.79;
        try {
            const c = document.createElement('canvas');
            const ctx = c.getContext('2d');
            if (!ctx) return fallback;
            const cssFam = CSS_FONT_NAMES[famKey] || CSS_FONT_NAMES.sans;
            const fontSpec = `${isItalic ? 'italic ' : ''}${isBold ? '700' : '400'} 100px ${cssFam}`;
            ctx.font = fontSpec;
            const m = ctx.measureText('Hg');
            if (typeof m.fontBoundingBoxAscent === 'number' && typeof m.fontBoundingBoxDescent === 'number') {
                const fa = m.fontBoundingBoxAscent;
                const fd = m.fontBoundingBoxDescent;
                const ratio = ((100 - (fa + fd)) / 2 + fa) / 100;
                if (ratio > 0.5 && ratio < 1.05) {
                    const primaryFam = PRIMARY_CSS_FAMILY[famKey] || 'SmartPdfSans';
                    const fontLoaded = !document.fonts || document.fonts.check(`${isItalic ? 'italic ' : ''}${isBold ? '700' : '400'} 16px "${primaryFam}"`);
                    if (fontLoaded) baselineRatioCache[key] = ratio;
                    return ratio;
                }
            }
        } catch (_) {}
        return fallback;
    }

    function measurePreviewTrackingEm(op) {
        if (!op || !op.origText || typeof op.origWidthPt !== 'number' || op.origWidthPt <= 0) return 0;
        const cleanOrig = String(op.origText).replace(/\s+/g, ' ').trim();
        if (cleanOrig.length < 3) return 0;
        const famKey = FONT_FILES[op.fontFamily] ? op.fontFamily : 'sans';
        const primaryFam = PRIMARY_CSS_FAMILY[famKey] || 'SmartPdfSans';
        const weight = op.isBold ? '700' : '400';
        const style = op.isItalic ? 'italic ' : '';
        if (document.fonts && !document.fonts.check(`${style}${weight} 16px "${primaryFam}"`)) return 0;
        try {
            const c = document.createElement('canvas');
            const ctx = c.getContext('2d');
            if (!ctx) return 0;
            const testSize = 100;
            ctx.font = `${style}${weight} ${testSize}px ${CSS_FONT_NAMES[famKey]}`;
            const measuredAt100 = ctx.measureText(cleanOrig).width;
            if (!measuredAt100 || measuredAt100 < 5) return 0;
            const estOrigW = (measuredAt100 / testSize) * Number(op.fontSize || 11);
            const diff = op.origWidthPt - estOrigW;
            if (Math.abs(diff) < Number(op.fontSize || 11) * 0.1) return 0;
            const trackingPt = diff / Math.max(1, cleanOrig.length - 1);
            const clampedPt = Math.max(-0.08 * Number(op.fontSize || 11), Math.min(0.11 * Number(op.fontSize || 11), trackingPt));
            return clampedPt / Math.max(6, Number(op.fontSize || 11));
        } catch (_) {
            return 0;
        }
    }

    function resolvePdfFontMeta(pdfPage, tcStyles, internalFontName) {
        let rawName = '';
        let fallbackName = '';
        let styleFamily = '';
        let objBold = false;
        let objItalic = false;
        let objSerif = false;
        let objMono = false;

        try {
            if (tcStyles && internalFontName && tcStyles[internalFontName]) {
                styleFamily = String(tcStyles[internalFontName].fontFamily || '');
            }
        } catch (_) {}

        try {
            if (pdfPage && pdfPage.commonObjs && internalFontName && pdfPage.commonObjs.has(internalFontName)) {
                const fontObj = pdfPage.commonObjs.get(internalFontName);
                if (fontObj) {
                    rawName = String(fontObj.name || '');
                    fallbackName = String(fontObj.fallbackName || '');
                    objBold = Boolean(fontObj.bold || fontObj.black);
                    objItalic = Boolean(fontObj.italic);
                    objSerif = Boolean(fontObj.isSerifFont);
                    objMono = Boolean(fontObj.isMonospace);
                }
            }
        } catch (_) {}

        const combined = `${rawName} ${fallbackName} ${internalFontName || ''} ${styleFamily}`.toLowerCase();
        const isBold = objBold || /bold|black|heavy|semibold|demibold|medium|\bw[6-9]00\b|extrabold|ultrabold|[-_ ](bd|bx|b)\b|cmbx|cmmib/.test(combined);
        const isItalic = objItalic || /italic|oblique|slant|cursiv|[-_ ](it|i)\b|cmti|cmmi/.test(combined);

        let fontFamily = 'sans';
        if (/courier|nimbus\s*mono|liberation\s*mono|cousine|cmtt/.test(combined)) {
            fontFamily = 'courier';
        } else if (objMono || /mono|consolas|menlo|inconsolata|fira\s*code|dejavu.*mono/.test(combined)) {
            fontFamily = 'mono';
        } else if (/times|nimbus\s*rom|liberation\s*serif|tinos|cmr\d|cmbx|cmti/.test(combined)) {
            fontFamily = 'times';
        } else if (objSerif || /serif|georgia|garamond|cambria|palatino|baskerville|bookman|century|merriweather|lora|charter|constantia|didot|bodoni|minion|caladea|literata|playfair|cormorant|spectral|bitter|crimson|roman/.test(combined)) {
            fontFamily = 'serif';
        } else if (/narrow|condensed|\bcond\b|\bcn\b/.test(combined)) {
            fontFamily = 'narrow';
        } else if (/arial|helvetica|nimbus\s*sans|liberation\s*sans|arimo|swis/.test(combined)) {
            fontFamily = 'arial';
        }

        return {
            fontFamily,
            isBold,
            isItalic,
            rawFontName: rawName || '',
            fontLabel: cleanDisplayFontName(rawName || fallbackName, fontFamily)
        };
    }

    function createPageSampler(canvas) {
        if (!canvas || canvas.width < 10 || canvas.height < 10) return null;
        try {
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) return null;
            const w = canvas.width;
            const h = canvas.height;
            const imgData = ctx.getImageData(0, 0, w, h).data;

            const readPx = (px, py) => {
                const idx = (py * w + px) * 4;
                return [imgData[idx], imgData[idx + 1], imgData[idx + 2]];
            };

            const sampleBox = (nx, ny, nw, nh) => {
                const defaults = { bgHex: '#ffffff', fgHex: '#111827' };
                const x0 = Math.max(0, Math.floor(nx * w));
                const y0 = Math.max(0, Math.floor(ny * h));
                const x1 = Math.min(w - 1, Math.ceil((nx + nw) * w));
                const y1 = Math.min(h - 1, Math.ceil((ny + nh) * h));
                if (x1 <= x0 || y1 <= y0) return defaults;

                // Perimeter background sampling (most common color just outside box)
                const pad = Math.max(2, Math.round(Math.min(w, h) * 0.0035));
                const bgBuckets = new Map();
                const addBg = (px, py) => {
                    if (px < 0 || py < 0 || px >= w || py >= h) return;
                    const [r, g, b] = readPx(px, py);
                    const key = `${Math.round(r / 12) * 12},${Math.round(g / 12) * 12},${Math.round(b / 12) * 12}`;
                    const entry = bgBuckets.get(key) || { count: 0, r: 0, g: 0, b: 0 };
                    entry.count++;
                    entry.r += r;
                    entry.g += g;
                    entry.b += b;
                    bgBuckets.set(key, entry);
                };

                const stepX = Math.max(1, Math.floor((x1 - x0) / 14));
                for (let x = x0; x <= x1; x += stepX) {
                    addBg(x, Math.max(0, y0 - pad));
                    addBg(x, Math.min(h - 1, y1 + pad));
                }
                addBg(Math.max(0, x0 - pad), Math.floor((y0 + y1) / 2));
                addBg(Math.min(w - 1, x1 + pad), Math.floor((y0 + y1) / 2));
                addBg(Math.max(0, x0 - pad), Math.max(0, y0 - pad));
                addBg(Math.min(w - 1, x1 + pad), Math.min(h - 1, y1 + pad));

                let bgR = 255, bgG = 255, bgB = 255, bestBgCount = -1;
                for (const entry of bgBuckets.values()) {
                    if (entry.count > bestBgCount) {
                        bestBgCount = entry.count;
                        bgR = entry.r / entry.count;
                        bgG = entry.g / entry.count;
                        bgB = entry.b / entry.count;
                    }
                }
                // Snap near-white page backgrounds cleanly to pure white to prevent faint seams
                if (bgR > 246 && bgG > 246 && bgB > 246) {
                    bgR = 255; bgG = 255; bgB = 255;
                }

                // Foreground ink sampling: collect strong ink pixels and pick the dominant color cluster
                const iw = Math.max(1, x1 - x0);
                const ih = Math.max(1, y1 - y0);
                const totalPx = iw * ih;
                const stride = Math.max(1, Math.floor(Math.sqrt(totalPx / 2400)));
                const ranked = [];
                for (let y = y0; y <= y1; y += stride) {
                    const rowOff = y * w;
                    for (let x = x0; x <= x1; x += stride) {
                        const idx = (rowOff + x) * 4;
                        const r = imgData[idx], g = imgData[idx + 1], b = imgData[idx + 2];
                        const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
                        if (dist > 38) ranked.push({ r, g, b, dist });
                    }
                }

                let fgR = 0, fgG = 0, fgB = 0;
                if (ranked.length > 0) {
                    ranked.sort((a, b) => b.dist - a.dist);
                    const coreCount = Math.max(1, Math.min(ranked.length, Math.ceil(ranked.length * 0.42)));
                    const fgBuckets = new Map();
                    for (let i = 0; i < coreCount; i++) {
                        const p = ranked[i];
                        const key = `${Math.round(p.r / 16) * 16},${Math.round(p.g / 16) * 16},${Math.round(p.b / 16) * 16}`;
                        const entry = fgBuckets.get(key) || { count: 0, r: 0, g: 0, b: 0 };
                        entry.count++;
                        entry.r += p.r;
                        entry.g += p.g;
                        entry.b += p.b;
                        fgBuckets.set(key, entry);
                    }
                    let bestFgCount = -1;
                    for (const entry of fgBuckets.values()) {
                        if (entry.count > bestFgCount) {
                            bestFgCount = entry.count;
                            fgR = entry.r / entry.count;
                            fgG = entry.g / entry.count;
                            fgB = entry.b / entry.count;
                        }
                    }
                    if (fgR < 14 && fgG < 14 && fgB < 14) {
                        fgR = 0; fgG = 0; fgB = 0;
                    }
                } else {
                    const lum = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
                    if (lum < 128) { fgR = 255; fgG = 255; fgB = 255; }
                }

                return { bgHex: rgbToHex(bgR, bgG, bgB), fgHex: rgbToHex(fgR, fgG, fgB) };
            };

            return { sampleBox };
        } catch (_) {
            return null;
        }
    }

    function sampleRegionColors(canvas, nx, ny, nw, nh) {
        const sampler = createPageSampler(canvas);
        return sampler ? sampler.sampleBox(nx, ny, nw, nh) : { bgHex: '#ffffff', fgHex: '#111827' };
    }

    async function extractTextLinesForPage(pdfPage, pageNum, canvas, cache = state) {
        if (cache.textLinesByPage[pageNum]) return cache.textLinesByPage[pageNum];

        const vp1 = pdfPage.getViewport({ scale: 1 });
        cache.pageDims[pageNum] = {
            width: vp1.width,
            height: vp1.height,
            rotation: pdfPage.rotate || 0
        };

        const sampler = createPageSampler(canvas);
        const tc = await pdfPage.getTextContent({ normalizeWhitespace: false });
        const rawItems = [];

        for (const item of (tc.items || [])) {
            const str = String(item.str || '');
            if (!str || !str.trim()) continue;
            const tx = window.pdfjsLib.Util.transform(vp1.transform, item.transform);
            const fontHeight = Math.max(5, Math.hypot(tx[2], tx[3]) || Math.abs(item.height || 10));
            const rawWidth = Number(item.width || 0);
            const width = rawWidth > 0 ? rawWidth : Math.max(fontHeight * 0.5, str.length * fontHeight * 0.52);
            const x = tx[4];
            const baselineY = tx[5];
            const topY = baselineY - fontHeight * 0.86;
            const boxH = fontHeight * 1.12;

            const fontMeta = resolvePdfFontMeta(pdfPage, tc.styles, item.fontName);
            const sampled = sampler
                ? sampler.sampleBox(
                    clamp01(x / vp1.width),
                    clamp01(topY / vp1.height),
                    clamp01(Math.max(2, width) / vp1.width),
                    clamp01(boxH / vp1.height)
                )
                : { bgHex: '#ffffff', fgHex: '#111827' };

            rawItems.push({
                str, x, right: x + width, top: topY, bottom: topY + boxH,
                baselineY, fontSize: fontHeight,
                fontFamily: fontMeta.fontFamily,
                isBold: fontMeta.isBold,
                isItalic: fontMeta.isItalic,
                rawFontName: fontMeta.rawFontName || '',
                fontLabel: fontMeta.fontLabel,
                fgHex: sampled.fgHex,
                bgHex: sampled.bgHex
            });
        }

        rawItems.sort((a, b) => {
            if (Math.abs(a.baselineY - b.baselineY) > Math.max(2.5, Math.min(a.fontSize, b.fontSize) * 0.45)) {
                return a.baselineY - b.baselineY;
            }
            return a.x - b.x;
        });

        // Only merge adjacent items that share the EXACT same font family, weight, italic style, size, and ink color
        const groups = [];
        for (const it of rawItems) {
            const prev = groups[groups.length - 1];
            if (prev) {
                const sameLine = Math.abs(it.baselineY - prev.baselineY) <= Math.max(2.2, Math.min(it.fontSize, prev.fontSize) * 0.35);
                const gap = it.x - prev.right;
                const sameSize = Math.abs(it.fontSize - prev.fontSize) <= Math.max(1.2, prev.fontSize * 0.14);
                const sameStyle = it.fontFamily === prev.fontFamily
                    && it.isBold === prev.isBold
                    && it.isItalic === prev.isItalic;
                const sameColor = colorDistHex(it.fgHex, prev.fgHex) <= 44;
                const maxGap = Math.max(prev.fontSize, it.fontSize) * 0.62;

                if (sameLine && sameSize && sameStyle && sameColor && gap >= -prev.fontSize * 0.38 && gap <= maxGap) {
                    const needsSpace = gap > prev.fontSize * 0.16 && !prev.text.endsWith(' ') && !it.str.startsWith(' ');
                    prev.text += (needsSpace ? ' ' : '') + it.str;
                    prev.right = Math.max(prev.right, it.right);
                    prev.top = Math.min(prev.top, it.top);
                    prev.bottom = Math.max(prev.bottom, it.bottom);
                    prev.fontSize = Math.max(prev.fontSize, it.fontSize);
                    if (it.str.trim().length > prev.dominantLen) {
                        prev.fontLabel = it.fontLabel;
                        prev.rawFontName = it.rawFontName || prev.rawFontName;
                        prev.fgHex = it.fgHex;
                        prev.bgHex = it.bgHex;
                        prev.dominantLen = it.str.trim().length;
                    }
                    continue;
                }
            }
            groups.push({
                text: it.str, x: it.x, right: it.right, top: it.top, bottom: it.bottom,
                baselineY: it.baselineY, fontSize: it.fontSize,
                fontFamily: it.fontFamily, isBold: it.isBold, isItalic: it.isItalic,
                rawFontName: it.rawFontName || '',
                fontLabel: it.fontLabel, fgHex: it.fgHex, bgHex: it.bgHex,
                dominantLen: it.str.trim().length
            });
        }

        const lines = groups
            .map((g, idx) => {
                const cleanText = g.text.replace(/\s+/g, ' ').trim();
                if (!cleanText) return null;
                // Trim tiny padding so cover patch erases old ink cleanly without eating adjacent styled text
                const padX = Math.min(1.5, g.fontSize * 0.1);
                const padY = Math.min(1.1, g.fontSize * 0.08);
                const bx = Math.max(0, g.x - padX);
                const by = Math.max(0, g.top - padY);
                const bw = Math.min(vp1.width - bx, (g.right - g.x) + padX * 2);
                const bh = Math.min(vp1.height - by, (g.bottom - g.top) + padY * 2);
                const rightRatio = (bx + bw) / vp1.width;
                const leftRatio = bx / vp1.width;
                const align = (rightRatio >= 0.78 && leftRatio >= 0.48) ? 'right' : 'left';

                const refined = sampler
                    ? sampler.sampleBox(
                        clamp01(g.x / vp1.width),
                        clamp01(g.top / vp1.height),
                        clamp01(Math.max(2, g.right - g.x) / vp1.width),
                        clamp01(Math.max(2, g.bottom - g.top) / vp1.height)
                    )
                    : { bgHex: g.bgHex || '#ffffff', fgHex: g.fgHex || '#111827' };

                return {
                    id: `p${pageNum}_l${idx}`,
                    page: pageNum,
                    text: cleanText,
                    fontSize: Math.max(6, Math.min(72, Math.round(g.fontSize * 2) / 2)),
                    fontFamily: g.fontFamily,
                    isBold: g.isBold,
                    isItalic: g.isItalic,
                    rawFontName: g.rawFontName || '',
                    origWidthPt: Math.max(2, g.right - g.x),
                    fontLabel: g.fontLabel,
                    fgHex: refined.fgHex,
                    bgHex: refined.bgHex,
                    align,
                    textStartNx: clamp01(g.x / vp1.width),
                    textRightNx: clamp01(g.right / vp1.width),
                    nx: clamp01(bx / vp1.width),
                    ny: clamp01(by / vp1.height),
                    nw: clamp01(bw / vp1.width),
                    nh: clamp01(bh / vp1.height),
                    baselineNy: clamp01(g.baselineY / vp1.height)
                };
            })
            .filter(Boolean);

        cache.textLinesByPage[pageNum] = lines;
        return lines;
    }

    function pushUndoSnapshot() {
        state.undoStack.push(JSON.parse(JSON.stringify(state.edits)));
        if (state.undoStack.length > 40) state.undoStack.shift();
        syncUndoAndSaveUI();
    }

    function syncUndoAndSaveUI() {
        const undoBtn = el('pdfTextEditorUndoBtn');
        const saveBtn = el('pdfTextEditorSaveBtn');
        const dlBtn = el('pdfTextEditorDownloadBtn');
        const badge = el('pdfTextEditorEditCount');
        if (undoBtn) undoBtn.disabled = state.undoStack.length === 0;
        if (badge) {
            if (state.edits.length > 0) {
                badge.textContent = `${state.edits.length} değişiklik`;
                badge.classList.remove('hidden');
            } else {
                badge.classList.add('hidden');
            }
        }
        if (saveBtn) saveBtn.disabled = !state.rawBytes;
        if (dlBtn) dlBtn.disabled = !state.rawBytes;
    }

    function syncModeButtonsUI() {
        const modes = [
            { id: 'pdfEdModeEditBtn', mode: 'edit' },
            { id: 'pdfEdModeAddBtn', mode: 'add' },
            { id: 'pdfEdModeCoverBtn', mode: 'cover' }
        ];
        modes.forEach(({ id, mode }) => {
            const btn = el(id);
            if (!btn) return;
            const active = state.mode === mode;
            btn.className = active
                ? 'h-8 px-3 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold flex items-center gap-1.5 shadow-xs transition whitespace-nowrap shrink-0'
                : 'h-8 px-3 rounded-full bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-200 hover:border-slate-300 dark:hover:border-white/25 text-xs font-medium flex items-center gap-1.5 transition whitespace-nowrap shrink-0';
        });

        const cursor = state.mode === 'add' ? 'text' : (state.mode === 'cover' ? 'crosshair' : 'default');
        Object.values(state.pageViews).forEach((v) => {
            if (v.overlay) v.overlay.style.cursor = cursor;
        });

        const hint = el('pdfTextEditorModeHint');
        if (hint) {
            if (state.mode === 'edit') {
                hint.textContent = 'Satıra dokunun — yazı tipi, boyut ve renk korunur.';
            } else if (state.mode === 'add') {
                hint.textContent = 'Sayfada yazı eklemek istediğiniz noktaya dokunun.';
            } else {
                hint.textContent = 'Kapatmak istediğiniz alanı sürükleyerek çizin.';
            }
        }
    }

    function syncPageIndicatorUI() {
        const label = el('pdfTextEditorPageLabel');
        if (label) {
            label.textContent = state.numPages > 0 ? `${state.visiblePage} / ${state.numPages}` : '0 / 0';
        }
    }

    function updateVisiblePageFromScroll() {
        const wrap = el('pdfTextEditorStageWrap');
        if (!wrap || state.numPages === 0) return;
        const wrapRect = wrap.getBoundingClientRect();
        const midY = wrapRect.top + wrapRect.height * 0.38;
        let bestPage = state.visiblePage;
        let bestDist = Infinity;
        for (let p = 1; p <= state.numPages; p++) {
            const view = state.pageViews[p];
            if (!view?.frame) continue;
            const r = view.frame.getBoundingClientRect();
            const dist = r.top <= midY && r.bottom >= midY ? 0 : Math.min(Math.abs(r.top - midY), Math.abs(r.bottom - midY));
            if (dist < bestDist) {
                bestDist = dist;
                bestPage = p;
                if (dist === 0) break;
            }
        }
        if (bestPage !== state.visiblePage) {
            state.visiblePage = bestPage;
            syncPageIndicatorUI();
        }
    }

    function getEditForLine(lineId) {
        return state.edits.find((op) => op.type === 'edit' && op.lineId === lineId);
    }

    function renderOverlayForPage(pageNum) {
        const view = state.pageViews[pageNum];
        if (!view || !view.overlay) return;

        const overlay = view.overlay;
        const w = view.cssW || parseFloat(view.canvas.style.width) || 0;
        const h = view.cssH || parseFloat(view.canvas.style.height) || 0;
        if (w <= 0 || h <= 0) return;

        overlay.style.width = `${w}px`;
        overlay.style.height = `${h}px`;
        overlay.innerHTML = '';

        const dims = state.pageDims[pageNum] || { width: 595, height: 842 };
        const pxPerPt = w / dims.width;

        const lines = state.textLinesByPage[pageNum] || [];
        if (state.mode === 'edit') {
            for (const line of lines) {
                if (getEditForLine(line.id)) continue;
                const box = document.createElement('button');
                box.type = 'button';
                box.setAttribute('data-pdf-line-id', line.id);
                box.title = `${line.text} (${line.fontLabel} · ${line.fontSize} pt)`;
                box.style.position = 'absolute';
                box.style.left = `${line.nx * 100}%`;
                box.style.top = `${line.ny * 100}%`;
                box.style.width = `${Math.max(0.015, line.nw) * 100}%`;
                box.style.height = `${Math.max(0.012, line.nh) * 100}%`;
                box.style.borderRadius = '4px';
                box.style.border = '1.25px solid rgba(59, 130, 246, 0.58)';
                box.style.backgroundColor = 'rgba(59, 130, 246, 0.08)';
                box.style.padding = '0';
                box.style.cursor = 'pointer';
                box.className = 'hover:bg-blue-500/20 hover:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors';
                box.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openEditSheetForLine(line);
                });
                overlay.appendChild(box);
            }
        }

        const pageOps = state.edits.filter((op) => op.page === pageNum);
        for (const op of pageOps) {
            if (op.type === 'cover') {
                const box = document.createElement('div');
                box.style.position = 'absolute';
                box.style.left = `${op.nx * 100}%`;
                box.style.top = `${op.ny * 100}%`;
                box.style.width = `${op.nw * 100}%`;
                box.style.height = `${op.nh * 100}%`;
                box.style.backgroundColor = op.fillHex || '#ffffff';
                box.style.border = '1px dashed rgba(100, 116, 139, 0.55)';
                box.style.cursor = 'pointer';
                box.title = 'Kapatma kutusunu düzenle';
                box.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openEditSheetForExistingOp(op);
                });
                overlay.appendChild(box);
            } else if (op.type === 'edit') {
                const patch = document.createElement('div');
                patch.style.position = 'absolute';
                patch.style.left = `${op.nx * 100}%`;
                patch.style.top = `${op.ny * 100}%`;
                patch.style.width = `${op.nw * 100}%`;
                patch.style.height = `${op.nh * 100}%`;
                patch.style.backgroundColor = op.bgHex || '#ffffff';
                patch.style.pointerEvents = 'none';
                overlay.appendChild(patch);

                const isRight = op.align === 'right';
                const fontPx = Math.max(6, op.fontSize * pxPerPt);
                const baselineRatio = getBaselineFromTopRatio(op.fontFamily || 'sans', op.isBold, op.isItalic);
                const topPx = typeof op.baselineNy === 'number'
                    ? (op.baselineNy * h - baselineRatio * fontPx)
                    : (op.ny * h);

                const textEl = document.createElement('button');
                textEl.type = 'button';
                textEl.style.position = 'absolute';
                if (isRight) {
                    const rightAnchor = typeof op.textRightNx === 'number' ? op.textRightNx : (op.nx + op.nw);
                    textEl.style.right = `${Math.max(0, (1 - rightAnchor) * 100)}%`;
                    textEl.style.textAlign = 'right';
                } else {
                    const leftAnchor = typeof op.textStartNx === 'number' ? op.textStartNx : op.nx;
                    textEl.style.left = `${leftAnchor * 100}%`;
                    textEl.style.textAlign = 'left';
                }
                textEl.style.top = `${topPx}px`;
                textEl.style.display = 'block';
                textEl.style.whiteSpace = 'nowrap';
                textEl.style.padding = '0';
                textEl.style.margin = '0';
                textEl.style.border = '0';
                textEl.style.borderRadius = '0';
                textEl.style.fontFamily = CSS_FONT_NAMES[op.fontFamily || 'sans'] || CSS_FONT_NAMES.sans;
                textEl.style.fontSize = `${fontPx}px`;
                textEl.style.fontWeight = op.isBold ? '700' : '400';
                textEl.style.fontStyle = op.isItalic ? 'italic' : 'normal';
                const trackEm = measurePreviewTrackingEm(op);
                if (Math.abs(trackEm) >= 0.004) {
                    textEl.style.letterSpacing = `${trackEm.toFixed(4)}em`;
                }
                textEl.style.lineHeight = '1';
                textEl.style.color = op.fgHex || '#111827';
                textEl.style.backgroundColor = 'transparent';
                textEl.style.cursor = 'pointer';
                textEl.className = 'hover:outline hover:outline-1 hover:outline-dashed hover:outline-emerald-500/70 hover:outline-offset-1 focus:outline focus:outline-1 focus:outline-emerald-500';
                textEl.textContent = op.text;
                textEl.title = 'Metni tekrar düzenle';
                textEl.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openEditSheetForExistingOp(op);
                });
                overlay.appendChild(textEl);
            } else if (op.type === 'add') {
                const textEl = document.createElement('div');
                textEl.style.position = 'absolute';
                textEl.style.left = `${op.nx * 100}%`;
                textEl.style.top = `${op.ny * 100}%`;
                textEl.style.whiteSpace = 'pre-wrap';
                textEl.style.maxWidth = `${Math.max(15, (1 - op.nx) * 100)}%`;
                textEl.style.fontFamily = CSS_FONT_NAMES[op.fontFamily || 'sans'] || CSS_FONT_NAMES.sans;
                textEl.style.fontSize = `${Math.max(8, op.fontSize * pxPerPt)}px`;
                textEl.style.fontWeight = op.isBold ? '700' : '400';
                textEl.style.fontStyle = op.isItalic ? 'italic' : 'normal';
                textEl.style.lineHeight = '1.15';
                textEl.style.color = op.fgHex || '#111827';
                textEl.style.backgroundColor = op.bgHex && op.bgHex !== 'transparent' ? op.bgHex : 'transparent';
                textEl.style.padding = '1px 4px';
                textEl.style.borderRadius = '4px';
                textEl.style.border = '1.5px dashed rgba(16, 163, 127, 0.75)';
                textEl.style.cursor = 'move';
                textEl.style.touchAction = 'none';
                textEl.textContent = op.text;
                textEl.title = 'Sürükleyerek taşı veya dokunup düzenle';

                let moved = false;
                let startClientX = 0, startClientY = 0;
                let origNx = op.nx, origNy = op.ny;

                textEl.addEventListener('pointerdown', (e) => {
                    e.stopPropagation();
                    moved = false;
                    startClientX = e.clientX;
                    startClientY = e.clientY;
                    origNx = op.nx;
                    origNy = op.ny;
                    textEl.setPointerCapture(e.pointerId);
                });
                textEl.addEventListener('pointermove', (e) => {
                    if (!textEl.hasPointerCapture(e.pointerId)) return;
                    const dx = e.clientX - startClientX;
                    const dy = e.clientY - startClientY;
                    if (Math.hypot(dx, dy) > 4) moved = true;
                    if (moved) {
                        op.nx = clamp01(origNx + dx / w);
                        op.ny = clamp01(origNy + dy / h);
                        textEl.style.left = `${op.nx * 100}%`;
                        textEl.style.top = `${op.ny * 100}%`;
                    }
                });
                textEl.addEventListener('pointerup', (e) => {
                    if (textEl.hasPointerCapture(e.pointerId)) {
                        textEl.releasePointerCapture(e.pointerId);
                    }
                    if (!moved) {
                        openEditSheetForExistingOp(op);
                    } else {
                        state.undoStack.push(
                            JSON.parse(JSON.stringify(state.edits.map((x) => x.id === op.id ? { ...x, nx: origNx, ny: origNy } : x)))
                        );
                        syncUndoAndSaveUI();
                    }
                });
                overlay.appendChild(textEl);
            }
        }
    }

    function renderAllVisibleOverlays() {
        for (const [pStr, view] of Object.entries(state.pageViews)) {
            if (view.rendered) renderOverlayForPage(Number(pStr));
        }
        // Check scanned PDF hint based on currently visible page
        const scannedBanner = el('pdfTextEditorScannedHint');
        if (scannedBanner && state.pdfDoc) {
            const firstView = state.pageViews[1];
            const firstLines = state.textLinesByPage[1] || [];
            const isScanned = Boolean(firstView?.rendered && firstLines.length === 0);
            scannedBanner.classList.toggle('hidden', !isScanned);
        }
    }

    function getTargetCssWidth() {
        const wrap = el('pdfTextEditorStageWrap');
        const availW = (wrap?.clientWidth || window.innerWidth) - 24;
        return Math.max(260, Math.min(920, availW));
    }

    function bindPageOverlayEvents(overlay, pageNum) {
        overlay.addEventListener('pointerdown', (e) => {
            if (!state.pdfDoc) return;
            if (e.target !== overlay) return;

            const rect = overlay.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;

            const nx = clamp01((e.clientX - rect.left) / rect.width);
            const ny = clamp01((e.clientY - rect.top) / rect.height);

            if (state.mode === 'add') {
                openItemSheet({
                    sheetTitle: 'Yeni Yazı Ekle',
                    opType: 'add',
                    page: pageNum,
                    nx, ny, text: '',
                    fontFamily: 'sans', origFontFamily: 'sans',
                    fontSize: 13, origFontSize: 13,
                    isBold: false, origIsBold: false,
                    isItalic: false, origIsItalic: false,
                    fgHex: '#111827', origFgHex: '#111827',
                    bgHex: 'transparent', origBgHex: 'transparent'
                });
                return;
            }

            if (state.mode === 'cover') {
                const preview = document.createElement('div');
                preview.style.position = 'absolute';
                preview.style.border = '2px dashed #10A37F';
                preview.style.backgroundColor = 'rgba(255,255,255,0.75)';
                preview.style.pointerEvents = 'none';
                preview.style.left = `${nx * 100}%`;
                preview.style.top = `${ny * 100}%`;
                preview.style.width = '0%';
                preview.style.height = '0%';
                overlay.appendChild(preview);

                state.dragDraw = { pageNum, overlay, startX: nx, startY: ny, curX: nx, curY: ny, el: preview, rect };
                overlay.setPointerCapture(e.pointerId);
            }
        });

        overlay.addEventListener('pointermove', (e) => {
            const d = state.dragDraw;
            if (!d || d.overlay !== overlay) return;
            const nx = clamp01((e.clientX - d.rect.left) / d.rect.width);
            const ny = clamp01((e.clientY - d.rect.top) / d.rect.height);
            d.curX = nx;
            d.curY = ny;
            d.el.style.left = `${Math.min(d.startX, nx) * 100}%`;
            d.el.style.top = `${Math.min(d.startY, ny) * 100}%`;
            d.el.style.width = `${Math.abs(nx - d.startX) * 100}%`;
            d.el.style.height = `${Math.abs(ny - d.startY) * 100}%`;
        });

        const finishDragDraw = (e) => {
            const d = state.dragDraw;
            if (!d || d.overlay !== overlay) return;
            if (overlay.hasPointerCapture(e.pointerId)) {
                overlay.releasePointerCapture(e.pointerId);
            }
            d.el.remove();
            state.dragDraw = null;

            let left = Math.min(d.startX, d.curX);
            let top = Math.min(d.startY, d.curY);
            let w = Math.abs(d.curX - d.startX);
            let h = Math.abs(d.curY - d.startY);

            if (w < 0.02 || h < 0.012) {
                w = 0.24;
                h = 0.042;
                left = clamp01(Math.min(1 - w, d.startX - w / 2));
                top = clamp01(Math.min(1 - h, d.startY - h / 2));
            }

            pushUndoSnapshot();
            state.edits.push({
                id: state.nextOpId++,
                type: 'cover',
                page: d.pageNum,
                nx: left, ny: top, nw: w, nh: h,
                fillHex: '#ffffff'
            });
            renderOverlayForPage(d.pageNum);
            syncUndoAndSaveUI();
        };

        overlay.addEventListener('pointerup', finishDragDraw);
        overlay.addEventListener('pointercancel', finishDragDraw);
    }

    async function renderSinglePage(pageNum, token) {
        const view = state.pageViews[pageNum];
        if (!view || !state.pdfDoc || token !== state.loadToken) return;
        if (view.rendered || view.rendering) return;
        view.rendering = true;
        view.loading?.classList.remove('hidden');

        try {
            const pdfPage = await state.pdfDoc.getPage(pageNum);
            if (token !== state.loadToken) return;

            const vp1 = pdfPage.getViewport({ scale: 1 });
            const cssW = getTargetCssWidth();
            const cssScale = cssW / vp1.width;
            const cssH = Math.round(vp1.height * cssScale);
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const renderScale = cssScale * dpr;

            const viewport = pdfPage.getViewport({ scale: renderScale });
            view.frame.style.width = `${Math.round(cssW)}px`;
            view.frame.style.height = `${cssH}px`;
            view.canvas.width = Math.round(viewport.width);
            view.canvas.height = Math.round(viewport.height);
            view.canvas.style.width = `${Math.round(cssW)}px`;
            view.canvas.style.height = `${cssH}px`;
            view.cssW = Math.round(cssW);
            view.cssH = cssH;

            const ctx = view.canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, view.canvas.width, view.canvas.height);

            // Render first so pdf.js populates pdfPage.commonObjs with true embedded font info
            await pdfPage.render({ canvasContext: ctx, viewport }).promise;
            if (token !== state.loadToken) return;

            await extractTextLinesForPage(pdfPage, pageNum, view.canvas);
            if (token !== state.loadToken) return;

            view.rendered = true;
            renderOverlayForPage(pageNum);
            if (pageNum === 1) {
                const scannedBanner = el('pdfTextEditorScannedHint');
                const lines = state.textLinesByPage[1] || [];
                scannedBanner?.classList.toggle('hidden', lines.length > 0);
            }
        } catch (err) {
            console.error(`PDF page ${pageNum} render error:`, err);
        } finally {
            view.rendering = false;
            view.loading?.classList.add('hidden');
        }
    }

    function teardownPageObserver() {
        if (state.pageObserver) {
            state.pageObserver.disconnect();
            state.pageObserver = null;
        }
    }

    async function buildContinuousPages(token) {
        const listEl = el('pdfTextEditorPagesList');
        const emptyBox = el('pdfTextEditorEmptyState');
        const stageWrap = el('pdfTextEditorStageWrap');
        if (!listEl || !state.pdfDoc) return;

        teardownPageObserver();
        listEl.innerHTML = '';
        state.pageViews = {};
        emptyBox?.classList.add('hidden');
        listEl.classList.remove('hidden');

        // Use page 1 aspect ratio as fast initial estimate for placeholders
        const firstPage = await state.pdfDoc.getPage(1);
        if (token !== state.loadToken) return;
        const firstVp = firstPage.getViewport({ scale: 1 });
        const targetW = getTargetCssWidth();
        const estH = Math.round(firstVp.height * (targetW / firstVp.width));

        const cursor = state.mode === 'add' ? 'text' : (state.mode === 'cover' ? 'crosshair' : 'default');

        for (let p = 1; p <= state.numPages; p++) {
            const frame = document.createElement('div');
            frame.setAttribute('data-pdf-page', String(p));
            frame.className = 'relative shrink-0 bg-white rounded-xl shadow-lg border border-slate-200/90 dark:border-white/10 select-none overflow-hidden';
            frame.style.width = `${Math.round(targetW)}px`;
            frame.style.height = `${estH}px`;

            const canvas = document.createElement('canvas');
            canvas.className = 'block';
            canvas.style.width = `${Math.round(targetW)}px`;
            canvas.style.height = `${estH}px`;

            const overlay = document.createElement('div');
            overlay.className = 'absolute inset-0 z-10';
            overlay.style.cursor = cursor;
            bindPageOverlayEvents(overlay, p);

            const pagePill = document.createElement('div');
            pagePill.className = 'absolute top-2 right-2 z-20 px-2 py-0.5 rounded-full bg-slate-900/65 text-white text-[10px] font-mono font-bold pointer-events-none';
            pagePill.textContent = `${p} / ${state.numPages}`;

            const loading = document.createElement('div');
            loading.className = 'hidden absolute inset-0 z-20 bg-white/75 flex items-center justify-center';
            loading.innerHTML = '<span class="px-3 py-1.5 rounded-full bg-slate-900 text-white text-[11px] font-semibold shadow">Yükleniyor...</span>';

            frame.appendChild(canvas);
            frame.appendChild(overlay);
            if (state.numPages > 1) frame.appendChild(pagePill);
            frame.appendChild(loading);
            listEl.appendChild(frame);

            state.pageViews[p] = {
                frame, canvas, overlay, loading,
                rendered: false, rendering: false,
                cssW: Math.round(targetW), cssH: estH
            };
        }

        if (stageWrap) stageWrap.scrollTop = 0;
        state.visiblePage = 1;
        syncPageIndicatorUI();

        // Render pages lazily as user scrolls vertically
        if (typeof IntersectionObserver === 'function' && stageWrap) {
            state.pageObserver = new IntersectionObserver((entries) => {
                for (const entry of entries) {
                    if (!entry.isIntersecting) continue;
                    const pNum = Number(entry.target.getAttribute('data-pdf-page'));
                    if (pNum >= 1 && pNum <= state.numPages) {
                        renderSinglePage(pNum, token);
                    }
                }
            }, { root: stageWrap, rootMargin: '700px 0px' });

            for (let p = 1; p <= state.numPages; p++) {
                state.pageObserver.observe(state.pageViews[p].frame);
            }
        }

        // Kick off first 2 pages immediately for instant feel
        await renderSinglePage(1, token);
        if (state.numPages >= 2) renderSinglePage(2, token);
    }

    async function relayoutAllPages() {
        if (!state.pdfDoc) return;
        const wrap = el('pdfTextEditorStageWrap');
        const prevScrollRatio = wrap && wrap.scrollHeight > 0 ? wrap.scrollTop / wrap.scrollHeight : 0;
        const targetW = getTargetCssWidth();

        for (let p = 1; p <= state.numPages; p++) {
            const view = state.pageViews[p];
            if (!view) continue;
            const dims = state.pageDims[p];
            const newW = Math.round(targetW);
            const newH = dims ? Math.round(dims.height * (newW / dims.width)) : Math.round(view.cssH * (newW / Math.max(1, view.cssW)));
            view.frame.style.width = `${newW}px`;
            view.frame.style.height = `${newH}px`;
            view.canvas.style.width = `${newW}px`;
            view.canvas.style.height = `${newH}px`;
            view.cssW = newW;
            view.cssH = newH;
            if (view.rendered) renderOverlayForPage(p);
        }

        if (wrap && prevScrollRatio > 0) {
            wrap.scrollTop = Math.round(prevScrollRatio * wrap.scrollHeight);
        }
        updateVisiblePageFromScroll();
    }

    function syncStylePreservedBadges() {
        const ctx = state.activeSheetCtx;
        const bar = el('pdfEdStylePreservedBar');
        if (!bar) return;
        const show = Boolean(ctx && ctx.opType === 'edit');
        bar.classList.toggle('hidden', !show);
        if (!show) return;

        const fontMatch = el('pdfEdBadgeFont');
        const sizeMatch = el('pdfEdBadgeSize');
        const colorMatch = el('pdfEdBadgeColor');
        const colorDot = el('pdfEdBadgeColorDot');

        if (fontMatch) {
            const famOk = ctx.fontFamily === ctx.origFontFamily && Boolean(ctx.isBold) === Boolean(ctx.origIsBold) && Boolean(ctx.isItalic) === Boolean(ctx.origIsItalic);
            fontMatch.className = famOk
                ? 'px-2.5 py-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10.5px] font-bold flex items-center gap-1 whitespace-nowrap'
                : 'px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-zinc-300 text-[10.5px] font-semibold flex items-center gap-1 whitespace-nowrap';
            fontMatch.innerHTML = famOk ? '<span>✓</span><span>Aynı yazı tipi</span>' : `<span>${FAMILY_LABELS[ctx.fontFamily] || 'Sans'}</span>`;
        }
        if (sizeMatch) {
            const sizeOk = Math.abs(Number(ctx.fontSize) - Number(ctx.origFontSize)) < 0.25;
            sizeMatch.className = sizeOk
                ? 'px-2.5 py-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10.5px] font-bold flex items-center gap-1 whitespace-nowrap'
                : 'px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-zinc-300 text-[10.5px] font-semibold flex items-center gap-1 whitespace-nowrap';
            sizeMatch.innerHTML = sizeOk ? '<span>✓</span><span>Aynı boyut</span>' : `<span>${Number(ctx.fontSize).toFixed(1).replace(/\.0$/, '')} pt</span>`;
        }
        if (colorMatch) {
            const colOk = String(ctx.fgHex || '').toLowerCase() === String(ctx.origFgHex || '').toLowerCase();
            colorMatch.className = colOk
                ? 'px-2.5 py-1 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10.5px] font-bold flex items-center gap-1.5 whitespace-nowrap'
                : 'px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-zinc-300 text-[10.5px] font-semibold flex items-center gap-1.5 whitespace-nowrap';
            if (colorDot) colorDot.style.backgroundColor = ctx.fgHex || '#111827';
            const labelSpan = el('pdfEdBadgeColorText');
            if (labelSpan) labelSpan.textContent = colOk ? '✓ Aynı renk' : 'Özel renk';
        }
    }

    function syncFamilySelectUI(family) {
        const famSel = el('pdfEdItemFamilySelect');
        if (famSel) famSel.value = family || 'sans';
    }

    function syncBoldBtnUI(isBold) {
        const target = el('pdfEdItemBoldBtn');
        if (!target) return;
        target.className = isBold
            ? 'h-9 w-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-sm flex items-center justify-center transition'
            : 'h-9 w-9 rounded-xl bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-white/10 font-bold text-sm flex items-center justify-center transition';
    }

    function syncItalicBtnUI(isItalic) {
        const target = el('pdfEdItemItalicBtn');
        if (!target) return;
        target.className = isItalic
            ? 'h-9 w-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-serif italic font-bold text-sm flex items-center justify-center transition'
            : 'h-9 w-9 rounded-xl bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-white/10 font-serif italic font-bold text-sm flex items-center justify-center transition';
    }

    function syncColorSwatchesUI(attr, activeHex) {
        document.querySelectorAll(`[${attr}]`).forEach((b) => {
            const val = b.getAttribute(attr);
            const match = val && activeHex && val.toLowerCase() === activeHex.toLowerCase();
            b.classList.toggle('ring-2', match);
            b.classList.toggle('ring-scan-mint', match);
            b.classList.toggle('ring-offset-2', match);
        });
    }

    function syncOriginalColorChips() {
        const ctx = state.activeSheetCtx;
        const origFgBtn = el('pdfEdOrigFgBtn');
        const origBgBtn = el('pdfEdOrigBgBtn');
        if (origFgBtn) {
            const show = Boolean(ctx && ctx.origFgHex && ctx.opType === 'edit');
            origFgBtn.classList.toggle('hidden', !show);
            if (show) {
                origFgBtn.setAttribute('data-pdf-fg', ctx.origFgHex);
                origFgBtn.style.backgroundColor = ctx.origFgHex;
                origFgBtn.title = `Orijinal Renk (${ctx.origFgHex})`;
            }
        }
        if (origBgBtn) {
            const show = Boolean(ctx && ctx.origBgHex && ctx.opType === 'edit');
            origBgBtn.classList.toggle('hidden', !show);
            if (show) {
                origBgBtn.setAttribute('data-pdf-bg', ctx.origBgHex);
                origBgBtn.style.backgroundColor = ctx.origBgHex;
                origBgBtn.title = `Orijinal Zemin (${ctx.origBgHex})`;
            }
        }
    }

    function openItemSheet(config) {
        state.activeSheetCtx = config;
        const modal = el('pdfTextEditorItemModal');
        const titleEl = el('pdfEdItemTitle');
        const metaEl = el('pdfEdItemDetectedMeta');
        const textWrap = el('pdfEdItemTextGroup');
        const textInput = el('pdfEdItemTextInput');
        const typoWrap = el('pdfEdItemTypoGroup');
        const sizeLabel = el('pdfEdItemSizeLabel');
        const fgRow = el('pdfEdItemFgGroup');
        const bgRow = el('pdfEdItemBgGroup');
        const bgLabel = el('pdfEdItemBgLabel');
        const deleteBtn = el('pdfEdItemDeleteBtn');

        if (!modal) return;

        if (titleEl) titleEl.textContent = config.sheetTitle;
        const isCover = config.opType === 'cover';
        textWrap?.classList.toggle('hidden', isCover);
        typoWrap?.classList.toggle('hidden', isCover);
        fgRow?.classList.toggle('hidden', isCover);
        bgRow?.classList.toggle('hidden', false);

        if (metaEl) {
            if (config.opType === 'edit') {
                const styleParts = [config.origFontLabel || FAMILY_LABELS[config.origFontFamily] || 'Sans'];
                if (config.origIsBold) styleParts.push('Kalın');
                if (config.origIsItalic) styleParts.push('İtalik');
                if (config.align === 'right') styleParts.push('Sağa hizalı');
                metaEl.textContent = `Algılanan: ${styleParts.join(' · ')} · ${Number(config.origFontSize).toFixed(1).replace(/\.0$/, '')} pt`;
                metaEl.classList.remove('hidden');
            } else {
                metaEl.classList.add('hidden');
            }
        }

        if (bgLabel) {
            bgLabel.textContent = isCover ? 'Kutu Rengi' : (config.opType === 'add' ? 'Arka Plan' : 'Eski Yazı Kapama Rengi');
        }

        if (!isCover && textInput) {
            textInput.value = config.text || '';
            textInput.style.fontFamily = CSS_FONT_NAMES[config.fontFamily || 'sans'] || CSS_FONT_NAMES.sans;
            textInput.style.fontWeight = config.isBold ? '700' : '400';
            textInput.style.fontStyle = config.isItalic ? 'italic' : 'normal';
        }
        if (sizeLabel) {
            sizeLabel.textContent = `${Number(config.fontSize || 12).toFixed(1).replace(/\.0$/, '')} pt`;
        }

        syncFamilySelectUI(config.fontFamily || 'sans');
        syncBoldBtnUI(Boolean(config.isBold));
        syncItalicBtnUI(Boolean(config.isItalic));
        syncOriginalColorChips();
        syncColorSwatchesUI('data-pdf-fg', config.fgHex || '#111827');
        syncColorSwatchesUI('data-pdf-bg', config.bgHex || (config.opType === 'add' ? 'transparent' : '#ffffff'));
        syncStylePreservedBadges();

        if (deleteBtn) deleteBtn.classList.toggle('hidden', !config.existingOpId);

        modal.classList.remove('hidden');
        if (!isCover && textInput) {
            setTimeout(() => {
                textInput.focus();
                textInput.select();
            }, 60);
        }
    }

    function closeItemSheet() {
        el('pdfTextEditorItemModal')?.classList.add('hidden');
        state.activeSheetCtx = null;
    }

    function openEditSheetForLine(line) {
        const pageCanvas = state.pageViews[line.page]?.canvas;
        const sampled = (line.fgHex && line.bgHex)
            ? { fgHex: line.fgHex, bgHex: line.bgHex }
            : (pageCanvas ? sampleRegionColors(pageCanvas, line.nx, line.ny, line.nw, line.nh) : { bgHex: '#ffffff', fgHex: '#111827' });
        openItemSheet({
            sheetTitle: 'Yazıyı Düzenle',
            opType: 'edit',
            lineId: line.id,
            page: line.page,
            nx: line.nx, ny: line.ny, nw: line.nw, nh: line.nh,
            textStartNx: line.textStartNx,
            textRightNx: line.textRightNx,
            baselineNy: line.baselineNy,
            align: line.align || 'left',
            origText: line.text, text: line.text,
            origWidthPt: line.origWidthPt || 0,
            rawFontName: line.rawFontName || '',
            fontFamily: line.fontFamily || 'sans',
            origFontFamily: line.fontFamily || 'sans',
            origFontLabel: line.fontLabel || FAMILY_LABELS[line.fontFamily || 'sans'],
            fontSize: line.fontSize, origFontSize: line.fontSize,
            isBold: line.isBold, origIsBold: line.isBold,
            isItalic: line.isItalic, origIsItalic: line.isItalic,
            fgHex: sampled.fgHex, origFgHex: sampled.fgHex,
            bgHex: sampled.bgHex, origBgHex: sampled.bgHex
        });
    }

    function openEditSheetForExistingOp(op) {
        openItemSheet({
            sheetTitle: op.type === 'cover' ? 'Kapatma Kutusunu Düzenle' : (op.type === 'add' ? 'Eklenen Yazıyı Düzenle' : 'Yazıyı Düzenle'),
            opType: op.type,
            existingOpId: op.id,
            lineId: op.lineId,
            page: op.page,
            nx: op.nx, ny: op.ny, nw: op.nw, nh: op.nh,
            textStartNx: op.textStartNx,
            textRightNx: op.textRightNx,
            baselineNy: op.baselineNy,
            align: op.align || 'left',
            origText: op.origText, text: op.text || '',
            origWidthPt: op.origWidthPt || 0,
            rawFontName: op.rawFontName || '',
            fontFamily: op.fontFamily || 'sans',
            origFontFamily: op.origFontFamily || op.fontFamily || 'sans',
            origFontLabel: op.origFontLabel || FAMILY_LABELS[op.fontFamily || 'sans'],
            fontSize: op.fontSize || 12,
            origFontSize: op.origFontSize || op.fontSize || 12,
            isBold: Boolean(op.isBold),
            origIsBold: Boolean(op.origIsBold ?? op.isBold),
            isItalic: Boolean(op.isItalic),
            origIsItalic: Boolean(op.origIsItalic ?? op.isItalic),
            fgHex: op.fgHex || '#111827',
            origFgHex: op.origFgHex || op.fgHex || '#111827',
            bgHex: op.type === 'cover' ? (op.fillHex || '#ffffff') : (op.bgHex || (op.type === 'add' ? 'transparent' : '#ffffff')),
            origBgHex: op.origBgHex || op.bgHex || '#ffffff'
        });
    }

    function applyItemSheet() {
        const ctx = state.activeSheetCtx;
        if (!ctx) return;

        if (ctx.opType === 'cover') {
            pushUndoSnapshot();
            if (ctx.existingOpId) {
                const idx = state.edits.findIndex((o) => o.id === ctx.existingOpId);
                if (idx >= 0) state.edits[idx].fillHex = ctx.bgHex || '#ffffff';
            } else {
                state.edits.push({
                    id: state.nextOpId++,
                    type: 'cover',
                    page: ctx.page,
                    nx: ctx.nx, ny: ctx.ny, nw: ctx.nw, nh: ctx.nh,
                    fillHex: ctx.bgHex || '#ffffff'
                });
            }
            closeItemSheet();
            renderOverlayForPage(ctx.page);
            syncUndoAndSaveUI();
            return;
        }

        const textInput = el('pdfEdItemTextInput');
        const nextText = String(textInput?.value ?? '');
        if (ctx.opType === 'add' && !nextText.trim()) {
            notify('Lütfen eklenecek metni yazın.', 'error');
            return;
        }

        pushUndoSnapshot();
        const stylePayload = {
            fontFamily: ctx.fontFamily || 'sans',
            origFontFamily: ctx.origFontFamily || ctx.fontFamily || 'sans',
            origFontLabel: ctx.origFontLabel || FAMILY_LABELS[ctx.fontFamily || 'sans'],
            rawFontName: ctx.rawFontName || '',
            origWidthPt: ctx.origWidthPt || 0,
            fontSize: Math.max(6, Math.min(72, Number(ctx.fontSize || 12))),
            origFontSize: ctx.origFontSize || ctx.fontSize || 12,
            isBold: Boolean(ctx.isBold),
            origIsBold: Boolean(ctx.origIsBold ?? ctx.isBold),
            isItalic: Boolean(ctx.isItalic),
            origIsItalic: Boolean(ctx.origIsItalic ?? ctx.isItalic),
            fgHex: ctx.fgHex || '#111827',
            origFgHex: ctx.origFgHex || ctx.fgHex || '#111827',
            bgHex: ctx.bgHex || (ctx.opType === 'add' ? 'transparent' : '#ffffff'),
            origBgHex: ctx.origBgHex || ctx.bgHex || '#ffffff',
            align: ctx.align || 'left'
        };

        if (ctx.existingOpId) {
            const idx = state.edits.findIndex((o) => o.id === ctx.existingOpId);
            if (idx >= 0) {
                const unchangedEdit = ctx.opType === 'edit'
                    && nextText.trim() === (ctx.origText || '').trim()
                    && stylePayload.fontFamily === stylePayload.origFontFamily
                    && stylePayload.isBold === stylePayload.origIsBold
                    && stylePayload.isItalic === stylePayload.origIsItalic
                    && Math.abs(stylePayload.fontSize - stylePayload.origFontSize) < 0.25
                    && stylePayload.fgHex.toLowerCase() === stylePayload.origFgHex.toLowerCase();
                if (unchangedEdit) state.edits.splice(idx, 1);
                else state.edits[idx] = { ...state.edits[idx], text: nextText, ...stylePayload };
            }
        } else if (ctx.opType === 'edit') {
            state.edits.push({
                id: state.nextOpId++,
                type: 'edit',
                lineId: ctx.lineId,
                page: ctx.page,
                nx: ctx.nx, ny: ctx.ny, nw: ctx.nw, nh: ctx.nh,
                textStartNx: ctx.textStartNx,
                textRightNx: ctx.textRightNx,
                baselineNy: ctx.baselineNy,
                origText: ctx.origText,
                text: nextText,
                ...stylePayload
            });
        } else if (ctx.opType === 'add') {
            state.edits.push({
                id: state.nextOpId++,
                type: 'add',
                page: ctx.page,
                nx: ctx.nx, ny: ctx.ny,
                text: nextText,
                ...stylePayload
            });
        }

        ensureFontBytes(stylePayload.fontFamily, stylePayload.isBold, stylePayload.isItalic).catch(() => {});
        closeItemSheet();
        renderOverlayForPage(ctx.page);
        syncUndoAndSaveUI();
    }

    function deleteItemFromSheet() {
        const ctx = state.activeSheetCtx;
        if (!ctx || !ctx.existingOpId) return;
        const pageNum = ctx.page;
        pushUndoSnapshot();
        state.edits = state.edits.filter((o) => o.id !== ctx.existingOpId);
        closeItemSheet();
        renderOverlayForPage(pageNum);
        syncUndoAndSaveUI();
    }

    function syncFileCardUI() {
        const metaEl = el('pdfTextEditorHeaderMeta');
        const clearBtn = el('pdfTextEditorClearFileBtn');
        const dlBtn = el('pdfTextEditorDownloadBtn');
        const toolsBar = el('pdfTextEditorToolsBar');
        const hasFile = Boolean(state.rawBytes);
        toolsBar?.classList.toggle('hidden', !hasFile);
        clearBtn?.classList.toggle('hidden', !hasFile);
        dlBtn?.classList.toggle('hidden', !hasFile);
        if (metaEl) {
            if (hasFile) {
                metaEl.textContent = `${state.fileName || 'belge.pdf'} · ${formatBytes(state.rawBytes.byteLength)}`;
                metaEl.classList.remove('hidden');
            } else {
                metaEl.classList.add('hidden');
            }
        }
    }

    async function loadPdfBytes(arrayBuffer, fileName, options = {}) {
        const preserveScroll = Boolean(options && options.preserveScroll);
        const stageWrap = el('pdfTextEditorStageWrap');
        const prevScrollTop = preserveScroll && stageWrap ? stageWrap.scrollTop : 0;

        ensurePdfJsWorker();
        injectPreviewFontFaces();
        if (!window.pdfjsLib) {
            notify('PDF motoru hazır değil.', 'error');
            return;
        }
        const token = ++state.loadToken;

        try {
            const copyForPdfLib = new Uint8Array(arrayBuffer.slice(0));
            const copyForPdfJs = new Uint8Array(arrayBuffer.slice(0));

            teardownPageObserver();
            if (state.pdfDoc) {
                try { await state.pdfDoc.destroy(); } catch (_) {}
            }

            const pdfDoc = await window.pdfjsLib.getDocument({ data: copyForPdfJs }).promise;
            if (token !== state.loadToken) return;

            state.rawBytes = copyForPdfLib;
            state.fileName = fileName || 'belge.pdf';
            state.pdfDoc = pdfDoc;
            state.numPages = pdfDoc.numPages || 1;
            if (!preserveScroll) {
                state.visiblePage = 1;
                state.savedDocId = options && options.savedDocId != null ? Number(options.savedDocId) : null;
                state.lastSavedName = state.savedDocId != null ? (fileName || '') : '';
            }
            state.textLinesByPage = {};
            state.pageDims = {};
            state.edits = [];
            state.undoStack = [];
            if (!preserveScroll) state.mode = 'edit';

            syncFileCardUI();
            syncModeButtonsUI();
            syncUndoAndSaveUI();
            syncPageIndicatorUI();
            await buildContinuousPages(token);
            if (preserveScroll && stageWrap && token === state.loadToken) {
                stageWrap.scrollTop = prevScrollTop;
                updateVisiblePageFromScroll();
            }
            ensureEditorLibs().catch(() => {});
        } catch (err) {
            console.error('PDF load error:', err);
            notify('Bu PDF dosyası açılamadı (şifreli veya bozuk olabilir).', 'error');
            state.rawBytes = null;
            state.pdfDoc = null;
            syncFileCardUI();
        }
    }

    function clearLoadedPdf() {
        state.loadToken++;
        teardownPageObserver();
        if (state.pdfDoc) {
            try { state.pdfDoc.destroy(); } catch (_) {}
        }
        state.rawBytes = null;
        state.fileName = '';
        state.pdfDoc = null;
        state.numPages = 0;
        state.visiblePage = 1;
        state.savedDocId = null;
        state.lastSavedName = '';
        state.textLinesByPage = {};
        state.pageDims = {};
        state.pageViews = {};
        state.edits = [];
        state.undoStack = [];
        const listEl = el('pdfTextEditorPagesList');
        if (listEl) {
            listEl.innerHTML = '';
            listEl.classList.add('hidden');
        }
        el('pdfTextEditorScannedHint')?.classList.add('hidden');
        el('pdfTextEditorEmptyState')?.classList.remove('hidden');
        syncFileCardUI();
        syncUndoAndSaveUI();
        syncPageIndicatorUI();
    }

    function openPdfTextEditorModal() {
        injectPreviewFontFaces();
        const modal = el('pdfTextEditorModal');
        if (!modal) return;
        modal.classList.remove('hidden');
        if (window.lucide && typeof window.lucide.createIcons === 'function') {
            window.lucide.createIcons();
        }
        if (state.pdfDoc) {
            syncFileCardUI();
            relayoutAllPages();
        } else {
            syncFileCardUI();
            el('pdfTextEditorPagesList')?.classList.add('hidden');
            el('pdfTextEditorEmptyState')?.classList.remove('hidden');
            syncUndoAndSaveUI();
        }
    }

    function closePdfTextEditorModal() {
        closeItemSheet();
        el('pdfTextEditorModal')?.classList.add('hidden');
    }

    function normalizedRectToPdfRect(pdfPage, nx, ny, nw, nh) {
        const box = typeof pdfPage.getCropBox === 'function' ? pdfPage.getCropBox() : pdfPage.getMediaBox();
        const angle = ((pdfPage.getRotation?.().angle || 0) % 360 + 360) % 360;
        if (angle === 90) {
            return { x: box.x + ny * box.width, y: box.y + nx * box.height, width: nh * box.width, height: nw * box.height };
        }
        if (angle === 180) {
            return { x: box.x + (1 - nx - nw) * box.width, y: box.y + ny * box.height, width: nw * box.width, height: nh * box.height };
        }
        if (angle === 270) {
            return { x: box.x + (1 - ny - nh) * box.width, y: box.y + (1 - nx - nw) * box.height, width: nh * box.width, height: nw * box.height };
        }
        return { x: box.x + nx * box.width, y: box.y + (1 - ny - nh) * box.height, width: nw * box.width, height: nh * box.height };
    }

    async function buildEditedPdfBytes() {
        if (state.edits.length === 0) {
            return new Uint8Array(state.rawBytes.slice(0));
        }
        await ensureEditorLibs();
        const { PDFDocument, PDFName, PDFDict, PDFArray, PDFRawStream, PDFOperator, PDFNumber, rgb, decodePDFRawStream, pushGraphicsState, popGraphicsState } = window.PDFLib;
        const pdfLibDoc = await PDFDocument.load(state.rawBytes.slice(0), { ignoreEncryption: true });
        pdfLibDoc.registerFontkit(window.fontkit);

        const fontHasAllTextGlyphs = (fontBytes, text) => {
            if (!window.fontkit || !fontBytes || !text) return false;
            try {
                const fk = window.fontkit.create(fontBytes);
                for (const ch of String(text)) {
                    if (/\s/.test(ch)) continue;
                    const cp = ch.codePointAt(0);
                    if (cp != null && !fk.hasGlyphForCodePoint(cp)) return false;
                }
                return true;
            } catch (_) {
                return false;
            }
        };

        const rawEmbeddedFontBytesCache = new Map();
        const findPdfPageEmbeddedFontBytes = (pdfPage, targetRawName) => {
            const cleanTarget = String(targetRawName || '').replace(/^\//, '').trim();
            if (!cleanTarget) return null;
            if (rawEmbeddedFontBytesCache.has(cleanTarget)) return rawEmbeddedFontBytesCache.get(cleanTarget);
            const stripPrefix = (n) => n.replace(/^[A-Z]{6}\+/, '');
            const strippedTarget = stripPrefix(cleanTarget);
            let foundBytes = null;
            try {
                const ctx = pdfLibDoc.context;
                const resources = pdfPage.node.Resources();
                const fontDict = resources && resources.lookupMaybe(PDFName.of('Font'), PDFDict);
                if (fontDict) {
                    const keys = fontDict.keys();
                    const candidates = [];
                    for (const k of keys) {
                        const fObj = fontDict.lookupMaybe(k, PDFDict);
                        if (!fObj) continue;
                        const bfName = fObj.lookupMaybe(PDFName.of('BaseFont'), PDFName);
                        const bfStr = bfName ? bfName.asString().replace(/^\//, '') : '';
                        if (!bfStr) continue;
                        if (bfStr === cleanTarget) candidates.unshift(fObj);
                        else if (stripPrefix(bfStr) === strippedTarget) candidates.push(fObj);
                    }
                    for (const fObj of candidates) {
                        let desc = fObj.lookupMaybe(PDFName.of('FontDescriptor'), PDFDict);
                        if (!desc) {
                            const descArr = fObj.lookupMaybe(PDFName.of('DescendantFonts'), PDFArray);
                            if (descArr && typeof descArr.get === 'function' && descArr.size() > 0) {
                                const cidFont = ctx.lookupMaybe(descArr.get(0), PDFDict);
                                if (cidFont) desc = cidFont.lookupMaybe(PDFName.of('FontDescriptor'), PDFDict);
                            }
                        }
                        if (!desc) continue;
                        const ff2 = desc.lookupMaybe(PDFName.of('FontFile2'), PDFRawStream);
                        if (!ff2 || typeof decodePDFRawStream !== 'function') continue;
                        const decoded = decodePDFRawStream(ff2).decode();
                        if (decoded && decoded.length > 256) {
                            foundBytes = decoded instanceof Uint8Array ? decoded : new Uint8Array(decoded);
                            break;
                        }
                    }
                }
            } catch (_) {
                foundBytes = null;
            }
            rawEmbeddedFontBytesCache.set(cleanTarget, foundBytes);
            return foundBytes;
        };

        const embeddedFonts = new Map();
        const getBundledFont = async (family, isBold, isItalic, textForCheck = '') => {
            let safeFam = FONT_FILES[family] ? family : 'sans';
            const variant = getFontVariantKey(Boolean(isBold), Boolean(isItalic));
            let bytes = await ensureFontBytes(safeFam, isBold, isItalic);
            // Automatically fall back from Liberation -> Noto/DejaVu if text uses a glyph like '₺'
            if (textForCheck && FULL_GLYPH_FALLBACK[safeFam] && !fontHasAllTextGlyphs(bytes, textForCheck)) {
                safeFam = FULL_GLYPH_FALLBACK[safeFam];
                bytes = await ensureFontBytes(safeFam, isBold, isItalic);
            }
            const key = `bundled_${safeFam}_${variant}`;
            if (embeddedFonts.has(key)) return { font: embeddedFonts.get(key), isOriginal: false };
            const font = await pdfLibDoc.embedFont(bytes, { subset: true });
            embeddedFonts.set(key, font);
            return { font, isOriginal: false };
        };

        const getBestFontForOp = async (pdfPage, op, text) => {
            const unchangedStyle = op.type === 'edit'
                && (op.fontFamily || 'sans') === (op.origFontFamily || op.fontFamily || 'sans')
                && Boolean(op.isBold) === Boolean(op.origIsBold ?? op.isBold)
                && Boolean(op.isItalic) === Boolean(op.origIsItalic ?? op.isItalic);
            if (unchangedStyle && op.rawFontName) {
                const origKey = `orig_${op.rawFontName}`;
                const origBytes = findPdfPageEmbeddedFontBytes(pdfPage, op.rawFontName);
                if (origBytes && fontHasAllTextGlyphs(origBytes, text)) {
                    try {
                        let embedded = embeddedFonts.get(origKey);
                        if (!embedded) {
                            embedded = await pdfLibDoc.embedFont(origBytes, { subset: true });
                            embeddedFonts.set(origKey, embedded);
                        }
                        // Sanity-check width calculation succeeds for the target string
                        const w = embedded.widthOfTextAtSize(text, 12);
                        if (Number.isFinite(w) && w >= 0) {
                            return { font: embedded, isOriginal: true };
                        }
                    } catch (_) {
                        // Fall through to bundled metric-compatible font
                    }
                }
            }
            return getBundledFont(op.fontFamily || 'sans', op.isBold, op.isItalic, text);
        };

        const toColor = (hex) => {
            const c = hexToRgb01(hex);
            return rgb(c.r, c.g, c.b);
        };

        const pagesArr = pdfLibDoc.getPages();

        for (const op of state.edits) {
            const pdfPage = pagesArr[op.page - 1];
            if (!pdfPage) continue;
            const box = typeof pdfPage.getCropBox === 'function' ? pdfPage.getCropBox() : pdfPage.getMediaBox();

            if (op.type === 'cover') {
                const r = normalizedRectToPdfRect(pdfPage, op.nx, op.ny, op.nw, op.nh);
                pdfPage.drawRectangle({
                    x: r.x, y: r.y, width: r.width, height: r.height,
                    color: toColor(op.fillHex || '#ffffff')
                });
            } else if (op.type === 'edit') {
                const r = normalizedRectToPdfRect(pdfPage, op.nx, op.ny, op.nw, op.nh);
                const bgCol = toColor(op.bgHex || '#ffffff');
                const cleanText = String(op.text || '');
                const { font: chosenFont, isOriginal } = await getBestFontForOp(pdfPage, op, cleanText);
                let drawSize = Math.max(6, Math.min(72, Number(op.fontSize || 11)));

                pdfPage.drawRectangle({
                    x: r.x - 0.5, y: r.y - 0.5, width: r.width + 1, height: r.height + 1,
                    color: bgCol
                });

                if (!cleanText.trim()) continue;

                // Match original PDF font character tracking when using a fallback font
                let trackingPt = 0;
                if (!isOriginal && op.origText && typeof op.origWidthPt === 'number' && op.origWidthPt > 0) {
                    const cleanOrig = String(op.origText).replace(/\s+/g, ' ').trim();
                    if (cleanOrig.length >= 3) {
                        try {
                            const fallbackOrigW = chosenFont.widthOfTextAtSize(cleanOrig, drawSize);
                            const diff = op.origWidthPt - fallbackOrigW;
                            if (Math.abs(diff) >= drawSize * 0.1) {
                                const rawTrack = diff / Math.max(1, cleanOrig.length - 1);
                                trackingPt = Math.max(-0.08 * drawSize, Math.min(0.11 * drawSize, rawTrack));
                            }
                        } catch (_) {
                            trackingPt = 0;
                        }
                    }
                }

                const isRight = op.align === 'right';
                const anchorLeftX = typeof op.textStartNx === 'number' ? (box.x + op.textStartNx * box.width) : r.x;
                const anchorRightX = typeof op.textRightNx === 'number' ? (box.x + op.textRightNx * box.width) : (r.x + r.width);
                const maxAvailW = isRight
                    ? Math.max(24, anchorRightX - box.x - 8)
                    : Math.max(24, (box.x + box.width) - anchorLeftX - 8);
                const measureWithTracking = (sz, tr) => chosenFont.widthOfTextAtSize(cleanText, sz) + Math.max(0, cleanText.length - 1) * tr;
                let measuredW = measureWithTracking(drawSize, trackingPt);
                if (measuredW > maxAvailW) {
                    const scale = maxAvailW / measuredW;
                    drawSize = Math.max(6, drawSize * scale);
                    trackingPt *= scale;
                    measuredW = measureWithTracking(drawSize, trackingPt);
                }

                const drawX = isRight ? (anchorRightX - measuredW) : anchorLeftX;

                const baselinePdfY = typeof op.baselineNy === 'number'
                    ? (box.y + (1 - op.baselineNy) * box.height)
                    : (r.y + Math.max(1, (r.height - drawSize * 0.85) * 0.45));

                const useTc = Math.abs(trackingPt) >= 0.04 && typeof pushGraphicsState === 'function' && typeof PDFOperator !== 'undefined';
                if (useTc) {
                    pdfPage.pushOperators(
                        pushGraphicsState(),
                        PDFOperator.of(PDFName.of('Tc'), [PDFNumber.of(Number(trackingPt.toFixed(3)))])
                    );
                }
                pdfPage.drawText(cleanText, {
                    x: drawX, y: baselinePdfY, size: drawSize, font: chosenFont,
                    color: toColor(op.fgHex || '#111827')
                });
                if (useTc) {
                    pdfPage.pushOperators(popGraphicsState());
                }
            } else if (op.type === 'add') {
                const cleanText = String(op.text || '');
                if (!cleanText.trim()) continue;
                const { font: chosenFont } = await getBundledFont(op.fontFamily || 'sans', op.isBold, op.isItalic, cleanText);
                const drawSize = Math.max(6, Math.min(72, Number(op.fontSize || 13)));
                const lines = cleanText.split(/\r?\n/);
                const lineHeight = drawSize * 1.22;
                const xPdf = box.x + op.nx * box.width;
                const topYPdf = box.y + (1 - op.ny) * box.height;

                if (op.bgHex && op.bgHex !== 'transparent') {
                    const widest = Math.max(...lines.map((ln) => chosenFont.widthOfTextAtSize(ln || ' ', drawSize)));
                    const totalH = lines.length * lineHeight + 4;
                    pdfPage.drawRectangle({
                        x: xPdf - 3, y: topYPdf - totalH, width: widest + 6, height: totalH,
                        color: toColor(op.bgHex)
                    });
                }
                lines.forEach((ln, idx) => {
                    pdfPage.drawText(ln, {
                        x: xPdf, y: topYPdf - drawSize - idx * lineHeight, size: drawSize,
                        font: chosenFont, color: toColor(op.fgHex || '#111827')
                    });
                });
            }
        }

        const out = await pdfLibDoc.save({ useObjectStreams: true });
        return new Uint8Array(out);
    }

    async function renderArchivePagesFromPdfBytes(pdfBytes) {
        const compactPages = [];
        if (!window.pdfjsLib) return compactPages;
        let doc = null;
        try {
            doc = await window.pdfjsLib.getDocument({ data: pdfBytes.slice(0) }).promise;
            const total = doc.numPages || 1;
            const maxSnapPages = total;
            const targetWidth = total > 12 ? 860 : 960;
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            for (let p = 1; p <= maxSnapPages; p++) {
                const page = await doc.getPage(p);
                const vp1 = page.getViewport({ scale: 1 });
                const scale = Math.min(1.6, targetWidth / Math.max(1, vp1.width));
                const vp = page.getViewport({ scale });
                canvas.width = Math.round(vp.width);
                canvas.height = Math.round(vp.height);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                await page.render({ canvasContext: ctx, viewport: vp }).promise;
                let pageText = '', inlineLines;
                try {
                    const tc = await page.getTextContent({ normalizeWhitespace: true });
                    pageText = (tc.items || []).map(it => it.str || '').join(' ').replace(/\s+/g, ' ').trim();
                    if (pageText) inlineLines = await window.SmartScanPdfEditor.studioLines(page,canvas);
                } catch (_) {}
                compactPages.push({ dataUrl: canvas.toDataURL('image/jpeg', 0.8), ocrText: pageText, inlineLines });
                page.cleanup?.();
            }
        } catch (err) {
            console.warn('Archive preview render error:', err);
        } finally {
            if (doc) {
                try { await doc.destroy(); } catch (_) {}
            }
        }
        return compactPages;
    }

    function getOutputFileName() {
        const base = (state.fileName || 'belge.pdf').replace(/\.pdf$/i, '').replace(/_duzenlendi$/i, '');
        return `${base}_duzenlendi.pdf`;
    }

    async function saveEditedPdfOnly() {
        if (!state.rawBytes) {
            notify('Önce bir PDF dosyası seçin.', 'error');
            return;
        }
        const saveBtn = el('pdfTextEditorSaveBtn');
        const dlBtn = el('pdfTextEditorDownloadBtn');
        const origHtml = saveBtn ? saveBtn.innerHTML : 'Kaydet';
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.textContent = 'Kaydediliyor...';
        }
        if (dlBtn) dlBtn.disabled = true;

        try {
            const outBytes = await buildEditedPdfBytes();
            const outName = state.lastSavedName || getOutputFileName();
            state.lastSavedName = outName;
            state.rawBytes = outBytes;
            state.edits = [];
            state.undoStack = [];
            syncUndoAndSaveUI();

            // Always hide fileReadyModal defensively
            el('fileReadyModal')?.classList.add('hidden');

            let savedOk = false;
            if (typeof window.saveEditedPdfToArchive === 'function') {
                const compactPages = await renderArchivePagesFromPdfBytes(outBytes);
                if (compactPages.length > 0) {
                    const savedId = await window.saveEditedPdfToArchive(compactPages, outName, state.numPages, state.savedDocId, outBytes);
                    if (savedId != null) {
                        state.savedDocId = savedId;
                        savedOk = true;
                    }
                }
            }

            if (!savedOk) {
                notify('PDF arşive kaydedilemedi. Depolama alanını kontrol edin.', 'error');
                return;
            }
            if (typeof window.navigateToAllDocumentsView === 'function') {
                await window.navigateToAllDocumentsView();
                notify('PDF Klasörlerim › Tüm Belgeler bölümüne kaydedildi.', 'success');
            } else {
                notify('Değişiklikler kaydedildi.', 'success');
            }
        } catch (err) {
            console.error('Save edited PDF error:', err);
            notify('PDF kaydedilirken bir hata oluştu.', 'error');
        } finally {
            if (saveBtn) {
                saveBtn.disabled = !state.rawBytes;
                saveBtn.innerHTML = origHtml;
            }
            if (dlBtn) dlBtn.disabled = !state.rawBytes;
            if (window.lucide && typeof window.lucide.createIcons === 'function') {
                window.lucide.createIcons();
            }
        }
    }

    async function downloadEditedPdf() {
        if (!state.rawBytes) {
            notify('Önce bir PDF dosyası seçin.', 'error');
            return;
        }
        const dlBtn = el('pdfTextEditorDownloadBtn');
        if (dlBtn) dlBtn.disabled = true;
        try {
            const outBytes = await buildEditedPdfBytes();
            const outBlob = new Blob([outBytes], { type: 'application/pdf' });
            const outName = state.lastSavedName || getOutputFileName();
            if (typeof window.deliverGeneratedFile === 'function') {
                await window.deliverGeneratedFile(outBlob, outName, 'application/pdf', state.numPages);
            } else {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(outBlob);
                a.download = outName;
                a.click();
            }
        } catch (err) {
            console.error('Download edited PDF error:', err);
            notify('PDF indirilirken bir hata oluştu.', 'error');
        } finally {
            if (dlBtn) dlBtn.disabled = !state.rawBytes;
        }
    }

    function updateInputPreviewStyle() {
        const ctx = state.activeSheetCtx;
        const input = el('pdfEdItemTextInput');
        if (!ctx || !input) return;
        input.style.fontFamily = CSS_FONT_NAMES[ctx.fontFamily || 'sans'] || CSS_FONT_NAMES.sans;
        input.style.fontWeight = ctx.isBold ? '700' : '400';
        input.style.fontStyle = ctx.isItalic ? 'italic' : 'normal';
    }

    function bindEventsOnce() {
        el('pdfTextEditorCloseBtn')?.addEventListener('click', closePdfTextEditorModal);
        el('pdfTextEditorSaveBtn')?.addEventListener('click', saveEditedPdfOnly);
        el('pdfTextEditorDownloadBtn')?.addEventListener('click', downloadEditedPdf);
        el('pdfTextEditorClearFileBtn')?.addEventListener('click', clearLoadedPdf);
        el('pdfTextEditorPickFileBtn')?.addEventListener('click', () => el('convertPdfEditInput')?.click());

        el('convertPdfEditInput')?.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            openPdfTextEditorModal();
            const buf = await file.arrayBuffer();
            await loadPdfBytes(buf, file.name);
        });

        el('pdfEdModeEditBtn')?.addEventListener('click', () => { state.mode = 'edit'; syncModeButtonsUI(); renderAllVisibleOverlays(); });
        el('pdfEdModeAddBtn')?.addEventListener('click', () => { state.mode = 'add'; syncModeButtonsUI(); renderAllVisibleOverlays(); });
        el('pdfEdModeCoverBtn')?.addEventListener('click', () => { state.mode = 'cover'; syncModeButtonsUI(); renderAllVisibleOverlays(); });

        el('pdfTextEditorUndoBtn')?.addEventListener('click', () => {
            if (state.undoStack.length === 0) return;
            state.edits = state.undoStack.pop();
            renderAllVisibleOverlays();
            syncUndoAndSaveUI();
        });

        el('pdfTextEditorStageWrap')?.addEventListener('scroll', () => {
            if (state.scrollRaf) return;
            state.scrollRaf = requestAnimationFrame(() => {
                state.scrollRaf = 0;
                updateVisiblePageFromScroll();
            });
        }, { passive: true });

        el('pdfEdItemCloseBtn')?.addEventListener('click', closeItemSheet);
        el('pdfEdItemCancelBtn')?.addEventListener('click', closeItemSheet);
        el('pdfEdItemApplyBtn')?.addEventListener('click', applyItemSheet);
        el('pdfEdItemDeleteBtn')?.addEventListener('click', deleteItemFromSheet);
        el('pdfTextEditorItemModal')?.addEventListener('click', (e) => {
            if (e.target?.id === 'pdfTextEditorItemModal') closeItemSheet();
        });
        el('pdfEdItemTextInput')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && state.activeSheetCtx?.opType === 'edit') {
                e.preventDefault();
                applyItemSheet();
            }
        });
        el('pdfEdItemSizeMinusBtn')?.addEventListener('click', () => {
            if (!state.activeSheetCtx) return;
            state.activeSheetCtx.fontSize = Math.max(6, Math.round((Number(state.activeSheetCtx.fontSize || 12) - 0.5) * 2) / 2);
            const lbl = el('pdfEdItemSizeLabel');
            if (lbl) lbl.textContent = `${String(state.activeSheetCtx.fontSize).replace(/\.0$/, '')} pt`;
            syncStylePreservedBadges();
        });
        el('pdfEdItemSizePlusBtn')?.addEventListener('click', () => {
            if (!state.activeSheetCtx) return;
            state.activeSheetCtx.fontSize = Math.min(72, Math.round((Number(state.activeSheetCtx.fontSize || 12) + 0.5) * 2) / 2);
            const lbl = el('pdfEdItemSizeLabel');
            if (lbl) lbl.textContent = `${String(state.activeSheetCtx.fontSize).replace(/\.0$/, '')} pt`;
            syncStylePreservedBadges();
        });
        el('pdfEdItemFamilySelect')?.addEventListener('change', (e) => {
            if (!state.activeSheetCtx) return;
            state.activeSheetCtx.fontFamily = e.target.value || 'sans';
            updateInputPreviewStyle();
            syncStylePreservedBadges();
        });
        el('pdfEdItemBoldBtn')?.addEventListener('click', () => {
            if (!state.activeSheetCtx) return;
            state.activeSheetCtx.isBold = !state.activeSheetCtx.isBold;
            syncBoldBtnUI(state.activeSheetCtx.isBold);
            updateInputPreviewStyle();
            syncStylePreservedBadges();
        });
        el('pdfEdItemItalicBtn')?.addEventListener('click', () => {
            if (!state.activeSheetCtx) return;
            state.activeSheetCtx.isItalic = !state.activeSheetCtx.isItalic;
            syncItalicBtnUI(state.activeSheetCtx.isItalic);
            updateInputPreviewStyle();
            syncStylePreservedBadges();
        });
        document.querySelectorAll('[data-pdf-fg]').forEach((b) => {
            b.addEventListener('click', () => {
                if (!state.activeSheetCtx) return;
                state.activeSheetCtx.fgHex = b.getAttribute('data-pdf-fg');
                syncColorSwatchesUI('data-pdf-fg', state.activeSheetCtx.fgHex);
                syncStylePreservedBadges();
            });
        });
        document.querySelectorAll('[data-pdf-bg]').forEach((b) => {
            b.addEventListener('click', () => {
                if (!state.activeSheetCtx) return;
                state.activeSheetCtx.bgHex = b.getAttribute('data-pdf-bg');
                syncColorSwatchesUI('data-pdf-bg', state.activeSheetCtx.bgHex);
            });
        });

        let resizeTimer = null;
        window.addEventListener('resize', () => {
            const modal = el('pdfTextEditorModal');
            if (!modal || modal.classList.contains('hidden') || !state.pdfDoc) return;
            clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => relayoutAllPages(), 160);
        });
    }

    async function openFromFile(file) {
        if (!file) return;
        openPdfTextEditorModal();
        const buf = await file.arrayBuffer();
        await loadPdfBytes(buf, file.name);
    }

    window.SmartScanPdfEditor = {
        renderArchivePagesFromPdfBytes,
        async studioLines(page,canvas) {
            const cache = {pageDims:{},textLinesByPage:{}};
            const lines = await extractTextLinesForPage(page,1,canvas,cache);
            return lines.map(line=>({...line,em:line.fontSize/cache.pageDims[1].height}));
        },
        openModal: openPdfTextEditorModal,
        closeModal: closePdfTextEditorModal,
        closeItemSheet,
        openPicker: () => {
            if (typeof pages !== 'undefined' && pages.length) {
                editPdfText();
                return;
            }
            openPdfTextEditorModal();
            if (!state.rawBytes) {
                el('convertPdfEditInput')?.click();
            }
        },
        openFromFile,
        loadPdfBytes
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bindEventsOnce, { once: true });
    } else {
        bindEventsOnce();
    }
})();
