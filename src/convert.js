// Exact base conversion with BigInt: integers of any size and fractions as rationals,
// so repeating digits are detected instead of being rounded away.

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const BASE_NAMES = { 2: 'binario', 8: 'octal', 10: 'decimal', 16: 'hexadecimal' };

/**
 * Parses text written in `base` (2–36). Accepts a sign, a comma or dot as radix point,
 * spaces/underscores as group separators and the prefixes 0b, 0o and 0x when they match the base.
 * Returns { neg, int, num, den } where the value is ±(int + num/den).
 */
export function parse(text, base = 10) {
  if (!Number.isInteger(base) || base < 2 || base > 36) throw new RangeError('La base debe estar entre 2 y 36.');
  let s = String(text).trim().replace(/[\s_]/g, '').toUpperCase();
  if (s === '') throw new SyntaxError('Escribe un número.');
  let neg = false;
  if (s[0] === '-' || s[0] === '+') {
    neg = s[0] === '-';
    s = s.slice(1);
  }
  const prefix = { 2: '0B', 8: '0O', 16: '0X' }[base];
  if (prefix && s.startsWith(prefix)) s = s.slice(2);
  const parts = s.split(/[.,]/);
  if (parts.length > 2 || (parts[0] === '' && (parts[1] ?? '') === '')) throw new SyntaxError('El número no tiene un formato válido.');
  const [ip, fp = ''] = parts;
  const B = BigInt(base);
  const digit = (ch) => {
    const d = DIGITS.indexOf(ch);
    if (d < 0 || d >= base) throw new SyntaxError(`«${ch}» no es un dígito válido en base ${base}.`);
    return BigInt(d);
  };
  let int = 0n;
  for (const ch of ip) int = int * B + digit(ch);
  let num = 0n, den = 1n;
  for (const ch of fp) {
    num = num * B + digit(ch);
    den *= B;
  }
  const g = gcd(num, den);
  if (num === 0n) neg = neg && int !== 0n;
  return { neg, int, num: num / g, den: den / g };
}

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a || 1n;
}

/**
 * Writes a parsed value in `base`. The fraction is expanded until it ends, repeats or reaches
 * `maxFrac` digits. Returns { text, int, frac, repeat, truncated } where `repeat` is the index in
 * `frac` where the repeating block starts (or -1).
 */
export function format(value, base, maxFrac = 48) {
  const B = BigInt(base);
  const int = value.int.toString(base).toUpperCase();
  let frac = '';
  let repeat = -1;
  let truncated = false;
  let num = value.num;
  const seen = new Map();
  while (num !== 0n) {
    if (seen.has(num)) {
      repeat = seen.get(num);
      break;
    }
    if (frac.length >= maxFrac) {
      truncated = true;
      break;
    }
    seen.set(num, frac.length);
    num *= B;
    frac += DIGITS[Number(num / value.den)];
    num %= value.den;
  }
  const sign = value.neg ? '-' : '';
  let text = sign + int;
  if (frac) {
    text += repeat >= 0 ? `.${frac.slice(0, repeat)}(${frac.slice(repeat)})` : `.${frac}${truncated ? '…' : ''}`;
  }
  return { text, sign, int, frac, repeat, truncated };
}

/** Successive divisions of the integer part by the target base (the remainders read bottom-up). */
export function divisionSteps(int, base) {
  const B = BigInt(base);
  const out = [];
  let n = int;
  if (n === 0n) return [{ dividend: 0n, quotient: 0n, remainder: 0n, digit: '0' }];
  while (n > 0n) {
    out.push({ dividend: n, quotient: n / B, remainder: n % B, digit: DIGITS[Number(n % B)] });
    n /= B;
  }
  return out;
}

/** Successive multiplications of the fractional part by the base (the integer parts read top-down). */
export function multiplicationSteps(num, den, base, max = 12) {
  const B = BigInt(base);
  const out = [];
  const seen = new Set();
  while (num !== 0n && out.length < max && !seen.has(num)) {
    seen.add(num);
    const product = num * B;
    out.push({ num, den, productNum: product, digit: DIGITS[Number(product / den)] });
    num = product % den;
  }
  return { steps: out, repeats: num !== 0n && seen.has(num), more: num !== 0n && !seen.has(num) };
}

/** Exact decimal text of a fraction num/den (den a power of 2 or 10 terminates; others are cut). */
export function fractionToDecimal(num, den, maxDigits = 12) {
  const r = format({ neg: false, int: num / den, num: num % den, den }, 10, maxDigits);
  return r.text;
}

// ---------- two's complement ----------

export function twosRange(bits) {
  const half = 1n << BigInt(bits - 1);
  return { min: -half, max: half - 1n };
}

/** Bit string of `n` in two's complement with `bits` bits; throws if it does not fit. */
export function toTwos(n, bits) {
  const { min, max } = twosRange(bits);
  if (n < min || n > max) throw new RangeError(`${n} no cabe en ${bits} bits con signo (de ${min} a ${max}).`);
  const mod = 1n << BigInt(bits);
  return ((n + mod) % mod).toString(2).padStart(bits, '0');
}

/** Signed value of a two's complement bit string. */
export function fromTwos(bitString) {
  const bits = bitString.length;
  const u = BigInt(`0b${bitString}`);
  return bitString[0] === '1' ? u - (1n << BigInt(bits)) : u;
}

/** Smallest standard width (8, 16, 32, 64, 128) that holds `n` as a signed integer. */
export function fitWidth(n) {
  for (const b of [8, 16, 32, 64, 128]) {
    const { min, max } = twosRange(b);
    if (n >= min && n <= max) return b;
  }
  return null;
}

/** Signed BigInt for a parsed value that has no fractional part. */
export const toBigInt = (v) => (v.neg ? -v.int : v.int);
