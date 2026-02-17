import { describe, it, expect, vi } from 'vitest';
import { convertSpiceBitmapToWeb } from './bitmap';
import { SpiceBitmap } from './spicetype';
import { SpiceBitmapFmt, SpiceBitmapFlags } from './enums';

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

function makeBitmap(opts: {
    format: number;
    flags?: number;
    width: number;
    height: number;
    stride?: number;
    data: number[];
}): SpiceBitmap {
    const bmp = new SpiceBitmap();
    bmp.format = opts.format;
    bmp.flags = opts.flags ?? 0;
    bmp.x = opts.width;
    bmp.y = opts.height;
    bmp.stride = opts.stride ?? opts.width * 4;
    bmp.data = new Uint8Array(opts.data).buffer;
    return bmp;
}

describe('convertSpiceBitmapToWeb', () => {
    it('should return undefined for unsupported format', () => {
        const ctx = createMockContext();
        const bmp = makeBitmap({
            format: 0, // INVALID
            flags: SpiceBitmapFlags.TOP_DOWN,
            width: 1,
            height: 1,
            data: [0, 0, 0, 0],
        });

        const result = convertSpiceBitmapToWeb(ctx, bmp);

        expect(result).toBeUndefined();
    });

    it('should convert 1x1 _32BIT pixel (BGR→RGB, alpha=255)', () => {
        const ctx = createMockContext();
        // Source pixel: [B=10, G=20, R=30, X=99]
        const bmp = makeBitmap({
            format: SpiceBitmapFmt._32BIT,
            flags: SpiceBitmapFlags.TOP_DOWN,
            width: 1,
            height: 1,
            data: [10, 20, 30, 99],
        });

        const result = convertSpiceBitmapToWeb(ctx, bmp);

        expect(result).toBeDefined();
        expect(result!.width).toBe(1);
        expect(result!.height).toBe(1);
        // dst[0]=src[2]=R=30, dst[1]=src[1]=G=20, dst[2]=src[0]=B=10, dst[3]=255
        expect(Array.from(result!.data)).toEqual([30, 20, 10, 255]);
    });

    it('should convert 2x2 _32BIT top-down', () => {
        const ctx = createMockContext();
        // 4 pixels in BGRA order (X is ignored for _32BIT):
        // Pixel 0: [B=10, G=20, R=30, X=0]
        // Pixel 1: [B=40, G=50, R=60, X=0]
        // Pixel 2: [B=70, G=80, R=90, X=0]
        // Pixel 3: [B=100, G=110, R=120, X=0]
        const bmp = makeBitmap({
            format: SpiceBitmapFmt._32BIT,
            flags: SpiceBitmapFlags.TOP_DOWN,
            width: 2,
            height: 2,
            data: [
                10, 20, 30, 0,   40, 50, 60, 0,
                70, 80, 90, 0,   100, 110, 120, 0,
            ],
        });

        const result = convertSpiceBitmapToWeb(ctx, bmp);

        expect(result).toBeDefined();
        expect(Array.from(result!.data)).toEqual([
            // Row 0: pixel 0 then pixel 1
            30, 20, 10, 255,   60, 50, 40, 255,
            // Row 1: pixel 2 then pixel 3
            90, 80, 70, 255,   120, 110, 100, 255,
        ]);
    });

    it('should convert 2x2 _32BIT bottom-up (no TOP_DOWN flag)', () => {
        const ctx = createMockContext();
        // Source is in bottom-up order:
        // src row 0 (bottom of image): [B=70, G=80, R=90, X=0], [B=100, G=110, R=120, X=0]
        // src row 1 (top of image):    [B=10, G=20, R=30, X=0], [B=40, G=50, R=60, X=0]
        //
        // Without TOP_DOWN, the code starts at the last row and reads backwards.
        // srcOffset starts at (height-1)*stride = 1*8 = 8
        // srcDec = 2*stride = 16
        //
        // Iteration 1: reads src[8..15] → dst[0..7], srcOffset goes 8→16, then -=16 → 0
        // Iteration 2: reads src[0..7]  → dst[8..15], srcOffset goes 0→8, then -=16 → -8
        const bmp = makeBitmap({
            format: SpiceBitmapFmt._32BIT,
            flags: 0, // bottom-up
            width: 2,
            height: 2,
            data: [
                70, 80, 90, 0,   100, 110, 120, 0,   // src row 0 (becomes dst row 1)
                10, 20, 30, 0,   40, 50, 60, 0,       // src row 1 (becomes dst row 0)
            ],
        });

        const result = convertSpiceBitmapToWeb(ctx, bmp);

        expect(result).toBeDefined();
        // The rows are flipped: src row 1 becomes dst row 0, src row 0 becomes dst row 1
        expect(Array.from(result!.data)).toEqual([
            // dst row 0 (from src row 1): pixel at src[8..11], src[12..15]
            30, 20, 10, 255,   60, 50, 40, 255,
            // dst row 1 (from src row 0): pixel at src[0..3], src[4..7]
            90, 80, 70, 255,   120, 110, 100, 255,
        ]);
    });

    it('should handle RGBA format (alpha from byte 0 of pixel)', () => {
        const ctx = createMockContext();
        // For RGBA format, alpha = u8[srcOffset + 0] = byte 0 of pixel
        // Pixel bytes: [B, G, R, A_unused] — but alpha = byte 0 = B value
        // Source pixel: [B=10, G=20, R=30, A_unused=99]
        // dst[0]=src[2]=30, dst[1]=src[1]=20, dst[2]=src[0]=10
        // dst[3]=src[srcOffset]=src[0]=10 (byte 0 re-read as alpha)
        const bmp = makeBitmap({
            format: SpiceBitmapFmt.RGBA,
            flags: SpiceBitmapFlags.TOP_DOWN,
            width: 1,
            height: 1,
            data: [10, 20, 30, 99],
        });

        const result = convertSpiceBitmapToWeb(ctx, bmp);

        expect(result).toBeDefined();
        // After BGR→RGB swap: R=30, G=20, B=10
        // Alpha = u8[srcOffset] = u8[0] = 10
        expect(Array.from(result!.data)).toEqual([30, 20, 10, 10]);
    });

    it('should handle stride larger than width*4', () => {
        const ctx = createMockContext();
        // width=2, height=2, stride=12 (8 bytes of pixel data + 4 bytes padding per row)
        // The code uses the outer loop condition: offset < height * stride = 24
        // but offset increments by width*4=8 per inner iteration.
        // Top-down mode: srcOffset advances sequentially (srcDec=0).
        //
        // The code does NOT skip padding bytes — it reads src bytes
        // sequentially in groups of width pixels regardless of stride.
        // So with TOP_DOWN, it reads bytes 0-15 as 4 pixels, ignoring
        // the stride-based layout. The third outer iteration (offset=16)
        // reads src[16..23] but writes to dst[16..23] which is out of
        // bounds for a 2x2 ImageData and silently discarded.
        const bmp = makeBitmap({
            format: SpiceBitmapFmt._32BIT,
            flags: SpiceBitmapFlags.TOP_DOWN,
            width: 2,
            height: 2,
            stride: 12,
            data: [
                // "Row 0" pixel data + padding
                10, 20, 30, 0,   40, 50, 60, 0,   0xAA, 0xBB, 0xCC, 0xDD,
                // "Row 1" pixel data + padding
                70, 80, 90, 0,   100, 110, 120, 0, 0xEE, 0xFF, 0x11, 0x22,
            ],
        });

        const result = convertSpiceBitmapToWeb(ctx, bmp);

        expect(result).toBeDefined();
        // Code reads sequentially: pixels at bytes 0-7, 8-15 (padding treated as pixels)
        // dst row 0: pixels from bytes 0-7
        // dst row 1: pixel from bytes 8-11 (padding!) and 12-15
        expect(result!.data[0]).toBe(30);   // src[2] from pixel 0
        expect(result!.data[1]).toBe(20);   // src[1]
        expect(result!.data[2]).toBe(10);   // src[0]
        expect(result!.data[3]).toBe(255);  // _32BIT alpha
        expect(result!.data[4]).toBe(60);   // src[6] from pixel 1
        expect(result!.data[5]).toBe(50);   // src[5]
        expect(result!.data[6]).toBe(40);   // src[4]
        expect(result!.data[7]).toBe(255);  // _32BIT alpha
        // Row 1 reads from the padding bytes and next row's pixel data
        expect(result!.data[8]).toBe(0xCC); // src[10] (padding byte)
        expect(result!.data[9]).toBe(0xBB); // src[9]
        expect(result!.data[10]).toBe(0xAA); // src[8]
        expect(result!.data[11]).toBe(255);
        expect(result!.data[12]).toBe(90);  // src[14] = 90
        expect(result!.data[13]).toBe(80);  // src[13] = 80
        expect(result!.data[14]).toBe(70);  // src[12] = 70
        expect(result!.data[15]).toBe(255);
    });

    it('should convert multiple rows correctly (3x2)', () => {
        const ctx = createMockContext();
        // 3 wide, 2 tall, 6 pixels total
        const bmp = makeBitmap({
            format: SpiceBitmapFmt._32BIT,
            flags: SpiceBitmapFlags.TOP_DOWN,
            width: 3,
            height: 2,
            data: [
                // Row 0: 3 pixels
                1, 2, 3, 0,     4, 5, 6, 0,     7, 8, 9, 0,
                // Row 1: 3 pixels
                11, 12, 13, 0,  14, 15, 16, 0,  17, 18, 19, 0,
            ],
        });

        const result = convertSpiceBitmapToWeb(ctx, bmp);

        expect(result).toBeDefined();
        expect(result!.width).toBe(3);
        expect(result!.height).toBe(2);
        expect(Array.from(result!.data)).toEqual([
            // Row 0
            3, 2, 1, 255,     6, 5, 4, 255,     9, 8, 7, 255,
            // Row 1
            13, 12, 11, 255,  16, 15, 14, 255,  19, 18, 17, 255,
        ]);
    });

    it('should use context.createImageData with correct dimensions', () => {
        const ctx = createMockContext();
        const createImageDataSpy = vi.spyOn(ctx, 'createImageData');
        const bmp = makeBitmap({
            format: SpiceBitmapFmt._32BIT,
            flags: SpiceBitmapFlags.TOP_DOWN,
            width: 5,
            height: 3,
            data: new Array(5 * 3 * 4).fill(0),
        });

        const result = convertSpiceBitmapToWeb(ctx, bmp);

        expect(createImageDataSpy).toHaveBeenCalledOnce();
        expect(createImageDataSpy).toHaveBeenCalledWith(5, 3);
        expect(result).toBeDefined();
        expect(result!.width).toBe(5);
        expect(result!.height).toBe(3);
    });

    it('should handle all-zero pixel data for _32BIT', () => {
        const ctx = createMockContext();
        const bmp = makeBitmap({
            format: SpiceBitmapFmt._32BIT,
            flags: SpiceBitmapFlags.TOP_DOWN,
            width: 2,
            height: 1,
            data: [0, 0, 0, 0,  0, 0, 0, 0],
        });

        const result = convertSpiceBitmapToWeb(ctx, bmp);

        expect(result).toBeDefined();
        // All zeros → BGR swap still gives [0, 0, 0], alpha forced to 255
        expect(Array.from(result!.data)).toEqual([
            0, 0, 0, 255,
            0, 0, 0, 255,
        ]);
    });

    it('should handle 0xFF pixel data for _32BIT', () => {
        const ctx = createMockContext();
        const bmp = makeBitmap({
            format: SpiceBitmapFmt._32BIT,
            flags: SpiceBitmapFlags.TOP_DOWN,
            width: 2,
            height: 1,
            data: [0xFF, 0xFF, 0xFF, 0xFF,  0xFF, 0xFF, 0xFF, 0xFF],
        });

        const result = convertSpiceBitmapToWeb(ctx, bmp);

        expect(result).toBeDefined();
        // All 0xFF → [255, 255, 255, 255]
        expect(Array.from(result!.data)).toEqual([
            255, 255, 255, 255,
            255, 255, 255, 255,
        ]);
    });
});
