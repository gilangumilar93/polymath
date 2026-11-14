/** 64-bit integer desk: masks, rotates, Miller–Rabin, Pollard Rho. */

const SMALL = sieve(100000);

function sieve(limit: number): number[] {
  const mark = new Uint8Array(limit + 1);
  const primes: number[] = [];
  for (let i = 2; i <= limit; i++) {
    if (mark[i]) continue;
    primes.push(i);
    for (let j = i * i; j <= limit; j += i) mark[j] = 1;
  }
  return primes;
}

export function maskBits(n: bigint, bits: number): bigint {
  const m = (1n << BigInt(bits)) - 1n;
  return n & m;
}

export function signedBits(n: bigint, bits: number): bigint {
  const m = maskBits(n, bits);
  const sign = 1n << BigInt(bits - 1);
  return m & sign ? m - (1n << BigInt(bits)) : m;
}

export function rol(n: bigint, sh: bigint, bits: number): bigint {
  const w = BigInt(bits);
  const k = ((sh % w) + w) % w;
  const v = maskBits(n, bits);
  if (k === 0n) return v;
  return maskBits((v << k) | (v >> (w - k)), bits);
}

export function ror(n: bigint, sh: bigint, bits: number): bigint {
  const w = BigInt(bits);
  const k = ((sh % w) + w) % w;
  const v = maskBits(n, bits);
  if (k === 0n) return v;
  return maskBits((v >> k) | (v << (w - k)), bits);
}

const ALPH = "0123456789abcdef";

export function parseRadix(raw: string, base: number): bigint | null {
  const t = raw.trim().toLowerCase().replace(/[\s_]/g, "");
  if (!t || t === "-" || t === "+") return null;
  let s = t;
  let neg = false;
  if (s.startsWith("-")) {
    neg = true;
    s = s.slice(1);
  } else if (s.startsWith("+")) s = s.slice(1);
  if (!s) return null;
  for (const ch of s) {
    const d = ALPH.indexOf(ch);
    if (d < 0 || d >= base) return null;
  }
  let v = 0n;
  const b = BigInt(base);
  for (const ch of s) v = v * b + BigInt(ALPH.indexOf(ch));
  return neg ? -v : v;
}

export function formatRadix(n: bigint, base: number): string {
  if (base < 2 || base > 16) throw new Error("base");
  const neg = n < 0n;
  let v = neg ? -n : n;
  if (v === 0n) return "0";
  let s = "";
  const b = BigInt(base);
  while (v > 0n) {
    const d = Number(v % b);
    s = ALPH[d] + s;
    v /= b;
  }
  return neg ? `-${s}` : s;
}

export function groupHex(hex: string): string {
  const t = hex.replace(/^-/, "");
  const sign = hex.startsWith("-") ? "-" : "";
  const pad = t.length % 2 === 0 ? t : `0${t}`;
  return sign + pad.replace(/(.{2})(?=.)/g, "$1 ").trim();
}

export function ipv4ToInt(text: string): bigint {
  const p = text.trim().split(".");
  if (p.length !== 4) throw new Error("Need four octets");
  let n = 0n;
  for (const part of p) {
    if (!/^\d+$/.test(part)) throw new Error("Bad octet");
    const v = Number(part);
    if (v > 255) throw new Error("Octet out of range");
    n = (n << 8n) + BigInt(v);
  }
  return n;
}

export function intToIpv4(n: bigint): string {
  const v = maskBits(n, 32);
  return [24, 16, 8, 0].map((sh) => String((v >> BigInt(sh)) & 0xffn)).join(".");
}

function modPow(a: bigint, e: bigint, m: bigint): bigint {
  if (m === 1n) return 0n;
  let r = 1n;
  let b = ((a % m) + m) % m;
  let exp = e;
  while (exp > 0n) {
    if (exp & 1n) r = (r * b) % m;
    b = (b * b) % m;
    exp >>= 1n;
  }
  return r;
}

export function modPowPublic(a: bigint, e: bigint, m: bigint): bigint {
  if (m <= 0n) throw new Error("Modulus must be positive");
  if (e < 0n) throw new Error("Exponent must be non-negative");
  return modPow(a, e, m);
}

const MR_BASES = [2n, 325n, 9375n, 28178n, 450775n, 9780504n, 1795265022n];

export function isPrime64(n: bigint): boolean {
  if (n < 2n) return false;
  for (const p of SMALL) {
    const bp = BigInt(p);
    if (bp * bp > n) return true;
    if (n % bp === 0n) return n === bp;
  }
  let d = n - 1n;
  let s = 0;
  while ((d & 1n) === 0n) {
    d >>= 1n;
    s++;
  }
  for (const a0 of MR_BASES) {
    if (a0 % n === 0n) continue;
    let x = modPow(a0, d, n);
    if (x === 1n || x === n - 1n) continue;
    let ok = false;
    for (let r = 1; r < s; r++) {
      x = (x * x) % n;
      if (x === n - 1n) {
        ok = true;
        break;
      }
    }
    if (!ok) return false;
  }
  return true;
}

function gcdBig(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

function pollard(n: bigint): bigint {
  if (n % 2n === 0n) return 2n;
  for (let c = 1n; c < 12n; c++) {
    let x = 2n;
    let y = 2n;
    let d = 1n;
    const f = (v: bigint) => (v * v + c) % n;
    let guard = 0;
    while (d === 1n && guard < 200000) {
      x = f(x);
      y = f(f(y));
      const diff = x > y ? x - y : y - x;
      d = gcdBig(diff, n);
      guard++;
    }
    if (d > 1n && d < n) return d;
  }
  throw new Error("Could not factor this integer");
}

export function factorize(n0: bigint): bigint[] {
  if (n0 < 0n) n0 = -n0;
  if (n0 < 2n) return [];
  if (n0 > 10n ** 48n) throw new Error("Too large to factor here");
  const out: bigint[] = [];
  let n = n0;
  for (const p of SMALL) {
    const bp = BigInt(p);
    if (bp * bp > n) break;
    while (n % bp === 0n) {
      out.push(bp);
      n /= bp;
    }
  }
  const rec = (m: bigint) => {
    if (m === 1n) return;
    if (isPrime64(m)) {
      out.push(m);
      return;
    }
    const d = pollard(m);
    rec(d);
    rec(m / d);
  };
  if (n > 1n) rec(n);
  out.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return out;
}

export function totient(n: bigint, factors: bigint[]): bigint {
  if (n < 1n) return 0n;
  let r = n;
  let prev = 0n;
  for (const p of factors) {
    if (p === prev) continue;
    prev = p;
    r = (r / p) * (p - 1n);
  }
  return r;
}

export function divisorCount(factors: bigint[]): bigint {
  if (factors.length === 0) return 1n;
  let count = 1n;
  let run = 1n;
  for (let i = 1; i <= factors.length; i++) {
    if (i < factors.length && factors[i] === factors[i - 1]) run++;
    else {
      count *= run + 1n;
      run = 1n;
    }
  }
  return count;
}
