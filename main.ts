import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir).find((f) => f.endsWith('.in'));
const data = readFileSync(inDir + '/' + name);
const n = data.length;

// Per-byte tables for the IBAN body (positions 5+):
// mul/add turn a digit d into r*10+d and a letter L into r*100+(L-55);
// add = -1 marks bytes that can never appear there.
const mul = new Int32Array(256);
const add = new Int32Array(256).fill(-1);
for (let d = 0; d < 10; d++) { mul[48 + d] = 10; add[48 + d] = d; }
for (let l = 0; l < 26; l++) {
  mul[65 + l] = 100; add[65 + l] = l + 10;
  mul[97 + l] = 100; add[97 + l] = l + 10;
}

let cap = Math.max(1024, n);
let out = Buffer.allocUnsafe(cap);
let op = 0;

let i = 0;
while (i < n) {
  if (op + 11 > cap) {
    const bigger = Buffer.allocUnsafe(cap * 2);
    out.copy(bigger, 0, 0, op);
    out = bigger;
    cap *= 2;
  }
  // first non-space byte
  let b = data[i];
  while (b === 32) { i++; if (i >= n) break; b = data[i]; }
  if (i >= n) break;
  if (b === 10) {
    out[op++] = 88; out[op++] = 88; out[op++] = 32;
    out[op++] = 73; out[op++] = 78; out[op++] = 86; out[op++] = 65;
    out[op++] = 76; out[op++] = 73; out[op++] = 68; out[op++] = 10;
    i++;
    continue;
  }
  let c0 = b;
  if (c0 >= 97 && c0 <= 122) c0 -= 32;
  if (c0 < 65 || c0 > 90) {
    out[op++] = 88; out[op++] = 88; out[op++] = 32;
    out[op++] = 73; out[op++] = 78; out[op++] = 86; out[op++] = 65;
    out[op++] = 76; out[op++] = 73; out[op++] = 68; out[op++] = 10;
    const e = data.indexOf(10, i);
    i = e < 0 ? n : e + 1;
    continue;
  }
  i++;
  // second non-space byte
  b = data[i];
  while (b === 32) { i++; if (i >= n) break; b = data[i]; }
  if (i >= n || b === 10) {
    out[op++] = 88; out[op++] = 88; out[op++] = 32;
    out[op++] = 73; out[op++] = 78; out[op++] = 86; out[op++] = 65;
    out[op++] = 76; out[op++] = 73; out[op++] = 68; out[op++] = 10;
    i = i < n ? i + 1 : n;
    continue;
  }
  let c1 = b;
  if (c1 >= 97 && c1 <= 122) c1 -= 32;
  if (c1 < 65 || c1 > 90) {
    out[op++] = 88; out[op++] = 88; out[op++] = 32;
    out[op++] = 73; out[op++] = 78; out[op++] = 86; out[op++] = 65;
    out[op++] = 76; out[op++] = 73; out[op++] = 68; out[op++] = 10;
    const e = data.indexOf(10, i);
    i = e < 0 ? n : e + 1;
    continue;
  }
  i++;
  // positions 3.. : two check digits, then the body folded into r.
  // The rearranged number is body followed by the first four characters,
  // which expand to six digits, so total = body * 10^6 + head, and
  // 10^6 mod 97 = 27.
  let pos = 2;
  let chk = 0;
  let r = 0;
  let weight = 0; // decimal digits folded into r since the last reduction
  let bad = false;
  while (i < n) {
    b = data[i++];
    if (b === 10) break;
    if (b === 32) continue;
    pos++;
    if (pos > 34) { bad = true; break; }
    if (pos <= 4) {
      if (b < 48 || b > 57) { bad = true; break; }
      chk = chk * 10 + (b - 48);
    } else {
      const a = add[b];
      if (a < 0) { bad = true; break; }
      const m = mul[b];
      r = r * m + a;
      weight += m === 100 ? 2 : 1;
      if (weight >= 12) { r %= 97; weight = 0; }
    }
  }
  let valid = false;
  if (!bad && pos >= 15) {
    const head = ((c0 - 55) * 100 + (c1 - 55)) * 100 + chk;
    valid = ((r % 97) * 27 + head) % 97 === 1;
  } else if (bad && data[i - 1] !== 10) {
    const e = data.indexOf(10, i);
    i = e < 0 ? n : e + 1;
  }
  out[op++] = c0; out[op++] = c1; out[op++] = 32;
  if (valid) {
    out[op++] = 86; out[op++] = 65; out[op++] = 76; out[op++] = 73;
    out[op++] = 68; out[op++] = 10;
  } else {
    out[op++] = 73; out[op++] = 78; out[op++] = 86; out[op++] = 65;
    out[op++] = 76; out[op++] = 73; out[op++] = 68; out[op++] = 10;
  }
}
writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out.subarray(0, op));
