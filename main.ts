// Top-10 word frequency over raw bytes: one scan, open-addressing hash
// table keyed by (start, length) into the input buffer. Words up to six
// letters also carry a packed base-27 integer key for one-compare hits;
// longer words always get a full byte compare, so hash collisions never
// merge distinct words.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + name);
const n = buf.length;

let cap = 1 << 16;
while (cap < n / 8 && cap < (1 << 19)) cap <<= 1;
let mask = cap - 1;
let starts = new Int32Array(cap).fill(-1);
let lens = new Int32Array(cap);
let keys = new Int32Array(cap);
let counts = new Uint32Array(cap);
let used = 0;

function grow() {
  const os = starts, ol = lens, ok = keys, oc = counts;
  cap <<= 1; mask = cap - 1;
  starts = new Int32Array(cap).fill(-1);
  lens = new Int32Array(cap);
  keys = new Int32Array(cap);
  counts = new Uint32Array(cap);
  for (let i = 0; i < os.length; i++) {
    if (os[i] < 0) continue;
    let h = ol[i] * 2654435761;
    for (let j = 0; j < ol[i]; j++) h = Math.imul(h ^ buf[os[i] + j], 16777619);
    let s = h & mask;
    while (starts[s] >= 0) s = (s + 1) & mask;
    starts[s] = os[i]; lens[s] = ol[i]; keys[s] = ok[i]; counts[s] = oc[i];
  }
}

let i = 0;
while (i < n) {
  const c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const start = i;
  let h = 0;
  let key = 0;
  while (i < n) {
    const b = buf[i];
    if (b < 97 || b > 122) break;
    h = Math.imul(h ^ b, 16777619);
    if (i - start < 6) key = key * 27 + (b - 96);
    i++;
  }
  const len = i - start;
  if (len > 6) key = -1;
  h ^= len * 2654435761;
  let s = h & mask;
  for (;;) {
    const st = starts[s];
    if (st < 0) {
      starts[s] = start; lens[s] = len; keys[s] = key; counts[s] = 1;
      if (++used > cap * 0.7) grow();
      break;
    }
    if (lens[s] === len && keys[s] === key) {
      if (key >= 0) { counts[s]++; break; }
      let same = true;
      for (let j = 0; j < len; j++) {
        if (buf[st + j] !== buf[start + j]) { same = false; break; }
      }
      if (same) { counts[s]++; break; }
    }
    s = (s + 1) & mask;
  }
}

// Keep the best ten: count descending, then word ascending byte-wise.
function before(aStart, aLen, aCount, bStart, bLen, bCount) {
  if (aCount !== bCount) return aCount > bCount;
  const m = aLen < bLen ? aLen : bLen;
  for (let j = 0; j < m; j++) {
    const d = buf[aStart + j] - buf[bStart + j];
    if (d !== 0) return d < 0;
  }
  return aLen < bLen;
}

const top = [];
for (let s = 0; s < cap; s++) {
  if (starts[s] < 0) continue;
  const e = [starts[s], lens[s], counts[s]];
  if (top.length === 10 && !before(e[0], e[1], e[2], top[9][0], top[9][1], top[9][2])) continue;
  let k = top.length < 10 ? top.length : 9;
  while (k > 0 && before(e[0], e[1], e[2], top[k - 1][0], top[k - 1][1], top[k - 1][2])) k--;
  top.splice(k, 0, e);
  if (top.length > 10) top.length = 10;
}

let out = '';
for (const [st, len, count] of top) {
  out += buf.toString('latin1', st, st + len) + ' ' + count + '\n';
}
writeFileSync(outDir + '/' + name.replace(/\.in$/, '.out'), out);
