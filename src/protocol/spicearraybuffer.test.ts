import { describe, it, expect } from 'vitest';
import {
    arrayBufferSlice,
    concatArrayBuffers,
    arrayBufferFromUint8Array,
    arrayBuffersEqual,
} from './spicearraybuffer';

// Helper to create an ArrayBuffer from an array of bytes
function buf(...bytes: number[]): ArrayBuffer {
    return new Uint8Array(bytes).buffer;
}

function toArray(ab: ArrayBuffer): number[] {
    return Array.from(new Uint8Array(ab));
}

describe('arrayBufferSlice', () => {
    it('should return a full copy when no start/end specified', () => {
        const src = buf(1, 2, 3, 4, 5);
        const result = arrayBufferSlice(src);
        expect(toArray(result)).toEqual([1, 2, 3, 4, 5]);
    });

    it('should slice from start index to end of buffer', () => {
        const src = buf(10, 20, 30, 40, 50);
        const result = arrayBufferSlice(src, 2);
        expect(toArray(result)).toEqual([30, 40, 50]);
    });

    it('should slice with both start and end', () => {
        const src = buf(10, 20, 30, 40, 50);
        const result = arrayBufferSlice(src, 1, 4);
        expect(toArray(result)).toEqual([20, 30, 40]);
    });

    it('should handle negative start (count from end)', () => {
        const src = buf(10, 20, 30, 40, 50);
        const result = arrayBufferSlice(src, -3);
        expect(toArray(result)).toEqual([30, 40, 50]);
    });

    it('should handle negative end (count from end)', () => {
        const src = buf(10, 20, 30, 40, 50);
        const result = arrayBufferSlice(src, 1, -1);
        expect(toArray(result)).toEqual([20, 30, 40]);
    });

    it('should handle both negative start and end', () => {
        const src = buf(10, 20, 30, 40, 50);
        const result = arrayBufferSlice(src, -4, -1);
        expect(toArray(result)).toEqual([20, 30, 40]);
    });

    it('should clamp start below 0 to 0 (double negative case)', () => {
        const src = buf(1, 2, 3);
        // -10 + 3 = -7, clamped to 0
        const result = arrayBufferSlice(src, -10);
        expect(toArray(result)).toEqual([1, 2, 3]);
    });

    it('should clamp end beyond byteLength', () => {
        const src = buf(1, 2, 3);
        const result = arrayBufferSlice(src, 0, 100);
        expect(toArray(result)).toEqual([1, 2, 3]);
    });

    it('should return empty when start >= end', () => {
        const src = buf(1, 2, 3);
        const result = arrayBufferSlice(src, 3, 1);
        expect(result.byteLength).toBe(0);
    });

    it('should return empty for an empty buffer', () => {
        const src = new ArrayBuffer(0);
        const result = arrayBufferSlice(src);
        expect(result.byteLength).toBe(0);
    });

    it('should clamp negative end that resolves below 0 to 0', () => {
        const src = buf(1, 2, 3);
        // end = -10, => 3 + (-10) = -7, clamped to 0
        const result = arrayBufferSlice(src, 0, -10);
        expect(result.byteLength).toBe(0);
    });

    it('should return a new buffer (not a reference to the original)', () => {
        const src = buf(1, 2, 3);
        const result = arrayBufferSlice(src, 0, 3);
        // Mutate original
        new Uint8Array(src)[0] = 99;
        expect(toArray(result)).toEqual([1, 2, 3]);
    });
});

describe('concatArrayBuffers', () => {
    it('should concatenate two buffers', () => {
        const a = buf(1, 2, 3);
        const b = buf(4, 5, 6);
        const result = concatArrayBuffers(a, b);
        expect(toArray(result)).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it('should concatenate three buffers', () => {
        const a = buf(1);
        const b = buf(2, 3);
        const c = buf(4, 5, 6);
        const result = concatArrayBuffers(a, b, c);
        expect(toArray(result)).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it('should return empty buffer for no arguments', () => {
        const result = concatArrayBuffers();
        expect(result.byteLength).toBe(0);
    });

    it('should return a copy when given a single buffer', () => {
        const a = buf(1, 2, 3);
        const result = concatArrayBuffers(a);
        expect(toArray(result)).toEqual([1, 2, 3]);
        // Should be a new buffer
        new Uint8Array(a)[0] = 99;
        expect(toArray(result)).toEqual([1, 2, 3]);
    });

    it('should handle empty buffers in the mix', () => {
        const a = buf(1);
        const empty = new ArrayBuffer(0);
        const b = buf(2);
        const result = concatArrayBuffers(a, empty, b);
        expect(toArray(result)).toEqual([1, 2]);
    });
});

describe('arrayBufferFromUint8Array', () => {
    it('should create ArrayBuffer from Uint8Array', () => {
        const data = new Uint8Array([10, 20, 30]);
        const result = arrayBufferFromUint8Array(data);
        expect(result).toBeInstanceOf(ArrayBuffer);
        expect(toArray(result)).toEqual([10, 20, 30]);
    });

    it('should return a copy (not sharing the same buffer)', () => {
        const data = new Uint8Array([1, 2, 3]);
        const result = arrayBufferFromUint8Array(data);
        data[0] = 99;
        expect(toArray(result)).toEqual([1, 2, 3]);
    });

    it('should handle empty Uint8Array', () => {
        const data = new Uint8Array([]);
        const result = arrayBufferFromUint8Array(data);
        expect(result.byteLength).toBe(0);
    });

    it('should handle Uint8Array with offset into a larger buffer', () => {
        const backing = new ArrayBuffer(10);
        new Uint8Array(backing).set([0, 0, 5, 6, 7, 0, 0, 0, 0, 0]);
        const sub = new Uint8Array(backing, 2, 3);
        const result = arrayBufferFromUint8Array(sub);
        expect(toArray(result)).toEqual([5, 6, 7]);
        expect(result.byteLength).toBe(3);
    });
});

describe('arrayBuffersEqual', () => {
    it('should return true for identical content', () => {
        const a = buf(1, 2, 3);
        const b = buf(1, 2, 3);
        expect(arrayBuffersEqual(a, b)).toBe(true);
    });

    it('should return false for different content', () => {
        const a = buf(1, 2, 3);
        const b = buf(1, 2, 4);
        expect(arrayBuffersEqual(a, b)).toBe(false);
    });

    it('should return false for different lengths', () => {
        const a = buf(1, 2, 3);
        const b = buf(1, 2);
        expect(arrayBuffersEqual(a, b)).toBe(false);
    });

    it('should return true for two empty buffers', () => {
        const a = new ArrayBuffer(0);
        const b = new ArrayBuffer(0);
        expect(arrayBuffersEqual(a, b)).toBe(true);
    });

    it('should return true when comparing a buffer to itself', () => {
        const a = buf(1, 2, 3);
        expect(arrayBuffersEqual(a, a)).toBe(true);
    });

    it('should detect difference at the first byte', () => {
        const a = buf(0, 2, 3);
        const b = buf(1, 2, 3);
        expect(arrayBuffersEqual(a, b)).toBe(false);
    });

    it('should detect difference at the last byte', () => {
        const a = buf(1, 2, 3);
        const b = buf(1, 2, 4);
        expect(arrayBuffersEqual(a, b)).toBe(false);
    });
});
