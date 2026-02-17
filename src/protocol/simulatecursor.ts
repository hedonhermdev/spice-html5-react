/*
   Copyright (C) 2013 by Jeremy P. White <jwhite@codeweavers.com>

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
**  simulatecursor.ts
**      Fallback cursor simulation for browsers that do not support
**      data URI cursors (originally for IE10).  Provides:
**        - A pre-loaded cursor cache keyed by SHA-1 hash
**        - A positioned <img> element that tracks mouse movement
**        - ICO binary header construction for .cur file generation
**
**  Converted from simulatecursor.js to TypeScript with full type safety.
**--------------------------------------------------------------------------*/

import type { SpiceCursorHeader } from './spicetype';

// ---------------------------------------------------------------------------
// SHA-1 — minimal inline implementation (replaces thirdparty/sha1.js)
//
// Only used for cursor deduplication hashing; not security-critical.
// ---------------------------------------------------------------------------

function sha1(input: string): string
{
    const encoder = new TextEncoder();
    const data = encoder.encode(input);

    let h0 = 0x67452301;
    let h1 = 0xEFCDAB89;
    let h2 = 0x98BADCFE;
    let h3 = 0x10325476;
    let h4 = 0xC3D2E1F0;

    const ml = data.length * 8;
    // Pre-processing: pad message to 512-bit blocks
    const padLen = 64 - ((data.length + 9) % 64);
    const totalLen = data.length + 1 + (padLen === 64 ? 0 : padLen) + 8;
    const buf = new ArrayBuffer(totalLen);
    const u8 = new Uint8Array(buf);
    u8.set(data);
    u8[data.length] = 0x80;
    // Length in bits as big-endian 64-bit (we only use low 32 bits for strings < 512MB)
    const dv = new DataView(buf);
    dv.setUint32(totalLen - 4, ml, false);

    const w = new Int32Array(80);

    for (let offset = 0; offset < totalLen; offset += 64)
    {
        for (let i = 0; i < 16; i++)
        {
            w[i] = dv.getInt32(offset + i * 4, false);
        }
        for (let i = 16; i < 80; i++)
        {
            const x = (w[i - 3]! ^ w[i - 8]! ^ w[i - 14]! ^ w[i - 16]!) | 0;
            w[i] = (x << 1) | (x >>> 31);
        }

        let a = h0;
        let b = h1;
        let c = h2;
        let d = h3;
        let e = h4;

        for (let i = 0; i < 80; i++)
        {
            let f: number;
            let k: number;
            if (i < 20)
            {
                f = (b & c) | ((~b) & d);
                k = 0x5A827999;
            }
            else if (i < 40)
            {
                f = b ^ c ^ d;
                k = 0x6ED9EBA1;
            }
            else if (i < 60)
            {
                f = (b & c) | (b & d) | (c & d);
                k = 0x8F1BBCDC;
            }
            else
            {
                f = b ^ c ^ d;
                k = 0xCA62C1D6;
            }

            const temp = (((a << 5) | (a >>> 27)) + f + e + k + w[i]!) | 0;
            e = d;
            d = c;
            c = ((b << 5) | (b >>> 27)) >>> 0;
            // Rotate left 30
            c = ((b << 30) | (b >>> 2)) >>> 0;
            b = a;
            a = temp;
        }

        h0 = (h0 + a) | 0;
        h1 = (h1 + b) | 0;
        h2 = (h2 + c) | 0;
        h3 = (h3 + d) | 0;
        h4 = (h4 + e) | 0;
    }

    function hex8(v: number): string
    {
        return (v >>> 0).toString(16).padStart(8, '0');
    }

    return hex8(h0) + hex8(h1) + hex8(h2) + hex8(h3) + hex8(h4);
}

// ---------------------------------------------------------------------------
// Cursor info passed from the cursor channel
// ---------------------------------------------------------------------------

export interface CursorData
{
    header: SpiceCursorHeader;
    data: ArrayBuffer;
}

// ---------------------------------------------------------------------------
// ICO/CUR binary header helpers
// ---------------------------------------------------------------------------

/** ICONDIR header — 6 bytes: reserved(2), type(2)=2 for .cur, count(2)=1 */
function icondirToBuffer(a: ArrayBuffer, at: number): number
{
    const dv = new DataView(a);
    dv.setUint16(at, 0, true); at += 2;  // reserved
    dv.setUint16(at, 2, true); at += 2;  // type = 2 (cursor)
    dv.setUint16(at, 1, true); at += 2;  // count = 1
    return at;
}

const ICONDIR_SIZE = 6;

/** ICONDIRENTRY — 16 bytes: width, height, colors, reserved, hotX, hotY, size, offset */
function icondirEntryToBuffer(
    a: ArrayBuffer,
    at: number,
    width: number,
    height: number,
    bytes: number,
    hotX: number,
    hotY: number
): number
{
    const dv = new DataView(a);
    dv.setUint8(at, width); at++;
    dv.setUint8(at, height); at++;
    dv.setUint8(at, 0); at++;       // color palette count, unused
    dv.setUint8(at, 0); at++;       // reserved
    dv.setUint16(at, hotX, true); at += 2;
    dv.setUint16(at, hotY, true); at += 2;
    dv.setUint32(at, bytes, true); at += 4;
    dv.setUint32(at, at + 4, true); at += 4;  // offset to image data
    return at;
}

const ICONDIRENTRY_SIZE = 16;

/**
 * Create a percent-encoded ICO/CUR directory header string.
 *
 * This is prepended to the PNG data to form a complete .cur file that can
 * be used with CSS `url()` on browsers that support it.
 */
function createIcondir(
    width: number,
    height: number,
    bytes: number,
    hotX: number,
    hotY: number
): string
{
    const totalSize = ICONDIR_SIZE + ICONDIRENTRY_SIZE;
    const mb = new ArrayBuffer(totalSize);
    let at = icondirToBuffer(mb, 0);
    at = icondirEntryToBuffer(mb, at, width, height, bytes, hotX, hotY);

    const u8 = new Uint8Array(mb);
    let str = "";
    for (let i = 0; i < at; i++)
    {
        str += "%";
        if (u8[i]! < 16)
            str += "0";
        str += u8[i]!.toString(16);
    }
    return str;
}

// ---------------------------------------------------------------------------
// Simulated cursor image element
// ---------------------------------------------------------------------------

interface SimulatedCursorElement extends HTMLImageElement
{
    spiceScreen: HTMLElement;
    spiceHotX: number;
    spiceHotY: number;
}

function asSimulatedCursor(img: HTMLImageElement, screen: HTMLElement): SimulatedCursorElement
{
    const el = img as SimulatedCursorElement;
    el.spiceScreen = screen;
    el.spiceHotX = 0;
    el.spiceHotY = 0;
    return el;
}

// ---------------------------------------------------------------------------
// SpiceSimulateCursor — static utility for cursor fallback
// ---------------------------------------------------------------------------

/** Pre-loaded cursor cache: SHA-1 hash -> .cur file URL */
const cursorCache: Record<string, string> = {};

/** Set of unknown cursor hashes we've already warned about */
const unknownCursors: Record<string, string> = {};

let warned = false;

/**
 * Register a pre-loaded cursor file for a given hash.
 *
 * @param hash  - SHA-1 hash of the cursor's PNG + hotspot
 * @param value - URL to a pre-built .cur file
 */
function addCursor(hash: string, value: string): void
{
    cursorCache[hash] = value;
}

/**
 * Record an unknown cursor and log instructions for creating a static
 * .cur file to avoid simulation on future loads.
 */
function unknownCursor(hash: string, curdata: string): void
{
    if (!warned)
    {
        warned = true;
        if (typeof window !== 'undefined' && typeof window.alert === 'function')
        {
            window.alert(
                "This browser does not support dynamic cursors. " +
                "This page will now simulate cursors with images, " +
                "which will be imperfect. We recommend using Chrome or Firefox instead. " +
                "\n\nIf you need to use this browser, you can create a static cursor " +
                "file for each cursor your application uses. " +
                "View the console log for more information on creating static cursors for your environment."
            );
        }
    }

    if (!unknownCursors[hash])
    {
        unknownCursors[hash] = curdata;
        console.log(
            'Unknown cursor. Simulation required. To avoid simulation for this cursor, ' +
            'create and include a custom javascript file, and add the following line:'
        );
        console.log(
            'SpiceSimulateCursor.addCursor("' + hash + '", "<your filename here>.cur");'
        );
        console.log(
            'And then run following command, redirecting output into <your filename here>.cur:'
        );
        console.log(
            'php -r "echo urldecode(\'' + curdata + '\');"'
        );
    }
}

/**
 * Duplicate a mouse event and dispatch it on the target element.
 *
 * The simulated cursor image sits on top of the screen element, so we
 * need to forward mouse events through to the underlying screen.
 */
function duplicateMouseEvent(e: MouseEvent, target: HTMLElement): boolean
{
    const evt = new MouseEvent(e.type, {
        bubbles: true,
        cancelable: true,
        view: e.view,
        detail: e.detail,
        screenX: e.screenX,
        screenY: e.screenY,
        clientX: e.clientX,
        clientY: e.clientY,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        metaKey: e.metaKey,
        button: e.button,
        relatedTarget: e.relatedTarget,
    });
    return target.dispatchEvent(evt);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Owning cursor channel state needed for simulation */
export interface CursorOwner
{
    parent: { screenId: string | undefined } | undefined;
    simulatedCursor: SimulatedCursorElement | undefined;
    simulatedCursorHandler: ((e: MouseEvent) => void) | undefined;
}

/**
 * Attempt to simulate the cursor when CSS data URI cursors are not
 * supported.  First tries preloaded cursors from the cache; if that
 * also fails, creates a positioned `<img>` element that tracks the
 * mouse to visually represent the cursor.
 *
 * @param owner    - The cursor channel connection (stores simulated cursor state)
 * @param cursor   - Cursor data with header and pixel data
 * @param screen   - The screen HTML element
 * @param pngstr   - Percent-encoded PNG string (from createRgbaPng)
 */
function simulateCursor(
    owner: CursorOwner,
    cursor: CursorData,
    screen: HTMLElement,
    pngstr: string
): void
{
    if (typeof document === 'undefined')
        return;

    const cursorSha = sha1(
        pngstr + ' ' + cursor.header.hotSpotX + ' ' + cursor.header.hotSpotY
    );

    // Try pre-loaded cursor cache
    const cached = cursorCache[cursorSha];
    if (cached !== undefined)
    {
        const curstr = 'url(' + cached + '), default';
        screen.style.cursor = curstr;
    }

    if (typeof window !== 'undefined' && window.getComputedStyle(screen, null).cursor === 'auto')
    {
        unknownCursor(
            cursorSha,
            createIcondir(
                cursor.header.width,
                cursor.header.height,
                cursor.data.byteLength,
                cursor.header.hotSpotX,
                cursor.header.hotSpotY
            ) + pngstr
        );

        screen.style.cursor = 'none';

        if (!owner.simulatedCursor)
        {
            const img = asSimulatedCursor(document.createElement('img'), screen);

            img.style.position = 'absolute';
            img.style.display = 'none';
            img.style.overflow = 'hidden';

            img.spiceScreen = screen;

            const handler = (e: MouseEvent): void =>
            {
                duplicateMouseEvent(e, screen);
            };
            img.addEventListener('mousemove', handler);
            owner.simulatedCursorHandler = handler;

            screen.appendChild(img);
            owner.simulatedCursor = img;
        }

        owner.simulatedCursor.src = 'data:image/png,' + pngstr;

        owner.simulatedCursor.spiceHotX = cursor.header.hotSpotX;
        owner.simulatedCursor.spiceHotY = cursor.header.hotSpotY;

        owner.simulatedCursor.style.pointerEvents = 'none';
    }
    else
    {
        if (owner.simulatedCursor)
        {
            owner.simulatedCursor.spiceScreen.removeChild(owner.simulatedCursor);
            owner.simulatedCursor = undefined;
        }
    }
}

/**
 * Clean up a simulated cursor element if one exists.
 */
function cleanupSimulatedCursor(owner: CursorOwner): void
{
    if (owner.simulatedCursor)
    {
        if (owner.simulatedCursorHandler)
        {
            owner.simulatedCursor.removeEventListener('mousemove', owner.simulatedCursorHandler);
            owner.simulatedCursorHandler = undefined;
        }
        if (owner.simulatedCursor.parentNode)
        {
            owner.simulatedCursor.parentNode.removeChild(owner.simulatedCursor);
        }
        owner.simulatedCursor = undefined;
    }
}

export const SpiceSimulateCursor = {
    addCursor,
    simulateCursor,
    cleanupSimulatedCursor,
};
