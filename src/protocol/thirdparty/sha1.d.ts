/*
 * Type declarations for sha1.js - SHA-1 hash implementation
 * Copyright Paul Johnston 2000 - 2009, distributed under BSD License.
 * See http://pajhome.org.uk/crypt/md5 for details.
 */

/** Return hex-encoded SHA-1 hash of a string */
export function hex_sha1(s: string): string;

/**
 * Calculate the SHA-1 of a raw string.
 * Input and output are raw strings where each character represents one byte
 * (charCodeAt(i) gives the byte value).
 */
export function rstr_sha1(s: string): string;
