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
**  spiceconn.ts
**      Base TypeScript class for establishing and managing a connection
**      to a SPICE server.  Converted from spiceconn.js using ES6 class
**      syntax with full type safety.
**
**      It provides core functionality to the Main, Display, Inputs,
**      Cursor, Playback, and Port channels — see main.ts for usage.
**--------------------------------------------------------------------------*/

import {
    SPICE_MAGIC,
    SPICE_CONNECT_TIMEOUT,
    SpiceCommonCap,
    SpiceLinkErr,
    SpiceMsg,
    SpiceMsgc,
    SpiceMsgcDisplay,
    SpiceChannel,
    SpiceMainCap,
    SpiceDisplayCap,
    SpicePlaybackCap,
    SpiceNotifySeverity,
} from './enums';

import {
    SpiceLinkHeader,
    SpiceLinkMess,
    SpiceLinkReply,
    SpiceLinkAuthTicket,
    SpiceLinkAuthReply,
    SpiceMiniData,
    SpiceMsgcDisplayInit,
    SpiceMsgSetAck,
    SpiceMsgcAckSync,
    SpiceMsgNotify,
    Serializable,
    RsaKey,
} from './spicemsg';

import { SpiceWireReader, WireOwner } from './wire';
import { DEBUG, hexdumpBuffer } from '../utils/debug';
import { WebmConstants } from './webm';
import { rsaEncrypt, createRsaFromMb } from './ticket';
import { registerRsaFromMbFactory } from './spicemsg';
import { RSAKey } from './thirdparty/rsa.js';

// ---------------------------------------------------------------------------
// Connection state
// ---------------------------------------------------------------------------

/**
 * Connection states for the SPICE handshake and session lifecycle.
 *
 * Flow: connecting -> start -> link -> ticket -> ready
 * Error/close transitions can happen from any state.
 */
export const ConnectionState = {
    /** WebSocket is connecting (initial state). */
    CONNECTING: 'connecting',
    /** WebSocket opened; link header sent, awaiting server link header. */
    START: 'start',
    /** Server link header received; awaiting server link reply. */
    LINK: 'link',
    /** Link reply received; ticket sent, awaiting auth reply. */
    TICKET: 'ticket',
    /** Authenticated; processing protocol messages. */
    READY: 'ready',
    /** Connection is closing (intentional close). */
    CLOSING: 'closing',
    /** An error occurred. */
    ERROR: 'error',
} as const;

export type ConnectionStateValue =
    typeof ConnectionState[keyof typeof ConnectionState];

// ---------------------------------------------------------------------------
// Configuration / options
// ---------------------------------------------------------------------------

/**
 * Options for constructing a SpiceConn instance.
 */
export interface SpiceConnOptions {
    /** WebSocket URI (e.g. "wss://host:port"). */
    uri: string;

    /** Connection ID (session ID for sub-channels; 0 for main channel). */
    connectionId?: number;

    /** SPICE channel type (from SpiceChannel.*). */
    type?: number;

    /** Channel ID (for multi-head, typically 0). */
    chanId?: number;

    /** Parent connection (for sub-channels that inherit password and messageId). */
    parent?: SpiceConn;

    /** Screen element ID for display rendering. */
    screenId?: string;

    /** Element ID for debug canvas dumps. */
    dumpId?: string;

    /** Element ID for message logging to the DOM. */
    messageId?: string;

    /** Password for SPICE ticket authentication. */
    password?: string;

    /** Error callback. */
    onerror?: (e: Error) => void;

    /** Success callback. */
    onsuccess?: (m: string) => void;

    /** Agent ready callback. */
    onagent?: () => void;
}

// ---------------------------------------------------------------------------
// SpiceConn — base connection class
// ---------------------------------------------------------------------------

/**
 * Base SPICE connection class.  Manages WebSocket lifecycle,
 * SPICE link handshake, ticket authentication, and common
 * message handling (SET_ACK, PING/PONG, NOTIFY).
 *
 * Channel-specific subclasses (Main, Display, Inputs, Cursor,
 * Playback, Port) extend this class and override
 * `processChannelMessage()` to handle their own message types.
 */
export class SpiceConn implements WireOwner {
    // -- WireOwner interface --
    ws!: WebSocket;
    connectionId: number;
    type: number;

    // -- Connection state --
    state: ConnectionStateValue = ConnectionState.CONNECTING;

    // -- Channel info --
    chanId: number;

    // -- Parent / inheritance --
    parent: SpiceConn | undefined;

    // -- Display/debug IDs --
    screenId: string | undefined;
    dumpId: string | undefined;
    messageId: string | undefined;

    // -- Authentication --
    password: string;

    // -- Callbacks --
    onerror: ((e: Error) => void) | undefined;
    onsuccess: ((m: string) => void) | undefined;
    onagent: (() => void) | undefined;

    // -- Wire reader --
    wireReader!: SpiceWireReader;

    // -- Message tracking --
    messagesSent: number = 0;

    // -- ACK tracking --
    ackWindow: number = 0;
    msgsUntilAck: number | undefined;

    // -- Link handshake state --
    replyHdr: SpiceLinkHeader | undefined;
    replyLink: SpiceLinkReply | undefined;
    authReply: SpiceLinkAuthReply | undefined;

    // -- Known-unimplemented warning suppression --
    private warnings: Record<number, boolean> = {};

    // -- Timeout handle --
    private timeout: ReturnType<typeof setTimeout> | undefined;

    constructor(options: SpiceConnOptions)
    {
        if (!options.uri)
        {
            throw new Error("You must specify a uri");
        }

        // Register the RSA factory for SpiceLinkReply deserialization.
        // Safe to call multiple times — it's an idempotent setter.
        // The factory casts RSAKey to RsaKey because RSAKey.encrypt returns
        // string|null while RsaKey.encrypt returns string.  SpiceLinkReply
        // only stores the key; actual encryption goes through rsaEncrypt()
        // which accepts RSAKey directly.
        registerRsaFromMbFactory(
            (mb: ArrayBuffer, at: number): RsaKey =>
            {
                const rsa = createRsaFromMb(mb, at);
                if (!rsa)
                {
                    throw new Error("Failed to parse RSA public key from server link reply");
                }
                // RSAKey satisfies RsaKey structurally except for the
                // encrypt return type (string|null vs string). Since we
                // never call .encrypt() through the RsaKey interface
                // (rsaEncrypt uses OAEP padding instead), the cast is safe.
                return rsa as unknown as RsaKey;
            }
        );

        this.connectionId = options.connectionId ?? 0;
        this.type = options.type ?? SpiceChannel.MAIN;
        this.chanId = options.chanId ?? 0;

        if (options.parent !== undefined)
        {
            this.parent = options.parent;
            this.messageId = options.parent.messageId;
            this.password = options.parent.password;
        }
        else
        {
            this.password = options.password ?? '';
        }

        if (options.screenId !== undefined)
        {
            this.screenId = options.screenId;
        }
        if (options.dumpId !== undefined)
        {
            this.dumpId = options.dumpId;
        }
        if (options.messageId !== undefined)
        {
            this.messageId = options.messageId;
        }
        if (options.password !== undefined)
        {
            this.password = options.password;
        }
        if (options.onerror !== undefined)
        {
            this.onerror = options.onerror;
        }
        if (options.onsuccess !== undefined)
        {
            this.onsuccess = options.onsuccess;
        }
        if (options.onagent !== undefined)
        {
            this.onagent = options.onagent;
        }

        this.ws = new WebSocket(options.uri, 'binary');

        if (!this.ws.binaryType)
        {
            throw new Error("WebSocket doesn't support binaryType.  Try a different browser.");
        }

        this.wireReader = new SpiceWireReader(this, this.processInbound.bind(this));

        this.ws.addEventListener('open', () =>
        {
            DEBUG > 0 && console.log(">> WebSockets.onopen");
            DEBUG > 0 && console.log("id " + this.connectionId + "; type " + this.type);

            this.sendHdr();
            this.wireReader.request(new SpiceLinkHeader().bufferSize());
            this.state = ConnectionState.START;
        });

        this.ws.addEventListener('error', (e: Event) =>
        {
            const target = e.target as WebSocket | null;
            if (target && 'url' in target)
            {
                this.logErr("WebSocket error: Can't connect to websocket on URL: " + target.url);
            }
            this.reportError(new Error("WebSocket error"));
        });

        this.ws.addEventListener('close', () =>
        {
            DEBUG > 0 && console.log(">> WebSockets.onclose");
            DEBUG > 0 && console.log("id " + this.connectionId + "; type " + this.type);

            if (this.state !== ConnectionState.CLOSING &&
                this.state !== ConnectionState.ERROR &&
                this.onerror !== undefined)
            {
                let err: Error;
                if (this.state === ConnectionState.CONNECTING)
                {
                    err = new Error("Connection refused.");
                }
                else if (this.state === ConnectionState.START ||
                         this.state === ConnectionState.LINK)
                {
                    err = new Error("Unexpected protocol mismatch.");
                }
                else if (this.state === ConnectionState.TICKET)
                {
                    err = new Error("Bad password.");
                }
                else
                {
                    err = new Error("Unexpected close while " + this.state);
                }

                this.onerror(err);
                this.logErr(err.toString());
            }
        });

        if (this.ws.readyState === 2 || this.ws.readyState === 3)
        {
            throw new Error("Unable to connect to " + options.uri);
        }

        this.timeout = setTimeout(() => this.handleTimeout(), SPICE_CONNECT_TIMEOUT);
    }

    // -----------------------------------------------------------------------
    // Link handshake: send header + link message
    // -----------------------------------------------------------------------

    private sendHdr(): void
    {
        const hdr = new SpiceLinkHeader();
        const msg = new SpiceLinkMess();

        msg.connectionId = this.connectionId;
        msg.channelType = this.type;
        msg.channelId = this.chanId;

        msg.commonCaps.push(
            (1 << SpiceCommonCap.PROTOCOL_AUTH_SELECTION) |
            (1 << SpiceCommonCap.MINI_HEADER)
        );

        if (msg.channelType === SpiceChannel.PLAYBACK)
        {
            let caps = 0;
            if (typeof MediaSource !== 'undefined' &&
                MediaSource.isTypeSupported(WebmConstants.SPICE_PLAYBACK_CODEC))
            {
                caps |= (1 << SpicePlaybackCap.OPUS);
            }
            msg.channelCaps.push(caps);
        }
        else if (msg.channelType === SpiceChannel.MAIN)
        {
            msg.channelCaps.push(
                (1 << SpiceMainCap.AGENT_CONNECTED_TOKENS)
            );
        }
        else if (msg.channelType === SpiceChannel.DISPLAY)
        {
            let caps = (1 << SpiceDisplayCap.SIZED_STREAM) |
                       (1 << SpiceDisplayCap.STREAM_REPORT) |
                       (1 << SpiceDisplayCap.MULTI_CODEC) |
                       (1 << SpiceDisplayCap.CODEC_MJPEG);
            if (typeof MediaSource !== 'undefined' &&
                MediaSource.isTypeSupported(WebmConstants.SPICE_VP8_CODEC))
            {
                caps |= (1 << SpiceDisplayCap.CODEC_VP8);
            }
            msg.channelCaps.push(caps);
        }

        hdr.size = msg.bufferSize();

        const mb = new ArrayBuffer(hdr.bufferSize() + msg.bufferSize());
        hdr.toBuffer(mb);
        msg.toBuffer(mb, hdr.bufferSize());

        DEBUG > 1 && console.log("Sending header:");
        DEBUG > 2 && hexdumpBuffer(mb);
        this.ws.send(mb);
    }

    // -----------------------------------------------------------------------
    // Link handshake: send ticket
    // -----------------------------------------------------------------------

    private sendTicket(ticket: number[]): void
    {
        const hdr = new SpiceLinkAuthTicket();
        hdr.authMechanism = SpiceCommonCap.AUTH_SPICE;
        hdr.encryptedData = ticket;
        const mb = new ArrayBuffer(hdr.bufferSize());

        hdr.toBuffer(mb);
        DEBUG > 1 && console.log("Sending ticket:");
        DEBUG > 2 && hexdumpBuffer(mb);
        this.ws.send(mb);
    }

    // -----------------------------------------------------------------------
    // Send a protocol message (mini-header format)
    // -----------------------------------------------------------------------

    sendMsg(msg: SpiceMiniData): void
    {
        const mb = new ArrayBuffer(msg.bufferSize());
        msg.toBuffer(mb);
        this.messagesSent++;
        DEBUG > 0 && console.log(">> hdr " + this.channelType() + " type " + msg.type + " size " + mb.byteLength);
        DEBUG > 2 && hexdumpBuffer(mb);
        this.ws.send(mb);
    }

    // -----------------------------------------------------------------------
    // Inbound data processing (wire reader callback)
    // -----------------------------------------------------------------------

    private processInbound(mb: ArrayBuffer, savedHeader: SpiceMiniData | undefined): void
    {
        DEBUG > 2 && console.log(this.type + ": processing message of size " + mb.byteLength + "; state is " + this.state);

        if (this.state === ConnectionState.READY)
        {
            if (savedHeader === undefined)
            {
                const msg = new SpiceMiniData(mb);

                if (msg.type > 500)
                {
                    if (DEBUG > 0)
                    {
                        if (typeof alert !== "undefined")
                        {
                            alert("Something has gone very wrong; we think we have message of type " + msg.type);
                        }
                    }
                }

                if (msg.size === 0)
                {
                    this.processMessage(msg);
                    this.wireReader.request(new SpiceMiniData().bufferSize());
                }
                else
                {
                    this.wireReader.request(msg.size);
                    this.wireReader.saveHeader(msg);
                }
            }
            else
            {
                savedHeader.data = mb;
                this.processMessage(savedHeader);
                this.wireReader.request(new SpiceMiniData().bufferSize());
                this.wireReader.clearHeader();
            }
        }
        else if (this.state === ConnectionState.START)
        {
            this.replyHdr = new SpiceLinkHeader(mb);
            if (this.replyHdr.magic !== SPICE_MAGIC)
            {
                this.state = ConnectionState.ERROR;
                const e = new Error('Error: magic mismatch: ' + this.replyHdr.magic);
                this.reportError(e);
            }
            else
            {
                // FIXME - Determine major/minor version requirements
                this.wireReader.request(this.replyHdr.size);
                this.state = ConnectionState.LINK;
            }
        }
        else if (this.state === ConnectionState.LINK)
        {
            this.replyLink = new SpiceLinkReply(mb);
            // FIXME - Screen the caps - require minihdr at least, right?
            if (this.replyLink.error)
            {
                this.state = ConnectionState.ERROR;
                const e = new Error('Error: reply link error ' + this.replyLink.error);
                this.reportError(e);
            }
            else
            {
                if (!this.replyLink.pubKey)
                {
                    this.state = ConnectionState.ERROR;
                    this.reportError(new Error('Error: no public key in server reply'));
                    return;
                }
                // pubKey is stored as RsaKey but is actually an RSAKey
                // instance created by the factory above.  Cast back for
                // rsaEncrypt which needs access to RSAKey internals (n, e).
                const encrypted = rsaEncrypt(
                    this.replyLink.pubKey as unknown as RSAKey,
                    this.password + String.fromCharCode(0),
                );
                if (!encrypted)
                {
                    this.state = ConnectionState.ERROR;
                    this.reportError(new Error('Error: RSA encryption failed'));
                    return;
                }
                this.sendTicket(encrypted);
                this.state = ConnectionState.TICKET;
                this.wireReader.request(new SpiceLinkAuthReply().bufferSize());
            }
        }
        else if (this.state === ConnectionState.TICKET)
        {
            this.authReply = new SpiceLinkAuthReply(mb);
            if (this.authReply.authCode === SpiceLinkErr.OK)
            {
                DEBUG > 0 && console.log(this.type + ': Connected');

                if (this.type === SpiceChannel.DISPLAY)
                {
                    // FIXME - pixmap and glz dictionary config info?
                    const dinit = new SpiceMsgcDisplayInit();
                    const reply = new SpiceMiniData();
                    reply.buildMsg(SpiceMsgcDisplay.INIT, dinit);
                    DEBUG > 0 && console.log("Request display init");
                    this.sendMsg(reply);
                }
                this.state = ConnectionState.READY;
                this.wireReader.request(new SpiceMiniData().bufferSize());
                if (this.timeout !== undefined)
                {
                    clearTimeout(this.timeout);
                    this.timeout = undefined;
                }
            }
            else
            {
                this.state = ConnectionState.ERROR;
                if (this.authReply.authCode === SpiceLinkErr.PERMISSION_DENIED)
                {
                    this.reportError(new Error("Permission denied."));
                }
                else
                {
                    this.reportError(new Error("Unexpected link error " + this.authReply.authCode));
                }
            }
        }
    }

    // -----------------------------------------------------------------------
    // Common message handling (SET_ACK, PING, NOTIFY)
    // -----------------------------------------------------------------------

    private processCommonMessages(msg: SpiceMiniData): boolean
    {
        if (msg.type === SpiceMsg.SET_ACK)
        {
            if (!msg.data)
            {
                this.logWarn("SET_ACK message with no data");
                return true;
            }
            const ack = new SpiceMsgSetAck(msg.data);
            // FIXME - what to do with generation?
            this.ackWindow = ack.window;
            DEBUG > 1 && console.log(this.type + ": set ack to " + ack.window);
            this.msgsUntilAck = this.ackWindow;
            const ackack = new SpiceMsgcAckSync(ack);
            const reply = new SpiceMiniData();
            reply.buildMsg(SpiceMsgc.ACK_SYNC, ackack);
            this.sendMsg(reply);
            return true;
        }

        if (msg.type === SpiceMsg.PING)
        {
            DEBUG > 1 && console.log("ping!");
            const pong = new SpiceMiniData();
            pong.type = SpiceMsgc.PONG;
            if (msg.data)
            {
                pong.data = msg.data.slice(0, 12);
            }
            pong.size = pong.bufferSize();
            this.sendMsg(pong);
            return true;
        }

        if (msg.type === SpiceMsg.NOTIFY)
        {
            if (!msg.data)
            {
                this.logWarn("NOTIFY message with no data");
                return true;
            }
            // FIXME - Visibility + what
            const notify = new SpiceMsgNotify(msg.data);
            if (notify.severity === SpiceNotifySeverity.ERROR)
            {
                this.logErr(notify.message);
            }
            else if (notify.severity === SpiceNotifySeverity.WARN)
            {
                this.logWarn(notify.message);
            }
            else
            {
                this.logInfo(notify.message);
            }
            return true;
        }

        return false;
    }

    // -----------------------------------------------------------------------
    // Process a complete message (common + channel-specific)
    // -----------------------------------------------------------------------

    private processMessage(msg: SpiceMiniData): boolean
    {
        const start = Date.now();
        DEBUG > 0 && console.log("<< hdr " + this.channelType() + " type " + msg.type + " size " + (msg.data && msg.data.byteLength));
        let rc = this.processCommonMessages(msg);
        if (!rc)
        {
            rc = this.processChannelMessage(msg);
            if (!rc)
            {
                this.logWarn(this.channelType() + ": Unknown message type " + msg.type + "!");
            }
        }

        if (this.msgsUntilAck !== undefined && this.ackWindow)
        {
            this.msgsUntilAck--;
            if (this.msgsUntilAck <= 0)
            {
                this.msgsUntilAck = this.ackWindow;
                const ack = new SpiceMiniData();
                ack.type = SpiceMsgc.ACK;
                this.sendMsg(ack);
                DEBUG > 1 && console.log(this.type + ": sent ack");
            }
        }

        const delta = Date.now() - start;
        if (DEBUG > 0 || delta > WebmConstants.GAP_DETECTION_THRESHOLD)
        {
            console.log("delta " + this.channelType() + ":" + msg.type + " " + delta);
        }
        return rc;
    }

    // -----------------------------------------------------------------------
    // Channel-specific message processing (override in subclasses)
    // -----------------------------------------------------------------------

    /**
     * Process a channel-specific message.  Subclasses should override
     * this method to handle their own message types.
     *
     * @param msg - The SPICE mini-data message to process
     * @returns true if the message was handled, false otherwise
     */
    protected processChannelMessage(msg: SpiceMiniData): boolean
    {
        this.logErr(this.channelType() + ": No message handlers for this channel; message " + msg.type);
        return false;
    }

    // -----------------------------------------------------------------------
    // Channel type name (for debug logging)
    // -----------------------------------------------------------------------

    channelType(): string
    {
        switch (this.type)
        {
            case SpiceChannel.MAIN:      return "main";
            case SpiceChannel.DISPLAY:   return "display";
            case SpiceChannel.INPUTS:    return "inputs";
            case SpiceChannel.CURSOR:    return "cursor";
            case SpiceChannel.PLAYBACK:  return "playback";
            case SpiceChannel.RECORD:    return "record";
            case SpiceChannel.TUNNEL:    return "tunnel";
            case SpiceChannel.SMARTCARD: return "smartcard";
            case SpiceChannel.USBREDIR:  return "usbredir";
            case SpiceChannel.PORT:      return "port";
            case SpiceChannel.WEBDAV:    return "webdav";
            default:                     return "unknown-" + this.type;
        }
    }

    // -----------------------------------------------------------------------
    // Logging
    // -----------------------------------------------------------------------

    logInfo(...args: string[]): void
    {
        const msg = args.join(" ");
        console.log(msg);
        if (this.messageId && typeof document !== "undefined")
        {
            const container = document.getElementById(this.messageId);
            if (container)
            {
                const p = document.createElement("p");
                p.appendChild(document.createTextNode(msg));
                p.className += "spice-message-info";
                container.appendChild(p);
            }
        }
    }

    logWarn(...args: string[]): void
    {
        const msg = args.join(" ");
        console.log("WARNING: " + msg);
        if (this.messageId && typeof document !== "undefined")
        {
            const container = document.getElementById(this.messageId);
            if (container)
            {
                const p = document.createElement("p");
                p.appendChild(document.createTextNode(msg));
                p.className += "spice-message-warning";
                container.appendChild(p);
            }
        }
    }

    logErr(...args: string[]): void
    {
        const msg = args.join(" ");
        console.log("ERROR: " + msg);
        if (this.messageId && typeof document !== "undefined")
        {
            const container = document.getElementById(this.messageId);
            if (container)
            {
                const p = document.createElement("p");
                p.appendChild(document.createTextNode(msg));
                p.className += "spice-message-error";
                container.appendChild(p);
            }
        }
    }

    // -----------------------------------------------------------------------
    // Known-unimplemented warning suppression
    // -----------------------------------------------------------------------

    knownUnimplemented(type: number, msg: string): void
    {
        if (!this.warnings[type] || DEBUG > 1)
        {
            let str = "";
            if (DEBUG <= 1)
            {
                str = " [ further notices suppressed ]";
            }
            this.logWarn("Unimplemented function " + type + "(" + msg + ")" + str);
            this.warnings[type] = true;
        }
    }

    // -----------------------------------------------------------------------
    // Error / success reporting
    // -----------------------------------------------------------------------

    reportError(e: Error): void
    {
        this.logErr(e.toString());
        if (this.onerror !== undefined)
        {
            this.onerror(e);
        }
        else
        {
            throw e;
        }
    }

    reportSuccess(m: string): void
    {
        if (this.onsuccess !== undefined)
        {
            this.onsuccess(m);
        }
    }

    // -----------------------------------------------------------------------
    // Cleanup / disconnect
    // -----------------------------------------------------------------------

    /**
     * Clean disconnect: close WebSocket, clear timers, detach wire reader.
     * Call this when the connection is being intentionally torn down.
     */
    cleanup(): void
    {
        if (this.timeout !== undefined)
        {
            clearTimeout(this.timeout);
            this.timeout = undefined;
        }
        if (this.wireReader)
        {
            this.wireReader.cleanup();
        }
        if (this.ws)
        {
            this.state = ConnectionState.CLOSING;
            this.ws.close();
        }
    }

    // -----------------------------------------------------------------------
    // Connection timeout
    // -----------------------------------------------------------------------

    private handleTimeout(): void
    {
        const e = new Error("Connection timed out.");
        this.reportError(e);
    }
}

export { SpiceConn as default };
