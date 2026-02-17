/*
   Copyright (C) 2014 Red Hat, Inc.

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
**  filexfer.ts
**      File transfer UI helpers and drag-and-drop event handlers.
**
**  Provides:
**    - SpiceFileXferTask: progress bar UI for file transfers
**    - handleFileDragover / handleFileDrop: drag-and-drop handlers
**
**  The actual file transfer state machine and chunking logic lives in
**  main.ts (SpiceMainConn).  This module provides the UI layer that the
**  React component or vanilla HTML integration can use.
**
**  Converted from filexfer.js to TypeScript with full type safety.
**--------------------------------------------------------------------------*/

// ---------------------------------------------------------------------------
// Progress bar container ID used in the original spice.html
// ---------------------------------------------------------------------------

const XFER_AREA_ID = 'spice-xfer-area';

// ---------------------------------------------------------------------------
// SpiceFileXferTask — progress bar UI for a single file transfer
// ---------------------------------------------------------------------------

/**
 * Manages the progress bar DOM element for a single file transfer.
 *
 * The caller creates an instance with a task ID and File, then calls
 * `createProgressbar()` to inject the DOM elements, `updateProgressbar()`
 * as data is transferred, and `removeProgressbar()` when done.
 */
export class SpiceFileXferTask
{
    /** Unique task ID (matches main channel's fileXferTasks key). */
    readonly id: number;

    /** The file being transferred. */
    readonly file: File;

    /** Whether the user has cancelled via the cancel button. */
    cancelled = false;

    /** Container div holding the progress bar and cancel button. */
    private progressbarContainer: HTMLDivElement | undefined = undefined;

    /** The <progress> element. */
    private progressbar: HTMLProgressElement | undefined = undefined;

    constructor(id: number, file: File)
    {
        this.id = id;
        this.file = file;
    }

    /**
     * Create and append the progress bar UI to the transfer area.
     *
     * Looks for an element with id `spice-xfer-area` in the document.
     * If not found, the progress bar is not created.
     *
     * @param xferAreaId - Optional custom container element ID
     *                     (defaults to 'spice-xfer-area')
     */
    createProgressbar(xferAreaId: string = XFER_AREA_ID): void
    {
        if (typeof document === 'undefined')
        {
            return;
        }

        const xferArea = document.getElementById(xferAreaId);
        if (!xferArea)
        {
            return;
        }

        const cancel = document.createElement("input");
        this.progressbarContainer = document.createElement("div");
        this.progressbar = document.createElement("progress");

        cancel.type = 'button';
        cancel.value = 'Cancel';
        cancel.style.cssFloat = 'right';
        cancel.onclick = (): void =>
        {
            this.cancelled = true;
            this.removeProgressbar();
        };

        this.progressbar.setAttribute('max', String(this.file.size));
        this.progressbar.setAttribute('value', '0');
        this.progressbar.style.width = '100%';
        this.progressbar.style.margin = '4px auto';
        this.progressbar.style.display = 'inline-block';

        this.progressbarContainer.style.width = '90%';
        this.progressbarContainer.style.margin = 'auto';
        this.progressbarContainer.style.padding = '4px';
        this.progressbarContainer.textContent = this.file.name;

        this.progressbarContainer.appendChild(cancel);
        this.progressbarContainer.appendChild(this.progressbar);

        xferArea.appendChild(this.progressbarContainer);
    }

    /**
     * Update the progress bar value.
     *
     * @param value - Bytes transferred so far
     */
    updateProgressbar(value: number): void
    {
        if (this.progressbar)
        {
            this.progressbar.setAttribute('value', String(value));
        }
    }

    /**
     * Remove the progress bar from the DOM.
     */
    removeProgressbar(): void
    {
        if (this.progressbarContainer && this.progressbarContainer.parentNode)
        {
            this.progressbarContainer.parentNode.removeChild(this.progressbarContainer);
        }
        this.progressbarContainer = undefined;
        this.progressbar = undefined;
    }
}

// ---------------------------------------------------------------------------
// Drag-and-drop event handlers
// ---------------------------------------------------------------------------

/**
 * Interface for the connection object that supports file transfer.
 * Avoids importing SpiceMainConn directly to prevent circular deps.
 */
export interface FileXferConnection
{
    fileXferStart(file: File): void;
}

/**
 * Handle dragover events on the drop target.
 * Prevents default to allow dropping and sets the drop effect to 'copy'.
 */
export function handleFileDragover(e: DragEvent): void
{
    e.stopPropagation();
    e.preventDefault();
    if (e.dataTransfer)
    {
        e.dataTransfer.dropEffect = 'copy';
    }
}

/**
 * Handle drop events on the drop target.
 * Initiates a file transfer for each dropped file (skipping directories).
 *
 * @param e          - The drop event
 * @param connection - The SPICE main connection to start transfers on
 */
export function handleFileDrop(e: DragEvent, connection: FileXferConnection): void
{
    e.stopPropagation();
    e.preventDefault();

    if (!e.dataTransfer)
    {
        return;
    }

    const files = e.dataTransfer.files;
    for (let i = files.length - 1; i >= 0; i--)
    {
        const file = files[i];
        if (file && file.type)  // skip directories (they have no type)
        {
            connection.fileXferStart(file);
        }
    }
}
