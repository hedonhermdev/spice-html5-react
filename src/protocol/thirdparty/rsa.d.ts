/*
 * Type declarations for rsa.js - RSA public key operations
 * Original: http://www-cs-students.stanford.edu/~tjw/jsbn/
 * Copyright (c) 2003-2005  Tom Wu - All Rights Reserved.
 */

import { BigInteger } from './jsbn';

/**
 * RSA key object for public-key encryption.
 * Only public key operations (encrypt) are supported.
 */
export class RSAKey {
    /** RSA modulus (public key N) */
    n: BigInteger | null;
    /** RSA public exponent */
    e: number;
    /** RSA private exponent (not used in this project) */
    d: BigInteger | null;
    /** RSA prime p (not used in this project) */
    p: BigInteger | null;
    /** RSA prime q (not used in this project) */
    q: BigInteger | null;
    /** d mod (p-1) (not used in this project) */
    dmp1: BigInteger | null;
    /** d mod (q-1) (not used in this project) */
    dmq1: BigInteger | null;
    /** CRT coefficient (not used in this project) */
    coeff: BigInteger | null;

    constructor();

    /** Set the public key fields N and e from hex strings */
    setPublic(N: string, E: string): void;

    /** Perform raw public key operation: return x^e (mod n) */
    doPublic(x: BigInteger): BigInteger;

    /** Return the PKCS#1 RSA encryption of text as an even-length hex string */
    encrypt(text: string): string | null;
}
