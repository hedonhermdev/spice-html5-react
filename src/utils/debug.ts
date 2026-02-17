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
**  debug.ts
**      Utility settings and functions for Spice.
**      Converted from utils.js.
**--------------------------------------------------------------------------*/

import { KeyNames } from './atKeynames';
import { codeToScancode } from './codeToScancode';

// ---------------------------------------------------------------------------
// Debug flags
// ---------------------------------------------------------------------------

/** Master debug verbosity level (0 = off, higher = more verbose) */
export let DEBUG = 0;

/** Audio playback debug flag (0 = off) */
export let PLAYBACK_DEBUG = 0;

/** Video stream debug flag (0 = off) */
export let STREAM_DEBUG = 0;

/** When true, render draw commands to debug canvases */
export let DUMP_DRAWS = false;

/** When true, dump canvas contents for debugging */
export let DUMP_CANVASES = false;

/** Set the master debug verbosity level */
export function setDebug(level: number): void
{
    DEBUG = level;
}

/** Set the playback debug flag */
export function setPlaybackDebug(level: number): void
{
    PLAYBACK_DEBUG = level;
}

/** Set the stream debug flag */
export function setStreamDebug(level: number): void
{
    STREAM_DEBUG = level;
}

/** Set the dump draws flag */
export function setDumpDraws(enabled: boolean): void
{
    DUMP_DRAWS = enabled;
}

/** Set the dump canvases flag */
export function setDumpCanvases(enabled: boolean): void
{
    DUMP_CANVASES = enabled;
}

// ---------------------------------------------------------------------------
// Blank image for GC assistance
// ---------------------------------------------------------------------------

/**
 * We use an Image temporarily, and the image/src does not get garbage
 * collected as quickly as we might like. This blank image helps with that.
 */
export const EMPTY_GIF_IMAGE: string =
    "data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";

// ---------------------------------------------------------------------------
// ArrayBuffer utilities
// ---------------------------------------------------------------------------

/**
 * Combine two ArrayBuffers into a new one.
 * FIXME - this can't be optimal. See wire.ts about eliminating the need.
 */
export function combineArrayBuffers(a1: ArrayBuffer, a2: ArrayBuffer): ArrayBuffer
{
    const in1 = new Uint8Array(a1);
    const in2 = new Uint8Array(a2);
    const ret = new ArrayBuffer(a1.byteLength + a2.byteLength);
    const out = new Uint8Array(ret);
    out.set(in1, 0);
    out.set(in2, in1.length);
    return ret;
}

/**
 * Hex dump an ArrayBuffer to the console for debugging.
 * Collapses repeated all-zero lines with a "." indicator.
 */
export function hexdumpBuffer(a: ArrayBuffer): void
{
    const mg = new Uint8Array(a);
    let hex = "";
    let str = "";
    let lastZeros = 0;

    for (let i = 0; i < mg.length; i++)
    {
        const byte = mg[i]!;
        const h = byte.toString(16);
        if (h.length === 1)
        {
            hex += "0";
        }
        hex += h + " ";

        if (byte === 10 || byte === 13 || byte === 8)
        {
            str += ".";
        }
        else
        {
            str += String.fromCharCode(byte);
        }

        if ((i % 16 === 15) || (i === (mg.length - 1)))
        {
            let padIdx = i;
            while (padIdx % 16 !== 15)
            {
                hex += "   ";
                padIdx++;
            }

            if (lastZeros === 0)
            {
                console.log(hex + " | " + str);
            }

            if (hex === "00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 ")
            {
                if (lastZeros === 1)
                {
                    console.log(".");
                    lastZeros++;
                }
                else if (lastZeros === 0)
                {
                    lastZeros++;
                }
            }
            else
            {
                lastZeros = 0;
            }

            hex = "";
            str = "";
        }
    }
}

/**
 * Convert an ArrayBuffer to a string (treating contents as UTF-16 code units).
 */
export function arraybufferToStr(buf: ArrayBuffer): string
{
    const arr = new Uint16Array(buf);
    let result = "";
    for (let i = 0; i < arr.length; i++)
    {
        result += String.fromCharCode(arr[i]!);
    }
    return result;
}

// ---------------------------------------------------------------------------
// Scancode mapping
// ---------------------------------------------------------------------------

/*
 * Converting browser keycodes to AT scancodes is very hard.
 *  Spice transmits keys using the original AT scan codes, often
 *   described as 'Scan Code Set 1'.
 *  There is a confusion of other scan codes; Xorg synthesizes its
 *   own in the same atKeynames.c file that has the XT codes.
 *  Scan code set 2 and 3 are more common, and use different values.
 * Further, there is no formal specification for keycodes
 *  returned by browsers, so we have done our mapping largely with
 *  empirical testing.
 * There has been little rigorous testing with International keyboards,
 *  and this would be an easy area for non English speakers to contribute.
 */

/** Common keyCode-to-scancode mapping (works in most browsers) */
const commonScanmap: Record<number, number> = {
    /* Digits */
    ['1'.charCodeAt(0)]:  KeyNames.KEY_1,
    ['2'.charCodeAt(0)]:  KeyNames.KEY_2,
    ['3'.charCodeAt(0)]:  KeyNames.KEY_3,
    ['4'.charCodeAt(0)]:  KeyNames.KEY_4,
    ['5'.charCodeAt(0)]:  KeyNames.KEY_5,
    ['6'.charCodeAt(0)]:  KeyNames.KEY_6,
    ['7'.charCodeAt(0)]:  KeyNames.KEY_7,
    ['8'.charCodeAt(0)]:  KeyNames.KEY_8,
    ['9'.charCodeAt(0)]:  KeyNames.KEY_9,
    ['0'.charCodeAt(0)]:  KeyNames.KEY_0,

    /* Lock keys and numpad */
    145:                  KeyNames.KEY_ScrollLock,
    103:                  KeyNames.KEY_KP_7,
    104:                  KeyNames.KEY_KP_8,
    105:                  KeyNames.KEY_KP_9,
    100:                  KeyNames.KEY_KP_4,
    101:                  KeyNames.KEY_KP_5,
    102:                  KeyNames.KEY_KP_6,
    107:                  KeyNames.KEY_KP_Plus,
    97:                   KeyNames.KEY_KP_1,
    98:                   KeyNames.KEY_KP_2,
    99:                   KeyNames.KEY_KP_3,
    96:                   KeyNames.KEY_KP_0,
    109:                  KeyNames.KEY_Minus,
    110:                  KeyNames.KEY_KP_Decimal,

    /* Punctuation */
    191:                  KeyNames.KEY_Slash,
    190:                  KeyNames.KEY_Period,
    188:                  KeyNames.KEY_Comma,
    220:                  KeyNames.KEY_BSlash,
    192:                  KeyNames.KEY_Tilde,
    222:                  KeyNames.KEY_Quote,
    219:                  KeyNames.KEY_LBrace,
    221:                  KeyNames.KEY_RBrace,

    /* Letters */
    ['Q'.charCodeAt(0)]:  KeyNames.KEY_Q,
    ['W'.charCodeAt(0)]:  KeyNames.KEY_W,
    ['E'.charCodeAt(0)]:  KeyNames.KEY_E,
    ['R'.charCodeAt(0)]:  KeyNames.KEY_R,
    ['T'.charCodeAt(0)]:  KeyNames.KEY_T,
    ['Y'.charCodeAt(0)]:  KeyNames.KEY_Y,
    ['U'.charCodeAt(0)]:  KeyNames.KEY_U,
    ['I'.charCodeAt(0)]:  KeyNames.KEY_I,
    ['O'.charCodeAt(0)]:  KeyNames.KEY_O,
    ['P'.charCodeAt(0)]:  KeyNames.KEY_P,
    ['A'.charCodeAt(0)]:  KeyNames.KEY_A,
    ['S'.charCodeAt(0)]:  KeyNames.KEY_S,
    ['D'.charCodeAt(0)]:  KeyNames.KEY_D,
    ['F'.charCodeAt(0)]:  KeyNames.KEY_F,
    ['G'.charCodeAt(0)]:  KeyNames.KEY_G,
    ['H'.charCodeAt(0)]:  KeyNames.KEY_H,
    ['J'.charCodeAt(0)]:  KeyNames.KEY_J,
    ['K'.charCodeAt(0)]:  KeyNames.KEY_K,
    ['L'.charCodeAt(0)]:  KeyNames.KEY_L,
    ['Z'.charCodeAt(0)]:  KeyNames.KEY_Z,
    ['X'.charCodeAt(0)]:  KeyNames.KEY_X,
    ['C'.charCodeAt(0)]:  KeyNames.KEY_C,
    ['V'.charCodeAt(0)]:  KeyNames.KEY_V,
    ['B'.charCodeAt(0)]:  KeyNames.KEY_B,
    ['N'.charCodeAt(0)]:  KeyNames.KEY_N,
    ['M'.charCodeAt(0)]:  KeyNames.KEY_M,
    [' '.charCodeAt(0)]:  KeyNames.KEY_Space,

    /* Special keys */
    13:                   KeyNames.KEY_Enter,
    27:                   KeyNames.KEY_Escape,
    8:                    KeyNames.KEY_BackSpace,
    9:                    KeyNames.KEY_Tab,
    16:                   KeyNames.KEY_ShiftL,
    17:                   KeyNames.KEY_LCtrl,
    18:                   KeyNames.KEY_Alt,
    20:                   KeyNames.KEY_CapsLock,
    44:                   KeyNames.KEY_SysReqest,
    144:                  KeyNames.KEY_NumLock,

    /* Function keys */
    112:                  KeyNames.KEY_F1,
    113:                  KeyNames.KEY_F2,
    114:                  KeyNames.KEY_F3,
    115:                  KeyNames.KEY_F4,
    116:                  KeyNames.KEY_F5,
    117:                  KeyNames.KEY_F6,
    118:                  KeyNames.KEY_F7,
    119:                  KeyNames.KEY_F8,
    120:                  KeyNames.KEY_F9,
    121:                  KeyNames.KEY_F10,
    122:                  KeyNames.KEY_F11,
    123:                  KeyNames.KEY_F12,

    /* TODO: Break and Print are complex scan codes. XSpice cheats and
       uses Xorg synthesized codes to simplify them. Fixing this will
       require XSpice to handle the scan codes correctly, and then
       fix spice-html5 to send the complex scan codes. */
    42:                   99,  // Print, XSpice only
    19:                   101, // Break, XSpice only

    /* Handle the so called 'GREY' keys, for the extended keys that
       were grey on the original AT keyboard. These are
       prefixed, as they were on the PS/2 controller, with an
       0xE0 byte to indicate that they are extended */
    111:                  0xE0 | (KeyNames.KEY_Slash << 8),        // KP_Divide
    106:                  0xE0 | (KeyNames.KEY_KP_Multiply << 8), // KP_Multiply
    36:                   0xE0 | (KeyNames.KEY_KP_7 << 8),        // Home
    38:                   0xE0 | (KeyNames.KEY_KP_8 << 8),        // Up
    33:                   0xE0 | (KeyNames.KEY_KP_9 << 8),        // PgUp
    37:                   0xE0 | (KeyNames.KEY_KP_4 << 8),        // Left
    39:                   0xE0 | (KeyNames.KEY_KP_6 << 8),        // Right
    35:                   0xE0 | (KeyNames.KEY_KP_1 << 8),        // End
    40:                   0xE0 | (KeyNames.KEY_KP_2 << 8),        // Down
    34:                   0xE0 | (KeyNames.KEY_KP_3 << 8),        // PgDown
    45:                   0xE0 | (KeyNames.KEY_KP_0 << 8),        // Insert
    46:                   0xE0 | (KeyNames.KEY_KP_Decimal << 8),  // Delete
    91:                   0xE0 | (0x5B << 8),                     // LMeta
    92:                   0xE0 | (0x5C << 8),                     // RMeta
    93:                   0xE0 | (0x5D << 8),                     // Menu
};

/** Firefox/Mozilla-specific keyCode overrides */
const firefoxScanmap: Record<number, number> = {
    173:                  KeyNames.KEY_Minus,
    61:                   KeyNames.KEY_Equal,
    59:                   KeyNames.KEY_SemiColon,
};

/** DOM3-specific keyCode overrides (Chrome, Edge, etc.) */
const domScanmap: Record<number, number> = {
    189:                  KeyNames.KEY_Minus,
    187:                  KeyNames.KEY_Equal,
    186:                  KeyNames.KEY_SemiColon,
};

/**
 * Look up the AT scancode for a given browser keyCode and DOM code string.
 * Prefers the DOM `code` property (KeyboardEvent.code) when available,
 * falling back to the legacy `keyCode` property with browser-specific maps.
 *
 * @param keyCode - The legacy `KeyboardEvent.keyCode` value
 * @param code - The DOM `KeyboardEvent.code` string (e.g. "KeyA", "ArrowUp")
 * @returns The AT scancode, or undefined if no mapping exists
 */
export function getScancode(keyCode: number, code: string): number | undefined
{
    const codeResult = codeToScancode[code];
    if (codeResult !== undefined)
    {
        return codeResult;
    }

    const commonResult = commonScanmap[keyCode];
    if (commonResult !== undefined)
    {
        return commonResult;
    }

    /* Fall back to browser-specific maps */
    if (typeof navigator !== "undefined" && navigator.userAgent.indexOf("Firefox") !== -1)
    {
        return firefoxScanmap[keyCode];
    }
    else
    {
        return domScanmap[keyCode];
    }
}

/**
 * Convert a browser keyCode/code to an AT make (press) scancode.
 * Logs an alert if no mapping is found.
 *
 * @param keyCode - The legacy `KeyboardEvent.keyCode` value
 * @param code - The DOM `KeyboardEvent.code` string
 * @returns The AT make scancode, or 0 if unmapped
 */
export function keycodeToStartScan(keyCode: number, code: string): number
{
    const scancode = getScancode(keyCode, code);
    if (scancode === undefined)
    {
        if (typeof alert !== "undefined")
        {
            alert('no map for ' + keyCode);
        }
        return 0;
    }
    return scancode;
}

/**
 * Convert a browser keyCode/code to an AT break (release) scancode.
 * The break code has bit 7 set (single-byte) or bit 15 set (extended).
 *
 * @param keyCode - The legacy `KeyboardEvent.keyCode` value
 * @param code - The DOM `KeyboardEvent.code` string
 * @returns The AT break scancode, or 0 if unmapped
 */
export function keycodeToEndScan(keyCode: number, code: string): number
{
    const scancode = getScancode(keyCode, code);
    if (scancode === undefined)
    {
        return 0;
    }

    if (scancode < 0x100)
    {
        return scancode | 0x80;
    }
    else
    {
        return scancode | 0x8000;
    }
}

// ---------------------------------------------------------------------------
// Media debug utilities
// ---------------------------------------------------------------------------

/**
 * Dump the state of an HTMLMediaElement for debugging.
 */
export function dumpMediaElement(m: HTMLMediaElement): string
{
    return "[networkState " + m.networkState +
           "|readyState " + m.readyState +
           "|error " + m.error +
           "|seeking " + m.seeking +
           "|duration " + m.duration +
           "|paused " + m.paused +
           "|ended " + m.ended +
           "|buffered " + dumpTimeRange(m.buffered) +
           "]";
}

/**
 * Dump the state of a MediaSource for debugging.
 */
export function dumpMediaSource(ms: MediaSource): string
{
    return "[duration " + ms.duration +
           "|readyState " + ms.readyState + "]";
}

/**
 * Dump the state of a SourceBuffer for debugging.
 */
export function dumpSourceBuffer(sb: SourceBuffer): string
{
    return "[appendWindowStart " + sb.appendWindowStart +
           "|appendWindowEnd " + sb.appendWindowEnd +
           "|buffered " + dumpTimeRange(sb.buffered) +
           "|timestampOffset " + sb.timestampOffset +
           "|updating " + sb.updating +
           "]";
}

/**
 * Dump a TimeRanges object for debugging.
 */
export function dumpTimeRange(tr: TimeRanges | null): string
{
    if (tr)
    {
        const len = tr.length;
        let ret = "{len " + len;
        if (len > 0)
        {
            ret += "; start " + tr.start(0) + "; end " + tr.end(len - 1);
        }
        ret += "}";
        return ret;
    }
    else
    {
        return "N/A";
    }
}
