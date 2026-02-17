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
**  spicetype.ts
**      TypeScript classes for common SPICE protocol data types.
**      Used as helpers in reading and writing messages to/from the server.
**      Faithfully converted from spicetype.js.
**--------------------------------------------------------------------------*/

import {
    SpiceClipType,
    SpiceImageType,
    SpiceBitmapFlags,
    SpiceBrushType,
    SpiceCursorFlags,
} from './enums';

// ---------------------------------------------------------------------------
// Forward-declared interface for SpiceQuic (implemented in quic.ts)
// This avoids a circular dependency while providing type safety.
// ---------------------------------------------------------------------------

export interface SpiceQuicData {
    data_size: number;
    outptr: Uint8Array | null;
    type: number;
    width: number;
    height: number;
    fromDataView(dv: DataView, at: number, mb: ArrayBuffer): number;
}

/**
 * Factory function type for creating SpiceQuic instances.
 * Registered at runtime to avoid circular dependency with quic.ts.
 */
type SpiceQuicFactory = () => SpiceQuicData;

let spiceQuicFactory: SpiceQuicFactory | null = null;

/**
 * Register the SpiceQuic factory so SpiceImage can create instances
 * without directly importing quic.ts.
 */
export function registerSpiceQuicFactory(factory: SpiceQuicFactory): void {
    spiceQuicFactory = factory;
}

// ---------------------------------------------------------------------------
// LZ RGB header — used by SpiceImage for LZ_RGB and JPEG_ALPHA alpha channel
// ---------------------------------------------------------------------------

export interface LzRgbHeader {
    length: number;
    magic: string;
    version: number;
    type: number;
    width: number;
    height: number;
    stride: number;
    top_down: number;
    data: ArrayBuffer;
}

// ---------------------------------------------------------------------------
// JPEG data — used by SpiceImage for JPEG type
// ---------------------------------------------------------------------------

export interface JpegData {
    data_size: number;
    data: ArrayBuffer;
}

// ---------------------------------------------------------------------------
// JPEG Alpha data — used by SpiceImage for JPEG_ALPHA type
// ---------------------------------------------------------------------------

export interface JpegAlphaData {
    flags: number;
    jpeg_size: number;
    data_size: number;
    data: ArrayBuffer;
    alpha: LzRgbHeader;
}

// ---------------------------------------------------------------------------
// SpiceChannelId
// ---------------------------------------------------------------------------

export class SpiceChannelId {
    type: number = 0;
    id: number = 0;

    fromDataView(dv: DataView, at: number, _mb: ArrayBuffer): number {
        this.type = dv.getUint8(at); at++;
        this.id = dv.getUint8(at); at++;
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceRect
// ---------------------------------------------------------------------------

export class SpiceRect {
    top: number = 0;
    left: number = 0;
    bottom: number = 0;
    right: number = 0;

    fromDataView(dv: DataView, at: number, _mb: ArrayBuffer): number {
        this.top = dv.getUint32(at, true); at += 4;
        this.left = dv.getUint32(at, true); at += 4;
        this.bottom = dv.getUint32(at, true); at += 4;
        this.right = dv.getUint32(at, true); at += 4;
        return at;
    }

    isSameSize(r: SpiceRect): boolean {
        return (this.bottom - this.top) === (r.bottom - r.top) &&
               (this.right - this.left) === (r.right - r.left);
    }
}

// ---------------------------------------------------------------------------
// SpiceClipRects
// ---------------------------------------------------------------------------

export class SpiceClipRects {
    numRects: number = 0;
    rects: SpiceRect[] = [];

    fromDataView(dv: DataView, at: number, mb: ArrayBuffer): number {
        this.numRects = dv.getUint32(at, true); at += 4;
        this.rects = [];
        for (let i = 0; i < this.numRects; i++) {
            const rect = new SpiceRect();
            at = rect.fromDataView(dv, at, mb);
            this.rects.push(rect);
        }
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceClip
// ---------------------------------------------------------------------------

export class SpiceClip {
    type: number = 0;
    rects: SpiceClipRects | null = null;

    fromDataView(dv: DataView, at: number, mb: ArrayBuffer): number {
        this.type = dv.getUint8(at); at++;
        if (this.type === SpiceClipType.RECTS) {
            this.rects = new SpiceClipRects();
            at = this.rects.fromDataView(dv, at, mb);
        }
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceImageDescriptor
// ---------------------------------------------------------------------------

export class SpiceImageDescriptor {
    id: bigint = 0n;
    type: number = 0;
    flags: number = 0;
    width: number = 0;
    height: number = 0;

    fromDataView(dv: DataView, at: number, _mb: ArrayBuffer): number {
        this.id = dv.getBigUint64(at, true); at += 8;
        this.type = dv.getUint8(at); at++;
        this.flags = dv.getUint8(at); at++;
        this.width = dv.getUint32(at, true); at += 4;
        this.height = dv.getUint32(at, true); at += 4;
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpicePalette
// ---------------------------------------------------------------------------

export class SpicePalette {
    unique: bigint = 0n;
    numEnts: number = 0;
    ents: number[] = [];

    fromDataView(dv: DataView, at: number, _mb: ArrayBuffer): number {
        this.unique = dv.getBigUint64(at, true); at += 8;
        this.numEnts = dv.getUint16(at, true); at += 2;
        this.ents = [];
        for (let i = 0; i < this.numEnts; i++) {
            this.ents[i] = dv.getUint32(at, true); at += 4;
        }
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceBitmap
// ---------------------------------------------------------------------------

export class SpiceBitmap {
    format: number = 0;
    flags: number = 0;
    x: number = 0;
    y: number = 0;
    stride: number = 0;
    paletteId: bigint = 0n;
    palette: SpicePalette | null = null;
    data: ArrayBuffer = new ArrayBuffer(0);

    fromDataView(dv: DataView, at: number, mb: ArrayBuffer): number {
        this.format = dv.getUint8(at); at++;
        this.flags = dv.getUint8(at); at++;
        this.x = dv.getUint32(at, true); at += 4;
        this.y = dv.getUint32(at, true); at += 4;
        this.stride = dv.getUint32(at, true); at += 4;
        if (this.flags & SpiceBitmapFlags.PAL_FROM_CACHE) {
            this.paletteId = dv.getBigUint64(at, true); at += 8;
        } else {
            const offset = dv.getUint32(at, true); at += 4;
            if (offset === 0) {
                this.palette = null;
            } else {
                this.palette = new SpicePalette();
                this.palette.fromDataView(dv, offset, mb);
            }
        }
        // FIXME - should probably constrain this to the offset
        //          of palette, if non zero
        this.data = mb.slice(at);
        at += this.data.byteLength;
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpicePoint
// ---------------------------------------------------------------------------

export class SpicePoint {
    x: number = 0;
    y: number = 0;

    fromDataView(dv: DataView, at: number, _mb: ArrayBuffer): number {
        this.x = dv.getUint32(at, true); at += 4;
        this.y = dv.getUint32(at, true); at += 4;
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpicePoint16
// ---------------------------------------------------------------------------

export class SpicePoint16 {
    x: number = 0;
    y: number = 0;

    fromDataView(dv: DataView, at: number, _mb: ArrayBuffer): number {
        this.x = dv.getUint16(at, true); at += 2;
        this.y = dv.getUint16(at, true); at += 2;
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceImage
// ---------------------------------------------------------------------------

export class SpiceImage {
    descriptor: SpiceImageDescriptor = new SpiceImageDescriptor();
    lzRgb: LzRgbHeader | null = null;
    bitmap: SpiceBitmap | null = null;
    surfaceId: number | null = null;
    jpeg: JpegData | null = null;
    jpegAlpha: JpegAlphaData | null = null;
    quic: SpiceQuicData | null = null;

    fromDataView(dv: DataView, at: number, mb: ArrayBuffer): number {
        this.descriptor = new SpiceImageDescriptor();
        at = this.descriptor.fromDataView(dv, at, mb);

        if (this.descriptor.type === SpiceImageType.LZ_RGB) {
            at = this.parseLzRgb(dv, at, mb);
        }

        if (this.descriptor.type === SpiceImageType.BITMAP) {
            this.bitmap = new SpiceBitmap();
            at = this.bitmap.fromDataView(dv, at, mb);
        }

        if (this.descriptor.type === SpiceImageType.SURFACE) {
            this.surfaceId = dv.getUint32(at, true); at += 4;
        }

        if (this.descriptor.type === SpiceImageType.JPEG) {
            const jpegDataSize = dv.getUint32(at, true); at += 4;
            const jpegDataBuf = mb.slice(at);
            this.jpeg = {
                data_size: jpegDataSize,
                data: jpegDataBuf,
            };
            at += jpegDataBuf.byteLength;
        }

        if (this.descriptor.type === SpiceImageType.JPEG_ALPHA) {
            at = this.parseJpegAlpha(dv, at, mb);
        }

        if (this.descriptor.type === SpiceImageType.QUIC) {
            if (!spiceQuicFactory) {
                throw new Error('SpiceQuic factory not registered. Call registerSpiceQuicFactory() before decoding QUIC images.');
            }
            this.quic = spiceQuicFactory();
            at = this.quic.fromDataView(dv, at, mb);
        }

        return at;
    }

    private parseLzRgb(dv: DataView, at: number, mb: ArrayBuffer): number {
        const length = dv.getUint32(at, true); at += 4;
        const initialAt = at;

        let magic = '';
        for (let i = 3; i >= 0; i--) {
            magic += String.fromCharCode(dv.getUint8(at + i));
        }
        at += 4;

        // NOTE: The endian change is *correct* (big-endian reads)
        const version = dv.getUint32(at); at += 4;
        const type = dv.getUint32(at); at += 4;
        const width = dv.getUint32(at); at += 4;
        const height = dv.getUint32(at); at += 4;
        const stride = dv.getUint32(at); at += 4;
        const topDown = dv.getUint32(at); at += 4;

        const headerSize = at - initialAt;
        const data = mb.slice(at, length + at - headerSize);
        at += data.byteLength;

        this.lzRgb = {
            length,
            magic,
            version,
            type,
            width,
            height,
            stride,
            top_down: topDown,
            data,
        };

        return at;
    }

    private parseJpegAlpha(dv: DataView, at: number, mb: ArrayBuffer): number {
        const flags = dv.getUint8(at); at += 1;
        const jpegSize = dv.getUint32(at, true); at += 4;
        const dataSize = dv.getUint32(at, true); at += 4;
        const jpegData = mb.slice(at, jpegSize + at);
        at += jpegData.byteLength;

        // Alpha channel is an LZ image
        const alphaLength = dataSize - jpegSize;
        const alphaInitialAt = at;

        let alphaMagic = '';
        for (let i = 3; i >= 0; i--) {
            alphaMagic += String.fromCharCode(dv.getUint8(at + i));
        }
        at += 4;

        // NOTE: The endian change is *correct* (big-endian reads)
        const alphaVersion = dv.getUint32(at); at += 4;
        const alphaType = dv.getUint32(at); at += 4;
        const alphaWidth = dv.getUint32(at); at += 4;
        const alphaHeight = dv.getUint32(at); at += 4;
        const alphaStride = dv.getUint32(at); at += 4;
        const alphaTopDown = dv.getUint32(at); at += 4;

        const alphaHeaderSize = at - alphaInitialAt;
        const alphaData = mb.slice(at, alphaLength + at - alphaHeaderSize);
        at += alphaData.byteLength;

        this.jpegAlpha = {
            flags,
            jpeg_size: jpegSize,
            data_size: dataSize,
            data: jpegData,
            alpha: {
                length: alphaLength,
                magic: alphaMagic,
                version: alphaVersion,
                type: alphaType,
                width: alphaWidth,
                height: alphaHeight,
                stride: alphaStride,
                top_down: alphaTopDown,
                data: alphaData,
            },
        };

        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceQMask
// ---------------------------------------------------------------------------

export class SpiceQMask {
    flags: number = 0;
    pos: SpicePoint = new SpicePoint();
    bitmap: SpiceImage | null = null;

    fromDataView(dv: DataView, at: number, mb: ArrayBuffer): number {
        this.flags = dv.getUint8(at); at++;
        this.pos = new SpicePoint();
        at = this.pos.fromDataView(dv, at, mb);
        const offset = dv.getUint32(at, true); at += 4;
        if (offset === 0) {
            this.bitmap = null;
            return at;
        }

        this.bitmap = new SpiceImage();
        return this.bitmap.fromDataView(dv, offset, mb);
    }
}

// ---------------------------------------------------------------------------
// SpicePattern
// ---------------------------------------------------------------------------

export class SpicePattern {
    pat: SpiceImage | null = null;
    pos: SpicePoint = new SpicePoint();

    fromDataView(dv: DataView, at: number, mb: ArrayBuffer): number {
        const offset = dv.getUint32(at, true); at += 4;
        if (offset === 0) {
            this.pat = null;
        } else {
            this.pat = new SpiceImage();
            this.pat.fromDataView(dv, offset, mb);
        }

        this.pos = new SpicePoint();
        return this.pos.fromDataView(dv, at, mb);
    }
}

// ---------------------------------------------------------------------------
// SpiceBrush
// ---------------------------------------------------------------------------

export class SpiceBrush {
    type: number = 0;
    color: number = 0;
    pattern: SpicePattern | null = null;

    fromDataView(dv: DataView, at: number, mb: ArrayBuffer): number {
        this.type = dv.getUint8(at); at++;
        if (this.type === SpiceBrushType.SOLID) {
            this.color = dv.getUint32(at, true); at += 4;
        } else if (this.type === SpiceBrushType.PATTERN) {
            this.pattern = new SpicePattern();
            at = this.pattern.fromDataView(dv, at, mb);
        }
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceFill
// ---------------------------------------------------------------------------

export class SpiceFill {
    brush: SpiceBrush = new SpiceBrush();
    ropDescriptor: number = 0;
    mask: SpiceQMask = new SpiceQMask();

    fromDataView(dv: DataView, at: number, mb: ArrayBuffer): number {
        this.brush = new SpiceBrush();
        at = this.brush.fromDataView(dv, at, mb);
        this.ropDescriptor = dv.getUint16(at, true); at += 2;
        this.mask = new SpiceQMask();
        return this.mask.fromDataView(dv, at, mb);
    }
}

// ---------------------------------------------------------------------------
// SpiceCopy
// ---------------------------------------------------------------------------

export class SpiceCopy {
    srcBitmap: SpiceImage | null = null;
    srcArea: SpiceRect = new SpiceRect();
    ropDescriptor: number = 0;
    scaleMode: number = 0;
    mask: SpiceQMask = new SpiceQMask();

    fromDataView(dv: DataView, at: number, mb: ArrayBuffer): number {
        const offset = dv.getUint32(at, true); at += 4;
        if (offset === 0) {
            this.srcBitmap = null;
        } else {
            this.srcBitmap = new SpiceImage();
            this.srcBitmap.fromDataView(dv, offset, mb);
        }
        this.srcArea = new SpiceRect();
        at = this.srcArea.fromDataView(dv, at, mb);
        this.ropDescriptor = dv.getUint16(at, true); at += 2;
        this.scaleMode = dv.getUint8(at); at++;
        this.mask = new SpiceQMask();
        return this.mask.fromDataView(dv, at, mb);
    }
}

// ---------------------------------------------------------------------------
// SpiceCursorHeader
// ---------------------------------------------------------------------------

export class SpiceCursorHeader {
    unique: bigint = 0n;
    type: number = 0;
    width: number = 0;
    height: number = 0;
    hotSpotX: number = 0;
    hotSpotY: number = 0;

    fromDataView(dv: DataView, at: number, _mb: ArrayBuffer): number {
        this.unique = dv.getBigUint64(at, true); at += 8;
        this.type = dv.getUint8(at); at++;
        this.width = dv.getUint16(at, true); at += 2;
        this.height = dv.getUint16(at, true); at += 2;
        this.hotSpotX = dv.getUint16(at, true); at += 2;
        this.hotSpotY = dv.getUint16(at, true); at += 2;
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceCursor
// ---------------------------------------------------------------------------

export class SpiceCursor {
    flags: number = 0;
    header: SpiceCursorHeader | null = null;
    data: ArrayBuffer = new ArrayBuffer(0);

    fromDataView(dv: DataView, at: number, mb: ArrayBuffer): number {
        this.flags = dv.getUint16(at, true); at += 2;
        if (this.flags & SpiceCursorFlags.NONE) {
            this.header = null;
        } else {
            this.header = new SpiceCursorHeader();
            at = this.header.fromDataView(dv, at, mb);
            this.data = mb.slice(at);
            at += this.data.byteLength;
        }
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceSurface
// ---------------------------------------------------------------------------

export class SpiceSurface {
    surfaceId: number = 0;
    width: number = 0;
    height: number = 0;
    format: number = 0;
    flags: number = 0;

    fromDataView(dv: DataView, at: number, _mb: ArrayBuffer): number {
        this.surfaceId = dv.getUint32(at, true); at += 4;
        this.width = dv.getUint32(at, true); at += 4;
        this.height = dv.getUint32(at, true); at += 4;
        this.format = dv.getUint32(at, true); at += 4;
        this.flags = dv.getUint32(at, true); at += 4;
        return at;
    }
}

/* FIXME - SpiceImage types lz_plt, jpeg, zlib_glz, and jpeg_alpha are
           completely unimplemented */
