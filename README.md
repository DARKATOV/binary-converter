<h1 align="center">Conversor binario</h1>

<p align="center">
  Convert numbers between decimal, binary, octal, hexadecimal and any base from 2 to 36, exactly, with the steps you would write on paper.<br>
  <a href="https://darkatov.github.io/binary-converter/"><strong>Live demo »</strong></a>
</p>

<p align="center">
  <a href="https://github.com/DARKATOV/binary-converter/actions/workflows/ci.yml"><img src="https://github.com/DARKATOV/binary-converter/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/JavaScript-BigInt-F7DF1E?logo=javascript&logoColor=000" alt="JavaScript with BigInt">
  <img src="https://img.shields.io/badge/dependencies-0-2ea44f" alt="No dependencies">
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license">
</p>

| Bit board | Negative numbers | Phone |
|:---:|:---:|:---:|
| <img src="docs/screenshots/desktop.webp" width="380" alt="2026 as clickable bits with its value in every base"> | <img src="docs/screenshots/negative.webp" width="380" alt="-42 in 8-bit two's complement with the sign bit highlighted"> | <img src="docs/screenshots/mobile.webp" width="170" alt="The converter on a phone"> |

## What it does

- **Any base, any size**: integers of any length with `BigInt`, negative numbers and fractions. Type in decimal, binary, octal, hexadecimal or any base from 2 to 36 (prefixes `0b`, `0o`, `0x`, `_` separators, comma or dot as decimal point).
- **Exact fractions**: values are kept as rationals, so repeating digits are detected instead of rounded: 0.1 = 0.0(0011)₂ and 0.2 = 0.(3)₁₆, shown with an overline.
- **Bit board**: every bit is a button. Flip one and the number updates; under each bit you see what it is worth. Choose just enough bits or 8, 16, 32 and 64.
- **Step by step**: successive divisions by 2 for the integer part and successive multiplications for the fraction, with the point where it starts repeating.
- **Two's complement** in 8, 16, 32 and 64 bits, with the range check.
- **IEEE 754**: float32 and float64 bit fields (sign, exponent, mantissa), the value actually stored and the true rounding error against the number you typed, measured exactly.
- **Copy buttons** and **shareable links** (`?n=…&b=…`).

<img src="docs/screenshots/steps.webp" alt="Step-by-step conversion of 0.1 to binary and two's complement table">

## Architecture

```text
index.html        Page: input, bit board, results, steps, two's complement, IEEE 754
styles.css        Bit tiles, results list, IEEE 754 strips
src/
├── convert.js    Parsing and exact conversion (BigInt + rationals), steps, two's complement
├── ieee754.js    Float32/float64 fields, exact value of a double, rounding error
└── main.js       UI wiring and shareable URL
tests/unit/       node:test suites
```

No framework, no build step and no runtime dependencies.

## Run it

```bash
npm start   # http://localhost:8080
npm test
```

Requires Node.js 22 or later for the tests and the local server.

## License

[MIT](LICENSE) © 2026 Antonio L. Pérez Pereira (Ato Pérez)
