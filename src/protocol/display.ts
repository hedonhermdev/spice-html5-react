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
**      US-018: Draw operations and image decompression — DRAW_COPY,
**              DRAW_FILL, COPY_BITS, JPEG/JPEG_ALPHA asynchronous draw.
**      US-019: VP8 and MJPEG video streaming via MediaSource API.
**--------------------------------------------------------------------------*/

import {
    SpiceChannel,
    SpiceMsgDisplay,
    SpiceMsgcDisplay,
    SpiceSurfaceFmt,
    SpiceImageType,
    SpiceImageFlags,
    SpiceRopd,
    SpiceClipType,
    SpiceBrushType,
    SpiceBitmapFmt,
    LzImageType,
    SpiceVideoCodecType,
    SPICE_SURFACE_FLAGS_PRIMARY,
} from './enums';

import {
    SpiceMiniData,
    SpiceMsgSurfaceCreate,
    SpiceMsgSurfaceDestroy,
    SpiceMsgDisplayInvalList,
    SpiceMsgDisplayDrawCopy,
    SpiceMsgDisplayDrawFill,
    SpiceMsgDisplayCopyBits,
    SpiceMsgDisplayBase,
    SpiceMsgDisplayStreamCreate,
    SpiceMsgDisplayStreamData,
    SpiceMsgDisplayStreamDataSized,
    SpiceMsgDisplayStreamClip,
    SpiceMsgDisplayStreamDestroy,
    SpiceMsgDisplayStreamActivateReport,
    SpiceMsgcDisplayStreamReport,
} from './spicemsg';

import {
    SpiceRect,
    SpiceImage,
    SpiceImageDescriptor,
} from './spicetype';

import { SpiceConn, SpiceConnOptions } from './spiceconn';
import { registerChannelFactory } from './main';
import { convertSpiceQuicToWeb, QuicImageType } from './quic';
import { convertSpiceLzToWeb } from './lz';
import { convertSpiceBitmapToWeb } from './bitmap';
import { DEBUG, STREAM_DEBUG, DUMP_DRAWS, DUMP_CANVASES, EMPTY_GIF_IMAGE, dumpMediaElement, dumpMediaSource, dumpSourceBuffer } from '../utils/debug';
import {
    WebmConstants,
    WebmHeader,
    WebmVideoTrackEntry,
    WebmTracks,
    WebmCluster,
    WebmSimpleBlock,
} from './webm';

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
// Stream state (US-019)
// ---------------------------------------------------------------------------

/**
 * Stream entry type for video streams (VP8 and MJPEG).
 * Tracks the video element, MediaSource, SourceBuffer, frame queue,
 * timing state, and stream report for one active stream.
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
// DrawCopyHelper parameter — typed structure for draw_copy_helper
// ---------------------------------------------------------------------------

/**
 * Internal parameter object for drawCopyHelper.
 * Aggregates all information needed to paint an image onto a surface.
 */
interface DrawCopyParams {
    base: SpiceMsgDisplayBase;
    srcArea: SpiceRect;
    imageData: ImageData;
    tag: string;
    hasAlpha: boolean;
    descriptor: SpiceImageDescriptor | null;
}

// ---------------------------------------------------------------------------
// SpiceDisplayConn
// ---------------------------------------------------------------------------

/**
 * SPICE display channel.  Manages surface creation/destruction,
 * image caching, draw operations, and video streaming.
 *
 * US-017 scope: surface lifecycle, image cache, event hooking.
 * US-018 scope: draw COPY/FILL/COPY_BITS, image decompression dispatch.
 * US-019 scope: VP8 and MJPEG video streaming via MediaSource API.
 */
export class SpiceDisplayConn extends SpiceConn {
    // -- Surfaces --
    surfaces: Record<number, SurfaceEntry> = {};
    primarySurface: number | undefined;

    // -- Image cache --
    cache: ImageCache = {};

    // -- Streams (US-019) --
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
            return this.handleDrawCopy(msg);
        }

        if (msg.type === SpiceMsgDisplay.DRAW_FILL)
        {
            return this.handleDrawFill(msg);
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
            return this.handleCopyBits(msg);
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
            return this.handleStreamCreate(msg);
        }

        if (msg.type === SpiceMsgDisplay.STREAM_DATA ||
            msg.type === SpiceMsgDisplay.STREAM_DATA_SIZED)
        {
            return this.handleStreamData(msg);
        }

        if (msg.type === SpiceMsgDisplay.STREAM_ACTIVATE_REPORT)
        {
            return this.handleStreamActivateReport(msg);
        }

        if (msg.type === SpiceMsgDisplay.STREAM_CLIP)
        {
            return this.handleStreamClip(msg);
        }

        if (msg.type === SpiceMsgDisplay.STREAM_DESTROY)
        {
            return this.handleStreamDestroy(msg);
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
    // Draw Copy (US-018)
    // -----------------------------------------------------------------------

    /**
     * Handle SPICE_MSG_DISPLAY_DRAW_COPY.
     * Dispatches image decompression based on the source bitmap type:
     * QUIC, LZ_RGB, BITMAP, JPEG, JPEG_ALPHA, FROM_CACHE, SURFACE.
     */
    private handleDrawCopy(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logErr("DrawCopy with no data");
            return false;
        }

        const drawCopy = new SpiceMsgDisplayDrawCopy(msg.data);

        DEBUG > 1 && this.logDraw("DrawCopy", drawCopy);

        if (!drawCopy.base.box.isSameSize(drawCopy.data.srcArea))
        {
            this.logWarn("FIXME: DrawCopy src_area is a different size than base.box; we do not handle that yet.");
        }
        if (drawCopy.base.clip.type !== SpiceClipType.NONE)
        {
            this.logWarn("FIXME: DrawCopy we don't handle clipping yet");
        }
        if (drawCopy.data.ropDescriptor !== SpiceRopd.OP_PUT)
        {
            this.logWarn("FIXME: DrawCopy we don't handle ropd type: " + drawCopy.data.ropDescriptor);
        }
        if (drawCopy.data.mask.flags)
        {
            this.logWarn("FIXME: DrawCopy we don't handle mask flag: " + drawCopy.data.mask.flags);
        }
        if (drawCopy.data.mask.bitmap)
        {
            this.logWarn("FIXME: DrawCopy we don't handle mask");
        }

        if (drawCopy.data && drawCopy.data.srcBitmap)
        {
            const srcBitmap = drawCopy.data.srcBitmap;
            const descriptor = srcBitmap.descriptor;

            if (descriptor.flags &&
                descriptor.flags !== SpiceImageFlags.CACHE_ME &&
                descriptor.flags !== SpiceImageFlags.HIGH_BITS_SET)
            {
                this.logWarn("FIXME: DrawCopy unhandled image flags: " + descriptor.flags);
                DEBUG <= 1 && this.logDraw("DrawCopy", drawCopy);
            }

            // -- QUIC --
            if (descriptor.type === SpiceImageType.QUIC)
            {
                const surface = this.surfaces[drawCopy.base.surfaceId];
                if (!surface)
                {
                    this.logWarn("DrawCopy QUIC: no surface " + drawCopy.base.surfaceId);
                    return false;
                }
                if (!srcBitmap.quic)
                {
                    this.logWarn("FIXME: DrawCopy could not handle this QUIC file.");
                    return false;
                }
                const sourceImg = convertSpiceQuicToWeb(surface.canvas.context, srcBitmap.quic);
                if (!sourceImg)
                {
                    this.logWarn("FIXME: DrawCopy QUIC decompression failed.");
                    return false;
                }

                return this.drawCopyHelper({
                    base: drawCopy.base,
                    srcArea: drawCopy.data.srcArea,
                    imageData: sourceImg,
                    tag: "copyquic." + srcBitmap.quic.type,
                    hasAlpha: srcBitmap.quic.type === QuicImageType.RGBA,
                    descriptor: descriptor,
                });
            }

            // -- FROM_CACHE / FROM_CACHE_LOSSLESS --
            if (descriptor.type === SpiceImageType.FROM_CACHE ||
                descriptor.type === SpiceImageType.FROM_CACHE_LOSSLESS)
            {
                const cachedImage = this.cache[String(descriptor.id)];
                if (!cachedImage)
                {
                    this.logWarn("FIXME: DrawCopy did not find image id " + descriptor.id + " in cache.");
                    return false;
                }

                return this.drawCopyHelper({
                    base: drawCopy.base,
                    srcArea: drawCopy.data.srcArea,
                    imageData: cachedImage,
                    tag: "copycache." + descriptor.id,
                    hasAlpha: true, /* FIXME - may want this to be false... */
                    descriptor: descriptor,
                });
                /* FIXME - LOSSLESS CACHE ramifications not understood or handled */
            }

            // -- SURFACE --
            if (descriptor.type === SpiceImageType.SURFACE)
            {
                if (srcBitmap.surfaceId === null)
                {
                    this.logWarn("DrawCopy SURFACE: no surfaceId on srcBitmap");
                    return false;
                }
                const sourceSurface = this.surfaces[srcBitmap.surfaceId];
                if (!sourceSurface)
                {
                    this.logWarn("DrawCopy SURFACE: source surface " + srcBitmap.surfaceId + " not found");
                    return false;
                }

                const sourceContext = sourceSurface.canvas.context;
                const srcArea = drawCopy.data.srcArea;

                const sourceImg = sourceContext.getImageData(
                    srcArea.left, srcArea.top,
                    srcArea.right - srcArea.left,
                    srcArea.bottom - srcArea.top
                );

                const computedSrcArea = new SpiceRect();
                computedSrcArea.top = 0;
                computedSrcArea.left = 0;
                computedSrcArea.right = sourceImg.width;
                computedSrcArea.bottom = sourceImg.height;

                return this.drawCopyHelper({
                    base: drawCopy.base,
                    srcArea: computedSrcArea,
                    imageData: sourceImg,
                    tag: "copysurf." + srcBitmap.surfaceId,
                    hasAlpha: sourceSurface.format !== SpiceSurfaceFmt._32_xRGB,
                    descriptor: descriptor,
                });
            }

            // -- JPEG --
            if (descriptor.type === SpiceImageType.JPEG)
            {
                if (!srcBitmap.jpeg)
                {
                    this.logWarn("FIXME: DrawCopy could not handle this JPEG file.");
                    return false;
                }

                this.handleDrawJpeg(
                    drawCopy.base,
                    descriptor,
                    srcBitmap.jpeg.data,
                    null, // no alpha
                    drawCopy.base.surfaceId
                );
                return true;
            }

            // -- JPEG_ALPHA --
            if (descriptor.type === SpiceImageType.JPEG_ALPHA)
            {
                if (!srcBitmap.jpegAlpha)
                {
                    this.logWarn("FIXME: DrawCopy could not handle this JPEG ALPHA file.");
                    return false;
                }

                // Decode alpha channel from LZ if surface is ARGB
                let alphaImg: ImageData | undefined;
                const surface = this.surfaces[drawCopy.base.surfaceId];
                if (surface && surface.format === SpiceSurfaceFmt._32_ARGB)
                {
                    alphaImg = convertSpiceLzToWeb(surface.canvas.context, srcBitmap.jpegAlpha.alpha) ?? undefined;
                }

                this.handleDrawJpeg(
                    drawCopy.base,
                    descriptor,
                    srcBitmap.jpegAlpha.data,
                    alphaImg ?? null,
                    drawCopy.base.surfaceId
                );
                return true;
            }

            // -- BITMAP --
            if (descriptor.type === SpiceImageType.BITMAP)
            {
                const surface = this.surfaces[drawCopy.base.surfaceId];
                if (!surface)
                {
                    this.logWarn("DrawCopy BITMAP: no surface " + drawCopy.base.surfaceId);
                    return false;
                }
                if (!srcBitmap.bitmap)
                {
                    this.logErr("null bitmap");
                    return false;
                }

                const sourceImg = convertSpiceBitmapToWeb(surface.canvas.context, srcBitmap.bitmap);
                if (!sourceImg)
                {
                    this.logWarn("FIXME: Unable to interpret bitmap of format: " +
                        srcBitmap.bitmap.format);
                    return false;
                }

                return this.drawCopyHelper({
                    base: drawCopy.base,
                    srcArea: drawCopy.data.srcArea,
                    imageData: sourceImg,
                    tag: "bitmap." + srcBitmap.bitmap.format,
                    hasAlpha: srcBitmap.bitmap.format !== SpiceBitmapFmt._32BIT,
                    descriptor: descriptor,
                });
            }

            // -- LZ_RGB --
            if (descriptor.type === SpiceImageType.LZ_RGB)
            {
                const surface = this.surfaces[drawCopy.base.surfaceId];
                if (!surface)
                {
                    this.logWarn("DrawCopy LZ_RGB: no surface " + drawCopy.base.surfaceId);
                    return false;
                }
                if (!srcBitmap.lzRgb)
                {
                    this.logErr("null lz_rgb");
                    return false;
                }

                const sourceImg = convertSpiceLzToWeb(surface.canvas.context, srcBitmap.lzRgb);
                if (!sourceImg)
                {
                    this.logWarn("FIXME: Unable to interpret bitmap of type: " +
                        srcBitmap.lzRgb.type);
                    return false;
                }

                return this.drawCopyHelper({
                    base: drawCopy.base,
                    srcArea: drawCopy.data.srcArea,
                    imageData: sourceImg,
                    tag: "lz_rgb." + srcBitmap.lzRgb.type,
                    hasAlpha: srcBitmap.lzRgb.type === LzImageType.RGBA,
                    descriptor: descriptor,
                });
            }

            // -- Unhandled type --
            this.logWarn("FIXME: DrawCopy unhandled image type: " + descriptor.type);
            this.logDraw("DrawCopy", drawCopy);
            return false;
        }

        this.logWarn("FIXME: DrawCopy no src_bitmap.");
        return false;
    }

    // -----------------------------------------------------------------------
    // Draw Fill (US-018)
    // -----------------------------------------------------------------------

    /**
     * Handle SPICE_MSG_DISPLAY_DRAW_FILL.
     * Currently only handles solid brush fills.
     */
    private handleDrawFill(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logErr("DrawFill with no data");
            return false;
        }

        const drawFill = new SpiceMsgDisplayDrawFill(msg.data);

        DEBUG > 1 && this.logDraw("DrawFill", drawFill);

        if (drawFill.data.ropDescriptor !== SpiceRopd.OP_PUT)
        {
            this.logWarn("FIXME: DrawFill we don't handle ropd type: " + drawFill.data.ropDescriptor);
        }
        if (drawFill.data.mask.flags)
        {
            this.logWarn("FIXME: DrawFill we don't handle mask flag: " + drawFill.data.mask.flags);
        }
        if (drawFill.data.mask.bitmap)
        {
            this.logWarn("FIXME: DrawFill we don't handle mask");
        }

        if (drawFill.data.brush.type === SpiceBrushType.SOLID)
        {
            // FIXME - do brushes ever have alpha?
            const color = drawFill.data.brush.color & 0xffffff;
            const colorStr = "rgb(" + (color >> 16) + ", " + ((color >> 8) & 0xff) + ", " + (color & 0xff) + ")";

            const surface = this.surfaces[drawFill.base.surfaceId];
            if (!surface)
            {
                this.logWarn("DrawFill: no surface " + drawFill.base.surfaceId);
                return false;
            }

            surface.canvas.context.fillStyle = colorStr;
            surface.canvas.context.fillRect(
                drawFill.base.box.left, drawFill.base.box.top,
                drawFill.base.box.right - drawFill.base.box.left,
                drawFill.base.box.bottom - drawFill.base.box.top
            );

            if (DUMP_DRAWS && this.parent && this.parent.dumpId && typeof document !== 'undefined')
            {
                const debugCanvas = document.createElement("canvas");
                debugCanvas.setAttribute('width', String(surface.canvas.canvas.width));
                debugCanvas.setAttribute('height', String(surface.canvas.canvas.height));
                debugCanvas.setAttribute('id', "fillbrush." + drawFill.base.surfaceId + "." + surface.drawCount);
                const debugCtx = debugCanvas.getContext("2d");
                if (debugCtx)
                {
                    debugCtx.fillStyle = colorStr;
                    debugCtx.fillRect(
                        drawFill.base.box.left, drawFill.base.box.top,
                        drawFill.base.box.right - drawFill.base.box.left,
                        drawFill.base.box.bottom - drawFill.base.box.top
                    );
                }
                const dumpEl = document.getElementById(this.parent.dumpId);
                if (dumpEl)
                {
                    dumpEl.appendChild(debugCanvas);
                }
            }

            surface.drawCount++;
        }
        else
        {
            this.logWarn("FIXME: DrawFill can't handle brush type: " + drawFill.data.brush.type);
        }

        return true;
    }

    // -----------------------------------------------------------------------
    // Copy Bits (US-018)
    // -----------------------------------------------------------------------

    /**
     * Handle SPICE_MSG_DISPLAY_COPY_BITS.
     * Copies a region within the same surface.
     */
    private handleCopyBits(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logErr("CopyBits with no data");
            return false;
        }

        const copyBits = new SpiceMsgDisplayCopyBits(msg.data);

        DEBUG > 1 && this.logDraw("CopyBits", copyBits);

        const surface = this.surfaces[copyBits.base.surfaceId];
        if (!surface)
        {
            this.logWarn("CopyBits: no surface " + copyBits.base.surfaceId);
            return false;
        }

        const sourceContext = surface.canvas.context;

        let width = surface.canvas.canvas.width - copyBits.srcPos.x;
        let height = surface.canvas.canvas.height - copyBits.srcPos.y;
        if (width > (copyBits.base.box.right - copyBits.base.box.left))
        {
            width = copyBits.base.box.right - copyBits.base.box.left;
        }
        if (height > (copyBits.base.box.bottom - copyBits.base.box.top))
        {
            height = copyBits.base.box.bottom - copyBits.base.box.top;
        }

        const sourceImg = sourceContext.getImageData(
            copyBits.srcPos.x, copyBits.srcPos.y, width, height
        );
        putImageDataWithAlpha(sourceContext, sourceImg,
            copyBits.base.box.left, copyBits.base.box.top);

        if (DUMP_DRAWS && this.parent && this.parent.dumpId && typeof document !== 'undefined')
        {
            const debugCanvas = document.createElement("canvas");
            debugCanvas.setAttribute('width', String(width));
            debugCanvas.setAttribute('height', String(height));
            debugCanvas.setAttribute('id', "copybits" + copyBits.base.surfaceId + "." + surface.drawCount);
            const debugCtx = debugCanvas.getContext("2d");
            if (debugCtx)
            {
                debugCtx.putImageData(sourceImg, 0, 0);
            }
            const dumpEl = document.getElementById(this.parent.dumpId);
            if (dumpEl)
            {
                dumpEl.appendChild(debugCanvas);
            }
        }

        surface.drawCount++;
        return true;
    }

    // -----------------------------------------------------------------------
    // Draw Copy Helper (US-018)
    // -----------------------------------------------------------------------

    /**
     * Common helper for all draw copy operations.
     * Handles alpha blending, image caching (CACHE_ME flag), and debug dumps.
     *
     * @param o - Aggregated draw parameters
     * @returns true on success
     */
    private drawCopyHelper(o: DrawCopyParams): boolean
    {
        const surface = this.surfaces[o.base.surfaceId];
        if (!surface)
        {
            this.logWarn("drawCopyHelper: no surface " + o.base.surfaceId);
            return false;
        }

        const canvas = surface.canvas;

        if (o.hasAlpha)
        {
            /* FIXME - This is based on trial + error, not a serious thoughtful
                       analysis of what Spice requires.  See display.js for more. */
            if (surface.format === SpiceSurfaceFmt._32_xRGB)
            {
                stripAlpha(o.imageData);
                canvas.context.putImageData(o.imageData, o.base.box.left, o.base.box.top);
            }
            else
            {
                putImageDataWithAlpha(canvas.context, o.imageData,
                    o.base.box.left, o.base.box.top);
            }
        }
        else
        {
            canvas.context.putImageData(o.imageData, o.base.box.left, o.base.box.top);
        }

        if (o.srcArea.left > 0 || o.srcArea.top > 0)
        {
            this.logWarn("FIXME: DrawCopy not shifting draw copies just yet...");
        }

        if (o.descriptor && (o.descriptor.flags & SpiceImageFlags.CACHE_ME))
        {
            this.cache[String(o.descriptor.id)] = o.imageData;
        }

        if (DUMP_DRAWS && this.parent && this.parent.dumpId && typeof document !== 'undefined')
        {
            const debugCanvas = document.createElement("canvas");
            debugCanvas.setAttribute('width', String(o.imageData.width));
            debugCanvas.setAttribute('height', String(o.imageData.height));
            debugCanvas.setAttribute('id', o.tag + "." +
                surface.drawCount + "." +
                o.base.surfaceId + "@" + o.base.box.left + "x" + o.base.box.top);
            const debugCtx = debugCanvas.getContext("2d");
            if (debugCtx)
            {
                debugCtx.putImageData(o.imageData, 0, 0);
            }
            const dumpEl = document.getElementById(this.parent.dumpId);
            if (dumpEl)
            {
                dumpEl.appendChild(debugCanvas);
            }
        }

        surface.drawCount++;
        return true;
    }

    // -----------------------------------------------------------------------
    // JPEG draw handler (asynchronous — Image.onload)
    // -----------------------------------------------------------------------

    /**
     * Handle JPEG and JPEG_ALPHA draw copy operations.
     * Because JPEG decoding is asynchronous (via Image element onload),
     * this method creates an Image element, sets up the onload handler,
     * and returns immediately.
     *
     * @param base - The display base (surface, box, clip)
     * @param descriptor - The image descriptor (for caching)
     * @param jpegData - The raw JPEG data as ArrayBuffer
     * @param alphaImg - Optional alpha channel ImageData (for JPEG_ALPHA)
     * @param surfaceId - The target surface ID
     */
    private handleDrawJpeg(
        base: SpiceMsgDisplayBase,
        descriptor: SpiceImageDescriptor,
        jpegData: ArrayBuffer,
        alphaImg: ImageData | null,
        surfaceId: number
    ): void
    {
        if (typeof document === 'undefined')
        {
            this.logWarn("Cannot handle JPEG draw: no document (SSR).");
            return;
        }

        // Convert binary JPEG data to data URI
        let tmpstr = "data:image/jpeg,";
        const qdv = new Uint8Array(jpegData);
        for (let i = 0; i < qdv.length; i++)
        {
            tmpstr += '%';
            if (qdv[i]! < 16)
            {
                tmpstr += '0';
            }
            tmpstr += qdv[i]!.toString(16);
        }

        const img = new Image();

        // Use arrow function closure to capture `this` and parameters
        img.onload = () =>
        {
            let context: CanvasRenderingContext2D;
            let useTempCanvas = false;

            const surface = this.surfaces[surfaceId];
            if (!surface)
            {
                // Surface destroyed before JPEG loaded — use temp canvas
                // to avoid errors but discard the result
                DEBUG > 2 && this.logInfo("Discarding jpeg; presumed lost surface " + surfaceId);
                const tempCanvas = document.createElement("canvas");
                tempCanvas.setAttribute('width', String(base.box.right));
                tempCanvas.setAttribute('height', String(base.box.bottom));
                const tempCtx = tempCanvas.getContext("2d");
                if (!tempCtx)
                {
                    return;
                }
                context = tempCtx;
                useTempCanvas = true;
            }
            else
            {
                context = surface.canvas.context;
            }

            if (alphaImg)
            {
                // JPEG_ALPHA: composite JPEG with alpha channel
                const c = document.createElement("canvas");
                const t = c.getContext("2d");
                if (!t)
                {
                    return;
                }
                c.setAttribute('width', String(alphaImg.width));
                c.setAttribute('height', String(alphaImg.height));
                t.putImageData(alphaImg, 0, 0);
                t.globalCompositeOperation = 'source-in';
                t.drawImage(img, 0, 0);

                context.drawImage(c, base.box.left, base.box.top);

                if (descriptor.flags & SpiceImageFlags.CACHE_ME)
                {
                    this.cache[String(descriptor.id)] =
                        t.getImageData(0, 0, alphaImg.width, alphaImg.height);
                }
            }
            else
            {
                // Plain JPEG
                context.drawImage(img, base.box.left, base.box.top);

                // Give the GC a clue to recycle this; avoids memory leaks during video
                img.onload = null;
                img.src = EMPTY_GIF_IMAGE;

                if (descriptor.flags & SpiceImageFlags.CACHE_ME)
                {
                    this.cache[String(descriptor.id)] =
                        context.getImageData(base.box.left, base.box.top,
                            base.box.right - base.box.left,
                            base.box.bottom - base.box.top);
                }
            }

            if (!useTempCanvas && surface)
            {
                if (DUMP_DRAWS && this.parent && this.parent.dumpId)
                {
                    const debugCanvas = document.createElement("canvas");
                    debugCanvas.setAttribute('id', "jpeg." + surfaceId + "." +
                        surface.drawCount + "." +
                        surfaceId + "@" + base.box.left + "x" + base.box.top);
                    const debugCtx = debugCanvas.getContext("2d");
                    if (debugCtx)
                    {
                        debugCtx.drawImage(img, 0, 0);
                    }
                    const dumpEl = document.getElementById(this.parent.dumpId);
                    if (dumpEl)
                    {
                        dumpEl.appendChild(debugCanvas);
                    }
                }

                surface.drawCount++;
            }
        };

        img.src = tmpstr;
    }

    // -----------------------------------------------------------------------
    // Debug draw logging
    // -----------------------------------------------------------------------

    /**
     * Log detailed information about a draw command for debugging.
     * Faithfully reproduced from the original display.js log_draw method.
     *
     * @param prefix - Label prefix (e.g. "DrawCopy", "DrawFill")
     * @param draw - The draw message (DrawCopy, DrawFill, CopyBits, etc.)
     */
    private logDraw(prefix: string, draw: { base: SpiceMsgDisplayBase; data?: DrawData; srcPos?: { x: number; y: number } }): void
    {
        const surface = this.surfaces[draw.base.surfaceId];
        if (!surface)
        {
            return;
        }

        let str = prefix + "." + draw.base.surfaceId + "." + surface.drawCount + ": ";
        str += "base.box " + draw.base.box.left + ", " + draw.base.box.top + " to " +
                draw.base.box.right + ", " + draw.base.box.bottom;
        str += "; clip.type " + draw.base.clip.type;

        const data = draw.data;
        if (data)
        {
            if ('srcArea' in data)
            {
                const srcArea = data.srcArea as SpiceRect;
                str += "; src_area " + srcArea.left + ", " + srcArea.top + " to "
                    + srcArea.right + ", " + srcArea.bottom;
            }

            if ('srcBitmap' in data && data.srcBitmap)
            {
                const bitmap = data.srcBitmap as SpiceImage;
                str += "; src_bitmap id: " + bitmap.descriptor.id;
                str += "; src_bitmap width " + bitmap.descriptor.width + ", height " + bitmap.descriptor.height;
                str += "; src_bitmap type " + bitmap.descriptor.type + ", flags " + bitmap.descriptor.flags;
                if (bitmap.surfaceId !== null)
                {
                    str += "; src_bitmap surface_id " + bitmap.surfaceId;
                }
                if (bitmap.bitmap)
                {
                    str += "; BITMAP format " + bitmap.bitmap.format +
                        "; flags " + bitmap.bitmap.flags +
                        "; x " + bitmap.bitmap.x +
                        "; y " + bitmap.bitmap.y +
                        "; stride " + bitmap.bitmap.stride;
                }
                if (bitmap.quic)
                {
                    str += "; QUIC type " + bitmap.quic.type +
                        "; width " + bitmap.quic.width +
                        "; height " + bitmap.quic.height;
                }
                if (bitmap.lzRgb)
                {
                    str += "; LZ_RGB length " + bitmap.lzRgb.length +
                        "; magic " + bitmap.lzRgb.magic +
                        "; version 0x" + bitmap.lzRgb.version.toString(16) +
                        "; type " + bitmap.lzRgb.type +
                        "; width " + bitmap.lzRgb.width +
                        "; height " + bitmap.lzRgb.height +
                        "; stride " + bitmap.lzRgb.stride +
                        "; top down " + bitmap.lzRgb.top_down;
                }
            }
            else if ('srcBitmap' in data)
            {
                str += "; src_bitmap is null";
            }

            if ('brush' in data)
            {
                const brush = data.brush as { type: number; color: number; pattern?: { pat: SpiceImage | null; pos: { x: number; y: number } } | null };
                if (brush.type === SpiceBrushType.SOLID)
                {
                    str += "; brush.color 0x" + brush.color.toString(16);
                }
                if (brush.type === SpiceBrushType.PATTERN && brush.pattern)
                {
                    str += "; brush.pat ";
                    if (brush.pattern.pat !== null)
                    {
                        str += "[SpiceImage]";
                    }
                    else
                    {
                        str += "[null]";
                    }
                    str += " at " + brush.pattern.pos.x + ", " + brush.pattern.pos.y;
                }
            }

            if ('ropDescriptor' in data)
            {
                str += "; rop_descriptor " + (data as { ropDescriptor: number }).ropDescriptor;
            }
            if ('scaleMode' in data)
            {
                str += "; scale_mode " + (data as { scaleMode: number }).scaleMode;
            }
            if ('mask' in data)
            {
                const mask = data.mask as { flags: number; pos: { x: number; y: number }; bitmap: SpiceImage | null };
                str += "; mask.flags " + mask.flags;
                str += "; mask.pos " + mask.pos.x + ", " + mask.pos.y;
                if (mask.bitmap !== null)
                {
                    str += "; mask.bitmap width " + mask.bitmap.descriptor.width + ", height " + mask.bitmap.descriptor.height;
                    str += "; mask.bitmap type " + mask.bitmap.descriptor.type + ", flags " + mask.bitmap.descriptor.flags;
                }
                else
                {
                    str += "; mask.bitmap is null";
                }
            }
        }

        console.log(str);
    }

    // -----------------------------------------------------------------------
    // Stream Create (US-019)
    // -----------------------------------------------------------------------

    /**
     * Handle SPICE_MSG_DISPLAY_STREAM_CREATE.
     * Creates a new stream entry.  For VP8, also creates a <video> element
     * and a MediaSource with a SourceBuffer for WebM/VP8 frames.  For
     * MJPEG, just initialises the frame counter.
     */
    private handleStreamCreate(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logErr("StreamCreate with no data");
            return false;
        }

        const m = new SpiceMsgDisplayStreamCreate(msg.data);

        STREAM_DEBUG > 0 && console.log(
            this.channelType() + ": MsgStreamCreate id" + m.id +
            "; type " + m.codecType +
            "; width " + m.streamWidth +
            "; height " + m.streamHeight +
            "; left " + m.dest.left +
            "; top " + m.dest.top
        );

        if (this.streams[m.id])
        {
            console.log("Stream " + m.id + " already exists");
        }

        // Build stream entry
        const entry: StreamEntry = {
            id: m.id,
            surfaceId: m.surfaceId,
            codecType: m.codecType,
            streamWidth: m.streamWidth,
            streamHeight: m.streamHeight,
            dest: { left: m.dest.left, top: m.dest.top, right: m.dest.right, bottom: m.dest.bottom },
            clip: undefined,
            framesLoading: 0,
            video: undefined,
            media: undefined,
            sourceBuffer: undefined,
            queue: [],
            startTime: 0,
            clusterTime: 0,
            appendOkay: false,
            currentFrame: undefined,
            report: undefined,
            maxWindowSize: 0,
            timeoutMs: 0,
        };

        this.streams[m.id] = entry;

        if (m.codecType === SpiceVideoCodecType.VP8)
        {
            if (typeof MediaSource === 'undefined' || typeof document === 'undefined')
            {
                this.logWarn("VP8 streaming requires MediaSource API — not available.");
                return true;
            }

            const media = new MediaSource();
            const v = document.createElement("video");
            v.src = URL.createObjectURL(media);

            v.setAttribute('muted', 'true');
            v.setAttribute('autoplay', 'true');
            v.setAttribute('width', String(m.streamWidth));
            v.setAttribute('height', String(m.streamHeight));

            let left = m.dest.left;
            let top = m.dest.top;
            const surface = this.surfaces[m.surfaceId];
            if (surface)
            {
                left += surface.canvas.canvas.offsetLeft;
                top += surface.canvas.canvas.offsetTop;
            }

            if (this.parent && this.parent.screenId)
            {
                const screenEl = document.getElementById(this.parent.screenId);
                if (screenEl)
                {
                    screenEl.appendChild(v);
                }
            }
            v.setAttribute('style',
                "pointer-events:none; position: absolute; top:" + top + "px; left:" + left + "px;");

            entry.video = v;
            entry.media = media;

            // Wire up MediaSource events using arrow functions to capture stream/conn
            media.addEventListener('sourceopen', () =>
            {
                this.handleVideoSourceOpen(entry);
            }, false);
            media.addEventListener('sourceended', () =>
            {
                this.logErr('Video source unexpectedly ended.');
            }, false);
            media.addEventListener('sourceclosed', () =>
            {
                this.logErr('Video source unexpectedly closed.');
            }, false);
        }
        else if (m.codecType === SpiceVideoCodecType.MJPEG)
        {
            entry.framesLoading = 0;
        }
        else
        {
            console.log("Unhandled stream codec: " + m.codecType);
        }

        return true;
    }

    // -----------------------------------------------------------------------
    // Stream Data (US-019)
    // -----------------------------------------------------------------------

    /**
     * Handle SPICE_MSG_DISPLAY_STREAM_DATA and STREAM_DATA_SIZED.
     * Dispatches to VP8 or MJPEG handler depending on stream codec.
     */
    private handleStreamData(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logErr("StreamData with no data");
            return false;
        }

        const isSized = (msg.type === SpiceMsgDisplay.STREAM_DATA_SIZED);
        const m = isSized
            ? new SpiceMsgDisplayStreamDataSized(msg.data)
            : new SpiceMsgDisplayStreamData(msg.data);

        const stream = this.streams[m.base.id];
        if (!stream)
        {
            console.log("no stream for data");
            return false;
        }

        const mainConn = this.parent as (SpiceConn & { relativeNow?: () => number }) | undefined;
        const relativeNow = mainConn && typeof mainConn.relativeNow === 'function'
            ? mainConn.relativeNow()
            : 0;
        const timeUntilDue = m.base.multiMediaTime - relativeNow;

        if (stream.codecType === SpiceVideoCodecType.MJPEG)
        {
            this.processMjpegStreamData(stream, m, timeUntilDue);
        }

        if (stream.codecType === SpiceVideoCodecType.VP8)
        {
            this.processVideoStreamData(stream, m);
        }

        return true;
    }

    // -----------------------------------------------------------------------
    // Stream Activate Report (US-019)
    // -----------------------------------------------------------------------

    /**
     * Handle SPICE_MSG_DISPLAY_STREAM_ACTIVATE_REPORT.
     * Sets up a stream report object for quality feedback.
     */
    private handleStreamActivateReport(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logErr("StreamActivateReport with no data");
            return false;
        }

        const m = new SpiceMsgDisplayStreamActivateReport(msg.data);

        const report = new SpiceMsgcDisplayStreamReport(m.streamId, m.uniqueId);
        const stream = this.streams[m.streamId];
        if (stream)
        {
            stream.report = report;
            stream.maxWindowSize = m.maxWindowSize;
            stream.timeoutMs = m.timeoutMs;
        }

        return true;
    }

    // -----------------------------------------------------------------------
    // Stream Clip (US-019)
    // -----------------------------------------------------------------------

    /**
     * Handle SPICE_MSG_DISPLAY_STREAM_CLIP.
     * Updates the clip region for a given stream.
     */
    private handleStreamClip(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logErr("StreamClip with no data");
            return false;
        }

        const m = new SpiceMsgDisplayStreamClip(msg.data);
        STREAM_DEBUG > 1 && console.log(this.channelType() + ": MsgStreamClip id" + m.id);

        const stream = this.streams[m.id];
        if (stream)
        {
            stream.clip = m.clip;
        }
        return true;
    }

    // -----------------------------------------------------------------------
    // Stream Destroy (US-019)
    // -----------------------------------------------------------------------

    /**
     * Handle SPICE_MSG_DISPLAY_STREAM_DESTROY.
     * Tears down the video element and MediaSource for VP8 streams,
     * then removes the stream entry.
     */
    private handleStreamDestroy(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logErr("StreamDestroy with no data");
            return false;
        }

        const m = new SpiceMsgDisplayStreamDestroy(msg.data);
        STREAM_DEBUG > 0 && console.log(this.channelType() + ": MsgStreamDestroy id" + m.id);

        const stream = this.streams[m.id];
        if (stream)
        {
            if (stream.codecType === SpiceVideoCodecType.VP8 && stream.video)
            {
                if (typeof document !== 'undefined' && this.parent && this.parent.screenId)
                {
                    const screenEl = document.getElementById(this.parent.screenId);
                    if (screenEl && stream.video.parentNode === screenEl)
                    {
                        screenEl.removeChild(stream.video);
                    }
                }
                stream.sourceBuffer = undefined;
                stream.media = undefined;
                stream.video = undefined;
            }
            delete this.streams[m.id];
        }

        return true;
    }

    // -----------------------------------------------------------------------
    // VP8 — MediaSource handler (US-019)
    // -----------------------------------------------------------------------

    /**
     * Called when the MediaSource for a VP8 stream enters 'sourceopen'.
     * Adds a SourceBuffer for VP8/WebM, sends the WebM header + tracks,
     * and wires up buffer events.
     */
    private handleVideoSourceOpen(stream: StreamEntry): void
    {
        if (stream.sourceBuffer)
        {
            return; // already opened
        }

        if (!stream.media)
        {
            this.logErr("handleVideoSourceOpen: no MediaSource on stream " + stream.id);
            return;
        }

        let sb: SourceBuffer;
        try
        {
            sb = stream.media.addSourceBuffer(WebmConstants.SPICE_VP8_CODEC);
        }
        catch (e: unknown)
        {
            this.logErr("Codec " + WebmConstants.SPICE_VP8_CODEC + " not available.");
            return;
        }

        stream.sourceBuffer = sb;

        // Listen for debug video events
        this.listenForVideoEvents(stream);

        // Build WebM header + tracks buffer
        const h = new WebmHeader();
        const te = new WebmVideoTrackEntry(stream.streamWidth, stream.streamHeight);
        const t = new WebmTracks(te);

        const mb = new ArrayBuffer(h.bufferSize() + t.bufferSize());
        let offset = h.toBuffer(mb);
        t.toBuffer(mb, offset);

        sb.addEventListener('error', () =>
        {
            this.logErr("source_buffer error");
        }, false);

        sb.addEventListener('updateend', () =>
        {
            this.handleAppendVideoBufferDone(stream);
        }, false);

        this.appendVideoBuffer(stream, mb);
    }

    // -----------------------------------------------------------------------
    // VP8 — append buffer (US-019)
    // -----------------------------------------------------------------------

    /**
     * Append an ArrayBuffer to the VP8 stream's SourceBuffer.
     * Sets appendOkay to false until the updateend event fires.
     */
    private appendVideoBuffer(stream: StreamEntry, mb: ArrayBuffer): void
    {
        if (!stream.sourceBuffer)
        {
            return;
        }
        try
        {
            stream.appendOkay = false;
            stream.sourceBuffer.appendBuffer(mb);
        }
        catch (e: unknown)
        {
            const message = e instanceof Error ? e.message : String(e);
            this.logErr("Error invoking appendBuffer: " + message);
        }
    }

    // -----------------------------------------------------------------------
    // VP8 — updateend handler (US-019)
    // -----------------------------------------------------------------------

    /**
     * Called when the SourceBuffer finishes appending.
     * Sends stream reports, drains the queue, advances the video
     * currentTime if it falls behind, and attempts to play if paused.
     */
    private handleAppendVideoBufferDone(stream: StreamEntry): void
    {
        // Send stream report for the current frame
        if (stream.currentFrame && stream.report)
        {
            const mainConn = this.parent as (SpiceConn & { relativeNow?: () => number }) | undefined;
            const relativeNow = mainConn && typeof mainConn.relativeNow === 'function'
                ? mainConn.relativeNow()
                : 0;
            this.processStreamDataReport(
                stream, stream.currentFrame.msgMmtime,
                stream.currentFrame.msgMmtime - relativeNow
            );
        }

        // Drain the queue
        if (stream.queue.length > 0)
        {
            const next = stream.queue.shift()!;
            stream.currentFrame = { msgMmtime: next.msgMmtime };
            if (next.mb)
            {
                this.appendVideoBuffer(stream, next.mb);
            }
        }
        else
        {
            stream.appendOkay = true;
        }

        if (!stream.video)
        {
            STREAM_DEBUG > 0 &&
                console.log("Stream id " + stream.id + " received updateend after video is gone.");
            return;
        }

        // Advance video currentTime if it falls behind the buffered range
        if (stream.video.buffered.length > 0)
        {
            const lastStart = stream.video.buffered.start(stream.video.buffered.length - 1);
            if (stream.video.currentTime < lastStart)
            {
                console.log("Video appears to have fallen behind; advancing to " + lastStart);
                stream.video.currentTime = lastStart;
            }
        }

        /* Modern browsers try not to auto play video. */
        if (stream.video.paused && stream.video.readyState >= 2)
        {
            stream.video.play().catch(() => { /* ignore autoplay rejection */ });
        }

        STREAM_DEBUG > 1 && stream.video &&
            console.log(stream.video.currentTime + ":id " + stream.id +
                " updateend " + dumpMediaElement(stream.video));
    }

    // -----------------------------------------------------------------------
    // VP8 — push or queue frame (US-019)
    // -----------------------------------------------------------------------

    /**
     * Either immediately append to SourceBuffer if ready, or queue
     * the frame for later append when the current operation completes.
     */
    private pushOrQueue(
        stream: StreamEntry,
        msgMmtime: number,
        mb: ArrayBuffer
    ): void
    {
        if (stream.appendOkay)
        {
            stream.currentFrame = { msgMmtime };
            this.appendVideoBuffer(stream, mb);
        }
        else
        {
            stream.queue.push({ msgMmtime, mb });
        }
    }

    // -----------------------------------------------------------------------
    // VP8 — simple block (US-019)
    // -----------------------------------------------------------------------

    /**
     * Create a WebM SimpleBlock element for a VP8 frame and push/queue it.
     */
    private videoSimpleBlock(
        stream: StreamEntry,
        msg: SpiceMsgDisplayStreamData | SpiceMsgDisplayStreamDataSized,
        keyframe: boolean
    ): void
    {
        const simple = new WebmSimpleBlock(
            msg.base.multiMediaTime - stream.clusterTime,
            msg.data.slice().buffer as ArrayBuffer,
            keyframe
        );
        const mb = new ArrayBuffer(simple.bufferSize());
        simple.toBuffer(mb);

        this.pushOrQueue(stream, msg.base.multiMediaTime, mb);
    }

    // -----------------------------------------------------------------------
    // VP8 — new cluster (US-019)
    // -----------------------------------------------------------------------

    /**
     * Start a new WebM Cluster (keyframe), then immediately emit a
     * SimpleBlock with the same frame data.
     */
    private newVideoCluster(
        stream: StreamEntry,
        msg: SpiceMsgDisplayStreamData | SpiceMsgDisplayStreamDataSized
    ): void
    {
        stream.clusterTime = msg.base.multiMediaTime;
        const c = new WebmCluster(stream.clusterTime - stream.startTime);

        const mb = new ArrayBuffer(c.bufferSize());
        c.toBuffer(mb);

        this.pushOrQueue(stream, msg.base.multiMediaTime, mb);

        this.videoSimpleBlock(stream, msg, true);
    }

    // -----------------------------------------------------------------------
    // VP8 — process stream data (US-019)
    // -----------------------------------------------------------------------

    /**
     * Process a VP8 video stream data message.
     * Starts a new cluster on the first frame or when the cluster
     * time exceeds MAX_CLUSTER_TIME, otherwise emits a simple block.
     */
    private processVideoStreamData(
        stream: StreamEntry,
        msg: SpiceMsgDisplayStreamData | SpiceMsgDisplayStreamDataSized
    ): void
    {
        if (stream.startTime === 0)
        {
            stream.startTime = msg.base.multiMediaTime;
            this.newVideoCluster(stream, msg);
        }
        else if (msg.base.multiMediaTime - stream.clusterTime >= WebmConstants.MAX_CLUSTER_TIME)
        {
            this.newVideoCluster(stream, msg);
        }
        else
        {
            this.videoSimpleBlock(stream, msg, false);
        }
    }

    // -----------------------------------------------------------------------
    // MJPEG — process stream data (US-019)
    // -----------------------------------------------------------------------

    /**
     * Process an MJPEG stream data frame.
     * Rate control: if a frame is late and another is currently loading,
     * the new frame is dropped to help the browser keep up.
     * Otherwise, the JPEG data is turned into a data URI, a SpiceMsgDisplayBase
     * is constructed from the stream state, and the existing handleDrawJpeg
     * path is reused for rendering.
     */
    private processMjpegStreamData(
        stream: StreamEntry,
        m: SpiceMsgDisplayStreamData | SpiceMsgDisplayStreamDataSized,
        timeUntilDue: number
    ): void
    {
        /* Rate control: if we are behind and already loading a frame, drop */
        if (timeUntilDue < 0 && stream.framesLoading > 0)
        {
            if (stream.report)
            {
                stream.report.numDrops++;
            }
            return;
        }

        if (typeof document === 'undefined')
        {
            return;
        }

        // Build JPEG data URI from the raw stream data
        let tmpstr = "data:image/jpeg,";
        for (let i = 0; i < m.data.length; i++)
        {
            tmpstr += '%';
            if (m.data[i]! < 16)
            {
                tmpstr += '0';
            }
            tmpstr += m.data[i]!.toString(16);
        }

        // Construct a display base from the stream state
        const strmBase = new SpiceMsgDisplayBase();
        strmBase.surfaceId = stream.surfaceId;
        // Use per-frame dest if sized, else stream dest
        const dest = ('dest' in m && m instanceof SpiceMsgDisplayStreamDataSized)
            ? m.dest
            : stream.dest;
        strmBase.box = new SpiceRect();
        strmBase.box.left = dest.left;
        strmBase.box.top = dest.top;
        strmBase.box.right = dest.right;
        strmBase.box.bottom = dest.bottom;

        // Create the image and load the JPEG
        const img = new Image();
        const streamId = stream.id;
        const msgMmtime = m.base.multiMediaTime;

        img.onload = () =>
        {
            const activeStream = this.streams[streamId];
            if (activeStream)
            {
                activeStream.framesLoading--;
            }

            let context: CanvasRenderingContext2D;
            let useTempCanvas = false;

            const surface = this.surfaces[strmBase.surfaceId];
            if (!surface)
            {
                DEBUG > 2 && this.logInfo("Discarding mjpeg; presumed lost surface " + strmBase.surfaceId);
                const tempCanvas = document.createElement("canvas");
                tempCanvas.setAttribute('width', String(strmBase.box.right));
                tempCanvas.setAttribute('height', String(strmBase.box.bottom));
                const tempCtx = tempCanvas.getContext("2d");
                if (!tempCtx)
                {
                    return;
                }
                context = tempCtx;
                useTempCanvas = true;
            }
            else
            {
                context = surface.canvas.context;
            }

            // Plain MJPEG draw (no alpha channel)
            context.drawImage(img, strmBase.box.left, strmBase.box.top);

            // GC hint
            img.onload = null;
            img.src = EMPTY_GIF_IMAGE;

            if (!useTempCanvas && surface)
            {
                if (DUMP_DRAWS && this.parent && this.parent.dumpId)
                {
                    const debugCanvas = document.createElement("canvas");
                    debugCanvas.setAttribute('id', "mjpeg." + streamId + "." +
                        surface.drawCount + "." +
                        strmBase.surfaceId + "@" + strmBase.box.left + "x" + strmBase.box.top);
                    const debugCtx = debugCanvas.getContext("2d");
                    if (debugCtx)
                    {
                        debugCtx.drawImage(img, 0, 0);
                    }
                    const dumpEl = document.getElementById(this.parent.dumpId);
                    if (dumpEl)
                    {
                        dumpEl.appendChild(debugCanvas);
                    }
                }

                surface.drawCount++;
            }

            // Stream report
            if (activeStream && activeStream.report)
            {
                const mainConn = this.parent as (SpiceConn & { relativeNow?: () => number }) | undefined;
                const relNow = mainConn && typeof mainConn.relativeNow === 'function'
                    ? mainConn.relativeNow()
                    : 0;
                this.processStreamDataReport(activeStream, msgMmtime, msgMmtime - relNow);
            }
        };
        img.src = tmpstr;

        stream.framesLoading++;
    }

    // -----------------------------------------------------------------------
    // Stream data report (US-019)
    // -----------------------------------------------------------------------

    /**
     * Accumulate stream quality data and send a report to the server
     * when the window is full or the timeout has expired.
     */
    private processStreamDataReport(
        stream: StreamEntry,
        msgMmtime: number,
        timeUntilDue: number
    ): void
    {
        if (!stream.report)
        {
            return;
        }

        stream.report.numFrames++;
        if (stream.report.startFrameMmTime === 0)
        {
            stream.report.startFrameMmTime = msgMmtime;
        }

        if (stream.report.numFrames > stream.maxWindowSize ||
            (msgMmtime - stream.report.startFrameMmTime) > stream.timeoutMs)
        {
            stream.report.endFrameMmTime = msgMmtime;
            stream.report.lastFrameDelay = timeUntilDue;

            const msg = new SpiceMiniData();
            msg.buildMsg(SpiceMsgcDisplay.STREAM_REPORT, stream.report);
            this.sendMsg(msg);

            stream.report.startFrameMmTime = 0;
            stream.report.numFrames = 0;
            stream.report.numDrops = 0;
        }
    }

    // -----------------------------------------------------------------------
    // VP8 — video debug event listeners (US-019)
    // -----------------------------------------------------------------------

    /**
     * Attach debug event listeners to a VP8 stream's video element.
     * The level of verbosity is controlled by STREAM_DEBUG.
     */
    private listenForVideoEvents(stream: StreamEntry): void
    {
        if (!stream.video)
        {
            return;
        }

        const video = stream.video;

        const debugHandler = (e: Event) =>
        {
            if (stream.video)
            {
                if (STREAM_DEBUG > 0 || stream.video.buffered.length > 1)
                {
                    console.log(stream.video.currentTime + ":id " + stream.id +
                        " event " + e.type + dumpMediaElement(stream.video));
                }
            }

            if (STREAM_DEBUG > 1 && stream.media)
            {
                console.log("  media_source " + dumpMediaSource(stream.media));
            }

            if (STREAM_DEBUG > 1 && stream.sourceBuffer)
            {
                console.log("  source_buffer " + dumpSourceBuffer(stream.sourceBuffer));
            }

            if (STREAM_DEBUG > 1 || stream.queue.length > 1)
            {
                console.log("  queue len " + stream.queue.length + "; append_okay: " + stream.appendOkay);
            }
        };

        const video0Events = ["abort", "error"];
        const video1Events = [
            "loadstart", "suspend", "emptied", "stalled", "loadedmetadata",
            "loadeddata", "canplay", "canplaythrough", "playing", "waiting",
            "seeking", "seeked", "ended", "durationchange", "play", "pause",
            "ratechange",
        ];
        const video2Events = ["timeupdate", "progress", "resize", "volumechange"];

        video0Events.forEach((name) => video.addEventListener(name, debugHandler));
        if (STREAM_DEBUG > 0)
        {
            video1Events.forEach((name) => video.addEventListener(name, debugHandler));
        }
        if (STREAM_DEBUG > 1)
        {
            video2Events.forEach((name) => video.addEventListener(name, debugHandler));
        }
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
// Module-level helper functions (US-018)
// ---------------------------------------------------------------------------

/**
 * putImageData does not support alpha blending or compositing.
 * To draw ImageData with alpha, we render it onto a temporary canvas
 * and then use drawImage (which does handle alpha) to composite it
 * onto the target context.
 *
 * @param context - Target 2D rendering context
 * @param d - ImageData to draw with alpha blending
 * @param x - Target X position
 * @param y - Target Y position
 */
function putImageDataWithAlpha(
    context: CanvasRenderingContext2D,
    d: ImageData,
    x: number,
    y: number
): void
{
    if (typeof document === 'undefined')
    {
        return;
    }
    const c = document.createElement("canvas");
    const t = c.getContext("2d");
    if (!t)
    {
        return;
    }
    c.setAttribute('width', String(d.width));
    c.setAttribute('height', String(d.height));
    t.putImageData(d, 0, 0);
    context.drawImage(c, x, y, d.width, d.height);
}

/**
 * Spice sends images with alpha=0 for surfaces with no alpha channel.
 * In that case we force alpha to 255 so the image is fully opaque.
 * Without this fix, images on xRGB surfaces would be invisible.
 *
 * @param d - ImageData whose alpha channel to strip (set to 255)
 */
function stripAlpha(d: ImageData): void
{
    for (let i = 0; i < (d.width * d.height * 4); i += 4)
    {
        d.data[i + 3] = 255;
    }
}

// ---------------------------------------------------------------------------
// DrawData type — union of data shapes used by logDraw
// ---------------------------------------------------------------------------

/**
 * Internal type representing the `data` property of draw messages.
 * Used only by logDraw for debug output — includes SpiceCopy and
 * SpiceFill fields in a structural union.
 */
interface DrawData {
    srcArea?: SpiceRect;
    srcBitmap?: SpiceImage | null;
    brush?: { type: number; color: number; pattern?: { pat: SpiceImage | null; pos: { x: number; y: number } } | null };
    ropDescriptor?: number;
    scaleMode?: number;
    mask?: { flags: number; pos: { x: number; y: number }; bitmap: SpiceImage | null };
}

// ---------------------------------------------------------------------------
// Register channel factory
// ---------------------------------------------------------------------------

registerChannelFactory(SpiceChannel.DISPLAY, SpiceDisplayConn);
