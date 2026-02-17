/*
   Copyright (C) 2014 by Jeremy P. White <jwhite@codeweavers.com>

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
**  resize.ts
**      Window resize logic for dynamic screen resizing via VD agent.
**
**  Provides debounced resize handling that:
**    - Computes available width/height from the container element
**    - Rounds dimensions to multiples of 8 (Xorg requirement)
**    - Sends monitor configuration via the main channel's resizeWindow()
**
**  The original resize.js used a global `window.spice_connection` and
**  direct DOM queries.  This TypeScript version accepts explicit
**  connection and element references, and supports both manual
**  resize handling and ResizeObserver-based monitoring.
**
**  Converted from resize.js to TypeScript with full type safety.
**--------------------------------------------------------------------------*/

// ---------------------------------------------------------------------------
// Interface for the connection object that supports resize
// ---------------------------------------------------------------------------

/**
 * Minimal interface for a connection that supports window resize.
 * Avoids importing SpiceMainConn directly to prevent circular deps.
 */
export interface ResizableConnection
{
    /** Screen element ID */
    screenId: string | undefined;
    /** Message element ID */
    messageId: string | undefined;
    /** Send a resize request to the guest */
    resizeWindow(flags: number, width: number, height: number, depth: number, x: number, y: number): void;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Debounce delay in ms before sending resize to the server. */
const RESIZE_DEBOUNCE_MS = 200;

/** Xorg requires dimensions be multiples of 8. */
const DIMENSION_ALIGNMENT = 8;

/** Bottom margin in pixels. */
const BOTTOM_MARGIN = 20;

// ---------------------------------------------------------------------------
// Resize helper — computes dimensions and sends resize request
// ---------------------------------------------------------------------------

/**
 * Compute the available screen dimensions and send a resize request.
 *
 * Width is taken from the screen element's clientWidth.
 * Height is computed from the window inner height, minus the message
 * area and a bottom margin, then rounded down to a multiple of 8.
 *
 * @param connection - The SPICE main connection
 */
export function resizeHelper(connection: ResizableConnection): void
{
    if (typeof document === 'undefined' || typeof window === 'undefined')
    {
        return;
    }

    if (!connection.screenId)
    {
        return;
    }

    const screenEl = document.getElementById(connection.screenId);
    if (!screenEl)
    {
        return;
    }

    let w = screenEl.clientWidth;
    let h = window.innerHeight - BOTTOM_MARGIN;

    // Adjust for the message/debug console area
    if (connection.messageId)
    {
        const m = document.getElementById(connection.messageId);
        if (m !== null)
        {
            if (window.getComputedStyle(m).getPropertyValue("display") === 'none')
            {
                // Console is hidden; subtract its CSS height
                const mh = parseInt(
                    window.getComputedStyle(m).getPropertyValue("height"),
                    10
                );
                if (!isNaN(mh))
                {
                    h = h - mh;
                }
            }
            else
            {
                // Console is visible; subtract its actual height
                h = h - m.offsetHeight - m.clientHeight;
            }
        }
    }

    // Xorg requires dimensions be a multiple of 8; round down
    if (h % DIMENSION_ALIGNMENT > 0)
    {
        h -= (h % DIMENSION_ALIGNMENT);
    }

    if (w % DIMENSION_ALIGNMENT > 0)
    {
        w -= (w % DIMENSION_ALIGNMENT);
    }

    connection.resizeWindow(0, w, h, 32, 0, 0);
}

// ---------------------------------------------------------------------------
// Debounced resize handler
// ---------------------------------------------------------------------------

/**
 * Manages debounced resize events for a SPICE connection.
 *
 * Call `handleResize()` on each resize event; it debounces to avoid
 * flooding the server with resize requests.  Call `cleanup()` to
 * cancel any pending timer.
 */
export class SpiceResizeHandler
{
    private connection: ResizableConnection;
    private resizeTimer: ReturnType<typeof setTimeout> | undefined = undefined;
    private debounceMs: number;

    /**
     * @param connection - The SPICE main connection
     * @param debounceMs - Debounce delay in ms (default 200)
     */
    constructor(connection: ResizableConnection, debounceMs: number = RESIZE_DEBOUNCE_MS)
    {
        this.connection = connection;
        this.debounceMs = debounceMs;
    }

    /**
     * Handle a resize event.  Debounces: cancels any pending timer
     * and starts a new one.
     */
    handleResize = (): void =>
    {
        if (this.resizeTimer !== undefined)
        {
            clearTimeout(this.resizeTimer);
            this.resizeTimer = undefined;
        }

        this.resizeTimer = setTimeout(() =>
        {
            resizeHelper(this.connection);
            this.resizeTimer = undefined;
        }, this.debounceMs);
    };

    /**
     * Cancel any pending resize timer.
     */
    cleanup(): void
    {
        if (this.resizeTimer !== undefined)
        {
            clearTimeout(this.resizeTimer);
            this.resizeTimer = undefined;
        }
    }
}

// ---------------------------------------------------------------------------
// ResizeObserver-based container monitoring
// ---------------------------------------------------------------------------

/**
 * Monitor a container element for size changes using ResizeObserver.
 *
 * Returns a cleanup function that disconnects the observer.
 * Falls back gracefully if ResizeObserver is unavailable (SSR or old browsers).
 *
 * @param container  - The element to observe
 * @param connection - The SPICE main connection
 * @param debounceMs - Debounce delay in ms (default 200)
 * @returns A cleanup function, or undefined if ResizeObserver is unavailable
 */
export function observeContainerResize(
    container: HTMLElement,
    connection: ResizableConnection,
    debounceMs: number = RESIZE_DEBOUNCE_MS
): (() => void) | undefined
{
    if (typeof ResizeObserver === 'undefined')
    {
        return undefined;
    }

    const handler = new SpiceResizeHandler(connection, debounceMs);

    const observer = new ResizeObserver((): void =>
    {
        handler.handleResize();
    });

    observer.observe(container);

    return (): void =>
    {
        observer.disconnect();
        handler.cleanup();
    };
}
