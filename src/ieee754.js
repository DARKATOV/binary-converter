// IEEE 754 single and double precision: bit fields, decoded parts and the value actually stored.

export const FORMATS = {
  32: { name: 'Precisión simple (float32)', exp: 8, frac: 23, bias: 127 },
  64: { name: 'Precisión doble (float64)', exp: 11, frac: 52, bias: 1023 },
};

/** Bits of `x` in the given width as a string of 0/1. */
export function bitsOf(x, width) {
  const buf = new DataView(new ArrayBuffer(8));
  if (width === 32) {
    buf.setFloat32(0, x);
    return buf.getUint32(0).toString(2).padStart(32, '0');
  }
  buf.setFloat64(0, x);
  return buf.getBigUint64(0).toString(2).padStart(64, '0');
}

/** Number represented by a bit string. */
export function valueOf(bits) {
  const buf = new DataView(new ArrayBuffer(8));
  if (bits.length === 32) {
    buf.setUint32(0, Number.parseInt(bits, 2));
    return buf.getFloat32(0);
  }
  buf.setBigUint64(0, BigInt(`0b${bits}`));
  return buf.getFloat64(0);
}

/**
 * Splits `x` into sign, exponent and fraction fields and explains them.
 * kind is 'normal', 'subnormal', 'zero', 'infinity' or 'nan'.
 */
export function decode(x, width) {
  const f = FORMATS[width];
  const bits = bitsOf(x, width);
  const sign = bits[0];
  const exponent = bits.slice(1, 1 + f.exp);
  const fraction = bits.slice(1 + f.exp);
  const e = Number.parseInt(exponent, 2);
  const allOnes = e === 2 ** f.exp - 1;
  const fracZero = !fraction.includes('1');
  let kind;
  if (allOnes) kind = fracZero ? 'infinity' : 'nan';
  else if (e === 0) kind = fracZero ? 'zero' : 'subnormal';
  else kind = 'normal';
  const stored = valueOf(bits);
  return {
    width, bits, sign, exponent, fraction, kind, stored,
    biased: e,
    unbiased: kind === 'subnormal' ? 1 - f.bias : e - f.bias,
    hex: BigInt(`0b${bits}`).toString(16).toUpperCase().padStart(width / 4, '0'),
    error: Number.isFinite(x) ? stored - x : 0,
  };
}

/** Exact value of a finite double as a rational { num, den } with den a power of two. */
export function exactRational(x) {
  const d = decode(x, 64);
  if (d.kind === 'zero') return { num: 0n, den: 1n };
  const frac = BigInt(`0b${d.fraction}`);
  const mant = d.kind === 'normal' ? (1n << 52n) + frac : frac;
  const e = BigInt(d.unbiased - 52);
  let num = d.sign === '1' ? -mant : mant;
  let den = 1n;
  if (e >= 0n) num <<= e;
  else den <<= -e;
  while (den > 1n && num % 2n === 0n) {
    num /= 2n;
    den /= 2n;
  }
  return { num, den };
}

function ratToNumber(num, den) {
  const bits = (v) => (v < 0n ? -v : v).toString(2).length;
  const shift = BigInt(Math.max(0, Math.max(bits(num), bits(den)) - 1000));
  return Number(num >> shift) / Number(den >> shift);
}

/**
 * Rounding error (stored − exact) of a parsed value { neg, int, num, den } stored in `width` bits.
 * Returns 0 only when the value is represented exactly.
 */
export function roundingError(value, stored) {
  if (!Number.isFinite(stored)) return NaN;
  const s = exactRational(stored);
  const exactNum = (value.int * value.den + value.num) * (value.neg ? -1n : 1n);
  const num = s.num * value.den - exactNum * s.den;
  return num === 0n ? 0 : ratToNumber(num, s.den * value.den);
}
