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
**  png.ts
**      Create PNG data URIs from raw RGBA pixel data using the Canvas API.
**
**  Uses a temporary HTMLCanvasElement to convert raw RGBA pixel data into
**  a proper PNG data URI via toDataURL("image/png").  This replaces the
**  previous manual PNG construction (CRC32, IHDR, IDAT, IEND chunks,
**  zlib headers) with a single browser-native call, fixing a known zlib
**  checksum bug in the process.
**
**  Used by the cursor channel to create CSS cursor images.
**--------------------------------------------------------------------------*/


/**
 * Create a PNG data URI from raw RGBA pixel data.
 *
 * Returns a full `data:image/png;base64,...` string suitable for use
 * as a CSS `url()` value or an `<img>` element's `src` attribute.
 *
 * @param width  - Image width in pixels
 * @param height - Image height in pixels
 * @param bytes  - Raw RGBA pixel data (4 bytes per pixel, row-major)
 * @returns A data URI string containing the PNG image
 */
function createRgbaPng(width: number, height: number, bytes: ArrayBuffer): string
{
    if (typeof document === 'undefined')
    {
        throw new Error('No document available for canvas-based PNG creation');
    }

    const u8 = new Uint8Array(bytes);
    const clamped = new Uint8ClampedArray(u8.buffer, u8.byteOffset, u8.byteLength);
    const imageData = new ImageData(clamped, width, height);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx)
    {
        throw new Error('Failed to get 2d context from canvas');
    }
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
}

export {
    createRgbaPng,
};
