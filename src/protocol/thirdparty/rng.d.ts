/*
 * Type declarations for rng.js - Random number generator
 * Original: http://www-cs-students.stanford.edu/~tjw/jsbn/
 * Copyright (c) 2003-2005  Tom Wu - All Rights Reserved.
 */

/**
 * Cryptographically-seeded random number generator.
 * Uses Arcfour PRNG backend seeded with Math.random() and timestamp entropy.
 */
export class SecureRandom {
    /** Fill the given array with random bytes */
    nextBytes(ba: number[]): void;
}
