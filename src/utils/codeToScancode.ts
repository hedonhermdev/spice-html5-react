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
**  Mapping from DOM KeyboardEvent.code values to AT Set 1 scancodes.
**
**  Extended (grey) keys use the 0xE0 prefix encoding:
**    low byte = 0xE0, high byte = scancode  (i.e. 0xE0 | (scancode << 8))
**
**  @see https://developer.mozilla.org/en-US/docs/Web/API/UI_Events/Keyboard_event_code_values
**--------------------------------------------------------------------------*/

export const codeToScancode: Readonly<Record<string, number>> = {
    /* Row 0: Escape */
    "Escape":                    0x01,

    /* Row 1: Digits */
    "Digit1":                    0x02,
    "Digit2":                    0x03,
    "Digit3":                    0x04,
    "Digit4":                    0x05,
    "Digit5":                    0x06,
    "Digit6":                    0x07,
    "Digit7":                    0x08,
    "Digit8":                    0x09,
    "Digit9":                    0x0A,
    "Digit0":                    0x0B,
    "Minus":                     0x0C,
    "Equal":                     0x0D,
    "Backspace":                 0x0E,

    /* Row 2: QWERTY */
    "Tab":                       0x0F,
    "KeyQ":                      0x10,
    "KeyW":                      0x11,
    "KeyE":                      0x12,
    "KeyR":                      0x13,
    "KeyT":                      0x14,
    "KeyY":                      0x15,
    "KeyU":                      0x16,
    "KeyI":                      0x17,
    "KeyO":                      0x18,
    "KeyP":                      0x19,
    "BracketLeft":               0x1A,
    "BracketRight":              0x1B,
    "Enter":                     0x1C,

    /* Row 3: ASDF */
    "ControlLeft":               0x1D,
    "KeyA":                      0x1E,
    "KeyS":                      0x1F,
    "KeyD":                      0x20,
    "KeyF":                      0x21,
    "KeyG":                      0x22,
    "KeyH":                      0x23,
    "KeyJ":                      0x24,
    "KeyK":                      0x25,
    "KeyL":                      0x26,
    "Semicolon":                 0x27,
    "Quote":                     0x28,
    "Backquote":                 0x29,

    /* Row 4: ZXCV */
    "ShiftLeft":                 0x2A,
    "Backslash":                 0x2B,
    "KeyZ":                      0x2C,
    "KeyX":                      0x2D,
    "KeyC":                      0x2E,
    "KeyV":                      0x2F,
    "KeyB":                      0x30,
    "KeyN":                      0x31,
    "KeyM":                      0x32,
    "Comma":                     0x33,
    "Period":                    0x34,
    "Slash":                     0x35,
    "ShiftRight":                0x36,

    /* Numpad and modifiers */
    "NumpadMultiply":            0x37,
    "AltLeft":                   0x38,
    "Space":                     0x39,
    "CapsLock":                  0x3A,

    /* Function keys */
    "F1":                        0x3B,
    "F2":                        0x3C,
    "F3":                        0x3D,
    "F4":                        0x3E,
    "F5":                        0x3F,
    "F6":                        0x40,
    "F7":                        0x41,
    "F8":                        0x42,
    "F9":                        0x43,
    "F10":                       0x44,

    /* Lock and numpad keys */
    "Pause":                     0x45,
    "ScrollLock":                0x46,
    "Numpad7":                   0x47,
    "Numpad8":                   0x48,
    "Numpad9":                   0x49,
    "NumpadSubtract":            0x4A,
    "Numpad4":                   0x4B,
    "Numpad5":                   0x4C,
    "Numpad6":                   0x4D,
    "NumpadAdd":                 0x4E,
    "Numpad1":                   0x4F,
    "Numpad2":                   0x50,
    "Numpad3":                   0x51,
    "Numpad0":                   0x52,
    "NumpadDecimal":             0x53,

    /* Miscellaneous */
    "PrintScreen":               0x54,
    "IntlBackslash":             0x56,
    "F11":                       0x57,
    "F12":                       0x58,
    "NumpadEqual":               0x59,

    /* Extended function keys */
    "F13":                       0x64,
    "F14":                       0x65,
    "F15":                       0x66,
    "F16":                       0x67,
    "F17":                       0x68,
    "F18":                       0x69,
    "F19":                       0x6A,
    "F20":                       0x6B,
    "F21":                       0x6C,
    "F22":                       0x6D,
    "F23":                       0x6E,

    /* International keys */
    "KanaMode":                  0x70,
    "IntlRo":                    0x73,
    "F24":                       0x76,
    "Convert":                   0x79,
    "NonConvert":                0x7B,
    "IntlYen":                   0x7D,
    "NumpadComma":               0x7E,

    /* Extended (E0-prefixed) keys */
    "MediaTrackPrevious":        0xE0 | (0x10 << 8),
    "MediaTrackNext":            0xE0 | (0x19 << 8),
    "NumpadEnter":               0xE0 | (0x1C << 8),
    "ControlRight":              0xE0 | (0x1D << 8),
    "AudioVolumeMute":           0xE0 | (0x20 << 8),
    "LaunchApp2":                0xE0 | (0x21 << 8),
    "MediaPlayPause":            0xE0 | (0x22 << 8),
    "MediaStop":                 0xE0 | (0x24 << 8),
    "VolumeDown":                0xE0 | (0x2E << 8),
    "VolumeUp":                  0xE0 | (0x30 << 8),
    "BrowserHome":               0xE0 | (0x32 << 8),
    "NumpadDivide":              0xE0 | (0x35 << 8),
    // Note: PrintScreen also has an E0-prefixed variant for the grey key
    // The last assignment wins in the original JS; here we keep the extended version
    // since the simple 0x54 mapping above handles the base case via keyCode fallback
    "AltRight":                  0xE0 | (0x38 << 8),
    "NumLock":                   0xE0 | (0x45 << 8),
    // Note: Pause also has an E0-prefixed variant
    "Home":                      0xE0 | (0x47 << 8),
    "ArrowUp":                   0xE0 | (0x48 << 8),
    "PageUp":                    0xE0 | (0x49 << 8),
    "ArrowLeft":                 0xE0 | (0x4B << 8),
    "ArrowRight":                0xE0 | (0x4D << 8),
    "End":                       0xE0 | (0x4F << 8),
    "ArrowDown":                 0xE0 | (0x50 << 8),
    "PageDown":                  0xE0 | (0x51 << 8),
    "Insert":                    0xE0 | (0x52 << 8),
    "Delete":                    0xE0 | (0x53 << 8),
    "MetaLeft":                  0xE0 | (0x5B << 8),
    "MetaRight":                 0xE0 | (0x5C << 8),
    "ContextMenu":               0xE0 | (0x5D << 8),
    "Power":                     0xE0 | (0x5E << 8),
    "BrowserSearch":             0xE0 | (0x65 << 8),
    "BrowserFavorites":          0xE0 | (0x66 << 8),
    "BrowserRefresh":            0xE0 | (0x67 << 8),
    "BrowserStop":               0xE0 | (0x68 << 8),
    "BrowserForward":            0xE0 | (0x69 << 8),
    "BrowserBack":               0xE0 | (0x6A << 8),
    "LaunchApp1":                0xE0 | (0x6B << 8),
    "LaunchMail":                0xE0 | (0x6C << 8),
    "MediaSelect":               0xE0 | (0x6D << 8),
};
