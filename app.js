/* =========================================
   visionOS UI & Math Logic Suite
   ========================================= */

const copyIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 1H4C2.9 1 2 1.9 2 3V17H4V3H16V1ZM19 5H8C6.9 5 6 5.9 6 7V21C6 22.1 6.9 23 8 23H19C20.1 23 21 22.1 21 21V7C21 5.9 20.1 5 19 5ZM19 21H8V7H19V21Z"/></svg>`;
const checkIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 16.2L4.8 12L3.4 13.4L9 19L21 7L19.6 5.6L9 16.2Z"/></svg>`;

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

// --- 1. Тактильный всплеск (Ripples при клике и нажатии) ---
function spawnRipple(el, clientX, clientY) {
    if (!el || reducedMotionQuery.matches) return;
    const rect = el.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const x = typeof clientX === 'number' ? clientX - rect.left : rect.width / 2;
    const y = typeof clientY === 'number' ? clientY - rect.top : rect.height / 2;

    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${x}px`;
    ripple.style.top = `${y}px`;
    ripple.style.marginLeft = `${-size / 2}px`;
    ripple.style.marginTop = `${-size / 2}px`;

    el.appendChild(ripple);
    setTimeout(() => ripple.remove(), 520);
}

document.querySelectorAll('.stepper-btn, .golden-ratio-btn, .tap-tempo-btn, .faq-toggle-btn').forEach(btn => {
    btn.addEventListener('pointerdown', function (e) {
        if (e.button !== undefined && e.button !== 0) return;
        spawnRipple(this, e.clientX, e.clientY);
    });
});

// --- 2. Делегированный обработчик копирования ---
function copyTextFallback(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    let ok = false;
    try {
        ok = document.execCommand('copy');
    } catch (_) {
        ok = false;
    }
    textarea.remove();
    return ok;
}

function showCopiedState(btn) {
    btn.innerHTML = checkIcon;
    btn.classList.add('copied');
    clearTimeout(btn._copyTimer);
    btn._copyTimer = setTimeout(() => {
        btn.innerHTML = copyIcon;
        btn.classList.remove('copied');
    }, 1500);
}

document.addEventListener('click', (e) => {
    const btn = e.target.closest('.copy-btn');
    if (!btn) return;
    e.stopPropagation();

    const value = btn.getAttribute('data-value');
    if (!value) return;

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(value).then(() => {
            showCopiedState(btn);
        }).catch(() => {
            if (copyTextFallback(value)) showCopiedState(btn);
        });
    } else if (copyTextFallback(value)) {
        showCopiedState(btn);
    }
});

// --- DOM Элементы ---
const bpmInput = document.getElementById('bpmInput');
const bpmSlider = document.getElementById('bpmSlider');
const decBtn = document.getElementById('decBtn');
const incBtn = document.getElementById('incBtn');
const tapTempoBtn = document.getElementById('tapTempoBtn');
const reverbTableBody = document.getElementById('reverbTableBody');
const delayTableBody = document.getElementById('delayTableBody');
const compressorTableBody = document.getElementById('compressorTableBody');
const goldenRatioBtn = document.getElementById('goldenRatioBtn');

// --- Базовые константы ---
const MIN_BPM = 20;
const MAX_BPM = 300;
const BASE_BPM = 120;
const PHI = 1.6180339887;

const REVERB_PRESETS = [
    { name: 'Hall', preDelay: 62.5, totalTime: 4000 },
    { name: 'Large Room', preDelay: 31.25, totalTime: 2000 },
    { name: 'Small Room', preDelay: 15.63, totalTime: 1000 },
    { name: 'Tight Ambient', preDelay: 3.91, totalTime: 500 }
];

const DELAY_DIVISIONS = [
    { name: '1/1', straight: 2000, dotted: 3000, triplet: 1333.33 },
    { name: '1/2', straight: 1000, dotted: 1500, triplet: 666.67 },
    { name: '1/4', straight: 500, dotted: 750, triplet: 333.33 },
    { name: '1/8', straight: 250, dotted: 375, triplet: 166.67 },
    { name: '1/16', straight: 125, dotted: 187.5, triplet: 83.33 },
    { name: '1/32', straight: 62.5, dotted: 93.75, triplet: 41.67 },
    { name: '1/64', straight: 31.25, dotted: 46.88, triplet: 20.83 },
    { name: '1/128', straight: 15.63, dotted: 23.44, triplet: 10.42 }
];

const COMPRESSOR_PRESETS = [
    { name: 'Fast / Peak', focus: '1/16 Note', attackDiv: 16, releaseMul: 0.25 },
    { name: 'Musical / Transient', focus: '1/8 Note', attackDiv: 8, releaseMul: 0.5 },
    { name: 'Punchy / Sidechain', focus: '1/4 Note', attackDiv: 4, releaseMul: 1 },
    { name: 'Smooth / Bus Pad', focus: '1/2 Note', attackDiv: 4 / 1.5, releaseMul: 2 }
];

let currentBpm = BASE_BPM;
let isGoldenRatio = false;
let tablesInitialized = false;

const reverbRows = [];
const delayRows = [];
const compressorRows = [];

// ==========================================
// 3. ЛОГИКА ИНТЕРФЕЙСА И РАСЧЕТОВ
// ==========================================
function clampBpm(v) {
    return Number.isNaN(v) ? currentBpm : Math.min(MAX_BPM, Math.max(MIN_BPM, v));
}

function updateSliderFill(bpm) {
    const pct = ((bpm - MIN_BPM) / (MAX_BPM - MIN_BPM)) * 100;
    document.documentElement.style.setProperty('--slider-val', `${pct.toFixed(1)}%`);
}

function buildValueCellMarkup(label, unit, withHz = false) {
    const hzMarkup = withHz ? ' <span class="hz-value"></span>' : '';
    return `<td data-label="${label}">
        <div class="td-content">
            <div class="val-group">
                <span class="main-val"></span>
                <span class="sub-val">${unit}${hzMarkup}</span>
            </div>
            <button type="button" class="copy-pill copy-btn" data-value="" title="Copy" aria-label="Copy">${copyIcon}</button>
        </div>
    </td>`;
}

function extractCellRef(td, unit) {
    return {
        unit,
        mainEl: td.querySelector('.main-val'),
        hzEl: td.querySelector('.hz-value'),
        btnEl: td.querySelector('.copy-btn')
    };
}

function updateCellRef(ref, formattedValue, hzText = '') {
    ref.mainEl.textContent = formattedValue;
    if (ref.hzEl) {
        ref.hzEl.textContent = hzText;
    }
    ref.btnEl.setAttribute('data-value', formattedValue);
    ref.btnEl.setAttribute('aria-label', `Copy ${formattedValue} ${ref.unit}`);
}

// Однократное построение скелета таблиц для быстрого обновления без пересоздания DOM
function initTables() {
    if (tablesInitialized) return;

    if (reverbTableBody) {
        reverbTableBody.innerHTML = REVERB_PRESETS.map((preset) => `<tr>
            <td>${preset.name}</td>
            ${buildValueCellMarkup('Pre-Delay', 'ms')}
            ${buildValueCellMarkup('Decay Time', 's')}
            ${buildValueCellMarkup('Total Extent', 'ms')}
        </tr>`).join('');

        reverbTableBody.querySelectorAll('tr').forEach((tr) => {
            const cells = tr.querySelectorAll('td');
            reverbRows.push({
                pre: extractCellRef(cells[1], 'ms'),
                decay: extractCellRef(cells[2], 's'),
                total: extractCellRef(cells[3], 'ms')
            });
        });
    }

    if (delayTableBody) {
        delayTableBody.innerHTML = DELAY_DIVISIONS.map((div) => `<tr>
            <td>${div.name}</td>
            ${buildValueCellMarkup('Straight', 'ms', true)}
            ${buildValueCellMarkup('Dotted', 'ms', true)}
            ${buildValueCellMarkup('Triplet', 'ms', true)}
        </tr>`).join('');

        delayTableBody.querySelectorAll('tr').forEach((tr) => {
            const cells = tr.querySelectorAll('td');
            delayRows.push({
                straight: extractCellRef(cells[1], 'ms'),
                dotted: extractCellRef(cells[2], 'ms'),
                triplet: extractCellRef(cells[3], 'ms')
            });
        });
    }

    if (compressorTableBody) {
        compressorTableBody.innerHTML = COMPRESSOR_PRESETS.map((preset) => `<tr>
            <td>${preset.name}</td>
            ${buildValueCellMarkup('Attack Time', 'ms')}
            ${buildValueCellMarkup('Release Time', 'ms')}
            <td class="focus-cell"><span class="focus-tag">${preset.focus}</span></td>
        </tr>`).join('');

        compressorTableBody.querySelectorAll('tr').forEach((tr) => {
            const cells = tr.querySelectorAll('td');
            compressorRows.push({
                attack: extractCellRef(cells[1], 'ms'),
                release: extractCellRef(cells[2], 'ms')
            });
        });
    }

    tablesInitialized = true;
}

// --- Расчет компрессора ---
function calculateCompressor(bpm) {
    const quarterMs = 60000 / bpm;
    for (let i = 0; i < COMPRESSOR_PRESETS.length; i++) {
        const preset = COMPRESSOR_PRESETS[i];
        const row = compressorRows[i];
        if (!row) continue;
        updateCellRef(row.attack, (quarterMs / preset.attackDiv).toFixed(2));
        updateCellRef(row.release, (quarterMs * preset.releaseMul).toFixed(2));
    }
}

// --- Главный перерасчет всех таблиц ---
function calculateAll(bpm) {
    initTables();
    const factor = BASE_BPM / bpm;
    updateSliderFill(bpm);

    calculateCompressor(bpm);

    for (let i = 0; i < REVERB_PRESETS.length; i++) {
        const preset = REVERB_PRESETS[i];
        const row = reverbRows[i];
        if (!row) continue;

        let preMs = preset.preDelay * factor;
        let totalMs = preset.totalTime * factor;
        if (isGoldenRatio) {
            preMs /= PHI;
            totalMs *= PHI;
        }
        const decaySec = (totalMs - preMs) / 1000;

        updateCellRef(row.pre, preMs.toFixed(2));
        updateCellRef(row.decay, decaySec.toFixed(3));
        updateCellRef(row.total, totalMs.toFixed(2));
    }

    for (let i = 0; i < DELAY_DIVISIONS.length; i++) {
        const div = DELAY_DIVISIONS[i];
        const row = delayRows[i];
        if (!row) continue;

        let normMs = div.straight * factor;
        let dotMs = div.dotted * factor;
        let tripMs = div.triplet * factor;
        if (isGoldenRatio) {
            normMs *= PHI;
            dotMs *= PHI;
            tripMs *= PHI;
        }

        updateCellRef(row.straight, normMs.toFixed(2), `/${(1000 / normMs).toFixed(1)}Hz`);
        updateCellRef(row.dotted, dotMs.toFixed(2), `/${(1000 / dotMs).toFixed(1)}Hz`);
        updateCellRef(row.triplet, tripMs.toFixed(2), `/${(1000 / tripMs).toFixed(1)}Hz`);
    }
}

function applyBpm(bpm, opts = {}) {
    const {
        syncSlider = true,
        syncInput = true,
        force = false
    } = opts;

    const changed = bpm !== currentBpm;
    currentBpm = bpm;

    if (syncInput && bpmInput) bpmInput.value = bpm;
    if (syncSlider && bpmSlider) bpmSlider.value = bpm;

    if (changed || force || !tablesInitialized) {
        calculateAll(bpm);
    }
}

// --- Tap Tempo (мышь, тач и клавиша Space) ---
const TAP_RESET_MS = 3100;
const MIN_TAP_INTERVAL_MS = 100;
const MAX_TAP_HISTORY = 8;
let tapTimestamps = [];
let tapPulseTimer = null;
let tapResetTimer = null;
let lastTapPointerDownTs = 0;

function resetTapTempo() {
    tapTimestamps = [];
    clearTimeout(tapResetTimer);
}

function triggerTapVisual(withCenteredRipple = false) {
    if (!tapTempoBtn) return;
    tapTempoBtn.classList.remove('is-tapping');
    void tapTempoBtn.offsetWidth;
    tapTempoBtn.classList.add('is-tapping');

    if (withCenteredRipple) {
        spawnRipple(tapTempoBtn);
    }

    clearTimeout(tapPulseTimer);
    tapPulseTimer = setTimeout(() => {
        tapTempoBtn.classList.remove('is-tapping');
    }, 220);
}

function handleTapTempo(withCenteredRipple = false) {
    const now = performance.now();

    if (tapTimestamps.length > 0 && now - tapTimestamps[tapTimestamps.length - 1] > TAP_RESET_MS) {
        tapTimestamps = [];
    }

    if (tapTimestamps.length > 0 && now - tapTimestamps[tapTimestamps.length - 1] < MIN_TAP_INTERVAL_MS) {
        return;
    }

    tapTimestamps.push(now);
    if (tapTimestamps.length > MAX_TAP_HISTORY) {
        tapTimestamps.shift();
    }

    triggerTapVisual(withCenteredRipple);

    clearTimeout(tapResetTimer);
    tapResetTimer = setTimeout(resetTapTempo, TAP_RESET_MS);

    if (tapTimestamps.length >= 2) {
        let totalInterval = 0;
        for (let i = 1; i < tapTimestamps.length; i++) {
            totalInterval += tapTimestamps[i] - tapTimestamps[i - 1];
        }
        const avgInterval = totalInterval / (tapTimestamps.length - 1);
        const tappedBpm = clampBpm(Math.round(60000 / avgInterval));
        applyBpm(tappedBpm, { syncSlider: true, syncInput: true });
    }
}

if (tapTempoBtn) {
    tapTempoBtn.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        lastTapPointerDownTs = performance.now();
        handleTapTempo(false);
    });

    tapTempoBtn.addEventListener('click', (e) => {
        // Пропускаем дублирующий click, если нажатие уже обработано на pointerdown
        if (e.detail > 0 && performance.now() - lastTapPointerDownTs < 1000) {
            return;
        }
        handleTapTempo(e.detail === 0);
    });
}

document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' && e.key !== ' ') return;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;

    const target = e.target;
    if (target && (
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable ||
        target.tagName === 'A' ||
        (target.tagName === 'SUMMARY' && target.matches(':focus-visible')) ||
        (target.tagName === 'INPUT' && target.type !== 'range')
    )) {
        return;
    }

    e.preventDefault();
    handleTapTempo(true);
});

// --- Управление BPM ---
if (bpmInput) {
    bpmInput.addEventListener('input', () => {
        if (bpmInput.value) {
            resetTapTempo();
            applyBpm(clampBpm(parseFloat(bpmInput.value)), { syncInput: false, syncSlider: true });
        }
    });

    const commitInput = () => {
        const parsed = Math.round(parseFloat(bpmInput.value));
        applyBpm(clampBpm(parsed), { syncInput: true, syncSlider: true, force: true });
    };

    bpmInput.addEventListener('blur', commitInput);
    bpmInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            commitInput();
            bpmInput.blur();
        }
    });
}

if (bpmSlider) {
    const onSliderUpdate = () => {
        resetTapTempo();
        applyBpm(parseFloat(bpmSlider.value), { syncSlider: false, syncInput: true });
    };
    bpmSlider.addEventListener('input', onSliderUpdate);
    bpmSlider.addEventListener('change', onSliderUpdate);
}

if (decBtn) {
    decBtn.addEventListener('click', () => {
        resetTapTempo();
        applyBpm(clampBpm(Math.round(currentBpm) - 1), { syncSlider: true, syncInput: true });
    });
}

if (incBtn) {
    incBtn.addEventListener('click', () => {
        resetTapTempo();
        applyBpm(clampBpm(Math.round(currentBpm) + 1), { syncInput: true, syncSlider: true });
    });
}

// --- Golden Ratio ---
if (goldenRatioBtn) {
    goldenRatioBtn.addEventListener('click', () => {
        isGoldenRatio = !isGoldenRatio;
        goldenRatioBtn.classList.toggle('active', isGoldenRatio);
        goldenRatioBtn.setAttribute('aria-pressed', String(isGoldenRatio));
        calculateAll(currentBpm);
    });
}

// Инициализация при загрузке
document.addEventListener('DOMContentLoaded', () => {
    applyBpm(BASE_BPM, { syncSlider: true, syncInput: true, force: true });
});
