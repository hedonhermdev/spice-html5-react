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
**  playback.ts
**      Drive the SPICE Playback channel (sound out).
**
**  Handles audio playback via the MediaSource API, constructing WebM
**  containers with Opus-encoded audio data.  Supports START, STOP,
**  DATA, MODE, VOLUME, MUTE, and LATENCY messages.
**
**  Converted from playback.js to TypeScript with full type safety.
**--------------------------------------------------------------------------*/

import { SpiceConn, type SpiceConnOptions } from './spiceconn';
import {
    SpiceChannel,
    SpiceMsgPlayback,
    SpiceAudioDataMode,
    SpiceAudioFmt,
} from './enums';
import { registerChannelFactory } from './main';
import {
    SpiceMiniData,
    SpiceMsgPlaybackStart,
    SpiceMsgPlaybackData,
    SpiceMsgPlaybackMode,
} from './spicemsg';
import {
    WebmConstants,
    WebmHeader,
    WebmAudioTrackEntry,
    WebmTracks,
    WebmCluster,
    WebmSimpleBlock,
} from './webm';
import {
    PLAYBACK_DEBUG,
    dumpMediaElement,
    dumpMediaSource,
    dumpSourceBuffer,
} from '../utils/debug';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Condense a queue of ArrayBuffers into a single ArrayBuffer.
 * If the queue has only one element, just dequeue it.
 */
function condenseQueue(queue: ArrayBuffer[]): ArrayBuffer
{
    if (queue.length === 1)
    {
        return queue.shift()!;
    }

    let len = 0;
    for (let i = 0; i < queue.length; i++)
    {
        len += queue[i]!.byteLength;
    }

    const mb = new ArrayBuffer(len);
    const tmp = new Uint8Array(mb);
    let offset = 0;
    for (let i = 0; i < queue.length; i++)
    {
        tmp.set(new Uint8Array(queue[i]!), offset);
        offset += queue[i]!.byteLength;
    }
    queue.length = 0;
    return mb;
}

// ---------------------------------------------------------------------------
// SpicePlaybackConn — SPICE playback channel
// ---------------------------------------------------------------------------

export class SpicePlaybackConn extends SpiceConn
{
    /** Queued ArrayBuffers waiting to be appended to the SourceBuffer. */
    private queue: ArrayBuffer[] = [];

    /** Whether the SourceBuffer is ready for a new appendBuffer call. */
    private appendOkay = false;

    /** Timestamp of the first audio packet (ms), used as WebM time base. */
    private startTime = 0;

    /** Timestamp of the start of the current WebM cluster (ms). */
    private clusterTime = 0;

    /** Last received data timestamp, for gap detection / smoothing. */
    private lastDataTime = 0;

    /** Total bytes written to the WebM stream (for debug). */
    private bytesWritten = 0;

    /** The MediaSource driving the <audio> element. */
    private mediaSource: MediaSource | undefined = undefined;

    /** The SourceBuffer for appending WebM data. */
    private sourceBuffer: SourceBuffer | undefined = undefined;

    /** The <audio> element used for playback. */
    private audioElement: HTMLAudioElement | undefined = undefined;

    // -- Bound event handlers for proper cleanup --

    private readonly onSourceOpen = (): void => { this.handleSourceOpen(); };
    private readonly onSourceEnded = (): void => { this.handleSourceEnded(); };
    private readonly onSourceClosed = (): void => { this.handleSourceClosed(); };
    private readonly onSourceBufferError = (e: Event): void => { this.handleSourceBufferError(e); };
    private readonly onAppendBufferDone = (): void => { this.handleAppendBufferDone(); };

    constructor(options: SpiceConnOptions)
    {
        super(options);
    }

    // -----------------------------------------------------------------------
    // Channel message processing
    // -----------------------------------------------------------------------

    protected override processChannelMessage(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            return true;
        }

        if (typeof MediaSource === 'undefined')
        {
            this.logErr('MediaSource API is not available');
            return false;
        }

        if (msg.type === SpiceMsgPlayback.START)
        {
            const start = new SpiceMsgPlaybackStart(msg.data);

            PLAYBACK_DEBUG > 0 && console.log(
                "PlaybackStart; frequency " + start.frequency
            );

            if (start.frequency !== WebmConstants.OPUS_FREQUENCY)
            {
                this.logErr('This player cannot handle frequency ' + start.frequency);
                return false;
            }

            if (start.channels !== WebmConstants.OPUS_CHANNELS)
            {
                this.logErr('This player cannot handle ' + start.channels + ' channels');
                return false;
            }

            if (start.format !== SpiceAudioFmt.S16)
            {
                this.logErr('This player cannot handle format ' + start.format);
                return false;
            }

            if (!this.sourceBuffer)
            {
                this.mediaSource = new MediaSource();

                this.audioElement = document.createElement("audio");
                this.audioElement.setAttribute('autoplay', 'true');
                this.audioElement.src = URL.createObjectURL(this.mediaSource);

                const screenId = this.parent ? this.parent.screenId : this.screenId;
                if (screenId)
                {
                    const screen = document.getElementById(screenId);
                    if (screen)
                    {
                        screen.appendChild(this.audioElement);
                    }
                }

                this.mediaSource.addEventListener('sourceopen', this.onSourceOpen, false);
                this.mediaSource.addEventListener('sourceended', this.onSourceEnded, false);
                this.mediaSource.addEventListener('sourceclosed', this.onSourceClosed, false);

                this.bytesWritten = 0;

                return true;
            }
        }

        if (msg.type === SpiceMsgPlayback.DATA)
        {
            const data = new SpiceMsgPlaybackData(msg.data);

            if (!this.sourceBuffer)
            {
                return true;
            }

            // Handle audio underruns: if we've fallen behind, skip ahead
            if (this.audioElement &&
                this.audioElement.readyState >= 3 &&
                this.audioElement.buffered.length > 1 &&
                this.audioElement.currentTime === this.audioElement.buffered.end(0) &&
                this.audioElement.currentTime < this.audioElement.buffered.start(
                    this.audioElement.buffered.length - 1
                ))
            {
                const newTime = this.audioElement.buffered.start(
                    this.audioElement.buffered.length - 1
                );
                console.log(
                    "Audio underrun: we appear to have fallen behind; advancing to " + newTime
                );
                this.audioElement.currentTime = newTime;
            }

            /* Around version 45, Firefox started being very particular about the
               time stamps put into the Opus stream.  The time stamps from the Spice
               server are somewhat irregular.  They mostly arrive every 10 ms, but
               sometimes it is 11, or sometimes with two time stamps the same in a
               row.

               In theory, the sequence mode should be appropriate for us, but as of
               09/27/2016, I was unable to make sequence mode work with Firefox.

               Thus, we end up with an inelegant hack.  Essentially, we force every
               packet to have a 10ms time delta, unless there is an obvious gap in
               time stream, in which case we will resync. */

            if (this.startTime !== 0 &&
                data.time !== (this.lastDataTime + WebmConstants.EXPECTED_PACKET_DURATION))
            {
                if (Math.abs(data.time - (WebmConstants.EXPECTED_PACKET_DURATION + this.lastDataTime)) <
                    WebmConstants.MAX_CLUSTER_TIME)
                {
                    PLAYBACK_DEBUG > 1 && console.log(
                        "Hacking time of " + data.time + " to " +
                        (this.lastDataTime + WebmConstants.EXPECTED_PACKET_DURATION)
                    );
                    data.time = this.lastDataTime + WebmConstants.EXPECTED_PACKET_DURATION;
                }
                else
                {
                    PLAYBACK_DEBUG > 1 && console.log(
                        "Apparent gap in audio time; now is " + data.time +
                        " last was " + this.lastDataTime
                    );
                }
            }

            this.lastDataTime = data.time;

            PLAYBACK_DEBUG > 1 && console.log(
                "PlaybackData; time " + data.time +
                "; length " + (data.data ? data.data.byteLength : 0)
            );

            if (this.startTime === 0)
            {
                this.startPlayback(data);
            }
            else if (data.time - this.clusterTime >= WebmConstants.MAX_CLUSTER_TIME)
            {
                this.newCluster(data);
            }
            else
            {
                this.simpleBlock(data, false);
            }

            return true;
        }

        if (msg.type === SpiceMsgPlayback.MODE)
        {
            const mode = new SpiceMsgPlaybackMode(msg.data);
            if (mode.mode !== SpiceAudioDataMode.OPUS)
            {
                this.logErr('This player cannot handle mode ' + mode.mode);
                this.sourceBuffer = undefined;
            }
            return true;
        }

        if (msg.type === SpiceMsgPlayback.STOP)
        {
            PLAYBACK_DEBUG > 0 && console.log("PlaybackStop");
            if (this.sourceBuffer)
            {
                this.stopPlayback();
                return true;
            }
        }

        if (msg.type === SpiceMsgPlayback.VOLUME)
        {
            this.knownUnimplemented(msg.type, "Playback Volume");
            return true;
        }

        if (msg.type === SpiceMsgPlayback.MUTE)
        {
            this.knownUnimplemented(msg.type, "Playback Mute");
            return true;
        }

        if (msg.type === SpiceMsgPlayback.LATENCY)
        {
            this.knownUnimplemented(msg.type, "Playback Latency");
            return true;
        }

        return false;
    }

    // -----------------------------------------------------------------------
    // WebM stream construction
    // -----------------------------------------------------------------------

    /** Begin playback: write the WebM header + tracks, then start the first cluster. */
    private startPlayback(data: SpiceMsgPlaybackData): void
    {
        if (!this.sourceBuffer)
        {
            return;
        }

        this.startTime = data.time;

        const h = new WebmHeader();
        const te = new WebmAudioTrackEntry();
        const t = new WebmTracks(te);

        const mb = new ArrayBuffer(h.bufferSize() + t.bufferSize());

        this.bytesWritten = h.toBuffer(mb, 0);
        this.bytesWritten = t.toBuffer(mb, this.bytesWritten);

        this.sourceBuffer.addEventListener('error', this.onSourceBufferError, false);
        this.sourceBuffer.addEventListener('updateend', this.onAppendBufferDone, false);
        this.appendBuffer(mb);

        this.newCluster(data);
    }

    /** Start a new WebM cluster at the given data's timestamp. */
    private newCluster(data: SpiceMsgPlaybackData): void
    {
        this.clusterTime = data.time;

        const c = new WebmCluster(data.time - this.startTime);

        const mb = new ArrayBuffer(c.bufferSize());
        this.bytesWritten += c.toBuffer(mb, 0);

        if (this.appendOkay)
        {
            this.appendBuffer(mb);
        }
        else
        {
            this.queue.push(mb);
        }

        this.simpleBlock(data, true);
    }

    /** Write a simple block for a single audio packet. */
    private simpleBlock(data: SpiceMsgPlaybackData, keyframe: boolean): void
    {
        if (!data.data)
        {
            return;
        }

        const sb = new WebmSimpleBlock(
            data.time - this.clusterTime,
            data.data.slice(0) as ArrayBuffer,
            keyframe
        );
        const mb = new ArrayBuffer(sb.bufferSize());

        this.bytesWritten += sb.toBuffer(mb, 0);

        if (this.appendOkay)
        {
            this.appendBuffer(mb);
        }
        else
        {
            this.queue.push(mb);
        }
    }

    // -----------------------------------------------------------------------
    // SourceBuffer management
    // -----------------------------------------------------------------------

    /** Safely call appendBuffer, marking appendOkay false. */
    private appendBuffer(buf: ArrayBuffer): void
    {
        if (!this.sourceBuffer)
        {
            return;
        }

        try
        {
            this.sourceBuffer.appendBuffer(buf);
            this.appendOkay = false;
        }
        catch (e: unknown)
        {
            const msg = e instanceof Error ? e.message : String(e);
            this.logErr("Error invoking appendBuffer: " + msg);
        }
    }

    /** Stop playback: remove audio element, release resources. */
    private stopPlayback(): void
    {
        if (this.audioElement)
        {
            const screenId = this.parent ? this.parent.screenId : this.screenId;
            if (screenId && typeof document !== 'undefined')
            {
                const screen = document.getElementById(screenId);
                if (screen && this.audioElement.parentNode === screen)
                {
                    screen.removeChild(this.audioElement);
                }
            }
            URL.revokeObjectURL(this.audioElement.src);
        }

        this.removeMediaSourceListeners();

        if (this.sourceBuffer)
        {
            this.sourceBuffer.removeEventListener('error', this.onSourceBufferError, false);
            this.sourceBuffer.removeEventListener('updateend', this.onAppendBufferDone, false);
        }

        this.sourceBuffer = undefined;
        this.mediaSource = undefined;
        this.audioElement = undefined;

        this.appendOkay = false;
        this.queue = [];
        this.startTime = 0;
    }

    // -----------------------------------------------------------------------
    // MediaSource event handlers
    // -----------------------------------------------------------------------

    private handleSourceOpen(): void
    {
        if (!this.mediaSource || this.sourceBuffer)
        {
            return;
        }

        this.sourceBuffer = this.mediaSource.addSourceBuffer(
            WebmConstants.SPICE_PLAYBACK_CODEC
        );

        if (!this.sourceBuffer)
        {
            this.logErr('Codec ' + WebmConstants.SPICE_PLAYBACK_CODEC + ' not available.');
            return;
        }

        this.listenForAudioEvents();

        this.sourceBuffer.mode = "segments";

        // FIXME - Experimentation with segments and sequences was unsatisfying.
        //         Switching to sequence did not solve our gap problem,
        //         but the browsers didn't fully support the time seek capability
        //         we would expect to gain from 'segments'.
        //         Segments worked at the time of this patch, so segments it is for now.
    }

    private handleSourceEnded(): void
    {
        this.logErr('Audio source unexpectedly ended.');
    }

    private handleSourceClosed(): void
    {
        this.logErr('Audio source unexpectedly closed.');
    }

    private handleSourceBufferError(e: Event): void
    {
        this.logErr('source_buffer error ' + (e instanceof ErrorEvent ? e.message : 'unknown'));
    }

    private handleAppendBufferDone(): void
    {
        this.logPlaybackDebugEvent('updateend');

        if (this.queue.length > 0)
        {
            const mb = condenseQueue(this.queue);
            this.appendBuffer(mb);
        }
        else
        {
            this.appendOkay = true;
        }
    }

    // -----------------------------------------------------------------------
    // Debug event listening
    // -----------------------------------------------------------------------

    private logPlaybackDebugEvent(eventType: string): void
    {
        if (PLAYBACK_DEBUG > 1 && this.audioElement)
        {
            console.log(
                this.audioElement.currentTime + ": event " + eventType +
                dumpMediaElement(this.audioElement)
            );
        }

        if (PLAYBACK_DEBUG > 1 && this.mediaSource)
        {
            console.log("  media_source " + dumpMediaSource(this.mediaSource));
        }

        if (PLAYBACK_DEBUG > 1 && this.sourceBuffer)
        {
            console.log("  source_buffer " + dumpSourceBuffer(this.sourceBuffer));
        }

        if ((PLAYBACK_DEBUG > 0 || this.queue.length > 1))
        {
            console.log(
                '  queue len ' + this.queue.length +
                '; append_okay: ' + this.appendOkay
            );
        }
    }

    /** Attach debug event listeners to the <audio> element. */
    private listenForAudioEvents(): void
    {
        if (!this.audioElement)
        {
            return;
        }

        const audio = this.audioElement;

        // Level 0: always listen for errors
        const audio0Events = ["abort", "error"];

        // Level 1: standard audio lifecycle events
        const audio1Events = [
            "loadstart", "suspend", "emptied", "stalled", "loadedmetadata",
            "loadeddata", "canplay", "canplaythrough", "playing", "waiting",
            "seeking", "seeked", "ended", "durationchange", "timeupdate",
            "play", "pause", "ratechange",
        ];

        // Level 2: verbose events
        const audio2Events = ["progress", "resize", "volumechange"];

        const debugHandler = (e: Event): void =>
        {
            this.logPlaybackDebugEvent(e.type);
        };

        for (const name of audio0Events)
        {
            audio.addEventListener(name, debugHandler);
        }

        if (PLAYBACK_DEBUG > 0)
        {
            for (const name of audio1Events)
            {
                audio.addEventListener(name, debugHandler);
            }
        }

        if (PLAYBACK_DEBUG > 1)
        {
            for (const name of audio2Events)
            {
                audio.addEventListener(name, debugHandler);
            }
        }
    }

    // -----------------------------------------------------------------------
    // MediaSource listener cleanup
    // -----------------------------------------------------------------------

    private removeMediaSourceListeners(): void
    {
        if (this.mediaSource)
        {
            this.mediaSource.removeEventListener('sourceopen', this.onSourceOpen, false);
            this.mediaSource.removeEventListener('sourceended', this.onSourceEnded, false);
            this.mediaSource.removeEventListener('sourceclosed', this.onSourceClosed, false);
        }
    }

    // -----------------------------------------------------------------------
    // Cleanup
    // -----------------------------------------------------------------------

    override cleanup(): void
    {
        if (this.sourceBuffer)
        {
            this.stopPlayback();
        }
        super.cleanup();
    }
}

// ---------------------------------------------------------------------------
// Register with channel factory
// ---------------------------------------------------------------------------

registerChannelFactory(SpiceChannel.PLAYBACK, SpicePlaybackConn);
