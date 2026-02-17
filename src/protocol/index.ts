"use strict";
/*
   Copyright (C) 2024 by the spice-html5 contributors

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

// ---------------------------------------------------------------------------
// Protocol barrel export
//
// Re-exports the public API from all protocol modules.  Consumers should
// import from this file (or from src/index.ts) rather than reaching into
// individual protocol modules directly.
// ---------------------------------------------------------------------------

// --- Enums / Constants -----------------------------------------------------
export {
    SPICE_MAGIC,
    SPICE_VERSION_MAJOR,
    SPICE_VERSION_MINOR,
    SPICE_CONNECT_TIMEOUT,
    SPICE_TICKET_KEY_PAIR_LENGTH,
    SPICE_TICKET_PUBKEY_BYTES,
    SPICE_SURFACE_FLAGS_PRIMARY,
    SPICE_INPUT_MOTION_ACK_BUNCH,
    SpiceCommonCap,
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

// --- Base connection -------------------------------------------------------
export {
    ConnectionState,
    SpiceConn,
} from './spiceconn';

export type {
    ConnectionStateValue,
    SpiceConnOptions,
} from './spiceconn';

// --- Main channel ----------------------------------------------------------
export {
    FileXferState,
    SpiceMainConn,
    registerChannelFactory,
} from './main';

export type {
    FileXferStateValue,
    FileXferTask,
    FileXferProgressCallback,
    FileXferCompleteCallback,
    ClipboardCallback,
    ChannelConstructor,
    ChannelMap,
    SpiceInputsLike,
} from './main';

// --- Display channel -------------------------------------------------------
export {
    SpiceDisplayConn,
} from './display';

export type {
    SurfaceEntry,
    ImageCache,
    StreamEntry,
    DisplaySurfaceCallback,
} from './display';

// --- Inputs channel --------------------------------------------------------
export {
    SpiceInputsConn,
} from './inputs';

// --- Cursor channel --------------------------------------------------------
export {
    SpiceCursorConn,
} from './cursor';

// --- Playback channel ------------------------------------------------------
export {
    SpicePlaybackConn,
} from './playback';

// --- Port channel ----------------------------------------------------------
export {
    SpicePortConn,
} from './port';

export type {
    PortInitCallback,
    PortEventCallback,
    PortDataCallback,
    SpicePortConnOptions,
} from './port';

// --- File transfer ---------------------------------------------------------
export {
    SpiceFileXferTask,
    handleFileDragover,
    handleFileDrop,
} from './filexfer';

export type {
    FileXferConnection,
} from './filexfer';

// --- Resize ----------------------------------------------------------------
export {
    resizeHelper,
    SpiceResizeHandler,
    observeContainerResize,
} from './resize';

export type {
    ResizableConnection,
} from './resize';

// --- Simulated cursor ------------------------------------------------------
export {
    SpiceSimulateCursor,
} from './simulatecursor';

export type {
    CursorData,
    CursorOwner,
} from './simulatecursor';

// --- Wire protocol ---------------------------------------------------------
export {
    SpiceWireReader,
} from './wire';

export type {
    WireCallback,
    WireOwner,
} from './wire';

// --- Messages --------------------------------------------------------------
export {
    SpiceLinkHeader,
    SpiceLinkMess,
    SpiceLinkReply,
    SpiceLinkAuthTicket,
    SpiceLinkAuthReply,
    SpiceMiniData,
    SpiceMsgChannels,
    SpiceMsgClipboardGrab,
    SpiceMsgClipboardReceive,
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
    SpiceMsgDisplayBase,
    SpiceMsgDisplayDrawCopy,
    SpiceMsgDisplayDrawFill,
    SpiceMsgDisplayCopyBits,
    SpiceMsgSurfaceCreate,
    SpiceMsgSurfaceDestroy,
    SpiceMsgInputsInit,
    SpiceMsgInputsKeyModifiers,
    SpiceMsgCursorInit,
    SpiceMsgPlaybackData,
    SpiceMsgPlaybackMode,
    SpiceMsgPlaybackStart,
    SpiceMsgCursorSet,
    SpiceMsgcMousePosition,
    SpiceMsgcMouseMotion,
    SpiceMsgcMousePress,
    SpiceMsgcMouseRelease,
    SpiceMsgcKeyDown,
    SpiceMsgcKeyUp,
    SpiceMsgDisplayStreamCreate,
    SpiceStreamDataHeader,
    SpiceMsgDisplayStreamData,
    SpiceMsgDisplayStreamDataSized,
    SpiceMsgDisplayStreamClip,
    SpiceMsgDisplayStreamDestroy,
    SpiceMsgDisplayStreamActivateReport,
    SpiceMsgcDisplayStreamReport,
    SpiceMsgDisplayInvalList,
    SpiceMsgPortInit,
    registerRsaFromMbFactory,
} from './spicemsg';

export type {
    Serializable,
    RsaKey,
    InvalResource,
} from './spicemsg';

// --- Data types ------------------------------------------------------------
export {
    SpiceChannelId,
    SpiceRect,
    SpiceClipRects,
    SpiceClip,
    SpiceImageDescriptor,
    SpicePalette,
    SpiceBitmap,
    SpicePoint,
    SpicePoint16,
    SpiceImage,
    SpiceQMask,
    SpicePattern,
    SpiceBrush,
    SpiceFill,
    SpiceCopy,
    SpiceCursorHeader,
    SpiceCursor,
    SpiceSurface,
    registerSpiceQuicFactory,
} from './spicetype';

export type {
    SpiceQuicData,
    LzRgbHeader,
    JpegData,
    JpegAlphaData,
} from './spicetype';

// --- Image codecs ----------------------------------------------------------
export {
    QuicImageType,
    SpiceQuic,
    convertSpiceQuicToWeb,
} from './quic';

export type {
    QuicImageTypeValue,
} from './quic';

export { convertSpiceLzToWeb } from './lz';
export { convertSpiceBitmapToWeb } from './bitmap';

// --- PNG -------------------------------------------------------------------
export { createRgbaPng } from './png';

// --- WebM ------------------------------------------------------------------
export {
    WebmConstants,
    WebmAudio,
    WebmVideo,
    WebmAudioTrackEntry,
    WebmVideoTrackEntry,
    WebmTracks,
    WebmCluster,
    WebmSimpleBlock,
    WebmHeader,
} from './webm';

// --- ArrayBuffer / DataView helpers ----------------------------------------
export {
    arrayBufferSlice,
    concatArrayBuffers,
    arrayBufferFromUint8Array,
    arrayBuffersEqual,
} from './spicearraybuffer';

export {
    SpiceDataView,
    createSpiceDataView,
    createDataView,
} from './spicedataview';

// --- Ticket / RSA ----------------------------------------------------------
export {
    createRsaFromMb,
    rsaEncrypt,
} from './ticket';
