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
**      RSA ticket encryption for SPICE authentication using the
**      Web Crypto API (SubtleCrypto).
**
**      The SPICE server sends a DER-encoded SubjectPublicKeyInfo (SPKI)
**      RSA public key.  We import it with crypto.subtle.importKey("spki")
**      and encrypt the null-terminated password using RSA-OAEP with SHA-1,
**      which is exactly the padding scheme the SPICE protocol requires.
**
**      This replaces the previous vendored jsbn/rsa/rng/prng4/sha1
**      libraries and the manual OAEP padding implementation.
**--------------------------------------------------------------------------*/

/**
 * Encrypt a SPICE authentication ticket using RSA-OAEP (SHA-1).
 *
 * Imports the server's DER-encoded SPKI public key via the Web Crypto API,
 * then encrypts the null-terminated password.  Returns the ciphertext as
 * an array of bytes.
 *
 * @param derPublicKey - ArrayBuffer containing the DER-encoded SPKI public key
 * @param password     - The SPICE password to encrypt (will be null-terminated)
 * @returns Promise resolving to the encrypted ticket as a number[]
 */
async function rsaEncrypt(derPublicKey: ArrayBuffer, password: string): Promise<number[]>
{
    const key = await crypto.subtle.importKey(
        'spki',
        derPublicKey,
        { name: 'RSA-OAEP', hash: 'SHA-1' },
        false,
        ['encrypt']
    );

    // Encode the password as bytes with a null terminator, matching the
    // original implementation which used charCodeAt() per character.
    // For ASCII passwords (the common case) this is byte-identical.
    const passwordBytes = new Uint8Array(password.length + 1);
    for (let i = 0; i < password.length; i++)
    {
        passwordBytes[i] = password.charCodeAt(i) & 0xff;
    }
    passwordBytes[password.length] = 0; // null terminator

    const encrypted = await crypto.subtle.encrypt(
        { name: 'RSA-OAEP' },
        key,
        passwordBytes
    );

    // Convert ArrayBuffer to number[] for compatibility with sendTicket()
    const u8 = new Uint8Array(encrypted);
    const result: number[] = new Array(u8.length);
    for (let i = 0; i < u8.length; i++)
    {
        result[i] = u8[i]!;
    }
    return result;
}

export {
    rsaEncrypt,
};
