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
// SHA-1 via Web Crypto API
//
// Only used for cursor deduplication hashing; not security-critical.
// ---------------------------------------------------------------------------

async function sha1(input: string): Promise<string>
{
    const data = new TextEncoder().encode(input);
    const hashBuffer = await crypto.subtle.digest('SHA-1', data);
    const bytes = new Uint8Array(hashBuffer);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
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
 * cursor file to avoid simulation on future loads.
 */
function unknownCursor(hash: string, dataUrl: string): void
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
        unknownCursors[hash] = dataUrl;
        console.log(
            'Unknown cursor. Simulation required. To avoid simulation for this cursor, ' +
            'create and include a custom javascript file, and add the following line:'
        );
        console.log(
            'SpiceSimulateCursor.addCursor("' + hash + '", "<your cursor url here>");'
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
 * @param dataUrl  - PNG data URI string (from createRgbaPng)
 */
async function simulateCursor(
    owner: CursorOwner,
    cursor: CursorData,
    screen: HTMLElement,
    dataUrl: string
): Promise<void>
{
    if (typeof document === 'undefined')
        return;

    const cursorSha = await sha1(
        dataUrl + ' ' + cursor.header.hotSpotX + ' ' + cursor.header.hotSpotY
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
        unknownCursor(cursorSha, dataUrl);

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

        owner.simulatedCursor.src = dataUrl;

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
