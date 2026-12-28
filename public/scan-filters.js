// Estimate the paper colour locally from the lighter pixels of each tile.
// Interpolate between tile centres to avoid visible boundaries across shadows.
function scanPaperMap(data, width, height, size, cols, rows) {
    const map = new Float32Array(cols * rows * 3);
    const step = Math.max(1, Math.floor(size / 20));
    for (let ty = 0; ty < rows; ty++) {
        for (let tx = 0; tx < cols; tx++) {
            const right = Math.min(width, (tx + 1) * size);
            const bottom = Math.min(height, (ty + 1) * size);
            let threshold = 0;
            for (let pass = 0; pass < 2; pass++) {
                let r = 0, g = 0, b = 0, count = 0;
                for (let y = ty * size; y < bottom; y += step) {
                    for (let x = tx * size; x < right; x += step) {
                        const i = (y * width + x) * 4;
                        if (data[i] + 2 * data[i+1] + data[i+2] < threshold) continue;
                        r += data[i]; g += data[i+1]; b += data[i+2]; count++;
                    }
                }
                threshold = (r + 2 * g + b) / count;
                if (!pass) continue;
                const light = threshold / 4;
                // Limit correction over dark photos and saturated colour blocks.
                const confidence = Math.min(1, Math.max(0, (light - 65) / 75),
                    Math.max(0, 2 - (Math.max(r,g,b) - Math.min(r,g,b)) / count / 60));
                const k = (ty * cols + tx) * 3;
                const gain = value => 1 + confidence * (252 / Math.max(112, value / count) - 1);
                map[k] = gain(r); map[k+1] = gain(g); map[k+2] = gain(b);
            }
        }
    }
    return map;
}

// Piecewise linear luminance residual model, fitted by tests/train_detail.py.
const scanDetailGains = [-0.272, -0.122, 0.242, 0.781, 1.363, 1.607, 1.659, 1.604, 1.542, 1.628, 1.646, 1.532, 1.513, 1.446, 1.561, 1.617];
function enhanceScan(data, width, height, mode) {
    if (!['magic','professional','bw','book','identity','board'].includes(mode)) return;
    const natural = mode === 'identity', book = mode === 'book';
    const board = mode === 'board';
    const mono = mode === 'professional', binary = mode === 'bw';
    const size = Math.max(6, Math.ceil(Math.min(width,height) / (book ? 28 : 20)));
    const cols = Math.ceil(width / size), rows = Math.ceil(height / size);
    const map = natural ? null : scanPaperMap(data, width, height, size, cols, rows);
    const luma = new Uint8Array(width * height);
    for (let p = 0, i = 0; p < luma.length; p++, i += 4)
        luma[p] = (data[i] + 2 * data[i+1] + data[i+2]) >> 2;

    const line = new Float32Array(cols * 3);
    const contrast = natural ? 1.03 : board ? 1.38 : mono ? 1.43 : book ? 1.22 : 1.15;
    const saturation = natural ? 1 : board ? 1.4 : book ? 0.85 : 1.14;
    for (let y = 0; y < height; y++) {
        if (map) {
            const v = Math.max(0, y / size - 0.5), row = Math.floor(v);
            const a = row * line.length, b = Math.min(rows-1,row+1) * line.length;
            for (let k = 0; k < line.length; k++)
                line[k] = map[a+k] + (map[b+k] - map[a+k]) * (v-row);
        }
        for (let x = 0; x < width; x++) {
            const p = y * width + x, i = 4 * p;
            let r = data[i], g = data[i+1], b = data[i+2];
            if (map) {
                const u = Math.max(0, x / size - 0.5), col = Math.floor(u);
                const a = col * 3, next = Math.min(cols-1,col+1) * 3, t = u-col;
                r *= line[a] + t * (line[next]-line[a]);
                g *= line[a+1] + t * (line[next+1]-line[a+1]);
                b *= line[a+2] + t * (line[next+2]-line[a+2]);
            }
            const gray = (r + 2*g + b) / 4;
            let detail = 0;
            if (x && y && x < width-1 && y < height-1) {
                const edge = luma[p] - (luma[p-1]+luma[p+1]+luma[p-width]+luma[p+width])/4;
                detail = mode==='magic' || book || board || mono
                    ? Math.max(-22,Math.min(22,edge*scanDetailGains[Math.min(15,Math.floor(Math.abs(edge)/2))]))
                    : Math.abs(edge) < 4 ? -edge * 0.4 : Math.max(-18, Math.min(18, edge * 0.38));
            }
            // Roll off the highlight boost on pale ink so it survives bright reflections.
            const boosted = (gray - 128) * contrast + 128;
            const tone = !natural && !binary && gray>190
                ? Math.min(boosted,255-(255-gray)*.83)+detail
                : boosted+detail;
            if (binary || mono) {
                data[i] = data[i+1] = data[i+2] = binary ? (tone >= 187 ? 255 : 0) : tone;
            } else {
                data[i] = tone + saturation * (r-gray);
                data[i+1] = tone + saturation * (g-gray);
                data[i+2] = tone + saturation * (b-gray);
            }
        }
    }
}
