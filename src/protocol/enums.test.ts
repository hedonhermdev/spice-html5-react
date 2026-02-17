import { describe, it, expect } from 'vitest';
import {
    SPICE_MAGIC,
    SPICE_VERSION_MAJOR,
    SPICE_VERSION_MINOR,
    SPICE_CONNECT_TIMEOUT,
    SpiceCommonCap,
    SPICE_TICKET_KEY_PAIR_LENGTH,
    SPICE_TICKET_PUBKEY_BYTES,
    SpiceLinkErr,
    SpiceMsg,
    SpiceMsgMain,
    SpiceMsgc,
    SpiceMsgcMain,
    SpiceMsgDisplay,
    SpiceMsgcDisplay,
    SpiceMsgInputs,
    SpiceMsgcInputs,
    SpiceMsgCursor,
    SpiceMsgPlayback,
    SpiceMsgPort,
    SpiceMsgcPort,
    SpicePlaybackCap,
    SpiceMainCap,
    SpiceDisplayCap,
    SpiceAudioDataMode,
    SpiceAudioFmt,
    SpiceChannel,
    SPICE_SURFACE_FLAGS_PRIMARY,
    SpiceNotifySeverity,
    SpiceMouseMode,
    SpiceClipType,
    SpiceImageType,
    SpiceImageFlags,
    SpiceBitmapFlags,
    SpiceBitmapFmt,
    SpiceCursorFlags,
    SpiceMouseButtonMask,
    SpiceMouseButton,
    SpiceBrushType,
    SpiceSurfaceFmt,
    SpiceRopd,
    LzImageType,
    SPICE_INPUT_MOTION_ACK_BUNCH,
    SpiceCursorType,
    SpiceVideoCodecType,
    VD_AGENT_PROTOCOL,
    VD_AGENT_MAX_DATA_SIZE,
    VdAgentMsg,
    VdAgentCap,
    VdAgentFileXferStatus,
    VdAgentClipboard,
    Constants,
} from './enums';

describe('Protocol version constants', () => {
    it('should have correct magic string', () => {
        expect(SPICE_MAGIC).toBe("REDQ");
    });

    it('should have correct version numbers', () => {
        expect(SPICE_VERSION_MAJOR).toBe(2);
        expect(SPICE_VERSION_MINOR).toBe(2);
    });

    it('should have a reasonable connect timeout', () => {
        expect(SPICE_CONNECT_TIMEOUT).toBe(30000);
    });
});

describe('SpiceCommonCap', () => {
    it('should have sequential capability indices', () => {
        expect(SpiceCommonCap.PROTOCOL_AUTH_SELECTION).toBe(0);
        expect(SpiceCommonCap.AUTH_SPICE).toBe(1);
        expect(SpiceCommonCap.AUTH_SASL).toBe(2);
        expect(SpiceCommonCap.MINI_HEADER).toBe(3);
    });
});

describe('Ticket constants', () => {
    it('should have correct key pair length', () => {
        expect(SPICE_TICKET_KEY_PAIR_LENGTH).toBe(1024);
    });

    it('should have correct pubkey bytes (derived from key pair length)', () => {
        expect(SPICE_TICKET_PUBKEY_BYTES).toBe(162);
        // Verify: 1024 / 8 + 34 = 128 + 34 = 162
        expect(SPICE_TICKET_PUBKEY_BYTES).toBe(SPICE_TICKET_KEY_PAIR_LENGTH / 8 + 34);
    });
});

describe('SpiceLinkErr', () => {
    it('should have OK = 0', () => {
        expect(SpiceLinkErr.OK).toBe(0);
    });

    it('should have sequential error codes', () => {
        expect(SpiceLinkErr.ERROR).toBe(1);
        expect(SpiceLinkErr.CHANNEL_NOT_AVAILABLE).toBe(9);
    });
});

describe('Server message types', () => {
    it('should have base message types starting at 1', () => {
        expect(SpiceMsg.MIGRATE).toBe(1);
        expect(SpiceMsg.LIST).toBe(8);
    });

    it('should have Main channel messages starting at 101', () => {
        expect(SpiceMsgMain.MIGRATE_BEGIN).toBe(101);
        expect(SpiceMsgMain.INIT).toBe(103);
        expect(SpiceMsgMain.AGENT_DATA).toBe(109);
        expect(SpiceMsgMain.END).toBe(119);
    });

    it('should have Display messages starting at correct offsets', () => {
        expect(SpiceMsgDisplay.MODE).toBe(101);
        expect(SpiceMsgDisplay.STREAM_CREATE).toBe(122);
        expect(SpiceMsgDisplay.DRAW_FILL).toBe(302);
        expect(SpiceMsgDisplay.SURFACE_CREATE).toBe(314);
    });
});

describe('Client message types', () => {
    it('should have base client message types starting at 1', () => {
        expect(SpiceMsgc.ACK_SYNC).toBe(1);
        expect(SpiceMsgc.DISCONNECTING).toBe(6);
    });

    it('should have Main channel client messages', () => {
        expect(SpiceMsgcMain.CLIENT_INFO).toBe(101);
        expect(SpiceMsgcMain.ATTACH_CHANNELS).toBe(104);
    });
});

describe('SpiceChannel types', () => {
    it('should have correct channel type IDs', () => {
        expect(SpiceChannel.MAIN).toBe(1);
        expect(SpiceChannel.DISPLAY).toBe(2);
        expect(SpiceChannel.INPUTS).toBe(3);
        expect(SpiceChannel.CURSOR).toBe(4);
        expect(SpiceChannel.PLAYBACK).toBe(5);
        expect(SpiceChannel.PORT).toBe(10);
        expect(SpiceChannel.WEBDAV).toBe(11);
    });
});

describe('SpiceMouseMode', () => {
    it('should have power-of-two modes', () => {
        expect(SpiceMouseMode.SERVER).toBe(1);
        expect(SpiceMouseMode.CLIENT).toBe(2);
        expect(SpiceMouseMode.MASK).toBe(3);
    });
});

describe('SpiceImageType', () => {
    it('should have correct type values', () => {
        expect(SpiceImageType.BITMAP).toBe(0);
        expect(SpiceImageType.QUIC).toBe(1);
        expect(SpiceImageType.LZ_RGB).toBe(101);
        expect(SpiceImageType.JPEG).toBe(105);
        expect(SpiceImageType.JPEG_ALPHA).toBe(108);
    });
});

describe('SpiceBitmapFmt', () => {
    it('should have formats in increasing bit depth', () => {
        expect(SpiceBitmapFmt.INVALID).toBe(0);
        expect(SpiceBitmapFmt._1BIT_LE).toBe(1);
        expect(SpiceBitmapFmt._8BIT).toBe(5);
        expect(SpiceBitmapFmt._32BIT).toBe(8);
        expect(SpiceBitmapFmt.RGBA).toBe(9);
    });
});

describe('LzImageType', () => {
    it('should have correct LZ type values', () => {
        expect(LzImageType.INVALID).toBe(0);
        expect(LzImageType.RGB32).toBe(8);
        expect(LzImageType.RGBA).toBe(9);
        expect(LzImageType.XXXA).toBe(10);
    });
});

describe('SpiceCursorType', () => {
    it('should have cursor types starting at 0', () => {
        expect(SpiceCursorType.ALPHA).toBe(0);
        expect(SpiceCursorType.MONO).toBe(1);
        expect(SpiceCursorType.COLOR32).toBe(6);
    });
});

describe('VD Agent constants', () => {
    it('should have correct protocol version', () => {
        expect(VD_AGENT_PROTOCOL).toBe(1);
    });

    it('should have correct max data size', () => {
        expect(VD_AGENT_MAX_DATA_SIZE).toBe(2048);
    });

    it('should have agent message types', () => {
        expect(VdAgentMsg.MOUSE_STATE).toBe(1);
        expect(VdAgentMsg.CLIPBOARD).toBe(4);
        expect(VdAgentMsg.FILE_XFER_START).toBe(10);
    });

    it('should have agent capability indices', () => {
        expect(VdAgentCap.MOUSE_STATE).toBe(0);
        expect(VdAgentCap.CLIPBOARD_BY_DEMAND).toBe(5);
        expect(VdAgentCap.END).toBe(11);
    });

    it('should have file transfer status values', () => {
        expect(VdAgentFileXferStatus.CAN_SEND_DATA).toBe(0);
        expect(VdAgentFileXferStatus.SUCCESS).toBe(3);
    });

    it('should have clipboard type values', () => {
        expect(VdAgentClipboard.NONE).toBe(0);
        expect(VdAgentClipboard.UTF8_TEXT).toBe(1);
        expect(VdAgentClipboard.IMAGE_JPG).toBe(5);
    });
});

describe('Constants backward-compat object', () => {
    it('should mirror SPICE_MAGIC', () => {
        expect(Constants.SPICE_MAGIC).toBe(SPICE_MAGIC);
    });

    it('should mirror version numbers', () => {
        expect(Constants.SPICE_VERSION_MAJOR).toBe(SPICE_VERSION_MAJOR);
        expect(Constants.SPICE_VERSION_MINOR).toBe(SPICE_VERSION_MINOR);
    });

    it('should mirror channel type IDs', () => {
        expect(Constants.SPICE_CHANNEL_MAIN).toBe(SpiceChannel.MAIN);
        expect(Constants.SPICE_CHANNEL_DISPLAY).toBe(SpiceChannel.DISPLAY);
        expect(Constants.SPICE_CHANNEL_INPUTS).toBe(SpiceChannel.INPUTS);
        expect(Constants.SPICE_CHANNEL_CURSOR).toBe(SpiceChannel.CURSOR);
        expect(Constants.SPICE_CHANNEL_PLAYBACK).toBe(SpiceChannel.PLAYBACK);
    });

    it('should mirror common capabilities', () => {
        expect(Constants.SPICE_COMMON_CAP_PROTOCOL_AUTH_SELECTION).toBe(0);
        expect(Constants.SPICE_COMMON_CAP_AUTH_SPICE).toBe(1);
        expect(Constants.SPICE_COMMON_CAP_MINI_HEADER).toBe(3);
    });

    it('should mirror main message types', () => {
        expect(Constants.SPICE_MSG_MAIN_INIT).toBe(103);
        expect(Constants.SPICE_MSG_MAIN_AGENT_DATA).toBe(109);
    });

    it('should mirror image types', () => {
        expect(Constants.SPICE_IMAGE_TYPE_BITMAP).toBe(0);
        expect(Constants.SPICE_IMAGE_TYPE_QUIC).toBe(1);
        expect(Constants.SPICE_IMAGE_TYPE_LZ_RGB).toBe(101);
        expect(Constants.SPICE_IMAGE_TYPE_JPEG).toBe(105);
    });

    it('should mirror VD agent constants', () => {
        expect(Constants.VD_AGENT_PROTOCOL).toBe(1);
        expect(Constants.VD_AGENT_MAX_DATA_SIZE).toBe(2048);
        expect(Constants.VD_AGENT_CLIPBOARD).toBe(4);
    });
});
