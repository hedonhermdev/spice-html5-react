/*
 * Type declarations for prng4.js - Arcfour PRNG backend
 * Original: http://www-cs-students.stanford.edu/~tjw/jsbn/
 * Copyright (c) 2003-2005  Tom Wu - All Rights Reserved.
 */

/** Create a new Arcfour PRNG state object */
export function prng_newstate(): {
    init(key: number[]): void;
    next(): number;
};

/** Pool size for random number generation (256) */
export const rng_psize: number;
