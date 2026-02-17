import { describe, it, expect } from 'vitest';
import { convertSpiceLzToWeb } from './lz';
import { LzImageType } from './enums';
import type { LzRgbHeader } from './spicetype';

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

function makeLzHeader(
    overrides: Partial<LzRgbHeader> & { data: ArrayBuffer },
): LzRgbHeader {
    return {
        length: 0,
        magic: 'LZ_RGB',
        version: 1,
        type: LzImageType.RGB32,
        width: 1,
        height: 1,
        stride: 4,
        top_down: 1,
        ...overrides,
    };
}

describe('convertSpiceLzToWeb', () => {
    const ctx = createMockContext();

    it('should return undefined for unsupported type (PLT8)', () => {
        const header = makeLzHeader({
            type: LzImageType.PLT8,
            data: new ArrayBuffer(0),
        });
        const result = convertSpiceLzToWeb(ctx, header);
        expect(result).toBeUndefined();
    });

    it('should return undefined for INVALID type', () => {
        const header = makeLzHeader({
            type: LzImageType.INVALID,
            data: new ArrayBuffer(0),
        });
        const result = convertSpiceLzToWeb(ctx, header);
        expect(result).toBeUndefined();
    });

    it('should decompress 1x1 RGB32 literal', () => {
        // ctrl=0x00 → 1 literal pixel, then 3 bytes in BGR order
        const B = 0x10, G = 0x20, R = 0x30;
        const data = new Uint8Array([0x00, B, G, R]);

        const header = makeLzHeader({
            type: LzImageType.RGB32,
            width: 1,
            height: 1,
            top_down: 1,
            data: data.buffer,
        });

        const result = convertSpiceLzToWeb(ctx, header);
        expect(result).toBeDefined();
        // BGR is swapped to RGB, defaultAlpha=true → alpha=255
        expect(result!.data[0]).toBe(R); // R
        expect(result!.data[1]).toBe(G); // G
        expect(result!.data[2]).toBe(B); // B
        expect(result!.data[3]).toBe(255); // A
    });

    it('should decompress 2x1 RGB32 with two literals in one run', () => {
        // ctrl=0x01 → 2 literal pixels, then 6 bytes (2 × BGR)
        const data = new Uint8Array([
            0x01,
            0xAA, 0xBB, 0xCC, // pixel 0: B=0xAA, G=0xBB, R=0xCC
            0x11, 0x22, 0x33, // pixel 1: B=0x11, G=0x22, R=0x33
        ]);

        const header = makeLzHeader({
            type: LzImageType.RGB32,
            width: 2,
            height: 1,
            top_down: 1,
            data: data.buffer,
        });

        const result = convertSpiceLzToWeb(ctx, header);
        expect(result).toBeDefined();

        // Pixel 0: BGR(0xAA,0xBB,0xCC) → RGBA(0xCC,0xBB,0xAA,255)
        expect(result!.data[0]).toBe(0xCC);
        expect(result!.data[1]).toBe(0xBB);
        expect(result!.data[2]).toBe(0xAA);
        expect(result!.data[3]).toBe(255);

        // Pixel 1: BGR(0x11,0x22,0x33) → RGBA(0x33,0x22,0x11,255)
        expect(result!.data[4]).toBe(0x33);
        expect(result!.data[5]).toBe(0x22);
        expect(result!.data[6]).toBe(0x11);
        expect(result!.data[7]).toBe(255);
    });

    it('should handle top_down flag (flip bottom-up image)', () => {
        // 1x2 image: two rows, each 1 pixel
        // Two literal ctrl bytes, each with 1 pixel
        const data = new Uint8Array([
            0x00, 0x01, 0x02, 0x03, // row 0 pixel: BGR(1,2,3) → RGB(3,2,1)
            0x00, 0x04, 0x05, 0x06, // row 1 pixel: BGR(4,5,6) → RGB(6,5,4)
        ]);

        // top_down=1: no flip, row order preserved
        const headerTopDown = makeLzHeader({
            type: LzImageType.RGB32,
            width: 1,
            height: 2,
            top_down: 1,
            data: data.buffer,
        });
        const resultTD = convertSpiceLzToWeb(ctx, headerTopDown)!;
        expect(resultTD).toBeDefined();
        // First pixel (row 0) stays at offset 0
        expect(resultTD.data[0]).toBe(0x03);
        expect(resultTD.data[1]).toBe(0x02);
        expect(resultTD.data[2]).toBe(0x01);
        // Second pixel (row 1) stays at offset 4
        expect(resultTD.data[4]).toBe(0x06);
        expect(resultTD.data[5]).toBe(0x05);
        expect(resultTD.data[6]).toBe(0x04);

        // top_down=0: flip, rows are reversed
        const headerBottomUp = makeLzHeader({
            type: LzImageType.RGB32,
            width: 1,
            height: 2,
            top_down: 0,
            data: data.buffer,
        });
        const resultBU = convertSpiceLzToWeb(ctx, headerBottomUp)!;
        expect(resultBU).toBeDefined();
        // After flip, the originally-second row is now first
        expect(resultBU.data[0]).toBe(0x06);
        expect(resultBU.data[1]).toBe(0x05);
        expect(resultBU.data[2]).toBe(0x04);
        // The originally-first row is now second
        expect(resultBU.data[4]).toBe(0x03);
        expect(resultBU.data[5]).toBe(0x02);
        expect(resultBU.data[6]).toBe(0x01);
    });

    it('should decompress RGB32 with back-reference', () => {
        // 1x2 image: first pixel is a literal, second uses a back-reference
        //
        // Byte 0: ctrl=0x00 → 1 literal pixel
        // Bytes 1-3: BGR for pixel 0
        //
        // Byte 4: ctrl=0x20 → back-reference
        //   len = 0x20 >> 5 = 1, ofs_base = (0x20 & 31) << 8 = 0
        //   len-- → 0 (not equal to 6, no extended length)
        //   Read code byte (byte 5) = 0x00 → ofs = 0
        //   len += 1 → 1 (copy 1 pixel, for non-RGBA)
        //   ofs += 1 → 1
        //   ref = op - ofs = 1 - 1 = 0
        //   ref === op - 1 → run-length: copy pixel at index 0
        //
        // Byte 5: code=0x00
        const data = new Uint8Array([
            0x00, 0xFF, 0x80, 0x40, // literal: BGR(0xFF,0x80,0x40) → RGB(0x40,0x80,0xFF)
            0x20, 0x00,              // back-ref: copy 1 pixel from offset 1 back
        ]);

        const header = makeLzHeader({
            type: LzImageType.RGB32,
            width: 2,
            height: 1,
            top_down: 1,
            data: data.buffer,
        });

        const result = convertSpiceLzToWeb(ctx, header)!;
        expect(result).toBeDefined();

        // Pixel 0
        expect(result.data[0]).toBe(0x40);
        expect(result.data[1]).toBe(0x80);
        expect(result.data[2]).toBe(0xFF);
        expect(result.data[3]).toBe(255);

        // Pixel 1 should be identical (copied via back-ref)
        expect(result.data[4]).toBe(0x40);
        expect(result.data[5]).toBe(0x80);
        expect(result.data[6]).toBe(0xFF);
        expect(result.data[7]).toBe(255);
    });

    it('should handle XXXA type (alpha-only decode)', () => {
        // XXXA: single-pass alpha-only decompression (uses RGBA path)
        // ctrl=0x00 → 1 literal pixel, then 1 alpha byte
        const data = new Uint8Array([0x00, 0xAB]);

        const header = makeLzHeader({
            type: LzImageType.XXXA,
            width: 1,
            height: 1,
            top_down: 1,
            data: data.buffer,
        });

        const result = convertSpiceLzToWeb(ctx, header)!;
        expect(result).toBeDefined();
        // RGB channels should be 0 (untouched), alpha = 0xAB
        expect(result.data[0]).toBe(0);
        expect(result.data[1]).toBe(0);
        expect(result.data[2]).toBe(0);
        expect(result.data[3]).toBe(0xAB);
    });

    it('should decompress RGBA (two-pass: RGB then alpha)', () => {
        // RGBA: first pass decodes RGB32 with defaultAlpha=false,
        // then flip if needed, then second pass decodes alpha.
        //
        // 1x1 image, top_down=1 (no flip)
        //
        // The for-loop in lzRgb32Decompress has an update expression
        // `ctrl = inBuf[encoder++]` that runs BEFORE the condition check
        // after each iteration.  So for a 1-pixel image:
        //   - init: ctrl=inBuf[0], encoder=1
        //   - body: reads BGR at indices 1-3, encoder=4, op=1
        //   - update: ctrl=inBuf[4], encoder=5
        //   - condition: (1*4)<4 → false, exit
        //   - return encoder-1 = 4
        //
        // The second pass starts at index 4.
        // Data layout: [ctrl_rgb, B, G, R, ctrl_alpha, alpha_byte]
        //   First pass reads bytes 0-3 (ctrl + BGR), returns 4
        //   Second pass reads bytes 4-5 (ctrl + alpha)

        const alpha = 0xCD;
        const data = new Uint8Array([0x00, 0x50, 0x60, 0x70, 0x00, alpha]);

        const header = makeLzHeader({
            type: LzImageType.RGBA,
            width: 1,
            height: 1,
            top_down: 1,
            data: data.buffer,
        });

        const result = convertSpiceLzToWeb(ctx, header)!;
        expect(result).toBeDefined();
        // First pass: BGR(0x50,0x60,0x70) → R=0x70, G=0x60, B=0x50
        // defaultAlpha=false so alpha is 0 after first pass
        // Second pass: sets alpha = 0xCD
        expect(result.data[0]).toBe(0x70); // R
        expect(result.data[1]).toBe(0x60); // G
        expect(result.data[2]).toBe(0x50); // B
        expect(result.data[3]).toBe(alpha); // A
    });

    it('should decompress multi-row image (2x2)', () => {
        // 2x2 image with 4 pixels, top_down=1
        // Use a single literal run of 4 pixels: ctrl=0x03 (ctrl+1=4 pixels)
        const data = new Uint8Array([
            0x03,
            // pixel 0 (row 0, col 0): BGR
            0x00, 0x00, 0xFF,
            // pixel 1 (row 0, col 1): BGR
            0x00, 0xFF, 0x00,
            // pixel 2 (row 1, col 0): BGR
            0xFF, 0x00, 0x00,
            // pixel 3 (row 1, col 1): BGR
            0x80, 0x80, 0x80,
        ]);

        const header = makeLzHeader({
            type: LzImageType.RGB32,
            width: 2,
            height: 2,
            top_down: 1,
            data: data.buffer,
        });

        const result = convertSpiceLzToWeb(ctx, header)!;
        expect(result).toBeDefined();
        expect(result.width).toBe(2);
        expect(result.height).toBe(2);

        // Pixel 0: BGR(0x00,0x00,0xFF) → RGBA(0xFF,0x00,0x00,255) — red
        expect(Array.from(result.data.subarray(0, 4))).toEqual([0xFF, 0x00, 0x00, 255]);

        // Pixel 1: BGR(0x00,0xFF,0x00) → RGBA(0x00,0xFF,0x00,255) — green
        expect(Array.from(result.data.subarray(4, 8))).toEqual([0x00, 0xFF, 0x00, 255]);

        // Pixel 2: BGR(0xFF,0x00,0x00) → RGBA(0x00,0x00,0xFF,255) — blue
        expect(Array.from(result.data.subarray(8, 12))).toEqual([0x00, 0x00, 0xFF, 255]);

        // Pixel 3: BGR(0x80,0x80,0x80) → RGBA(0x80,0x80,0x80,255) — gray
        expect(Array.from(result.data.subarray(12, 16))).toEqual([0x80, 0x80, 0x80, 255]);
    });
});
