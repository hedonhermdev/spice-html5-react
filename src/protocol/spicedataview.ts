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
 * Typed DataView wrapper for the SPICE protocol.
 *
 * The original spicedataview.js was a manual DataView polyfill for old
 * Firefox versions that lacked DataView support. Modern browsers all
 * provide DataView natively, so no polyfill is needed.
 *
 * This module provides:
 *   - SpiceDataView: a thin typed wrapper around the standard DataView
 *     with SPICE-specific convenience methods (e.g., 64-bit BigInt reads,
 *     typed sub-view creation).
 *   - Helper functions for creating DataViews from various sources.
 *
 * Per codebase convention, new protocol code should use standard DataView
 * directly with getBigUint64/setBigUint64 for 64-bit fields (bigint).
 * This module exists for compatibility and as a typed alternative.
 */

/**
 * A typed wrapper around standard DataView with SPICE-specific conveniences.
 *
 * Provides the same API as DataView, plus:
 *   - Getters/setters for 64-bit unsigned integers as bigint (delegates to
 *     standard getBigUint64/setBigUint64)
 *   - A subview() method for creating DataViews over sub-regions
 *   - Access to the underlying Uint8Array for byte-level operations
 *   - A remaining() helper for protocol message parsing
 */
class SpiceDataView {
    /** The underlying standard DataView. */
    readonly dv: DataView;
    /** The underlying buffer as a Uint8Array for direct byte access. */
    readonly u8: Uint8Array;

    /**
     * Create a SpiceDataView over an ArrayBuffer or ArrayBufferLike.
     *
     * @param buffer     - The source buffer.
     * @param byteOffset - Optional byte offset into the buffer. Defaults to 0.
     * @param byteLength - Optional number of bytes. Defaults to remainder of buffer.
     */
    constructor(buffer: ArrayBufferLike, byteOffset?: number, byteLength?: number) {
        if (byteOffset !== undefined && byteLength !== undefined) {
            this.dv = new DataView(buffer, byteOffset, byteLength);
            this.u8 = new Uint8Array(buffer, byteOffset, byteLength);
        } else if (byteOffset !== undefined) {
            this.dv = new DataView(buffer, byteOffset);
            this.u8 = new Uint8Array(buffer, byteOffset);
        } else {
            this.dv = new DataView(buffer);
            this.u8 = new Uint8Array(buffer);
        }
    }

    /** The ArrayBuffer backing this view. */
    get buffer(): ArrayBufferLike {
        return this.dv.buffer;
    }

    /** The byte offset into the buffer. */
    get byteOffset(): number {
        return this.dv.byteOffset;
    }

    /** The byte length of this view. */
    get byteLength(): number {
        return this.dv.byteLength;
    }

    // -----------------------------------------------------------------------
    // Standard DataView read methods (typed pass-through)
    // -----------------------------------------------------------------------

    getUint8(byteOffset: number): number {
        return this.dv.getUint8(byteOffset);
    }

    getInt8(byteOffset: number): number {
        return this.dv.getInt8(byteOffset);
    }

    getUint16(byteOffset: number, littleEndian?: boolean): number {
        return this.dv.getUint16(byteOffset, littleEndian);
    }

    getInt16(byteOffset: number, littleEndian?: boolean): number {
        return this.dv.getInt16(byteOffset, littleEndian);
    }

    getUint32(byteOffset: number, littleEndian?: boolean): number {
        return this.dv.getUint32(byteOffset, littleEndian);
    }

    getInt32(byteOffset: number, littleEndian?: boolean): number {
        return this.dv.getInt32(byteOffset, littleEndian);
    }

    getFloat32(byteOffset: number, littleEndian?: boolean): number {
        return this.dv.getFloat32(byteOffset, littleEndian);
    }

    getFloat64(byteOffset: number, littleEndian?: boolean): number {
        return this.dv.getFloat64(byteOffset, littleEndian);
    }

    /**
     * Read an unsigned 64-bit integer as a bigint.
     *
     * The original SpiceDataView.getUint64 returned a lossy JavaScript number.
     * This version uses the standard getBigUint64 for full precision.
     */
    getBigUint64(byteOffset: number, littleEndian?: boolean): bigint {
        return this.dv.getBigUint64(byteOffset, littleEndian);
    }

    /**
     * Read a signed 64-bit integer as a bigint.
     */
    getBigInt64(byteOffset: number, littleEndian?: boolean): bigint {
        return this.dv.getBigInt64(byteOffset, littleEndian);
    }

    // -----------------------------------------------------------------------
    // Standard DataView write methods (typed pass-through)
    // -----------------------------------------------------------------------

    setUint8(byteOffset: number, value: number): void {
        this.dv.setUint8(byteOffset, value);
    }

    setInt8(byteOffset: number, value: number): void {
        this.dv.setInt8(byteOffset, value);
    }

    setUint16(byteOffset: number, value: number, littleEndian?: boolean): void {
        this.dv.setUint16(byteOffset, value, littleEndian);
    }

    setInt16(byteOffset: number, value: number, littleEndian?: boolean): void {
        this.dv.setInt16(byteOffset, value, littleEndian);
    }

    setUint32(byteOffset: number, value: number, littleEndian?: boolean): void {
        this.dv.setUint32(byteOffset, value, littleEndian);
    }

    setInt32(byteOffset: number, value: number, littleEndian?: boolean): void {
        this.dv.setInt32(byteOffset, value, littleEndian);
    }

    setFloat32(byteOffset: number, value: number, littleEndian?: boolean): void {
        this.dv.setFloat32(byteOffset, value, littleEndian);
    }

    setFloat64(byteOffset: number, value: number, littleEndian?: boolean): void {
        this.dv.setFloat64(byteOffset, value, littleEndian);
    }

    /**
     * Write an unsigned 64-bit integer from a bigint.
     *
     * The original SpiceDataView.setUint64 accepted a lossy JavaScript number.
     * This version uses the standard setBigUint64 for full precision.
     */
    setBigUint64(byteOffset: number, value: bigint, littleEndian?: boolean): void {
        this.dv.setBigUint64(byteOffset, value, littleEndian);
    }

    /**
     * Write a signed 64-bit integer from a bigint.
     */
    setBigInt64(byteOffset: number, value: bigint, littleEndian?: boolean): void {
        this.dv.setBigInt64(byteOffset, value, littleEndian);
    }

    // -----------------------------------------------------------------------
    // SPICE-specific convenience methods
    // -----------------------------------------------------------------------

    /**
     * Create a sub-view of this SpiceDataView.
     *
     * Useful for parsing nested protocol structures at a known offset.
     *
     * @param byteOffset - Offset relative to this view's start.
     * @param byteLength - Optional length. Defaults to remainder.
     * @returns A new SpiceDataView over the sub-region.
     */
    subview(byteOffset: number, byteLength?: number): SpiceDataView {
        const absOffset = this.dv.byteOffset + byteOffset;
        return new SpiceDataView(this.dv.buffer, absOffset, byteLength);
    }

    /**
     * Get the number of bytes remaining from the given offset to the end.
     *
     * Useful during protocol message parsing to determine how many bytes
     * are left for variable-length trailing data.
     *
     * @param currentOffset - The current parse offset within this view.
     * @returns Number of remaining bytes.
     */
    remaining(currentOffset: number): number {
        return this.dv.byteLength - currentOffset;
    }

    /**
     * Extract a copy of a byte range as a new Uint8Array.
     *
     * @param byteOffset - Start offset within this view.
     * @param byteLength - Number of bytes to extract. Defaults to remainder.
     * @returns A new Uint8Array copy of the specified range.
     */
    getBytes(byteOffset: number, byteLength?: number): Uint8Array {
        const len = byteLength ?? (this.dv.byteLength - byteOffset);
        return new Uint8Array(this.dv.buffer.slice(
            this.dv.byteOffset + byteOffset,
            this.dv.byteOffset + byteOffset + len,
        ));
    }

    /**
     * Copy bytes into this view's buffer at the given offset.
     *
     * @param byteOffset - Destination offset within this view.
     * @param data       - Source bytes to copy.
     */
    setBytes(byteOffset: number, data: Uint8Array): void {
        this.u8.set(data, byteOffset);
    }
}

/**
 * Create a SpiceDataView from an ArrayBuffer.
 *
 * @param buffer     - The source ArrayBuffer.
 * @param byteOffset - Optional byte offset.
 * @param byteLength - Optional byte length.
 * @returns A new SpiceDataView.
 */
function createSpiceDataView(
    buffer: ArrayBufferLike,
    byteOffset?: number,
    byteLength?: number,
): SpiceDataView {
    return new SpiceDataView(buffer, byteOffset, byteLength);
}

/**
 * Create a standard DataView from an ArrayBuffer.
 *
 * Convenience function that mirrors the original SpiceDataView constructor
 * signature but returns a standard DataView. Useful for migrating call sites
 * incrementally.
 *
 * @param buffer     - The source ArrayBuffer.
 * @param byteOffset - Optional byte offset.
 * @param byteLength - Optional byte length.
 * @returns A new standard DataView.
 */
function createDataView(
    buffer: ArrayBufferLike,
    byteOffset?: number,
    byteLength?: number,
): DataView {
    if (byteOffset !== undefined && byteLength !== undefined) {
        return new DataView(buffer, byteOffset, byteLength);
    } else if (byteOffset !== undefined) {
        return new DataView(buffer, byteOffset);
    }
    return new DataView(buffer);
}

export {
    SpiceDataView,
    createSpiceDataView,
    createDataView,
};
