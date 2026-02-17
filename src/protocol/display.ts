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
**  display.ts
**      TypeScript implementation of the SPICE display channel.
**      Converted from display.js using ES6 class syntax.
**
**      US-017: Connection and surface management — surface create/destroy,
**              image cache, multiple surface support, event hooking.
**      US-018: Draw operations and image decompression (future).
**      US-019: VP8 and MJPEG video streaming (future).
**--------------------------------------------------------------------------*/

import {
    SpiceChannel,
    SpiceMsgDisplay,
    SpiceSurfaceFmt,
    SPICE_SURFACE_FLAGS_PRIMARY,
} from './enums';

import {
    SpiceMiniData,
    SpiceMsgSurfaceCreate,
    SpiceMsgSurfaceDestroy,
    SpiceMsgDisplayInvalList,
    SpiceMsgcDisplayStreamReport,
} from './spicemsg';

import { SpiceConn, SpiceConnOptions } from './spiceconn';
import { registerChannelFactory } from './main';
import { DEBUG, DUMP_CANVASES } from '../utils/debug';

// ---------------------------------------------------------------------------
// Canvas wrapper — typed extension of HTMLCanvasElement with context
// ---------------------------------------------------------------------------

/**
 * Internal canvas wrapper that holds a reference to the 2D context.
 * The original display.js attached `context` directly to the canvas
 * element; this interface makes that explicit in TypeScript.
 */
interface SpiceCanvas {
    canvas: HTMLCanvasElement;
    context: CanvasRenderingContext2D;
}

// ---------------------------------------------------------------------------
// Surface metadata
// ---------------------------------------------------------------------------

/**
 * Runtime surface state maintained by the display channel.
 * One entry exists per active surface (primary or off-screen).
 */
export interface SurfaceEntry {
    /** Surface ID from the SPICE protocol. */
    surfaceId: number;
    /** Width in pixels. */
    width: number;
    /** Height in pixels. */
    height: number;
    /** Pixel format (SpiceSurfaceFmt.*). */
    format: number;
    /** Surface flags (e.g. SPICE_SURFACE_FLAGS_PRIMARY). */
    flags: number;
    /** Canvas and its 2D context. */
    canvas: SpiceCanvas;
    /** Counter of draw operations (for debug canvas naming). */
    drawCount: number;
}

// ---------------------------------------------------------------------------
// Image cache
// ---------------------------------------------------------------------------

/**
 * Image cache keyed by the 64-bit image descriptor ID (as bigint).
 * Values are ImageData objects that can be put directly onto a canvas
 * context.
 */
export type ImageCache = Record<string, ImageData>;

// ---------------------------------------------------------------------------
// Stream state (placeholder for US-019)
// ---------------------------------------------------------------------------

/**
 * Placeholder stream entry type for video streams.
 * Full implementation deferred to US-019.
 */
export interface StreamEntry {
    /** Stream ID from the SPICE protocol. */
    id: number;
    /** Surface associated with this stream. */
    surfaceId: number;
    /** Video codec type (SpiceVideoCodecType.*). */
    codecType: number;
    /** Stream dimensions. */
    streamWidth: number;
    streamHeight: number;
    /** Destination rectangle. */
    dest: { left: number; top: number; right: number; bottom: number };
    /** Clip region. */
    clip: { type: number } | undefined;
    /** MJPEG frames currently loading. */
    framesLoading: number;
    /** VP8 video element. */
    video: HTMLVideoElement | undefined;
    /** VP8 MediaSource. */
    media: MediaSource | undefined;
    /** VP8 SourceBuffer. */
    sourceBuffer: SourceBuffer | undefined;
    /** VP8 frame queue. */
    queue: Array<{ msgMmtime: number; mb: ArrayBuffer }>;
    /** VP8 start time. */
    startTime: number;
    /** VP8 cluster time. */
    clusterTime: number;
    /** VP8 append state. */
    appendOkay: boolean;
    /** VP8/MJPEG current frame. */
    currentFrame: { msgMmtime: number; mb?: ArrayBuffer } | undefined;
    /** Stream report (if active). */
    report: SpiceMsgcDisplayStreamReport | undefined;
    /** Max window size for report. */
    maxWindowSize: number;
    /** Timeout in ms for report. */
    timeoutMs: number;
}

// ---------------------------------------------------------------------------
// Callbacks for display events
// ---------------------------------------------------------------------------

/**
 * Callback fired when the primary surface is created or destroyed.
 */
export interface DisplaySurfaceCallback {
    (surfaceId: number, width: number, height: number, created: boolean): void;
}

// ---------------------------------------------------------------------------
// SpiceDisplayConn
// ---------------------------------------------------------------------------

/**
 * SPICE display channel.  Manages surface creation/destruction,
 * image caching, draw operations, and video streaming.
 *
 * US-017 scope: surface lifecycle, image cache, event hooking.
 * Draw operations (US-018) and streaming (US-019) are stubbed
 * with `knownUnimplemented()` until those stories are implemented.
 */
export class SpiceDisplayConn extends SpiceConn {
    // -- Surfaces --
    surfaces: Record<number, SurfaceEntry> = {};
    primarySurface: number | undefined;

    // -- Image cache --
    cache: ImageCache = {};

    // -- Streams (placeholder for US-019) --
    streams: Record<number, StreamEntry> = {};

    // -- Event listeners --
    private focusListener: (() => void) | undefined;

    // -- Display callbacks --
    onSurface: DisplaySurfaceCallback | undefined;

    constructor(options: SpiceConnOptions)
    {
        super(options);
    }

    // -----------------------------------------------------------------------
    // Channel message dispatcher
    // -----------------------------------------------------------------------

    protected override processChannelMessage(msg: SpiceMiniData): boolean
    {
        if (msg.type === SpiceMsgDisplay.MODE)
        {
            this.knownUnimplemented(msg.type, "Display Mode");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.MARK)
        {
            this.knownUnimplemented(msg.type, "Display Mark");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.RESET)
        {
            DEBUG > 2 && console.log("Display reset");
            const surface = this.surfaces[this.primarySurface!];
            if (surface)
            {
                surface.canvas.context.restore();
            }
            return true;
        }

        // -- Draw operations (US-018) --
        if (msg.type === SpiceMsgDisplay.DRAW_COPY)
        {
            this.knownUnimplemented(msg.type, "Display Draw Copy");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.DRAW_FILL)
        {
            this.knownUnimplemented(msg.type, "Display Draw Fill");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.DRAW_OPAQUE)
        {
            this.knownUnimplemented(msg.type, "Display Draw Opaque");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.DRAW_BLEND)
        {
            this.knownUnimplemented(msg.type, "Display Draw Blend");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.DRAW_BLACKNESS)
        {
            this.knownUnimplemented(msg.type, "Display Draw Blackness");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.DRAW_WHITENESS)
        {
            this.knownUnimplemented(msg.type, "Display Draw Whiteness");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.DRAW_INVERS)
        {
            this.knownUnimplemented(msg.type, "Display Draw Invers");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.DRAW_ROP3)
        {
            this.knownUnimplemented(msg.type, "Display Draw ROP3");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.DRAW_STROKE)
        {
            this.knownUnimplemented(msg.type, "Display Draw Stroke");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.DRAW_TRANSPARENT)
        {
            this.knownUnimplemented(msg.type, "Display Draw Transparent");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.DRAW_ALPHA_BLEND)
        {
            this.knownUnimplemented(msg.type, "Display Draw Alpha Blend");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.DRAW_COMPOSITE)
        {
            this.knownUnimplemented(msg.type, "Display Draw Composite");
            return true;
        }

        // -- Copy bits (US-018) --
        if (msg.type === SpiceMsgDisplay.COPY_BITS)
        {
            this.knownUnimplemented(msg.type, "Display Copy Bits");
            return true;
        }

        // -- Surface create/destroy (US-017) --
        if (msg.type === SpiceMsgDisplay.SURFACE_CREATE)
        {
            return this.handleSurfaceCreate(msg);
        }

        if (msg.type === SpiceMsgDisplay.SURFACE_DESTROY)
        {
            return this.handleSurfaceDestroy(msg);
        }

        // -- Streams (US-019) --
        if (msg.type === SpiceMsgDisplay.STREAM_CREATE)
        {
            this.knownUnimplemented(msg.type, "Display Stream Create");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.STREAM_DATA ||
            msg.type === SpiceMsgDisplay.STREAM_DATA_SIZED)
        {
            this.knownUnimplemented(msg.type, "Display Stream Data");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.STREAM_ACTIVATE_REPORT)
        {
            this.knownUnimplemented(msg.type, "Display Stream Activate Report");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.STREAM_CLIP)
        {
            this.knownUnimplemented(msg.type, "Display Stream Clip");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.STREAM_DESTROY)
        {
            this.knownUnimplemented(msg.type, "Display Stream Destroy");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.STREAM_DESTROY_ALL)
        {
            this.knownUnimplemented(msg.type, "Display Stream Destroy All");
            return true;
        }

        // -- Cache invalidation --
        if (msg.type === SpiceMsgDisplay.INVAL_LIST)
        {
            return this.handleInvalList(msg);
        }

        if (msg.type === SpiceMsgDisplay.INVAL_ALL_PIXMAPS)
        {
            this.knownUnimplemented(msg.type, "Display Inval All Pixmaps");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.INVAL_PALETTE)
        {
            this.knownUnimplemented(msg.type, "Display Inval Palette");
            return true;
        }

        if (msg.type === SpiceMsgDisplay.INVAL_ALL_PALETTES)
        {
            this.knownUnimplemented(msg.type, "Inval All Palettes");
            return true;
        }

        // -- Monitors config --
        if (msg.type === SpiceMsgDisplay.MONITORS_CONFIG)
        {
            this.knownUnimplemented(msg.type, "Display Monitors Config");
            return true;
        }

        return false;
    }

    // -----------------------------------------------------------------------
    // Surface create
    // -----------------------------------------------------------------------

    private handleSurfaceCreate(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logErr("SurfaceCreate with no data");
            return false;
        }

        const m = new SpiceMsgSurfaceCreate(msg.data);

        DEBUG > 1 && console.log(
            this.channelType() + ": MsgSurfaceCreate id " + m.surface.surfaceId +
            "; " + m.surface.width + "x" + m.surface.height +
            "; format " + m.surface.format +
            "; flags " + m.surface.flags
        );

        if (m.surface.format !== SpiceSurfaceFmt._32_xRGB &&
            m.surface.format !== SpiceSurfaceFmt._32_ARGB)
        {
            this.logWarn("FIXME: cannot handle surface format " + m.surface.format + " yet.");
            return false;
        }

        // Create canvas for this surface (SSR-safe: guard with typeof check)
        if (typeof document === 'undefined')
        {
            this.logWarn("Cannot create surface canvas: no document (SSR).");
            return false;
        }

        const canvasEl = document.createElement("canvas");
        canvasEl.setAttribute('width', String(m.surface.width));
        canvasEl.setAttribute('height', String(m.surface.height));
        canvasEl.setAttribute('id', "spice_surface_" + m.surface.surfaceId);
        canvasEl.setAttribute('tabindex', String(m.surface.surfaceId));

        const ctx = canvasEl.getContext("2d");
        if (!ctx)
        {
            this.logErr("Failed to get 2D context for surface " + m.surface.surfaceId);
            return false;
        }

        // Debug: dump canvases if enabled
        if (DUMP_CANVASES && this.parent && this.parent.dumpId)
        {
            const dumpEl = document.getElementById(this.parent.dumpId);
            if (dumpEl)
            {
                dumpEl.appendChild(canvasEl);
            }
        }

        const spiceCanvas: SpiceCanvas = {
            canvas: canvasEl,
            context: ctx,
        };

        const entry: SurfaceEntry = {
            surfaceId: m.surface.surfaceId,
            width: m.surface.width,
            height: m.surface.height,
            format: m.surface.format,
            flags: m.surface.flags,
            canvas: spiceCanvas,
            drawCount: 0,
        };

        this.surfaces[m.surface.surfaceId] = entry;

        // Primary surface setup
        if (m.surface.flags & SPICE_SURFACE_FLAGS_PRIMARY)
        {
            this.primarySurface = m.surface.surfaceId;

            /* This .save() is done entirely to enable SPICE_MSG_DISPLAY_RESET */
            ctx.save();

            if (this.parent && this.parent.screenId)
            {
                const screenEl = document.getElementById(this.parent.screenId);
                if (screenEl)
                {
                    screenEl.appendChild(canvasEl);
                    /* Leave width dynamic, but correctly set the height */
                    screenEl.style.height = m.surface.height + "px";
                }
            }

            this.hookEvents();
        }

        // Notify callback
        if (this.onSurface)
        {
            this.onSurface(m.surface.surfaceId, m.surface.width, m.surface.height, true);
        }

        return true;
    }

    // -----------------------------------------------------------------------
    // Surface destroy
    // -----------------------------------------------------------------------

    private handleSurfaceDestroy(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logErr("SurfaceDestroy with no data");
            return false;
        }

        const m = new SpiceMsgSurfaceDestroy(msg.data);
        DEBUG > 1 && console.log(this.channelType() + ": MsgSurfaceDestroy id " + m.surfaceId);

        this.deleteSurface(m.surfaceId);
        return true;
    }

    // -----------------------------------------------------------------------
    // Surface deletion
    // -----------------------------------------------------------------------

    /**
     * Remove a surface from the internal registry and the DOM.
     *
     * @param surfaceId - The surface ID to remove
     */
    deleteSurface(surfaceId: number): void
    {
        const surface = this.surfaces[surfaceId];
        if (!surface)
        {
            return;
        }

        if (typeof document !== 'undefined')
        {
            const canvasEl = surface.canvas.canvas;

            if (DUMP_CANVASES && this.parent && this.parent.dumpId)
            {
                const dumpEl = document.getElementById(this.parent.dumpId);
                if (dumpEl && canvasEl.parentNode === dumpEl)
                {
                    dumpEl.removeChild(canvasEl);
                }
            }

            if (this.primarySurface === surfaceId)
            {
                this.unhookEvents();
                this.primarySurface = undefined;

                if (this.parent && this.parent.screenId)
                {
                    const screenEl = document.getElementById(this.parent.screenId);
                    if (screenEl && canvasEl.parentNode === screenEl)
                    {
                        screenEl.removeChild(canvasEl);
                    }
                }
            }
        }

        // Notify callback
        if (this.onSurface)
        {
            this.onSurface(surfaceId, surface.width, surface.height, false);
        }

        delete this.surfaces[surfaceId];
    }

    // -----------------------------------------------------------------------
    // Destroy all surfaces
    // -----------------------------------------------------------------------

    /**
     * Destroy all surfaces.  Called during channel teardown.
     */
    destroySurfaces(): void
    {
        const ids = Object.keys(this.surfaces).map(Number);
        for (const id of ids)
        {
            this.deleteSurface(id);
        }
    }

    // -----------------------------------------------------------------------
    // Image cache invalidation
    // -----------------------------------------------------------------------

    private handleInvalList(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logErr("InvalList with no data");
            return false;
        }

        const m = new SpiceMsgDisplayInvalList(msg.data);
        DEBUG > 1 && console.log(this.channelType() + ": MsgInvalList " + m.count + " items");

        for (let i = 0; i < m.count; i++)
        {
            const resource = m.resources[i];
            if (resource)
            {
                const key = String(resource.id);
                if (this.cache[key] !== undefined)
                {
                    delete this.cache[key];
                }
            }
        }
        return true;
    }

    // -----------------------------------------------------------------------
    // Image cache helpers
    // -----------------------------------------------------------------------

    /**
     * Store an image in the cache, keyed by its descriptor ID.
     *
     * @param id - The image descriptor ID (bigint)
     * @param imageData - The ImageData to cache
     */
    cacheImage(id: bigint, imageData: ImageData): void
    {
        this.cache[String(id)] = imageData;
    }

    /**
     * Retrieve a cached image by its descriptor ID.
     *
     * @param id - The image descriptor ID (bigint)
     * @returns The cached ImageData, or undefined if not found
     */
    getCachedImage(id: bigint): ImageData | undefined
    {
        return this.cache[String(id)];
    }

    /**
     * Check whether an image is in the cache.
     *
     * @param id - The image descriptor ID (bigint)
     * @returns true if the image is cached
     */
    hasImageInCache(id: bigint): boolean
    {
        return this.cache[String(id)] !== undefined;
    }

    // -----------------------------------------------------------------------
    // Surface accessors
    // -----------------------------------------------------------------------

    /**
     * Get a surface entry by its ID.
     *
     * @param surfaceId - The surface ID
     * @returns The surface entry, or undefined if not found
     */
    getSurface(surfaceId: number): SurfaceEntry | undefined
    {
        return this.surfaces[surfaceId];
    }

    /**
     * Get the primary surface entry.
     *
     * @returns The primary surface entry, or undefined
     */
    getPrimarySurface(): SurfaceEntry | undefined
    {
        if (this.primarySurface === undefined)
        {
            return undefined;
        }
        return this.surfaces[this.primarySurface];
    }

    // -----------------------------------------------------------------------
    // Event hooking / unhooking
    // -----------------------------------------------------------------------

    /**
     * Hook input and focus events onto the primary surface canvas.
     * This enables keyboard, mouse, and clipboard interaction.
     *
     * Note: Actual input event handler registration will be done by
     * the inputs channel or component layer.  This method sets up the
     * canvas for focus/blur and clipboard grab.
     */
    hookEvents(): void
    {
        if (this.primarySurface === undefined)
        {
            return;
        }

        const surface = this.surfaces[this.primarySurface];
        if (!surface)
        {
            return;
        }

        const canvasEl = surface.canvas.canvas;

        // Focus handler for clipboard grab
        if (this.parent)
        {
            const mainConn = this.parent as SpiceConn & { sendClipboardGrab?: () => void };
            if (typeof mainConn.sendClipboardGrab === 'function')
            {
                this.focusListener = () => mainConn.sendClipboardGrab!();

                // Send host clipboard when the canvas is rendered initially
                this.focusListener();
                // Register focus event to grab host clipboard when the canvas gets focus
                canvasEl.addEventListener('focus', this.focusListener);
            }
        }

        canvasEl.focus();
    }

    /**
     * Unhook events from the primary surface canvas.
     */
    unhookEvents(): void
    {
        if (this.primarySurface === undefined)
        {
            return;
        }

        const surface = this.surfaces[this.primarySurface];
        if (!surface)
        {
            return;
        }

        const canvasEl = surface.canvas.canvas;

        if (this.focusListener)
        {
            canvasEl.removeEventListener('focus', this.focusListener);
            this.focusListener = undefined;
        }
    }

    // -----------------------------------------------------------------------
    // Cleanup
    // -----------------------------------------------------------------------

    override cleanup(): void
    {
        this.destroySurfaces();
        this.cache = {};
        this.streams = {};
        super.cleanup();
    }
}

// ---------------------------------------------------------------------------
// Register channel factory
// ---------------------------------------------------------------------------

registerChannelFactory(SpiceChannel.DISPLAY, SpiceDisplayConn);
