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

/**
 * Typed ArrayBuffer utility functions for the SPICE protocol.
 *
 * The original spicearraybuffer.js was a polyfill for ArrayBuffer.prototype.slice
 * in IE 10. Modern browsers all support ArrayBuffer.prototype.slice natively,
 * so no polyfill is needed. This module provides typed helper functions for
 * common ArrayBuffer operations used throughout the protocol layer.
 */

/**
 * Safely slice an ArrayBuffer with bounds clamping.
 *
 * Behaves identically to ArrayBuffer.prototype.slice but clamps negative
 * indices and out-of-bounds values instead of throwing.
 *
 * @param buffer - The source ArrayBuffer to slice.
 * @param start  - Start byte offset (inclusive). Negative values count from end. Defaults to 0.
 * @param end    - End byte offset (exclusive). Negative values count from end. Defaults to buffer.byteLength.
 * @returns A new ArrayBuffer containing the sliced bytes.
 */
function arrayBufferSlice(buffer: ArrayBuffer, start?: number, end?: number): ArrayBuffer {
    let s = start ?? 0;
    let e = end ?? buffer.byteLength;

    if (e < 0) {
        e = buffer.byteLength + e;
    }
    if (s < 0) {
        s = buffer.byteLength + s;
    }
    if (s < 0) {
        s = 0;
    }
    if (e < 0) {
        e = 0;
    }
    if (e > buffer.byteLength) {
        e = buffer.byteLength;
    }
    if (s > e) {
        s = e;
    }

    return buffer.slice(s, e);
}

/**
 * Concatenate multiple ArrayBuffers into a single ArrayBuffer.
 *
 * @param buffers - The ArrayBuffers to concatenate.
 * @returns A new ArrayBuffer containing all bytes in order.
 */
function concatArrayBuffers(...buffers: ArrayBuffer[]): ArrayBuffer {
    let totalLength = 0;
    for (const buf of buffers) {
        totalLength += buf.byteLength;
    }

    const result = new ArrayBuffer(totalLength);
    const out = new Uint8Array(result);
    let offset = 0;

    for (const buf of buffers) {
        out.set(new Uint8Array(buf), offset);
        offset += buf.byteLength;
    }

    return result;
}

/**
 * Create a new ArrayBuffer initialized with the contents of a Uint8Array.
 *
 * @param data - The source byte array.
 * @returns A new ArrayBuffer containing a copy of the data.
 */
function arrayBufferFromUint8Array(data: Uint8Array): ArrayBuffer {
    const buffer = new ArrayBuffer(data.byteLength);
    new Uint8Array(buffer).set(data);
    return buffer;
}

/**
 * Compare two ArrayBuffers for byte equality.
 *
 * @param a - First ArrayBuffer.
 * @param b - Second ArrayBuffer.
 * @returns true if both buffers have identical length and contents.
 */
function arrayBuffersEqual(a: ArrayBuffer, b: ArrayBuffer): boolean {
    if (a.byteLength !== b.byteLength) {
        return false;
    }
    const viewA = new Uint8Array(a);
    const viewB = new Uint8Array(b);
    for (let i = 0; i < viewA.byteLength; i++) {
        if (viewA[i] !== viewB[i]) {
            return false;
        }
    }
    return true;
}

export {
    arrayBufferSlice,
    concatArrayBuffers,
    arrayBufferFromUint8Array,
    arrayBuffersEqual,
};
