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

// ---------------------------------------------------------------------------
// SpiceInputsConn — SPICE inputs channel (keyboard + mouse)
//
// US-020: Keyboard input channel
// US-021: Mouse input channel (to be added in a subsequent story)
// ---------------------------------------------------------------------------

import { SpiceConn, type SpiceConnOptions } from './spiceconn';
import {
    SpiceChannel,
    SpiceMsgInputs,
    SpiceMsgcInputs,
    SpiceMouseMode,
    SpiceMouseButton,
    SpiceMouseButtonMask,
    SPICE_INPUT_MOTION_ACK_BUNCH,
} from './enums';
import { registerChannelFactory } from './main';
import {
    SpiceMiniData,
    SpiceMsgInputsInit,
    SpiceMsgInputsKeyModifiers,
    SpiceMsgcKeyDown,
    SpiceMsgcKeyUp,
    SpiceMsgcMousePosition,
    SpiceMsgcMouseMotion,
    SpiceMsgcMousePress,
    SpiceMsgcMouseRelease,
    type Serializable,
} from './spicemsg';
import { KeyNames } from '../utils/atKeynames';
import { keycodeToStartScan, keycodeToEndScan, DEBUG } from '../utils/debug';

// ---------------------------------------------------------------------------
// Helper — build a SpiceMiniData message from a type + serializable payload
// ---------------------------------------------------------------------------

function buildInputMsg(type: number, payload: Serializable): SpiceMiniData
{
    const msg = new SpiceMiniData();
    msg.buildMsg(type, payload);
    return msg;
}

// ---------------------------------------------------------------------------
// Mouse button mapping helpers  (US-021)
// ---------------------------------------------------------------------------

/**
 * Map a DOM MouseEvent.button value to a SPICE mouse button constant.
 *
 * DOM button mapping:
 *   0 = left, 1 = middle, 2 = right, 3 = back, 4 = forward
 *
 * SPICE button mapping:
 *   1 = left, 2 = middle, 3 = right, 4 = up (scroll), 5 = down (scroll)
 */
function domButtonToSpice(domButton: number): number
{
    switch (domButton)
    {
        case 0: return SpiceMouseButton.LEFT;
        case 1: return SpiceMouseButton.MIDDLE;
        case 2: return SpiceMouseButton.RIGHT;
        default: return SpiceMouseButton.INVALID;
    }
}

/**
 * Map DOM MouseEvent.buttons bitmask to a SPICE buttons_state mask.
 *
 * DOM buttons bitmask:
 *   1 = primary (left), 2 = secondary (right), 4 = auxiliary (middle)
 *
 * SPICE mask:
 *   bit 0 = left, bit 1 = middle, bit 2 = right
 */
function domButtonsToMask(domButtons: number): number
{
    let mask = 0;
    if (domButtons & 1) { mask |= SpiceMouseButtonMask.LEFT; }
    if (domButtons & 4) { mask |= SpiceMouseButtonMask.MIDDLE; }
    if (domButtons & 2) { mask |= SpiceMouseButtonMask.RIGHT; }
    return mask;
}

// ---------------------------------------------------------------------------
// Modifier key state
//
// These track the browser-side modifier state so we can detect when
// focus changes cause the keyboard to go out of sync.  -1 means
// "not yet initialised"; it will be set on the first key event.
// ---------------------------------------------------------------------------

interface ModifierState {
    shift: number;   // -1 | 0 (false) | 1 (true)
    ctrl: number;
    alt: number;
    meta: number;
}

/** Meta key scancode (MetaLeft in AT extended encoding) */
const META_SCANCODE = 0xE0 | (0x5B << 8);

// ---------------------------------------------------------------------------
// SpiceInputsConn
// ---------------------------------------------------------------------------

export class SpiceInputsConn extends SpiceConn {
    // -- Mouse state (initialised here for US-021) --
    mouseX: number | undefined = undefined;
    mouseY: number | undefined = undefined;
    buttonState: number = 0;
    waitingForAck: number = 0;

    // -- Mouse mode (set by SpiceMainConn via SpiceInputsLike) --
    mouseMode: number = 0;

    // -- Keyboard modifier state (channel-local; only relevant while
    //    this connection is alive) --
    keyboardModifiers: number = 0;

    private modifiers: ModifierState = {
        shift: -1,
        ctrl: -1,
        alt: -1,
        meta: -1,
    };

    constructor(options: SpiceConnOptions)
    {
        super(options);
    }

    // -----------------------------------------------------------------------
    // Process server messages
    // -----------------------------------------------------------------------

    protected override processChannelMessage(msg: SpiceMiniData): boolean
    {
        if (msg.type === SpiceMsgInputs.INIT)
        {
            if (!msg.data) { return true; }
            const init = new SpiceMsgInputsInit(msg.data);
            this.keyboardModifiers = init.keyboardModifiers;
            DEBUG > 1 && console.log("MsgInputsInit - modifier " + this.keyboardModifiers);
            // FIXME - We don't do anything with the keyboard modifiers...
            return true;
        }

        if (msg.type === SpiceMsgInputs.KEY_MODIFIERS)
        {
            if (!msg.data) { return true; }
            const key = new SpiceMsgInputsKeyModifiers(msg.data);
            this.keyboardModifiers = key.keyboardModifiers;
            DEBUG > 1 && console.log("MsgInputsKeyModifiers - modifier " + this.keyboardModifiers);
            // FIXME - We don't do anything with the keyboard modifiers...
            return true;
        }

        if (msg.type === SpiceMsgInputs.MOUSE_MOTION_ACK)
        {
            DEBUG > 1 && console.log("mouse motion ack");
            this.waitingForAck -= SPICE_INPUT_MOTION_ACK_BUNCH;
            return true;
        }

        return false;
    }

    // -----------------------------------------------------------------------
    // Keyboard — public handler methods
    //
    // These are designed to be called from the React component or
    // other DOM event handling layer.  They accept the native
    // KeyboardEvent, do scancode translation, modifier sync, and
    // send the appropriate SPICE message.
    // -----------------------------------------------------------------------

    /**
     * Handle a DOM `keydown` event.
     *
     * Translates the browser key event to an AT scancode and sends
     * SPICE_MSGC_INPUTS_KEY_DOWN.  Also checks and syncs modifier
     * key state.
     */
    handleKeyDown(e: KeyboardEvent): void
    {
        const scancode = keycodeToStartScan(e.keyCode, e.code);
        if (scancode === 0)
        {
            return;
        }

        this.checkAndUpdateModifiers(e, scancode);

        const key = new SpiceMsgcKeyDown(scancode);
        const outMsg = buildInputMsg(SpiceMsgcInputs.KEY_DOWN, key);
        if (this.state === 'ready')
        {
            this.sendMsg(outMsg);
        }

        e.preventDefault();
    }

    /**
     * Handle a DOM `keyup` event.
     *
     * Translates the browser key event to an AT break scancode and
     * sends SPICE_MSGC_INPUTS_KEY_UP.
     */
    handleKeyUp(e: KeyboardEvent): void
    {
        const scancode = keycodeToEndScan(e.keyCode, e.code);
        if (scancode === 0)
        {
            return;
        }

        this.checkAndUpdateModifiers(e, scancode);

        const key = new SpiceMsgcKeyUp(scancode);
        const outMsg = buildInputMsg(SpiceMsgcInputs.KEY_UP, key);
        if (this.state === 'ready')
        {
            this.sendMsg(outMsg);
        }

        e.preventDefault();
    }

    // -----------------------------------------------------------------------
    // Ctrl+Alt+Del helper
    // -----------------------------------------------------------------------

    /**
     * Send the Ctrl+Alt+Del key sequence to the guest.
     *
     * Temporarily presses Ctrl and Alt (if not already held), sends
     * Delete press/release, then restores original modifier state.
     */
    sendCtrlAltDel(): void
    {
        if (this.state !== 'ready')
        {
            return;
        }

        this.updateModifier(true, KeyNames.KEY_LCtrl);
        this.updateModifier(true, KeyNames.KEY_Alt);

        const deleteCode = KeyNames.KEY_KP_Decimal;
        const downKey = new SpiceMsgcKeyDown(deleteCode);
        const downMsg = buildInputMsg(SpiceMsgcInputs.KEY_DOWN, downKey);
        this.sendMsg(downMsg);

        // Send key-up with bit 7 set (break code)
        const upKey = new SpiceMsgcKeyUp(deleteCode | 0x80);
        const upMsg = buildInputMsg(SpiceMsgcInputs.KEY_UP, upKey);
        this.sendMsg(upMsg);

        if (this.modifiers.ctrl === 0)
        {
            this.updateModifier(false, KeyNames.KEY_LCtrl);
        }
        if (this.modifiers.alt === 0)
        {
            this.updateModifier(false, KeyNames.KEY_Alt);
        }
    }

    // -----------------------------------------------------------------------
    // Modifier sync helpers (private)
    // -----------------------------------------------------------------------

    /**
     * Send a single modifier key press or release.
     *
     * @param state - true = press, false = release
     * @param code  - AT make scancode for the modifier key
     */
    private updateModifier(state: boolean, code: number): void
    {
        const msg = state
            ? buildInputMsg(SpiceMsgcInputs.KEY_DOWN, new SpiceMsgcKeyDown(code))
            : buildInputMsg(SpiceMsgcInputs.KEY_UP, new SpiceMsgcKeyUp(code | 0x80));

        this.sendMsg(msg);
    }

    /**
     * Check the DOM event's modifier flags against our tracked state.
     * If they're out of sync (e.g. because the user alt-tabbed away
     * and released a modifier while we didn't have focus), send
     * corrective press/release messages.
     *
     * @param e - The KeyboardEvent from the browser
     * @param code - The AT scancode (make or break) for the key event
     */
    private checkAndUpdateModifiers(e: KeyboardEvent, code: number): void
    {
        // Initialise modifier state on first key event
        if (this.modifiers.shift === -1)
        {
            this.modifiers.shift = e.shiftKey ? 1 : 0;
            this.modifiers.ctrl = e.ctrlKey ? 1 : 0;
            this.modifiers.alt = e.altKey ? 1 : 0;
            this.modifiers.meta = e.metaKey ? 1 : 0;
        }

        // Track state changes from the key being pressed/released
        if (code === KeyNames.KEY_ShiftL)
        {
            this.modifiers.shift = 1;
        }
        else if (code === KeyNames.KEY_Alt)
        {
            this.modifiers.alt = 1;
        }
        else if (code === KeyNames.KEY_LCtrl)
        {
            this.modifiers.ctrl = 1;
        }
        else if (code === META_SCANCODE)
        {
            this.modifiers.meta = 1;
        }
        else if (code === (0x80 | KeyNames.KEY_ShiftL))
        {
            this.modifiers.shift = 0;
        }
        else if (code === (0x80 | KeyNames.KEY_Alt))
        {
            this.modifiers.alt = 0;
        }
        else if (code === (0x80 | KeyNames.KEY_LCtrl))
        {
            this.modifiers.ctrl = 0;
        }
        else if (code === (0x8000 | META_SCANCODE))
        {
            this.modifiers.meta = 0;
        }

        // Sync with browser reality
        if (this.state !== 'ready')
        {
            return;
        }

        if (this.modifiers.shift !== (e.shiftKey ? 1 : 0))
        {
            console.log("Shift state out of sync");
            this.updateModifier(e.shiftKey, KeyNames.KEY_ShiftL);
            this.modifiers.shift = e.shiftKey ? 1 : 0;
        }
        if (this.modifiers.alt !== (e.altKey ? 1 : 0))
        {
            console.log("Alt state out of sync");
            this.updateModifier(e.altKey, KeyNames.KEY_Alt);
            this.modifiers.alt = e.altKey ? 1 : 0;
        }
        if (this.modifiers.ctrl !== (e.ctrlKey ? 1 : 0))
        {
            console.log("Ctrl state out of sync");
            this.updateModifier(e.ctrlKey, KeyNames.KEY_LCtrl);
            this.modifiers.ctrl = e.ctrlKey ? 1 : 0;
        }
        if (this.modifiers.meta !== (e.metaKey ? 1 : 0))
        {
            console.log("Meta state out of sync");
            this.updateModifier(e.metaKey, META_SCANCODE);
            this.modifiers.meta = e.metaKey ? 1 : 0;
        }
    }

    // -----------------------------------------------------------------------
    // Mouse — public handler methods  (US-021)
    //
    // These translate DOM MouseEvent / WheelEvent into SPICE messages.
    // The React component (or other DOM layer) calls these directly.
    // -----------------------------------------------------------------------

    /**
     * Handle a DOM `mousemove` event.
     *
     * In client mode, sends absolute mouse position.
     * In server mode, sends relative mouse motion (using movementX/Y
     * which requires Pointer Lock API).
     *
     * @param e - The MouseEvent from the browser
     * @param displayId - The display ID (usually 0)
     */
    handleMouseMove(e: MouseEvent, displayId: number = 0): void
    {
        if (this.state !== 'ready')
        {
            return;
        }

        // Throttle: skip if too many un-acked motions are queued
        if (this.waitingForAck >= 2 * SPICE_INPUT_MOTION_ACK_BUNCH)
        {
            DEBUG > 0 && console.log("Discarding mouse motion");
            return;
        }

        if (this.mouseMode === SpiceMouseMode.CLIENT)
        {
            const move = new SpiceMsgcMousePosition(
                e.offsetX, e.offsetY, this.buttonState, displayId
            );
            const msg = buildInputMsg(SpiceMsgcInputs.MOUSE_POSITION, move);
            this.sendMsg(msg);
        }
        else
        {
            const move = new SpiceMsgcMouseMotion(
                e.movementX, e.movementY, this.buttonState, displayId
            );
            const msg = buildInputMsg(SpiceMsgcInputs.MOUSE_MOTION, move);
            this.sendMsg(msg);
        }

        this.waitingForAck++;
    }

    /**
     * Handle a DOM `mousedown` event.
     *
     * Translates the DOM button number to a SPICE mouse button,
     * updates the local button state mask, and sends a mouse press.
     *
     * @param e - The MouseEvent from the browser
     */
    handleMouseDown(e: MouseEvent): void
    {
        if (this.state !== 'ready')
        {
            return;
        }

        const button = domButtonToSpice(e.button);
        this.buttonState = domButtonsToMask(e.buttons);

        const press = new SpiceMsgcMousePress(button, this.buttonState);
        const msg = buildInputMsg(SpiceMsgcInputs.MOUSE_PRESS, press);
        this.sendMsg(msg);

        e.preventDefault();
    }

    /**
     * Handle a DOM `mouseup` event.
     *
     * @param e - The MouseEvent from the browser
     */
    handleMouseUp(e: MouseEvent): void
    {
        if (this.state !== 'ready')
        {
            return;
        }

        const button = domButtonToSpice(e.button);
        this.buttonState = domButtonsToMask(e.buttons);

        const release = new SpiceMsgcMouseRelease(button, this.buttonState);
        const msg = buildInputMsg(SpiceMsgcInputs.MOUSE_RELEASE, release);
        this.sendMsg(msg);

        e.preventDefault();
    }

    /**
     * Handle a DOM `wheel` event (scroll up/down).
     *
     * Sends both a press and immediate release for the scroll button.
     *
     * @param e - The WheelEvent from the browser
     */
    handleMouseWheel(e: WheelEvent): void
    {
        if (this.state !== 'ready')
        {
            return;
        }

        const button = e.deltaY < 0
            ? SpiceMouseButton.UP
            : SpiceMouseButton.DOWN;

        const press = new SpiceMsgcMousePress(button, 0);
        const pressMsg = buildInputMsg(SpiceMsgcInputs.MOUSE_PRESS, press);
        this.sendMsg(pressMsg);

        const release = new SpiceMsgcMouseRelease(button, 0);
        const releaseMsg = buildInputMsg(SpiceMsgcInputs.MOUSE_RELEASE, release);
        this.sendMsg(releaseMsg);

        e.preventDefault();
    }

    /**
     * Handle a DOM `contextmenu` event (right-click menu).
     * Simply prevents the default browser context menu.
     *
     * @param e - The MouseEvent from the browser
     */
    handleContextMenu(e: MouseEvent): void
    {
        e.preventDefault();
    }
}

// ---------------------------------------------------------------------------
// Register channel factory
// ---------------------------------------------------------------------------

registerChannelFactory(SpiceChannel.INPUTS, SpiceInputsConn);
