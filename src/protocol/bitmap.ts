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
**  bitmap.ts
**      Handle SPICE_IMAGE_TYPE_BITMAP
**
**  Converts a SPICE bitmap (BGRx or BGRA pixel format) to a web-
**  compatible ImageData object suitable for canvas putImageData().
**--------------------------------------------------------------------------*/

import { SpiceBitmapFmt, SpiceBitmapFlags } from './enums.js';
import { SpiceBitmap } from './spicetype.js';

/**
 * Convert a SPICE protocol bitmap to a web-compatible ImageData.
 *
 * SPICE bitmaps use BGRx (32BIT) or BGRA (RGBA) pixel order, while
 * the HTML Canvas API expects RGBA.  This function swaps the red and
 * blue channels and handles the top-down vs bottom-up row ordering.
 *
 * Only 32-bit (BGRx) and RGBA (BGRA) formats are supported.  Other
 * formats return `undefined`.
 *
 * @param context  A 2D canvas rendering context (used only to call
 *                 createImageData for the correct backing store).
 * @param spiceBitmap  The deserialized SpiceBitmap from the protocol.
 * @returns An ImageData with RGBA pixels, or undefined if the bitmap
 *          format is not supported.
 */
export function convertSpiceBitmapToWeb(
    context: CanvasRenderingContext2D,
    spiceBitmap: SpiceBitmap,
): ImageData | undefined {
    // Only 32-bit formats are supported
    if (
        spiceBitmap.format !== SpiceBitmapFmt._32BIT &&
        spiceBitmap.format !== SpiceBitmapFmt.RGBA
    ) {
        return undefined;
    }

    const u8 = new Uint8Array(spiceBitmap.data);
    const width = spiceBitmap.x;
    const height = spiceBitmap.y;
    const stride = spiceBitmap.stride;

    // Determine starting source offset and per-row adjustment.
    // SPICE bitmaps default to bottom-up row order unless TOP_DOWN
    // flag is set.  For bottom-up, we start at the last row and work
    // backwards.
    let srcOffset = 0;
    let srcDec = 0;
    if (!(spiceBitmap.flags & SpiceBitmapFlags.TOP_DOWN)) {
        srcOffset = (height - 1) * stride;
        srcDec = 2 * stride;
    }

    const ret = context.createImageData(width, height);
    const dst = ret.data;

    // Walk every row.  `offset` is the destination index (always
    // top-down in ImageData).  `srcOffset` is the source index which
    // may walk top-down or bottom-up depending on the flag above.
    //
    // The outer loop condition uses `offset < height * stride` to
    // match the original bitmap.js iteration pattern exactly.
    for (let offset = 0; offset < height * stride; srcOffset -= srcDec) {
        for (let x = 0; x < width; x++, offset += 4, srcOffset += 4) {
            // BGR → RGB channel swap
            dst[offset + 0] = u8[srcOffset + 2]!;
            dst[offset + 1] = u8[srcOffset + 1]!;
            dst[offset + 2] = u8[srcOffset + 0]!;

            // FIXME - We effectively treat all images as having
            //         SPICE_IMAGE_FLAGS_HIGH_BITS_SET
            if (spiceBitmap.format === SpiceBitmapFmt._32BIT) {
                dst[offset + 3] = 255;
            } else {
                // NOTE: The original code reads u8[src_offset] (byte 0
                // of the pixel) as alpha.  This matches the original
                // bitmap.js behavior faithfully.
                dst[offset + 3] = u8[srcOffset]!;
            }
        }
    }

    return ret;
}
