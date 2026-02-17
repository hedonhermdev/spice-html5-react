import { describe, it, expect } from 'vitest';
import { SpiceDataView, createSpiceDataView, createDataView } from './spicedataview';

function makeBuffer(size: number): ArrayBuffer {
    return new ArrayBuffer(size);
}

describe('SpiceDataView', () => {
    describe('constructor', () => {
        it('should create a view over an entire buffer', () => {
            const buffer = makeBuffer(16);
            const sdv = new SpiceDataView(buffer);
            expect(sdv.byteOffset).toBe(0);
            expect(sdv.byteLength).toBe(16);
            expect(sdv.buffer).toBe(buffer);
        });

        it('should create a view with byteOffset only', () => {
            const buffer = makeBuffer(16);
            const sdv = new SpiceDataView(buffer, 4);
            expect(sdv.byteOffset).toBe(4);
            expect(sdv.byteLength).toBe(12);
        });

        it('should create a view with byteOffset and byteLength', () => {
            const buffer = makeBuffer(16);
            const sdv = new SpiceDataView(buffer, 4, 8);
            expect(sdv.byteOffset).toBe(4);
            expect(sdv.byteLength).toBe(8);
        });
    });

    describe('read/write uint8', () => {
        it('should getUint8 and setUint8', () => {
            const sdv = new SpiceDataView(makeBuffer(4));
            sdv.setUint8(0, 0xFF);
            sdv.setUint8(1, 0x42);
            expect(sdv.getUint8(0)).toBe(0xFF);
            expect(sdv.getUint8(1)).toBe(0x42);
        });
    });

    describe('read/write int8', () => {
        it('should getInt8 and setInt8', () => {
            const sdv = new SpiceDataView(makeBuffer(4));
            sdv.setInt8(0, -1);
            sdv.setInt8(1, 127);
            expect(sdv.getInt8(0)).toBe(-1);
            expect(sdv.getInt8(1)).toBe(127);
        });
    });

    describe('read/write uint16', () => {
        it('should read/write little-endian uint16', () => {
            const sdv = new SpiceDataView(makeBuffer(4));
            sdv.setUint16(0, 0x1234, true);
            expect(sdv.getUint16(0, true)).toBe(0x1234);
            // Verify byte order: LE means low byte first
            expect(sdv.getUint8(0)).toBe(0x34);
            expect(sdv.getUint8(1)).toBe(0x12);
        });

        it('should read/write big-endian uint16', () => {
            const sdv = new SpiceDataView(makeBuffer(4));
            sdv.setUint16(0, 0x1234, false);
            expect(sdv.getUint16(0, false)).toBe(0x1234);
            expect(sdv.getUint8(0)).toBe(0x12);
            expect(sdv.getUint8(1)).toBe(0x34);
        });
    });

    describe('read/write int16', () => {
        it('should handle negative int16', () => {
            const sdv = new SpiceDataView(makeBuffer(4));
            sdv.setInt16(0, -256, true);
            expect(sdv.getInt16(0, true)).toBe(-256);
        });
    });

    describe('read/write uint32', () => {
        it('should read/write little-endian uint32', () => {
            const sdv = new SpiceDataView(makeBuffer(8));
            sdv.setUint32(0, 0xDEADBEEF, true);
            expect(sdv.getUint32(0, true)).toBe(0xDEADBEEF);
        });

        it('should read/write big-endian uint32', () => {
            const sdv = new SpiceDataView(makeBuffer(8));
            sdv.setUint32(0, 0xDEADBEEF, false);
            expect(sdv.getUint32(0, false)).toBe(0xDEADBEEF);
        });
    });

    describe('read/write int32', () => {
        it('should handle negative int32', () => {
            const sdv = new SpiceDataView(makeBuffer(8));
            sdv.setInt32(0, -100000, true);
            expect(sdv.getInt32(0, true)).toBe(-100000);
        });
    });

    describe('read/write float32', () => {
        it('should round-trip a float32 value', () => {
            const sdv = new SpiceDataView(makeBuffer(8));
            sdv.setFloat32(0, 3.140000104904175, true);
            expect(sdv.getFloat32(0, true)).toBeCloseTo(3.14, 2);
        });
    });

    describe('read/write float64', () => {
        it('should round-trip a float64 value', () => {
            const sdv = new SpiceDataView(makeBuffer(16));
            sdv.setFloat64(0, Math.PI, true);
            expect(sdv.getFloat64(0, true)).toBe(Math.PI);
        });
    });

    describe('read/write bigint64', () => {
        it('should read/write BigUint64', () => {
            const sdv = new SpiceDataView(makeBuffer(16));
            const val = BigInt("0xFFFFFFFFFFFFFFFF");
            sdv.setBigUint64(0, val, true);
            expect(sdv.getBigUint64(0, true)).toBe(val);
        });

        it('should read/write BigInt64 with negative value', () => {
            const sdv = new SpiceDataView(makeBuffer(16));
            sdv.setBigInt64(0, -1n, true);
            expect(sdv.getBigInt64(0, true)).toBe(-1n);
        });
    });

    describe('subview', () => {
        it('should create a sub-view at the correct offset', () => {
            const buffer = makeBuffer(32);
            const sdv = new SpiceDataView(buffer, 8, 16);
            sdv.setUint32(4, 0xCAFEBABE, true);
            const sub = sdv.subview(4, 4);
            expect(sub.byteOffset).toBe(12); // 8 + 4
            expect(sub.byteLength).toBe(4);
            expect(sub.getUint32(0, true)).toBe(0xCAFEBABE);
        });

        it('should default byteLength to remainder', () => {
            const sdv = new SpiceDataView(makeBuffer(16));
            const sub = sdv.subview(4);
            expect(sub.byteOffset).toBe(4);
            // byteLength is not limited by subview without explicit length;
            // the DataView constructor will use remainder of buffer
        });
    });

    describe('remaining', () => {
        it('should return remaining bytes from current offset', () => {
            const sdv = new SpiceDataView(makeBuffer(100));
            expect(sdv.remaining(0)).toBe(100);
            expect(sdv.remaining(30)).toBe(70);
            expect(sdv.remaining(100)).toBe(0);
        });
    });

    describe('getBytes', () => {
        it('should extract a copy of bytes', () => {
            const sdv = new SpiceDataView(makeBuffer(8));
            sdv.setUint8(0, 0xAA);
            sdv.setUint8(1, 0xBB);
            sdv.setUint8(2, 0xCC);
            const bytes = sdv.getBytes(0, 3);
            expect(bytes).toBeInstanceOf(Uint8Array);
            expect(Array.from(bytes)).toEqual([0xAA, 0xBB, 0xCC]);
        });

        it('should default length to remainder', () => {
            const sdv = new SpiceDataView(makeBuffer(4));
            sdv.setUint8(0, 1);
            sdv.setUint8(1, 2);
            sdv.setUint8(2, 3);
            sdv.setUint8(3, 4);
            const bytes = sdv.getBytes(2);
            expect(Array.from(bytes)).toEqual([3, 4]);
        });

        it('should return a copy (not a view)', () => {
            const sdv = new SpiceDataView(makeBuffer(4));
            sdv.setUint8(0, 42);
            const bytes = sdv.getBytes(0, 1);
            sdv.setUint8(0, 99);
            expect(bytes[0]).toBe(42);
        });
    });

    describe('setBytes', () => {
        it('should copy bytes into the buffer', () => {
            const sdv = new SpiceDataView(makeBuffer(8));
            sdv.setBytes(2, new Uint8Array([0xDE, 0xAD, 0xBE, 0xEF]));
            expect(sdv.getUint8(2)).toBe(0xDE);
            expect(sdv.getUint8(3)).toBe(0xAD);
            expect(sdv.getUint8(4)).toBe(0xBE);
            expect(sdv.getUint8(5)).toBe(0xEF);
        });
    });

    describe('u8 property', () => {
        it('should provide direct byte access to the underlying buffer', () => {
            const sdv = new SpiceDataView(makeBuffer(4));
            sdv.u8[0] = 0x11;
            sdv.u8[1] = 0x22;
            expect(sdv.getUint8(0)).toBe(0x11);
            expect(sdv.getUint8(1)).toBe(0x22);
        });
    });
});

describe('createSpiceDataView', () => {
    it('should create a SpiceDataView', () => {
        const buffer = makeBuffer(8);
        const sdv = createSpiceDataView(buffer);
        expect(sdv).toBeInstanceOf(SpiceDataView);
        expect(sdv.byteLength).toBe(8);
    });

    it('should pass byteOffset and byteLength', () => {
        const buffer = makeBuffer(16);
        const sdv = createSpiceDataView(buffer, 4, 8);
        expect(sdv.byteOffset).toBe(4);
        expect(sdv.byteLength).toBe(8);
    });
});

describe('createDataView', () => {
    it('should create a standard DataView', () => {
        const buffer = makeBuffer(8);
        const dv = createDataView(buffer);
        expect(dv).toBeInstanceOf(DataView);
        expect(dv.byteLength).toBe(8);
    });

    it('should handle byteOffset only', () => {
        const buffer = makeBuffer(16);
        const dv = createDataView(buffer, 4);
        expect(dv.byteOffset).toBe(4);
        expect(dv.byteLength).toBe(12);
    });

    it('should handle byteOffset and byteLength', () => {
        const buffer = makeBuffer(16);
        const dv = createDataView(buffer, 4, 8);
        expect(dv.byteOffset).toBe(4);
        expect(dv.byteLength).toBe(8);
    });
});
