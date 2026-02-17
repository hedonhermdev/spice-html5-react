import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
    DEBUG,
    PLAYBACK_DEBUG,
    STREAM_DEBUG,
    DUMP_DRAWS,
    DUMP_CANVASES,
    setDebug,
    setPlaybackDebug,
    setStreamDebug,
    setDumpDraws,
    setDumpCanvases,
    EMPTY_GIF_IMAGE,
    combineArrayBuffers,
    arraybufferToStr,
    getScancode,
    keycodeToStartScan,
    keycodeToEndScan,
} from './debug';
import { KeyNames } from './atKeynames';

function buf(...bytes: number[]): ArrayBuffer {
    return new Uint8Array(bytes).buffer;
}

function toArray(ab: ArrayBuffer): number[] {
    return Array.from(new Uint8Array(ab));
}

describe('Debug flag setters', () => {
    beforeEach(() => {
        // Reset to defaults
        setDebug(0);
        setPlaybackDebug(0);
        setStreamDebug(0);
        setDumpDraws(false);
        setDumpCanvases(false);
    });

    it('should set and get DEBUG level', () => {
        setDebug(3);
        // We can't re-import the module variable, but we can test the setter doesn't throw
        // and verify via the module's exported let (which we imported at the top)
        // Note: Due to ES module live binding, the imported DEBUG should reflect changes
        expect(DEBUG).toBe(3);
    });

    it('should set and get PLAYBACK_DEBUG', () => {
        setPlaybackDebug(1);
        expect(PLAYBACK_DEBUG).toBe(1);
    });

    it('should set and get STREAM_DEBUG', () => {
        setStreamDebug(2);
        expect(STREAM_DEBUG).toBe(2);
    });

    it('should set and get DUMP_DRAWS', () => {
        setDumpDraws(true);
        expect(DUMP_DRAWS).toBe(true);
    });

    it('should set and get DUMP_CANVASES', () => {
        setDumpCanvases(true);
        expect(DUMP_CANVASES).toBe(true);
    });
});

describe('EMPTY_GIF_IMAGE', () => {
    it('should be a data URI for a GIF image', () => {
        expect(EMPTY_GIF_IMAGE).toMatch(/^data:image\/gif;base64,/);
    });
});

describe('combineArrayBuffers', () => {
    it('should combine two buffers', () => {
        const a = buf(1, 2, 3);
        const b = buf(4, 5);
        const result = combineArrayBuffers(a, b);
        expect(toArray(result)).toEqual([1, 2, 3, 4, 5]);
    });

    it('should handle empty first buffer', () => {
        const a = new ArrayBuffer(0);
        const b = buf(1, 2);
        const result = combineArrayBuffers(a, b);
        expect(toArray(result)).toEqual([1, 2]);
    });

    it('should handle empty second buffer', () => {
        const a = buf(1, 2);
        const b = new ArrayBuffer(0);
        const result = combineArrayBuffers(a, b);
        expect(toArray(result)).toEqual([1, 2]);
    });

    it('should handle two empty buffers', () => {
        const result = combineArrayBuffers(new ArrayBuffer(0), new ArrayBuffer(0));
        expect(result.byteLength).toBe(0);
    });

    it('should not modify original buffers', () => {
        const a = buf(1, 2);
        const b = buf(3, 4);
        combineArrayBuffers(a, b);
        expect(toArray(a)).toEqual([1, 2]);
        expect(toArray(b)).toEqual([3, 4]);
    });
});

describe('arraybufferToStr', () => {
    it('should convert UTF-16 code units to string', () => {
        // Create buffer with UTF-16LE code units for "Hi"
        const ab = new ArrayBuffer(4);
        const view = new Uint16Array(ab);
        view[0] = 'H'.charCodeAt(0);
        view[1] = 'i'.charCodeAt(0);
        expect(arraybufferToStr(ab)).toBe('Hi');
    });

    it('should handle empty buffer', () => {
        expect(arraybufferToStr(new ArrayBuffer(0))).toBe('');
    });

    it('should handle single character', () => {
        const ab = new ArrayBuffer(2);
        new Uint16Array(ab)[0] = 65; // 'A'
        expect(arraybufferToStr(ab)).toBe('A');
    });
});

describe('getScancode', () => {
    it('should prefer DOM code mapping when available', () => {
        // KeyA should map via codeToScancode
        const result = getScancode(65, 'KeyA');
        expect(result).toBe(0x1E);
    });

    it('should fall back to keyCode mapping when code is empty', () => {
        // keyCode 27 = Escape
        const result = getScancode(27, '');
        expect(result).toBe(KeyNames.KEY_Escape);
    });

    it('should return correct scancode for arrow keys via code', () => {
        // ArrowUp is an extended key (E0 prefix)
        const result = getScancode(38, 'ArrowUp');
        expect(result).toBe(0xE0 | (0x48 << 8));
    });

    it('should return correct scancode via keyCode for letter keys', () => {
        // Q = keyCode 81, code ""
        const result = getScancode('Q'.charCodeAt(0), '');
        expect(result).toBe(KeyNames.KEY_Q);
    });

    it('should return undefined for unknown keyCode and code', () => {
        const result = getScancode(999, 'UnknownCode');
        expect(result).toBeUndefined();
    });

    it('should handle Space via code', () => {
        const result = getScancode(32, 'Space');
        expect(result).toBe(0x39);
    });

    it('should handle numpad keys via code', () => {
        const result = getScancode(0, 'Numpad0');
        expect(result).toBe(0x52);
    });
});

describe('keycodeToStartScan', () => {
    it('should return the make scancode for a known key', () => {
        // KeyA via DOM code
        expect(keycodeToStartScan(65, 'KeyA')).toBe(0x1E);
    });

    it('should return 0 for an unknown key', () => {
        // Mock alert to prevent test from showing an alert dialog
        const origAlert = globalThis.alert;
        globalThis.alert = vi.fn();
        expect(keycodeToStartScan(999, 'Unknown')).toBe(0);
        globalThis.alert = origAlert;
    });

    it('should return the raw scancode for single-byte scancodes', () => {
        expect(keycodeToStartScan(27, 'Escape')).toBe(0x01);
    });

    it('should return E0-prefixed scancode for extended keys', () => {
        const result = keycodeToStartScan(0, 'ArrowUp');
        expect(result).toBe(0xE0 | (0x48 << 8));
    });
});

describe('keycodeToEndScan', () => {
    it('should return 0 for an unknown key', () => {
        expect(keycodeToEndScan(999, 'Unknown')).toBe(0);
    });

    it('should set bit 7 for single-byte scancodes (break code)', () => {
        // Escape = 0x01, break code = 0x81
        const result = keycodeToEndScan(27, 'Escape');
        expect(result).toBe(0x01 | 0x80);
        expect(result).toBe(0x81);
    });

    it('should set bit 15 for extended scancodes (break code)', () => {
        // ArrowUp = 0xE0 | (0x48 << 8), break = | 0x8000
        const makeScancode = 0xE0 | (0x48 << 8);
        const result = keycodeToEndScan(0, 'ArrowUp');
        expect(result).toBe(makeScancode | 0x8000);
    });

    it('should produce correct break code for KeyA', () => {
        // KeyA = 0x1E, break = 0x9E
        const result = keycodeToEndScan(65, 'KeyA');
        expect(result).toBe(0x1E | 0x80);
        expect(result).toBe(0x9E);
    });
});
