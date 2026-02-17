import { describe, it, expect } from 'vitest';
import {
    QuicImageType,
    QuicModel,
    QuicBucket,
    QuicChannel,
    QuicFamilyStat,
    CommonState,
    QuicEncoder,
    SpiceQuic,
    convertSpiceQuicToWeb,
} from './quic';
import type { SpiceQuicData } from './spicetype';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createMockContext(): CanvasRenderingContext2D {
    return {
        createImageData(width: number, height: number) {
            return {
                width,
                height,
                data: new Uint8ClampedArray(width * height * 4),
            };
        },
    } as unknown as CanvasRenderingContext2D;
}

// ---------------------------------------------------------------------------
// QuicImageType constants
// ---------------------------------------------------------------------------

describe('QuicImageType', () => {
    it('should have correct constant values', () => {
        expect(QuicImageType.INVALID).toBe(0);
        expect(QuicImageType.GRAY).toBe(1);
        expect(QuicImageType.RGB16).toBe(2);
        expect(QuicImageType.RGB24).toBe(3);
        expect(QuicImageType.RGB32).toBe(4);
        expect(QuicImageType.RGBA).toBe(5);
    });
});

// ---------------------------------------------------------------------------
// QuicModel
// ---------------------------------------------------------------------------

describe('QuicModel', () => {
    it('8bpc model should have levels=256 and nBuckets > 0', () => {
        const model = new QuicModel(8);
        expect(model.levels).toBe(256);
        expect(model.nBuckets).toBeGreaterThan(0);
    });

    it('5bpc model should have levels=32 and nBuckets > 0', () => {
        const model = new QuicModel(5);
        expect(model.levels).toBe(32);
        expect(model.nBuckets).toBeGreaterThan(0);
    });
});

// ---------------------------------------------------------------------------
// QuicBucket
// ---------------------------------------------------------------------------

describe('QuicBucket', () => {
    it('should have initial state with bestcode=0 and counters of 8 zeros', () => {
        const bucket = new QuicBucket();
        expect(bucket.bestcode).toBe(0);
        expect(bucket.counters).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    });

    it('reste() should set bestcode and reset counters', () => {
        const bucket = new QuicBucket();
        bucket.bestcode = 3;
        bucket.counters[2] = 42;

        bucket.reste(7);

        expect(bucket.bestcode).toBe(7);
        expect(bucket.counters).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    });
});

// ---------------------------------------------------------------------------
// CommonState
// ---------------------------------------------------------------------------

describe('CommonState', () => {
    it('reste() should reset state fields', () => {
        const state = new CommonState();
        state.waitcnt = 99;
        state.tabrandSeed = 0xab;

        state.reste();

        expect(state.waitcnt).toBe(0);
        expect(state.tabrandSeed).toBe(0x0ff);
        expect(state.wmidx).toBe(0);
    });

    it('tabrand() should return numbers from the lookup table', () => {
        const state = new CommonState();
        state.reste();

        const val = state.tabrand();
        expect(typeof val).toBe('number');
        // After reste(), tabrandSeed is 0x0ff. tabrand increments it to 0x100,
        // masks with 0x0ff -> index 0, so it returns tabrand_chaos[0].
        expect(val).toBe(0x02c57542);
    });
});

// ---------------------------------------------------------------------------
// QuicChannel
// ---------------------------------------------------------------------------

describe('QuicChannel', () => {
    it('should construct and reste(8) should return true', () => {
        const model8bpc = new QuicModel(8);
        const model5bpc = new QuicModel(5);
        const channel = new QuicChannel(model8bpc, model5bpc);

        const result = channel.reste(8);
        expect(result).toBe(true);
    });

    it('reste() with bad bpc should return false', () => {
        const model8bpc = new QuicModel(8);
        const model5bpc = new QuicModel(5);
        const channel = new QuicChannel(model8bpc, model5bpc);

        const result = channel.reste(3);
        expect(result).toBe(false);
    });
});

// ---------------------------------------------------------------------------
// QuicEncoder
// ---------------------------------------------------------------------------

describe('QuicEncoder', () => {
    it('quicDecodeBegin with bad magic should return false', () => {
        const encoder = new QuicEncoder();
        // Random bytes that won't match QUIC magic 0x43495551
        const badData = new Uint8Array(40);
        for (let i = 0; i < badData.length; i++) {
            badData[i] = i;
        }

        const result = encoder.quicDecodeBegin(badData);
        expect(result).toBe(false);
    });

    it('simpleQuicDecode with invalid data should return null', () => {
        const encoder = new QuicEncoder();
        const badData = new Uint8Array(40);
        for (let i = 0; i < badData.length; i++) {
            badData[i] = i * 7;
        }

        const result = encoder.simpleQuicDecode(badData);
        expect(result).toBeNull();
    });
});

// ---------------------------------------------------------------------------
// convertSpiceQuicToWeb
// ---------------------------------------------------------------------------

describe('convertSpiceQuicToWeb', () => {
    it('should return undefined when outptr is null', () => {
        const quicData: SpiceQuicData = {
            data_size: 0,
            outptr: null,
            type: QuicImageType.RGB32,
            width: 1,
            height: 1,
            fromDataView: () => 0,
        };

        const result = convertSpiceQuicToWeb(createMockContext(), quicData);
        expect(result).toBeUndefined();
    });

    it('should convert BGR to RGB with alpha=255 for RGB32', () => {
        const B = 50;
        const G = 100;
        const R = 200;
        const pad = 0;

        const quicData: SpiceQuicData = {
            data_size: 0,
            outptr: new Uint8Array([B, G, R, pad]),
            type: QuicImageType.RGB32,
            width: 1,
            height: 1,
            fromDataView: () => 0,
        };

        const ctx = createMockContext();
        const imageData = convertSpiceQuicToWeb(ctx, quicData);

        expect(imageData).toBeDefined();
        // QUIC output is BGR order: outptr[0]=B, outptr[1]=G, outptr[2]=R
        // convertSpiceQuicToWeb swaps to RGB:
        //   data[0] = outptr[2] = R
        //   data[1] = outptr[1] = G
        //   data[2] = outptr[0] = B
        //   data[3] = 255 (non-RGBA type)
        expect(imageData!.data[0]).toBe(R);
        expect(imageData!.data[1]).toBe(G);
        expect(imageData!.data[2]).toBe(B);
        expect(imageData!.data[3]).toBe(255);
    });

    it('should handle RGBA type with inverted alpha', () => {
        const B = 30;
        const G = 60;
        const R = 90;
        const A = 100; // alpha in QUIC format

        const quicData: SpiceQuicData = {
            data_size: 0,
            outptr: new Uint8Array([B, G, R, A]),
            type: QuicImageType.RGBA,
            width: 1,
            height: 1,
            fromDataView: () => 0,
        };

        const ctx = createMockContext();
        const imageData = convertSpiceQuicToWeb(ctx, quicData);

        expect(imageData).toBeDefined();
        expect(imageData!.data[0]).toBe(R);
        expect(imageData!.data[1]).toBe(G);
        expect(imageData!.data[2]).toBe(B);
        // For RGBA: alpha = 255 - outptr[i+3]
        expect(imageData!.data[3]).toBe(255 - A);
    });
});
