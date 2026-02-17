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
**  wire.ts
**      SpiceWireReader receives binary messages from a WebSocket and
**      reassembles them into complete protocol frames, passing each
**      completed frame to a callback.  It optionally saves and relays a
**      header (SpiceMiniData) for mini-message-format processing.
**
**      Converted from wire.js to TypeScript ES6 class with typed API.
**--------------------------------------------------------------------------*/

import { DEBUG } from '../utils/debug';
import { SpiceMiniData } from './spicemsg';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Callback invoked when a complete frame has been reassembled.
 * The first argument is the frame data; the second is the optional
 * saved SpiceMiniData header.
 */
export type WireCallback = (
    data: ArrayBuffer,
    header: SpiceMiniData | undefined,
) => void;

/**
 * Minimal interface for the "connection" object that owns the WebSocket.
 * SpiceConn will satisfy this once it is implemented (US-014).
 * Using an interface here avoids a circular dependency.
 */
export interface WireOwner {
    ws: WebSocket;
    connectionId: number;
    type: number;
}

// ---------------------------------------------------------------------------
// SpiceWireReader
// ---------------------------------------------------------------------------

/**
 * Receives binary data from a WebSocket and reassembles it into complete
 * protocol frames of the requested size, invoking a callback for each
 * completed frame.
 *
 * Usage pattern:
 *   1. Construct with a WireOwner and callback.
 *   2. Call `request(n)` to indicate that n bytes are expected.
 *   3. Incoming WebSocket messages are buffered and, once `n` bytes are
 *      available, the callback is invoked with a contiguous ArrayBuffer
 *      of exactly `n` bytes.
 *   4. Optionally call `saveHeader(h)` before `request()` to attach a
 *      SpiceMiniData header that will be passed to the callback.
 */
export class SpiceWireReader {
    /** The connection that owns the WebSocket. */
    private readonly owner: WireOwner;

    /** Callback invoked when a complete frame is ready. */
    private readonly callback: WireCallback;

    /** Number of bytes needed to complete the current frame (0 = just buffer). */
    private needed: number = 0;

    /** Total bytes currently buffered across all entries in `buffers`. */
    private size: number = 0;

    /** Queue of ArrayBuffer chunks received from the WebSocket. */
    private buffers: ArrayBuffer[] = [];

    /** Optional saved SpiceMiniData header to relay with the next frame. */
    private savedMsgHeader: SpiceMiniData | undefined = undefined;

    /** Bound message handler so we can remove the listener on cleanup. */
    private readonly boundOnMessage: (e: MessageEvent<ArrayBuffer>) => void;

    constructor(owner: WireOwner, callback: WireCallback)
    {
        this.owner = owner;
        this.callback = callback;

        this.boundOnMessage = this.onMessage.bind(this);
        this.owner.ws.binaryType = "arraybuffer";
        this.owner.ws.addEventListener("message", this.boundOnMessage);
    }

    // -----------------------------------------------------------------------
    // Public API
    // -----------------------------------------------------------------------

    /**
     * Request a frame of exactly `n` bytes.  When enough data has been
     * buffered, the callback will be invoked.
     */
    request(n: number): void
    {
        this.needed = n;
    }

    /**
     * Save a SpiceMiniData header to be passed along with the next frame.
     */
    saveHeader(h: SpiceMiniData): void
    {
        this.savedMsgHeader = h;
    }

    /**
     * Clear the saved header.
     */
    clearHeader(): void
    {
        this.savedMsgHeader = undefined;
    }

    /**
     * Detach the WebSocket message listener.  Call this on connection
     * teardown to avoid processing messages after the connection is closed.
     */
    cleanup(): void
    {
        this.owner.ws.removeEventListener("message", this.boundOnMessage);
        this.buffers = [];
        this.size = 0;
        this.needed = 0;
        this.savedMsgHeader = undefined;
    }

    // -----------------------------------------------------------------------
    // Internal
    // -----------------------------------------------------------------------

    /**
     * WebSocket "message" event handler.
     */
    private onMessage(e: MessageEvent<ArrayBuffer>): void
    {
        DEBUG > 1 && console.log(">> WebSockets.onmessage");
        DEBUG > 1 && console.log(
            "id " + this.owner.connectionId + "; type " + this.owner.type,
        );
        this.inbound(e.data);
    }

    /**
     * Process an incoming ArrayBuffer chunk from the WebSocket.
     *
     * If no bytes are currently needed (`needed === 0`), the chunk is simply
     * buffered.  Otherwise the method attempts to assemble complete frames
     * and deliver them via the callback.
     */
    private inbound(mb: ArrayBuffer): void
    {
        /* Just buffer if we don't need anything yet */
        if (this.needed === 0)
        {
            this.buffers.push(mb);
            this.size += mb.byteLength;
            return;
        }

        /* Optimization — if we have just one inbound block and it is large
           enough, use it directly without copying through the buffer queue. */
        if (this.buffers.length === 0 && mb.byteLength >= this.needed)
        {
            if (mb.byteLength > this.needed)
            {
                this.size = mb.byteLength - this.needed;
                this.buffers.push(mb.slice(this.needed));
                mb = mb.slice(0, this.needed);
            }
            this.callback.call(this.owner, mb,
                this.savedMsgHeader ?? undefined);
        }
        else
        {
            this.buffers.push(mb);
            this.size += mb.byteLength;
        }

        /* Assemble complete frames from the buffer queue */
        while (this.size >= this.needed && this.needed > 0)
        {
            let count = 0;
            const frame = new ArrayBuffer(this.needed);
            const view = new Uint8Array(frame);

            while (count < frame.byteLength && this.buffers.length > 0)
            {
                const buf = this.buffers.shift();
                if (!buf)
                {
                    return;
                }
                const uint8 = new Uint8Array(buf);
                const step = frame.byteLength - count;

                if (uint8.length <= step)
                {
                    view.set(uint8, count);
                    count += uint8.length;
                    this.size -= uint8.length;
                }
                else
                {
                    const temp = uint8.slice(0, step);
                    view.set(temp, count);
                    count += temp.length;
                    this.size -= temp.length;

                    this.buffers.unshift(uint8.slice(step).buffer);
                }
            }

            this.callback.call(this.owner, frame,
                this.savedMsgHeader ?? undefined);
        }
    }
}

export { SpiceWireReader as default };
