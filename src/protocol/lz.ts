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
**  lz.ts
**      Functions for handling SPICE_IMAGE_TYPE_LZ_RGB
**  Adapted from lz.c via lz.js.
**--------------------------------------------------------------------------*/

import { LzImageType } from './enums.js';
import { LzRgbHeader } from './spicetype.js';

/**
 * LZ RGB32 decompression.
 *
 * Decompresses an LZ-compressed stream into a pixel buffer.  When `type`
 * is `LzImageType.RGB32`, full 3-byte BGR pixels are decoded (with an
 * optional default alpha of 255).  When `type` is `LzImageType.RGBA`,
 * only the alpha channel (byte offset +3 of each pixel) is decoded.
 *
 * @param inBuf       Compressed input bytes.
 * @param at          Starting offset into inBuf.
 * @param outBuf      Destination pixel buffer (Uint8ClampedArray from
 *                    ImageData.data — 4 bytes per pixel in RGBA order).
 * @param type        Decompression mode: RGB32 (full pixel) or RGBA
 *                    (alpha-only pass).
 * @param defaultAlpha  When true and type is RGB32, set alpha to 255 for
 *                      every pixel.
 * @returns The encoder position after decompression (points to the last
 *          byte consumed, suitable as the starting offset for a
 *          subsequent RGBA pass).
 */
function lzRgb32Decompress(
    inBuf: Uint8Array,
    at: number,
    outBuf: Uint8ClampedArray,
    type: number,
    defaultAlpha: boolean,
): number {
    let encoder = at;
    let op = 0;

    for (
        let ctrl = inBuf[encoder++]!;
        (op * 4) < outBuf.length;
        ctrl = inBuf[encoder++]!
    ) {
        let ref = op;
        let len = ctrl >> 5;
        const ofs_base = (ctrl & 31) << 8;
        let ofs = ofs_base;

        if (ctrl >= 32) {
            // Back-reference: copy from previously decoded output
            let code: number;
            len--;

            if (len === 7 - 1) {
                do {
                    code = inBuf[encoder++]!;
                    len += code;
                } while (code === 255);
            }
            code = inBuf[encoder++]!;
            ofs += code;

            if (code === 255) {
                if ((ofs - code) === (31 << 8)) {
                    ofs = inBuf[encoder++]! << 8;
                    ofs += inBuf[encoder++]!;
                    ofs += 8191;
                }
            }
            len += 1;
            if (type === LzImageType.RGBA) {
                len += 2;
            }

            ofs += 1;

            ref -= ofs;
            if (ref === (op - 1)) {
                // Run-length: replicate a single pixel
                const b = ref;
                for (; len; --len) {
                    if (type === LzImageType.RGBA) {
                        outBuf[(op * 4) + 3] = outBuf[(b * 4) + 3]!;
                    } else {
                        for (let i = 0; i < 4; i++) {
                            outBuf[(op * 4) + i] = outBuf[(b * 4) + i]!;
                        }
                    }
                    op++;
                }
            } else {
                // Copy from back-reference
                for (; len; --len) {
                    if (type === LzImageType.RGBA) {
                        outBuf[(op * 4) + 3] = outBuf[(ref * 4) + 3]!;
                    } else {
                        for (let i = 0; i < 4; i++) {
                            outBuf[(op * 4) + i] = outBuf[(ref * 4) + i]!;
                        }
                    }
                    op++;
                    ref++;
                }
            }
        } else {
            // Literal run
            ctrl++;

            if (type === LzImageType.RGBA) {
                outBuf[(op * 4) + 3] = inBuf[encoder++]!;
            } else {
                // BGR → RGB swap
                outBuf[(op * 4) + 0] = inBuf[encoder + 2]!;
                outBuf[(op * 4) + 1] = inBuf[encoder + 1]!;
                outBuf[(op * 4) + 2] = inBuf[encoder + 0]!;
                if (defaultAlpha) {
                    outBuf[(op * 4) + 3] = 255;
                }
                encoder += 3;
            }
            op++;

            for (--ctrl; ctrl; ctrl--) {
                if (type === LzImageType.RGBA) {
                    outBuf[(op * 4) + 3] = inBuf[encoder++]!;
                } else {
                    // BGR → RGB swap
                    outBuf[(op * 4) + 0] = inBuf[encoder + 2]!;
                    outBuf[(op * 4) + 1] = inBuf[encoder + 1]!;
                    outBuf[(op * 4) + 2] = inBuf[encoder + 0]!;
                    if (defaultAlpha) {
                        outBuf[(op * 4) + 3] = 255;
                    }
                    encoder += 3;
                }
                op++;
            }
        }
    }
    return encoder - 1;
}

/**
 * Flip an ImageData vertically (in-place).
 *
 * Used to convert bottom-up row ordering (SPICE default) to the
 * top-down ordering expected by the HTML Canvas ImageData API.
 *
 * @param img  The ImageData to flip.
 */
function flipImageData(img: ImageData): void {
    const wb = img.width * 4;
    const h = img.height;
    let tempH = h;
    const buff = new Uint8Array(img.width * img.height * 4);
    while (tempH--) {
        buff.set(img.data.subarray(tempH * wb, (tempH + 1) * wb), (h - tempH - 1) * wb);
    }
    img.data.set(buff);
}

/**
 * Convert a SPICE LZ-compressed image to a web-compatible ImageData.
 *
 * Supports LZ_IMAGE_TYPE_RGB32 (opaque), LZ_IMAGE_TYPE_RGBA
 * (two-pass: RGB then alpha), and LZ_IMAGE_TYPE_XXXA (alpha-only).
 *
 * The RGB pass decodes BGR pixels with a channel swap to produce RGB
 * in the output ImageData.  For RGBA images, a second alpha-only pass
 * fills in the alpha channel.  Bottom-up images (the SPICE default)
 * are flipped after the RGB pass so the alpha pass references correct
 * pixel positions.
 *
 * @param context    A 2D canvas rendering context (used only to call
 *                   createImageData for the correct backing store).
 * @param lzImage    The deserialized LZ header from the protocol,
 *                   containing type, width, height, top_down flag,
 *                   and compressed data.
 * @returns An ImageData with RGBA pixels, or undefined if the LZ
 *          image type is not supported.
 */
export function convertSpiceLzToWeb(
    context: CanvasRenderingContext2D,
    lzImage: LzRgbHeader,
): ImageData | undefined {
    if (
        lzImage.type === LzImageType.RGB32 ||
        lzImage.type === LzImageType.RGBA
    ) {
        const u8 = new Uint8Array(lzImage.data);
        const ret = context.createImageData(lzImage.width, lzImage.height);

        // First pass: decode RGB pixels (with default alpha=255 for
        // non-RGBA images)
        const at = lzRgb32Decompress(
            u8,
            0,
            ret.data,
            LzImageType.RGB32,
            lzImage.type !== LzImageType.RGBA,
        );

        if (!lzImage.top_down) {
            flipImageData(ret);
        }

        if (lzImage.type === LzImageType.RGBA) {
            // Second pass: decode alpha channel
            lzRgb32Decompress(u8, at, ret.data, LzImageType.RGBA, false);
        }

        return ret;
    } else if (lzImage.type === LzImageType.XXXA) {
        const u8 = new Uint8Array(lzImage.data);
        const ret = context.createImageData(lzImage.width, lzImage.height);
        lzRgb32Decompress(u8, 0, ret.data, LzImageType.RGBA, false);
        return ret;
    }

    return undefined;
}
