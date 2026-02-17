"use strict";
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

// ---------------------------------------------------------------------------
//  WebM / EBML element serialization interface
// ---------------------------------------------------------------------------

/**
 * Interface for WebM/EBML elements that can be serialized to an ArrayBuffer.
 * Unlike the protocol Serializable interface, toBuffer returns the new write
 * offset so elements can be composed sequentially.
 */
interface WebmElement {
    toBuffer(a: ArrayBuffer, at: number): number;
    bufferSize(): number;
}

// ---------------------------------------------------------------------------
//  EBML identifiers
// ---------------------------------------------------------------------------

type EbmlId = readonly number[];

const EBML_HEADER: EbmlId =                           [0x1a, 0x45, 0xdf, 0xa3];
const EBML_HEADER_VERSION: EbmlId =                   [0x42, 0x86];
const EBML_HEADER_READ_VERSION: EbmlId =              [0x42, 0xf7];
const EBML_HEADER_MAX_ID_LENGTH: EbmlId =             [0x42, 0xf2];
const EBML_HEADER_MAX_SIZE_LENGTH: EbmlId =           [0x42, 0xf3];
const EBML_HEADER_DOC_TYPE: EbmlId =                  [0x42, 0x82];
const EBML_HEADER_DOC_TYPE_VERSION: EbmlId =          [0x42, 0x87];
const EBML_HEADER_DOC_TYPE_READ_VERSION: EbmlId =     [0x42, 0x85];

const WEBM_SEGMENT_HEADER: EbmlId =                   [0x18, 0x53, 0x80, 0x67];
const WEBM_SEGMENT_INFORMATION: EbmlId =              [0x15, 0x49, 0xA9, 0x66];

const WEBM_TIMECODE_SCALE: EbmlId =                   [0x2A, 0xD7, 0xB1];
const WEBM_MUXING_APP: EbmlId =                       [0x4D, 0x80];
const WEBM_WRITING_APP: EbmlId =                      [0x57, 0x41];

const WEBM_SEEK_HEAD: EbmlId =                        [0x11, 0x4D, 0x9B, 0x74];
const WEBM_SEEK: EbmlId =                             [0x4D, 0xBB];
const WEBM_SEEK_ID: EbmlId =                          [0x53, 0xAB];
const WEBM_SEEK_POSITION: EbmlId =                    [0x53, 0xAC];

const WEBM_TRACKS: EbmlId =                           [0x16, 0x54, 0xAE, 0x6B];
const WEBM_TRACK_ENTRY: EbmlId =                      [0xAE];
const WEBM_TRACK_NUMBER: EbmlId =                     [0xD7];
const WEBM_TRACK_UID: EbmlId =                        [0x73, 0xC5];
const WEBM_TRACK_TYPE: EbmlId =                       [0x83];
const WEBM_FLAG_ENABLED: EbmlId =                     [0xB9];
const WEBM_FLAG_DEFAULT: EbmlId =                     [0x88];
const WEBM_FLAG_FORCED: EbmlId =                      [0x55, 0xAA];
const WEBM_FLAG_LACING: EbmlId =                      [0x9C];
const WEBM_MIN_CACHE: EbmlId =                        [0x6D, 0xE7];

const WEBM_MAX_BLOCK_ADDITION_ID: EbmlId =            [0x55, 0xEE];
const WEBM_CODEC_DECODE_ALL: EbmlId =                 [0xAA];
const WEBM_SEEK_PRE_ROLL: EbmlId =                    [0x56, 0xBB];
const WEBM_CODEC_DELAY: EbmlId =                      [0x56, 0xAA];
const WEBM_CODEC_PRIVATE: EbmlId =                    [0x63, 0xA2];
const WEBM_CODEC_ID: EbmlId =                         [0x86];

const WEBM_VIDEO: EbmlId =                            [0xE0];
const WEBM_FLAG_INTERLACED: EbmlId =                  [0x9A];
const WEBM_PIXEL_WIDTH: EbmlId =                      [0xB0];
const WEBM_PIXEL_HEIGHT: EbmlId =                     [0xBA];

const WEBM_AUDIO: EbmlId =                            [0xE1];
const WEBM_SAMPLING_FREQUENCY: EbmlId =               [0xB5];
const WEBM_CHANNELS: EbmlId =                         [0x9F];

const WEBM_CLUSTER: EbmlId =                          [0x1F, 0x43, 0xB6, 0x75];
const WEBM_TIME_CODE: EbmlId =                        [0xE7];
const WEBM_SIMPLE_BLOCK: EbmlId =                     [0xA3];

// ---------------------------------------------------------------------------
//  Various OPUS / WebM constants
// ---------------------------------------------------------------------------

export const WebmConstants = {
    CLUSTER_SIMPLEBLOCK_FLAG_KEYFRAME:   1 << 7,

    OPUS_FREQUENCY:                      48000,
    OPUS_CHANNELS:                       2,

    SPICE_PLAYBACK_CODEC:                'audio/webm; codecs="opus"',
    MAX_CLUSTER_TIME:                    1000,

    EXPECTED_PACKET_DURATION:            10,
    GAP_DETECTION_THRESHOLD:             50,

    SPICE_VP8_CODEC:                     'video/webm; codecs="vp8"',
} as const;

// Backward-compatible alias
export const Constants = WebmConstants;

// ---------------------------------------------------------------------------
//  EBML utility functions
// ---------------------------------------------------------------------------

function ebmlWriteU1DataLen(len: number, dv: DataView, at: number): number
{
    const b = 0x80 | len;
    dv.setUint8(at, b);
    return at + 1;
}

function ebmlWriteU8Value(id: EbmlId, val: number, dv: DataView, at: number): number
{
    at = ebmlWriteArray(id, dv, at);
    at = ebmlWriteU1DataLen(1, dv, at);
    dv.setUint8(at, val);
    return at + 1;
}

function ebmlWriteU32Value(id: EbmlId, val: number, dv: DataView, at: number): number
{
    at = ebmlWriteArray(id, dv, at);
    at = ebmlWriteU1DataLen(4, dv, at);
    dv.setUint32(at, val);
    return at + 4;
}

function ebmlWriteU16Value(id: EbmlId, val: number, dv: DataView, at: number): number
{
    at = ebmlWriteArray(id, dv, at);
    at = ebmlWriteU1DataLen(2, dv, at);
    dv.setUint16(at, val);
    return at + 2;
}

function ebmlWriteFloatValue(id: EbmlId, val: number, dv: DataView, at: number): number
{
    at = ebmlWriteArray(id, dv, at);
    at = ebmlWriteU1DataLen(4, dv, at);
    dv.setFloat32(at, val);
    return at + 4;
}

function ebmlWriteU64DataLen(len: number, dv: DataView, at: number): number
{
    /* JavaScript doesn't do 64 bit ints natively, so this cheats and
       just has a max of 32 bits.  Fine for our purposes */
    dv.setUint8(at++, 0x01);
    dv.setUint8(at++, 0x00);
    dv.setUint8(at++, 0x00);
    dv.setUint8(at++, 0x00);
    const val = len & 0xFFFFFFFF;
    for (let shift = 24; shift >= 0; shift -= 8)
    {
        dv.setUint8(at++, val >> shift);
    }
    return at;
}

function ebmlWriteArray(arr: EbmlId, dv: DataView, at: number): number
{
    for (let i = 0; i < arr.length; i++)
    {
        dv.setUint8(at + i, arr[i]!);
    }
    return at + arr.length;
}

function ebmlWriteString(str: string, dv: DataView, at: number): number
{
    for (let i = 0; i < str.length; i++)
    {
        dv.setUint8(at + i, str.charCodeAt(i));
    }
    return at + str.length;
}

function ebmlWriteData(id: EbmlId, data: string | readonly number[], dv: DataView, at: number): number
{
    at = ebmlWriteArray(id, dv, at);
    if (data.length < 127)
    {
        at = ebmlWriteU1DataLen(data.length, dv, at);
    }
    else
    {
        at = ebmlWriteU64DataLen(data.length, dv, at);
    }
    if (typeof data === "string")
    {
        at = ebmlWriteString(data, dv, at);
    }
    else
    {
        at = ebmlWriteArray(data, dv, at);
    }
    return at;
}

// ---------------------------------------------------------------------------
//  WebM element classes
// ---------------------------------------------------------------------------

class WebmEBMLHeader implements WebmElement
{
    private readonly id: EbmlId = EBML_HEADER;
    private readonly version: number = 1;
    private readonly readVersion: number = 1;
    private readonly maxIdLength: number = 4;
    private readonly maxSizeLength: number = 8;
    private readonly docType: string = "webm";
    private readonly docTypeVersion: number = 2;  /* Required for Firefox */
    private readonly docTypeReadVersion: number = 2;

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const dv = new DataView(a);

        at = ebmlWriteArray(this.id, dv, at);
        at = ebmlWriteU64DataLen(0x1f, dv, at);
        at = ebmlWriteU8Value(EBML_HEADER_VERSION, this.version, dv, at);
        at = ebmlWriteU8Value(EBML_HEADER_READ_VERSION, this.readVersion, dv, at);
        at = ebmlWriteU8Value(EBML_HEADER_MAX_ID_LENGTH, this.maxIdLength, dv, at);
        at = ebmlWriteU8Value(EBML_HEADER_MAX_SIZE_LENGTH, this.maxSizeLength, dv, at);
        at = ebmlWriteData(EBML_HEADER_DOC_TYPE, this.docType, dv, at);
        at = ebmlWriteU8Value(EBML_HEADER_DOC_TYPE_VERSION, this.docTypeVersion, dv, at);
        at = ebmlWriteU8Value(EBML_HEADER_DOC_TYPE_READ_VERSION, this.docTypeReadVersion, dv, at);

        return at;
    }

    bufferSize(): number
    {
        return 0x1f + 8 + this.id.length;
    }
}

class WebmSegment implements WebmElement
{
    private readonly id: EbmlId = WEBM_SEGMENT_HEADER;

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const dv = new DataView(a);

        at = ebmlWriteArray(this.id, dv, at);
        dv.setUint8(at++, 0xff);
        return at;
    }

    bufferSize(): number
    {
        return this.id.length + 1;
    }
}

class WebmSegmentInformation implements WebmElement
{
    private readonly id: EbmlId = WEBM_SEGMENT_INFORMATION;
    private readonly timecodeScale: number = 1000000; /* 1 ms */
    private readonly muxingApp: string = "spice";
    private readonly writingApp: string = "spice-html5";

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const dv = new DataView(a);

        at = ebmlWriteArray(this.id, dv, at);
        at = ebmlWriteU64DataLen(this.bufferSize() - 8 - this.id.length, dv, at);
        at = ebmlWriteU32Value(WEBM_TIMECODE_SCALE, this.timecodeScale, dv, at);
        at = ebmlWriteData(WEBM_MUXING_APP, this.muxingApp, dv, at);
        at = ebmlWriteData(WEBM_WRITING_APP, this.writingApp, dv, at);
        return at;
    }

    bufferSize(): number
    {
        return this.id.length + 8 +
                 WEBM_TIMECODE_SCALE.length + 1 + 4 +
                 WEBM_MUXING_APP.length + 1 + this.muxingApp.length +
                 WEBM_WRITING_APP.length + 1 + this.writingApp.length;
    }
}

export class WebmAudio implements WebmElement
{
    private readonly id: EbmlId = WEBM_AUDIO;
    private readonly samplingFrequency: number;
    private readonly channels: number = WebmConstants.OPUS_CHANNELS;

    constructor(frequency: number)
    {
        this.samplingFrequency = frequency;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const dv = new DataView(a);
        at = ebmlWriteArray(this.id, dv, at);
        at = ebmlWriteU64DataLen(this.bufferSize() - 8 - this.id.length, dv, at);
        at = ebmlWriteU8Value(WEBM_CHANNELS, this.channels, dv, at);
        at = ebmlWriteFloatValue(WEBM_SAMPLING_FREQUENCY, this.samplingFrequency, dv, at);
        return at;
    }

    bufferSize(): number
    {
        return this.id.length + 8 +
            WEBM_SAMPLING_FREQUENCY.length + 1 + 4 +
            WEBM_CHANNELS.length + 1 + 1;
    }
}

export class WebmVideo implements WebmElement
{
    private readonly id: EbmlId = WEBM_VIDEO;
    private readonly flagInterlaced: number = 0;
    readonly width: number;
    readonly height: number;

    constructor(width: number, height: number)
    {
        this.width = width;
        this.height = height;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const dv = new DataView(a);
        at = ebmlWriteArray(this.id, dv, at);
        at = ebmlWriteU64DataLen(this.bufferSize() - 8 - this.id.length, dv, at);
        at = ebmlWriteU8Value(WEBM_FLAG_INTERLACED, this.flagInterlaced, dv, at);
        at = ebmlWriteU16Value(WEBM_PIXEL_WIDTH, this.width, dv, at);
        at = ebmlWriteU16Value(WEBM_PIXEL_HEIGHT, this.height, dv, at);
        return at;
    }

    bufferSize(): number
    {
        return this.id.length + 8 +
            WEBM_FLAG_INTERLACED.length + 1 + 1 +
            WEBM_PIXEL_WIDTH.length + 1 + 2 +
            WEBM_PIXEL_HEIGHT.length + 1 + 2;
    }
}

// ---------------------------------------------------------------------------
//  SeekHead (not currently used, but preserved from original)
// ---------------------------------------------------------------------------

class WebmSeek implements WebmElement
{
    private readonly id: EbmlId = WEBM_SEEK;
    pos: number;
    private readonly seekid: EbmlId;

    constructor(seekid: EbmlId, pos: number)
    {
        this.seekid = seekid;
        this.pos = pos;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const dv = new DataView(a);
        at = ebmlWriteArray(this.id, dv, at);
        at = ebmlWriteU1DataLen(this.bufferSize() - 1 - this.id.length, dv, at);

        at = ebmlWriteData(WEBM_SEEK_ID, this.seekid, dv, at);
        at = ebmlWriteU16Value(WEBM_SEEK_POSITION, this.pos, dv, at);

        return at;
    }

    bufferSize(): number
    {
        return this.id.length + 1 +
                WEBM_SEEK_ID.length + 1 + this.seekid.length +
                WEBM_SEEK_POSITION.length + 1 + 2;
    }
}

class WebmSeekHead implements WebmElement
{
    private readonly id: EbmlId = WEBM_SEEK_HEAD;
    readonly info: WebmSeek;
    readonly track: WebmSeek;

    constructor(infoPos: number, trackPos: number)
    {
        this.info = new WebmSeek(WEBM_SEGMENT_INFORMATION, infoPos);
        this.track = new WebmSeek(WEBM_TRACKS, trackPos);
    }

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const dv = new DataView(a);
        at = ebmlWriteArray(this.id, dv, at);
        at = ebmlWriteU64DataLen(this.bufferSize() - 8 - this.id.length, dv, at);

        at = this.info.toBuffer(a, at);
        at = this.track.toBuffer(a, at);

        return at;
    }

    bufferSize(): number
    {
        return this.id.length + 8 +
                this.info.bufferSize() +
                this.track.bufferSize();
    }
}

// ---------------------------------------------------------------------------
//  Track entries
// ---------------------------------------------------------------------------

export class WebmAudioTrackEntry implements WebmElement
{
    private readonly id: EbmlId = WEBM_TRACK_ENTRY;
    private readonly number: number = 1;
    private readonly uid: number = 2;  // Arbitrary id
    private readonly type: number = 2; // Audio
    private readonly flagEnabled: number = 1;
    private readonly flagDefault: number = 1;
    private readonly flagForced: number = 1;
    private readonly flagLacing: number = 0;
    private readonly minCache: number = 0;
    private readonly maxBlockAdditionId: number = 0;
    private readonly codecDecodeAll: number = 0;
    private readonly seekPreRoll: number = 0;
    private readonly codecDelay: number = 80000000; // Must match codec_private.preskip
    private readonly codecId: string = "A_OPUS";
    private readonly audio: WebmAudio;

    // See: http://tools.ietf.org/html/draft-terriberry-oggopus-01
    private readonly codecPrivate: readonly number[] = [
        0x4f, 0x70, 0x75, 0x73, 0x48, 0x65, 0x61, 0x64,  // OpusHead
        0x01, // Version
        WebmConstants.OPUS_CHANNELS,
        0x00, 0x0F, // Preskip - 3840 samples - should be 8ms at 48kHz
        0x80, 0xbb, 0x00, 0x00,  // 48000
        0x00, 0x00, // Output gain
        0x00  // Channel mapping family
    ];

    constructor()
    {
        this.audio = new WebmAudio(WebmConstants.OPUS_FREQUENCY);
    }

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const dv = new DataView(a);
        at = ebmlWriteArray(this.id, dv, at);
        at = ebmlWriteU64DataLen(this.bufferSize() - 8 - this.id.length, dv, at);
        at = ebmlWriteU8Value(WEBM_TRACK_NUMBER, this.number, dv, at);
        at = ebmlWriteU8Value(WEBM_TRACK_UID, this.uid, dv, at);
        at = ebmlWriteU8Value(WEBM_FLAG_ENABLED, this.flagEnabled, dv, at);
        at = ebmlWriteU8Value(WEBM_FLAG_DEFAULT, this.flagDefault, dv, at);
        at = ebmlWriteU8Value(WEBM_FLAG_FORCED, this.flagForced, dv, at);
        at = ebmlWriteU8Value(WEBM_FLAG_LACING, this.flagLacing, dv, at);
        at = ebmlWriteData(WEBM_CODEC_ID, this.codecId, dv, at);
        at = ebmlWriteU8Value(WEBM_MIN_CACHE, this.minCache, dv, at);
        at = ebmlWriteU8Value(WEBM_MAX_BLOCK_ADDITION_ID, this.maxBlockAdditionId, dv, at);
        at = ebmlWriteU8Value(WEBM_CODEC_DECODE_ALL, this.codecDecodeAll, dv, at);
        at = ebmlWriteU32Value(WEBM_CODEC_DELAY, this.codecDelay, dv, at);
        at = ebmlWriteU32Value(WEBM_SEEK_PRE_ROLL, this.seekPreRoll, dv, at);
        at = ebmlWriteU8Value(WEBM_TRACK_TYPE, this.type, dv, at);
        at = ebmlWriteData(WEBM_CODEC_PRIVATE, this.codecPrivate, dv, at);

        at = this.audio.toBuffer(a, at);
        return at;
    }

    bufferSize(): number
    {
        return this.id.length + 8 +
            WEBM_TRACK_NUMBER.length + 1 + 1 +
            WEBM_TRACK_UID.length + 1 + 1 +
            WEBM_TRACK_TYPE.length + 1 + 1 +
            WEBM_FLAG_ENABLED.length + 1 + 1 +
            WEBM_FLAG_DEFAULT.length + 1 + 1 +
            WEBM_FLAG_FORCED.length + 1 + 1 +
            WEBM_FLAG_LACING.length + 1 + 1 +
            WEBM_MIN_CACHE.length + 1 + 1 +
            WEBM_MAX_BLOCK_ADDITION_ID.length + 1 + 1 +
            WEBM_CODEC_DECODE_ALL.length + 1 + 1 +
            WEBM_SEEK_PRE_ROLL.length + 1 + 4 +
            WEBM_CODEC_DELAY.length + 1 + 4 +
            WEBM_CODEC_ID.length + this.codecId.length + 1 +
            WEBM_CODEC_PRIVATE.length + 1 + this.codecPrivate.length +
            this.audio.bufferSize();
    }
}

export class WebmVideoTrackEntry implements WebmElement
{
    /*
    ** In general, we follow specifications found by looking here:
    **   https://www.webmproject.org/docs/container/
    ** which points here:
    **   https://www.matroska.org/technical/specs/index.html
    ** and here:
    **   https://datatracker.ietf.org/doc/draft-ietf-cellar-matroska/
    ** Our goal is to supply mandatory values, and note where we differ
    ** from the default.
    */
    private readonly id: EbmlId = WEBM_TRACK_ENTRY;
    private readonly number: number = 1;
    private readonly uid: number = 1;
    private readonly type: number = 1; // Video
    private readonly flagEnabled: number = 1;
    private readonly flagDefault: number = 1;
    private readonly flagForced: number = 1;  // Different than default; we wish to force
    private readonly flagLacing: number = 1;
    private readonly minCache: number = 0;
    private readonly maxBlockAdditionId: number = 0;
    private readonly codecId: string = "V_VP8";
    private readonly codecDecodeAll: number = 1;
    private readonly seekPreRoll: number = 0;

    readonly video: WebmVideo;

    constructor(width: number, height: number)
    {
        this.video = new WebmVideo(width, height);
    }

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const dv = new DataView(a);
        at = ebmlWriteArray(this.id, dv, at);
        at = ebmlWriteU64DataLen(this.bufferSize() - 8 - this.id.length, dv, at);
        at = ebmlWriteU8Value(WEBM_TRACK_NUMBER, this.number, dv, at);
        at = ebmlWriteU8Value(WEBM_TRACK_UID, this.uid, dv, at);
        at = ebmlWriteU8Value(WEBM_FLAG_ENABLED, this.flagEnabled, dv, at);
        at = ebmlWriteU8Value(WEBM_FLAG_DEFAULT, this.flagDefault, dv, at);
        at = ebmlWriteU8Value(WEBM_FLAG_FORCED, this.flagForced, dv, at);
        at = ebmlWriteU8Value(WEBM_FLAG_LACING, this.flagLacing, dv, at);
        at = ebmlWriteData(WEBM_CODEC_ID, this.codecId, dv, at);
        at = ebmlWriteU8Value(WEBM_MIN_CACHE, this.minCache, dv, at);
        at = ebmlWriteU8Value(WEBM_MAX_BLOCK_ADDITION_ID, this.maxBlockAdditionId, dv, at);
        at = ebmlWriteU8Value(WEBM_CODEC_DECODE_ALL, this.codecDecodeAll, dv, at);
        at = ebmlWriteU32Value(WEBM_SEEK_PRE_ROLL, this.seekPreRoll, dv, at);
        at = ebmlWriteU8Value(WEBM_TRACK_TYPE, this.type, dv, at);
        at = this.video.toBuffer(a, at);
        return at;
    }

    bufferSize(): number
    {
        return this.id.length + 8 +
            WEBM_TRACK_NUMBER.length + 1 + 1 +
            WEBM_TRACK_UID.length + 1 + 1 +
            WEBM_FLAG_ENABLED.length + 1 + 1 +
            WEBM_FLAG_DEFAULT.length + 1 + 1 +
            WEBM_FLAG_FORCED.length + 1 + 1 +
            WEBM_FLAG_LACING.length + 1 + 1 +
            WEBM_CODEC_ID.length + this.codecId.length + 1 +
            WEBM_MIN_CACHE.length + 1 + 1 +
            WEBM_MAX_BLOCK_ADDITION_ID.length + 1 + 1 +
            WEBM_CODEC_DECODE_ALL.length + 1 + 1 +
            WEBM_SEEK_PRE_ROLL.length + 1 + 4 +
            WEBM_TRACK_TYPE.length + 1 + 1 +
            this.video.bufferSize();
    }
}

export class WebmTracks implements WebmElement
{
    private readonly id: EbmlId = WEBM_TRACKS;
    private readonly trackEntry: WebmElement;

    constructor(entry: WebmAudioTrackEntry | WebmVideoTrackEntry)
    {
        this.trackEntry = entry;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const dv = new DataView(a);
        at = ebmlWriteArray(this.id, dv, at);
        at = ebmlWriteU64DataLen(this.bufferSize() - 8 - this.id.length, dv, at);
        at = this.trackEntry.toBuffer(a, at);
        return at;
    }

    bufferSize(): number
    {
        return this.id.length + 8 +
                 this.trackEntry.bufferSize();
    }
}

export class WebmCluster implements WebmElement
{
    readonly timecode: number;

    constructor(timecode: number)
    {
        this.timecode = timecode;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const dv = new DataView(a);
        at = ebmlWriteArray(WEBM_CLUSTER, dv, at);
        dv.setUint8(at++, 0xff);
        at = ebmlWriteU32Value(WEBM_TIME_CODE, this.timecode, dv, at);
        return at;
    }

    bufferSize(): number
    {
        return WEBM_CLUSTER.length + 1 +
                 WEBM_TIME_CODE.length + 1 + 4;
    }
}

export class WebmSimpleBlock implements WebmElement
{
    readonly timecode: number;
    readonly data: ArrayBuffer;
    readonly keyframe: boolean;

    constructor(timecode: number, data: ArrayBuffer, keyframe: boolean)
    {
        this.timecode = timecode;
        this.data = data;
        this.keyframe = keyframe;
    }

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        const dv = new DataView(a);
        at = ebmlWriteArray(WEBM_SIMPLE_BLOCK, dv, at);
        at = ebmlWriteU64DataLen(this.data.byteLength + 4, dv, at);
        at = ebmlWriteU1DataLen(1, dv, at); // Track #
        dv.setUint16(at, this.timecode); at += 2; // timecode - relative to cluster
        dv.setUint8(at, this.keyframe ? WebmConstants.CLUSTER_SIMPLEBLOCK_FLAG_KEYFRAME : 0); at += 1;  // flags

        // Copy frame data into the buffer
        const u8src = new Uint8Array(this.data);
        const u8dst = new Uint8Array(a, at, this.data.byteLength);
        u8dst.set(u8src);
        at += this.data.byteLength;

        return at;
    }

    bufferSize(): number
    {
        return WEBM_SIMPLE_BLOCK.length + 8 +
                 1 + 2 + 1 +
                 this.data.byteLength;
    }
}

export class WebmHeader implements WebmElement
{
    private readonly ebml: WebmEBMLHeader;
    private readonly segment: WebmSegment;
    private readonly seekHead: WebmSeekHead;
    private readonly info: WebmSegmentInformation;

    constructor()
    {
        this.ebml = new WebmEBMLHeader();
        this.segment = new WebmSegment();
        this.seekHead = new WebmSeekHead(0, 0);

        this.seekHead.info.pos = this.segment.bufferSize() + this.seekHead.bufferSize();

        this.info = new WebmSegmentInformation();

        this.seekHead.track.pos = this.seekHead.info.pos + this.info.bufferSize();
    }

    toBuffer(a: ArrayBuffer, at: number = 0): number
    {
        at = this.ebml.toBuffer(a, at);
        at = this.segment.toBuffer(a, at);
        at = this.info.toBuffer(a, at);

        return at;
    }

    bufferSize(): number
    {
        return this.ebml.bufferSize() +
               this.segment.bufferSize() +
               this.info.bufferSize();
    }
}

// ---------------------------------------------------------------------------
//  Backward-compatible aliases matching original export names
// ---------------------------------------------------------------------------

export {
    WebmAudio as Audio,
    WebmVideo as Video,
    WebmAudioTrackEntry as AudioTrackEntry,
    WebmVideoTrackEntry as VideoTrackEntry,
    WebmTracks as Tracks,
    WebmCluster as Cluster,
    WebmSimpleBlock as SimpleBlock,
    WebmHeader as Header,
};
