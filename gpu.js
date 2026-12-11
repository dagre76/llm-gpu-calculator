/* Studio Greco Ingegneria — LLM GPU calculator.
   Runs entirely in the visitor's browser: nothing is sent anywhere. */
(function () {
    'use strict';
    const root = document.getElementById('gpu-calc');
    if (!root) return;
    const it = document.documentElement.lang !== 'en';

    // Typical architectures. kv = KV-cache size per token at 16 bit, in KB
    const MODELS = {
        s3: { p: 3.8, a: 3.8, kv: 112 },
        s8: { p: 8.0, a: 8.0, kv: 128 },
        s14: { p: 14.7, a: 14.7, kv: 192 },
        s32: { p: 32.5, a: 32.5, kv: 256 },
        s70: { p: 70.6, a: 70.6, kv: 320 },
        moe30: { p: 30.5, a: 3.3, kv: 96 },
        moe120: { p: 117, a: 5.1, kv: 72 },
        moe235: { p: 235, a: 22, kv: 188 }
    };
    // Bytes per parameter, including quantization scales
    const PRECISION = { '16': 2.0, '8': 1.06, '6': 0.82, '5': 0.69, '4': 0.56 };
    // GPU classes: memory (GB) and memory bandwidth (GB/s)
    const GPUS = [
        { it: 'GPU consumer da 16 GB', en: 'Consumer GPU, 16 GB', mem: 16, bw: 900 },
        { it: 'GPU consumer da 24 GB', en: 'Consumer GPU, 24 GB', mem: 24, bw: 1000 },
        { it: 'GPU consumer da 32 GB', en: 'Consumer GPU, 32 GB', mem: 32, bw: 1790 },
        { it: 'GPU workstation da 48 GB', en: 'Workstation GPU, 48 GB', mem: 48, bw: 960 },
        { it: 'GPU data center da 80 GB', en: 'Data center GPU, 80 GB', mem: 80, bw: 3350 },
        { it: 'GPU workstation da 96 GB', en: 'Workstation GPU, 96 GB', mem: 96, bw: 1790 },
        { it: 'GPU data center da 141 GB', en: 'Data center GPU, 141 GB', mem: 141, bw: 4800 },
        { it: 'GPU data center da 180 GB', en: 'Data center GPU, 180 GB', mem: 180, bw: 8000 }
    ];
    const T = it ? {
        gpu: n => n === 1 ? '1 GPU' : n + ' GPU',
        speed: 'tok/s', none: 'Nessuna configurazione fino a 8 GPU: servono più nodi o un modello più piccolo.',
        min: 'consigliata', w: 'Pesi del modello', kv: 'Cache KV (contesto)', sys: 'Sistema e attivazioni',
        users: n => n === 1 ? '1 utente' : n + ' utenti', tok: 'token'
    } : {
        gpu: n => n === 1 ? '1 GPU' : n + ' GPUs',
        speed: 'tok/s', none: 'No configuration up to 8 GPUs: you need several nodes or a smaller model.',
        min: 'suggested', w: 'Model weights', kv: 'KV cache (context)', sys: 'Runtime and activations',
        users: n => n === 1 ? '1 user' : n + ' users', tok: 'tokens'
    };

    const $ = id => document.getElementById(id);
    const el = {
        model: $('gc-model'), custom: $('gc-custom'), params: $('gc-params'), active: $('gc-active'),
        prec: $('gc-prec'), ctx: $('gc-ctx'), users: $('gc-users'), usersOut: $('gc-users-out'), kv8: $('gc-kv8'),
        total: $('gc-total'), bar: $('gc-bar'), legend: $('gc-legend'), list: $('gc-list')
    };
    const fmt = (x, d) => x.toLocaleString(it ? 'it-IT' : 'en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });

    // KV cache per token for a custom dense model: interpolate the typical architectures
    function kvFor(p) {
        const pts = [[3.8, 112], [8, 128], [14.7, 192], [32.5, 256], [70.6, 320], [123, 360], [405, 504]];
        if (p <= pts[0][0]) return pts[0][1] * p / pts[0][0];
        for (let i = 1; i < pts.length; i++) {
            if (p <= pts[i][0]) {
                const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
                return y0 + (y1 - y0) * (p - x0) / (x1 - x0);
            }
        }
        return pts[pts.length - 1][1];
    }

    function model() {
        if (el.model.value !== 'custom') return MODELS[el.model.value];
        const p = Math.min(Math.max(parseFloat(el.params.value) || 8, 0.5), 2000);
        let a = parseFloat(el.active.value);
        if (!(a > 0) || a > p) a = p;
        return { p, a, kv: a < p ? kvFor(p) * 0.5 : kvFor(p) };
    }

    function update() {
        el.custom.hidden = el.model.value !== 'custom';
        const m = model();
        const bpp = PRECISION[el.prec.value];
        const ctx = parseInt(el.ctx.value, 10);
        const users = parseInt(el.users.value, 10);
        el.usersOut.textContent = T.users(users);

        const weights = m.p * bpp;
        const kv = m.kv * 1024 * (el.kv8.checked ? 0.5 : 1) * ctx * users / 1e9;
        const sys = 1.5 + 0.08 * (weights + kv);
        const total = weights + kv + sys;

        el.total.textContent = fmt(total, total < 100 ? 1 : 0);
        const parts = [[weights, 'w'], [kv, 'kv'], [sys, 'sys']];
        el.bar.innerHTML = parts.map(([v, k]) => `<span class="gc-seg gc-${k}" style="width:${(100 * v / total).toFixed(2)}%"></span>`).join('');
        el.legend.innerHTML = parts.map(([v, k]) =>
            `<li><span class="gc-dot gc-${k}"></span>${T[k]}<b>${fmt(v, v < 10 ? 1 : 0)} GB</b></li>`).join('');

        // Smallest power-of-two number of GPUs of each class that holds the model
        const rows = [];
        GPUS.forEach(g => {
            let n = Math.ceil(total / (g.mem * 0.92));
            n = n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 8 ? 8 : 0;
            if (!n) return;
            const speed = 0.6 * n * g.bw * (n > 1 ? 0.7 : 1) / (m.a * bpp * 1.3 + 0.5);
            rows.push({ g, n, vram: n * g.mem, speed });
        });
        rows.sort((x, y) => x.n - y.n || x.vram - y.vram);
        if (!rows.length) {
            el.list.innerHTML = `<li class="gc-none">${T.none}</li>`;
            return;
        }
        el.list.innerHTML = rows.slice(0, 5).map((r, i) =>
            `<li${i === 0 ? ' class="gc-best"' : ''}><span class="gc-n">${T.gpu(r.n)}</span>` +
            `<span class="gc-name">${it ? r.g.it : r.g.en}${i === 0 ? ` <em>${T.min}</em>` : ''}</span>` +
            `<span class="gc-speed">${r.speed >= 300 ? '300+' : '~' + fmt(r.speed, 0)} ${T.speed}</span></li>`).join('');
    }

    root.addEventListener('input', update);
    root.addEventListener('change', update);
    update();
})();
