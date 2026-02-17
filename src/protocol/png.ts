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
**      Minimal PNG construction for RGBA pixel data.
**
**  Implements RFC 2083 CRC32, and constructs a valid PNG file from raw
**  RGBA pixel data using uncompressed (stored) deflate blocks.  Used by
**  the cursor channel to create PNG data URIs for CSS cursor images.
**--------------------------------------------------------------------------*/


/*----------------------------------------------------------------------------
**  CRC32 logic from RFC 2083 ported to TypeScript
**--------------------------------------------------------------------------*/

const crcTable: number[] = new Array<number>(256);
let crcTableComputed = false;

/** Build the CRC lookup table (called lazily on first use). */
function makeCrcTable(): void
{
    for (let n = 0; n < 256; n++)
    {
        let c = n;
        for (let k = 0; k < 8; k++)
        {
            if (c & 1)
                c = ((0xedb88320 ^ (c >>> 1)) >>> 0) & 0xffffffff;
            else
                c = c >>> 1;
        }
        crcTable[n] = c;
    }
    crcTableComputed = true;
}

/**
 * Update a running CRC with bytes from u8buf[at .. at+len-1].
 *
 * The CRC should be initialized to all 1's, and the transmitted value
 * is the 1's complement of the final running CRC.
 */
function updateCrc(crc: number, u8buf: Uint8Array, at: number, len: number): number
{
    let c = crc;

    if (!crcTableComputed)
        makeCrcTable();

    for (let n = 0; n < len; n++)
    {
        c = crcTable[(c ^ u8buf[at + n]!) & 0xff]! ^ (c >>> 8);
    }

    return c;
}

function rfc2083Crc(u8buf: Uint8Array, at: number, len: number): number
{
    return updateCrc(0xffffffff, u8buf, at, len) ^ 0xffffffff;
}

function crc32(mb: ArrayBuffer, at: number, len: number): number
{
    const u8 = new Uint8Array(mb);
    return rfc2083Crc(u8, at, len);
}


/*----------------------------------------------------------------------------
**  PNG chunk classes
**--------------------------------------------------------------------------*/

/** PNG IHDR chunk — image header with width, height, 8-bit RGBA. */
class PngIHDR
{
    readonly width: number;
    readonly height: number;
    readonly depth: number = 8;
    readonly type: number = 6; // RGBA
    readonly compression: number = 0;
    readonly filter: number = 0;
    readonly interlace: number = 0;

    constructor(width: number, height: number)
    {
        this.width = width;
        this.height = height;
    }

    bufferSize(): number
    {
        return 12 + 13;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const orig = at;
        const dv = new DataView(a);
        dv.setUint32(at, this.bufferSize() - 12); at += 4;
        dv.setUint8(at, 'I'.charCodeAt(0)); at++;
        dv.setUint8(at, 'H'.charCodeAt(0)); at++;
        dv.setUint8(at, 'D'.charCodeAt(0)); at++;
        dv.setUint8(at, 'R'.charCodeAt(0)); at++;
        dv.setUint32(at, this.width); at += 4;
        dv.setUint32(at, this.height); at += 4;
        dv.setUint8(at, this.depth); at++;
        dv.setUint8(at, this.type); at++;
        dv.setUint8(at, this.compression); at++;
        dv.setUint8(at, this.filter); at++;
        dv.setUint8(at, this.interlace); at++;
        dv.setUint32(at, crc32(a, orig + 4, this.bufferSize() - 8)); at += 4;
        return at;
    }
}


/** Adler-32 checksum accumulator for zlib. */
class Adler32
{
    s1: number = 1;
    s2: number = 0;

    update(b: number): void
    {
        this.s1 += b;
        this.s1 %= 65521;
        this.s2 += this.s1;
        this.s2 %= 65521;
    }
}


/**
 * PNG IDAT chunk — image data with uncompressed (stored) deflate.
 *
 * Only supports data up to 65535 bytes (single uncompressed deflate
 * block limitation).
 */
class PngIDAT
{
    readonly data: ArrayBuffer;
    readonly width: number;
    readonly height: number;

    constructor(width: number, height: number, bytes: ArrayBuffer)
    {
        if (bytes.byteLength > 65535)
        {
            throw new Error("Cannot handle more than 64K");
        }
        this.data = bytes;
        this.width = width;
        this.height = height;
    }

    bufferSize(): number
    {
        return 12 + this.data.byteLength + this.height + 4 + 2 + 1 + 2 + 2;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const orig = at;
        const dv = new DataView(a);
        const zsum = new Adler32();
        dv.setUint32(at, this.bufferSize() - 12); at += 4;
        dv.setUint8(at, 'I'.charCodeAt(0)); at++;
        dv.setUint8(at, 'D'.charCodeAt(0)); at++;
        dv.setUint8(at, 'A'.charCodeAt(0)); at++;
        dv.setUint8(at, 'T'.charCodeAt(0)); at++;

        /* zlib header */
        dv.setUint8(at, 0x78); at++;
        dv.setUint8(at, 0x01); at++;

        /* Deflate header: uncompressed, final bit */
        dv.setUint8(at, 0x80); at++;
        dv.setUint16(at, this.data.byteLength + this.height); at += 2;
        dv.setUint16(at, ~(this.data.byteLength + this.height) & 0xffff); at += 2;
        const u8 = new Uint8Array(this.data);
        let i = 0;
        for (let y = 0; y < this.height; y++)
        {
            /* Filter type 0 — uncompressed */
            dv.setUint8(at, 0); at++;
            zsum.update(0);
            for (let x = 0; x < this.width && i < this.data.byteLength; x++)
            {
                zsum.update(u8[i]!);
                dv.setUint8(at, u8[i++]!); at++;
                zsum.update(u8[i]!);
                dv.setUint8(at, u8[i++]!); at++;
                zsum.update(u8[i]!);
                dv.setUint8(at, u8[i++]!); at++;
                zsum.update(u8[i]!);
                dv.setUint8(at, u8[i++]!); at++;
            }
        }

        /* zlib checksum (Adler-32, big-endian) */
        dv.setUint16(at, zsum.s2); at += 2;
        dv.setUint16(at, zsum.s1); at += 2;

        /* FIXME - something is not quite right with the zlib code;
                   you get an error from libpng if you open the image in
                   gimp.  But it works, so it's good enough for now... */

        dv.setUint32(at, crc32(a, orig + 4, this.bufferSize() - 8)); at += 4;
        return at;
    }
}


/** PNG IEND chunk — image trailer (no data). */
class PngIEND
{
    bufferSize(): number
    {
        return 12;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const orig = at;
        const dv = new DataView(a);
        dv.setUint32(at, this.bufferSize() - 12); at += 4;
        dv.setUint8(at, 'I'.charCodeAt(0)); at++;
        dv.setUint8(at, 'E'.charCodeAt(0)); at++;
        dv.setUint8(at, 'N'.charCodeAt(0)); at++;
        dv.setUint8(at, 'D'.charCodeAt(0)); at++;
        dv.setUint32(at, crc32(a, orig + 4, this.bufferSize() - 8)); at += 4;
        return at;
    }
}


/*----------------------------------------------------------------------------
**  Public API
**--------------------------------------------------------------------------*/

/**
 * Create a percent-encoded PNG string from raw RGBA pixel data.
 *
 * Returns a string suitable for use as a CSS `url()` value when
 * prepended with `"data:image/png,"`.  The PNG uses 8-bit RGBA
 * color type with uncompressed (stored) deflate blocks.
 *
 * @param width  - Image width in pixels
 * @param height - Image height in pixels
 * @param bytes  - Raw RGBA pixel data (4 bytes per pixel, row-major)
 * @returns Percent-encoded PNG data string including the PNG signature
 */
function createRgbaPng(width: number, height: number, bytes: ArrayBuffer): string
{
    const ihdr = new PngIHDR(width, height);
    const idat = new PngIDAT(width, height, bytes);
    const iend = new PngIEND();

    const mb = new ArrayBuffer(ihdr.bufferSize() + idat.bufferSize() + iend.bufferSize());
    let at = ihdr.toBuffer(mb);
    at = idat.toBuffer(mb, at);
    at = iend.toBuffer(mb, at);

    const u8 = new Uint8Array(mb);
    let str = "";
    for (let i = 0; i < at; i++)
    {
        str += "%";
        if (u8[i]! < 16)
            str += "0";
        str += u8[i]!.toString(16);
    }

    return "%89PNG%0D%0A%1A%0A" + str;
}

export {
    createRgbaPng,
};
