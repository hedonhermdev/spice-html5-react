/*
   Copyright (C) 2012 by Jeremy P. White <jwhite@codeweavers.com>

   This file is part of spice-html5.

   spice-html5 is free software: you can redistribute it and/or modify
   it under the terms of the GNU Lesser General Public License as published by
   the Free Software Foundation, either version 3 of the License, or
   (at your option) any later version.

   spice-html5 is distributed in the hope that it will be useful,
   but WITHOUT ANY WARRANTY; without even the implied warranty of
   MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
   GNU Lesser General Public License for more details.

   You should have received a copy of the GNU Lesser General Public License
   along with spice-html5.  If not, see <http://www.gnu.org/licenses/>.
*/

/*----------------------------------------------------------------------------
**  ticket.ts
**      TypeScript rewrite of ticket.js — RSA ticket encryption functions
**      for SPICE authentication.
**
**      Uses vendored third-party RSA/BigInteger/SHA1 libraries via .d.ts
**      declaration files.  The vendored JS is kept as-is per project policy.
**--------------------------------------------------------------------------*/

import { RSAKey } from './thirdparty/rsa.js';
import { BigInteger } from './thirdparty/jsbn.js';
import { SecureRandom } from './thirdparty/rng.js';
import { rstr_sha1 } from './thirdparty/sha1.js';

const SHA_DIGEST_LENGTH = 20;

/*----------------------------------------------------------------------------
**  OAEP padding functions.  Inspired by the OpenSSL implementation.
**--------------------------------------------------------------------------*/

/**
 * Mask Generation Function 1 (MGF1) using SHA-1.
 * Fills `mask` with HMAC-derived bytes seeded from `seed`.
 */
function MGF1(mask: number[], seed: number[]): void {
    let outlen = 0;
    for (let i = 0; outlen < mask.length; i++) {
        let comboBuf = '';

        for (let j = 0; j < seed.length; j++) {
            comboBuf += String.fromCharCode(seed[j] as number);
        }
        comboBuf += String.fromCharCode((i >> 24) & 255);
        comboBuf += String.fromCharCode((i >> 16) & 255);
        comboBuf += String.fromCharCode((i >> 8)  & 255);
        comboBuf += String.fromCharCode((i)       & 255);

        const comboHash = rstr_sha1(comboBuf);
        for (let j = 0; j < comboHash.length && outlen < mask.length; j++, outlen++) {
            mask[outlen] = comboHash.charCodeAt(j);
        }
    }
}

/**
 * RSA OAEP padding (PKCS#1 v2.0).
 *
 * @param tolen - Total padded output length in bytes
 * @param from - Input data as a raw string
 * @param param - Optional OAEP label string (defaults to "")
 * @returns Padded message as a raw string, or null on error
 */
function rsaPaddingAddPkcs1Oaep(tolen: number, from: string, param?: string): string | null {
    const seed = new Array<number>(SHA_DIGEST_LENGTH);
    const rand = new SecureRandom();
    rand.nextBytes(seed);

    const dblen = tolen - 1 - seed.length;
    const db = new Array<number>(dblen);
    const padlen = dblen - from.length - 1;

    if (param === undefined) {
        param = '';
    }

    if (padlen < SHA_DIGEST_LENGTH) {
        console.log('Error - data too large for key size.');
        return null;
    }

    for (let i = 0; i < padlen; i++) {
        db[i] = 0;
    }

    const paramHash = rstr_sha1(param);
    for (let i = 0; i < paramHash.length; i++) {
        db[i] = paramHash.charCodeAt(i);
    }

    db[padlen] = 1;
    for (let i = 0; i < from.length; i++) {
        db[i + padlen + 1] = from.charCodeAt(i);
    }

    const dbmask = new Array<number>(dblen);
    MGF1(dbmask, seed);

    for (let i = 0; i < dbmask.length; i++) {
        db[i]! ^= dbmask[i] as number;
    }

    const seedmask = new Array<number>(SHA_DIGEST_LENGTH);
    MGF1(seedmask, db);

    for (let i = 0; i < seedmask.length; i++) {
        seed[i]! ^= seedmask[i] as number;
    }

    let ret = '';
    ret += String.fromCharCode(0);
    for (let i = 0; i < seed.length; i++) {
        ret += String.fromCharCode(seed[i] as number);
    }
    for (let i = 0; i < db.length; i++) {
        ret += String.fromCharCode(db[i] as number);
    }
    return ret;
}

/**
 * Result of ASN.1 length parsing: [newOffset, length].
 */
type AsnLengthResult = [number, number];

/**
 * Parse an ASN.1 DER length field.
 *
 * @param u8 - Byte array to read from
 * @param at - Position to start reading
 * @returns [newOffset, length] or null on error
 */
function asnGetLength(u8: Uint8Array, at: number): AsnLengthResult | null {
    let len = u8[at++];
    if (len === undefined) {
        return null;
    }
    if (len > 0x80) {
        if (len !== 0x81) {
            console.log("Error: we lazily don't support keys bigger than 255 bytes. It'd be easy to fix.");
            return null;
        }
        len = u8[at++];
        if (len === undefined) {
            return null;
        }
    }

    return [at, len];
}

/**
 * Find an ASN.1 SEQUENCE tag at the given position.
 *
 * @param u8 - Byte array to read from
 * @param at - Position to start reading (default 0)
 * @returns [contentOffset, contentLength] or null on error
 */
function findSequence(u8: Uint8Array, at: number = 0): AsnLengthResult | null {
    if (u8[at++] !== 0x30) {
        console.log('Error: public key should start with a sequence flag.');
        return null;
    }

    const lenblock = asnGetLength(u8, at);
    if (!lenblock) {
        return null;
    }
    return lenblock;
}

/*----------------------------------------------------------------------------
**  Extract an RSA key from a memory buffer
**--------------------------------------------------------------------------*/

/**
 * Parse a DER-encoded RSA public key from an ArrayBuffer.
 *
 * The buffer contains a SubjectPublicKeyInfo ASN.1 structure:
 *   SEQUENCE { SEQUENCE { OID, NULL }, BIT STRING { SEQUENCE { INTEGER n, INTEGER e } } }
 *
 * @param mb - ArrayBuffer containing the DER-encoded public key
 * @param at - Offset into the buffer to start parsing (default 0)
 * @returns RSAKey instance with n and e set, or null on parse error
 */
function createRsaFromMb(mb: ArrayBuffer, at: number = 0): RSAKey | null {
    const u8 = new Uint8Array(mb);

    /* We have a sequence which contains a sequence followed by a bit string */
    let seq = findSequence(u8, at);
    if (!seq) {
        return null;
    }

    at = seq[0];
    seq = findSequence(u8, at);
    if (!seq) {
        return null;
    }

    /* Skip over the contained sequence */
    at = seq[0] + seq[1];
    if (u8[at++] !== 0x3) {
        console.log('Error: expecting bit string next.');
        return null;
    }

    /* Get the bit string, which is *itself* a sequence.  Having fun yet? */
    let lenblock = asnGetLength(u8, at);
    if (!lenblock) {
        return null;
    }

    at = lenblock[0];
    if (u8[at] !== 0 || u8[at + 1] !== 0x30) {
        console.log('Error: unexpected values in bit string.');
        return null;
    }

    /* Okay, now we have a sequence of two binary values, we hope. */
    seq = findSequence(u8, at + 1);
    if (!seq) {
        return null;
    }

    at = seq[0];
    if (u8[at++] !== 0x02) {
        console.log('Error: expecting integer n next.');
        return null;
    }
    lenblock = asnGetLength(u8, at);
    if (!lenblock) {
        return null;
    }
    at = lenblock[0];

    const ba = new Array<number>(lenblock[1]);
    for (let i = 0; i < lenblock[1]; i++) {
        ba[i] = u8[at + i] as number;
    }

    const ret = new RSAKey();
    ret.n = new BigInteger(ba);

    at += lenblock[1];

    if (u8[at++] !== 0x02) {
        console.log('Error: expecting integer e next.');
        return null;
    }
    lenblock = asnGetLength(u8, at);
    if (!lenblock) {
        return null;
    }
    at = lenblock[0];

    ret.e = u8[at++] as number;
    for (let i = 1; i < lenblock[1]; i++) {
        ret.e <<= 8;
        ret.e |= u8[at++] as number;
    }

    return ret;
}

/**
 * Encrypt a string with RSA using OAEP padding.
 *
 * @param rsa - RSAKey instance with n and e set
 * @param str - Raw string data to encrypt
 * @returns Array of bytes representing the encrypted data, or null on error
 */
function rsaEncrypt(rsa: RSAKey, str: string): number[] | null {
    if (!rsa.n) {
        console.log('Error: RSA key has no modulus.');
        return null;
    }

    const oaep = rsaPaddingAddPkcs1Oaep((rsa.n.bitLength() + 7) >> 3, str);
    if (!oaep) {
        return null;
    }

    const ba = new Array<number>(oaep.length);

    for (let i = 0; i < oaep.length; i++) {
        ba[i] = oaep.charCodeAt(i);
    }
    const bigint = new BigInteger(ba);
    const enc = rsa.doPublic(bigint);
    let h = enc.toString(16);
    if ((h.length & 1) !== 0) {
        h = '0' + h;
    }
    const ret: number[] = [];
    for (let i = 0; i < h.length; i += 2) {
        ret[i / 2] = parseInt(h.substring(i, i + 2), 16);
    }
    return ret;
}

export {
    createRsaFromMb,
    rsaEncrypt,
};
