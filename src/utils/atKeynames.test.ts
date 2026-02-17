import { describe, it, expect } from 'vitest';
import { KeyNames } from './atKeynames';

describe('KeyNames', () => {
    it('should have Escape at scancode 1', () => {
        expect(KeyNames.KEY_Escape).toBe(1);
    });

    it('should have digit keys at correct scancodes', () => {
        expect(KeyNames.KEY_1).toBe(2);
        expect(KeyNames.KEY_2).toBe(3);
        expect(KeyNames.KEY_3).toBe(4);
        expect(KeyNames.KEY_4).toBe(5);
        expect(KeyNames.KEY_5).toBe(6);
        expect(KeyNames.KEY_6).toBe(7);
        expect(KeyNames.KEY_7).toBe(8);
        expect(KeyNames.KEY_8).toBe(9);
        expect(KeyNames.KEY_9).toBe(10);
        expect(KeyNames.KEY_0).toBe(11);
    });

    it('should have letter keys at correct scancodes', () => {
        // QWERTY row
        expect(KeyNames.KEY_Q).toBe(16);
        expect(KeyNames.KEY_W).toBe(17);
        expect(KeyNames.KEY_E).toBe(18);
        expect(KeyNames.KEY_R).toBe(19);
        expect(KeyNames.KEY_T).toBe(20);
        expect(KeyNames.KEY_Y).toBe(21);

        // ASDF row
        expect(KeyNames.KEY_A).toBe(30);
        expect(KeyNames.KEY_S).toBe(31);
        expect(KeyNames.KEY_D).toBe(32);
        expect(KeyNames.KEY_F).toBe(33);

        // ZXCV row
        expect(KeyNames.KEY_Z).toBe(44);
        expect(KeyNames.KEY_X).toBe(45);
        expect(KeyNames.KEY_C).toBe(46);
        expect(KeyNames.KEY_V).toBe(47);
    });

    it('should have modifier keys at correct scancodes', () => {
        expect(KeyNames.KEY_ShiftL).toBe(42);
        expect(KeyNames.KEY_ShiftR).toBe(54);
        expect(KeyNames.KEY_LCtrl).toBe(29);
        expect(KeyNames.KEY_Alt).toBe(56);
        expect(KeyNames.KEY_CapsLock).toBe(58);
    });

    it('should have special keys at correct scancodes', () => {
        expect(KeyNames.KEY_BackSpace).toBe(14);
        expect(KeyNames.KEY_Tab).toBe(15);
        expect(KeyNames.KEY_Enter).toBe(28);
        expect(KeyNames.KEY_Space).toBe(57);
    });

    it('should have function keys at correct scancodes', () => {
        expect(KeyNames.KEY_F1).toBe(59);
        expect(KeyNames.KEY_F2).toBe(60);
        expect(KeyNames.KEY_F10).toBe(68);
        expect(KeyNames.KEY_F11).toBe(87);
        expect(KeyNames.KEY_F12).toBe(88);
    });

    it('should have numpad keys at correct scancodes', () => {
        expect(KeyNames.KEY_KP_0).toBe(82);
        expect(KeyNames.KEY_KP_1).toBe(79);
        expect(KeyNames.KEY_KP_7).toBe(71);
        expect(KeyNames.KEY_KP_9).toBe(73);
        expect(KeyNames.KEY_KP_Plus).toBe(78);
        expect(KeyNames.KEY_KP_Minus).toBe(74);
        expect(KeyNames.KEY_KP_Multiply).toBe(55);
        expect(KeyNames.KEY_KP_Decimal).toBe(83);
    });

    it('should have lock keys at correct scancodes', () => {
        expect(KeyNames.KEY_NumLock).toBe(69);
        expect(KeyNames.KEY_ScrollLock).toBe(70);
    });

    it('should have prefix keys at correct scancodes', () => {
        expect(KeyNames.KEY_Prefix0).toBe(96);
        expect(KeyNames.KEY_Prefix1).toBe(97);
    });

    it('should have punctuation keys at correct scancodes', () => {
        expect(KeyNames.KEY_Minus).toBe(12);
        expect(KeyNames.KEY_Equal).toBe(13);
        expect(KeyNames.KEY_LBrace).toBe(26);
        expect(KeyNames.KEY_RBrace).toBe(27);
        expect(KeyNames.KEY_SemiColon).toBe(39);
        expect(KeyNames.KEY_Quote).toBe(40);
        expect(KeyNames.KEY_Tilde).toBe(41);
        expect(KeyNames.KEY_BSlash).toBe(43);
        expect(KeyNames.KEY_Comma).toBe(51);
        expect(KeyNames.KEY_Period).toBe(52);
        expect(KeyNames.KEY_Slash).toBe(53);
    });

    it('should have no duplicate scancode values', () => {
        const values = Object.values(KeyNames);
        const uniqueValues = new Set(values);
        expect(uniqueValues.size).toBe(values.length);
    });

    it('should have all values as positive numbers', () => {
        for (const [key, value] of Object.entries(KeyNames)) {
            expect(typeof value).toBe('number');
            expect(value).toBeGreaterThan(0);
        }
    });
});
