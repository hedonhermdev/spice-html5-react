import { describe, it, expect } from 'vitest';
import {
    WebmConstants,
    Constants,
    WebmAudio,
    Audio,
    WebmVideo,
    Video,
    WebmAudioTrackEntry,
    AudioTrackEntry,
    WebmVideoTrackEntry,
    VideoTrackEntry,
    WebmTracks,
    Tracks,
    WebmCluster,
    Cluster,
    WebmSimpleBlock,
    SimpleBlock,
    WebmHeader,
    Header,
} from './webm';

// Helper: allocate a buffer of exactly bufferSize(), call toBuffer at offset 0,
// and return { buf, offset } for assertions.
function serialize(element: { toBuffer(a: ArrayBuffer, at: number): number; bufferSize(): number }) {
    const size = element.bufferSize();
    const buf = new ArrayBuffer(size);
    const offset = element.toBuffer(buf, 0);
    return { buf, offset, size };
}

// ---------------------------------------------------------------------------
//  1. WebmConstants
// ---------------------------------------------------------------------------

describe('WebmConstants', () => {
    it('should expose expected constant values', () => {
        expect(WebmConstants.CLUSTER_SIMPLEBLOCK_FLAG_KEYFRAME).toBe(128);
        expect(WebmConstants.OPUS_FREQUENCY).toBe(48000);
        expect(WebmConstants.OPUS_CHANNELS).toBe(2);
        expect(WebmConstants.SPICE_PLAYBACK_CODEC).toBe('audio/webm; codecs="opus"');
        expect(WebmConstants.MAX_CLUSTER_TIME).toBe(1000);
        expect(WebmConstants.EXPECTED_PACKET_DURATION).toBe(10);
        expect(WebmConstants.GAP_DETECTION_THRESHOLD).toBe(50);
        expect(WebmConstants.SPICE_VP8_CODEC).toBe('video/webm; codecs="vp8"');

        // Backward-compatible alias should be the same object
        expect(Constants).toBe(WebmConstants);
    });
});

// ---------------------------------------------------------------------------
//  2. WebmAudio
// ---------------------------------------------------------------------------

describe('WebmAudio', () => {
    it('should have consistent bufferSize and toBuffer offset', () => {
        const audio = new WebmAudio(48000);
        const { offset, size } = serialize(audio);
        expect(offset).toBe(size);
    });

    it('should produce 18 bytes for the EBML audio element', () => {
        const audio = new WebmAudio(48000);
        // WEBM_AUDIO id (1) + U64 data len (8) + WEBM_CHANNELS id(1)+1+1 + WEBM_SAMPLING_FREQUENCY id(1)+1+4 = 18
        expect(audio.bufferSize()).toBe(18);
    });

    it('should be aliased as Audio', () => {
        expect(Audio).toBe(WebmAudio);
    });
});

// ---------------------------------------------------------------------------
//  3. WebmVideo
// ---------------------------------------------------------------------------

describe('WebmVideo', () => {
    it('should store width and height and have consistent bufferSize', () => {
        const video = new WebmVideo(1920, 1080);
        expect(video.width).toBe(1920);
        expect(video.height).toBe(1080);

        const { offset, size } = serialize(video);
        expect(offset).toBe(size);
    });

    it('should produce expected bufferSize', () => {
        const video = new WebmVideo(640, 480);
        // WEBM_VIDEO id(1) + U64 data len(8)
        //   + FLAG_INTERLACED id(1)+1+1
        //   + PIXEL_WIDTH id(1)+1+2
        //   + PIXEL_HEIGHT id(1)+1+2
        // = 1 + 8 + 3 + 4 + 4 = 20
        expect(video.bufferSize()).toBe(20);
    });

    it('should be aliased as Video', () => {
        expect(Video).toBe(WebmVideo);
    });
});

// ---------------------------------------------------------------------------
//  4. WebmAudioTrackEntry
// ---------------------------------------------------------------------------

describe('WebmAudioTrackEntry', () => {
    it('should have consistent bufferSize and toBuffer offset', () => {
        const entry = new WebmAudioTrackEntry();
        const { offset, size } = serialize(entry);
        expect(offset).toBe(size);
        // Should be a reasonably large element (>50 bytes with all the nested fields)
        expect(size).toBeGreaterThan(50);
    });

    it('should be aliased as AudioTrackEntry', () => {
        expect(AudioTrackEntry).toBe(WebmAudioTrackEntry);
    });
});

// ---------------------------------------------------------------------------
//  5. WebmVideoTrackEntry
// ---------------------------------------------------------------------------

describe('WebmVideoTrackEntry', () => {
    it('should have consistent bufferSize and expose video dimensions', () => {
        const entry = new WebmVideoTrackEntry(1280, 720);
        expect(entry.video.width).toBe(1280);
        expect(entry.video.height).toBe(720);

        const { offset, size } = serialize(entry);
        expect(offset).toBe(size);
    });

    it('should include the nested WebmVideo bufferSize', () => {
        const entry = new WebmVideoTrackEntry(800, 600);
        const video = new WebmVideo(800, 600);
        // The track entry size must be larger than the video element alone
        expect(entry.bufferSize()).toBeGreaterThan(video.bufferSize());
    });

    it('should be aliased as VideoTrackEntry', () => {
        expect(VideoTrackEntry).toBe(WebmVideoTrackEntry);
    });
});

// ---------------------------------------------------------------------------
//  6. WebmTracks (with audio)
// ---------------------------------------------------------------------------

describe('WebmTracks', () => {
    it('should wrap an audio track entry with consistent bufferSize', () => {
        const audioEntry = new WebmAudioTrackEntry();
        const tracks = new WebmTracks(audioEntry);

        const { offset, size } = serialize(tracks);
        expect(offset).toBe(size);

        // bufferSize = WEBM_TRACKS id(4) + U64 data len(8) + trackEntry.bufferSize()
        expect(size).toBe(4 + 8 + audioEntry.bufferSize());
    });

    it('should wrap a video track entry with consistent bufferSize', () => {
        const videoEntry = new WebmVideoTrackEntry(1920, 1080);
        const tracks = new WebmTracks(videoEntry);

        const { offset, size } = serialize(tracks);
        expect(offset).toBe(size);

        // bufferSize = WEBM_TRACKS id(4) + U64 data len(8) + trackEntry.bufferSize()
        expect(size).toBe(4 + 8 + videoEntry.bufferSize());
    });

    it('should be aliased as Tracks', () => {
        expect(Tracks).toBe(WebmTracks);
    });
});

// ---------------------------------------------------------------------------
//  7. WebmCluster
// ---------------------------------------------------------------------------

describe('WebmCluster', () => {
    it('should have consistent bufferSize of 11 bytes', () => {
        const cluster = new WebmCluster(42);
        // WEBM_CLUSTER id(4) + 0xff(1) + WEBM_TIME_CODE id(1) + 1 + 4 = 11
        expect(cluster.bufferSize()).toBe(11);

        const { offset, size } = serialize(cluster);
        expect(offset).toBe(size);
    });

    it('should store the timecode and write it to the buffer', () => {
        const cluster = new WebmCluster(500);
        expect(cluster.timecode).toBe(500);

        const { buf } = serialize(cluster);
        const dv = new DataView(buf);
        // Timecode is written as a U32 at the end: offset 4(id) + 1(0xff) + 1(TIME_CODE id) + 1(data len) = 7
        expect(dv.getUint32(7)).toBe(500);
    });

    it('should be aliased as Cluster', () => {
        expect(Cluster).toBe(WebmCluster);
    });
});

// ---------------------------------------------------------------------------
//  8. WebmSimpleBlock
// ---------------------------------------------------------------------------

describe('WebmSimpleBlock', () => {
    it('should have bufferSize = 13 + data.byteLength', () => {
        const data = new ArrayBuffer(100);
        const block = new WebmSimpleBlock(10, data, true);
        // WEBM_SIMPLE_BLOCK id(1) + U64 data len(8) + track#(1) + timecode(2) + flags(1) + data(100) = 113
        expect(block.bufferSize()).toBe(13 + 100);
    });

    it('should set keyframe flag byte to 0x80 when keyframe is true', () => {
        const data = new ArrayBuffer(4);
        new Uint8Array(data).set([0xDE, 0xAD, 0xBE, 0xEF]);

        const block = new WebmSimpleBlock(0, data, true);
        const { buf, offset, size } = serialize(block);
        expect(offset).toBe(size);

        const u8 = new Uint8Array(buf);
        // After id(1) + U64 len(8) + track#(1) + timecode(2) = offset 12 is the flags byte
        expect(u8[12]).toBe(0x80);
    });

    it('should set keyframe flag byte to 0x00 when keyframe is false', () => {
        const data = new ArrayBuffer(4);
        const block = new WebmSimpleBlock(0, data, false);
        const { buf } = serialize(block);
        const u8 = new Uint8Array(buf);
        expect(u8[12]).toBe(0x00);
    });

    it('should copy frame data into the output buffer', () => {
        const data = new ArrayBuffer(4);
        new Uint8Array(data).set([0x01, 0x02, 0x03, 0x04]);

        const block = new WebmSimpleBlock(0, data, false);
        const { buf } = serialize(block);
        const u8 = new Uint8Array(buf);

        // Data starts after flags byte at offset 13
        expect(u8[13]).toBe(0x01);
        expect(u8[14]).toBe(0x02);
        expect(u8[15]).toBe(0x03);
        expect(u8[16]).toBe(0x04);
    });

    it('should store public fields', () => {
        const data = new ArrayBuffer(8);
        const block = new WebmSimpleBlock(123, data, true);
        expect(block.timecode).toBe(123);
        expect(block.data).toBe(data);
        expect(block.keyframe).toBe(true);
    });

    it('should be aliased as SimpleBlock', () => {
        expect(SimpleBlock).toBe(WebmSimpleBlock);
    });
});

// ---------------------------------------------------------------------------
//  9. WebmHeader
// ---------------------------------------------------------------------------

describe('WebmHeader', () => {
    it('should have consistent bufferSize and toBuffer offset', () => {
        const header = new WebmHeader();
        const { offset, size } = serialize(header);
        expect(offset).toBe(size);
        // Header includes EBML header + segment + segment information — should be sizable
        expect(size).toBeGreaterThan(40);
    });

    it('should start with EBML header magic bytes [0x1a, 0x45, 0xdf, 0xa3]', () => {
        const header = new WebmHeader();
        const { buf } = serialize(header);
        const u8 = new Uint8Array(buf);

        expect(u8[0]).toBe(0x1a);
        expect(u8[1]).toBe(0x45);
        expect(u8[2]).toBe(0xdf);
        expect(u8[3]).toBe(0xa3);
    });

    it('should produce identical output on repeated serializations', () => {
        const header = new WebmHeader();
        const { buf: buf1 } = serialize(header);
        const { buf: buf2 } = serialize(header);

        const a1 = new Uint8Array(buf1);
        const a2 = new Uint8Array(buf2);
        expect(a1).toEqual(a2);
    });

    it('should be aliased as Header', () => {
        expect(Header).toBe(WebmHeader);
    });
});

// ---------------------------------------------------------------------------
//  10. Composed sequential writing
// ---------------------------------------------------------------------------

describe('Sequential element composition', () => {
    it('should write multiple elements sequentially into a shared buffer', () => {
        const header = new WebmHeader();
        const audioEntry = new WebmAudioTrackEntry();
        const tracks = new WebmTracks(audioEntry);
        const cluster = new WebmCluster(0);

        const totalSize = header.bufferSize() + tracks.bufferSize() + cluster.bufferSize();
        const buf = new ArrayBuffer(totalSize);

        let at = 0;
        at = header.toBuffer(buf, at);
        expect(at).toBe(header.bufferSize());

        at = tracks.toBuffer(buf, at);
        expect(at).toBe(header.bufferSize() + tracks.bufferSize());

        at = cluster.toBuffer(buf, at);
        expect(at).toBe(totalSize);

        // Verify EBML magic at start
        const u8 = new Uint8Array(buf);
        expect(u8[0]).toBe(0x1a);
        expect(u8[1]).toBe(0x45);
        expect(u8[2]).toBe(0xdf);
        expect(u8[3]).toBe(0xa3);
    });
});

// ---------------------------------------------------------------------------
//  11. Edge case: large SimpleBlock data
// ---------------------------------------------------------------------------

describe('Edge cases', () => {
    it('should handle a large SimpleBlock payload', () => {
        const largeData = new ArrayBuffer(65536);
        const u8 = new Uint8Array(largeData);
        // Fill with a pattern
        for (let i = 0; i < u8.length; i++) {
            u8[i] = i & 0xff;
        }

        const block = new WebmSimpleBlock(999, largeData, true);
        expect(block.bufferSize()).toBe(13 + 65536);

        const { buf, offset, size } = serialize(block);
        expect(offset).toBe(size);

        // Verify the payload was copied correctly
        const output = new Uint8Array(buf, 13); // data starts at offset 13
        for (let i = 0; i < 256; i++) {
            expect(output[i]).toBe(i);
        }
        // Spot check further into the buffer
        expect(output[1000]).toBe(1000 & 0xff);
    });
});
