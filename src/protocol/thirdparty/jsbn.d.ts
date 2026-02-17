/*
 * Type declarations for jsbn.js - Basic JavaScript BigInteger library
 * Original: http://www-cs-students.stanford.edu/~tjw/jsbn/
 * Copyright (c) 2003-2005  Tom Wu - All Rights Reserved.
 */

/**
 * BigInteger class for arbitrary-precision arithmetic.
 * Used internally for RSA operations.
 */
export class BigInteger {
    /** Number of significant words */
    t: number;
    /** Sign: 0 for positive, -1 for negative */
    s: number;
    /** Internal digit representation (indexed) */
    [index: number]: number;

    /** Internal digit bit-width */
    DB: number;
    /** Internal digit mask */
    DM: number;
    /** Internal digit value */
    DV: number;
    /** 2^52 for floating point precision */
    FV: number;
    /** F1 = 52 - DB */
    F1: number;
    /** F2 = 2*DB - 52 */
    F2: number;

    /**
     * Create a BigInteger.
     * - new BigInteger(null) — uninitialized
     * - new BigInteger(ba, 256) — from byte array
     * - new BigInteger(ba) — from byte array (radix 256)
     * - new BigInteger(str, radix) — from string
     * - new BigInteger(number, bits, rng) — random prime (not used here)
     */
    constructor(a: number[] | string | null, b?: number | null, c?: any);

    /** Return string representation in given radix */
    toString(b?: number): string;

    /** Return the negation of this BigInteger */
    negate(): BigInteger;

    /** Return the absolute value */
    abs(): BigInteger;

    /** Compare: returns positive if this > a, negative if this < a, 0 if equal */
    compareTo(a: BigInteger): number;

    /** Return the number of bits in this integer */
    bitLength(): number;

    /** Return this mod a */
    mod(a: BigInteger): BigInteger;

    /** Return this^e % m, where 0 <= e < 2^32 */
    modPowInt(e: number, m: BigInteger): BigInteger;

    /** Copy this to r */
    copyTo(r: BigInteger): void;

    /** Set from integer value */
    fromInt(x: number): void;

    /** Set from string/byte-array with given radix */
    fromString(s: number[] | string, b: number): void;

    /** Clamp off excess high words */
    clamp(): void;

    /** r = this << n*DB */
    dlShiftTo(n: number, r: BigInteger): void;

    /** r = this >> n*DB */
    drShiftTo(n: number, r: BigInteger): void;

    /** r = this << n */
    lShiftTo(n: number, r: BigInteger): void;

    /** r = this >> n */
    rShiftTo(n: number, r: BigInteger): void;

    /** r = this - a */
    subTo(a: BigInteger, r: BigInteger): void;

    /** r = this * a */
    multiplyTo(a: BigInteger, r: BigInteger): void;

    /** r = this^2 */
    squareTo(r: BigInteger): void;

    /** divide this by m, quotient and remainder to q, r */
    divRemTo(m: BigInteger, q: BigInteger | null, r: BigInteger | null): void;

    /** Return negative inverse of this mod 2^DB */
    invDigit(): number;

    /** Return true if this is even */
    isEven(): boolean;

    /** this^e using reduction z */
    exp(e: number, z: any): BigInteger;

    /** Multiply function (am1/am2/am3) selected at load time */
    am(i: number, x: number, w: BigInteger, j: number, c: number, n: number): number;

    /** The constant 0 */
    static ZERO: BigInteger;
    /** The constant 1 */
    static ONE: BigInteger;
}
