import assert from "node:assert/strict";
import test from "node:test";
import { emitAll } from "./emit.ts";
import { errorMessage, parseProgram, run, type Scope } from "./engine.ts";
import { factorize, isPrime64, parseRadix } from "./integer.ts";

const rad: Scope = { angle: "RAD", ans: 0, vars: {} };
const deg: Scope = { angle: "DEG", ans: 0, vars: {} };

function v(src: string, scope: Scope = rad) {
  return run(src, scope).value;
}

test("arithmetic and precedence", () => {
  assert.equal(v("1+2*3"), 7);
  assert.equal(v("(1+2)*3"), 9);
  assert.equal(v("2^3^2"), 512);
  assert.equal(v("-2^2"), -4);
  assert.equal(v("2^-3"), 0.125);
  assert.equal(v("7%3"), 1);
  assert.equal(v("-7%3"), 2);
});

test("juxtaposition, factorial, constants", () => {
  assert.ok(Math.abs(v("2pi") - 2 * Math.PI) < 1e-12);
  assert.equal(v("2(3+4)"), 14);
  assert.equal(v("5!"), 120);
  assert.equal(v("(3+2)!"), 120);
  assert.equal(v("2^3!"), 64);
  assert.ok(Math.abs(v("0.5!") - Math.sqrt(Math.PI) / 2) < 1e-9);
  assert.ok(Math.abs(v("phi^2 - phi - 1")) < 1e-9);
  assert.equal(v("gcd(12, 18)"), 6);
  assert.equal(v("ncr(5,2)"), 10);
  assert.equal(v("npr(5,2)"), 20);
});

test("angles, bitwise, assignment", () => {
  assert.ok(Math.abs(v("sin(pi/2)") - 1) < 1e-12);
  assert.ok(Math.abs(v("sin(90)", deg) - 1) < 1e-12);
  assert.equal(v("~5"), -6);
  assert.equal(v("6 & 3"), 2);
  assert.equal(v("1<2"), 1);
  assert.equal(v("1>2"), 0);
  const out = run("a=3; a^2", rad);
  assert.equal(out.value, 9);
  assert.equal(out.scope.vars.a, 3);
  assert.equal(out.scope.ans, 9);
});

test("errors", () => {
  assert.equal(errorMessage(tryRun("1/0")), "Division by zero");
  assert.equal(errorMessage(tryRun("sqrt(-1)")), "sqrt: domain error");
  assert.match(errorMessage(tryRun("nope")), /Unknown/);
});

test("tongues emit", () => {
  const program = parseProgram("sin(pi/2) + phi");
  const snippets = emitAll(program, "RAD");
  assert.equal(snippets.length, 30);
  const js = snippets.find((s) => s.id === "javascript")!;
  assert.match(js.code, /Math\.sin/);
  assert.match(js.code, /Math\.PI/);
  const py = snippets.find((s) => s.id === "python")!;
  assert.match(py.code, /math\.sin/);
  const rust = snippets.find((s) => s.id === "rust")!;
  assert.match(rust.code, /f64::sin/);
  assert.ok(snippets.every((s) => s.code.length > 10));
});

test("integers", () => {
  assert.equal(isPrime64(97n), true);
  assert.equal(isPrime64(91n), false);
  assert.deepEqual(factorize(600851475143n), [71n, 839n, 1471n, 6857n]);
  assert.equal(parseRadix("ff", 16), 255n);
  assert.equal(parseRadix("1010", 2), 10n);
});

function tryRun(src: string) {
  try {
    return run(src, rad);
  } catch (err) {
    return err;
  }
}
