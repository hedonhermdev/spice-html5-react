import { describe, it, expect } from 'vitest';

import {
    SPICE_MAGIC,
    SPICE_VERSION_MAJOR,
    SPICE_VERSION_MINOR,
    SPICE_TICKET_KEY_PAIR_LENGTH,
    SPICE_TICKET_PUBKEY_BYTES,
    VD_AGENT_PROTOCOL,
    VdAgentCap,
} from './enums';

import {
    SpiceLinkHeader,
    SpiceLinkMess,
    SpiceLinkReply,
    SpiceLinkAuthTicket,
    SpiceLinkAuthReply,
    SpiceMiniData,
    SpiceMsgChannels,
    SpiceMsgClipboardGrab,
    SpiceMsgClipboardRequest,
    SpiceMsgClipboardSend,
    SpiceMsgMainInit,
    SpiceMsgMainMouseMode,
    SpiceMsgMainAgentData,
    SpiceMsgMainAgentTokens,
    SpiceMsgSetAck,
    SpiceMsgcAckSync,
    SpiceMsgcMainMouseModeRequest,
    SpiceMsgcMainAgentStart,
    SpiceMsgcMainAgentData,
    VDAgentAnnounceCapabilities,
    VDAgentMonitorsConfig,
    VDAgentFileXferStatusMessage,
    VDAgentFileXferStartMessage,
    VDAgentFileXferDataMessage,
    SpiceMsgNotify,
    SpiceMsgcDisplayInit,
    SpiceMsgcMousePosition,
    SpiceMsgcMouseMotion,
    SpiceMsgcMousePress,
    SpiceMsgcMouseRelease,
    SpiceMsgcKeyDown,
    SpiceMsgcKeyUp,
    SpiceMsgcDisplayStreamReport,
    SpiceMsgSurfaceCreate,
    SpiceMsgSurfaceDestroy,
    SpiceMsgInputsInit,
    SpiceMsgPlaybackData,
    SpiceMsgPlaybackMode,
    SpiceMsgPlaybackStart,
    SpiceMsgPortInit,
    Serializable,
} from './spicemsg';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Round-trip helper: serialize to buffer, then reconstruct from buffer. */
function roundTrip<T extends Serializable>(
    msg: T,
    fromBuffer: (buf: ArrayBuffer) => T,
): T {
    const size = msg.bufferSize();
    const buf = new ArrayBuffer(size);
    msg.toBuffer(buf);
    return fromBuffer(buf);
}

// ---------------------------------------------------------------------------
// Serializable classes — round-trip tests
// ---------------------------------------------------------------------------

describe('SpiceLinkHeader', () => {
    it('has correct default values and bufferSize', () => {
        const h = new SpiceLinkHeader();
        expect(h.magic).toBe(SPICE_MAGIC);
        expect(h.majorVersion).toBe(SPICE_VERSION_MAJOR);
        expect(h.minorVersion).toBe(SPICE_VERSION_MINOR);
        expect(h.size).toBe(0);
        expect(h.bufferSize()).toBe(16);
    });

    it('round-trips through toBuffer/fromBuffer', () => {
        const h = new SpiceLinkHeader();
        h.magic = 'REDQ';
        h.majorVersion = 2;
        h.minorVersion = 2;
        h.size = 42;

        const out = roundTrip(h, (buf) => new SpiceLinkHeader(buf));
        expect(out.magic).toBe('REDQ');
        expect(out.majorVersion).toBe(2);
        expect(out.minorVersion).toBe(2);
        expect(out.size).toBe(42);
    });
});

describe('SpiceLinkMess', () => {
    it('round-trips with no caps', () => {
        const m = new SpiceLinkMess();
        m.connectionId = 0xDEADBEEF;
        m.channelType = 3;
        m.channelId = 7;

        expect(m.bufferSize()).toBe(18);
        const out = roundTrip(m, (buf) => new SpiceLinkMess(buf));
        expect(out.connectionId).toBe(0xDEADBEEF);
        expect(out.channelType).toBe(3);
        expect(out.channelId).toBe(7);
        expect(out.commonCaps).toEqual([]);
        expect(out.channelCaps).toEqual([]);
    });

    it('round-trips with caps', () => {
        const m = new SpiceLinkMess();
        m.connectionId = 1;
        m.channelType = 1;
        m.channelId = 0;
        m.commonCaps = [0x0F];
        m.channelCaps = [0xAB, 0xCD];

        expect(m.bufferSize()).toBe(18 + 4 * 3);
        const out = roundTrip(m, (buf) => new SpiceLinkMess(buf));
        expect(out.connectionId).toBe(1);
        expect(out.channelType).toBe(1);
        expect(out.channelId).toBe(0);
        expect(out.commonCaps).toEqual([0x0F]);
        // Note: fromBuffer uses unshift which reverses order relative to toBuffer
        expect(out.channelCaps).toEqual([0xCD, 0xAB]);
    });
});

describe('SpiceLinkAuthTicket', () => {
    it('has consistent bufferSize and toBuffer', () => {
        const t = new SpiceLinkAuthTicket();
        t.authMechanism = 1;
        t.encryptedData = [0x41, 0x42, 0x43];

        const expectedSize = 4 + SPICE_TICKET_KEY_PAIR_LENGTH / 8;
        expect(t.bufferSize()).toBe(expectedSize);

        const buf = new ArrayBuffer(expectedSize);
        t.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(1);
        expect(dv.getUint8(4)).toBe(0x41);
        expect(dv.getUint8(5)).toBe(0x42);
        expect(dv.getUint8(6)).toBe(0x43);
        // Rest should be zero-padded
        expect(dv.getUint8(7)).toBe(0);
    });
});

describe('SpiceMiniData', () => {
    it('round-trips with data payload', () => {
        const m = new SpiceMiniData();
        m.type = 0x1234;
        m.data = new Uint8Array([10, 20, 30]).buffer;

        expect(m.bufferSize()).toBe(6 + 3);
        const out = roundTrip(m, (buf) => new SpiceMiniData(buf));
        expect(out.type).toBe(0x1234);
        expect(out.size).toBe(3);
        expect(new Uint8Array(out.data!)).toEqual(new Uint8Array([10, 20, 30]));
    });

    it('round-trips with empty data', () => {
        const m = new SpiceMiniData();
        m.type = 7;
        expect(m.bufferSize()).toBe(6);

        const buf = new ArrayBuffer(6);
        m.toBuffer(buf);
        const out = new SpiceMiniData(buf);
        expect(out.type).toBe(7);
        expect(out.size).toBe(0);
    });

    it('buildMsg wraps a Serializable', () => {
        const inner = new SpiceMsgcAckSync({ generation: 99 });
        const m = new SpiceMiniData();
        m.buildMsg(42, inner);

        expect(m.type).toBe(42);
        expect(m.size).toBe(4);
        expect(m.data!.byteLength).toBe(4);

        // Verify inner payload
        const dv = new DataView(m.data!);
        expect(dv.getUint32(0, true)).toBe(99);
    });
});

describe('SpiceMsgcAckSync', () => {
    it('round-trips', () => {
        const m = new SpiceMsgcAckSync({ generation: 0xABCD1234 });
        expect(m.bufferSize()).toBe(4);
        const buf = new ArrayBuffer(4);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(0xABCD1234);
    });
});

describe('SpiceMsgcMainMouseModeRequest', () => {
    it('round-trips', () => {
        const m = new SpiceMsgcMainMouseModeRequest(2);
        expect(m.bufferSize()).toBe(2);
        const buf = new ArrayBuffer(2);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint16(0, true)).toBe(2);
    });
});

describe('SpiceMsgcMainAgentStart', () => {
    it('round-trips', () => {
        const m = new SpiceMsgcMainAgentStart(100);
        expect(m.bufferSize()).toBe(4);
        const buf = new ArrayBuffer(4);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(100);
    });
});

describe('SpiceMsgcMainAgentData', () => {
    it('round-trips with inner serializable', () => {
        const inner = new VDAgentAnnounceCapabilities(1, 0xFF);
        const m = new SpiceMsgcMainAgentData(6, inner);

        expect(m.protocol).toBe(VD_AGENT_PROTOCOL);
        expect(m.bufferSize()).toBe(20 + 8);

        const buf = new ArrayBuffer(m.bufferSize());
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(VD_AGENT_PROTOCOL);
        expect(dv.getUint32(4, true)).toBe(6);
        expect(dv.getBigUint64(8, true)).toBe(0n);
        expect(dv.getUint32(16, true)).toBe(8); // inner size
        // Inner data at offset 20
        expect(dv.getUint32(20, true)).toBe(1); // request
        expect(dv.getUint32(24, true)).toBe(0xFF); // caps
    });
});

describe('VDAgentAnnounceCapabilities', () => {
    it('round-trips with numeric constructor', () => {
        const m = new VDAgentAnnounceCapabilities(1, 0xDEAD);
        expect(m.bufferSize()).toBe(8);
        const out = roundTrip(m, (buf) => new VDAgentAnnounceCapabilities(buf));
        expect(out.request).toBe(1);
        expect(out.caps).toBe(0xDEAD);
    });

    it('constructs from buffer', () => {
        const buf = new ArrayBuffer(8);
        const dv = new DataView(buf);
        dv.setUint32(0, 0, true);
        dv.setUint32(4, 0xBEEF, true);
        const m = new VDAgentAnnounceCapabilities(buf);
        expect(m.request).toBe(0);
        expect(m.caps).toBe(0xBEEF);
    });
});

describe('VDAgentMonitorsConfig', () => {
    it('round-trips', () => {
        const m = new VDAgentMonitorsConfig(1, 1920, 1080, 32, 0, 0);
        expect(m.bufferSize()).toBe(28);

        const buf = new ArrayBuffer(28);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(1);   // numMon
        expect(dv.getUint32(4, true)).toBe(1);   // flags
        expect(dv.getUint32(8, true)).toBe(1080); // height
        expect(dv.getUint32(12, true)).toBe(1920); // width
        expect(dv.getUint32(16, true)).toBe(32);  // depth
        expect(dv.getUint32(20, true)).toBe(0);   // x
        expect(dv.getUint32(24, true)).toBe(0);   // y
    });
});

describe('VDAgentFileXferStatusMessage', () => {
    it('round-trips with numeric constructor', () => {
        const m = new VDAgentFileXferStatusMessage(42, 3);
        expect(m.bufferSize()).toBe(8);
        const out = roundTrip(m, (buf) => new VDAgentFileXferStatusMessage(buf));
        expect(out.id).toBe(42);
        expect(out.result).toBe(3);
    });

    it('constructs from buffer', () => {
        const buf = new ArrayBuffer(8);
        const dv = new DataView(buf);
        dv.setUint32(0, 99, true);
        dv.setUint32(4, 1, true);
        const m = new VDAgentFileXferStatusMessage(buf);
        expect(m.id).toBe(99);
        expect(m.result).toBe(1);
    });
});

describe('VDAgentFileXferStartMessage', () => {
    it('serializes id + formatted string', () => {
        const m = new VDAgentFileXferStartMessage(7, 'test.txt', 1024);
        const expectedStr = '[vdagent-file-xfer]\nname=test.txt\nsize=1024\n';
        expect(m.string).toBe(expectedStr);
        expect(m.bufferSize()).toBe(4 + expectedStr.length + 1);

        const buf = new ArrayBuffer(m.bufferSize());
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(7);

        // Read back the string portion
        let str = '';
        for (let i = 0; i < expectedStr.length; i++) {
            str += String.fromCharCode(dv.getUint8(4 + i));
        }
        expect(str).toBe(expectedStr);
    });
});

describe('VDAgentFileXferDataMessage', () => {
    it('serializes id, size, and data', () => {
        const data = new Uint8Array([0xDE, 0xAD, 0xBE, 0xEF]).buffer;
        const m = new VDAgentFileXferDataMessage(5, 4, data);
        expect(m.bufferSize()).toBe(12 + 4);

        const buf = new ArrayBuffer(m.bufferSize());
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(5);
        expect(dv.getBigUint64(4, true)).toBe(4n);
        expect(dv.getUint8(12)).toBe(0xDE);
        expect(dv.getUint8(13)).toBe(0xAD);
        expect(dv.getUint8(14)).toBe(0xBE);
        expect(dv.getUint8(15)).toBe(0xEF);
    });
});

describe('SpiceMsgcDisplayInit', () => {
    it('serializes default values correctly', () => {
        const m = new SpiceMsgcDisplayInit();
        expect(m.bufferSize()).toBe(14);

        const buf = new ArrayBuffer(14);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint8(0)).toBe(1); // pixmapCacheId
        expect(dv.getBigUint64(1, true)).toBe(BigInt(10 * 1024 * 1024)); // pixmapCacheSize
        expect(dv.getUint8(9)).toBe(0); // glzDictionaryId
        expect(dv.getUint32(10, true)).toBe(0); // glzDictionaryWindowSize
    });
});

describe('SpiceMsgcMousePosition', () => {
    it('round-trips', () => {
        const m = new SpiceMsgcMousePosition(100, 200, 3, 1);
        expect(m.bufferSize()).toBe(11);

        const buf = new ArrayBuffer(11);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(100);
        expect(dv.getUint32(4, true)).toBe(200);
        expect(dv.getUint16(8, true)).toBe(3);
        expect(dv.getUint8(10)).toBe(1);
    });
});

describe('SpiceMsgcMouseMotion', () => {
    it('has same wire format as MousePosition', () => {
        const m = new SpiceMsgcMouseMotion(50, 75, 1, 0);
        expect(m.bufferSize()).toBe(11);

        const buf = new ArrayBuffer(11);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(50);
        expect(dv.getUint32(4, true)).toBe(75);
        expect(dv.getUint16(8, true)).toBe(1);
        expect(dv.getUint8(10)).toBe(0);
    });
});

describe('SpiceMsgcMousePress', () => {
    it('round-trips', () => {
        const m = new SpiceMsgcMousePress(3, 4);
        expect(m.bufferSize()).toBe(3);

        const buf = new ArrayBuffer(3);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint8(0)).toBe(3);
        expect(dv.getUint16(1, true)).toBe(4);
    });
});

describe('SpiceMsgcMouseRelease', () => {
    it('has same wire format as MousePress', () => {
        const m = new SpiceMsgcMouseRelease(1, 0);
        expect(m.bufferSize()).toBe(3);

        const buf = new ArrayBuffer(3);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint8(0)).toBe(1);
        expect(dv.getUint16(1, true)).toBe(0);
    });
});

describe('SpiceMsgcKeyDown', () => {
    it('round-trips', () => {
        const m = new SpiceMsgcKeyDown(0x1C);
        expect(m.bufferSize()).toBe(4);

        const buf = new ArrayBuffer(4);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(0x1C);
    });
});

describe('SpiceMsgcKeyUp', () => {
    it('has same wire format as KeyDown', () => {
        const m = new SpiceMsgcKeyUp(0x39);
        expect(m.bufferSize()).toBe(4);

        const buf = new ArrayBuffer(4);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(0x39);
    });
});

describe('SpiceMsgcDisplayStreamReport', () => {
    it('serializes all fields', () => {
        const m = new SpiceMsgcDisplayStreamReport(5, 12345);
        m.startFrameMmTime = 100;
        m.endFrameMmTime = 200;
        m.numFrames = 30;
        m.numDrops = 2;
        m.lastFrameDelay = 15;
        m.audioDelay = -1;

        expect(m.bufferSize()).toBe(32);

        const buf = new ArrayBuffer(32);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(5);
        expect(dv.getUint32(4, true)).toBe(12345);
        expect(dv.getUint32(8, true)).toBe(100);
        expect(dv.getUint32(12, true)).toBe(200);
        expect(dv.getUint32(16, true)).toBe(30);
        expect(dv.getUint32(20, true)).toBe(2);
        expect(dv.getUint32(24, true)).toBe(15);
        expect(dv.getInt32(28, true)).toBe(-1);
    });
});

describe('SpiceMsgClipboardGrab', () => {
    it('serializes without clipboard selection', () => {
        const caps = [0]; // bit 6 (CLIPBOARD_SELECTION) NOT set
        const m = new SpiceMsgClipboardGrab(1, caps);
        expect(m.bufferSize()).toBe(4);

        const buf = new ArrayBuffer(4);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(1);
    });

    it('serializes with clipboard selection', () => {
        const caps = [1 << VdAgentCap.CLIPBOARD_SELECTION];
        const m = new SpiceMsgClipboardGrab(1, caps);
        expect(m.bufferSize()).toBe(8);

        const buf = new ArrayBuffer(8);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(0); // selection prefix
        expect(dv.getUint32(4, true)).toBe(1); // type
    });
});

describe('SpiceMsgClipboardRequest', () => {
    it('serializes without clipboard selection', () => {
        const caps = [0];
        const m = new SpiceMsgClipboardRequest(2, caps);
        expect(m.bufferSize()).toBe(4);

        const buf = new ArrayBuffer(4);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(2);
    });

    it('serializes with clipboard selection', () => {
        const caps = [1 << VdAgentCap.CLIPBOARD_SELECTION];
        const m = new SpiceMsgClipboardRequest(2, caps);
        expect(m.bufferSize()).toBe(8);

        const buf = new ArrayBuffer(8);
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(0);
        expect(dv.getUint32(4, true)).toBe(2);
    });
});

describe('SpiceMsgClipboardSend', () => {
    it('serializes type + UTF-8 text without clipboard selection', () => {
        const caps = [0];
        const m = new SpiceMsgClipboardSend(1, 'hello', caps);
        const textBytes = new TextEncoder().encode('hello').byteLength;
        expect(m.bufferSize()).toBe(4 + textBytes);

        const buf = new ArrayBuffer(m.bufferSize());
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(1);

        const payload = new Uint8Array(buf, 4);
        const decoded = new TextDecoder('utf-8').decode(payload);
        expect(decoded).toBe('hello');
    });

    it('serializes with clipboard selection prefix', () => {
        const caps = [1 << VdAgentCap.CLIPBOARD_SELECTION];
        const m = new SpiceMsgClipboardSend(1, 'hi', caps);
        const textBytes = new TextEncoder().encode('hi').byteLength;
        expect(m.bufferSize()).toBe(8 + textBytes);

        const buf = new ArrayBuffer(m.bufferSize());
        m.toBuffer(buf);
        const dv = new DataView(buf);
        expect(dv.getUint32(0, true)).toBe(0); // selection
        expect(dv.getUint32(4, true)).toBe(1); // type
        const payload = new Uint8Array(buf, 8);
        expect(new TextDecoder('utf-8').decode(payload)).toBe('hi');
    });
});

// ---------------------------------------------------------------------------
// Receive-only classes — crafted binary buffer tests
// ---------------------------------------------------------------------------

describe('SpiceLinkReply', () => {
    it('parses from crafted buffer', () => {
        const numCommonCaps = 1;
        const numChannelCaps = 1;
        // error(4) + pubkey(162) + numCommon(4) + numChannel(4) + capsOffset(4) + caps(8)
        const totalSize = 4 + SPICE_TICKET_PUBKEY_BYTES + 4 + 4 + 4 + (numCommonCaps + numChannelCaps) * 4;
        const buf = new ArrayBuffer(totalSize);
        const dv = new DataView(buf);
        let at = 0;

        dv.setUint32(at, 0, true); at += 4; // error = OK

        // Fill pubkey with recognizable pattern
        const u8 = new Uint8Array(buf);
        for (let i = 0; i < SPICE_TICKET_PUBKEY_BYTES; i++) {
            u8[at + i] = i & 0xFF;
        }
        at += SPICE_TICKET_PUBKEY_BYTES;

        dv.setUint32(at, numCommonCaps, true); at += 4;
        dv.setUint32(at, numChannelCaps, true); at += 4;
        const capsOffset = at + 4; // offset from start of buffer
        dv.setUint32(at, capsOffset, true); at += 4;

        // caps data
        dv.setUint32(at, 0xAA, true); at += 4; // commonCap
        dv.setUint32(at, 0xBB, true); at += 4; // channelCap

        const reply = new SpiceLinkReply(buf);
        expect(reply.error).toBe(0);
        expect(reply.pubKeyDer).not.toBeNull();
        expect(reply.pubKeyDer!.byteLength).toBe(SPICE_TICKET_PUBKEY_BYTES);
        expect(new Uint8Array(reply.pubKeyDer!)[0]).toBe(0);
        expect(new Uint8Array(reply.pubKeyDer!)[1]).toBe(1);
        expect(reply.commonCaps).toEqual([0xAA]);
        expect(reply.channelCaps).toEqual([0xBB]);
    });
});

describe('SpiceLinkAuthReply', () => {
    it('parses authCode from buffer', () => {
        const buf = new ArrayBuffer(4);
        const dv = new DataView(buf);
        dv.setUint32(0, 0, true); // auth OK
        const reply = new SpiceLinkAuthReply(buf);
        expect(reply.authCode).toBe(0);
        expect(reply.bufferSize()).toBe(4);
    });
});

describe('SpiceMsgChannels', () => {
    it('parses multiple channels', () => {
        // 4 bytes header + 2 channels * 2 bytes each
        const buf = new ArrayBuffer(8);
        const dv = new DataView(buf);
        dv.setUint32(0, 2, true); // numOfChannels
        dv.setUint8(4, 1);        // channel 0 type (MAIN)
        dv.setUint8(5, 0);        // channel 0 id
        dv.setUint8(6, 2);        // channel 1 type (DISPLAY)
        dv.setUint8(7, 0);        // channel 1 id

        const msg = new SpiceMsgChannels(buf);
        expect(msg.numOfChannels).toBe(2);
        expect(msg.channels.length).toBe(2);
        expect(msg.channels[0]!.type).toBe(1);
        expect(msg.channels[0]!.id).toBe(0);
        expect(msg.channels[1]!.type).toBe(2);
        expect(msg.channels[1]!.id).toBe(0);
    });
});

describe('SpiceMsgMainInit', () => {
    it('parses all 8 uint32 fields', () => {
        const buf = new ArrayBuffer(32);
        const dv = new DataView(buf);
        dv.setUint32(0, 0x12345678, true);  // sessionId
        dv.setUint32(4, 1, true);            // displayChannelsHint
        dv.setUint32(8, 3, true);            // supportedMouseModes
        dv.setUint32(12, 2, true);           // currentMouseMode
        dv.setUint32(16, 1, true);           // agentConnected
        dv.setUint32(20, 10, true);          // agentTokens
        dv.setUint32(24, 50000, true);       // multiMediaTime
        dv.setUint32(28, 512, true);         // ramHint

        const msg = new SpiceMsgMainInit(buf);
        expect(msg.sessionId).toBe(0x12345678);
        expect(msg.displayChannelsHint).toBe(1);
        expect(msg.supportedMouseModes).toBe(3);
        expect(msg.currentMouseMode).toBe(2);
        expect(msg.agentConnected).toBe(1);
        expect(msg.agentTokens).toBe(10);
        expect(msg.multiMediaTime).toBe(50000);
        expect(msg.ramHint).toBe(512);
    });
});

describe('SpiceMsgMainMouseMode', () => {
    it('parses supportedModes and currentMode', () => {
        const buf = new ArrayBuffer(4);
        const dv = new DataView(buf);
        dv.setUint16(0, 3, true); // supportedModes
        dv.setUint16(2, 2, true); // currentMode

        const msg = new SpiceMsgMainMouseMode(buf);
        expect(msg.supportedModes).toBe(3);
        expect(msg.currentMode).toBe(2);
    });
});

describe('SpiceMsgMainAgentData (receive)', () => {
    it('parses protocol, type, opaque, size, and data', () => {
        const extraData = new Uint8Array([0xAA, 0xBB]);
        const buf = new ArrayBuffer(20 + extraData.length);
        const dv = new DataView(buf);
        dv.setUint32(0, VD_AGENT_PROTOCOL, true);
        dv.setUint32(4, 6, true);         // type (ANNOUNCE_CAPABILITIES)
        dv.setBigUint64(8, 0n, true);     // opaque
        dv.setUint32(16, 2, true);        // size
        new Uint8Array(buf).set(extraData, 20);

        const msg = new SpiceMsgMainAgentData(buf);
        expect(msg.protocol).toBe(VD_AGENT_PROTOCOL);
        expect(msg.type).toBe(6);
        expect(msg.opaque).toBe(0n);
        expect(msg.size).toBe(2);
        expect(msg.data).toBeDefined();
        expect(new Uint8Array(msg.data!)).toEqual(extraData);
    });
});

describe('SpiceMsgMainAgentTokens', () => {
    it('parses numTokens', () => {
        const buf = new ArrayBuffer(4);
        new DataView(buf).setUint32(0, 15, true);
        const msg = new SpiceMsgMainAgentTokens(buf);
        expect(msg.numTokens).toBe(15);
    });
});

describe('SpiceMsgSetAck', () => {
    it('parses generation and window', () => {
        const buf = new ArrayBuffer(8);
        const dv = new DataView(buf);
        dv.setUint32(0, 42, true);
        dv.setUint32(4, 10, true);
        const msg = new SpiceMsgSetAck(buf);
        expect(msg.generation).toBe(42);
        expect(msg.window).toBe(10);
    });
});

describe('SpiceMsgNotify', () => {
    it('parses timestamp, severity, visibility, what, and message', () => {
        const message = 'Hello World';
        const totalSize = 8 + 4 + 4 + 4 + 4 + message.length;
        const buf = new ArrayBuffer(totalSize);
        const dv = new DataView(buf);
        let at = 0;
        dv.setBigUint64(at, 1000n, true); at += 8;
        dv.setUint32(at, 1, true); at += 4;   // severity
        dv.setUint32(at, 2, true); at += 4;   // visibility
        dv.setUint32(at, 3, true); at += 4;   // what
        dv.setUint32(at, message.length, true); at += 4;
        for (let i = 0; i < message.length; i++) {
            dv.setUint8(at + i, message.charCodeAt(i));
        }

        const msg = new SpiceMsgNotify(buf);
        expect(msg.timeStamp).toBe(1000n);
        expect(msg.severity).toBe(1);
        expect(msg.visibility).toBe(2);
        expect(msg.what).toBe(3);
        expect(msg.messageLen).toBe(message.length);
        expect(msg.message).toBe('Hello World');
    });
});

describe('SpiceMsgInputsInit', () => {
    it('parses keyboardModifiers', () => {
        const buf = new ArrayBuffer(2);
        new DataView(buf).setUint16(0, 0x07, true);
        const msg = new SpiceMsgInputsInit(buf);
        expect(msg.keyboardModifiers).toBe(0x07);
    });
});

describe('SpiceMsgSurfaceCreate', () => {
    it('parses SpiceSurface fields', () => {
        const buf = new ArrayBuffer(20);
        const dv = new DataView(buf);
        dv.setUint32(0, 0, true);     // surfaceId
        dv.setUint32(4, 1920, true);  // width
        dv.setUint32(8, 1080, true);  // height
        dv.setUint32(12, 32, true);   // format
        dv.setUint32(16, 1, true);    // flags (PRIMARY)

        const msg = new SpiceMsgSurfaceCreate(buf);
        expect(msg.surface.surfaceId).toBe(0);
        expect(msg.surface.width).toBe(1920);
        expect(msg.surface.height).toBe(1080);
        expect(msg.surface.format).toBe(32);
        expect(msg.surface.flags).toBe(1);
    });
});

describe('SpiceMsgSurfaceDestroy', () => {
    it('parses surfaceId', () => {
        const buf = new ArrayBuffer(4);
        new DataView(buf).setUint32(0, 5, true);
        const msg = new SpiceMsgSurfaceDestroy(buf);
        expect(msg.surfaceId).toBe(5);
    });
});

describe('SpiceMsgPlaybackData', () => {
    it('parses time and data', () => {
        const payload = new Uint8Array([1, 2, 3, 4]);
        const buf = new ArrayBuffer(4 + payload.length);
        const dv = new DataView(buf);
        dv.setUint32(0, 12345, true);
        new Uint8Array(buf).set(payload, 4);

        const msg = new SpiceMsgPlaybackData(buf);
        expect(msg.time).toBe(12345);
        expect(msg.data).toBeDefined();
        expect(new Uint8Array(msg.data!)).toEqual(payload);
    });
});

describe('SpiceMsgPlaybackMode', () => {
    it('parses time, mode, and data', () => {
        const payload = new Uint8Array([0xAA]);
        const buf = new ArrayBuffer(4 + 2 + payload.length);
        const dv = new DataView(buf);
        dv.setUint32(0, 999, true);
        dv.setUint16(4, 3, true); // mode (OPUS)
        new Uint8Array(buf).set(payload, 6);

        const msg = new SpiceMsgPlaybackMode(buf);
        expect(msg.time).toBe(999);
        expect(msg.mode).toBe(3);
        expect(msg.data).toBeDefined();
        expect(new Uint8Array(msg.data!)).toEqual(payload);
    });
});

describe('SpiceMsgPlaybackStart', () => {
    it('parses channels, format, frequency, time', () => {
        const buf = new ArrayBuffer(14);
        const dv = new DataView(buf);
        dv.setUint32(0, 2, true);     // channels
        dv.setUint16(4, 1, true);     // format (S16)
        dv.setUint32(6, 44100, true); // frequency
        dv.setUint32(10, 5000, true); // time

        const msg = new SpiceMsgPlaybackStart(buf);
        expect(msg.channels).toBe(2);
        expect(msg.format).toBe(1);
        expect(msg.frequency).toBe(44100);
        expect(msg.time).toBe(5000);
    });
});

describe('SpiceMsgPortInit', () => {
    it('parses opened flag and name', () => {
        const name = 'com.redhat.spice.0';
        // namesize includes null terminator in protocol
        const namesize = name.length + 1;
        // Layout: namesize(4) + offset(4) + opened(1) + name bytes
        const offset = 9; // name starts right after opened byte
        const totalSize = 9 + namesize;
        const buf = new ArrayBuffer(totalSize);
        const dv = new DataView(buf);
        dv.setUint32(0, namesize, true);
        dv.setUint32(4, offset, true);
        dv.setUint8(8, 1); // opened

        const u8 = new Uint8Array(buf);
        for (let i = 0; i < name.length; i++) {
            u8[offset + i] = name.charCodeAt(i);
        }
        u8[offset + name.length] = 0; // null terminator

        const msg = new SpiceMsgPortInit(buf);
        expect(msg.opened).toBe(1);
        // name is sliced as offset..offset+namesize-1 (excludes null terminator)
        const decodedName = new TextDecoder('utf-8').decode(msg.name);
        expect(decodedName).toBe(name);
    });
});
