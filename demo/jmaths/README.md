# JNumber

Fluent arbitrary-size integer for JavaScript (ES5). Copyright Cyborg Unicorn Pty Ltd.

The value is a trit block: balanced ternary, 4 trits per byte (2 bits a trit: 00 = 0, 01 = +1, 10 = -1),
least significant trit first, in a `Uint8Array`. No mantissa, no rounding: every operation is exact.

`jmatrix.js` adds JMatrix, a collection of JNumbers indexed by tuples: matrices, maps and the traversals and
calculations over them, probability matrices included. `jcontrol.js` adds JControl, a machine that runs a
control vector, which is a program held as a matrix. Each has its section below.

## Use

```js
var objN = jnumber('123456789012345678901234567890')
	.multiply('987654321098765432109876543210')
	.add(7)
	.divide(3)
	.result();                          // the raw value, for more work

objN.result(g_objJNumberForm.decimal);  // '40644210379007265075395010911207641110745821267037087842302'
objN.result(g_objJNumberForm.standard); // '4.0644210379007265075395010911207641110745821267037087842302 x 10^58'
```

`jnumber(x)` is `new JNumber().value(x)`. An operand `x` anywhere is a JS number, a decimal string, a `Uint8Array`
of packed trits (the bytes form), or another JNumber, including one with a plan still pending: a formula is an
operand like any other, so `jnumber(100).divide(jnumber(10).subtract(3))` is a tree.

| Member | Does |
|---|---|
| `.value(x)` | sets the value; drops any plan. A decimal string is not parsed here: it becomes a `literal` step of the plan, sized from its digit count (n digits = ⌈2.096·n⌉ + 1 trits), so `guard()` refuses a million-digit literal before a trit of it exists. `result()` parses it; so does any immediate that needs the value (`toString()`, `compare()`, `pow()`, ...). The same holds for a decimal string given as an operand to a step |
| `.add(x)` `.subtract(x)` `.multiply(x)` `.divide(x)` `.remainder(x)` | queue a step |
| `.plan()` | the execution plan: sizes only, nothing calculated and nothing parsed. Per step the operation, trits in and out, FPU workspace bytes, bytes live; plus peak bytes. A `literal` step shows its digit count as `intTritsOperand` |
| `.guard(mb)` | identical to `.plan()` but stops at the first step whose live bytes would exceed `mb` megabytes; `intStoppedAt` then holds the step number |
| `.result()` | runs the plan; the value becomes the result; returns the instance (the raw value) |
| `.result(form)` | runs the plan and returns a view of the value: see Forms |
| `.compare(x)` `.lessThan(x)` `.greaterThan(x)` `.equal(x)` | ordering, infinitesimal tier included when that mode is on |
| `.sqrt()` `.abs()` `.negate()` `.sign()` `.isZero()` `.gcd(x)` | done at once on an evaluated value; sqrt is the integer square root (floor) by Newton's method; gcd is Euclid on the blocks, non-negative |
| `.lcm(x)` `.pow(n)` `.root(n)` `.log(base)` | done at once: least common multiple; whole power by squaring; floor of the nth root by bisection (odd n takes a negative); floor of the integer logarithm |
| `.factorial()` `.binomial(k)` `.primorial()` | done at once, exact; primorial within the sieve |
| `.modInverse(m)` `.jacobi(n)` `.isProbablePrime(witnesses)` | the inverse mod m (throws when there is none); the Jacobi symbol; Miller-Rabin with the witnesses given, deterministic only as far as they reach (`isPrime` chooses its own) |
| `.isSquare()` `.isPowerOf(b)` | booleans |
| `.digitSum(radix)` `.digitCount(radix)` `.tritCount()` `.tritSum()` `.tritLength()` | the digits of the value in a radix (sign dropped); the nonzero trits, the balanced-ternary weight (+1/0/-1 each), the trits taken |
| `.divmod(x)` | `{ objQuotient, objRemainder }` as new JNumbers in one division; this value unchanged |
| `.random(trits)` | a value of exactly that many trits from the library's own generator - a 31-bit Park-Miller step, exact in doubles, seeded by `jnumberSeed(n)` so a run reproduces; `jnumberRandomBelow(n)` gives 0..n-1 from it. No Math.random |
| `.modPow(e, m)` | this ^ e mod m, done at once by Montgomery multiplication; m not a multiple of 3 |
| `.mode({...})` `.modes()` | switch the extensions on or off; read them |
| `.toString()` `.toNumber()` `.block()` | the decimal string; a JS number (throws if not exact); the raw block |

Nothing is computed until `.result()`. Divide is truncated (toward zero), as JS `/` on integers; remainder has the
sign of the dividend. A JS number over 2^53 - 1 is refused: pass it as a string.

## Forms

`result(form)` with a constant from `g_objJNumberForm`:

| Constant | Returns |
|---|---|
| `native` (0) | the instance, the same as no parameter |
| `decimal` (1) | the digits as a string |
| `standard` (2) | standard form, `x × 10^n` written `1.23456 x 10^5`, exact: the whole mantissa, trailing zeros dropped (also called scientific notation or exponent form) |
| `trits` (3) | the balanced digits as text, most significant first: `+`, `0`, `-` |
| `number` (4) | a JS number; throws if the value does not fit exactly |
| `bytes` (5) | a `Uint8Array` of the packed block, 4 trits a byte, least significant first; `jnumber(bytes)` reads it back |

The form is output only; it never changes what is computed.

## Extensions

Each is off by default, and off means exactly the behaviour above. `jnumber(x).mode({ divideByZero: true })`
switches one on for that instance; results carry the mode. An operand still in the default mode joins any
instance; two instances with extensions on must agree, or the operation throws.

### divideByZero

Division by zero is a value (see *Alien Maths - Division by Zero*). Two of them:

- poison, written `#`: anything it touches becomes `#`
- ghost, written `#'`: it steps aside when it meets a real number

Which one a zero denominator gives is a mark on the denominator, declared in advance:

```js
jnumber(10).divide(upTack(y)).add(42)       // (10/y)' + 42: 42 when y is 0
jnumber(10).divide(y)                       // 10/y: # when y is 0 (unmarked = poison)
jnumber(10).divide(downTack(y))             // the same, the poison stated
jnumber(y).subtract(z).result().upTack()    // a formula's result, marked, for use as a denominator
```

`upTack(x)` and `downTack(x)` are top-level functions; `.upTack()` and `.downTack()` mark an instance. The mark is
a property of the value, does nothing to a real number (`r' = r`) and is only consulted when the value is a zero
denominator. `isUndefined()` tells `#` and `#'` from numbers; arithmetic alone cannot, on purpose.

The tables, all implemented and tested: `#` wins every operation; `#'` vanishes under `+` and `-`, acts as zero
under `×`, is a hard error (`#`) as a denominator, stays `#'` over zero; `# + #' = #`. What a poison does to
the rest of an evaluation is the `onPoison` policy (carry, stop, abort - see Callbacks and the poison and ghost
policies); `plan()` sizes every step regardless.

`#` and `#'` are the ASCII forms of ⊥ and ⊥'; `value('#')` and `value("#'")` construct them. The method names
follow the glyph: ⊥ is a tack with its bar at the bottom (Unicode names it UP TACK, after the stem).

### infinitesimal

A value carries an offset (exact, above, below), an elevation (1..radix-1) and a nudge count, written as in the
paper: `1...2[3]` is one, above, elevation 2, three nudges; `5.-.1` is five, below, elevation 1. The nudge count
is itself a JNumber, so it is unbounded. `value('1...2[3]')` parses the notation; `toString()` and every form
print it.

| Member | Does |
|---|---|
| `.nudgePositive()` `.nudgeNegative()` `.nudgeBack()` | one nudge on, one nudge off; from an exact value the first nudge sets the offset and elevation 1 |
| `.elevateUp()` `.elevateDown()` | one elevation; past the radix carries one into the base |
| `.standardPart()` | drops the tier, leaving the base |
| `.radix(n)` | elevations per unit of the base (default 10) |
| `.compare()` and friends | base, then offset, then elevation, then nudges |

Arithmetic follows the as-built rules of the paper: elevations add with sign (carry into the base at the radix,
surviving nudges promoted to elevation 1), multiply (the tally rule, kept pluggable in spirit: it is one
function), floor-divide; nudges add or cancel by count. The `0/0` seam of the paper is joined: with
`divideByZero` on as well, a pure infinitesimal over a pure infinitesimal takes the denominator's mark.

### negativePrimes

The integers' primes have four factors, ±1 and ±p, and -7 is as prime as 7 (see *Negative Primes and Inverse
Primes*). Off, the functions give the textbook answers; on, the paper's.

| Member | Off | On |
|---|---|---|
| `.isPrime()` | positive primes only | P and negP |
| `.factorCount()` | 2 for a prime; the count of positive divisors otherwise (under 10^12) | doubled: 4 for a prime |
| `.primeSet()` | `'P'` or `'none'` | `'P'`, `'negP'` or `'none'` |
| `.primeIndex()` | π(x), the count of primes up to x | also π₋(x) on negP, counting outward from -2 |
| `.nthPrime(n)` | the nth of P | n < 0 gives the nth of negP |

`primeIndex` and `nthPrime` work within a shared sieve to 10^7. `isPrime` has no limit: it is trial division by
the primes under 1000, then Miller-Rabin on `modPow`, deterministic to 3.3 × 10^24 (13 witnesses) and 26 rounds
beyond. 2^521 - 1 (157 digits) tests prime in 0.7 s.

### Montgomery modPow

`modPow` never divides in its loop: the operands go into Montgomery form (R = 3^(12n) for an n-limb modulus),
every step is a limb multiply plus a cancellation of the low limb, and the exponent is walked two trits at a time
against precomputed g^0..g^8. The construction is the one in jsconnect's `trits.js`, carried to balanced 12-trit
limbs: the only requirement that changes is that the modulus is not a multiple of 3.

## Callbacks and the poison and ghost policies

Every operation takes an optional trailing callback, and every value carries two policies for what an
undefined result does to the evaluation it is in.

### The callback

`add(x, fn)`, `subtract`, `multiply`, `divide`, `remainder` (planned), and `abs(fn)`, `negate`, `sqrt`, `gcd`,
`modPow`, `shiftTrits`, `tritAnd` / `tritOr` / `tritXor` / `tritNot`, `nthPrime` (done at once). On JMatrix:
`calculate(name, arg, params, fn)`, `traverse(name, params, fn)`, `walk(name, params, fn)`, `jmatrixSet(name,
params, fn)`. On JControl: `run(budget, fn)`, called after every entry with the machine and the entry.

A JNumber callback fires when its node is evaluated and gets `(objResult, objContext)`: the node's result as a
JNumber, and `{ strOp, intStep, arrPath, arrOperands }` (the operands as JNumbers over the live records: read
them, don't change them). It returns nothing to keep the result, or a replacement: a plain value, or a JNumber
- including one built fluently on what it was given, which is then a separate evaluation of its own, run at
that point under the same policies. So a callback is a per-node substitution, a mark, a short-circuit, or an
entire alternative calculation, as needed:

```js
jnumber(5).mode({ divideByZero: true, onPoison: 'stop' })
	.divide(0, function(objX_a, objContext_a)
	{
		return objX_a.isUndefined() ? jnumber(objContext_a.arrOperands[0]).multiply(1000).add(1) : undefined;
	})
	.add(7).result();	// 5008: the poison was intercepted, the stop never happened
```

A callback is not a parameter that can be left out by accident: anything passed that is not a function throws.

Plan is the best outcome: every node sized as if it comes out real, nothing discounted for a poison it cannot
foresee (an earlier version sized a poisoned subtree as free; that was wrong by this rule and is gone). What a
callback does cannot be seen from the plan, so its step is noted `callback: cost unknown` and counted in
`intUnknownSteps`; guard counts it as nothing towards the limit and says so. A guard that passes with unknown
steps in it passes for what can be seen.

### The policies: carry, stop, abort

Mode keys `onPoison` and `onGhost`, each `'carry'` (default), `'stop'` or `'abort'`, on JNumber, JMatrix and
JControl (a matrix or machine passes them to its cells). They are the evaluating instance's own: operands with
different policies are not a mode mismatch.

| | the tree (one JNumber result) | the map (a calculation over cells) | the machine (a run) |
|---|---|---|---|
| carry | the mark is a value; every node evaluates, the tables decide each one, callbacks fire; the result is marked. Costs the whole evaluation, possibly more than the clean path: that is what buys a finished calculation with information in it instead of a flag | every cell computed; the mask comes out complete | the run continues with the mark in the accumulator |
| stop | the first node whose result is marked ends this tree; `stoppedAt()` gives `{ strOp, intStep, arrPath, strMark, strPolicy }`; the value is the mark | every cell is still computed (each cell is its own tree); the marked cells carry their `stoppedAt()` | each entry is its own tree: the run continues, the accumulator carries where it stopped |
| abort | `result()` throws an Error with `objJNumberAbort` set to that record | the first marked cell ends the calculation; the result is the matrix as far as it was filled, with `stoppedAt()` = `{ arrIndices, objNode }` (the cell and the node inside it); cells done before it are kept, the rest absent | the run halts in state `aborted`, `stoppedAt()` = `{ intEntry, strName, objNode }`, `describe()` carries it |

The callback fires before the policy is applied, so a callback that replaces a marked result with a real one
cancels the stop or abort at that node: terminate early becomes intercept early. The one evaluation skip that
remains is an operand subtree on the right of a poison with no callback anywhere in it and none on the node:
its result is `#` whatever happens, and nothing can observe that it was not run.

Inside a map calculation the map's policy governs: cells are evaluated under the map's mode, so a cell's own
policy does not apply there (the map's abort is the map's decision about its own process). A JNumber used on
its own uses its own. The same holds for the machine and its accumulator.

## Proofs: proof() and verify()

A calculation can be tested by running it. A proof is different: it says what the result rests on. Every
operation carries its axioms - what it assumes and what it guarantees under the modes in force - and `proof()`
walks a plan without calculating anything, writing a document a person can read line by line; `verify()` reads
that document back against the tree and the axioms, independently of how it was written. `proof().verify()`
is the machine checking that it agrees with what it wrote for the reader, and a hand-edited document is
verified the same way, a wrong line failing at its step.

The honest boundary: `x + 1 is one more than x` is true under the mode it was computed in and nowhere else -
with divideByZero on, `# + 1` is `#`; with infinitesimal on, `0...1 + 1` is `1...1`. The flags are the
assumptions made explicit and switchable, which is what an axiom is, and a proof here always reads "holds under
these modes, given these assumptions". Checking a chain is mechanical and this does it; finding a chain is a
search, and this does not pretend to. What it cannot discharge it lists, as obligations for the reader.

```js
var objDocument = jnumber(5).divide(jnumber(3).subtract(3)).proof();
objDocument.toString();
// proof of a JNumber plan under modes none
// step 1: subtract at 1 gives real
//   needs operands defined (a - b is defined for real a and b; ...): literal 3 is real; literal 3 is real
// step 2: divide at root
//   needs operands defined (...): literal 5 is real; step 1 gives real
//   needs divisor nonzero (b is not 0, or divideByZero is on and ...): assumed
// assumed, for the reader to grant: step 2: divisor nonzero
objDocument.verify();                       // { blnVerified: true, intStep: 0, strReason: '' }
objDocument.arrAssumptions = [];
objDocument.verify();                       // { blnVerified: false, intStep: 2, strReason: 'assumed but not listed in the assumptions' }
```

### The axioms

`g_objJNumberAxioms[op]` for `add`, `subtract`, `multiply`, `divide`, `remainder`: `arrNeeds`, the
obligations, each with a statement and a discharge function that returns how the obligation is met - by a
literal (`literal 2 is nonzero`), by a mode (`mode divideByZero: ...`), by a guarantee an earlier step gives
(`step 1 gives real`) - or null, in which case the document records `assumed` and lists it; and `fnGives`,
the guarantees the result carries (`real`, `nonzero`, `nonnegative`) given what the operands carry, so a
quotient of non-negatives is known non-negative above it. A callback on a node leaves nothing guaranteed past
it and is listed as an assumption. A new operation joins the registry by declaring its axioms.

### JProof, the document

`{ strSubject, objTree, objMode, arrSteps, arrAssumptions, arrChecks, arrParts }` with `toString()` and
`verify()`, which returns `{ blnVerified, intStep, strReason }`. Steps are the plan's operations in evaluation
order with their obligations and discharges; checks are per-node facts with the function that re-derives them
(`check(name, claim, fn)`); parts are the documents of components. `verify()` fails a step whose operation is
not at that position of the tree, whose obligations are not the axioms' own, whose discharge the operands do
not give, whose claimed mode is off, whose guarantees the axioms do not give, or whose assumption is used but
not listed; it fails a check that no longer re-derives as recorded, or that was recorded as failing; and it
verifies every part.

### On the other objects

The per-node principle: a matrix or tree built on a proven JNumber mechanism stays proven, but it is checked
node by node, not assumed.

- JMatrix `proof()`: the matrix's own invariants cell by cell (every cell of the shape present or read by the
  absence policy, every cell a real or marked JNumber, the scale whole and positive) with each cell's document
  as a part. JMatrix `proof(name, argument, parameters)`: a calculation's axioms from `g_objJMatrixAxioms`,
  checked against the actual matrices before it runs - `step`: the state has n cells, the transition matrix is
  n x n at the same scale, and every row sums to the scale, one check per row; `multiply`: the shapes conform;
  `add`, `subtract`, `hadamard`, `gate`: the same shape; `normalise`: the total is not zero; `residues`: the
  modulus is not zero. A calculation with no axioms declared is listed as an assumption, never claimed.
  `verify(...)` with the same arguments.
- JControl `proof()`: the program entry by entry - the opcode is an allocated operation, the mode is known,
  the operand is a real value or a mark (the walker's halt and skip), an immediate goto or call lands on an
  entry. The sudoku solver proves at 609 checks.
- JTree `proof()`: node by node - the walk in strict order, every count at least 1, the counts and marks
  summing to `count()`, every node's parent its nearest ancestor on one side (which neighbour the placement
  rule chose cannot be read back without the arrival order, so that is not claimed) - with each node's tree
  of what follows as a part.

## JMatrix

A collection of JNumbers indexed by tuples. With a shape it is a matrix (every cell of the shape is a cell);
without one it is a map (any tuple is a key, the rest are absent). Trees, maps and matrices are one structure
with different constraints on the index set, and JMatrix is that structure. Cells are JNumbers, so everything
above applies to them; the matrix carries one mode for all of them.

```js
var objT = jmatrix([[2, 0, 0], [0, 2, 0], [0, 0, 1]])               // scale by 2 (homogeneous 2-D)
	.calculate('multiply', jmatrix([[1, 0, 3], [0, 1, 4], [0, 0, 1]]), null);   // after a translation (3, 4)

jmatrix([[1, 1], [2, 0]]).calculate('transform', objT, null).toString();   // [["8","10"],["10","8"]]
```

| Member | Does |
|---|---|
| `jmatrix(rows)` | from nested arrays: `[1, 2, 3]` is 1-D, `[[..], [..]]` 2-D, deeper is deeper; `jmatrix()` is an empty map |
| `.shape([r, c, ...])` `.shape()` | set or read the shape; `null` makes a map |
| `.set([i, j], x)` `.cell([i, j])` `.has()` `.remove()` `.count()` `.keys()` `.each(fn)` | the cells |
| `.scale(S)` `.scale()` | a cell stands for cell / S: how fractions and probabilities are held exactly |
| `.absence('poison' | 'ghost' | 'zero')` | what a missing cell reads as (default poison) |
| `.calculate(name, argument, parameters)` | run a registered calculation; `null` for what it does not take |
| `.traverse(name, parameters)` `.walk(name, parameters)` | the index tuples a traversal visits; the cells it visits, as a 1-D matrix |
| `.toArray(form)` `.toString()` | nested arrays of the cells in a `g_objJNumberForm` form (value or name) or `'scaled'`, which prints a scaled cell as a decimal fraction |
| `.mode({...})` `.modes()` `.copy()` | the cells' JNumber mode; a deep copy |

### Traversals

Entries of `g_objJMatrixTraversals`, each `function(objMatrix_a, objParameters_a)` returning an array of index
tuples. The one that matters is `line`: `{ origin, direction, count, wrap }` visits origin + k × direction in
any number of dimensions; leaving the shape throws unless `wrap` is true, when each index wraps modulo its
extent (a tracker's order list, or the prime circle). `row`, `column`, `diagonal` and `all` are lines or
walks over the shape. A new traversal is one assignment:

```js
g_objJMatrixTraversals.antidiagonal = function(objMatrix_a, objParameters_a) { ... return arrIndexTuples; };
```

### Calculations

Entries of `g_objJMatrixCalculations`, each `function(objMatrix_a, varArgument_a, objParameters_a)` returning a
JMatrix or a JNumber. Shipped:

| Name | Argument | Does |
|---|---|---|
| `add` `subtract` `hadamard` | a matrix of the same shape | cell by cell |
| `scalar` | a number or JNumber | every cell times it; `{ scale }` for a scaled scalar |
| `multiply` | a matrix | the matrix product; inner dimensions must agree or it throws |
| `transpose` | | |
| `transform` | a (D+1) x (D+1) homogeneous transformation | applied to every point of an N x D points matrix |
| `sum` `max` `min` | | over the shape, so a hole reads by the absence policy |
| `normalise` | | each cell over the total: shares at the scale; `{ total }` to divide by something else |
| `step` | the transition matrix | one Markov step: the state (n cells, 1-D or 1 x n) times the row-stochastic matrix, scale divided out; the units truncation loses are given back to the cells with the largest remainders, so the mass is exact across any number of steps |
| `probabilityRollup` | | the Probability Engine's roll-up per group, see below |
| `plausibility` | a clue mass vector | the Plausibility Engine's roll-up per hypothesis, see below |
| `gate` | a data matrix | the data times this matrix's gates `(c/c)'`: the mask of the division paper, section 8.7 |

Scales: a product of two scaled matrices keeps the larger scale and divides the other out; a scaled matrix
times an unscaled one keeps its scale. So a rotation held as `[[6, -8], [8, 6]]` at scale 10 is cos 0.6, sin
0.8, and applying it to the point (5, 0) gives (3, 4), exactly. Rotations by angles whose sine and cosine are
not rational are supplied as scaled integers at whatever precision the caller wants; nothing in JMatrix rounds.

### Sets: the matrix creators

Entries of `g_objJMatrixSets`, each `function(objParameters_a)` returning a JMatrix, called through
`jmatrixSet(name, parameters)`. A set is a matrix, so everything above applies to it the moment it exists.

| Name | Parameters | Gives |
|---|---|---|
| `range` | `{ from, to, step }` | an arithmetic progression |
| `build` | `{ count, fn }` | `fn(i)` for i = 0..count-1 |
| `constant` `identity` | `{ shape, value }`, `{ n, scale }` | filled; the unit of multiply |
| `powers` `squares` `triangular` `fibonacci` | `{ base, count }`, `{ count }` | the named sequences |
| `collatz` | `{ start, budget }` | the sequence to 1, or throws at the budget |
| `primes` | `{ set: 'P' or 'negP', count }` or `{ set, upTo }` | the prime set by ordinal or by bound (within the sieve); the cells carry `negativePrimes` |
| `invP` | `{ N }` | the paper's inverse primes, finitely: p_n + negP(N - n + 1) |
| `fill` | `{ count, fn, scale, from, step, denominator, guard }` | `round(fn(x) * scale)` for x = (from + i·step) / denominator, all integers; `fn` a name in `g_objJMatrixFunctions` or a function over JNumbers; exact to the scale, no doubles (see Exact functions) |
| `coprime` | `{ count, from }` | count numbers walking up from `from`, each coprime to every one chosen before it: a set of a defined size with no shared period (from 2 it is the primes; from 100: 100, 101, 103, 107, 109, 111, 113, 119) |
| `geometric` | `{ from, ratio, count }` | a geometric progression |
| `lucas` `pell` `catalan` `bell` `partitions` | `{ count }` | the named sequences, exact (partitions by Euler's pentagonal recurrence; p(100) = 190569292) |
| `harmonicNumerators` `harmonicDenominators` | `{ count }` | H_1 .. H_count in lowest terms, as two sets |
| `composites` `semiprimes` `squarefree` | `{ upTo }` | by bound |
| `factors` | `{ n }` | rows `[prime, exponent]` by trial division with the sieve primes (to 10^7); a cofactor left over is accepted if `isPrime` says so, otherwise the set throws - beyond trial division this library does not guess |
| `divisors` | `{ n }` | all divisors ascending, from the factorisation |
| `totients` `moebius` `sigma` | `{ count }` | phi, mu and the sum of divisors for 1 .. count |
| `pythagorean` | `{ upTo }` | the primitive triples with hypotenuse at most upTo, rows `[a, b, c]`, by Euclid's formula |
| `random` | `{ count, trits }` | from the seeded generator |
| `polynomial` | `{ coefficients, count }` | p(0) .. p(count-1) in exact arithmetic |
| `digits` `trits` | `{ n, radix }`, `{ n }` | a number as the set of its digits (most significant first) or trits (-1, 0, 1) |
| `continuedFraction` | `{ p, q, count }` | the partial quotients of p / q, floor convention, at most count |
| `product` | `{ a, b, fn }` | the cartesian product of two 1-D sets as rows `[a, b]`, or a 1-D set of fn(a, b) |

The traversal `shuffle` visits a matrix in a random order from the seeded generator (Fisher-Yates).


### Exact functions

`g_objJMatrixFunctions` holds `sin`, `cos`, `tan`, `exp`, `log`, `sqrt` and `pi`, each
`fn(objX, objDenominator, objScale, intGuard)` giving `round(f(x / d) * scale)` as a JNumber, computed in
JNumber arithmetic at `scale * 10^guard` (guard 15 unless given) and rounded once at the end: the series
(Taylor for sin, cos and exp, artanh for log, Machin for pi) run until a term is zero at the working unit,
with range reduction first (sin and cos into [-pi, pi], exp by halving and squaring, log by powers of two).
`jmatrixFunction(name, x, d, scale, guard)` calls one directly. There is no double anywhere, so the scale is
whatever you ask for: `jmatrixFunction('sin', 1, 1, '1' + 300 zeros)` is sin 1 to 300 places (checked
against an independent 330-digit computation), pi to 30 places is one call, and `fill` with
`step: jmatrixFunction('pi', 0, 1, 10^12), denominator: 8 * 10^12` samples at exact multiples of pi / 8. The
one honest limit: a value within 10^-guard of a half unit of the scale can round either way; raise `guard`
if a case needs it. A pole of tan cannot be hit in fixed point, so tan near one is large, not an error; an
exact zero cosine throws.

More calculations: `sort`, `distinct`, `reverse` (any shape, the traversal order reversed), `cumulative` and
`differences` (1-D; the prime gaps are `primes` then `differences`), `product`, `count`, `mean` (floor),
`median`, `gcd` and `lcm` of all cells, `determinant` (Bareiss, exact, the scale divided out), `adjugate`,
`inverse` (the adjugate with `objDeterminant` on the result - inverse = adjugate / determinant cell by cell,
the division left to the reader until a cell can hold a ratio; a singular matrix throws), `trace`, `rank`
(fraction-free elimination), `power { n }` (square matrices, n = 0 the identity), `kronecker`, `outer`,
`convolve` (1-D, the polynomial product), `contains`, `indexOf`, `isSubset` (as JNumber 1 / 0 or index),
`histogram { m }` (rows `[residue, count]`), `apply { fn }` (the map, fn given a copy of each cell) and `zip
{ fn }` (cell by cell with the argument's cell), `difference` and `symmetricDifference`.

Set algebra, as calculations: `union` and `intersection` (the values in either or both, each once, ascending,
carrying the first matrix's mode), `bounds` (a 2-cell matrix `[least, greatest]`) and `filter` (`{ min, max }`
inclusive, either optional, or `{ fn }` a predicate given a copy of each cell). `gcd` is on JNumber
(`jnumber(462).gcd(1071)` is 21, Euclid on the blocks) and is what `coprime` builds on.

With the traversals `reverse` (a set from its far end) and `everyNth` (`{ n, offset }`) and the calculations
`shift` (every cell plus a constant), `overlap` (how many values two sets share) and `residues` (`{ m }`,
every cell mod m, positions on a circle), the negative-primes paper's manipulations are one line each:

```js
jmatrixSet('primes', { set: 'P', count: 10 })
	.calculate('add', jmatrixSet('primes', { set: 'negP', count: 20 }).walk('everyNth', { n: 2, offset: 1 }), null);
// the paper's section 5 table: -1, -4, -8, -12, -18, -24, -26, -34, -38, -42

jmatrixSet('primes', { upTo: 100 })
	.calculate('overlap', jmatrixSet('primes', { set: 'negP', upTo: 100 }).calculate('shift', 100, null), null);
// section 6: the overlaps of P and negP + k are the ways to write k as a sum of two primes: 12 for 100
```

### Matrices as probability

The prior art is the Markov chain: a row-stochastic matrix (each row a distribution, summing to 1) times a
state vector is one step of the chain, and powers of the matrix are its evolution. With a scale that is exact
here: `[[0.9, 0.1], [0.5, 0.5]]` is `jmatrix([[900, 100], [500, 500]]).scale(1000)`, and `step` from the
state `[1, 0]` gives `[0.9, 0.1]`, then `[0.86, 0.14]`.

The two engines' formulas (from *Probability Engine and Plausibility Engine - every formula that is
implemented*) are calculations:

- `probabilityRollup` on a groups x 2 matrix of (value V, row count n) with `{ total: T, k: 8, priors: [...],
  scale: 10^9 }` returns groups x 4: share V/T, estimate (share n + prior k)/(n + k), low, high, with margin
  0.5/sqrt(n + k) done as floor(sqrt(S^2 / 4(n + k))), which is exact to the scale (floor(sqrt(y)) =
  floor(sqrt(floor(y)))). A null prior means "use the share", as the engine does.
- `plausibility` on a clues x hypotheses stance table (1 supports, -1 contradicts, 0 neutral) with the clue
  mass vector (weight x status weight, scaled) returns hypotheses x 3: belief S/T, plausibility 1 - C/T,
  point (S + N/2)/T.

The tests check both against the float formulas to within one unit of the scale.

### Holes, and the two-run mask

A matrix with holes read under `poison` gives `#` for every result a hole reaches: a dependency map. Read
under `ghost` it gives every result the present cells support: the partial answer. Read under `zero` it
is the sparse-matrix convention. The same matrix, the same calculation, three readings; which holes are
faults and which are filters is the absence policy, declared, never a silent zero. `gate` makes the mask
explicit as a matrix of `1` and `#'` and applies it by multiplication, so masks compose by multiplying.

### Files

- `jmatrix.js` - JMatrix, `jmatrix()`, the two registries; needs `jnumber.js` first
- `jmatrix.min.js` - Closure output; in node it requires `jnumber.min.js`
- `tools/jnumbertest/jmatrixtest.js` - its regression test

## JControl: the control vector and its machine

A control vector is a program held as data: an N x 3 JMatrix of (operation, addressing mode, operand)
triples. Because it is a matrix it can be stored in the bytes form, computed by a calculation, and masked by a
gate: a masked entry's operand is `#'` and the entry steps aside; a `#` operand halts the machine. JControl is
the machine that walks it: a program counter, an accumulator, a memory map, any number of ordinal-numbered
stacks, a return stack for `call`, and a step budget. It is a two-stack machine when two stacks are in use,
which is Turing complete, and the budget is what makes a run sizeable.

```js
var objMachine = new JControl();
objMachine.memory().set([0], 1071).set([1], 462);
objMachine.program([
	['load', 'direct', 1],        // acc = b
	['gate', 'accumulator'],      // acc = 1 if b != 0, else #'
	['multiply', 'immediate', 5], // acc = 5, or #'
	['goto', 'accumulator'],      // 5 is the loop body; #' falls through
	['halt', 'immediate'],
	['load', 'direct', 0],        // acc = a
	['remainder', 'direct', 1],   // acc = a mod b
	['push', 'immediate', 1],
	['load', 'direct', 1],
	['store', 'immediate', 0],    // a = b
	['pop', 'immediate', 1],
	['store', 'immediate', 1],    // b = a mod b
	['goto', 'immediate', 0]
]).run(1000);
objMachine.memory().cell([0]).toString();   // '21'
```

There is no compare-and-branch. The test is the paper's gate: `gate` turns the accumulator into `1` or `#'`,
a multiply turns that into a target or `#'`, and `goto` on the accumulator jumps or falls through. The branch
is arithmetic.

Branch on zero is the gate inverted by arithmetic: `gate`, `subtract 1` (1 becomes 0, `#'` becomes -1), `gate`
again, multiply, goto. The assembler takes labels: a row that is a string names the next entry, and a string
operand that is a label becomes its entry number.

### Turing completeness: the sudoku solver

Unbounded cells, indirect addressing and the gate branch make the machine a counter machine with any number
of registers, which is enough. The demonstration is `tools/sudoku/sudoku.js`: a sudoku solver as a control
vector - depth-first search with backtracking, the grid in memory 0..80, the trail on stack 1, every decision a
gate-and-goto. About 150 entries. The classic puzzle (`530070000...`) solves in 8,361,391 steps, about 65 s;
a grid with 20 to 30 empties in under a second, which is what the test runs. No solution ends with the
backtrack popping an empty stack: the pop steps aside under the ghost absence policy and the -1 loaded before
it is the answer.

| Member | Does |
|---|---|
| `.program(rows or matrix)` | the control vector; rows are `[name, mode, operand]` for `jcontrolAssemble` |
| `.programRegister(rows or matrix)` | another control vector, by ordinal, for `substitute` |
| `.run(budget)` | runs until the program ends, halts, is poisoned, or the budget is spent; returns `describe()` |
| `.describe()` `.plan()` | state, counter, steps, accumulator, stack depths; the decoded program and budget, nothing run |
| `.memory()` `.stack(n)` `.accumulator()` | the memory map; stack n bottom first as a 1-D matrix; the accumulator |
| `.absence(policy)` | what an empty pop or an unset address reads as: poison halts, ghost skips the entry, zero reads 0 |
| `.push(n, x)` `.pop(n)` `.jump(i)` `.halt()` `.setAccumulator(x)` | for operations to use |

Addressing modes, `g_objJControlModes`: `immediate` (the operand is the value), `direct` (a memory address),
`indirect` (the address of a cell holding the address), `accumulator` (the operand is ignored).

Operations, `g_objJControlOperations`, each `function(objMachine_a, objOperand_a, intEntry_a)` with the operand
already resolved: `load`, `store`, `add`, `subtract`, `multiply`, `divide`, `remainder`, `abs`, `negate`,
`sqrt`, `shiftTrits`, `tritAnd`, `tritOr`, `tritXor`, `tritNot`, `gate`, `goto`, `call`, `return`,
`substitute`, `push`, `pop`, `halt`. A new one is an assignment; `jcontrolAssemble` gives it an opcode in
`g_arrJControlOpcodes` the first time it is used, so programs stay integer matrices.

Tritwise operations are on JNumber as well: `tritAnd` (per-trit minimum), `tritOr` (maximum), `tritXor` (sum
without carry, balanced), `tritNot` (negation, which is also negating the number), `shiftTrits(k)` (times or
divided by 3^k).

### Files

- `jcontrol.js` - JControl, `jcontrolAssemble`, `jcontrolDisassemble`, the registries; needs `jnumber.js` and `jmatrix.js`
- `jcontrol.min.js` - Closure output; in node it requires the other two `.min.js`
- `tools/jnumbertest/jcontroltest.js` - its regression test

## Design notes and open points

Decisions and limits worth knowing before relying on the extensions, recorded here rather than in code.

### The interaction table

Each extension defines its own values; the cross cases are the library's. What holds now:

| Case | Rule |
|---|---|
| poison against anything, including an infinitesimal | poison |
| ghost against an infinitesimal under + and - | the infinitesimal, tier intact |
| ghost or poison in `compare` and its friends | throws (compare needs two real values) |
| `0...n / 0...m` (both bases zero) | the denominator's mark: poison, or ghost if marked (the paper's 0/0 seam) |
| real `x / 0...1` | throws: it is an infinite, and no infinite tier exists; a wrong answer that looks plausible is worse than a stop. `0...a / 0...b` still takes the denominator's mark |
| `remainder` with an infinitesimal operand | throws |

Anything not in the table throws. The table is meant to stay small and explicit.

### Infinitesimals on an integer base

The reference implementation is ULP-relative: ten elevations carry one unit in the last printed decimal place
of a float base. An arbitrary-size integer has no ULP, so here the unit is 1: ten elevations (the radix) carry
one into the base, and offset, elevation and nudge count are exact second components beside it. Every row of
the reference tests passes unchanged because they only ever used the unit. The nudge count is a JNumber, so it
is unbounded, which is the one property the paper says a float cannot give.

### Negative primes are an index structure

`isPrime`, `factorCount` and `primeSet` are about one value and belong on JNumber. `primeIndex` and `nthPrime`
are ordinal positions in a set, and the rest of the paper (shifts, every-2nd negP, invP, the Goldbach overlap
count, circle stepping) is traversal of that set. Their natural home is a JMatrix traversal, `primes` with
`{ set, from, count }`, with the flag deciding whether negP exists. The two ordinal functions will move there
when that traversal is built.

### invP's index at infinity

The negative-primes paper indexes negP from its far end, `negP(∞ - n + 1)`, and cites the hyperreals, where one
object H is both an infinite index and the reciprocal of an infinitesimal. The infinitesimal framework as
built has no infinite: `...9` is the largest elevation before a unit carry. The identification exists only once
the paper's two-tier split is built, an infinite tier whose unit is 1 / `...1`. When it is, invP's ∞ is that H
and Negative Primes depends on the infinitesimal flag. No second infinite will be invented for invP alone.

### Scaled probabilities are not exact

A cell at scale S truncates at every multiply (the scale is divided back out) and every normalise. The error
is one unit of the scale per cell per step, not only at the end, and across a chain it compounds: a
row-stochastic 3x3 at scale 1000 stepped 200 times lost 29% of the state's mass to truncation before `step`
was made to give the lost units back (largest remainders). `step` now keeps the total exact; each cell still
carries its per-step unit. The exact alternative is a ratio cell: numerator and
denominator both JNumbers, exact through any chain, with one truncation at output when a decimal is asked
for. Denominators grow, and the plan can size that. Ratios are the recommended probability cell when they are
built; the scale stays as an output form and as the fast option.

### Logarithms

No log has an exact integer value, so entropy and the information measures cannot be "all accurate" as
points. They can be exact as intervals: a scaled log is an integer log in a base near 1 (scale S in base b is
base b^(1/S)), which is how probability work has been done in integers since Napier's tables (radius 10^7),
Turing's decibans, decibels and cents, and integer log-probability decoders. In the log domain multiplying
probabilities is adding integers, which is exact; the error moves to conversion and to the log-of-sum step
that normalising needs. Base 3 comes free: the whole part of log₃ x is the trit length of x minus one, so only
the fraction is computed, to a stated number of trits with a known bound, and returned as an interval.

### The engines

- Plausibility: neutral counts in T (`N = T - S - C`), so neutral is not the ghost. "Status missing means
  assumed" is a silent default upstream of the mass vector; when the status table becomes a matrix, the absence
  policy replaces it. The paper's selector test (how unevenly a clue falls across hypotheses) is a per-column
  statistic the current engine does not have; it would be one more calculation.
- Probability Engine: the prior weight k = 8 is a pseudo-count, which is where a `0...n` nudge tally would go.

### Kept out of the number

Shapes (nonoid, cuboid and the like) belong to the map layer as traversals; discrepancy and occupancy tests
are calculations in the registry. Neither belongs in JNumber.

## JTree: a data tree for probability analysis

`jtree.js`, on JNumber and JMatrix. Values go in one at a time; the tree is built by the data and read at any
resolution afterwards. Not an exact match to a named structure: it is related to a counting binary search
tree (the store), a single-linkage dendrogram (one of its reads) and a context tree with back-off (another),
and it is kept as its own thing so that either the known forms or this one can be used as suits.

The one placement rule, left-loaded: a value equal to a node raises that node's count; otherwise it lands in
the gap between its two neighbours and becomes a child of the nearer one - under the left neighbour's right
branch or the right neighbour's left branch - and when equidistant it takes the left neighbour's right branch.
Whatever that branch held moves under the new node, so the in-order walk stays sorted. That is what stops it
being a number line and makes it a tree: every value has a parent.

Nothing is stored but values, counts and branches. No weight is kept anywhere; every weight is a read -
count over total, count over gap, counts rolled up to a cut, recency - computed when asked, exact, from the
same tree. Change the read and the same data is a different model with nothing retrained.

What depends on arrival order and what does not: the first value is the root and the branch shape records
arrival; the walk (values with counts), the gaps and every read made from them - level, bucket, dendrogram,
density, probability, entropy, next - are the same for any arrival order. The tests check this.

```js
var objTree = jtree([10, 30, 12, 28, 12, 30, 30]);	// or jtree().add(10).add(30)...
objTree.toString();                       // 10:1 12:2 28:1 30:3
objTree.read('level', { n: 1 });          // [[10, 12, 3], [28, 30, 4]]: cut at the largest gap
objTree.read('probability', { from: 12, to: 28 });   // [3, 7, 0, 0]: an exact fraction, no failed observations
objTree.read('entropy', { scale: 1000000 });         // 1277034: H in nats, round(H * 10^6), through the exact log
```

Reads, entries of `g_objJTreeReads`, `fn(objTree_a, objParameters_a)`, called by `read(name, parameters, fn)`
(the callback, if given, may replace the result):

| Read | Parameters | Gives |
|---|---|---|
| `walk` | | rows `[value, count]` in order |
| `gaps` | | the differences between consecutive distinct values |
| `level` | `{ n }` | the groups after cutting the n largest gaps (equal gaps: leftmost first): rows `[from, to, count]`, counts rolled up; fewer gaps than n gives every value alone - the level asked for, or the deepest the data reaches, whichever is lower |
| `bucket` | `{ width }` | the values grouped by an increment: `(k-1)·width < v <= k·width`, a boundary value to the bucket on its left; rows `[lower, upper, count]`. Tenths, hundredths, thousandths of the scale are this read with that width |
| `dendrogram` | | single-linkage hierarchy: one row per merge `[left group, right group, height, population]`, groups 0..n-1 the values in order, n onwards the merges; smallest gaps first, leftmost on ties. Derived from the gaps, not the branch shape, because heights along a branch need not be monotone |
| `density` | | rows `[value, count, span2]`, span2 the gap to the left plus the gap to the right (an edge counts its one gap twice); count / (span2 / 2) is the density as an exact fraction |
| `probability` | `{ from, to }` | `[count in range, total, poison, ghost]`: count / total is the lower bound of the probability, (count + poison + ghost) / total the upper; the truth is in between when observations failed |
| `entropy` | `{ scale, guard }` | round(H · scale) over the known values, H in nats, every log exact at scale · 10^guard, rounded once; the unknown share is `marks()` beside it, not folded in as one more outcome |
| `grid` | `{ widths: [wx, wy] }` | a tree of `[x, y]` tuples cut on both axes: rows `[x lower, y lower, count]` - a heat map at the increments chosen, left-loaded on both axes |
| `recency` | | rows `[value, count, last arrival ordinal]` |
| `next` | `{ context: [...] }` | for tuples: the outcomes seen after the context as rows `[value, count]`, a failed or half-failed outcome among them as `#` or `#'`, with `intDepth` on the result; an unseen context backs off by dropping its oldest element until something matches; a context may hold a mark (`[1, '#']`: what followed an unknown) |

Tuples: `add([v1, ..., vk, outcome])` puts v1 in this tree and the rest in the node's own tree of what
follows, so a context tree is the same object. Feed a stream by adding each window of k values and the value
after it; then `next` is the distribution of the following value given the last k - an order-k prediction as
exact fractions, with back-off falling out of the level clamp - and `under([...])` is the subtree itself.
There are no weights: the data is the model, a new value is one descent, and the prediction can be pointed at.

Poison and ghost: a `#` or `#'` added is an observation that failed or half-failed, and it keeps its position
- a node beside the order with a count and its own tree of what follows - and stays in every total, because
an unknown outcome is still part of the probability. `add([1, '#', 7, 8])` is "caught, face unread, landed
at (7, 8)": the landing goes in under the mark, `next { context: [1] }` shows `#` among the faces with its
count, `under([1, '#'])` is where the unread faces landed. The order reads (gaps, level, bucket, dendrogram,
density, recency) see real values only, since a mark has no place on the line. A value that is neither a
number nor a mark throws.

Seeding: a prior is counts. Four faces assumed equal is `jtree([1, 2, 3, 4])`; a strong belief is more of
each; from then on real observations are indistinguishable from seed and outweigh it in time. Keep the seed in
a second tree to read how much of a result is prior.

The knucklebones capture, one tuple per throw `[caught, face, x, y]`: `probability { from: 1, to: 1 }` on the
root is the catch rate, `next { context: [1] }` the face given a catch, `under([1, face]).read('grid', ...)`
the landings on the hand at any cell size - the same throws read at three resolutions, nothing re-thrown.

Also on a tree: `count()` (values added, marks included), `nodes()` (distinct real values), `marks()` (the
two counts), `depth()`, `parents()` (the branch shape, for looking at what the rule built), `walk()` (the
real nodes in order), `node(v)` (a node, the mark nodes for `'#'` and `"#'"`).

## TODO

Everything on the earlier list of common base operations is built (JNumber: lcm, pow, root, log, factorial,
binomial, primorial, modInverse, isSquare, isPowerOf, the digit and trit counts, divmod, random, jacobi,
isProbablePrime; the sets and calculations listed above). What remains is the design work, and each is a
decision before it is code:

- ratio cells: a cell holding an exact fraction, which would make `inverse` a true inverse, `normalise` exact
  and the Probability Engine's cells fractions without a scale; the open question is whether a ratio is a
  JNumber mode or a second value kind
- the infinite tier: the reciprocal of `0...1`; `x / 0...1` throws until it exists
- logarithms as scaled intervals (the exact `log` in the function registry is a point value at a scale; the
  interval form carries the rounding as a pair)
- `primeIndex` and `nthPrime` as a traversal rather than JNumber methods
- the tree / map / matrix conformance table, and the mask semantics of a map read as a matrix, written down
- proofs: the symbol node in the plan tree and the rewrite rules (`commute`, `associate`, `distribute`,
  `cancel`, `induction`), which is the search half of `proof()`; and axioms for the calculations that declare
  none, so `proof(name, ...)` lists fewer assumptions
- JTree: `grid` past two axes; a read that returns the dendrogram cut at a height rather than a count of cuts
- JControl: fewer JNumber instances per step (the constructor is the cost; the sudoku solver is 8.4M steps at
  about 7.7 us each)
- factorisation past trial division (Pollard rho would be the honest next step, still exact, still able to
  say "not found")
- Knuth D normalisation in division: deliberately not adopted; the three-limb window is tighter

## How the arithmetic runs

The block is storage. All arithmetic is on the FPU: a 12-trit window of the block (3 bytes, a limb) is read
out as a double, worked on, and packed back. 12 trits (values -265720..265720) is the window size at which
every intermediate stays under 2^53 and so exact: a limb sum with carry, a limb product (7.1e10), and a
multiply column holding 100,000 products before a carry pass.

- add/subtract: limb at a time with a carry, no workspace
- multiply: schoolbook on limbs below 32768 bytes an operand; above that the number-theoretic transform
  described in the next section
- divide: limb at a time; each quotient limb is estimated on the FPU from the three leading limbs of the
  remainder and divisor, subtracted out, and the final remainder settled to `0 <= r < |b|`
- `toString()`: repeated division by 10^9 on limbs; `value('...')` is the reverse

Packing is table-driven per byte: 4 trits (values -40..40) to a byte code and back.

## Speed (this machine, Node 22)

| digits | parse string | square | `toString()` | divide square by n |
|---|---|---|---|---|
| 2,000 | 9 ms | 3 ms | 9 ms | 8 ms |
| 10,000 | 55 ms | 9 ms | 95 ms | 49 ms |
| 50,000 | 1.1 s | 89 ms | 2.2 s | 1.1 s |
| 300,000 | 85 s | 0.9 s (NTT) | 80 s | |
| 1,150,000 | | 7.9 s (NTT, two primes) | | |

Multiply is n log n. The decimal conversions and divide are still n^2: at a million digits the multiply
takes seconds and the conversion to decimal takes a quarter of an hour. So large values are kept and
combined in their trit blocks and only converted when something has to be read. A divide-and-conquer
decimal conversion is the next step if that is needed.

## The NTT multiply: construction

A multiply is a convolution of digit sequences. The schoolbook does it directly (every digit of a against
every digit of b, n^2 products). A transform does it in n log n: transform both sequences, multiply the
transforms pointwise, transform back. The usual transform is the FFT over complex floats, which brings
rounding error and a size ceiling. This library uses the number-theoretic transform (NTT) instead: the
same butterfly, but over the integers modulo a prime, so every value is an integer and the convolution is
exact. There are no floats anywhere in it; the doubles hold integers under 2^53.

### The coefficients

One coefficient per byte of the block: 4 trits, a value in -40..40. No limb assembly is needed, the bytes
are read straight out of the block through the unpack table. Negative values are fine: a residue mod p
stands for a whole class, and -3 is simply stored as p - 3.

### The primes

An NTT of length N needs a prime p with N dividing p - 1, and an element of order N (a power of a primitive
root). The two used are

- p1 = 2013265921 = 15 x 2^26 + 1, primitive root 31
- p2 = 1811939329 = 27 x 2^26 + 1, primitive root 13

so transforms up to 2^26 exist for both. A product of two residues under 2^31 would pass 2^53, so a
residue multiply is done in halves: `(a * bh mod p) * 65536 + a * bl`, with every intermediate under 2^48.

### How many primes

A convolution coefficient is a sum of products of coefficients: at most min(nA, nB) x 40 x 40 in magnitude,
so the bound is 1600 x min(nA, nB). The transform gives each coefficient modulo p, which pins it down only
if the true value is inside the symmetric range -(p-1)/2 .. (p-1)/2. One prime covers that up to about
566,000 bytes an operand (2.26 million trits). Beyond that the convolution is done modulo both primes and
the coefficient is rebuilt by the Chinese remainder theorem.

### Symmetric residues and the sign

Residues are usually written 0 .. p-1. Here the output residue is taken symmetric, -(p-1)/2 .. (p-1)/2,
because the coefficients are signed. With one prime, that symmetric residue is the coefficient. With two,

    c = r1 + p1 * t,  where  t = (r2 - r1) * p1^-1  mod p2, taken symmetric

Since |c| is far below p1 x p2, t is small (under 128 for anything this library can hold), and p1 x t is
exact in a double. The sign of the product falls out of the arithmetic: balanced digits carry it, no
separate sign handling exists.

### Carry and pack

The coefficients are then carried in base 81 (`carry = round(sum / 81)`, nearest, so the digit stays in
-40..40) and each digit packed to its byte through the pack table. The carry step is the only place the
coefficients are turned back into trits.

### Pieces

A transform is capped at 2^24 coefficients (128 MB of doubles). Longer operands are cut into pieces of 2^23
bytes and every pair of pieces is convolved and added into the coefficient array at its offset. Work grows
with the number of piece pairs; a gigabyte operand is 128 pieces.

### Worked example

a = 7 and b = -5. In balanced ternary 7 = 9 - 3 + 1, trits (1, -1, 1); -5 = -9 + 3 + 1, trits (-1, 1, 1).
Each is one byte of the block, so each is one coefficient: a = 7, b = -5. Convolution length 1, N = 1: the
transform is the identity and the pointwise product is 7 x (-5) = -35, held mod p1 as p1 - 35. Symmetric
residue: -35. Carry in base 81: sum = -35, carry = round(-35 / 81) = 0, digit = -35, packed as the byte for
-35, which is the trits (-1, -1, 0, 1) = -27 - 9 + 1. Result block: one byte, value -35. No float anywhere.

With longer operands the same happens coefficient by coefficient, the transform only being the fast way
to form all the sums of products at once.

## Files

- `jnumber.js` - the class, the `jnumber` / `upTack` / `downTack` functions and `g_objJNumberForm`
- `jnumber.min.js` - Closure output of the same
- `jmatrix.js`, `jmatrix.min.js` - JMatrix (see its section)
- `jcontrol.js`, `jcontrol.min.js` - JControl (see its section)
- `jtree.js`, `jtree.min.js` - JTree (see its section); needs `jnumber.js` and `jmatrix.js`
- `tools/jnumbertest/` - regression tests (see its README)
- `tools/sudoku/` - the sudoku solver control vector (see its README)

## Lint

Linted with JSHint (`esversion: 5, curly, eqeqeq, plusplus, undef, unused`) and the Closure compiler at
`--warning_level VERBOSE`: 0 errors, 0 warnings. The JavaScript Lint `jsl.default.conf` run is still to be
done on your side; the file is written to that standard.

## This demo

`jmathsDemo.html` runs the four libraries in the browser and shows each section's result through the suite's
own List Renderer and Text Editor (copies of `listRenderer.js` and `textEditor.js` sit beside it, as the other
demos do). `jmathsDemo.js` is the page's behaviour, bound only to `ge-` classes; `jmathsDemo.css` holds every
style. `sudoku.js` is the control-vector sudoku solver from `tools/sudoku/`. The libraries are the source
files; the README above is theirs.
