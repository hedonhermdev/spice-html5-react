/*
   Copyright (C) 2012 by Jeremy P. White <jwhite@codeweavers.com>
   Copyright (C) 2012 by Aric Stewart <aric@codeweavers.com>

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
**  quic.ts
**      QUIC image decompression module.
**      Faithfully converted from quic.js.
**      Implements QUIC RGB, RGBA, and GRAY decompression with typed channel
**      state, model, bucket, and arithmetic coding structures.
**--------------------------------------------------------------------------*/

import { type SpiceQuicData } from './spicetype';

// ---------------------------------------------------------------------------
// QUIC image type constants (local to QUIC codec, not in shared enums)
// ---------------------------------------------------------------------------

export const QuicImageType = {
    INVALID: 0,
    GRAY: 1,
    RGB16: 2,
    RGB24: 3,
    RGB32: 4,
    RGBA: 5,
} as const;

export type QuicImageTypeValue = (typeof QuicImageType)[keyof typeof QuicImageType];

// ---------------------------------------------------------------------------
// QUIC model/codec constants
// ---------------------------------------------------------------------------

const DEFevol = 3;
const DEFwmimax = 6;
const DEFwminext = 2048;
const DEFmaxclen = 26;
const evol: number = DEFevol;
const wmimax: number = DEFwmimax;
const wminext: number = DEFwminext;

// ---------------------------------------------------------------------------
// Pixel layout constants for rgb32
// ---------------------------------------------------------------------------

const rgb32_pixel_pad = 3;
const rgb32_pixel_r = 2;
const rgb32_pixel_g = 1;
const rgb32_pixel_b = 0;
const rgb32_pixel_size = 4;

// ---------------------------------------------------------------------------
// Family structures for Golomb coding
// ---------------------------------------------------------------------------

interface QuicFamily {
    nGRcodewords: number[];
    notGRcwlen: number[];
    notGRprefixmask: number[];
    notGRsuffixlen: number[];
    xlatU2L: number[];
    xlatL2U: number[];
}

function createFamily(): QuicFamily {
    return {
        nGRcodewords: [0, 0, 0, 0, 0, 0, 0, 0],
        notGRcwlen: [0, 0, 0, 0, 0, 0, 0, 0],
        notGRprefixmask: [0, 0, 0, 0, 0, 0, 0, 0],
        notGRsuffixlen: [0, 0, 0, 0, 0, 0, 0, 0],
        xlatU2L: [],
        xlatL2U: [],
    };
}

const family_5bpc: QuicFamily = createFamily();
const family_8bpc: QuicFamily = createFamily();

// ---------------------------------------------------------------------------
// Lookup tables
// ---------------------------------------------------------------------------

const bppmask: number[] = [
    0x00000000,
    0x00000001, 0x00000003, 0x00000007, 0x0000000f,
    0x0000001f, 0x0000003f, 0x0000007f, 0x000000ff,
    0x000001ff, 0x000003ff, 0x000007ff, 0x00000fff,
    0x00001fff, 0x00003fff, 0x00007fff, 0x0000ffff,
    0x0001ffff, 0x0003ffff, 0x0007ffff, 0x000fffff,
    0x001fffff, 0x003fffff, 0x007fffff, 0x00ffffff,
    0x01ffffff, 0x03ffffff, 0x07ffffff, 0x0fffffff,
    0x1fffffff, 0x3fffffff, 0x7fffffff, 0xffffffff,
];

const zeroLUT: number[] = [];

const besttrigtab: number[][] = [
    [550, 900, 800, 700, 500, 350, 300, 200, 180, 180, 160],
    [110, 550, 900, 800, 550, 400, 350, 250, 140, 160, 140],
    [100, 120, 550, 900, 700, 500, 400, 300, 220, 250, 160],
];

const J: number[] = [
    0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 5, 5, 6, 6,
    7, 7, 8, 9, 10, 11, 12, 13, 14, 15,
];

const lzeroes: number[] = [
    8, 7, 6, 6, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 4, 4, 3, 3, 3, 3, 3, 3, 3, 3, 3,
    3, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2,
    2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0,
];

const tabrand_chaos: number[] = [
    0x02c57542, 0x35427717, 0x2f5a2153, 0x9244f155, 0x7bd26d07, 0x354c6052,
    0x57329b28, 0x2993868e, 0x6cd8808c, 0x147b46e0, 0x99db66af, 0xe32b4cac,
    0x1b671264, 0x9d433486, 0x62a4c192, 0x06089a4b, 0x9e3dce44, 0xdaabee13,
    0x222425ea, 0xa46f331d, 0xcd589250, 0x8bb81d7f, 0xc8b736b9, 0x35948d33,
    0xd7ac7fd0, 0x5fbe2803, 0x2cfbc105, 0x013dbc4e, 0x7a37820f, 0x39f88e9e,
    0xedd58794, 0xc5076689, 0xfcada5a4, 0x64c2f46d, 0xb3ba3243, 0x8974b4f9,
    0x5a05aebd, 0x20afcd00, 0x39e2b008, 0x88a18a45, 0x600bde29, 0xf3971ace,
    0xf37b0a6b, 0x7041495b, 0x70b707ab, 0x06beffbb, 0x4206051f, 0xe13c4ee3,
    0xc1a78327, 0x91aa067c, 0x8295f72a, 0x732917a6, 0x1d871b4d, 0x4048f136,
    0xf1840e7e, 0x6a6048c1, 0x696cb71a, 0x7ff501c3, 0x0fc6310b, 0x57e0f83d,
    0x8cc26e74, 0x11a525a2, 0x946934c7, 0x7cd888f0, 0x8f9d8604, 0x4f86e73b,
    0x04520316, 0xdeeea20c, 0xf1def496, 0x67687288, 0xf540c5b2, 0x22401484,
    0x3478658a, 0xc2385746, 0x01979c2c, 0x5dad73c8, 0x0321f58b, 0xf0fedbee,
    0x92826ddf, 0x284bec73, 0x5b1a1975, 0x03df1e11, 0x20963e01, 0xa17cf12b,
    0x740d776e, 0xa7a6bf3c, 0x01b5cce4, 0x1118aa76, 0xfc6fac0a, 0xce927e9b,
    0x00bf2567, 0x806f216c, 0xbca69056, 0x795bd3e9, 0xc9dc4557, 0x8929b6c2,
    0x789d52ec, 0x3f3fbf40, 0xb9197368, 0xa38c15b5, 0xc3b44fa8, 0xca8333b0,
    0xb7e8d590, 0xbe807feb, 0xbf5f8360, 0xd99e2f5c, 0x372928e1, 0x7c757c4c,
    0x0db5b154, 0xc01ede02, 0x1fc86e78, 0x1f3985be, 0xb4805c77, 0x00c880fa,
    0x974c1b12, 0x35ab0214, 0xb2dc840d, 0x5b00ae37, 0xd313b026, 0xb260969d,
    0x7f4c8879, 0x1734c4d3, 0x49068631, 0xb9f6a021, 0x6b863e6f, 0xcee5debf,
    0x29f8c9fb, 0x53dd6880, 0x72b61223, 0x1f67a9fd, 0x0a0f6993, 0x13e59119,
    0x11cca12e, 0xfe6b6766, 0x16b6effc, 0x97918fc4, 0xc2b8a563, 0x94f2f741,
    0x0bfa8c9a, 0xd1537ae8, 0xc1da349c, 0x873c60ca, 0x95005b85, 0x9b5c080e,
    0xbc8abbd9, 0xe1eab1d2, 0x6dac9070, 0x4ea9ebf1, 0xe0cf30d4, 0x1ef5bd7b,
    0xd161043e, 0x5d2fa2e2, 0xff5d3cae, 0x86ed9f87, 0x2aa1daa1, 0xbd731a34,
    0x9e8f4b22, 0xb1c2c67a, 0xc21758c9, 0xa182215d, 0xccb01948, 0x8d168df7,
    0x04238cfe, 0x368c3dbc, 0x0aeadca5, 0xbad21c24, 0x0a71fee5, 0x9fc5d872,
    0x54c152c6, 0xfc329483, 0x6783384a, 0xeddb3e1c, 0x65f90e30, 0x884ad098,
    0xce81675a, 0x4b372f7d, 0x68bf9a39, 0x43445f1e, 0x40f8d8cb, 0x90d5acb6,
    0x4cd07282, 0x349eeb06, 0x0c9d5332, 0x520b24ef, 0x80020447, 0x67976491,
    0x2f931ca3, 0xfe9b0535, 0xfcd30220, 0x61a9e6cc, 0xa487d8d7, 0x3f7c5dd1,
    0x7d0127c5, 0x48f51d15, 0x60dea871, 0xc9a91cb7, 0x58b53bb3, 0x9d5e0b2d,
    0x624a78b4, 0x30dbee1b, 0x9bdf22e7, 0x1df5c299, 0x2d5643a7, 0xf4dd35ff,
    0x03ca8fd6, 0x53b47ed8, 0x6f2c19aa, 0xfeb0c1f4, 0x49e54438, 0x2f2577e6,
    0xbf876969, 0x72440ea9, 0xfa0bafb8, 0x74f5b3a0, 0x7dd357cd, 0x89ce1358,
    0x6ef2cdda, 0x1e7767f3, 0xa6be9fdb, 0x4f5f88f8, 0xba994a3a, 0x08ca6b65,
    0xe0893818, 0x9e00a16a, 0xf42bfc8f, 0x9972eedc, 0x749c8b51, 0x32c05f5e,
    0xd706805f, 0x6bfbb7cf, 0xd9210a10, 0x31a1db97, 0x923a9559, 0x37a7a1f6,
    0x059f8861, 0xca493e62, 0x65157e81, 0x8f6467dd, 0xab85ff9f, 0x9331aff2,
    0x8616b9f5, 0xedbd5695, 0xee7e29b1, 0x313ac44f, 0xb903112f, 0x432ef649,
    0xdc0a36c0, 0x61cf2bba, 0x81474925, 0xa8b6c7ad, 0xee5931de, 0xb2f8158d,
    0x59fb7409, 0x2e3dfaed, 0x9af25a3f, 0xe1fed4d5,
];

// ---------------------------------------------------------------------------
// Helper functions
// ---------------------------------------------------------------------------

function ceilLog2(val: number): number {
    if (val === 1) {
        return 0;
    }

    let result = 1;
    val -= 1;
    while ((val = val >>> 1)) {
        result++;
    }

    return result;
}

function familyInit(family: QuicFamily, bpc: number, limit: number): void {
    for (let l = 0; l < bpc; l++) {
        let altprefixlen = limit - bpc;
        const bppmaskVal = bppmask[bpc - l]!;
        if (altprefixlen > bppmaskVal) {
            altprefixlen = bppmaskVal;
        }

        const altcodewords = bppmask[bpc]! + 1 - (altprefixlen << l);
        family.nGRcodewords[l] = (altprefixlen << l);
        family.notGRcwlen[l] = altprefixlen + ceilLog2(altcodewords);
        family.notGRprefixmask[l] = (bppmask[32 - altprefixlen]!) >>> 0;
        family.notGRsuffixlen[l] = ceilLog2(altcodewords);
    }

    /* decorrelate_init */
    const pixelbitmask = bppmask[bpc]!;
    const pixelbitmaskshr = pixelbitmask >>> 1;
    for (let s = 0; s <= pixelbitmask; s++) {
        if (s <= pixelbitmaskshr) {
            family.xlatU2L[s] = s << 1;
        } else {
            family.xlatU2L[s] = ((pixelbitmask - s) << 1) + 1;
        }
    }

    /* correlate_init */
    for (let s = 0; s <= pixelbitmask; s++) {
        if (s & 0x01) {
            family.xlatL2U[s] = pixelbitmask - (s >>> 1);
        } else {
            family.xlatL2U[s] = (s >>> 1);
        }
    }
}

function quicImageBpc(type: number): number {
    switch (type) {
        case QuicImageType.GRAY:
            return 8;
        case QuicImageType.RGB16:
            return 5;
        case QuicImageType.RGB24:
            return 8;
        case QuicImageType.RGB32:
            return 8;
        case QuicImageType.RGBA:
            return 8;
        case QuicImageType.INVALID:
        default:
            console.log("quic: bad image type\n");
            return 0;
    }
}

function cntLZeroes(bits: number): number {
    if (bits & 0xff800000) {
        return lzeroes[bits >>> 24]!;
    } else if (bits & 0xffff8000) {
        return 8 + lzeroes[(bits >>> 16) & 0x000000ff]!;
    } else if (bits & 0xffffff80) {
        return 16 + lzeroes[(bits >>> 8) & 0x000000ff]!;
    } else {
        return 24 + lzeroes[bits & 0x000000ff]!;
    }
}

interface GolombResult {
    codewordlen: number;
    rc: number;
}

function golombDecoding8bpc(l: number, bits: number): GolombResult {
    let rc: number;
    let cwlen: number;

    if (bits < 0 || bits > family_8bpc.notGRprefixmask[l]!) {
        const zeroprefix = cntLZeroes(bits);
        cwlen = zeroprefix + 1 + l;
        rc = (zeroprefix << l) | (bits >> (32 - cwlen)) & bppmask[l]!;
    } else {
        cwlen = family_8bpc.notGRcwlen[l]!;
        rc = family_8bpc.nGRcodewords[l]! + ((bits >> (32 - cwlen)) & bppmask[family_8bpc.notGRsuffixlen[l]!]!);
    }
    return { codewordlen: cwlen, rc: rc };
}

function golombCodeLen8bpc(n: number, l: number): number {
    if (n < family_8bpc.nGRcodewords[l]!) {
        return (n >>> l) + 1 + l;
    } else {
        return family_8bpc.notGRcwlen[l]!;
    }
}

// ---------------------------------------------------------------------------
// QuicModel
// ---------------------------------------------------------------------------

class QuicModel {
    levels: number;
    nBuckets: number = 0;
    nBucketsPtrs: number = 0;
    repfirst: number = 0;
    firstsize: number = 0;
    repnext: number = 0;
    mulsize: number = 0;

    constructor(bpc: number) {
        let bend = 0;

        this.levels = 0x1 << bpc;

        switch (evol) {
            case 1:
                this.repfirst = 3;
                this.firstsize = 1;
                this.repnext = 2;
                this.mulsize = 2;
                break;
            case 3:
                this.repfirst = 1;
                this.firstsize = 1;
                this.repnext = 1;
                this.mulsize = 2;
                break;
            case 5:
                this.repfirst = 1;
                this.firstsize = 1;
                this.repnext = 1;
                this.mulsize = 4;
                break;
            case 0:
            case 2:
            case 4:
                console.log("quic: findmodelparams(): evol value obsolete!!!\n");
                break;
            default:
                console.log("quic: findmodelparams(): evol out of range!!!\n");
        }

        let repcntr = this.repfirst + 1;
        let bsize = this.firstsize;

        do {
            let bstart: number;
            if (this.nBuckets) {
                bstart = bend + 1;
            } else {
                bstart = 0;
            }

            if (!--repcntr) {
                repcntr = this.repnext;
                bsize *= this.mulsize;
            }

            bend = bstart + bsize - 1;
            if (bend + bsize >= this.levels) {
                bend = this.levels - 1;
            }

            if (!this.nBucketsPtrs) {
                this.nBucketsPtrs = this.levels;
            }

            this.nBuckets++;
        } while (bend < this.levels - 1);
    }
}

// ---------------------------------------------------------------------------
// QuicBucket
// ---------------------------------------------------------------------------

class QuicBucket {
    bestcode: number = 0;
    counters: number[] = [0, 0, 0, 0, 0, 0, 0, 0];

    reste(bpp: number): void {
        this.bestcode = bpp;
        this.counters = [0, 0, 0, 0, 0, 0, 0, 0];
    }

    updateModel8bpc(state: CommonState, curval: number, bpp: number): void {
        let bestcode = bpp - 1;
        let bestcodelen = (this.counters[bestcode] =
            (this.counters[bestcode] ?? 0) + golombCodeLen8bpc(curval, bestcode));

        for (let i = bpp - 2; i >= 0; i--) {
            const ithcodelen = (this.counters[i] =
                (this.counters[i] ?? 0) + golombCodeLen8bpc(curval, i));

            if (ithcodelen < bestcodelen) {
                bestcode = i;
                bestcodelen = ithcodelen;
            }
        }

        this.bestcode = bestcode;

        if (bestcodelen > state.wmTrigger) {
            for (let i = 0; i < bpp; i++) {
                this.counters[i] = (this.counters[i] ?? 0) >>> 1;
            }
        }
    }
}

// ---------------------------------------------------------------------------
// QuicFamilyStat
// ---------------------------------------------------------------------------

class QuicFamilyStat {
    bucketsPtrs: QuicBucket[] = [];
    bucketsBuf: QuicBucket[] = [];

    fillModelStructures(model: QuicModel): boolean {
        let bend = 0;
        let bnumber = 0;

        let repcntr = model.repfirst + 1;
        let bsize = model.firstsize;

        do {
            let bstart: number;
            if (bnumber) {
                bstart = bend + 1;
            } else {
                bstart = 0;
            }

            if (!--repcntr) {
                repcntr = model.repnext;
                bsize *= model.mulsize;
            }

            bend = bstart + bsize - 1;
            if (bend + bsize >= model.levels) {
                bend = model.levels - 1;
            }

            const bucket = new QuicBucket();
            this.bucketsBuf[bnumber] = bucket;

            for (let i = bstart; i <= bend; i++) {
                this.bucketsPtrs[i] = bucket;
            }

            bnumber++;
        } while (bend < model.levels - 1);
        return true;
    }
}

// ---------------------------------------------------------------------------
// CorrelateRow
// ---------------------------------------------------------------------------

interface CorrelateRow {
    zero: number;
    row: number[];
}

// ---------------------------------------------------------------------------
// QuicChannel
// ---------------------------------------------------------------------------

class QuicChannel {
    state: CommonState;
    familyStat8bpc: QuicFamilyStat;
    familyStat5bpc: QuicFamilyStat;
    correlateRow: CorrelateRow;
    model8bpc: QuicModel;
    model5bpc: QuicModel;
    bucketsPtrs: QuicBucket[] = [];

    constructor(model8bpc: QuicModel, model5bpc: QuicModel) {
        this.state = new CommonState();
        this.familyStat8bpc = new QuicFamilyStat();
        this.familyStat5bpc = new QuicFamilyStat();
        this.correlateRow = { zero: 0, row: [] };
        this.model8bpc = model8bpc;
        this.model5bpc = model5bpc;

        this.familyStat8bpc.fillModelStructures(this.model8bpc);
        this.familyStat5bpc.fillModelStructures(this.model5bpc);
    }

    reste(bpc: number): boolean {
        this.correlateRow = { zero: 0, row: [] };

        if (bpc === 8) {
            for (let j = 0; j < this.model8bpc.nBuckets; j++) {
                this.familyStat8bpc.bucketsBuf[j]!.reste(7);
            }
            this.bucketsPtrs = this.familyStat8bpc.bucketsPtrs;
        } else if (bpc === 5) {
            for (let j = 0; j < this.model5bpc.nBuckets; j++) {
                this.familyStat8bpc.bucketsBuf[j]!.reste(4);
            }
            this.bucketsPtrs = this.familyStat5bpc.bucketsPtrs;
        } else {
            console.log("quic: bad bpc " + bpc + "\n");
            return false;
        }

        this.state.reste();
        return true;
    }
}

// ---------------------------------------------------------------------------
// CommonState
// ---------------------------------------------------------------------------

class CommonState {
    waitcnt: number = 0;
    tabrandSeed: number = 0xff;
    wmTrigger: number = 0;
    wmidx: number = 0;
    wmileft: number = wminext;
    melcstate: number = 0;
    melclen: number = 0;
    melcorder: number = 0;

    setWmTrigger(): void {
        let wm = this.wmidx;
        if (wm > 10) {
            wm = 10;
        }

        this.wmTrigger = besttrigtab[Math.floor(evol / 2)]![wm]!;
    }

    reste(): void {
        this.waitcnt = 0;
        this.tabrandSeed = 0x0ff;
        this.wmidx = 0;
        this.wmileft = wminext;

        this.setWmTrigger();

        this.melcstate = 0;
        this.melclen = J[0]!;
        this.melcorder = 1 << this.melclen;
    }

    tabrand(): number {
        this.tabrandSeed++;
        return tabrand_chaos[this.tabrandSeed & 0x0ff]!;
    }
}

// ---------------------------------------------------------------------------
// QuicEncoder (the main decoder engine, name kept for fidelity with original)
// ---------------------------------------------------------------------------

class QuicEncoder {
    type: number = 0;
    width: number = 0;
    height: number = 0;
    ioIdx: number = 0;
    ioAvailableBits: number = 0;
    ioWord: number = 0;
    ioNextWord: number = 0;
    ioNow: Uint8Array = new Uint8Array(0);
    ioEnd: number = 0;
    rowsCompleted: number = 0;

    rgbState: CommonState = new CommonState();
    model8bpc: QuicModel;
    model5bpc: QuicModel;
    channels: QuicChannel[];

    constructor() {
        this.model8bpc = new QuicModel(8);
        this.model5bpc = new QuicModel(5);
        this.channels = [];

        for (let i = 0; i < 4; i++) {
            this.channels.push(new QuicChannel(this.model8bpc, this.model5bpc));
        }
    }

    reste(ioPtr: Uint8Array): boolean {
        this.rgbState.reste();

        this.ioNow = ioPtr;
        this.ioEnd = this.ioNow.length;
        this.ioIdx = 0;
        this.rowsCompleted = 0;
        return true;
    }

    readIoWord(): void {
        if (this.ioIdx >= this.ioEnd) {
            throw new Error("quic: out of data");
        }
        this.ioNextWord =
            (this.ioNow[this.ioIdx++]!) |
            (this.ioNow[this.ioIdx++]! << 8) |
            (this.ioNow[this.ioIdx++]! << 16) |
            (this.ioNow[this.ioIdx++]! << 24);
    }

    decodeEatbits(len: number): void {
        this.ioWord = this.ioWord << len;

        const delta = this.ioAvailableBits - len;
        if (delta >= 0) {
            this.ioAvailableBits = delta;
            this.ioWord |= this.ioNextWord >>> this.ioAvailableBits;
        } else {
            const absDelta = -1 * delta;
            this.ioWord |= this.ioNextWord << absDelta;
            this.readIoWord();
            this.ioAvailableBits = 32 - absDelta;
            this.ioWord |= this.ioNextWord >>> this.ioAvailableBits;
        }
    }

    decodeEat32bits(): void {
        this.decodeEatbits(16);
        this.decodeEatbits(16);
    }

    resteChannels(bpc: number): boolean {
        for (let i = 0; i < 4; i++) {
            if (!this.channels[i]!.reste(bpc)) {
                return false;
            }
        }
        return true;
    }

    quicDecodeBegin(ioPtr: Uint8Array): boolean {
        if (!this.reste(ioPtr)) {
            return false;
        }

        this.ioIdx = 0;
        this.ioNextWord =
            (this.ioNow[this.ioIdx++]!) |
            (this.ioNow[this.ioIdx++]! << 8) |
            (this.ioNow[this.ioIdx++]! << 16) |
            (this.ioNow[this.ioIdx++]! << 24);
        this.ioWord = this.ioNextWord;
        this.ioAvailableBits = 0;

        const magic = this.ioWord;
        this.decodeEat32bits();
        if (magic !== 0x43495551) { /* QUIC */
            console.log("quic: bad magic " + magic.toString(16));
            return false;
        }

        const version = this.ioWord;
        this.decodeEat32bits();
        if (version !== ((0 << 16) | (0 & 0xffff))) {
            console.log("quic: bad version " + version.toString(16));
            return false;
        }

        this.type = this.ioWord;
        this.decodeEat32bits();

        this.width = this.ioWord;
        this.decodeEat32bits();

        this.height = this.ioWord;
        this.decodeEat32bits();

        const bpc = quicImageBpc(this.type);

        if (!this.resteChannels(bpc)) {
            return false;
        }

        return true;
    }

    // -----------------------------------------------------------------------
    // RGB32 row 0 segment decompression
    // -----------------------------------------------------------------------

    quicRgb32UncompressRow0Seg(
        i: number, curRow: Uint8Array, end: number,
        waitmask: number, bpc: number, bpcMask: number
    ): void {
        const nChannels = 3;
        let stopidx: number;
        let c: number;
        let a: GolombResult;

        if (!i) {
            curRow[rgb32_pixel_pad] = 0;
            c = 0;
            do {
                a = golombDecoding8bpc(
                    this.channels[c]!.bucketsPtrs[this.channels[c]!.correlateRow.zero]!.bestcode,
                    this.ioWord
                );
                this.channels[c]!.correlateRow.row[0] = a.rc;
                curRow[2 - c] = (family_8bpc.xlatL2U[a.rc]! & 0xFF);
                this.decodeEatbits(a.codewordlen);
            } while (++c < nChannels);

            if (this.rgbState.waitcnt) {
                --this.rgbState.waitcnt;
            } else {
                this.rgbState.waitcnt = (this.rgbState.tabrand() & waitmask);
                c = 0;
                do {
                    this.channels[c]!.bucketsPtrs[this.channels[c]!.correlateRow.zero]!
                        .updateModel8bpc(
                            this.rgbState,
                            this.channels[c]!.correlateRow.row[0]!,
                            bpc
                        );
                } while (++c < nChannels);
            }
            stopidx = ++i + this.rgbState.waitcnt;
        } else {
            stopidx = i + this.rgbState.waitcnt;
        }

        while (stopidx < end) {
            for (; i <= stopidx; i++) {
                curRow[(i * rgb32_pixel_size) + rgb32_pixel_pad] = 0;
                c = 0;
                do {
                    a = golombDecoding8bpc(
                        this.channels[c]!.bucketsPtrs[this.channels[c]!.correlateRow.row[i - 1]!]!.bestcode,
                        this.ioWord
                    );
                    this.channels[c]!.correlateRow.row[i] = a.rc;
                    curRow[(i * rgb32_pixel_size) + (2 - c)] =
                        (family_8bpc.xlatL2U[a.rc]! + curRow[((i - 1) * rgb32_pixel_size) + (2 - c)]!) & bpcMask;
                    this.decodeEatbits(a.codewordlen);
                } while (++c < nChannels);
            }
            c = 0;
            do {
                this.channels[c]!.bucketsPtrs[this.channels[c]!.correlateRow.row[stopidx - 1]!]!
                    .updateModel8bpc(
                        this.rgbState,
                        this.channels[c]!.correlateRow.row[stopidx]!,
                        bpc
                    );
            } while (++c < nChannels);
            stopidx = i + (this.rgbState.tabrand() & waitmask);
        }

        for (; i < end; i++) {
            curRow[(i * rgb32_pixel_size) + rgb32_pixel_pad] = 0;
            c = 0;
            do {
                a = golombDecoding8bpc(
                    this.channels[c]!.bucketsPtrs[this.channels[c]!.correlateRow.row[i - 1]!]!.bestcode,
                    this.ioWord
                );
                this.channels[c]!.correlateRow.row[i] = a.rc;
                curRow[(i * rgb32_pixel_size) + (2 - c)] =
                    (family_8bpc.xlatL2U[a.rc]! + curRow[((i - 1) * rgb32_pixel_size) + (2 - c)]!) & bpcMask;
                this.decodeEatbits(a.codewordlen);
            } while (++c < nChannels);
        }
        this.rgbState.waitcnt = stopidx - end;
    }

    // -----------------------------------------------------------------------
    // RGB32 row 0 full decompression
    // -----------------------------------------------------------------------

    quicRgb32UncompressRow0(curRow: Uint8Array): void {
        const bpc = 8;
        const bpcMask = 0xff;
        let pos = 0;
        let width = this.width;

        while ((wmimax > this.rgbState.wmidx) && (this.rgbState.wmileft <= width)) {
            if (this.rgbState.wmileft) {
                this.quicRgb32UncompressRow0Seg(
                    pos, curRow,
                    pos + this.rgbState.wmileft,
                    bppmask[this.rgbState.wmidx]!,
                    bpc, bpcMask
                );
                pos += this.rgbState.wmileft;
                width -= this.rgbState.wmileft;
            }

            this.rgbState.wmidx++;
            this.rgbState.setWmTrigger();
            this.rgbState.wmileft = wminext;
        }

        if (width) {
            this.quicRgb32UncompressRow0Seg(
                pos, curRow, pos + width,
                bppmask[this.rgbState.wmidx]!, bpc, bpcMask
            );
            if (wmimax > this.rgbState.wmidx) {
                this.rgbState.wmileft -= width;
            }
        }
    }

    // -----------------------------------------------------------------------
    // RGB32 row N segment decompression (with run-length encoding)
    // -----------------------------------------------------------------------

    quicRgb32UncompressRowSeg(
        prevRow: Uint8Array, curRow: Uint8Array, i: number, end: number,
        bpc: number, bpcMask: number
    ): void {
        const nChannels = 3;
        const waitmask = bppmask[this.rgbState.wmidx]!;

        let a: GolombResult;
        let runIndex = 0;
        let runEnd = 0;
        let stopidx = 0;
        let c: number;

        if (!i) {
            curRow[rgb32_pixel_pad] = 0;

            c = 0;
            do {
                a = golombDecoding8bpc(
                    this.channels[c]!.bucketsPtrs[this.channels[c]!.correlateRow.zero]!.bestcode,
                    this.ioWord
                );
                this.channels[c]!.correlateRow.row[0] = a.rc;
                curRow[2 - c] =
                    (family_8bpc.xlatL2U[this.channels[c]!.correlateRow.row[0]!]! + prevRow[2 - c]!) & bpcMask;
                this.decodeEatbits(a.codewordlen);
            } while (++c < nChannels);

            if (this.rgbState.waitcnt) {
                --this.rgbState.waitcnt;
            } else {
                this.rgbState.waitcnt = (this.rgbState.tabrand() & waitmask);
                c = 0;
                do {
                    this.channels[c]!.bucketsPtrs[this.channels[c]!.correlateRow.zero]!
                        .updateModel8bpc(
                            this.rgbState,
                            this.channels[c]!.correlateRow.row[0]!,
                            bpc
                        );
                } while (++c < nChannels);
            }
            stopidx = ++i + this.rgbState.waitcnt;
        } else {
            stopidx = i + this.rgbState.waitcnt;
        }

        for (;;) {
            let rc = 0;
            while (stopidx < end && !rc) {
                for (; i <= stopidx && !rc; i++) {
                    const pixel = i * rgb32_pixel_size;
                    const pixelm1 = (i - 1) * rgb32_pixel_size;
                    const pixelm2 = (i - 2) * rgb32_pixel_size;

                    if (prevRow[pixelm1 + rgb32_pixel_r]! === prevRow[pixel + rgb32_pixel_r]! &&
                        prevRow[pixelm1 + rgb32_pixel_g]! === prevRow[pixel + rgb32_pixel_g]! &&
                        prevRow[pixelm1 + rgb32_pixel_b]! === prevRow[pixel + rgb32_pixel_b]!) {
                        if (runIndex !== i && i > 2 &&
                            (curRow[pixelm1 + rgb32_pixel_r]! === curRow[pixelm2 + rgb32_pixel_r]! &&
                             curRow[pixelm1 + rgb32_pixel_g]! === curRow[pixelm2 + rgb32_pixel_g]! &&
                             curRow[pixelm1 + rgb32_pixel_b]! === curRow[pixelm2 + rgb32_pixel_b]!)) {
                            /* do run */
                            this.rgbState.waitcnt = stopidx - i;
                            runIndex = i;
                            runEnd = i + this.decodeRun(this.rgbState);

                            for (; i < runEnd; i++) {
                                const px = i * rgb32_pixel_size;
                                const pxm1 = (i - 1) * rgb32_pixel_size;
                                curRow[px + rgb32_pixel_pad] = 0;
                                curRow[px + rgb32_pixel_r] = curRow[pxm1 + rgb32_pixel_r]!;
                                curRow[px + rgb32_pixel_g] = curRow[pxm1 + rgb32_pixel_g]!;
                                curRow[px + rgb32_pixel_b] = curRow[pxm1 + rgb32_pixel_b]!;
                            }

                            if (i === end) {
                                return;
                            } else {
                                stopidx = i + this.rgbState.waitcnt;
                                rc = 1;
                                break;
                            }
                        }
                    }

                    c = 0;
                    curRow[pixel + rgb32_pixel_pad] = 0;
                    do {
                        const cc = this.channels[c]!;
                        const cr = cc.correlateRow;

                        a = golombDecoding8bpc(cc.bucketsPtrs[cr.row[i - 1]!]!.bestcode, this.ioWord);
                        cr.row[i] = a.rc;
                        curRow[pixel + (2 - c)] =
                            (family_8bpc.xlatL2U[a.rc]! +
                             ((curRow[pixelm1 + (2 - c)]! + prevRow[pixel + (2 - c)]!) >> 1)) & bpcMask;
                        this.decodeEatbits(a.codewordlen);
                    } while (++c < nChannels);
                }
                if (rc) {
                    break;
                }

                c = 0;
                do {
                    this.channels[c]!.bucketsPtrs[this.channels[c]!.correlateRow.row[stopidx - 1]!]!
                        .updateModel8bpc(
                            this.rgbState,
                            this.channels[c]!.correlateRow.row[stopidx]!,
                            bpc
                        );
                } while (++c < nChannels);

                stopidx = i + (this.rgbState.tabrand() & waitmask);
            }

            for (; i < end && !rc; i++) {
                const pixel = i * rgb32_pixel_size;
                const pixelm1 = (i - 1) * rgb32_pixel_size;
                const pixelm2 = (i - 2) * rgb32_pixel_size;

                if (prevRow[pixelm1 + rgb32_pixel_r]! === prevRow[pixel + rgb32_pixel_r]! &&
                    prevRow[pixelm1 + rgb32_pixel_g]! === prevRow[pixel + rgb32_pixel_g]! &&
                    prevRow[pixelm1 + rgb32_pixel_b]! === prevRow[pixel + rgb32_pixel_b]!) {
                    if (runIndex !== i && i > 2 &&
                        (curRow[pixelm1 + rgb32_pixel_r]! === curRow[pixelm2 + rgb32_pixel_r]! &&
                         curRow[pixelm1 + rgb32_pixel_g]! === curRow[pixelm2 + rgb32_pixel_g]! &&
                         curRow[pixelm1 + rgb32_pixel_b]! === curRow[pixelm2 + rgb32_pixel_b]!)) {
                        /* do run */
                        this.rgbState.waitcnt = stopidx - i;
                        runIndex = i;
                        runEnd = i + this.decodeRun(this.rgbState);

                        for (; i < runEnd; i++) {
                            const px = i * rgb32_pixel_size;
                            const pxm1 = (i - 1) * rgb32_pixel_size;
                            curRow[px + rgb32_pixel_pad] = 0;
                            curRow[px + rgb32_pixel_r] = curRow[pxm1 + rgb32_pixel_r]!;
                            curRow[px + rgb32_pixel_g] = curRow[pxm1 + rgb32_pixel_g]!;
                            curRow[px + rgb32_pixel_b] = curRow[pxm1 + rgb32_pixel_b]!;
                        }

                        if (i === end) {
                            return;
                        } else {
                            stopidx = i + this.rgbState.waitcnt;
                            rc = 1;
                            break;
                        }
                    }
                }

                curRow[pixel + rgb32_pixel_pad] = 0;
                c = 0;
                do {
                    a = golombDecoding8bpc(
                        this.channels[c]!.bucketsPtrs[this.channels[c]!.correlateRow.row[i - 1]!]!.bestcode,
                        this.ioWord
                    );
                    this.channels[c]!.correlateRow.row[i] = a.rc;
                    curRow[pixel + (2 - c)] =
                        (family_8bpc.xlatL2U[a.rc]! +
                         ((curRow[pixelm1 + (2 - c)]! + prevRow[pixel + (2 - c)]!) >> 1)) & bpcMask;
                    this.decodeEatbits(a.codewordlen);
                } while (++c < nChannels);
            }

            if (!rc) {
                this.rgbState.waitcnt = stopidx - end;
                return;
            }
        }
    }

    // -----------------------------------------------------------------------
    // Run-length decoding
    // -----------------------------------------------------------------------

    decodeRun(state: CommonState): number {
        let runlen = 0;

        do {
            const x = (~(this.ioWord >>> 24) >>> 0) & 0xff;
            const temp = zeroLUT[x]!;

            for (let hits = 1; hits <= temp; hits++) {
                runlen += state.melcorder;

                if (state.melcstate < 32) {
                    state.melclen = J[++state.melcstate]!;
                    state.melcorder = (1 << state.melclen);
                }
            }
            if (temp !== 8) {
                this.decodeEatbits(temp + 1);
                break;
            }
            this.decodeEatbits(8);
        } while (true);

        if (state.melclen) {
            runlen += this.ioWord >>> (32 - state.melclen);
            this.decodeEatbits(state.melclen);
        }

        if (state.melcstate) {
            state.melclen = J[--state.melcstate]!;
            state.melcorder = (1 << state.melclen);
        }

        return runlen;
    }

    // -----------------------------------------------------------------------
    // RGB32 row N full decompression
    // -----------------------------------------------------------------------

    quicRgb32UncompressRow(prevRow: Uint8Array, curRow: Uint8Array): void {
        const bpc = 8;
        const bpcMask = 0xff;
        let pos = 0;
        let width = this.width;

        while ((wmimax > this.rgbState.wmidx) && (this.rgbState.wmileft <= width)) {
            if (this.rgbState.wmileft) {
                this.quicRgb32UncompressRowSeg(
                    prevRow, curRow, pos,
                    pos + this.rgbState.wmileft, bpc, bpcMask
                );
                pos += this.rgbState.wmileft;
                width -= this.rgbState.wmileft;
            }

            this.rgbState.wmidx++;
            this.rgbState.setWmTrigger();
            this.rgbState.wmileft = wminext;
        }

        if (width) {
            this.quicRgb32UncompressRowSeg(
                prevRow, curRow, pos,
                pos + width, bpc, bpcMask
            );
            if (wmimax > this.rgbState.wmidx) {
                this.rgbState.wmileft -= width;
            }
        }
    }

    // -----------------------------------------------------------------------
    // Four-channel (alpha) row 0 segment decompression
    // -----------------------------------------------------------------------

    quicFourUncompressRow0Seg(
        channel: QuicChannel, i: number,
        correlateRow: CorrelateRow, curRow: Uint8Array, end: number,
        waitmask: number, bpc: number, bpcMask: number
    ): void {
        let stopidx: number;
        let a: GolombResult;

        if (i === 0) {
            a = golombDecoding8bpc(
                channel.bucketsPtrs[correlateRow.zero]!.bestcode,
                this.ioWord
            );
            correlateRow.row[0] = a.rc;
            curRow[rgb32_pixel_pad] = family_8bpc.xlatL2U[a.rc]!;
            this.decodeEatbits(a.codewordlen);

            if (channel.state.waitcnt) {
                --channel.state.waitcnt;
            } else {
                channel.state.waitcnt = (channel.state.tabrand() & waitmask);
                channel.bucketsPtrs[correlateRow.zero]!
                    .updateModel8bpc(channel.state, correlateRow.row[0]!, bpc);
            }
            stopidx = ++i + channel.state.waitcnt;
        } else {
            stopidx = i + channel.state.waitcnt;
        }

        while (stopidx < end) {
            let pbucket: QuicBucket | undefined;

            for (; i <= stopidx; i++) {
                pbucket = channel.bucketsPtrs[correlateRow.row[i - 1]!];

                a = golombDecoding8bpc(pbucket!.bestcode, this.ioWord);
                correlateRow.row[i] = a.rc;
                curRow[(i * rgb32_pixel_size) + rgb32_pixel_pad] =
                    (family_8bpc.xlatL2U[a.rc]! + curRow[((i - 1) * rgb32_pixel_size) + rgb32_pixel_pad]!) & bpcMask;
                this.decodeEatbits(a.codewordlen);
            }

            pbucket!.updateModel8bpc(channel.state, correlateRow.row[stopidx]!, bpc);

            stopidx = i + (channel.state.tabrand() & waitmask);
        }

        for (; i < end; i++) {
            a = golombDecoding8bpc(
                channel.bucketsPtrs[correlateRow.row[i - 1]!]!.bestcode,
                this.ioWord
            );

            correlateRow.row[i] = a.rc;
            curRow[(i * rgb32_pixel_size) + rgb32_pixel_pad] =
                (family_8bpc.xlatL2U[a.rc]! + curRow[((i - 1) * rgb32_pixel_size) + rgb32_pixel_pad]!) & bpcMask;
            this.decodeEatbits(a.codewordlen);
        }
        channel.state.waitcnt = stopidx - end;
    }

    // -----------------------------------------------------------------------
    // Four-channel (alpha) row 0 full decompression
    // -----------------------------------------------------------------------

    quicFourUncompressRow0(channel: QuicChannel, curRow: Uint8Array): void {
        const bpc = 8;
        const bpcMask = 0xff;
        const correlateRow = channel.correlateRow;
        let pos = 0;
        let width = this.width;

        while ((wmimax > channel.state.wmidx) && (channel.state.wmileft <= width)) {
            if (channel.state.wmileft) {
                this.quicFourUncompressRow0Seg(
                    channel, pos, correlateRow, curRow,
                    pos + channel.state.wmileft, bppmask[channel.state.wmidx]!,
                    bpc, bpcMask
                );
                pos += channel.state.wmileft;
                width -= channel.state.wmileft;
            }

            channel.state.wmidx++;
            channel.state.setWmTrigger();
            channel.state.wmileft = wminext;
        }

        if (width) {
            this.quicFourUncompressRow0Seg(
                channel, pos, correlateRow, curRow, pos + width,
                bppmask[channel.state.wmidx]!, bpc, bpcMask
            );
            if (wmimax > channel.state.wmidx) {
                channel.state.wmileft -= width;
            }
        }
    }

    // -----------------------------------------------------------------------
    // Four-channel (alpha) row N segment decompression (with run-length)
    // -----------------------------------------------------------------------

    quicFourUncompressRowSeg(
        channel: QuicChannel,
        correlateRow: CorrelateRow, prevRow: Uint8Array, curRow: Uint8Array,
        i: number, end: number, bpc: number, bpcMask: number
    ): void {
        const waitmask = bppmask[channel.state.wmidx]!;
        let stopidx: number;

        let runIndex = 0;
        let runEnd: number;

        let a: GolombResult;

        if (i === 0) {
            a = golombDecoding8bpc(
                channel.bucketsPtrs[correlateRow.zero]!.bestcode,
                this.ioWord
            );

            correlateRow.row[0] = a.rc;
            curRow[rgb32_pixel_pad] =
                (family_8bpc.xlatL2U[a.rc]! + prevRow[rgb32_pixel_pad]!) & bpcMask;
            this.decodeEatbits(a.codewordlen);

            if (channel.state.waitcnt) {
                --channel.state.waitcnt;
            } else {
                channel.state.waitcnt = (channel.state.tabrand() & waitmask);
                channel.bucketsPtrs[correlateRow.zero]!
                    .updateModel8bpc(channel.state, correlateRow.row[0]!, bpc);
            }
            stopidx = ++i + channel.state.waitcnt;
        } else {
            stopidx = i + channel.state.waitcnt;
        }

        for (;;) {
            let rc = 0;
            while (stopidx < end && !rc) {
                let pbucket: QuicBucket | undefined;
                for (; i <= stopidx && !rc; i++) {
                    const pixel = i * rgb32_pixel_size;
                    const pixelm1 = (i - 1) * rgb32_pixel_size;
                    const pixelm2 = (i - 2) * rgb32_pixel_size;

                    if (prevRow[pixelm1 + rgb32_pixel_pad]! === prevRow[pixel + rgb32_pixel_pad]!) {
                        if (runIndex !== i && i > 2 &&
                            curRow[pixelm1 + rgb32_pixel_pad]! === curRow[pixelm2 + rgb32_pixel_pad]!) {
                            /* do run */
                            channel.state.waitcnt = stopidx - i;
                            runIndex = i;

                            runEnd = i + this.decodeRun(channel.state);

                            for (; i < runEnd; i++) {
                                const px = i * rgb32_pixel_size;
                                const pxm1 = (i - 1) * rgb32_pixel_size;
                                curRow[px + rgb32_pixel_pad] = curRow[pxm1 + rgb32_pixel_pad]!;
                            }

                            if (i === end) {
                                return;
                            } else {
                                stopidx = i + channel.state.waitcnt;
                                rc = 1;
                                break;
                            }
                        }
                    }

                    pbucket = channel.bucketsPtrs[correlateRow.row[i - 1]!];
                    a = golombDecoding8bpc(pbucket!.bestcode, this.ioWord);
                    correlateRow.row[i] = a.rc;
                    curRow[pixel + rgb32_pixel_pad] =
                        (family_8bpc.xlatL2U[a.rc]! +
                         ((curRow[pixelm1 + rgb32_pixel_pad]! + prevRow[pixel + rgb32_pixel_pad]!) >> 1)) & bpcMask;
                    this.decodeEatbits(a.codewordlen);
                }
                if (rc) {
                    break;
                }

                pbucket!.updateModel8bpc(channel.state, correlateRow.row[stopidx]!, bpc);

                stopidx = i + (channel.state.tabrand() & waitmask);
            }

            for (; i < end && !rc; i++) {
                const pixel = i * rgb32_pixel_size;
                const pixelm1 = (i - 1) * rgb32_pixel_size;
                const pixelm2 = (i - 2) * rgb32_pixel_size;
                if (prevRow[pixelm1 + rgb32_pixel_pad]! === prevRow[pixel + rgb32_pixel_pad]!) {
                    if (runIndex !== i && i > 2 &&
                        curRow[pixelm1 + rgb32_pixel_pad]! === curRow[pixelm2 + rgb32_pixel_pad]!) {
                        /* do run */
                        channel.state.waitcnt = stopidx - i;
                        runIndex = i;

                        runEnd = i + this.decodeRun(channel.state);

                        for (; i < runEnd; i++) {
                            const px = i * rgb32_pixel_size;
                            const pxm1 = (i - 1) * rgb32_pixel_size;
                            curRow[px + rgb32_pixel_pad] = curRow[pxm1 + rgb32_pixel_pad]!;
                        }

                        if (i === end) {
                            return;
                        } else {
                            stopidx = i + channel.state.waitcnt;
                            rc = 1;
                            break;
                        }
                    }
                }

                a = golombDecoding8bpc(
                    channel.bucketsPtrs[correlateRow.row[i - 1]!]!.bestcode,
                    this.ioWord
                );
                correlateRow.row[i] = a.rc;
                curRow[pixel + rgb32_pixel_pad] =
                    (family_8bpc.xlatL2U[a.rc]! +
                     ((curRow[pixelm1 + rgb32_pixel_pad]! + prevRow[pixel + rgb32_pixel_pad]!) >> 1)) & bpcMask;
                this.decodeEatbits(a.codewordlen);
            }

            if (!rc) {
                channel.state.waitcnt = stopidx - end;
                return;
            }
        }
    }

    // -----------------------------------------------------------------------
    // Four-channel (alpha) row N full decompression
    // -----------------------------------------------------------------------

    quicFourUncompressRow(
        channel: QuicChannel, prevRow: Uint8Array, curRow: Uint8Array
    ): void {
        const bpc = 8;
        const bpcMask = 0xff;
        const correlateRow = channel.correlateRow;
        let pos = 0;
        let width = this.width;

        while ((wmimax > channel.state.wmidx) && (channel.state.wmileft <= width)) {
            if (channel.state.wmileft) {
                this.quicFourUncompressRowSeg(
                    channel, correlateRow, prevRow, curRow, pos,
                    pos + channel.state.wmileft, bpc, bpcMask
                );
                pos += channel.state.wmileft;
                width -= channel.state.wmileft;
            }

            channel.state.wmidx++;
            channel.state.setWmTrigger();
            channel.state.wmileft = wminext;
        }

        if (width) {
            this.quicFourUncompressRowSeg(
                channel, correlateRow, prevRow, curRow, pos,
                pos + width, bpc, bpcMask
            );
            if (wmimax > channel.state.wmidx) {
                channel.state.wmileft -= width;
            }
        }
    }

    // -----------------------------------------------------------------------
    // Main decode dispatcher
    // -----------------------------------------------------------------------

    quicDecode(buf: Uint8Array, stride: number): boolean {
        switch (this.type) {
            case QuicImageType.RGB32:
            case QuicImageType.RGB24:
                this.channels[0]!.correlateRow.zero = 0;
                this.channels[1]!.correlateRow.zero = 0;
                this.channels[2]!.correlateRow.zero = 0;
                this.quicRgb32UncompressRow0(buf);

                this.rowsCompleted++;
                for (let row = 1; row < this.height; row++) {
                    const prev = buf;
                    buf = prev.subarray(stride);
                    this.channels[0]!.correlateRow.zero = this.channels[0]!.correlateRow.row[0]!;
                    this.channels[1]!.correlateRow.zero = this.channels[1]!.correlateRow.row[0]!;
                    this.channels[2]!.correlateRow.zero = this.channels[2]!.correlateRow.row[0]!;
                    this.quicRgb32UncompressRow(prev, buf);
                    this.rowsCompleted++;
                }
                break;

            case QuicImageType.RGB16:
                console.log("quic: unsupported output format\n");
                return false;

            case QuicImageType.RGBA:
                this.channels[0]!.correlateRow.zero = 0;
                this.channels[1]!.correlateRow.zero = 0;
                this.channels[2]!.correlateRow.zero = 0;
                this.quicRgb32UncompressRow0(buf);

                this.channels[3]!.correlateRow.zero = 0;
                this.quicFourUncompressRow0(this.channels[3]!, buf);

                this.rowsCompleted++;
                for (let row = 1; row < this.height; row++) {
                    const prev = buf;
                    buf = prev.subarray(stride);

                    this.channels[0]!.correlateRow.zero = this.channels[0]!.correlateRow.row[0]!;
                    this.channels[1]!.correlateRow.zero = this.channels[1]!.correlateRow.row[0]!;
                    this.channels[2]!.correlateRow.zero = this.channels[2]!.correlateRow.row[0]!;
                    this.quicRgb32UncompressRow(prev, buf);

                    this.channels[3]!.correlateRow.zero = this.channels[3]!.correlateRow.row[0]!;
                    this.quicFourUncompressRow(this.channels[3]!, prev, buf);
                    this.rowsCompleted++;
                }
                break;

            case QuicImageType.GRAY:
                console.log("quic: unsupported output format\n");
                return false;

            case QuicImageType.INVALID:
            default:
                console.log("quic: bad image type\n");
                return false;
        }
        return true;
    }

    // -----------------------------------------------------------------------
    // Simple decode entry point
    // -----------------------------------------------------------------------

    simpleQuicDecode(buf: Uint8Array): Uint8Array | null {
        const stride = 4; /* FIXME - proper stride calc please */
        if (!this.quicDecodeBegin(buf)) {
            return null;
        }
        if (this.type !== QuicImageType.RGB32 &&
            this.type !== QuicImageType.RGB24 &&
            this.type !== QuicImageType.RGBA) {
            return null;
        }
        const out = new Uint8Array(this.width * this.height * 4);
        out[0] = 69;
        if (this.quicDecode(out, this.width * stride)) {
            return out;
        }
        return null;
    }
}

// ---------------------------------------------------------------------------
// Module-level encoder instance (singleton, matching original pattern)
// ---------------------------------------------------------------------------

let encoder: QuicEncoder | null = null;

function getEncoder(): QuicEncoder {
    if (!encoder) {
        encoder = new QuicEncoder();
    }
    return encoder;
}

// ---------------------------------------------------------------------------
// SpiceQuic — public deserialization type implementing SpiceQuicData
// ---------------------------------------------------------------------------

export class SpiceQuic implements SpiceQuicData {
    data_size: number = 0;
    outptr: Uint8Array | null = null;
    type: number = 0;
    width: number = 0;
    height: number = 0;

    fromDataView(dv: DataView, at: number, mb: ArrayBuffer): number {
        const enc = getEncoder();
        this.data_size = dv.getUint32(at, true);
        at += 4;
        const buf = new Uint8Array(mb.slice(at));
        const result = enc.simpleQuicDecode(buf);
        this.outptr = result;
        if (result) {
            this.type = enc.type;
            this.width = enc.width;
            this.height = enc.height;
        }
        at += buf.length;
        return at;
    }
}

// ---------------------------------------------------------------------------
// QUIC → web ImageData conversion
// ---------------------------------------------------------------------------

export function convertSpiceQuicToWeb(
    context: CanvasRenderingContext2D,
    spiceQuic: SpiceQuicData
): ImageData | undefined {
    if (!spiceQuic.outptr) {
        return undefined;
    }
    const ret = context.createImageData(spiceQuic.width, spiceQuic.height);
    const totalPixels = ret.width * ret.height * 4;
    for (let i = 0; i < totalPixels; i += 4) {
        ret.data[i + 0] = spiceQuic.outptr[i + 2]!;
        ret.data[i + 1] = spiceQuic.outptr[i + 1]!;
        ret.data[i + 2] = spiceQuic.outptr[i + 0]!;
        if (spiceQuic.type !== QuicImageType.RGBA) {
            ret.data[i + 3] = 255;
        } else {
            ret.data[i + 3] = 255 - spiceQuic.outptr[i + 3]!;
        }
    }
    return ret;
}

// ---------------------------------------------------------------------------
// Module initialization (runs once on import)
// ---------------------------------------------------------------------------

familyInit(family_8bpc, 8, DEFmaxclen);
familyInit(family_5bpc, 5, DEFmaxclen);

/* init_zeroLUT */
{
    let j = 1;
    let k = 1;
    let l = 8;
    for (let i = 0; i < 256; ++i) {
        zeroLUT[i] = l;
        --k;
        if (k === 0) {
            k = j;
            --l;
            j *= 2;
        }
    }
}

// Pre-initialize the encoder singleton
encoder = new QuicEncoder();

export {
    QuicEncoder,
    QuicModel,
    QuicBucket,
    QuicChannel,
    QuicFamilyStat,
    CommonState,
};
