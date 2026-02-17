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
**  enums.ts
**      Constants for the SPICE protocol, organized by subsystem.
**      Faithfully converted from enums.js.
**--------------------------------------------------------------------------*/

// ---------------------------------------------------------------------------
// Protocol version and connection
// ---------------------------------------------------------------------------

export const SPICE_MAGIC = "REDQ" as const;
export const SPICE_VERSION_MAJOR = 2 as const;
export const SPICE_VERSION_MINOR = 2 as const;
export const SPICE_CONNECT_TIMEOUT = 30000;

// ---------------------------------------------------------------------------
// Common capabilities
// ---------------------------------------------------------------------------

export const SpiceCommonCap = {
    PROTOCOL_AUTH_SELECTION: 0,
    AUTH_SPICE: 1,
    AUTH_SASL: 2,
    MINI_HEADER: 3,
} as const;

// ---------------------------------------------------------------------------
// Ticket / authentication
// ---------------------------------------------------------------------------

export const SPICE_TICKET_KEY_PAIR_LENGTH = 1024 as const;
export const SPICE_TICKET_PUBKEY_BYTES = 162; // SPICE_TICKET_KEY_PAIR_LENGTH / 8 + 34

// ---------------------------------------------------------------------------
// Link errors
// ---------------------------------------------------------------------------

export const SpiceLinkErr = {
    OK: 0,
    ERROR: 1,
    INVALID_MAGIC: 2,
    INVALID_DATA: 3,
    VERSION_MISMATCH: 4,
    NEED_SECURED: 5,
    NEED_UNSECURED: 6,
    PERMISSION_DENIED: 7,
    BAD_CONNECTION_ID: 8,
    CHANNEL_NOT_AVAILABLE: 9,
} as const;

// ---------------------------------------------------------------------------
// Server messages (common / base)
// ---------------------------------------------------------------------------

export const SpiceMsg = {
    MIGRATE: 1,
    MIGRATE_DATA: 2,
    SET_ACK: 3,
    PING: 4,
    WAIT_FOR_CHANNELS: 5,
    DISCONNECTING: 6,
    NOTIFY: 7,
    LIST: 8,
} as const;

// ---------------------------------------------------------------------------
// Server messages — Main channel
// ---------------------------------------------------------------------------

export const SpiceMsgMain = {
    MIGRATE_BEGIN: 101,
    MIGRATE_CANCEL: 102,
    INIT: 103,
    CHANNELS_LIST: 104,
    MOUSE_MODE: 105,
    MULTI_MEDIA_TIME: 106,
    AGENT_CONNECTED: 107,
    AGENT_DISCONNECTED: 108,
    AGENT_DATA: 109,
    AGENT_TOKEN: 110,
    MIGRATE_SWITCH_HOST: 111,
    MIGRATE_END: 112,
    NAME: 113,
    UUID: 114,
    AGENT_CONNECTED_TOKENS: 115,
    MIGRATE_BEGIN_SEAMLESS: 116,
    MIGRATE_DST_SEAMLESS_ACK: 117,
    MIGRATE_DST_SEAMLESS_NACK: 118,
    END: 119,
} as const;

// ---------------------------------------------------------------------------
// Client messages (common / base)
// ---------------------------------------------------------------------------

export const SpiceMsgc = {
    ACK_SYNC: 1,
    ACK: 2,
    PONG: 3,
    MIGRATE_FLUSH_MARK: 4,
    MIGRATE_DATA: 5,
    DISCONNECTING: 6,
} as const;

// ---------------------------------------------------------------------------
// Client messages — Main channel
// ---------------------------------------------------------------------------

export const SpiceMsgcMain = {
    CLIENT_INFO: 101,
    MIGRATE_CONNECTED: 102,
    MIGRATE_CONNECT_ERROR: 103,
    ATTACH_CHANNELS: 104,
    MOUSE_MODE_REQUEST: 105,
    AGENT_START: 106,
    AGENT_DATA: 107,
    AGENT_TOKEN: 108,
    MIGRATE_END: 109,
    END: 110,
} as const;

// ---------------------------------------------------------------------------
// Server messages — Display channel
// ---------------------------------------------------------------------------

export const SpiceMsgDisplay = {
    MODE: 101,
    MARK: 102,
    RESET: 103,
    COPY_BITS: 104,
    INVAL_LIST: 105,
    INVAL_ALL_PIXMAPS: 106,
    INVAL_PALETTE: 107,
    INVAL_ALL_PALETTES: 108,
    STREAM_CREATE: 122,
    STREAM_DATA: 123,
    STREAM_CLIP: 124,
    STREAM_DESTROY: 125,
    STREAM_DESTROY_ALL: 126,
    DRAW_FILL: 302,
    DRAW_OPAQUE: 303,
    DRAW_COPY: 304,
    DRAW_BLEND: 305,
    DRAW_BLACKNESS: 306,
    DRAW_WHITENESS: 307,
    DRAW_INVERS: 308,
    DRAW_ROP3: 309,
    DRAW_STROKE: 310,
    DRAW_TEXT: 311,
    DRAW_TRANSPARENT: 312,
    DRAW_ALPHA_BLEND: 313,
    SURFACE_CREATE: 314,
    SURFACE_DESTROY: 315,
    STREAM_DATA_SIZED: 316,
    MONITORS_CONFIG: 317,
    DRAW_COMPOSITE: 318,
    STREAM_ACTIVATE_REPORT: 319,
} as const;

// ---------------------------------------------------------------------------
// Client messages — Display channel
// ---------------------------------------------------------------------------

export const SpiceMsgcDisplay = {
    INIT: 101,
    STREAM_REPORT: 102,
} as const;

// ---------------------------------------------------------------------------
// Server messages — Inputs channel
// ---------------------------------------------------------------------------

export const SpiceMsgInputs = {
    INIT: 101,
    KEY_MODIFIERS: 102,
    MOUSE_MOTION_ACK: 111,
} as const;

// ---------------------------------------------------------------------------
// Client messages — Inputs channel
// ---------------------------------------------------------------------------

export const SpiceMsgcInputs = {
    KEY_DOWN: 101,
    KEY_UP: 102,
    KEY_MODIFIERS: 103,
    MOUSE_MOTION: 111,
    MOUSE_POSITION: 112,
    MOUSE_PRESS: 113,
    MOUSE_RELEASE: 114,
} as const;

// ---------------------------------------------------------------------------
// Server messages — Cursor channel
// ---------------------------------------------------------------------------

export const SpiceMsgCursor = {
    INIT: 101,
    RESET: 102,
    SET: 103,
    MOVE: 104,
    HIDE: 105,
    TRAIL: 106,
    INVAL_ONE: 107,
    INVAL_ALL: 108,
} as const;

// ---------------------------------------------------------------------------
// Server messages — Playback channel
// ---------------------------------------------------------------------------

export const SpiceMsgPlayback = {
    DATA: 101,
    MODE: 102,
    START: 103,
    STOP: 104,
    VOLUME: 105,
    MUTE: 106,
    LATENCY: 107,
} as const;

// ---------------------------------------------------------------------------
// Server messages — Port / SpiceVMC channel
// ---------------------------------------------------------------------------

export const SpiceMsgPort = {
    SPICEVMC_DATA: 101,
    INIT: 201,
    EVENT: 202,
    END: 203,
} as const;

// ---------------------------------------------------------------------------
// Client messages — Port / SpiceVMC channel
// ---------------------------------------------------------------------------

export const SpiceMsgcPort = {
    SPICEVMC_DATA: 101,
    EVENT: 201,
    END: 202,
} as const;

// ---------------------------------------------------------------------------
// Playback capabilities
// ---------------------------------------------------------------------------

export const SpicePlaybackCap = {
    CELT_0_5_1: 0,
    VOLUME: 1,
    LATENCY: 2,
    OPUS: 3,
} as const;

// ---------------------------------------------------------------------------
// Main channel capabilities
// ---------------------------------------------------------------------------

export const SpiceMainCap = {
    SEMI_SEAMLESS_MIGRATE: 0,
    NAME_AND_UUID: 1,
    AGENT_CONNECTED_TOKENS: 2,
    SEAMLESS_MIGRATE: 3,
} as const;

// ---------------------------------------------------------------------------
// Display channel capabilities
// ---------------------------------------------------------------------------

export const SpiceDisplayCap = {
    SIZED_STREAM: 0,
    MONITORS_CONFIG: 1,
    COMPOSITE: 2,
    A8_SURFACE: 3,
    STREAM_REPORT: 4,
    LZ4_COMPRESSION: 5,
    PREF_COMPRESSION: 6,
    GL_SCANOUT: 7,
    MULTI_CODEC: 8,
    CODEC_MJPEG: 9,
    CODEC_VP8: 10,
} as const;

// ---------------------------------------------------------------------------
// Audio data mode
// ---------------------------------------------------------------------------

export const SpiceAudioDataMode = {
    INVALID: 0,
    RAW: 1,
    CELT_0_5_1: 2,
    OPUS: 3,
} as const;

// ---------------------------------------------------------------------------
// Audio format
// ---------------------------------------------------------------------------

export const SpiceAudioFmt = {
    INVALID: 0,
    S16: 1,
} as const;

// ---------------------------------------------------------------------------
// Channel types
// ---------------------------------------------------------------------------

export const SpiceChannel = {
    MAIN: 1,
    DISPLAY: 2,
    INPUTS: 3,
    CURSOR: 4,
    PLAYBACK: 5,
    RECORD: 6,
    TUNNEL: 7,
    SMARTCARD: 8,
    USBREDIR: 9,
    PORT: 10,
    WEBDAV: 11,
} as const;

// ---------------------------------------------------------------------------
// Surface flags
// ---------------------------------------------------------------------------

export const SPICE_SURFACE_FLAGS_PRIMARY = 1;

// ---------------------------------------------------------------------------
// Notify severity
// ---------------------------------------------------------------------------

export const SpiceNotifySeverity = {
    INFO: 0,
    WARN: 1,
    ERROR: 2,
} as const;

// ---------------------------------------------------------------------------
// Mouse mode
// ---------------------------------------------------------------------------

export const SpiceMouseMode = {
    SERVER: (1 << 0),
    CLIENT: (1 << 1),
    MASK: 0x3,
} as const;

// ---------------------------------------------------------------------------
// Clip type
// ---------------------------------------------------------------------------

export const SpiceClipType = {
    NONE: 0,
    RECTS: 1,
} as const;

// ---------------------------------------------------------------------------
// Image type
// ---------------------------------------------------------------------------

export const SpiceImageType = {
    BITMAP: 0,
    QUIC: 1,
    RESERVED: 2,
    LZ_PLT: 100,
    LZ_RGB: 101,
    GLZ_RGB: 102,
    FROM_CACHE: 103,
    SURFACE: 104,
    JPEG: 105,
    FROM_CACHE_LOSSLESS: 106,
    ZLIB_GLZ_RGB: 107,
    JPEG_ALPHA: 108,
} as const;

// ---------------------------------------------------------------------------
// Image flags
// ---------------------------------------------------------------------------

export const SpiceImageFlags = {
    CACHE_ME: (1 << 0),
    HIGH_BITS_SET: (1 << 1),
    CACHE_REPLACE_ME: (1 << 2),
} as const;

// ---------------------------------------------------------------------------
// Bitmap flags
// ---------------------------------------------------------------------------

export const SpiceBitmapFlags = {
    PAL_CACHE_ME: (1 << 0),
    PAL_FROM_CACHE: (1 << 1),
    TOP_DOWN: (1 << 2),
    MASK: 0x7,
} as const;

// ---------------------------------------------------------------------------
// Bitmap format
// ---------------------------------------------------------------------------

export const SpiceBitmapFmt = {
    INVALID: 0,
    _1BIT_LE: 1,
    _1BIT_BE: 2,
    _4BIT_LE: 3,
    _4BIT_BE: 4,
    _8BIT: 5,
    _16BIT: 6,
    _24BIT: 7,
    _32BIT: 8,
    RGBA: 9,
} as const;

// ---------------------------------------------------------------------------
// Cursor flags
// ---------------------------------------------------------------------------

export const SpiceCursorFlags = {
    NONE: (1 << 0),
    CACHE_ME: (1 << 1),
    FROM_CACHE: (1 << 2),
    MASK: 0x7,
} as const;

// ---------------------------------------------------------------------------
// Mouse button mask
// ---------------------------------------------------------------------------

export const SpiceMouseButtonMask = {
    LEFT: (1 << 0),
    MIDDLE: (1 << 1),
    RIGHT: (1 << 2),
    MASK: 0x7,
} as const;

// ---------------------------------------------------------------------------
// Mouse button
// ---------------------------------------------------------------------------

export const SpiceMouseButton = {
    INVALID: 0,
    LEFT: 1,
    MIDDLE: 2,
    RIGHT: 3,
    UP: 4,
    DOWN: 5,
} as const;

// ---------------------------------------------------------------------------
// Brush type
// ---------------------------------------------------------------------------

export const SpiceBrushType = {
    NONE: 0,
    SOLID: 1,
    PATTERN: 2,
} as const;

// ---------------------------------------------------------------------------
// Surface format
// ---------------------------------------------------------------------------

export const SpiceSurfaceFmt = {
    INVALID: 0,
    _1_A: 1,
    _8_A: 8,
    _16_555: 16,
    _32_xRGB: 32,
    _16_565: 80,
    _32_ARGB: 96,
} as const;

// ---------------------------------------------------------------------------
// Raster operation descriptor
// ---------------------------------------------------------------------------

export const SpiceRopd = {
    INVERS_SRC: (1 << 0),
    INVERS_BRUSH: (1 << 1),
    INVERS_DEST: (1 << 2),
    OP_PUT: (1 << 3),
    OP_OR: (1 << 4),
    OP_AND: (1 << 5),
    OP_XOR: (1 << 6),
    OP_BLACKNESS: (1 << 7),
    OP_WHITENESS: (1 << 8),
    OP_INVERS: (1 << 9),
    INVERS_RES: (1 << 10),
    MASK: 0x7ff,
} as const;

// ---------------------------------------------------------------------------
// LZ image type
// ---------------------------------------------------------------------------

export const LzImageType = {
    INVALID: 0,
    PLT1_LE: 1,
    PLT1_BE: 2,  // PLT stands for palette
    PLT4_LE: 3,
    PLT4_BE: 4,
    PLT8: 5,
    RGB16: 6,
    RGB24: 7,
    RGB32: 8,
    RGBA: 9,
    XXXA: 10,
} as const;

// ---------------------------------------------------------------------------
// Input motion ACK
// ---------------------------------------------------------------------------

export const SPICE_INPUT_MOTION_ACK_BUNCH = 4 as const;

// ---------------------------------------------------------------------------
// Cursor type
// ---------------------------------------------------------------------------

export const SpiceCursorType = {
    ALPHA: 0,
    MONO: 1,
    COLOR4: 2,
    COLOR8: 3,
    COLOR16: 4,
    COLOR24: 5,
    COLOR32: 6,
} as const;

// ---------------------------------------------------------------------------
// Video codec type
// ---------------------------------------------------------------------------

export const SpiceVideoCodecType = {
    MJPEG: 1,
    VP8: 2,
} as const;

// ---------------------------------------------------------------------------
// VD Agent — protocol and limits
// ---------------------------------------------------------------------------

export const VD_AGENT_PROTOCOL = 1 as const;
export const VD_AGENT_MAX_DATA_SIZE = 2048 as const;

// ---------------------------------------------------------------------------
// VD Agent — message types
// ---------------------------------------------------------------------------

export const VdAgentMsg = {
    MOUSE_STATE: 1,
    MONITORS_CONFIG: 2,
    REPLY: 3,
    CLIPBOARD: 4,
    DISPLAY_CONFIG: 5,
    ANNOUNCE_CAPABILITIES: 6,
    CLIPBOARD_GRAB: 7,
    CLIPBOARD_REQUEST: 8,
    CLIPBOARD_RELEASE: 9,
    FILE_XFER_START: 10,
    FILE_XFER_STATUS: 11,
    FILE_XFER_DATA: 12,
    CLIENT_DISCONNECTED: 13,
    MAX_CLIPBOARD: 14,
} as const;

// ---------------------------------------------------------------------------
// VD Agent — capabilities
// ---------------------------------------------------------------------------

export const VdAgentCap = {
    MOUSE_STATE: 0,
    MONITORS_CONFIG: 1,
    REPLY: 2,
    CLIPBOARD: 3,
    DISPLAY_CONFIG: 4,
    CLIPBOARD_BY_DEMAND: 5,
    CLIPBOARD_SELECTION: 6,
    SPARSE_MONITORS_CONFIG: 7,
    GUEST_LINEEND_LF: 8,
    GUEST_LINEEND_CRLF: 9,
    MAX_CLIPBOARD: 10,
    END: 11,
} as const;

// ---------------------------------------------------------------------------
// VD Agent — file transfer status
// ---------------------------------------------------------------------------

export const VdAgentFileXferStatus = {
    CAN_SEND_DATA: 0,
    CANCELLED: 1,
    ERROR: 2,
    SUCCESS: 3,
} as const;

// ---------------------------------------------------------------------------
// VD Agent — clipboard type
// ---------------------------------------------------------------------------

export const VdAgentClipboard = {
    NONE: 0,
    UTF8_TEXT: 1,
    IMAGE_PNG: 2,
    IMAGE_BMP: 3,
    IMAGE_TIFF: 4,
    IMAGE_JPG: 5,
} as const;

// ---------------------------------------------------------------------------
// Backward-compatible "Constants" object
// ---------------------------------------------------------------------------
// This aggregated object mirrors the original enums.js export shape so that
// downstream modules being migrated incrementally can continue to use
// `Constants.SPICE_*` references until they are fully converted.
// ---------------------------------------------------------------------------

export const Constants = {
    SPICE_MAGIC,
    SPICE_VERSION_MAJOR,
    SPICE_VERSION_MINOR,
    SPICE_CONNECT_TIMEOUT,

    // Common capabilities
    SPICE_COMMON_CAP_PROTOCOL_AUTH_SELECTION: SpiceCommonCap.PROTOCOL_AUTH_SELECTION,
    SPICE_COMMON_CAP_AUTH_SPICE: SpiceCommonCap.AUTH_SPICE,
    SPICE_COMMON_CAP_AUTH_SASL: SpiceCommonCap.AUTH_SASL,
    SPICE_COMMON_CAP_MINI_HEADER: SpiceCommonCap.MINI_HEADER,

    // Ticket
    SPICE_TICKET_KEY_PAIR_LENGTH,
    SPICE_TICKET_PUBKEY_BYTES,

    // Link errors
    SPICE_LINK_ERR_OK: SpiceLinkErr.OK,
    SPICE_LINK_ERR_ERROR: SpiceLinkErr.ERROR,
    SPICE_LINK_ERR_INVALID_MAGIC: SpiceLinkErr.INVALID_MAGIC,
    SPICE_LINK_ERR_INVALID_DATA: SpiceLinkErr.INVALID_DATA,
    SPICE_LINK_ERR_VERSION_MISMATCH: SpiceLinkErr.VERSION_MISMATCH,
    SPICE_LINK_ERR_NEED_SECURED: SpiceLinkErr.NEED_SECURED,
    SPICE_LINK_ERR_NEED_UNSECURED: SpiceLinkErr.NEED_UNSECURED,
    SPICE_LINK_ERR_PERMISSION_DENIED: SpiceLinkErr.PERMISSION_DENIED,
    SPICE_LINK_ERR_BAD_CONNECTION_ID: SpiceLinkErr.BAD_CONNECTION_ID,
    SPICE_LINK_ERR_CHANNEL_NOT_AVAILABLE: SpiceLinkErr.CHANNEL_NOT_AVAILABLE,

    // Server messages (common)
    SPICE_MSG_MIGRATE: SpiceMsg.MIGRATE,
    SPICE_MSG_MIGRATE_DATA: SpiceMsg.MIGRATE_DATA,
    SPICE_MSG_SET_ACK: SpiceMsg.SET_ACK,
    SPICE_MSG_PING: SpiceMsg.PING,
    SPICE_MSG_WAIT_FOR_CHANNELS: SpiceMsg.WAIT_FOR_CHANNELS,
    SPICE_MSG_DISCONNECTING: SpiceMsg.DISCONNECTING,
    SPICE_MSG_NOTIFY: SpiceMsg.NOTIFY,
    SPICE_MSG_LIST: SpiceMsg.LIST,

    // Server messages — Main
    SPICE_MSG_MAIN_MIGRATE_BEGIN: SpiceMsgMain.MIGRATE_BEGIN,
    SPICE_MSG_MAIN_MIGRATE_CANCEL: SpiceMsgMain.MIGRATE_CANCEL,
    SPICE_MSG_MAIN_INIT: SpiceMsgMain.INIT,
    SPICE_MSG_MAIN_CHANNELS_LIST: SpiceMsgMain.CHANNELS_LIST,
    SPICE_MSG_MAIN_MOUSE_MODE: SpiceMsgMain.MOUSE_MODE,
    SPICE_MSG_MAIN_MULTI_MEDIA_TIME: SpiceMsgMain.MULTI_MEDIA_TIME,
    SPICE_MSG_MAIN_AGENT_CONNECTED: SpiceMsgMain.AGENT_CONNECTED,
    SPICE_MSG_MAIN_AGENT_DISCONNECTED: SpiceMsgMain.AGENT_DISCONNECTED,
    SPICE_MSG_MAIN_AGENT_DATA: SpiceMsgMain.AGENT_DATA,
    SPICE_MSG_MAIN_AGENT_TOKEN: SpiceMsgMain.AGENT_TOKEN,
    SPICE_MSG_MAIN_MIGRATE_SWITCH_HOST: SpiceMsgMain.MIGRATE_SWITCH_HOST,
    SPICE_MSG_MAIN_MIGRATE_END: SpiceMsgMain.MIGRATE_END,
    SPICE_MSG_MAIN_NAME: SpiceMsgMain.NAME,
    SPICE_MSG_MAIN_UUID: SpiceMsgMain.UUID,
    SPICE_MSG_MAIN_AGENT_CONNECTED_TOKENS: SpiceMsgMain.AGENT_CONNECTED_TOKENS,
    SPICE_MSG_MAIN_MIGRATE_BEGIN_SEAMLESS: SpiceMsgMain.MIGRATE_BEGIN_SEAMLESS,
    SPICE_MSG_MAIN_MIGRATE_DST_SEAMLESS_ACK: SpiceMsgMain.MIGRATE_DST_SEAMLESS_ACK,
    SPICE_MSG_MAIN_MIGRATE_DST_SEAMLESS_NACK: SpiceMsgMain.MIGRATE_DST_SEAMLESS_NACK,
    SPICE_MSG_END_MAIN: SpiceMsgMain.END,

    // Client messages (common)
    SPICE_MSGC_ACK_SYNC: SpiceMsgc.ACK_SYNC,
    SPICE_MSGC_ACK: SpiceMsgc.ACK,
    SPICE_MSGC_PONG: SpiceMsgc.PONG,
    SPICE_MSGC_MIGRATE_FLUSH_MARK: SpiceMsgc.MIGRATE_FLUSH_MARK,
    SPICE_MSGC_MIGRATE_DATA: SpiceMsgc.MIGRATE_DATA,
    SPICE_MSGC_DISCONNECTING: SpiceMsgc.DISCONNECTING,

    // Client messages — Main
    SPICE_MSGC_MAIN_CLIENT_INFO: SpiceMsgcMain.CLIENT_INFO,
    SPICE_MSGC_MAIN_MIGRATE_CONNECTED: SpiceMsgcMain.MIGRATE_CONNECTED,
    SPICE_MSGC_MAIN_MIGRATE_CONNECT_ERROR: SpiceMsgcMain.MIGRATE_CONNECT_ERROR,
    SPICE_MSGC_MAIN_ATTACH_CHANNELS: SpiceMsgcMain.ATTACH_CHANNELS,
    SPICE_MSGC_MAIN_MOUSE_MODE_REQUEST: SpiceMsgcMain.MOUSE_MODE_REQUEST,
    SPICE_MSGC_MAIN_AGENT_START: SpiceMsgcMain.AGENT_START,
    SPICE_MSGC_MAIN_AGENT_DATA: SpiceMsgcMain.AGENT_DATA,
    SPICE_MSGC_MAIN_AGENT_TOKEN: SpiceMsgcMain.AGENT_TOKEN,
    SPICE_MSGC_MAIN_MIGRATE_END: SpiceMsgcMain.MIGRATE_END,
    SPICE_MSGC_END_MAIN: SpiceMsgcMain.END,

    // Server messages — Display
    SPICE_MSG_DISPLAY_MODE: SpiceMsgDisplay.MODE,
    SPICE_MSG_DISPLAY_MARK: SpiceMsgDisplay.MARK,
    SPICE_MSG_DISPLAY_RESET: SpiceMsgDisplay.RESET,
    SPICE_MSG_DISPLAY_COPY_BITS: SpiceMsgDisplay.COPY_BITS,
    SPICE_MSG_DISPLAY_INVAL_LIST: SpiceMsgDisplay.INVAL_LIST,
    SPICE_MSG_DISPLAY_INVAL_ALL_PIXMAPS: SpiceMsgDisplay.INVAL_ALL_PIXMAPS,
    SPICE_MSG_DISPLAY_INVAL_PALETTE: SpiceMsgDisplay.INVAL_PALETTE,
    SPICE_MSG_DISPLAY_INVAL_ALL_PALETTES: SpiceMsgDisplay.INVAL_ALL_PALETTES,
    SPICE_MSG_DISPLAY_STREAM_CREATE: SpiceMsgDisplay.STREAM_CREATE,
    SPICE_MSG_DISPLAY_STREAM_DATA: SpiceMsgDisplay.STREAM_DATA,
    SPICE_MSG_DISPLAY_STREAM_CLIP: SpiceMsgDisplay.STREAM_CLIP,
    SPICE_MSG_DISPLAY_STREAM_DESTROY: SpiceMsgDisplay.STREAM_DESTROY,
    SPICE_MSG_DISPLAY_STREAM_DESTROY_ALL: SpiceMsgDisplay.STREAM_DESTROY_ALL,
    SPICE_MSG_DISPLAY_DRAW_FILL: SpiceMsgDisplay.DRAW_FILL,
    SPICE_MSG_DISPLAY_DRAW_OPAQUE: SpiceMsgDisplay.DRAW_OPAQUE,
    SPICE_MSG_DISPLAY_DRAW_COPY: SpiceMsgDisplay.DRAW_COPY,
    SPICE_MSG_DISPLAY_DRAW_BLEND: SpiceMsgDisplay.DRAW_BLEND,
    SPICE_MSG_DISPLAY_DRAW_BLACKNESS: SpiceMsgDisplay.DRAW_BLACKNESS,
    SPICE_MSG_DISPLAY_DRAW_WHITENESS: SpiceMsgDisplay.DRAW_WHITENESS,
    SPICE_MSG_DISPLAY_DRAW_INVERS: SpiceMsgDisplay.DRAW_INVERS,
    SPICE_MSG_DISPLAY_DRAW_ROP3: SpiceMsgDisplay.DRAW_ROP3,
    SPICE_MSG_DISPLAY_DRAW_STROKE: SpiceMsgDisplay.DRAW_STROKE,
    SPICE_MSG_DISPLAY_DRAW_TEXT: SpiceMsgDisplay.DRAW_TEXT,
    SPICE_MSG_DISPLAY_DRAW_TRANSPARENT: SpiceMsgDisplay.DRAW_TRANSPARENT,
    SPICE_MSG_DISPLAY_DRAW_ALPHA_BLEND: SpiceMsgDisplay.DRAW_ALPHA_BLEND,
    SPICE_MSG_DISPLAY_SURFACE_CREATE: SpiceMsgDisplay.SURFACE_CREATE,
    SPICE_MSG_DISPLAY_SURFACE_DESTROY: SpiceMsgDisplay.SURFACE_DESTROY,
    SPICE_MSG_DISPLAY_STREAM_DATA_SIZED: SpiceMsgDisplay.STREAM_DATA_SIZED,
    SPICE_MSG_DISPLAY_MONITORS_CONFIG: SpiceMsgDisplay.MONITORS_CONFIG,
    SPICE_MSG_DISPLAY_DRAW_COMPOSITE: SpiceMsgDisplay.DRAW_COMPOSITE,
    SPICE_MSG_DISPLAY_STREAM_ACTIVATE_REPORT: SpiceMsgDisplay.STREAM_ACTIVATE_REPORT,

    // Client messages — Display
    SPICE_MSGC_DISPLAY_INIT: SpiceMsgcDisplay.INIT,
    SPICE_MSGC_DISPLAY_STREAM_REPORT: SpiceMsgcDisplay.STREAM_REPORT,

    // Server messages — Inputs
    SPICE_MSG_INPUTS_INIT: SpiceMsgInputs.INIT,
    SPICE_MSG_INPUTS_KEY_MODIFIERS: SpiceMsgInputs.KEY_MODIFIERS,
    SPICE_MSG_INPUTS_MOUSE_MOTION_ACK: SpiceMsgInputs.MOUSE_MOTION_ACK,

    // Client messages — Inputs
    SPICE_MSGC_INPUTS_KEY_DOWN: SpiceMsgcInputs.KEY_DOWN,
    SPICE_MSGC_INPUTS_KEY_UP: SpiceMsgcInputs.KEY_UP,
    SPICE_MSGC_INPUTS_KEY_MODIFIERS: SpiceMsgcInputs.KEY_MODIFIERS,
    SPICE_MSGC_INPUTS_MOUSE_MOTION: SpiceMsgcInputs.MOUSE_MOTION,
    SPICE_MSGC_INPUTS_MOUSE_POSITION: SpiceMsgcInputs.MOUSE_POSITION,
    SPICE_MSGC_INPUTS_MOUSE_PRESS: SpiceMsgcInputs.MOUSE_PRESS,
    SPICE_MSGC_INPUTS_MOUSE_RELEASE: SpiceMsgcInputs.MOUSE_RELEASE,

    // Server messages — Cursor
    SPICE_MSG_CURSOR_INIT: SpiceMsgCursor.INIT,
    SPICE_MSG_CURSOR_RESET: SpiceMsgCursor.RESET,
    SPICE_MSG_CURSOR_SET: SpiceMsgCursor.SET,
    SPICE_MSG_CURSOR_MOVE: SpiceMsgCursor.MOVE,
    SPICE_MSG_CURSOR_HIDE: SpiceMsgCursor.HIDE,
    SPICE_MSG_CURSOR_TRAIL: SpiceMsgCursor.TRAIL,
    SPICE_MSG_CURSOR_INVAL_ONE: SpiceMsgCursor.INVAL_ONE,
    SPICE_MSG_CURSOR_INVAL_ALL: SpiceMsgCursor.INVAL_ALL,

    // Server messages — Playback
    SPICE_MSG_PLAYBACK_DATA: SpiceMsgPlayback.DATA,
    SPICE_MSG_PLAYBACK_MODE: SpiceMsgPlayback.MODE,
    SPICE_MSG_PLAYBACK_START: SpiceMsgPlayback.START,
    SPICE_MSG_PLAYBACK_STOP: SpiceMsgPlayback.STOP,
    SPICE_MSG_PLAYBACK_VOLUME: SpiceMsgPlayback.VOLUME,
    SPICE_MSG_PLAYBACK_MUTE: SpiceMsgPlayback.MUTE,
    SPICE_MSG_PLAYBACK_LATENCY: SpiceMsgPlayback.LATENCY,

    // Server messages — Port / SpiceVMC
    SPICE_MSG_SPICEVMC_DATA: SpiceMsgPort.SPICEVMC_DATA,
    SPICE_MSG_PORT_INIT: SpiceMsgPort.INIT,
    SPICE_MSG_PORT_EVENT: SpiceMsgPort.EVENT,
    SPICE_MSG_END_PORT: SpiceMsgPort.END,

    // Client messages — Port / SpiceVMC
    SPICE_MSGC_SPICEVMC_DATA: SpiceMsgcPort.SPICEVMC_DATA,
    SPICE_MSGC_PORT_EVENT: SpiceMsgcPort.EVENT,
    SPICE_MSGC_END_PORT: SpiceMsgcPort.END,

    // Playback capabilities
    SPICE_PLAYBACK_CAP_CELT_0_5_1: SpicePlaybackCap.CELT_0_5_1,
    SPICE_PLAYBACK_CAP_VOLUME: SpicePlaybackCap.VOLUME,
    SPICE_PLAYBACK_CAP_LATENCY: SpicePlaybackCap.LATENCY,
    SPICE_PLAYBACK_CAP_OPUS: SpicePlaybackCap.OPUS,

    // Main capabilities
    SPICE_MAIN_CAP_SEMI_SEAMLESS_MIGRATE: SpiceMainCap.SEMI_SEAMLESS_MIGRATE,
    SPICE_MAIN_CAP_NAME_AND_UUID: SpiceMainCap.NAME_AND_UUID,
    SPICE_MAIN_CAP_AGENT_CONNECTED_TOKENS: SpiceMainCap.AGENT_CONNECTED_TOKENS,
    SPICE_MAIN_CAP_SEAMLESS_MIGRATE: SpiceMainCap.SEAMLESS_MIGRATE,

    // Display capabilities
    SPICE_DISPLAY_CAP_SIZED_STREAM: SpiceDisplayCap.SIZED_STREAM,
    SPICE_DISPLAY_CAP_MONITORS_CONFIG: SpiceDisplayCap.MONITORS_CONFIG,
    SPICE_DISPLAY_CAP_COMPOSITE: SpiceDisplayCap.COMPOSITE,
    SPICE_DISPLAY_CAP_A8_SURFACE: SpiceDisplayCap.A8_SURFACE,
    SPICE_DISPLAY_CAP_STREAM_REPORT: SpiceDisplayCap.STREAM_REPORT,
    SPICE_DISPLAY_CAP_LZ4_COMPRESSION: SpiceDisplayCap.LZ4_COMPRESSION,
    SPICE_DISPLAY_CAP_PREF_COMPRESSION: SpiceDisplayCap.PREF_COMPRESSION,
    SPICE_DISPLAY_CAP_GL_SCANOUT: SpiceDisplayCap.GL_SCANOUT,
    SPICE_DISPLAY_CAP_MULTI_CODEC: SpiceDisplayCap.MULTI_CODEC,
    SPICE_DISPLAY_CAP_CODEC_MJPEG: SpiceDisplayCap.CODEC_MJPEG,
    SPICE_DISPLAY_CAP_CODEC_VP8: SpiceDisplayCap.CODEC_VP8,

    // Audio data mode
    SPICE_AUDIO_DATA_MODE_INVALID: SpiceAudioDataMode.INVALID,
    SPICE_AUDIO_DATA_MODE_RAW: SpiceAudioDataMode.RAW,
    SPICE_AUDIO_DATA_MODE_CELT_0_5_1: SpiceAudioDataMode.CELT_0_5_1,
    SPICE_AUDIO_DATA_MODE_OPUS: SpiceAudioDataMode.OPUS,

    // Audio format
    SPICE_AUDIO_FMT_INVALID: SpiceAudioFmt.INVALID,
    SPICE_AUDIO_FMT_S16: SpiceAudioFmt.S16,

    // Channel types
    SPICE_CHANNEL_MAIN: SpiceChannel.MAIN,
    SPICE_CHANNEL_DISPLAY: SpiceChannel.DISPLAY,
    SPICE_CHANNEL_INPUTS: SpiceChannel.INPUTS,
    SPICE_CHANNEL_CURSOR: SpiceChannel.CURSOR,
    SPICE_CHANNEL_PLAYBACK: SpiceChannel.PLAYBACK,
    SPICE_CHANNEL_RECORD: SpiceChannel.RECORD,
    SPICE_CHANNEL_TUNNEL: SpiceChannel.TUNNEL,
    SPICE_CHANNEL_SMARTCARD: SpiceChannel.SMARTCARD,
    SPICE_CHANNEL_USBREDIR: SpiceChannel.USBREDIR,
    SPICE_CHANNEL_PORT: SpiceChannel.PORT,
    SPICE_CHANNEL_WEBDAV: SpiceChannel.WEBDAV,

    // Surface flags
    SPICE_SURFACE_FLAGS_PRIMARY,

    // Notify severity
    SPICE_NOTIFY_SEVERITY_INFO: SpiceNotifySeverity.INFO,
    SPICE_NOTIFY_SEVERITY_WARN: SpiceNotifySeverity.WARN,
    SPICE_NOTIFY_SEVERITY_ERROR: SpiceNotifySeverity.ERROR,

    // Mouse mode
    SPICE_MOUSE_MODE_SERVER: SpiceMouseMode.SERVER,
    SPICE_MOUSE_MODE_CLIENT: SpiceMouseMode.CLIENT,
    SPICE_MOUSE_MODE_MASK: SpiceMouseMode.MASK,

    // Clip type
    SPICE_CLIP_TYPE_NONE: SpiceClipType.NONE,
    SPICE_CLIP_TYPE_RECTS: SpiceClipType.RECTS,

    // Image type
    SPICE_IMAGE_TYPE_BITMAP: SpiceImageType.BITMAP,
    SPICE_IMAGE_TYPE_QUIC: SpiceImageType.QUIC,
    SPICE_IMAGE_TYPE_RESERVED: SpiceImageType.RESERVED,
    SPICE_IMAGE_TYPE_LZ_PLT: SpiceImageType.LZ_PLT,
    SPICE_IMAGE_TYPE_LZ_RGB: SpiceImageType.LZ_RGB,
    SPICE_IMAGE_TYPE_GLZ_RGB: SpiceImageType.GLZ_RGB,
    SPICE_IMAGE_TYPE_FROM_CACHE: SpiceImageType.FROM_CACHE,
    SPICE_IMAGE_TYPE_SURFACE: SpiceImageType.SURFACE,
    SPICE_IMAGE_TYPE_JPEG: SpiceImageType.JPEG,
    SPICE_IMAGE_TYPE_FROM_CACHE_LOSSLESS: SpiceImageType.FROM_CACHE_LOSSLESS,
    SPICE_IMAGE_TYPE_ZLIB_GLZ_RGB: SpiceImageType.ZLIB_GLZ_RGB,
    SPICE_IMAGE_TYPE_JPEG_ALPHA: SpiceImageType.JPEG_ALPHA,

    // Image flags
    SPICE_IMAGE_FLAGS_CACHE_ME: SpiceImageFlags.CACHE_ME,
    SPICE_IMAGE_FLAGS_HIGH_BITS_SET: SpiceImageFlags.HIGH_BITS_SET,
    SPICE_IMAGE_FLAGS_CACHE_REPLACE_ME: SpiceImageFlags.CACHE_REPLACE_ME,

    // Bitmap flags
    SPICE_BITMAP_FLAGS_PAL_CACHE_ME: SpiceBitmapFlags.PAL_CACHE_ME,
    SPICE_BITMAP_FLAGS_PAL_FROM_CACHE: SpiceBitmapFlags.PAL_FROM_CACHE,
    SPICE_BITMAP_FLAGS_TOP_DOWN: SpiceBitmapFlags.TOP_DOWN,
    SPICE_BITMAP_FLAGS_MASK: SpiceBitmapFlags.MASK,

    // Bitmap format
    SPICE_BITMAP_FMT_INVALID: SpiceBitmapFmt.INVALID,
    SPICE_BITMAP_FMT_1BIT_LE: SpiceBitmapFmt._1BIT_LE,
    SPICE_BITMAP_FMT_1BIT_BE: SpiceBitmapFmt._1BIT_BE,
    SPICE_BITMAP_FMT_4BIT_LE: SpiceBitmapFmt._4BIT_LE,
    SPICE_BITMAP_FMT_4BIT_BE: SpiceBitmapFmt._4BIT_BE,
    SPICE_BITMAP_FMT_8BIT: SpiceBitmapFmt._8BIT,
    SPICE_BITMAP_FMT_16BIT: SpiceBitmapFmt._16BIT,
    SPICE_BITMAP_FMT_24BIT: SpiceBitmapFmt._24BIT,
    SPICE_BITMAP_FMT_32BIT: SpiceBitmapFmt._32BIT,
    SPICE_BITMAP_FMT_RGBA: SpiceBitmapFmt.RGBA,

    // Cursor flags
    SPICE_CURSOR_FLAGS_NONE: SpiceCursorFlags.NONE,
    SPICE_CURSOR_FLAGS_CACHE_ME: SpiceCursorFlags.CACHE_ME,
    SPICE_CURSOR_FLAGS_FROM_CACHE: SpiceCursorFlags.FROM_CACHE,
    SPICE_CURSOR_FLAGS_MASK: SpiceCursorFlags.MASK,

    // Mouse button mask
    SPICE_MOUSE_BUTTON_MASK_LEFT: SpiceMouseButtonMask.LEFT,
    SPICE_MOUSE_BUTTON_MASK_MIDDLE: SpiceMouseButtonMask.MIDDLE,
    SPICE_MOUSE_BUTTON_MASK_RIGHT: SpiceMouseButtonMask.RIGHT,
    SPICE_MOUSE_BUTTON_MASK_MASK: SpiceMouseButtonMask.MASK,

    // Mouse button
    SPICE_MOUSE_BUTTON_INVALID: SpiceMouseButton.INVALID,
    SPICE_MOUSE_BUTTON_LEFT: SpiceMouseButton.LEFT,
    SPICE_MOUSE_BUTTON_MIDDLE: SpiceMouseButton.MIDDLE,
    SPICE_MOUSE_BUTTON_RIGHT: SpiceMouseButton.RIGHT,
    SPICE_MOUSE_BUTTON_UP: SpiceMouseButton.UP,
    SPICE_MOUSE_BUTTON_DOWN: SpiceMouseButton.DOWN,

    // Brush type
    SPICE_BRUSH_TYPE_NONE: SpiceBrushType.NONE,
    SPICE_BRUSH_TYPE_SOLID: SpiceBrushType.SOLID,
    SPICE_BRUSH_TYPE_PATTERN: SpiceBrushType.PATTERN,

    // Surface format
    SPICE_SURFACE_FMT_INVALID: SpiceSurfaceFmt.INVALID,
    SPICE_SURFACE_FMT_1_A: SpiceSurfaceFmt._1_A,
    SPICE_SURFACE_FMT_8_A: SpiceSurfaceFmt._8_A,
    SPICE_SURFACE_FMT_16_555: SpiceSurfaceFmt._16_555,
    SPICE_SURFACE_FMT_32_xRGB: SpiceSurfaceFmt._32_xRGB,
    SPICE_SURFACE_FMT_16_565: SpiceSurfaceFmt._16_565,
    SPICE_SURFACE_FMT_32_ARGB: SpiceSurfaceFmt._32_ARGB,

    // Raster operation descriptor
    SPICE_ROPD_INVERS_SRC: SpiceRopd.INVERS_SRC,
    SPICE_ROPD_INVERS_BRUSH: SpiceRopd.INVERS_BRUSH,
    SPICE_ROPD_INVERS_DEST: SpiceRopd.INVERS_DEST,
    SPICE_ROPD_OP_PUT: SpiceRopd.OP_PUT,
    SPICE_ROPD_OP_OR: SpiceRopd.OP_OR,
    SPICE_ROPD_OP_AND: SpiceRopd.OP_AND,
    SPICE_ROPD_OP_XOR: SpiceRopd.OP_XOR,
    SPICE_ROPD_OP_BLACKNESS: SpiceRopd.OP_BLACKNESS,
    SPICE_ROPD_OP_WHITENESS: SpiceRopd.OP_WHITENESS,
    SPICE_ROPD_OP_INVERS: SpiceRopd.OP_INVERS,
    SPICE_ROPD_INVERS_RES: SpiceRopd.INVERS_RES,
    SPICE_ROPD_MASK: SpiceRopd.MASK,

    // LZ image type
    LZ_IMAGE_TYPE_INVALID: LzImageType.INVALID,
    LZ_IMAGE_TYPE_PLT1_LE: LzImageType.PLT1_LE,
    LZ_IMAGE_TYPE_PLT1_BE: LzImageType.PLT1_BE,
    LZ_IMAGE_TYPE_PLT4_LE: LzImageType.PLT4_LE,
    LZ_IMAGE_TYPE_PLT4_BE: LzImageType.PLT4_BE,
    LZ_IMAGE_TYPE_PLT8: LzImageType.PLT8,
    LZ_IMAGE_TYPE_RGB16: LzImageType.RGB16,
    LZ_IMAGE_TYPE_RGB24: LzImageType.RGB24,
    LZ_IMAGE_TYPE_RGB32: LzImageType.RGB32,
    LZ_IMAGE_TYPE_RGBA: LzImageType.RGBA,
    LZ_IMAGE_TYPE_XXXA: LzImageType.XXXA,

    // Input
    SPICE_INPUT_MOTION_ACK_BUNCH,

    // Cursor type
    SPICE_CURSOR_TYPE_ALPHA: SpiceCursorType.ALPHA,
    SPICE_CURSOR_TYPE_MONO: SpiceCursorType.MONO,
    SPICE_CURSOR_TYPE_COLOR4: SpiceCursorType.COLOR4,
    SPICE_CURSOR_TYPE_COLOR8: SpiceCursorType.COLOR8,
    SPICE_CURSOR_TYPE_COLOR16: SpiceCursorType.COLOR16,
    SPICE_CURSOR_TYPE_COLOR24: SpiceCursorType.COLOR24,
    SPICE_CURSOR_TYPE_COLOR32: SpiceCursorType.COLOR32,

    // Video codec type
    SPICE_VIDEO_CODEC_TYPE_MJPEG: SpiceVideoCodecType.MJPEG,
    SPICE_VIDEO_CODEC_TYPE_VP8: SpiceVideoCodecType.VP8,

    // VD Agent — protocol
    VD_AGENT_PROTOCOL,
    VD_AGENT_MAX_DATA_SIZE,

    // VD Agent — messages
    VD_AGENT_MOUSE_STATE: VdAgentMsg.MOUSE_STATE,
    VD_AGENT_MONITORS_CONFIG: VdAgentMsg.MONITORS_CONFIG,
    VD_AGENT_REPLY: VdAgentMsg.REPLY,
    VD_AGENT_CLIPBOARD: VdAgentMsg.CLIPBOARD,
    VD_AGENT_DISPLAY_CONFIG: VdAgentMsg.DISPLAY_CONFIG,
    VD_AGENT_ANNOUNCE_CAPABILITIES: VdAgentMsg.ANNOUNCE_CAPABILITIES,
    VD_AGENT_CLIPBOARD_GRAB: VdAgentMsg.CLIPBOARD_GRAB,
    VD_AGENT_CLIPBOARD_REQUEST: VdAgentMsg.CLIPBOARD_REQUEST,
    VD_AGENT_CLIPBOARD_RELEASE: VdAgentMsg.CLIPBOARD_RELEASE,
    VD_AGENT_FILE_XFER_START: VdAgentMsg.FILE_XFER_START,
    VD_AGENT_FILE_XFER_STATUS: VdAgentMsg.FILE_XFER_STATUS,
    VD_AGENT_FILE_XFER_DATA: VdAgentMsg.FILE_XFER_DATA,
    VD_AGENT_CLIENT_DISCONNECTED: VdAgentMsg.CLIENT_DISCONNECTED,
    VD_AGENT_MAX_CLIPBOARD: VdAgentMsg.MAX_CLIPBOARD,

    // VD Agent — capabilities
    VD_AGENT_CAP_MOUSE_STATE: VdAgentCap.MOUSE_STATE,
    VD_AGENT_CAP_MONITORS_CONFIG: VdAgentCap.MONITORS_CONFIG,
    VD_AGENT_CAP_REPLY: VdAgentCap.REPLY,
    VD_AGENT_CAP_CLIPBOARD: VdAgentCap.CLIPBOARD,
    VD_AGENT_CAP_DISPLAY_CONFIG: VdAgentCap.DISPLAY_CONFIG,
    VD_AGENT_CAP_CLIPBOARD_BY_DEMAND: VdAgentCap.CLIPBOARD_BY_DEMAND,
    VD_AGENT_CAP_CLIPBOARD_SELECTION: VdAgentCap.CLIPBOARD_SELECTION,
    VD_AGENT_CAP_SPARSE_MONITORS_CONFIG: VdAgentCap.SPARSE_MONITORS_CONFIG,
    VD_AGENT_CAP_GUEST_LINEEND_LF: VdAgentCap.GUEST_LINEEND_LF,
    VD_AGENT_CAP_GUEST_LINEEND_CRLF: VdAgentCap.GUEST_LINEEND_CRLF,
    VD_AGENT_CAP_MAX_CLIPBOARD: VdAgentCap.MAX_CLIPBOARD,
    VD_AGENT_END_CAP: VdAgentCap.END,

    // VD Agent — file transfer status
    VD_AGENT_FILE_XFER_STATUS_CAN_SEND_DATA: VdAgentFileXferStatus.CAN_SEND_DATA,
    VD_AGENT_FILE_XFER_STATUS_CANCELLED: VdAgentFileXferStatus.CANCELLED,
    VD_AGENT_FILE_XFER_STATUS_ERROR: VdAgentFileXferStatus.ERROR,
    VD_AGENT_FILE_XFER_STATUS_SUCCESS: VdAgentFileXferStatus.SUCCESS,

    // VD Agent — clipboard type
    VD_AGENT_CLIPBOARD_NONE: VdAgentClipboard.NONE,
    VD_AGENT_CLIPBOARD_UTF8_TEXT: VdAgentClipboard.UTF8_TEXT,
    VD_AGENT_CLIPBOARD_IMAGE_PNG: VdAgentClipboard.IMAGE_PNG,
    VD_AGENT_CLIPBOARD_IMAGE_BMP: VdAgentClipboard.IMAGE_BMP,
    VD_AGENT_CLIPBOARD_IMAGE_TIFF: VdAgentClipboard.IMAGE_TIFF,
    VD_AGENT_CLIPBOARD_IMAGE_JPG: VdAgentClipboard.IMAGE_JPG,
} as const;
