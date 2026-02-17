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
**  spicemsg.ts
**      TypeScript classes for SPICE protocol messages.
**      Faithfully converted from spicemsg.js using ES6 class syntax,
**      standard DataView (replacing the SpiceDataView polyfill), and
**      BigInt for 64-bit fields.
**--------------------------------------------------------------------------*/

import {
    SPICE_MAGIC,
    SPICE_VERSION_MAJOR,
    SPICE_VERSION_MINOR,
    SPICE_TICKET_KEY_PAIR_LENGTH,
    SPICE_TICKET_PUBKEY_BYTES,
    VD_AGENT_PROTOCOL,
    VdAgentCap,
    SpiceMouseButton,
    SpiceMouseButtonMask,
} from './enums';

import {
    SpiceChannelId,
    SpiceRect,
    SpiceClip,
    SpiceCopy,
    SpiceFill,
    SpicePoint,
    SpiceSurface,
    SpicePoint16,
    SpiceCursor,
} from './spicetype';

// ---------------------------------------------------------------------------
// Interface for messages that can be serialized to a buffer
// ---------------------------------------------------------------------------

export interface Serializable {
    toBuffer(a: ArrayBuffer, at?: number): void;
    bufferSize(): number;
}

// ---------------------------------------------------------------------------
// Type for the RSA public key object returned by create_rsa_from_mb.
// This will be fully typed when ticket.ts is implemented (US-007).
// ---------------------------------------------------------------------------

export interface RsaKey {
    encrypt(text: string): string;
}

/**
 * Factory function type for creating RSA keys from a message buffer.
 * Registered at runtime to avoid circular dependency with ticket.ts.
 */
type RsaFromMbFactory = (mb: ArrayBuffer, at: number) => RsaKey;

let rsaFromMbFactory: RsaFromMbFactory | null = null;

/**
 * Register the RSA factory so SpiceLinkReply can create RSA key instances
 * without directly importing ticket.ts.
 */
export function registerRsaFromMbFactory(factory: RsaFromMbFactory): void {
    rsaFromMbFactory = factory;
}

// ---------------------------------------------------------------------------
// SpiceLinkHeader
// ---------------------------------------------------------------------------

export class SpiceLinkHeader implements Serializable {
    magic: string = SPICE_MAGIC;
    majorVersion: number = SPICE_VERSION_MAJOR;
    minorVersion: number = SPICE_VERSION_MINOR;
    size: number = 0;

    constructor(a?: ArrayBuffer, at?: number) {
        if (a !== undefined) {
            this.fromBuffer(a, at);
        }
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.magic = '';
        for (let i = 0; i < 4; i++) {
            this.magic += String.fromCharCode(dv.getUint8(at + i));
        }
        at += 4;

        this.majorVersion = dv.getUint32(at, true); at += 4;
        this.minorVersion = dv.getUint32(at, true); at += 4;
        this.size = dv.getUint32(at, true); at += 4;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        for (let i = 0; i < 4; i++) {
            dv.setUint8(at + i, this.magic.charCodeAt(i));
        }
        at += 4;

        dv.setUint32(at, this.majorVersion, true); at += 4;
        dv.setUint32(at, this.minorVersion, true); at += 4;
        dv.setUint32(at, this.size, true); at += 4;
    }

    bufferSize(): number {
        return 16;
    }
}

// ---------------------------------------------------------------------------
// SpiceLinkMess
// ---------------------------------------------------------------------------

export class SpiceLinkMess implements Serializable {
    connectionId: number = 0;
    channelType: number = 0;
    channelId: number = 0;
    commonCaps: number[] = [];
    channelCaps: number[] = [];

    constructor(a?: ArrayBuffer, at?: number) {
        if (a !== undefined) {
            this.fromBuffer(a, at);
        }
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const origAt = at;
        const dv = new DataView(a);
        this.connectionId = dv.getUint32(at, true); at += 4;
        this.channelType = dv.getUint8(at); at++;
        this.channelId = dv.getUint8(at); at++;
        const numCommonCaps = dv.getUint32(at, true); at += 4;
        const numChannelCaps = dv.getUint32(at, true); at += 4;
        const capsOffset = dv.getUint32(at, true); at += 4;

        at = origAt + capsOffset;
        this.commonCaps = [];
        for (let i = 0; i < numCommonCaps; i++) {
            this.commonCaps.unshift(dv.getUint32(at, true)); at += 4;
        }

        this.channelCaps = [];
        for (let i = 0; i < numChannelCaps; i++) {
            this.channelCaps.unshift(dv.getUint32(at, true)); at += 4;
        }
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const origAt = at;
        const dv = new DataView(a);
        dv.setUint32(at, this.connectionId, true); at += 4;
        dv.setUint8(at, this.channelType); at++;
        dv.setUint8(at, this.channelId); at++;
        dv.setUint32(at, this.commonCaps.length, true); at += 4;
        dv.setUint32(at, this.channelCaps.length, true); at += 4;
        dv.setUint32(at, (at - origAt) + 4, true); at += 4;

        for (let i = 0; i < this.commonCaps.length; i++) {
            dv.setUint32(at, this.commonCaps[i] ?? 0, true); at += 4;
        }

        for (let i = 0; i < this.channelCaps.length; i++) {
            dv.setUint32(at, this.channelCaps[i] ?? 0, true); at += 4;
        }
    }

    bufferSize(): number {
        return 18 + (4 * this.commonCaps.length) + (4 * this.channelCaps.length);
    }
}

// ---------------------------------------------------------------------------
// SpiceLinkReply
// ---------------------------------------------------------------------------

export class SpiceLinkReply {
    error: number = 0;
    pubKey: RsaKey | null = null;
    commonCaps: number[] = [];
    channelCaps: number[] = [];

    constructor(a?: ArrayBuffer, at?: number) {
        if (a !== undefined) {
            this.fromBuffer(a, at);
        }
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const origAt = at;
        const dv = new DataView(a);
        this.error = dv.getUint32(at, true); at += 4;

        if (!rsaFromMbFactory) {
            throw new Error('RSA factory not registered. Call registerRsaFromMbFactory() before decoding SpiceLinkReply.');
        }
        this.pubKey = rsaFromMbFactory(a, at);
        at += SPICE_TICKET_PUBKEY_BYTES;

        const numCommonCaps = dv.getUint32(at, true); at += 4;
        const numChannelCaps = dv.getUint32(at, true); at += 4;
        const capsOffset = dv.getUint32(at, true); at += 4;

        at = origAt + capsOffset;
        this.commonCaps = [];
        for (let i = 0; i < numCommonCaps; i++) {
            this.commonCaps.unshift(dv.getUint32(at, true)); at += 4;
        }

        this.channelCaps = [];
        for (let i = 0; i < numChannelCaps; i++) {
            this.channelCaps.unshift(dv.getUint32(at, true)); at += 4;
        }
    }
}

// ---------------------------------------------------------------------------
// SpiceLinkAuthTicket
// ---------------------------------------------------------------------------

export class SpiceLinkAuthTicket implements Serializable {
    authMechanism: number = 0;
    encryptedData: number[] | null = null;

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.authMechanism, true); at += 4;
        const keyBytes = SPICE_TICKET_KEY_PAIR_LENGTH / 8;
        for (let i = 0; i < keyBytes; i++) {
            if (this.encryptedData && i < this.encryptedData.length) {
                dv.setUint8(at, this.encryptedData[i] ?? 0);
            } else {
                dv.setUint8(at, 0);
            }
            at++;
        }
    }

    bufferSize(): number {
        return 4 + (SPICE_TICKET_KEY_PAIR_LENGTH / 8);
    }
}

// ---------------------------------------------------------------------------
// SpiceLinkAuthReply
// ---------------------------------------------------------------------------

export class SpiceLinkAuthReply {
    authCode: number = 0;

    constructor(a?: ArrayBuffer, at?: number) {
        if (a !== undefined) {
            this.fromBuffer(a, at);
        }
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.authCode = dv.getUint32(at, true); at += 4;
    }

    bufferSize(): number {
        return 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMiniData
// ---------------------------------------------------------------------------

export class SpiceMiniData implements Serializable {
    type: number = 0;
    size: number = 0;
    data: ArrayBuffer | undefined = undefined;

    constructor(a?: ArrayBuffer, at?: number) {
        if (a !== undefined) {
            this.fromBuffer(a, at);
        }
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.type = dv.getUint16(at, true); at += 2;
        this.size = dv.getUint32(at, true); at += 4;
        if (a.byteLength > at) {
            this.data = a.slice(at);
        }
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint16(at, this.type, true); at += 2;
        dv.setUint32(at, this.data ? this.data.byteLength : 0, true); at += 4;
        if (this.data && this.data.byteLength > 0) {
            const u8arr = new Uint8Array(this.data);
            const target = new Uint8Array(a);
            for (let i = 0; i < u8arr.length; i++, at++) {
                target[at] = u8arr[i] ?? 0;
            }
        }
    }

    buildMsg(inType: number, extra: Serializable): void {
        this.type = inType;
        this.size = extra.bufferSize();
        this.data = new ArrayBuffer(this.size);
        extra.toBuffer(this.data);
    }

    bufferSize(): number {
        if (this.data) {
            return 6 + this.data.byteLength;
        }
        return 6;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgChannels
// ---------------------------------------------------------------------------

export class SpiceMsgChannels {
    numOfChannels: number = 0;
    channels: SpiceChannelId[] = [];

    constructor(a?: ArrayBuffer, at?: number) {
        if (a !== undefined) {
            this.fromBuffer(a, at);
        }
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.numOfChannels = dv.getUint32(at, true); at += 4;
        this.channels = [];
        for (let i = 0; i < this.numOfChannels; i++) {
            const chan = new SpiceChannelId();
            at = chan.fromDataView(dv, at, a);
            this.channels.push(chan);
        }
    }
}

// ---------------------------------------------------------------------------
// Clipboard helpers
// ---------------------------------------------------------------------------

function hasClipboardSelection(caps: number[]): boolean {
    const cap0 = caps[0];
    if (cap0 === undefined) return false;
    return ((cap0 >> VdAgentCap.CLIPBOARD_SELECTION) & 1) !== 0;
}

// ---------------------------------------------------------------------------
// SpiceMsgClipboardGrab
// ---------------------------------------------------------------------------

export class SpiceMsgClipboardGrab implements Serializable {
    hasClipboardSelection: boolean;
    type: number;

    constructor(type: number, caps: number[]) {
        this.hasClipboardSelection = hasClipboardSelection(caps);
        this.type = type;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        if (this.hasClipboardSelection) {
            dv.setUint32(at, 0, true); at += 4;
        }
        dv.setUint32(at, this.type, true); at += 4;
    }

    bufferSize(): number {
        return this.hasClipboardSelection ? 8 : 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgClipboardReceive
// ---------------------------------------------------------------------------

export class SpiceMsgClipboardReceive {
    hasClipboardSelection: boolean;
    type: number;
    payload: ArrayBuffer;

    constructor(agentData: { data: ArrayBuffer }, caps: number[]) {
        this.hasClipboardSelection = hasClipboardSelection(caps);
        const dv = new DataView(agentData.data);
        let at = this.hasClipboardSelection ? 4 : 0;
        this.type = dv.getUint32(at, true); at += 4;
        this.payload = agentData.data.slice(at);
    }

    getText(): string {
        return new TextDecoder('utf-8').decode(this.payload);
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgClipboardRequest
// ---------------------------------------------------------------------------

export class SpiceMsgClipboardRequest implements Serializable {
    hasClipboardSelection: boolean;
    type: number;

    constructor(type: number, caps: number[]) {
        this.hasClipboardSelection = hasClipboardSelection(caps);
        this.type = type;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        if (this.hasClipboardSelection) {
            dv.setUint32(at, 0, true); at += 4;
        }
        dv.setUint32(at, this.type, true); at += 4;
    }

    bufferSize(): number {
        return this.hasClipboardSelection ? 8 : 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgClipboardSend
// ---------------------------------------------------------------------------

export class SpiceMsgClipboardSend implements Serializable {
    hasClipboardSelection: boolean;
    type: number;
    text: string;

    constructor(type: number, text: string, caps: number[]) {
        this.hasClipboardSelection = hasClipboardSelection(caps);
        this.type = type;
        this.text = text;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        if (this.hasClipboardSelection) {
            dv.setUint32(at, 0, true); at += 4;
        }
        dv.setUint32(at, this.type, true); at += 4;
        const payload = new TextEncoder().encode(this.text);
        new Uint8Array(a, at, payload.byteLength).set(payload); at += payload.byteLength;
    }

    bufferSize(): number {
        const payloadLength = new TextEncoder().encode(this.text).byteLength;
        return (this.hasClipboardSelection ? 8 : 4) + payloadLength;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgMainInit
// ---------------------------------------------------------------------------

export class SpiceMsgMainInit {
    sessionId: number = 0;
    displayChannelsHint: number = 0;
    supportedMouseModes: number = 0;
    currentMouseMode: number = 0;
    agentConnected: number = 0;
    agentTokens: number = 0;
    multiMediaTime: number = 0;
    ramHint: number = 0;

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.sessionId = dv.getUint32(at, true); at += 4;
        this.displayChannelsHint = dv.getUint32(at, true); at += 4;
        this.supportedMouseModes = dv.getUint32(at, true); at += 4;
        this.currentMouseMode = dv.getUint32(at, true); at += 4;
        this.agentConnected = dv.getUint32(at, true); at += 4;
        this.agentTokens = dv.getUint32(at, true); at += 4;
        this.multiMediaTime = dv.getUint32(at, true); at += 4;
        this.ramHint = dv.getUint32(at, true); at += 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgMainMouseMode
// ---------------------------------------------------------------------------

export class SpiceMsgMainMouseMode {
    supportedModes: number = 0;
    currentMode: number = 0;

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.supportedModes = dv.getUint16(at, true); at += 2;
        this.currentMode = dv.getUint16(at, true); at += 2;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgMainAgentData
// ---------------------------------------------------------------------------

export class SpiceMsgMainAgentData {
    protocol: number = 0;
    type: number = 0;
    opaque: bigint = 0n;
    size: number = 0;
    data: ArrayBuffer | undefined = undefined;

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.protocol = dv.getUint32(at, true); at += 4;
        this.type = dv.getUint32(at, true); at += 4;
        this.opaque = dv.getBigUint64(at, true); at += 8;
        this.size = dv.getUint32(at, true); at += 4;
        if (a.byteLength > at) {
            this.data = a.slice(at);
        }
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgMainAgentTokens
// ---------------------------------------------------------------------------

export class SpiceMsgMainAgentTokens {
    numTokens: number = 0;

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.numTokens = dv.getUint32(at, true); at += 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgSetAck
// ---------------------------------------------------------------------------

export class SpiceMsgSetAck {
    generation: number = 0;
    window: number = 0;

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.generation = dv.getUint32(at, true); at += 4;
        this.window = dv.getUint32(at, true); at += 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgcAckSync
// ---------------------------------------------------------------------------

export class SpiceMsgcAckSync implements Serializable {
    generation: number;

    constructor(ack: { generation: number }) {
        this.generation = ack.generation;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.generation, true); at += 4;
    }

    bufferSize(): number {
        return 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgcMainMouseModeRequest
// ---------------------------------------------------------------------------

export class SpiceMsgcMainMouseModeRequest implements Serializable {
    mode: number;

    constructor(mode: number) {
        this.mode = mode;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint16(at, this.mode, true); at += 2;
    }

    bufferSize(): number {
        return 2;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgcMainAgentStart
// ---------------------------------------------------------------------------

export class SpiceMsgcMainAgentStart implements Serializable {
    numTokens: number;

    constructor(numTokens: number) {
        this.numTokens = numTokens;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.numTokens, true); at += 4;
    }

    bufferSize(): number {
        return 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgcMainAgentData
// ---------------------------------------------------------------------------

export class SpiceMsgcMainAgentData implements Serializable {
    protocol: number;
    type: number;
    opaque: bigint = 0n;
    size: number;
    data: Serializable;

    constructor(type: number, data: Serializable) {
        this.protocol = VD_AGENT_PROTOCOL;
        this.type = type;
        this.size = data.bufferSize();
        this.data = data;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.protocol, true); at += 4;
        dv.setUint32(at, this.type, true); at += 4;
        dv.setBigUint64(at, this.opaque, true); at += 8;
        dv.setUint32(at, this.size, true); at += 4;
        this.data.toBuffer(a, at);
    }

    bufferSize(): number {
        return 4 + 4 + 8 + 4 + this.data.bufferSize();
    }
}

// ---------------------------------------------------------------------------
// VDAgentAnnounceCapabilities
// ---------------------------------------------------------------------------

export class VDAgentAnnounceCapabilities implements Serializable {
    request: number = 0;
    caps: number = 0;

    constructor(requestOrBuffer: number | ArrayBuffer, caps?: number) {
        if (typeof requestOrBuffer === 'number' && caps !== undefined) {
            this.request = requestOrBuffer;
            this.caps = caps;
        } else if (requestOrBuffer instanceof ArrayBuffer) {
            this.fromBuffer(requestOrBuffer);
        }
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.request, true); at += 4;
        dv.setUint32(at, this.caps, true); at += 4;
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): number {
        const dv = new DataView(a);
        this.request = dv.getUint32(at, true); at += 4;
        this.caps = dv.getUint32(at, true); at += 4;
        return at;
    }

    bufferSize(): number {
        return 8;
    }
}

// ---------------------------------------------------------------------------
// VDAgentMonitorsConfig
// ---------------------------------------------------------------------------

export class VDAgentMonitorsConfig implements Serializable {
    numMon: number = 1;
    flags: number;
    width: number;
    height: number;
    depth: number;
    x: number;
    y: number;

    constructor(flags: number, width: number, height: number, depth: number, x: number, y: number) {
        this.flags = flags;
        this.width = width;
        this.height = height;
        this.depth = depth;
        this.x = x;
        this.y = y;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.numMon, true); at += 4;
        dv.setUint32(at, this.flags, true); at += 4;
        dv.setUint32(at, this.height, true); at += 4;
        dv.setUint32(at, this.width, true); at += 4;
        dv.setUint32(at, this.depth, true); at += 4;
        dv.setUint32(at, this.x, true); at += 4;
        dv.setUint32(at, this.y, true); at += 4;
    }

    bufferSize(): number {
        return 28;
    }
}

// ---------------------------------------------------------------------------
// VDAgentFileXferStatusMessage
// ---------------------------------------------------------------------------

export class VDAgentFileXferStatusMessage implements Serializable {
    id: number = 0;
    result: number = 0;

    constructor(idOrBuffer: number | ArrayBuffer, result?: number) {
        if (typeof idOrBuffer === 'number' && result !== undefined) {
            this.id = idOrBuffer;
            this.result = result;
        } else if (idOrBuffer instanceof ArrayBuffer) {
            this.fromBuffer(idOrBuffer);
        }
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.id, true); at += 4;
        dv.setUint32(at, this.result, true); at += 4;
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): number {
        const dv = new DataView(a);
        this.id = dv.getUint32(at, true); at += 4;
        this.result = dv.getUint32(at, true); at += 4;
        return at;
    }

    bufferSize(): number {
        return 8;
    }
}

// ---------------------------------------------------------------------------
// VDAgentFileXferStartMessage
// ---------------------------------------------------------------------------

export class VDAgentFileXferStartMessage implements Serializable {
    id: number;
    string: string;

    constructor(id: number, name: string, size: number) {
        this.id = id;
        this.string = '[vdagent-file-xfer]\nname=' + name + '\nsize=' + size + '\n';
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.id, true); at += 4;
        for (let i = 0; i < this.string.length; i++, at++) {
            dv.setUint8(at, this.string.charCodeAt(i));
        }
    }

    bufferSize(): number {
        return 4 + this.string.length + 1;
    }
}

// ---------------------------------------------------------------------------
// VDAgentFileXferDataMessage
// ---------------------------------------------------------------------------

export class VDAgentFileXferDataMessage implements Serializable {
    id: number;
    size: number;
    data: ArrayBuffer;

    constructor(id: number, size: number, data: ArrayBuffer) {
        this.id = id;
        this.size = size;
        this.data = data;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.id, true); at += 4;
        dv.setBigUint64(at, BigInt(this.size), true); at += 8;
        if (this.data && this.data.byteLength > 0) {
            const u8arr = new Uint8Array(this.data);
            const target = new Uint8Array(a);
            for (let i = 0; i < u8arr.length; i++, at++) {
                target[at] = u8arr[i] ?? 0;
            }
        }
    }

    bufferSize(): number {
        return 12 + this.size;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgNotify
// ---------------------------------------------------------------------------

export class SpiceMsgNotify {
    timeStamp: bigint = 0n;
    severity: number = 0;
    visibility: number = 0;
    what: number = 0;
    messageLen: number = 0;
    message: string = '';

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.timeStamp = dv.getBigUint64(at, true); at += 8;
        this.severity = dv.getUint32(at, true); at += 4;
        this.visibility = dv.getUint32(at, true); at += 4;
        this.what = dv.getUint32(at, true); at += 4;
        this.messageLen = dv.getUint32(at, true); at += 4;
        this.message = '';
        for (let i = 0; i < this.messageLen; i++) {
            const c = dv.getUint8(at); at++;
            this.message += String.fromCharCode(c);
        }
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgcDisplayInit
// ---------------------------------------------------------------------------

export class SpiceMsgcDisplayInit implements Serializable {
    pixmapCacheId: number = 1;
    glzDictionaryId: number = 0;
    pixmapCacheSize: number = 10 * 1024 * 1024;
    glzDictionaryWindowSize: number = 0;

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint8(at, this.pixmapCacheId); at++;
        dv.setBigUint64(at, BigInt(this.pixmapCacheSize), true); at += 8;
        dv.setUint8(at, this.glzDictionaryId); at++;
        dv.setUint32(at, this.glzDictionaryWindowSize, true); at += 4;
    }

    bufferSize(): number {
        return 14;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgDisplayBase
// ---------------------------------------------------------------------------

export class SpiceMsgDisplayBase {
    surfaceId: number = 0;
    box: SpiceRect = new SpiceRect();
    clip: SpiceClip = new SpiceClip();

    fromDataView(dv: DataView, at: number, mb: ArrayBuffer): number {
        this.surfaceId = dv.getUint32(at, true); at += 4;
        this.box = new SpiceRect();
        at = this.box.fromDataView(dv, at, mb);
        this.clip = new SpiceClip();
        return this.clip.fromDataView(dv, at, mb);
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgDisplayDrawCopy
// ---------------------------------------------------------------------------

export class SpiceMsgDisplayDrawCopy {
    base: SpiceMsgDisplayBase = new SpiceMsgDisplayBase();
    data: SpiceCopy = new SpiceCopy();

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.base = new SpiceMsgDisplayBase();
        at = this.base.fromDataView(dv, at, a);
        this.data = new SpiceCopy();
        this.data.fromDataView(dv, at, a);
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgDisplayDrawFill
// ---------------------------------------------------------------------------

export class SpiceMsgDisplayDrawFill {
    base: SpiceMsgDisplayBase = new SpiceMsgDisplayBase();
    data: SpiceFill = new SpiceFill();

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.base = new SpiceMsgDisplayBase();
        at = this.base.fromDataView(dv, at, a);
        this.data = new SpiceFill();
        this.data.fromDataView(dv, at, a);
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgDisplayCopyBits
// ---------------------------------------------------------------------------

export class SpiceMsgDisplayCopyBits {
    base: SpiceMsgDisplayBase = new SpiceMsgDisplayBase();
    srcPos: SpicePoint = new SpicePoint();

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.base = new SpiceMsgDisplayBase();
        at = this.base.fromDataView(dv, at, a);
        this.srcPos = new SpicePoint();
        this.srcPos.fromDataView(dv, at, a);
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgSurfaceCreate
// ---------------------------------------------------------------------------

export class SpiceMsgSurfaceCreate {
    surface: SpiceSurface = new SpiceSurface();

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.surface = new SpiceSurface();
        this.surface.fromDataView(dv, at, a);
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgSurfaceDestroy
// ---------------------------------------------------------------------------

export class SpiceMsgSurfaceDestroy {
    surfaceId: number = 0;

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.surfaceId = dv.getUint32(at, true); at += 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgInputsInit
// ---------------------------------------------------------------------------

export class SpiceMsgInputsInit {
    keyboardModifiers: number = 0;

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): number {
        const dv = new DataView(a);
        this.keyboardModifiers = dv.getUint16(at, true); at += 2;
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgInputsKeyModifiers
// ---------------------------------------------------------------------------

export class SpiceMsgInputsKeyModifiers {
    keyboardModifiers: number = 0;

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): number {
        const dv = new DataView(a);
        this.keyboardModifiers = dv.getUint16(at, true); at += 2;
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgCursorInit
// ---------------------------------------------------------------------------

export class SpiceMsgCursorInit {
    position: SpicePoint16 = new SpicePoint16();
    trailLength: number = 0;
    trailFrequency: number = 0;
    visible: number = 0;
    cursor: SpiceCursor = new SpiceCursor();

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.position = new SpicePoint16();
        at = this.position.fromDataView(dv, at, a);
        this.trailLength = dv.getUint16(at, true); at += 2;
        this.trailFrequency = dv.getUint16(at, true); at += 2;
        this.visible = dv.getUint8(at); at++;
        this.cursor = new SpiceCursor();
        this.cursor.fromDataView(dv, at, a);
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgPlaybackData
// ---------------------------------------------------------------------------

export class SpiceMsgPlaybackData {
    time: number = 0;
    data: ArrayBuffer | undefined = undefined;

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): number {
        const dv = new DataView(a);
        this.time = dv.getUint32(at, true); at += 4;
        if (a.byteLength > at) {
            this.data = a.slice(at);
            at += this.data.byteLength;
        }
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgPlaybackMode
// ---------------------------------------------------------------------------

export class SpiceMsgPlaybackMode {
    time: number = 0;
    mode: number = 0;
    data: ArrayBuffer | undefined = undefined;

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): number {
        const dv = new DataView(a);
        this.time = dv.getUint32(at, true); at += 4;
        this.mode = dv.getUint16(at, true); at += 2;
        if (a.byteLength > at) {
            this.data = a.slice(at);
            at += this.data.byteLength;
        }
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgPlaybackStart
// ---------------------------------------------------------------------------

export class SpiceMsgPlaybackStart {
    channels: number = 0;
    format: number = 0;
    frequency: number = 0;
    time: number = 0;

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): number {
        const dv = new DataView(a);
        this.channels = dv.getUint32(at, true); at += 4;
        this.format = dv.getUint16(at, true); at += 2;
        this.frequency = dv.getUint32(at, true); at += 4;
        this.time = dv.getUint32(at, true); at += 4;
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgCursorSet
// ---------------------------------------------------------------------------

export class SpiceMsgCursorSet {
    position: SpicePoint16 = new SpicePoint16();
    visible: number = 0;
    cursor: SpiceCursor = new SpiceCursor();

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.position = new SpicePoint16();
        at = this.position.fromDataView(dv, at, a);
        this.visible = dv.getUint8(at); at++;
        this.cursor = new SpiceCursor();
        this.cursor.fromDataView(dv, at, a);
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgcMousePosition
//
// In the TypeScript version, this is a pure data class. The DOM event
// extraction logic that was in the original constructor is moved to the
// inputs channel (US-020/US-021) which constructs this message from
// processed event data.
// ---------------------------------------------------------------------------

export class SpiceMsgcMousePosition implements Serializable {
    x: number;
    y: number;
    buttonsState: number;
    displayId: number;

    constructor(x: number = 0, y: number = 0, buttonsState: number = 0, displayId: number = 0) {
        this.x = x;
        this.y = y;
        this.buttonsState = buttonsState;
        this.displayId = displayId;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.x, true); at += 4;
        dv.setUint32(at, this.y, true); at += 4;
        dv.setUint16(at, this.buttonsState, true); at += 2;
        dv.setUint8(at, this.displayId); at += 1;
    }

    bufferSize(): number {
        return 11;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgcMouseMotion
// ---------------------------------------------------------------------------

export class SpiceMsgcMouseMotion implements Serializable {
    x: number;
    y: number;
    buttonsState: number;
    displayId: number;

    constructor(x: number = 0, y: number = 0, buttonsState: number = 0, displayId: number = 0) {
        this.x = x;
        this.y = y;
        this.buttonsState = buttonsState;
        this.displayId = displayId;
    }

    /* Same wire format as MousePosition */
    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.x, true); at += 4;
        dv.setUint32(at, this.y, true); at += 4;
        dv.setUint16(at, this.buttonsState, true); at += 2;
        dv.setUint8(at, this.displayId); at += 1;
    }

    bufferSize(): number {
        return 11;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgcMousePress
// ---------------------------------------------------------------------------

export class SpiceMsgcMousePress implements Serializable {
    button: number;
    buttonsState: number;

    constructor(button: number = SpiceMouseButton.LEFT, buttonsState: number = SpiceMouseButtonMask.LEFT) {
        this.button = button;
        this.buttonsState = buttonsState;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint8(at, this.button); at++;
        dv.setUint16(at, this.buttonsState, true); at += 2;
    }

    bufferSize(): number {
        return 3;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgcMouseRelease
// ---------------------------------------------------------------------------

export class SpiceMsgcMouseRelease implements Serializable {
    button: number;
    buttonsState: number;

    constructor(button: number = SpiceMouseButton.LEFT, buttonsState: number = 0) {
        this.button = button;
        this.buttonsState = buttonsState;
    }

    /* Same wire format as MousePress */
    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint8(at, this.button); at++;
        dv.setUint16(at, this.buttonsState, true); at += 2;
    }

    bufferSize(): number {
        return 3;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgcKeyDown
//
// In the TypeScript version, the scancode is passed directly. The
// keycode_to_start_scan() conversion is the responsibility of the
// inputs channel (US-020).
// ---------------------------------------------------------------------------

export class SpiceMsgcKeyDown implements Serializable {
    code: number;

    constructor(code: number = 0) {
        this.code = code;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.code, true); at += 4;
    }

    bufferSize(): number {
        return 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgcKeyUp
// ---------------------------------------------------------------------------

export class SpiceMsgcKeyUp implements Serializable {
    code: number;

    constructor(code: number = 0) {
        this.code = code;
    }

    /* Same wire format as KeyDown */
    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.code, true); at += 4;
    }

    bufferSize(): number {
        return 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgDisplayStreamCreate
// ---------------------------------------------------------------------------

export class SpiceMsgDisplayStreamCreate {
    surfaceId: number = 0;
    id: number = 0;
    flags: number = 0;
    codecType: number = 0;
    stamp: bigint = 0n;
    streamWidth: number = 0;
    streamHeight: number = 0;
    srcWidth: number = 0;
    srcHeight: number = 0;
    dest: SpiceRect = new SpiceRect();
    clip: SpiceClip = new SpiceClip();

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.surfaceId = dv.getUint32(at, true); at += 4;
        this.id = dv.getUint32(at, true); at += 4;
        this.flags = dv.getUint8(at); at += 1;
        this.codecType = dv.getUint8(at); at += 1;
        this.stamp = dv.getBigUint64(at, true); at += 8;
        this.streamWidth = dv.getUint32(at, true); at += 4;
        this.streamHeight = dv.getUint32(at, true); at += 4;
        this.srcWidth = dv.getUint32(at, true); at += 4;
        this.srcHeight = dv.getUint32(at, true); at += 4;

        this.dest = new SpiceRect();
        at = this.dest.fromDataView(dv, at, a);
        this.clip = new SpiceClip();
        this.clip.fromDataView(dv, at, a);
    }
}

// ---------------------------------------------------------------------------
// SpiceStreamDataHeader
// ---------------------------------------------------------------------------

export class SpiceStreamDataHeader {
    id: number = 0;
    multiMediaTime: number = 0;

    fromDataView(dv: DataView, at: number, _mb: ArrayBuffer): number {
        this.id = dv.getUint32(at, true); at += 4;
        this.multiMediaTime = dv.getUint32(at, true); at += 4;
        return at;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgDisplayStreamData
// ---------------------------------------------------------------------------

export class SpiceMsgDisplayStreamData {
    base: SpiceStreamDataHeader = new SpiceStreamDataHeader();
    dataSize: number = 0;
    data: Uint8Array = new Uint8Array(0);

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        const u8 = new Uint8Array(a);
        this.base = new SpiceStreamDataHeader();
        at = this.base.fromDataView(dv, at, a);
        this.dataSize = dv.getUint32(at, true); at += 4;
        this.data = u8.subarray(at, at + this.dataSize);
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgDisplayStreamDataSized
// ---------------------------------------------------------------------------

export class SpiceMsgDisplayStreamDataSized {
    base: SpiceStreamDataHeader = new SpiceStreamDataHeader();
    width: number = 0;
    height: number = 0;
    dest: SpiceRect = new SpiceRect();
    dataSize: number = 0;
    data: Uint8Array = new Uint8Array(0);

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        const u8 = new Uint8Array(a);
        this.base = new SpiceStreamDataHeader();
        at = this.base.fromDataView(dv, at, a);
        this.width = dv.getUint32(at, true); at += 4;
        this.height = dv.getUint32(at, true); at += 4;
        this.dest = new SpiceRect();
        at = this.dest.fromDataView(dv, at, a);
        this.dataSize = dv.getUint32(at, true); at += 4;
        this.data = u8.subarray(at, at + this.dataSize);
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgDisplayStreamClip
// ---------------------------------------------------------------------------

export class SpiceMsgDisplayStreamClip {
    id: number = 0;
    clip: SpiceClip = new SpiceClip();

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.id = dv.getUint32(at, true); at += 4;
        this.clip = new SpiceClip();
        this.clip.fromDataView(dv, at, a);
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgDisplayStreamDestroy
// ---------------------------------------------------------------------------

export class SpiceMsgDisplayStreamDestroy {
    id: number = 0;

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.id = dv.getUint32(at, true); at += 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgDisplayStreamActivateReport
// ---------------------------------------------------------------------------

export class SpiceMsgDisplayStreamActivateReport {
    streamId: number = 0;
    uniqueId: number = 0;
    maxWindowSize: number = 0;
    timeoutMs: number = 0;

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.streamId = dv.getUint32(at, true); at += 4;
        this.uniqueId = dv.getUint32(at, true); at += 4;
        this.maxWindowSize = dv.getUint32(at, true); at += 4;
        this.timeoutMs = dv.getUint32(at, true); at += 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgcDisplayStreamReport
// ---------------------------------------------------------------------------

export class SpiceMsgcDisplayStreamReport implements Serializable {
    streamId: number;
    uniqueId: number;
    startFrameMmTime: number = 0;
    endFrameMmTime: number = 0;
    numFrames: number = 0;
    numDrops: number = 0;
    lastFrameDelay: number = 0;
    // TODO - Implement audio delay
    audioDelay: number = -1;

    constructor(streamId: number, uniqueId: number) {
        this.streamId = streamId;
        this.uniqueId = uniqueId;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        dv.setUint32(at, this.streamId, true); at += 4;
        dv.setUint32(at, this.uniqueId, true); at += 4;
        dv.setUint32(at, this.startFrameMmTime, true); at += 4;
        dv.setUint32(at, this.endFrameMmTime, true); at += 4;
        dv.setUint32(at, this.numFrames, true); at += 4;
        dv.setUint32(at, this.numDrops, true); at += 4;
        dv.setUint32(at, this.lastFrameDelay, true); at += 4;
        dv.setInt32(at, this.audioDelay, true); at += 4;
    }

    bufferSize(): number {
        return 8 * 4;
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgDisplayInvalList
// ---------------------------------------------------------------------------

export interface InvalResource {
    type: number;
    id: bigint;
}

export class SpiceMsgDisplayInvalList {
    count: number = 0;
    resources: InvalResource[] = [];

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        this.count = dv.getUint16(at, true); at += 2;
        this.resources = [];
        for (let i = 0; i < this.count; i++) {
            const type = dv.getUint8(at); at++;
            const id = dv.getBigUint64(at, true); at += 8;
            this.resources.push({ type, id });
        }
    }
}

// ---------------------------------------------------------------------------
// SpiceMsgPortInit
// ---------------------------------------------------------------------------

export class SpiceMsgPortInit {
    opened: number = 0;
    name: ArrayBuffer = new ArrayBuffer(0);

    constructor(a: ArrayBuffer, at?: number) {
        this.fromBuffer(a, at);
    }

    fromBuffer(a: ArrayBuffer, at: number = 0): void {
        const dv = new DataView(a);
        const namesize = dv.getUint32(at, true); at += 4;
        const offset = dv.getUint32(at, true); at += 4;
        this.opened = dv.getUint8(at); at += 1;
        this.name = a.slice(offset, offset + namesize - 1);
    }
}
