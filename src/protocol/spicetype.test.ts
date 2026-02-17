import { describe, it, expect } from 'vitest';
import {
    SpiceChannelId,
    SpiceRect,
    SpiceClipRects,
    SpiceClip,
    SpiceImageDescriptor,
    SpicePalette,
    SpiceBitmap,
    SpicePoint,
    SpicePoint16,
    SpiceCursorHeader,
    SpiceCursor,
    SpiceSurface,
    SpiceImage,
} from './spicetype';
import {
    SpiceClipType,
    SpiceBitmapFlags,
    SpiceCursorFlags,
    SpiceImageType,
} from './enums';

// ---------------------------------------------------------------------------
// SpiceChannelId
// ---------------------------------------------------------------------------

describe('SpiceChannelId', () => {
    it('should deserialize type and id fields', () => {
        const buf = new ArrayBuffer(2);
        const dv = new DataView(buf);
        dv.setUint8(0, 3);   // type
        dv.setUint8(1, 7);   // id

        const ch = new SpiceChannelId();
        const at = ch.fromDataView(dv, 0, buf);

        expect(ch.type).toBe(3);
        expect(ch.id).toBe(7);
        expect(at).toBe(2);
    });

    it('should handle max uint8 values', () => {
        const buf = new ArrayBuffer(2);
        const dv = new DataView(buf);
        dv.setUint8(0, 255);
        dv.setUint8(1, 255);

        const ch = new SpiceChannelId();
        const at = ch.fromDataView(dv, 0, buf);

        expect(ch.type).toBe(255);
        expect(ch.id).toBe(255);
        expect(at).toBe(2);
    });

    it('should deserialize from a non-zero offset', () => {
        const buf = new ArrayBuffer(10);
        const dv = new DataView(buf);
        dv.setUint8(4, 10);
        dv.setUint8(5, 20);

        const ch = new SpiceChannelId();
        const at = ch.fromDataView(dv, 4, buf);

        expect(ch.type).toBe(10);
        expect(ch.id).toBe(20);
        expect(at).toBe(6);
    });
});

// ---------------------------------------------------------------------------
// SpiceRect
// ---------------------------------------------------------------------------

describe('SpiceRect', () => {
    it('should deserialize all four coordinates', () => {
        const buf = new ArrayBuffer(16);
        const dv = new DataView(buf);
        dv.setUint32(0, 10, true);   // top
        dv.setUint32(4, 20, true);   // left
        dv.setUint32(8, 110, true);  // bottom
        dv.setUint32(12, 220, true); // right

        const rect = new SpiceRect();
        const at = rect.fromDataView(dv, 0, buf);

        expect(rect.top).toBe(10);
        expect(rect.left).toBe(20);
        expect(rect.bottom).toBe(110);
        expect(rect.right).toBe(220);
        expect(at).toBe(16);
    });

    it('should handle zero-sized rect', () => {
        const buf = new ArrayBuffer(16);
        const dv = new DataView(buf);
        // all zeros by default

        const rect = new SpiceRect();
        rect.fromDataView(dv, 0, buf);

        expect(rect.top).toBe(0);
        expect(rect.left).toBe(0);
        expect(rect.bottom).toBe(0);
        expect(rect.right).toBe(0);
    });

    it('isSameSize returns true for rects with equal dimensions', () => {
        const buf = new ArrayBuffer(32);
        const dv = new DataView(buf);

        // rect1: top=5, left=10, bottom=25, right=50 => h=20, w=40
        dv.setUint32(0, 5, true);
        dv.setUint32(4, 10, true);
        dv.setUint32(8, 25, true);
        dv.setUint32(12, 50, true);

        // rect2: top=0, left=0, bottom=20, right=40 => h=20, w=40
        dv.setUint32(16, 0, true);
        dv.setUint32(20, 0, true);
        dv.setUint32(24, 20, true);
        dv.setUint32(28, 40, true);

        const r1 = new SpiceRect();
        r1.fromDataView(dv, 0, buf);
        const r2 = new SpiceRect();
        r2.fromDataView(dv, 16, buf);

        expect(r1.isSameSize(r2)).toBe(true);
    });

    it('isSameSize returns false for rects with different dimensions', () => {
        const r1 = new SpiceRect();
        r1.top = 0; r1.left = 0; r1.bottom = 10; r1.right = 20;

        const r2 = new SpiceRect();
        r2.top = 0; r2.left = 0; r2.bottom = 15; r2.right = 20;

        expect(r1.isSameSize(r2)).toBe(false);
    });
});

// ---------------------------------------------------------------------------
// SpiceClipRects
// ---------------------------------------------------------------------------

describe('SpiceClipRects', () => {
    it('should deserialize zero rects', () => {
        const buf = new ArrayBuffer(4);
        const dv = new DataView(buf);
        dv.setUint32(0, 0, true); // numRects = 0

        const cr = new SpiceClipRects();
        const at = cr.fromDataView(dv, 0, buf);

        expect(cr.numRects).toBe(0);
        expect(cr.rects).toHaveLength(0);
        expect(at).toBe(4);
    });

    it('should deserialize two rects', () => {
        // 4 bytes numRects + 2 * 16 bytes = 36 bytes
        const buf = new ArrayBuffer(36);
        const dv = new DataView(buf);
        dv.setUint32(0, 2, true); // numRects = 2

        // rect 0: top=1, left=2, bottom=3, right=4
        dv.setUint32(4, 1, true);
        dv.setUint32(8, 2, true);
        dv.setUint32(12, 3, true);
        dv.setUint32(16, 4, true);

        // rect 1: top=10, left=20, bottom=30, right=40
        dv.setUint32(20, 10, true);
        dv.setUint32(24, 20, true);
        dv.setUint32(28, 30, true);
        dv.setUint32(32, 40, true);

        const cr = new SpiceClipRects();
        const at = cr.fromDataView(dv, 0, buf);

        expect(cr.numRects).toBe(2);
        expect(cr.rects).toHaveLength(2);
        expect(cr.rects[0]!.top).toBe(1);
        expect(cr.rects[0]!.right).toBe(4);
        expect(cr.rects[1]!.top).toBe(10);
        expect(cr.rects[1]!.right).toBe(40);
        expect(at).toBe(36);
    });
});

// ---------------------------------------------------------------------------
// SpiceClip
// ---------------------------------------------------------------------------

describe('SpiceClip', () => {
    it('should deserialize NONE type without rects', () => {
        const buf = new ArrayBuffer(1);
        const dv = new DataView(buf);
        dv.setUint8(0, SpiceClipType.NONE); // type = 0

        const clip = new SpiceClip();
        const at = clip.fromDataView(dv, 0, buf);

        expect(clip.type).toBe(SpiceClipType.NONE);
        expect(clip.rects).toBeNull();
        expect(at).toBe(1);
    });

    it('should deserialize RECTS type with one rect', () => {
        // 1 byte type + 4 bytes numRects + 16 bytes rect = 21
        const buf = new ArrayBuffer(21);
        const dv = new DataView(buf);
        dv.setUint8(0, SpiceClipType.RECTS); // type = 1
        dv.setUint32(1, 1, true);            // numRects = 1
        dv.setUint32(5, 100, true);          // top
        dv.setUint32(9, 200, true);          // left
        dv.setUint32(13, 300, true);         // bottom
        dv.setUint32(17, 400, true);         // right

        const clip = new SpiceClip();
        const at = clip.fromDataView(dv, 0, buf);

        expect(clip.type).toBe(SpiceClipType.RECTS);
        expect(clip.rects).not.toBeNull();
        expect(clip.rects!.numRects).toBe(1);
        expect(clip.rects!.rects[0]!.top).toBe(100);
        expect(clip.rects!.rects[0]!.right).toBe(400);
        expect(at).toBe(21);
    });
});

// ---------------------------------------------------------------------------
// SpiceImageDescriptor
// ---------------------------------------------------------------------------

describe('SpiceImageDescriptor', () => {
    it('should deserialize all fields', () => {
        const buf = new ArrayBuffer(18);
        const dv = new DataView(buf);
        dv.setBigUint64(0, 0x123456789ABCDEF0n, true); // id
        dv.setUint8(8, SpiceImageType.BITMAP);           // type = 0
        dv.setUint8(9, 3);                               // flags
        dv.setUint32(10, 1920, true);                    // width
        dv.setUint32(14, 1080, true);                    // height

        const desc = new SpiceImageDescriptor();
        const at = desc.fromDataView(dv, 0, buf);

        expect(desc.id).toBe(0x123456789ABCDEF0n);
        expect(desc.type).toBe(SpiceImageType.BITMAP);
        expect(desc.flags).toBe(3);
        expect(desc.width).toBe(1920);
        expect(desc.height).toBe(1080);
        expect(at).toBe(18);
    });

    it('should handle zero id and zero dimensions', () => {
        const buf = new ArrayBuffer(18);
        const dv = new DataView(buf);
        dv.setBigUint64(0, 0n, true);
        dv.setUint8(8, SpiceImageType.LZ_RGB);
        dv.setUint8(9, 0);
        dv.setUint32(10, 0, true);
        dv.setUint32(14, 0, true);

        const desc = new SpiceImageDescriptor();
        const at = desc.fromDataView(dv, 0, buf);

        expect(desc.id).toBe(0n);
        expect(desc.type).toBe(SpiceImageType.LZ_RGB);
        expect(desc.width).toBe(0);
        expect(desc.height).toBe(0);
        expect(at).toBe(18);
    });
});

// ---------------------------------------------------------------------------
// SpicePalette
// ---------------------------------------------------------------------------

describe('SpicePalette', () => {
    it('should deserialize palette with entries', () => {
        // 8 unique + 2 numEnts + 3*4 ents = 22 bytes
        const buf = new ArrayBuffer(22);
        const dv = new DataView(buf);
        dv.setBigUint64(0, 42n, true);        // unique
        dv.setUint16(8, 3, true);             // numEnts = 3
        dv.setUint32(10, 0xFF0000, true);     // ents[0] red
        dv.setUint32(14, 0x00FF00, true);     // ents[1] green
        dv.setUint32(18, 0x0000FF, true);     // ents[2] blue

        const pal = new SpicePalette();
        const at = pal.fromDataView(dv, 0, buf);

        expect(pal.unique).toBe(42n);
        expect(pal.numEnts).toBe(3);
        expect(pal.ents).toHaveLength(3);
        expect(pal.ents[0]).toBe(0xFF0000);
        expect(pal.ents[1]).toBe(0x00FF00);
        expect(pal.ents[2]).toBe(0x0000FF);
        expect(at).toBe(22);
    });

    it('should deserialize empty palette', () => {
        const buf = new ArrayBuffer(10);
        const dv = new DataView(buf);
        dv.setBigUint64(0, 99n, true);
        dv.setUint16(8, 0, true); // numEnts = 0

        const pal = new SpicePalette();
        const at = pal.fromDataView(dv, 0, buf);

        expect(pal.unique).toBe(99n);
        expect(pal.numEnts).toBe(0);
        expect(pal.ents).toHaveLength(0);
        expect(at).toBe(10);
    });
});

// ---------------------------------------------------------------------------
// SpiceBitmap
// ---------------------------------------------------------------------------

describe('SpiceBitmap', () => {
    it('should deserialize bitmap without palette (offset = 0)', () => {
        // 1 format + 1 flags + 4 x + 4 y + 4 stride + 4 offset = 18 bytes
        // Then data = mb.slice(18) — add 8 bytes of pixel data
        const totalSize = 18 + 8;
        const buf = new ArrayBuffer(totalSize);
        const dv = new DataView(buf);
        dv.setUint8(0, 8);                // format (32BIT)
        dv.setUint8(1, 0);                // flags = 0 (no PAL_FROM_CACHE)
        dv.setUint32(2, 640, true);       // x (width)
        dv.setUint32(6, 480, true);       // y (height)
        dv.setUint32(10, 2560, true);     // stride
        dv.setUint32(14, 0, true);        // offset = 0 (no palette)
        // bytes 18..25 are pixel data
        dv.setUint8(18, 0xAA);
        dv.setUint8(25, 0xBB);

        const bmp = new SpiceBitmap();
        const at = bmp.fromDataView(dv, 0, buf);

        expect(bmp.format).toBe(8);
        expect(bmp.flags).toBe(0);
        expect(bmp.x).toBe(640);
        expect(bmp.y).toBe(480);
        expect(bmp.stride).toBe(2560);
        expect(bmp.palette).toBeNull();
        expect(bmp.data.byteLength).toBe(8);
        expect(new Uint8Array(bmp.data)[0]).toBe(0xAA);
        expect(at).toBe(totalSize);
    });

    it('should deserialize bitmap with PAL_FROM_CACHE flag', () => {
        // 1 format + 1 flags + 4 x + 4 y + 4 stride + 8 paletteId = 22
        // Then data = mb.slice(22) — add 4 bytes
        const totalSize = 22 + 4;
        const buf = new ArrayBuffer(totalSize);
        const dv = new DataView(buf);
        dv.setUint8(0, 5);                                  // format (8BIT)
        dv.setUint8(1, SpiceBitmapFlags.PAL_FROM_CACHE);    // flags = 2
        dv.setUint32(2, 320, true);                         // x
        dv.setUint32(6, 240, true);                         // y
        dv.setUint32(10, 320, true);                        // stride
        dv.setBigUint64(14, 0xDEADBEEFCAFE0001n, true);    // paletteId
        // pixel data at 22..25
        dv.setUint8(22, 0x11);

        const bmp = new SpiceBitmap();
        const at = bmp.fromDataView(dv, 0, buf);

        expect(bmp.format).toBe(5);
        expect(bmp.flags).toBe(SpiceBitmapFlags.PAL_FROM_CACHE);
        expect(bmp.x).toBe(320);
        expect(bmp.y).toBe(240);
        expect(bmp.stride).toBe(320);
        expect(bmp.paletteId).toBe(0xDEADBEEFCAFE0001n);
        expect(bmp.data.byteLength).toBe(4);
        expect(at).toBe(totalSize);
    });

    it('should deserialize bitmap with inline palette (non-zero offset)', () => {
        // Layout:
        // [0]  format (1)
        // [1]  flags (1)
        // [2]  x (4)
        // [6]  y (4)
        // [10] stride (4)
        // [14] offset (4) — points to byte 18 where palette starts
        // Then data = mb.slice(18)
        //
        // Palette at offset 18:
        // [18] unique (8)
        // [26] numEnts (2)
        // [28] ents[0] (4)
        // Total = 32
        const totalSize = 32;
        const buf = new ArrayBuffer(totalSize);
        const dv = new DataView(buf);
        dv.setUint8(0, 5);            // format
        dv.setUint8(1, 0);            // flags = 0
        dv.setUint32(2, 8, true);     // x
        dv.setUint32(6, 8, true);     // y
        dv.setUint32(10, 8, true);    // stride
        dv.setUint32(14, 18, true);   // offset → palette starts at byte 18

        // Palette at byte 18
        dv.setBigUint64(18, 7n, true);      // unique
        dv.setUint16(26, 1, true);          // numEnts = 1
        dv.setUint32(28, 0xAABBCCDD, true); // ents[0]

        const bmp = new SpiceBitmap();
        const at = bmp.fromDataView(dv, 0, buf);

        expect(bmp.palette).not.toBeNull();
        expect(bmp.palette!.unique).toBe(7n);
        expect(bmp.palette!.numEnts).toBe(1);
        expect(bmp.palette!.ents[0]).toBe(0xAABBCCDD);
        // data = mb.slice(18) because offset field ends at 18
        expect(bmp.data.byteLength).toBe(totalSize - 18);
        expect(at).toBe(totalSize);
    });
});

// ---------------------------------------------------------------------------
// SpicePoint
// ---------------------------------------------------------------------------

describe('SpicePoint', () => {
    it('should deserialize x and y as uint32', () => {
        const buf = new ArrayBuffer(8);
        const dv = new DataView(buf);
        dv.setUint32(0, 1024, true);
        dv.setUint32(4, 768, true);

        const pt = new SpicePoint();
        const at = pt.fromDataView(dv, 0, buf);

        expect(pt.x).toBe(1024);
        expect(pt.y).toBe(768);
        expect(at).toBe(8);
    });

    it('should handle large uint32 values', () => {
        const buf = new ArrayBuffer(8);
        const dv = new DataView(buf);
        dv.setUint32(0, 0xFFFFFFFF, true);
        dv.setUint32(4, 0x80000000, true);

        const pt = new SpicePoint();
        const at = pt.fromDataView(dv, 0, buf);

        expect(pt.x).toBe(0xFFFFFFFF);
        expect(pt.y).toBe(0x80000000);
        expect(at).toBe(8);
    });
});

// ---------------------------------------------------------------------------
// SpicePoint16
// ---------------------------------------------------------------------------

describe('SpicePoint16', () => {
    it('should deserialize x and y as uint16', () => {
        const buf = new ArrayBuffer(4);
        const dv = new DataView(buf);
        dv.setUint16(0, 512, true);
        dv.setUint16(2, 384, true);

        const pt = new SpicePoint16();
        const at = pt.fromDataView(dv, 0, buf);

        expect(pt.x).toBe(512);
        expect(pt.y).toBe(384);
        expect(at).toBe(4);
    });

    it('should handle max uint16 values', () => {
        const buf = new ArrayBuffer(4);
        const dv = new DataView(buf);
        dv.setUint16(0, 0xFFFF, true);
        dv.setUint16(2, 0xFFFF, true);

        const pt = new SpicePoint16();
        const at = pt.fromDataView(dv, 0, buf);

        expect(pt.x).toBe(65535);
        expect(pt.y).toBe(65535);
        expect(at).toBe(4);
    });
});

// ---------------------------------------------------------------------------
// SpiceCursorHeader
// ---------------------------------------------------------------------------

describe('SpiceCursorHeader', () => {
    it('should deserialize all cursor header fields', () => {
        const buf = new ArrayBuffer(17);
        const dv = new DataView(buf);
        dv.setBigUint64(0, 0xABCDn, true);  // unique
        dv.setUint8(8, 0);                    // type (ALPHA)
        dv.setUint16(9, 32, true);            // width
        dv.setUint16(11, 32, true);           // height
        dv.setUint16(13, 16, true);           // hotSpotX
        dv.setUint16(15, 16, true);           // hotSpotY

        const hdr = new SpiceCursorHeader();
        const at = hdr.fromDataView(dv, 0, buf);

        expect(hdr.unique).toBe(0xABCDn);
        expect(hdr.type).toBe(0);
        expect(hdr.width).toBe(32);
        expect(hdr.height).toBe(32);
        expect(hdr.hotSpotX).toBe(16);
        expect(hdr.hotSpotY).toBe(16);
        expect(at).toBe(17);
    });

    it('should handle zero-dimension cursor', () => {
        const buf = new ArrayBuffer(17);
        const dv = new DataView(buf);
        dv.setBigUint64(0, 0n, true);
        dv.setUint8(8, 1); // MONO type
        dv.setUint16(9, 0, true);
        dv.setUint16(11, 0, true);
        dv.setUint16(13, 0, true);
        dv.setUint16(15, 0, true);

        const hdr = new SpiceCursorHeader();
        const at = hdr.fromDataView(dv, 0, buf);

        expect(hdr.unique).toBe(0n);
        expect(hdr.type).toBe(1);
        expect(hdr.width).toBe(0);
        expect(hdr.height).toBe(0);
        expect(at).toBe(17);
    });
});

// ---------------------------------------------------------------------------
// SpiceCursor
// ---------------------------------------------------------------------------

describe('SpiceCursor', () => {
    it('should deserialize cursor with NONE flag (no header or data)', () => {
        const buf = new ArrayBuffer(2);
        const dv = new DataView(buf);
        dv.setUint16(0, SpiceCursorFlags.NONE, true); // flags = 1

        const cursor = new SpiceCursor();
        const at = cursor.fromDataView(dv, 0, buf);

        expect(cursor.flags).toBe(SpiceCursorFlags.NONE);
        expect(cursor.header).toBeNull();
        expect(at).toBe(2);
    });

    it('should deserialize cursor with header and data', () => {
        // 2 flags + 17 header + 4 trailing pixel data = 23
        const totalSize = 23;
        const buf = new ArrayBuffer(totalSize);
        const dv = new DataView(buf);
        dv.setUint16(0, 0, true);              // flags = 0 (not NONE)
        // header starts at 2
        dv.setBigUint64(2, 555n, true);        // unique
        dv.setUint8(10, 0);                    // type ALPHA
        dv.setUint16(11, 16, true);            // width
        dv.setUint16(13, 16, true);            // height
        dv.setUint16(15, 8, true);             // hotSpotX
        dv.setUint16(17, 8, true);             // hotSpotY
        // pixel data at 19..22
        dv.setUint8(19, 0xDD);
        dv.setUint8(20, 0xEE);
        dv.setUint8(21, 0xFF);
        dv.setUint8(22, 0x11);

        const cursor = new SpiceCursor();
        const at = cursor.fromDataView(dv, 0, buf);

        expect(cursor.flags).toBe(0);
        expect(cursor.header).not.toBeNull();
        expect(cursor.header!.unique).toBe(555n);
        expect(cursor.header!.width).toBe(16);
        expect(cursor.header!.height).toBe(16);
        expect(cursor.header!.hotSpotX).toBe(8);
        expect(cursor.header!.hotSpotY).toBe(8);
        expect(cursor.data.byteLength).toBe(4); // mb.slice(19) with total 23
        expect(new Uint8Array(cursor.data)[0]).toBe(0xDD);
        expect(at).toBe(totalSize);
    });

    it('should treat CACHE_ME flag (without NONE bit) as having a header', () => {
        // flags = CACHE_ME (2) — does NOT have NONE bit set, so header is read
        const totalSize = 2 + 17; // no trailing data
        const buf = new ArrayBuffer(totalSize);
        const dv = new DataView(buf);
        dv.setUint16(0, SpiceCursorFlags.CACHE_ME, true); // flags = 2
        dv.setBigUint64(2, 1n, true);
        dv.setUint8(10, 6);         // type COLOR32
        dv.setUint16(11, 1, true);  // width
        dv.setUint16(13, 1, true);  // height
        dv.setUint16(15, 0, true);  // hotSpotX
        dv.setUint16(17, 0, true);  // hotSpotY

        const cursor = new SpiceCursor();
        const at = cursor.fromDataView(dv, 0, buf);

        expect(cursor.flags).toBe(SpiceCursorFlags.CACHE_ME);
        expect(cursor.header).not.toBeNull();
        expect(cursor.header!.type).toBe(6);
        expect(cursor.data.byteLength).toBe(0); // no data after header
        expect(at).toBe(totalSize);
    });
});

// ---------------------------------------------------------------------------
// SpiceSurface
// ---------------------------------------------------------------------------

describe('SpiceSurface', () => {
    it('should deserialize all surface fields', () => {
        const buf = new ArrayBuffer(20);
        const dv = new DataView(buf);
        dv.setUint32(0, 42, true);     // surfaceId
        dv.setUint32(4, 1920, true);   // width
        dv.setUint32(8, 1080, true);   // height
        dv.setUint32(12, 32, true);    // format (32_xRGB)
        dv.setUint32(16, 1, true);     // flags (PRIMARY)

        const surf = new SpiceSurface();
        const at = surf.fromDataView(dv, 0, buf);

        expect(surf.surfaceId).toBe(42);
        expect(surf.width).toBe(1920);
        expect(surf.height).toBe(1080);
        expect(surf.format).toBe(32);
        expect(surf.flags).toBe(1);
        expect(at).toBe(20);
    });

    it('should handle zero values', () => {
        const buf = new ArrayBuffer(20);
        const dv = new DataView(buf);
        // all zeros

        const surf = new SpiceSurface();
        const at = surf.fromDataView(dv, 0, buf);

        expect(surf.surfaceId).toBe(0);
        expect(surf.width).toBe(0);
        expect(surf.height).toBe(0);
        expect(surf.format).toBe(0);
        expect(surf.flags).toBe(0);
        expect(at).toBe(20);
    });

    it('should deserialize from a non-zero offset', () => {
        const buf = new ArrayBuffer(30);
        const dv = new DataView(buf);
        const offset = 10;
        dv.setUint32(offset, 7, true);
        dv.setUint32(offset + 4, 800, true);
        dv.setUint32(offset + 8, 600, true);
        dv.setUint32(offset + 12, 96, true);
        dv.setUint32(offset + 16, 0, true);

        const surf = new SpiceSurface();
        const at = surf.fromDataView(dv, offset, buf);

        expect(surf.surfaceId).toBe(7);
        expect(surf.width).toBe(800);
        expect(surf.height).toBe(600);
        expect(surf.format).toBe(96);
        expect(at).toBe(30);
    });
});

// ---------------------------------------------------------------------------
// SpiceImage — SURFACE type
// ---------------------------------------------------------------------------

describe('SpiceImage', () => {
    it('should deserialize SURFACE image type', () => {
        // 18 descriptor + 4 surfaceId = 22
        const buf = new ArrayBuffer(22);
        const dv = new DataView(buf);
        // descriptor
        dv.setBigUint64(0, 100n, true);                  // id
        dv.setUint8(8, SpiceImageType.SURFACE);           // type = 104
        dv.setUint8(9, 0);                                // flags
        dv.setUint32(10, 800, true);                      // width
        dv.setUint32(14, 600, true);                      // height
        // surfaceId
        dv.setUint32(18, 5, true);

        const img = new SpiceImage();
        const at = img.fromDataView(dv, 0, buf);

        expect(img.descriptor.id).toBe(100n);
        expect(img.descriptor.type).toBe(SpiceImageType.SURFACE);
        expect(img.descriptor.width).toBe(800);
        expect(img.descriptor.height).toBe(600);
        expect(img.surfaceId).toBe(5);
        expect(img.bitmap).toBeNull();
        expect(img.lzRgb).toBeNull();
        expect(img.jpeg).toBeNull();
        expect(img.jpegAlpha).toBeNull();
        expect(at).toBe(22);
    });

    it('should deserialize JPEG image type', () => {
        // 18 descriptor + 4 jpeg data_size + N jpeg data bytes
        const jpegPayload = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00]);
        const totalSize = 18 + 4 + jpegPayload.length;
        const buf = new ArrayBuffer(totalSize);
        const dv = new DataView(buf);
        // descriptor
        dv.setBigUint64(0, 200n, true);
        dv.setUint8(8, SpiceImageType.JPEG);  // type = 105
        dv.setUint8(9, 0);
        dv.setUint32(10, 100, true);
        dv.setUint32(14, 100, true);
        // jpeg data_size
        dv.setUint32(18, jpegPayload.length, true);
        // jpeg data
        const u8 = new Uint8Array(buf);
        u8.set(jpegPayload, 22);

        const img = new SpiceImage();
        const at = img.fromDataView(dv, 0, buf);

        expect(img.descriptor.type).toBe(SpiceImageType.JPEG);
        expect(img.jpeg).not.toBeNull();
        expect(img.jpeg!.data_size).toBe(jpegPayload.length);
        expect(img.jpeg!.data.byteLength).toBe(jpegPayload.length);
        expect(new Uint8Array(img.jpeg!.data)[0]).toBe(0xFF);
        expect(at).toBe(totalSize);
    });

    it('should deserialize LZ_RGB image type with big-endian header fields', () => {
        // descriptor: 18 bytes
        // lz_rgb:
        //   length (uint32 LE): 4
        //   magic (4 bytes read reversed)
        //   version (uint32 BE): 4
        //   type (uint32 BE): 4
        //   width (uint32 BE): 4
        //   height (uint32 BE): 4
        //   stride (uint32 BE): 4
        //   top_down (uint32 BE): 4
        //   = 4 + 28 = 32 bytes for header fields
        //   Then data = mb.slice(at, length + at - headerSize)
        //   headerSize = 28 (from magic to top_down)
        //   So data length = length - 28 bytes

        const lzDataPayload = new Uint8Array([0x01, 0x02, 0x03, 0x04]);
        const headerFieldsSize = 28; // magic+version+type+width+height+stride+top_down
        const lzLength = headerFieldsSize + lzDataPayload.length; // total length of LZ content

        // Total buffer: 18 (descriptor) + 4 (length field) + 28 (header) + 4 (data)
        const totalSize = 18 + 4 + headerFieldsSize + lzDataPayload.length;
        const buf = new ArrayBuffer(totalSize);
        const dv = new DataView(buf);

        // Descriptor
        dv.setBigUint64(0, 300n, true);
        dv.setUint8(8, SpiceImageType.LZ_RGB);  // type = 101
        dv.setUint8(9, 0);
        dv.setUint32(10, 64, true);
        dv.setUint32(14, 64, true);

        // LZ RGB
        let at = 18;
        dv.setUint32(at, lzLength, true); at += 4; // length (LE)

        // Magic: "LZ__" — stored such that reading bytes [at+3],[at+2],[at+1],[at+0] gives "LZ__"
        // The code reads: for (i=3..0) magic += String.fromCharCode(dv.getUint8(at + i))
        // So byte at+3='L', at+2='Z', at+1='_', at+0='_'
        dv.setUint8(at + 0, '_'.charCodeAt(0));
        dv.setUint8(at + 1, '_'.charCodeAt(0));
        dv.setUint8(at + 2, 'Z'.charCodeAt(0));
        dv.setUint8(at + 3, 'L'.charCodeAt(0));
        at += 4;

        // Big-endian fields
        dv.setUint32(at, 1);     at += 4; // version (BE)
        dv.setUint32(at, 8);     at += 4; // type (RGB32) (BE)
        dv.setUint32(at, 64);    at += 4; // width (BE)
        dv.setUint32(at, 64);    at += 4; // height (BE)
        dv.setUint32(at, 256);   at += 4; // stride (BE)
        dv.setUint32(at, 1);     at += 4; // top_down (BE)

        // LZ data payload
        new Uint8Array(buf).set(lzDataPayload, at);

        const img = new SpiceImage();
        const returnedAt = img.fromDataView(dv, 0, buf);

        expect(img.descriptor.type).toBe(SpiceImageType.LZ_RGB);
        expect(img.lzRgb).not.toBeNull();
        expect(img.lzRgb!.length).toBe(lzLength);
        expect(img.lzRgb!.magic).toBe('LZ__');
        expect(img.lzRgb!.version).toBe(1);
        expect(img.lzRgb!.type).toBe(8);
        expect(img.lzRgb!.width).toBe(64);
        expect(img.lzRgb!.height).toBe(64);
        expect(img.lzRgb!.stride).toBe(256);
        expect(img.lzRgb!.top_down).toBe(1);
        expect(img.lzRgb!.data.byteLength).toBe(lzDataPayload.length);
        expect(new Uint8Array(img.lzRgb!.data)[0]).toBe(0x01);
        expect(returnedAt).toBe(totalSize);
    });

    it('should deserialize BITMAP image type', () => {
        // 18 descriptor + bitmap (1+1+4+4+4+4=18 with offset=0, no palette) + 2 data bytes
        const totalSize = 18 + 18 + 2;
        const buf = new ArrayBuffer(totalSize);
        const dv = new DataView(buf);
        // descriptor
        dv.setBigUint64(0, 400n, true);
        dv.setUint8(8, SpiceImageType.BITMAP);
        dv.setUint8(9, 0);
        dv.setUint32(10, 2, true);   // width
        dv.setUint32(14, 1, true);   // height
        // bitmap at offset 18
        dv.setUint8(18, 8);          // format 32BIT
        dv.setUint8(19, 0);          // flags
        dv.setUint32(20, 2, true);   // x
        dv.setUint32(24, 1, true);   // y
        dv.setUint32(28, 8, true);   // stride
        dv.setUint32(32, 0, true);   // offset = 0 (no palette)
        // pixel data at 36
        dv.setUint8(36, 0xCA);
        dv.setUint8(37, 0xFE);

        const img = new SpiceImage();
        const returnedAt = img.fromDataView(dv, 0, buf);

        expect(img.bitmap).not.toBeNull();
        expect(img.bitmap!.format).toBe(8);
        expect(img.bitmap!.x).toBe(2);
        expect(img.bitmap!.y).toBe(1);
        expect(img.bitmap!.data.byteLength).toBe(2);
        expect(new Uint8Array(img.bitmap!.data)[0]).toBe(0xCA);
        expect(returnedAt).toBe(totalSize);
    });
});
