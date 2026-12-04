import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parse, format, divisionSteps, multiplicationSteps, fractionToDecimal,
  toTwos, fromTwos, fitWidth, twosRange, toBigInt,
} from '../../src/convert.js';
import { decode, bitsOf, valueOf, roundingError, exactRational } from '../../src/ieee754.js';

const conv = (text, from, to) => format(parse(text, from), to).text;

test('integers between the common bases', () => {
  assert.equal(conv('13', 10, 2), '1101');
  assert.equal(conv('255', 10, 16), 'FF');
  assert.equal(conv('0xff', 16, 10), '255');
  assert.equal(conv('0b1010_1010', 2, 10), '170');
  assert.equal(conv('777', 8, 2), '111111111');
  assert.equal(conv('-42', 10, 2), '-101010');
  assert.equal(conv('0', 10, 2), '0');
  assert.equal(conv('ZZ', 36, 10), '1295');
});

test('very large integers stay exact', () => {
  const big = '123456789012345678901234567890';
  assert.equal(conv(conv(big, 10, 2), 2, 10), big);
});

test('fractions: terminating, repeating and comma decimal separator', () => {
  assert.equal(conv('10.625', 10, 2), '1010.101');
  assert.equal(conv('0,1', 10, 2), '0.0(0011)');
  assert.equal(conv('0.1', 2, 10), '0.5');
  assert.equal(conv('0.1', 3, 10), '0.(3)');
  assert.equal(conv('0.2', 10, 16), '0.(3)');
  assert.equal(conv('.5', 10, 2), '0.1');
  const long = format(parse('0.1', 10), 2, 3);
  assert.equal(long.text, '0.000…');
  assert.equal(long.truncated, true);
});

test('invalid input explains what is wrong', () => {
  assert.throws(() => parse('102', 2), /«2» no es un dígito válido en base 2/);
  assert.throws(() => parse('', 10), /Escribe un número/);
  assert.throws(() => parse('1.2.3', 10), /formato válido/);
  assert.throws(() => parse('1', 40), RangeError);
});

test('division steps read the remainders bottom-up', () => {
  const steps = divisionSteps(13n, 2);
  assert.deepEqual(steps.map((s) => s.remainder), [1n, 0n, 1n, 1n]);
  assert.equal(steps.map((s) => s.digit).reverse().join(''), '1101');
  assert.equal(divisionSteps(0n, 2).length, 1);
});

test('multiplication steps detect a repeating fraction', () => {
  const { num, den } = parse('0.1', 10);
  const r = multiplicationSteps(num, den, 2, 10);
  assert.equal(r.steps.map((s) => s.digit).join(''), '00011');
  assert.equal(r.repeats, true);
  assert.equal(fractionToDecimal(3n, 8n), '0.375');
});

test("two's complement round trip and limits", () => {
  assert.equal(toTwos(-1n, 8), '11111111');
  assert.equal(toTwos(-128n, 8), '10000000');
  assert.equal(toTwos(5n, 8), '00000101');
  assert.equal(fromTwos('11111011'), -5n);
  assert.throws(() => toTwos(128n, 8), /no cabe en 8 bits/);
  assert.deepEqual(twosRange(16), { min: -32768n, max: 32767n });
  assert.equal(fitWidth(-129n), 16);
  assert.equal(fitWidth(2n ** 100n), 128);
  assert.equal(fitWidth(2n ** 200n), null);
  assert.equal(toBigInt(parse('-7', 10)), -7n);
});

test('IEEE 754 fields, special values and stored value', () => {
  const d = decode(0.1, 32);
  assert.equal(d.sign, '0');
  assert.equal(d.exponent, '01111011');
  assert.equal(d.unbiased, -4);
  assert.equal(d.hex, '3DCCCCCD');
  assert.ok(Math.abs(d.stored - 0.1) > 0 && Math.abs(d.error) < 1e-8);
  assert.equal(decode(-2, 64).hex, 'C000000000000000');
  assert.equal(decode(0, 32).kind, 'zero');
  assert.equal(decode(Infinity, 32).kind, 'infinity');
  assert.equal(decode(NaN, 64).kind, 'nan');
  assert.equal(decode(1e-45, 32).kind, 'subnormal');
  assert.equal(valueOf(bitsOf(3.5, 64)), 3.5);
});

test('rounding error is measured against the exact decimal, not the double', () => {
  assert.notEqual(roundingError(parse('0.1', 10), 0.1), 0);
  assert.ok(Math.abs(roundingError(parse('0.1', 10), 0.1) - 5.551115123125783e-18) < 1e-30);
  assert.equal(roundingError(parse('0.375', 10), 0.375), 0);
  assert.equal(roundingError(parse('2026', 10), 2026), 0);
  assert.deepEqual(exactRational(-0.5), { num: -1n, den: 2n });
});
