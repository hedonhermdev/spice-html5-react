import { describe, it, expect } from 'vitest';
import { codeToScancode } from './codeToScancode';

describe('codeToScancode', () => {
    describe('standard (non-extended) keys', () => {
        it('should map Escape to 0x01', () => {
            expect(codeToScancode['Escape']).toBe(0x01);
        });

        it('should map digit keys correctly', () => {
            expect(codeToScancode['Digit1']).toBe(0x02);
            expect(codeToScancode['Digit2']).toBe(0x03);
            expect(codeToScancode['Digit0']).toBe(0x0B);
        });

        it('should map letter keys correctly', () => {
            expect(codeToScancode['KeyA']).toBe(0x1E);
            expect(codeToScancode['KeyZ']).toBe(0x2C);
            expect(codeToScancode['KeyQ']).toBe(0x10);
            expect(codeToScancode['KeyM']).toBe(0x32);
        });

        it('should map modifier keys correctly', () => {
            expect(codeToScancode['ControlLeft']).toBe(0x1D);
            expect(codeToScancode['ShiftLeft']).toBe(0x2A);
            expect(codeToScancode['ShiftRight']).toBe(0x36);
            expect(codeToScancode['AltLeft']).toBe(0x38);
            expect(codeToScancode['CapsLock']).toBe(0x3A);
        });

        it('should map function keys correctly', () => {
            expect(codeToScancode['F1']).toBe(0x3B);
            expect(codeToScancode['F10']).toBe(0x44);
            expect(codeToScancode['F11']).toBe(0x57);
            expect(codeToScancode['F12']).toBe(0x58);
        });

        it('should map punctuation keys correctly', () => {
            expect(codeToScancode['Minus']).toBe(0x0C);
            expect(codeToScancode['Equal']).toBe(0x0D);
            expect(codeToScancode['BracketLeft']).toBe(0x1A);
            expect(codeToScancode['BracketRight']).toBe(0x1B);
            expect(codeToScancode['Semicolon']).toBe(0x27);
            expect(codeToScancode['Quote']).toBe(0x28);
            expect(codeToScancode['Backquote']).toBe(0x29);
            expect(codeToScancode['Backslash']).toBe(0x2B);
            expect(codeToScancode['Comma']).toBe(0x33);
            expect(codeToScancode['Period']).toBe(0x34);
            expect(codeToScancode['Slash']).toBe(0x35);
        });

        it('should map special keys correctly', () => {
            expect(codeToScancode['Backspace']).toBe(0x0E);
            expect(codeToScancode['Tab']).toBe(0x0F);
            expect(codeToScancode['Enter']).toBe(0x1C);
            expect(codeToScancode['Space']).toBe(0x39);
        });

        it('should map numpad keys correctly', () => {
            expect(codeToScancode['Numpad0']).toBe(0x52);
            expect(codeToScancode['Numpad1']).toBe(0x4F);
            expect(codeToScancode['Numpad9']).toBe(0x49);
            expect(codeToScancode['NumpadAdd']).toBe(0x4E);
            expect(codeToScancode['NumpadSubtract']).toBe(0x4A);
            expect(codeToScancode['NumpadMultiply']).toBe(0x37);
            expect(codeToScancode['NumpadDecimal']).toBe(0x53);
        });
    });

    describe('extended (E0-prefixed) keys', () => {
        it('should encode arrow keys with E0 prefix', () => {
            const arrowUp = codeToScancode['ArrowUp'];
            expect(arrowUp).toBeDefined();
            // E0 prefix in low byte
            expect(arrowUp! & 0xFF).toBe(0xE0);
            // Scancode 0x48 in high byte
            expect((arrowUp! >> 8) & 0xFF).toBe(0x48);
        });

        it('should encode all arrow keys', () => {
            expect(codeToScancode['ArrowUp']).toBe(0xE0 | (0x48 << 8));
            expect(codeToScancode['ArrowDown']).toBe(0xE0 | (0x50 << 8));
            expect(codeToScancode['ArrowLeft']).toBe(0xE0 | (0x4B << 8));
            expect(codeToScancode['ArrowRight']).toBe(0xE0 | (0x4D << 8));
        });

        it('should encode navigation keys with E0 prefix', () => {
            expect(codeToScancode['Home']).toBe(0xE0 | (0x47 << 8));
            expect(codeToScancode['End']).toBe(0xE0 | (0x4F << 8));
            expect(codeToScancode['PageUp']).toBe(0xE0 | (0x49 << 8));
            expect(codeToScancode['PageDown']).toBe(0xE0 | (0x51 << 8));
            expect(codeToScancode['Insert']).toBe(0xE0 | (0x52 << 8));
            expect(codeToScancode['Delete']).toBe(0xE0 | (0x53 << 8));
        });

        it('should encode right-side modifiers with E0 prefix', () => {
            expect(codeToScancode['ControlRight']).toBe(0xE0 | (0x1D << 8));
            expect(codeToScancode['AltRight']).toBe(0xE0 | (0x38 << 8));
        });

        it('should encode meta keys with E0 prefix', () => {
            expect(codeToScancode['MetaLeft']).toBe(0xE0 | (0x5B << 8));
            expect(codeToScancode['MetaRight']).toBe(0xE0 | (0x5C << 8));
            expect(codeToScancode['ContextMenu']).toBe(0xE0 | (0x5D << 8));
        });

        it('should encode numpad enter and divide with E0 prefix', () => {
            expect(codeToScancode['NumpadEnter']).toBe(0xE0 | (0x1C << 8));
            expect(codeToScancode['NumpadDivide']).toBe(0xE0 | (0x35 << 8));
        });

        it('should encode media keys with E0 prefix', () => {
            expect(codeToScancode['MediaTrackPrevious']).toBeDefined();
            expect(codeToScancode['MediaTrackNext']).toBeDefined();
            expect(codeToScancode['MediaPlayPause']).toBeDefined();
            expect(codeToScancode['AudioVolumeMute']).toBeDefined();

            // All extended keys should have E0 in low byte
            for (const key of ['MediaTrackPrevious', 'MediaTrackNext', 'MediaPlayPause', 'AudioVolumeMute']) {
                expect(codeToScancode[key]! & 0xFF).toBe(0xE0);
            }
        });
    });

    describe('international keys', () => {
        it('should map IntlBackslash', () => {
            expect(codeToScancode['IntlBackslash']).toBe(0x56);
        });

        it('should map Japanese keys', () => {
            expect(codeToScancode['KanaMode']).toBe(0x70);
            expect(codeToScancode['IntlRo']).toBe(0x73);
            expect(codeToScancode['Convert']).toBe(0x79);
            expect(codeToScancode['NonConvert']).toBe(0x7B);
            expect(codeToScancode['IntlYen']).toBe(0x7D);
        });
    });

    describe('extended function keys', () => {
        it('should map F13-F24', () => {
            expect(codeToScancode['F13']).toBe(0x64);
            expect(codeToScancode['F14']).toBe(0x65);
            expect(codeToScancode['F23']).toBe(0x6E);
            expect(codeToScancode['F24']).toBe(0x76);
        });
    });

    it('should return undefined for unknown codes', () => {
        expect(codeToScancode['NonExistentKey']).toBeUndefined();
    });

    it('should have all standard keys as non-negative values', () => {
        for (const [code, scancode] of Object.entries(codeToScancode)) {
            expect(scancode).toBeGreaterThanOrEqual(0);
        }
    });
});
