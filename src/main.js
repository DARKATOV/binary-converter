import {
  parse, format, divisionSteps, multiplicationSteps, fractionToDecimal,
  toTwos, fromTwos, fitWidth, toBigInt, BASE_NAMES,
} from './convert.js';
import { decode, FORMATS, roundingError } from './ieee754.js';

const $ = (s) => document.querySelector(s);

let value = null; // parsed value
let base = 10;

// ---------- reading the input ----------
function currentBase() {
  const sel = $('#base').value;
  if (sel !== 'other') return Number(sel);
  const b = Number($('#custom').value);
  return Number.isInteger(b) && b >= 2 && b <= 36 ? b : NaN;
}

function update({ push = true } = {}) {
  const err = $('#num-error');
  const input = $('#num');
  base = currentBase();
  try {
    if (Number.isNaN(base)) throw new RangeError('La base debe ser un número entero entre 2 y 36.');
    value = parse(input.value, base);
    err.hidden = true;
    input.removeAttribute('aria-invalid');
  } catch (e) {
    err.textContent = e.message;
    err.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    return;
  }
  renderBoard();
  renderResults();
  renderSteps();
  renderTwos();
  renderIEEE();
  if (push) {
    const q = new URLSearchParams({ n: input.value.trim(), b: String(base) });
    history.replaceState(null, '', `?${q}`);
  }
}

// ---------- digits with repeating block and nibble groups ----------
function digitsNode(r, b) {
  const frag = document.createDocumentFragment();
  const group = b === 2 || b === 16 ? 4 : 0;
  const grouped = (s, fromRight) => {
    if (!group || s.length <= group) return s;
    const out = [];
    if (fromRight) for (let i = s.length; i > 0; i -= group) out.unshift(s.slice(Math.max(0, i - group), i));
    else for (let i = 0; i < s.length; i += group) out.push(s.slice(i, i + group));
    return out.join(' ');
  };
  frag.append(r.sign + grouped(r.int, true));
  if (r.frac) {
    const fixed = r.repeat >= 0 ? r.frac.slice(0, r.repeat) : r.frac;
    frag.append(`,${grouped(fixed, false)}`);
    if (r.repeat >= 0) {
      const rep = document.createElement('span');
      rep.className = 'rep';
      rep.title = 'Cifras que se repiten sin fin';
      rep.textContent = r.frac.slice(r.repeat);
      frag.append(rep);
    }
    if (r.truncated) frag.append('…');
  }
  return frag;
}

function renderResults() {
  const dl = $('#results');
  dl.replaceChildren();
  const extra = Number($('#extra').value);
  const bases = [2, 8, 10, 16];
  if (Number.isInteger(extra) && extra >= 2 && extra <= 36 && !bases.includes(extra)) bases.push(extra);
  for (const b of bases) {
    const r = format(value, b, 64);
    const dt = document.createElement('dt');
    dt.textContent = BASE_NAMES[b] ? capital(BASE_NAMES[b]) : `Base ${b}`;
    const small = document.createElement('small');
    small.textContent = `base ${b}${b === base ? ' · la que escribiste' : ''}`;
    dt.append(small);
    const dd = document.createElement('dd');
    dd.className = 'val';
    dd.append(digitsNode(r, b));
    const act = document.createElement('dd');
    act.className = 'act';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy';
    btn.textContent = 'Copiar';
    btn.setAttribute('aria-label', `Copiar el número en base ${b}`);
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(r.text);
        btn.textContent = 'Copiado';
        btn.dataset.done = '';
        setTimeout(() => { btn.textContent = 'Copiar'; delete btn.dataset.done; }, 1500);
      } catch {
        btn.textContent = 'No se pudo copiar';
      }
    });
    act.append(btn);
    dl.append(dt, dd, act);
  }
}

const capital = (s) => s[0].toUpperCase() + s.slice(1);
const sup = (n) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);

// ---------- bit board ----------
function chosenWidth() {
  return document.querySelector('input[name=w]:checked').value;
}

function renderBoard() {
  const box = $('#bits');
  const hint = $('#board-hint');
  box.replaceChildren();
  const hasFrac = value.num !== 0n;
  const n = toBigInt(value);
  const w = chosenWidth();
  let bitsStr;
  let signed;
  if (w === 'auto' && n >= 0n) {
    signed = false;
    const raw = value.int.toString(2);
    bitsStr = raw.padStart(Math.ceil(raw.length / 4) * 4, '0');
  } else {
    signed = true;
    const width = w === 'auto' ? fitWidth(n) : Number(w);
    if (width === null) {
      hint.textContent = 'El número es demasiado grande para mostrarlo en el tablero (más de 128 bits con signo).';
      return;
    }
    try {
      bitsStr = toTwos(n, width);
    } catch (e) {
      hint.textContent = `${e.message} Elige un ancho mayor.`;
      return;
    }
  }
  if (bitsStr.length > 128) {
    hint.textContent = `Son ${bitsStr.length} bits: demasiados para el tablero. El resultado completo está debajo.`;
    return;
  }
  hint.textContent = hasFrac
    ? 'El tablero muestra la parte entera. Quita los decimales para poder cambiar los bits.'
    : signed
      ? `Complemento a dos con ${bitsStr.length} bits: el primer bit es el signo y vale −2${sup(bitsStr.length - 1)}. Pulsa un bit para cambiarlo.`
      : 'Pulsa un bit para cambiarlo de 0 a 1. Debajo de cada bit, lo que vale.';
  box.classList.toggle('dense', bitsStr.length > 16);
  const len = bitsStr.length;
  for (let start = 0; start < len; start += 4) {
    const nib = document.createElement('div');
    nib.className = 'nibble';
    for (let i = start; i < Math.min(start + 4, len); i++) {
      const pos = len - 1 - i;
      const on = bitsStr[i] === '1';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `bit${signed && i === 0 ? ' sign' : ''}`;
      b.setAttribute('aria-pressed', String(on));
      b.disabled = hasFrac;
      const weight = signed && i === 0 ? `−2${sup(pos)}` : `2${sup(pos)}`;
      b.setAttribute('aria-label', `Bit ${pos}, vale ${weight}, ${on ? 'activado' : 'desactivado'}`);
      const face = document.createElement('b');
      face.textContent = on ? '1' : '0';
      const place = document.createElement('small');
      place.textContent = pos < 16 ? `${signed && i === 0 ? '−' : ''}${2 ** pos}` : `${signed && i === 0 ? '−' : ''}2${sup(pos)}`;
      b.append(face, place);
      b.addEventListener('click', () => flip(bitsStr, i, signed));
      nib.append(b);
    }
    box.append(nib);
  }
}

function flip(bitsStr, i, signed) {
  const next = bitsStr.slice(0, i) + (bitsStr[i] === '1' ? '0' : '1') + bitsStr.slice(i + 1);
  const n = signed ? fromTwos(next) : BigInt(`0b${next}`);
  const v = { neg: n < 0n, int: n < 0n ? -n : n, num: 0n, den: 1n };
  $('#num').value = format(v, base).text;
  update();
  const buttons = [...document.querySelectorAll('.bit')];
  buttons[i]?.focus();
}

// ---------- step by step ----------
function renderSteps() {
  const box = $('#steps');
  box.replaceChildren();
  const div = divisionSteps(value.int, 2);
  const MAX = 24;
  const t = document.createElement('table');
  t.innerHTML = '<thead><tr><th scope="col">Dividendo</th><th scope="col">÷ 2 =</th><th scope="col">Resto</th></tr></thead>';
  const body = t.createTBody();
  div.slice(0, MAX).forEach((s) => {
    const tr = body.insertRow();
    tr.insertCell().textContent = s.dividend.toString();
    tr.insertCell().textContent = s.quotient.toString();
    const c = tr.insertCell();
    c.className = 'digit';
    c.textContent = s.digit;
  });
  if (div.length > MAX) {
    const tr = body.insertRow();
    tr.className = 'err';
    const c = tr.insertCell();
    c.colSpan = 3;
    c.textContent = `… y ${div.length - MAX} divisiones más.`;
  }
  const intro = document.createElement('p');
  intro.className = 'hint';
  intro.textContent = 'Parte entera: divide entre 2 hasta llegar a 0 y lee los restos de abajo arriba.';
  const read = document.createElement('p');
  read.className = 'read';
  read.innerHTML = 'Parte entera en binario: <b></b>';
  read.querySelector('b').textContent = value.int.toString(2);
  const wrap = document.createElement('div');
  wrap.className = 'scroll';
  wrap.append(t);
  box.append(intro, wrap, read);

  if (value.num !== 0n) {
    const { steps, repeats, more } = multiplicationSteps(value.num, value.den, 2, 12);
    const p = document.createElement('p');
    p.className = 'hint';
    p.textContent = 'Parte decimal: multiplica por 2 y quédate con la cifra entera, de arriba abajo.';
    const t2 = document.createElement('table');
    t2.innerHTML = '<thead><tr><th scope="col">Fracción</th><th scope="col">× 2 =</th><th scope="col">Cifra</th></tr></thead>';
    const b2 = t2.createTBody();
    for (const s of steps) {
      const tr = b2.insertRow();
      tr.insertCell().textContent = fractionToDecimal(s.num, s.den).replace('.', ',');
      tr.insertCell().textContent = fractionToDecimal(s.productNum, s.den).replace('.', ',');
      const c = tr.insertCell();
      c.className = 'digit';
      c.textContent = s.digit;
    }
    const note = document.createElement('p');
    note.className = 'read';
    note.textContent = repeats
      ? 'La fracción vuelve a un valor que ya salió: a partir de ahí las cifras se repiten para siempre.'
      : more ? 'Sigue sin terminar; arriba ves el resultado con más cifras.' : 'La fracción llega a 0: el binario es exacto.';
    const w2 = document.createElement('div');
    w2.className = 'scroll';
    w2.append(t2);
    box.append(p, w2, note);
  }
}

// ---------- two's complement ----------
function renderTwos() {
  const box = $('#twos');
  box.replaceChildren();
  if (value.num !== 0n) {
    const p = document.createElement('p');
    p.textContent = 'Solo se aplica a números enteros.';
    box.append(p);
    return;
  }
  const n = toBigInt(value);
  const t = document.createElement('table');
  t.innerHTML = '<thead><tr><th scope="col">Bits</th><th scope="col">Representación</th></tr></thead>';
  const body = t.createTBody();
  for (const w of [8, 16, 32, 64]) {
    const tr = body.insertRow();
    tr.insertCell().textContent = String(w);
    const c = tr.insertCell();
    try {
      c.textContent = toTwos(n, w).match(/.{4}/g).join(' ');
      c.style.textAlign = 'left';
    } catch {
      tr.className = 'err';
      c.textContent = 'No cabe con signo';
    }
  }
  const wrap = document.createElement('div');
  wrap.className = 'scroll';
  wrap.append(t);
  box.append(wrap);
  if (n < 0n) {
    const p = document.createElement('p');
    p.className = 'read';
    p.textContent = 'Para un negativo: escribe el positivo en binario, invierte todos los bits y suma 1.';
    box.append(p);
  }
}

// ---------- IEEE 754 ----------
function toNumber(v) {
  const r = format(v, 10, 40);
  let frac = r.frac;
  if (r.repeat >= 0) {
    const rep = r.frac.slice(r.repeat);
    while (frac.length < 40) frac += rep;
  }
  return Number(`${r.sign}${r.int}${frac ? `.${frac}` : ''}`);
}

function renderIEEE() {
  const box = $('#ieee');
  box.replaceChildren();
  const x = toNumber(value);
  for (const width of [32, 64]) {
    const f = FORMATS[width];
    const d = decode(x, width);
    const sec = document.createElement('div');
    sec.className = 'float';
    const h = document.createElement('h3');
    h.textContent = `${f.name}: ${width} bits`;
    const strip = document.createElement('div');
    strip.className = 'strip';
    strip.setAttribute('aria-label', `Bits: ${d.bits}`);
    [...d.bits].forEach((bit, i) => {
      const s = document.createElement('span');
      s.className = i === 0 ? 's' : i <= f.exp ? 'e' : 'f';
      s.textContent = bit;
      strip.append(s);
    });
    const fields = document.createElement('dl');
    fields.className = 'fields';
    const add = (label, text, color) => {
      const div = document.createElement('div');
      const dt = document.createElement('dt');
      dt.textContent = label;
      if (color) dt.style.setProperty('--c', color);
      const dd = document.createElement('dd');
      dd.textContent = text;
      div.append(dt, dd);
      fields.append(div);
    };
    add('Signo', d.sign === '0' ? '0 → positivo' : '1 → negativo', 'var(--sign)');
    const expText = {
      normal: `${d.exponent} = ${d.biased} − ${f.bias} = ${d.unbiased}`,
      subnormal: `todo ceros: número subnormal, exponente ${d.unbiased}`,
      zero: 'todo ceros: cero',
      infinity: 'todo unos: infinito',
      nan: 'todo unos: NaN (no es un número)',
    }[d.kind];
    add('Exponente', expText, 'var(--exp)');
    add('Mantisa', d.kind === 'normal' ? `1,${d.fraction.replace(/0+$/, '') || '0'}₂` : `0,${d.fraction.replace(/0+$/, '') || '0'}₂`, 'var(--on)');
    add('Hexadecimal', `0x${d.hex}`, '');
    const shown = Number.isFinite(d.stored) ? String(Number(d.stored.toPrecision(width === 32 ? 9 : 17))).replace('.', ',') : String(d.stored);
    add('Valor guardado', shown);
    const err = roundingError(value, d.stored);
    add('Error de redondeo', Number.isNaN(err) ? 'no aplica' : err === 0 ? 'ninguno: se guarda exacto' : `${err.toExponential(3).replace('.', ',')} (no es exacto en binario)`);
    sec.append(h, strip, fields);
    box.append(sec);
  }
}

// ---------- wiring ----------
$('#form').addEventListener('submit', (e) => { e.preventDefault(); update(); });
$('#num').addEventListener('input', () => update());
$('#base').addEventListener('change', () => {
  $('#custom-wrap').hidden = $('#base').value !== 'other';
  update();
});
$('#custom').addEventListener('input', () => update());
$('#extra').addEventListener('input', () => value && renderResults());
document.querySelectorAll('input[name=w]').forEach((r) => r.addEventListener('change', () => value && renderBoard()));

(function init() {
  const q = new URLSearchParams(location.search);
  const b = Number(q.get('b'));
  if (q.has('n')) $('#num').value = q.get('n');
  if ([2, 8, 10, 16].includes(b)) $('#base').value = String(b);
  else if (b >= 2 && b <= 36) {
    $('#base').value = 'other';
    $('#custom').value = String(b);
    $('#custom-wrap').hidden = false;
  }
  update({ push: false });
}());
