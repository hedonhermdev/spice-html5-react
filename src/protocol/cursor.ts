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
**  cursor.ts
**      Drive the SPICE Cursor Channel.
**
**  Handles server cursor messages: INIT, SET, MOVE, HIDE, TRAIL, RESET,
**  INVAL_ONE, INVAL_ALL.  Uses createRgbaPng to build CSS data-URI
**  cursors, with SpiceSimulateCursor as a fallback for browsers that
**  do not support data URI cursors.
**
**  Converted from cursor.js to TypeScript with full type safety.
**--------------------------------------------------------------------------*/

import { SpiceConn, type SpiceConnOptions } from './spiceconn';
import {
    SpiceChannel,
    SpiceMsgCursor,
    SpiceCursorFlags,
    SpiceCursorType,
    SpiceMouseMode,
} from './enums';
import { registerChannelFactory } from './main';
import {
    SpiceMiniData,
    SpiceMsgCursorInit,
    SpiceMsgCursorSet,
} from './spicemsg';
import { createRgbaPng } from './png';
import {
    SpiceSimulateCursor,
    type CursorOwner,
    type CursorData,
} from './simulatecursor';
import { DEBUG } from '../utils/debug';

// ---------------------------------------------------------------------------
// Type for the parent connection's inputs channel
// ---------------------------------------------------------------------------

interface InputsWithMouse
{
    mouseMode: number;
    mousex: number;
    mousey: number;
}

interface ParentWithInputs
{
    screenId: string | undefined;
    inputs: InputsWithMouse | undefined;
}

// ---------------------------------------------------------------------------
// SpiceCursorConn — SPICE cursor channel
// ---------------------------------------------------------------------------

export class SpiceCursorConn extends SpiceConn implements CursorOwner
{
    /** Simulated cursor <img> element (fallback for unsupported browsers). */
    simulatedCursor: CursorOwner['simulatedCursor'] = undefined;

    /** Event handler stored for cleanup */
    simulatedCursorHandler: CursorOwner['simulatedCursorHandler'] = undefined;

    constructor(options: SpiceConnOptions)
    {
        super(options);
    }

    // -----------------------------------------------------------------------
    // Channel message processing
    // -----------------------------------------------------------------------

    protected override processChannelMessage(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            return true;
        }

        if (msg.type === SpiceMsgCursor.INIT)
        {
            const cursorInit = new SpiceMsgCursorInit(msg.data);
            DEBUG > 1 && console.log("SpiceMsgCursorInit");

            const p = this.parent as ParentWithInputs | undefined;
            if (p && p.inputs &&
                p.inputs.mouseMode === SpiceMouseMode.SERVER)
            {
                // FIXME - this imagines that the server actually
                //          provides the current cursor position,
                //          instead of 0,0.  As of May 11, 2012,
                //          that assumption was false :-(.
                p.inputs.mousex = cursorInit.position.x;
                p.inputs.mousey = cursorInit.position.y;
            }
            // FIXME - We don't handle most of the parameters here...
            return true;
        }

        if (msg.type === SpiceMsgCursor.SET)
        {
            const cursorSet = new SpiceMsgCursorSet(msg.data);
            DEBUG > 1 && console.log("SpiceMsgCursorSet");

            if (cursorSet.cursor.flags & SpiceCursorFlags.NONE)
            {
                const screen = this.getScreen();
                if (screen)
                {
                    screen.style.cursor = "none";
                }
                return true;
            }

            if (cursorSet.cursor.flags > 0)
            {
                this.logWarn("FIXME: No support for cursor flags " + cursorSet.cursor.flags);
            }

            if (cursorSet.cursor.header &&
                cursorSet.cursor.header.type !== SpiceCursorType.ALPHA)
            {
                this.logWarn(
                    "FIXME: No support for cursor type " + cursorSet.cursor.header.type
                );
                return false;
            }

            if (cursorSet.cursor.header)
            {
                this.setCursor({
                    header: cursorSet.cursor.header,
                    data: cursorSet.cursor.data,
                });
            }

            return true;
        }

        if (msg.type === SpiceMsgCursor.MOVE)
        {
            this.knownUnimplemented(msg.type, "Cursor Move");
            return true;
        }

        if (msg.type === SpiceMsgCursor.HIDE)
        {
            DEBUG > 1 && console.log("SpiceMsgCursorHide");
            const screen = this.getScreen();
            if (screen)
            {
                screen.style.cursor = "none";
            }
            return true;
        }

        if (msg.type === SpiceMsgCursor.TRAIL)
        {
            this.knownUnimplemented(msg.type, "Cursor Trail");
            return true;
        }

        if (msg.type === SpiceMsgCursor.RESET)
        {
            DEBUG > 1 && console.log("SpiceMsgCursorReset");
            const screen = this.getScreen();
            if (screen)
            {
                screen.style.cursor = "auto";
            }
            return true;
        }

        if (msg.type === SpiceMsgCursor.INVAL_ONE)
        {
            this.knownUnimplemented(msg.type, "Cursor Inval One");
            return true;
        }

        if (msg.type === SpiceMsgCursor.INVAL_ALL)
        {
            DEBUG > 1 && console.log("SpiceMsgCursorInvalAll");
            // FIXME - There may be something useful to do here...
            return true;
        }

        return false;
    }

    // -----------------------------------------------------------------------
    // Set cursor via CSS data URI (with simulate fallback)
    // -----------------------------------------------------------------------

    private setCursor(cursor: CursorData): void
    {
        const pngstr = createRgbaPng(
            cursor.header.width,
            cursor.header.height,
            cursor.data
        );

        const curstr =
            'url(data:image/png,' + pngstr + ') ' +
            cursor.header.hotSpotX + ' ' + cursor.header.hotSpotY +
            ', default';

        const screen = this.getScreen();
        if (!screen)
        {
            return;
        }

        screen.style.cursor = 'auto';
        screen.style.cursor = curstr;

        if (typeof window !== 'undefined' &&
            window.getComputedStyle(screen, null).cursor === 'auto')
        {
            SpiceSimulateCursor.simulateCursor(
                this,
                cursor,
                screen,
                pngstr
            );
        }
    }

    // -----------------------------------------------------------------------
    // Get the screen element
    // -----------------------------------------------------------------------

    private getScreen(): HTMLElement | null
    {
        if (typeof document === 'undefined')
        {
            return null;
        }
        const p = this.parent as ParentWithInputs | undefined;
        const screenId = p ? p.screenId : this.screenId;
        if (!screenId)
        {
            return null;
        }
        return document.getElementById(screenId);
    }

    // -----------------------------------------------------------------------
    // Cleanup
    // -----------------------------------------------------------------------

    override cleanup(): void
    {
        SpiceSimulateCursor.cleanupSimulatedCursor(this);
        super.cleanup();
    }
}

// ---------------------------------------------------------------------------
// Register with channel factory
// ---------------------------------------------------------------------------

registerChannelFactory(SpiceChannel.CURSOR, SpiceCursorConn);
