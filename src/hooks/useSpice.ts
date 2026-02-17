"use strict";
/*
   Copyright (C) 2024 by the spice-html5 contributors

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

import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react';

import { SpiceMainConn } from '../protocol/main';
import { SpiceDisplayConn } from '../protocol/display';
import { SpiceInputsConn } from '../protocol/inputs';
import {
    SpiceMiniData,
    SpiceMsgcKeyDown,
    SpiceMsgcKeyUp,
    SpiceMsgcMousePosition,
    SpiceMsgcMousePress,
    SpiceMsgcMouseRelease,
} from '../protocol/spicemsg';
import { SpiceMsgcInputs } from '../protocol/enums';

import type { SpiceConnOptions } from '../protocol/spiceconn';
import type {
    ClipboardCallback,
    FileXferProgressCallback,
    FileXferCompleteCallback,
} from '../protocol/main';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** SPICE connection status. */
export type SpiceStatus =
    | "disconnected"
    | "connecting"
    | "connected"
    | "error";

/** Display resolution. */
export interface SpiceResolution {
    width: number;
    height: number;
}

/** Configuration object for connect(). */
export interface SpiceConfig {
    /** WebSocket URI (e.g. "ws://localhost:5900"). */
    uri: string;
    /** SPICE password. */
    password?: string;
    /** DOM element ID where canvases will be appended. */
    screenId?: string;
    /** DOM element ID for debug output. */
    dumpId?: string;
    /** DOM element ID for log messages. */
    messageId?: string;
}

/** Callbacks the hook consumer can supply. */
export interface UseSpiceCallbacks {
    /** Called when the SPICE connection succeeds. */
    onConnect?: () => void;
    /** Called when the connection is closed. */
    onDisconnect?: () => void;
    /** Called on connection error. */
    onError?: (error: Error) => void;
    /** Called when the display resolution changes. */
    onResize?: (width: number, height: number) => void;
    /** Called when clipboard text is received from the guest. */
    onClipboard?: ClipboardCallback;
    /** Called to report file transfer progress. */
    onFileTransferProgress?: FileXferProgressCallback;
    /** Called when a file transfer completes. */
    onFileTransferComplete?: FileXferCompleteCallback;
}

/** Options accepted by the useSpice hook. */
export interface UseSpiceOptions {
    /** React ref to a canvas or div element for display rendering. */
    canvasRef?: React.RefObject<HTMLElement | null>;
    /** Callbacks. */
    callbacks?: UseSpiceCallbacks;
}

/** Control methods returned by the hook. */
export interface SpiceControls {
    /** Initiate a SPICE connection. */
    connect: (config: SpiceConfig) => void;
    /** Disconnect from the SPICE server. */
    disconnect: () => void;
    /** Send an AT scancode key-down event. */
    sendKeyDown: (scancode: number) => void;
    /** Send an AT scancode key-up event. */
    sendKeyUp: (scancode: number) => void;
    /** Send an absolute mouse position. */
    sendMouseMove: (x: number, y: number) => void;
    /** Send a mouse button press or release. */
    sendMouseButton: (button: number, pressed: boolean) => void;
    /** Send clipboard text to the guest. */
    sendClipboard: (text: string) => void;
    /** Request a guest display resolution change. */
    setResolution: (width: number, height: number) => void;
    /** Send Ctrl+Alt+Delete. */
    sendCtrlAltDel: () => void;
    /** Get the underlying SpiceMainConn instance, if connected. */
    getConnection: () => SpiceMainConn | null;
}

/** Return value of the useSpice hook. */
export interface UseSpiceReturn {
    /** Current connection status. */
    status: SpiceStatus;
    /** Last connection error, or null. */
    error: Error | null;
    /** Current display resolution, or null if no primary surface. */
    resolution: SpiceResolution | null;
    /** Number of active surfaces. */
    surfaces: number;
    /** Control methods. */
    controls: SpiceControls;
}

// ---------------------------------------------------------------------------
// Hook implementation
// ---------------------------------------------------------------------------

const SSR = typeof document === "undefined";

/**
 * Low-level React hook for managing a SPICE connection with full control
 * over the connection lifecycle and input events.
 *
 * Usage:
 * ```tsx
 * function MyComponent() {
 *   const containerRef = useRef<HTMLDivElement>(null);
 *   const { status, resolution, controls } = useSpice({
 *     canvasRef: containerRef,
 *     callbacks: { onConnect: () => console.log("connected") },
 *   });
 *
 *   useEffect(() => {
 *     controls.connect({ uri: "ws://localhost:5900", password: "secret" });
 *     return () => controls.disconnect();
 *   }, [controls]);
 *
 *   return <div ref={containerRef} />;
 * }
 * ```
 */
export function useSpice(options?: UseSpiceOptions): UseSpiceReturn
{
    const [status, setStatus] = useState<SpiceStatus>("disconnected");
    const [error, setError] = useState<Error | null>(null);
    const [resolution, setResolution] = useState<SpiceResolution | null>(null);
    const [surfaces, setSurfaces] = useState(0);

    const connRef = useRef<SpiceMainConn | null>(null);

    // Stable callback refs
    const callbacksRef = useRef(options?.callbacks);
    callbacksRef.current = options?.callbacks;

    const canvasRef = options?.canvasRef;

    // ---------------------------------------------------------------
    // Core methods
    // ---------------------------------------------------------------

    const disconnect = useCallback(() =>
    {
        if (connRef.current)
        {
            connRef.current.stop();
            connRef.current = null;
        }
        setStatus("disconnected");
        setResolution(null);
        setSurfaces(0);
        callbacksRef.current?.onDisconnect?.();
    }, []);

    const doConnect = useCallback((config: SpiceConfig) =>
    {
        if (SSR) return;

        // Clean up previous connection
        disconnect();

        setStatus("connecting");
        setError(null);

        // Determine screen ID: prefer config, then use canvasRef element's id
        let screenId = config.screenId;
        if (!screenId && canvasRef?.current)
        {
            // Ensure the canvas ref element has an id
            if (!canvasRef.current.id)
            {
                canvasRef.current.id = `spice-screen-${Math.random().toString(36).slice(2, 9)}`;
            }
            screenId = canvasRef.current.id;
        }

        const spiceOpts: SpiceConnOptions = {
            uri: config.uri,
            screenId,
            dumpId: config.dumpId,
            messageId: config.messageId,
            password: config.password ?? "",
            onerror: (e: Error) =>
            {
                setStatus("error");
                setError(e);
                callbacksRef.current?.onError?.(e);
            },
            onsuccess: () =>
            {
                setStatus("connected");
                callbacksRef.current?.onConnect?.();
            },
            onagent: () =>
            {
                const sc = connRef.current;
                if (!sc) return;

                // Wire clipboard
                if (callbacksRef.current?.onClipboard)
                {
                    sc.onClipboard = (text: string) =>
                        callbacksRef.current?.onClipboard?.(text);
                }

                // Wire file transfer callbacks
                sc.onFileXferProgress = (taskId, bytes, total, filename) =>
                    callbacksRef.current?.onFileTransferProgress?.(taskId, bytes, total, filename);
                sc.onFileXferComplete = (taskId, filename, err) =>
                    callbacksRef.current?.onFileTransferComplete?.(taskId, filename, err);

                // Wire display surface callback
                const display = sc.channels.display as SpiceDisplayConn | undefined;
                if (display)
                {
                    display.onSurface = (_surfaceId, width, height, created) =>
                    {
                        // Count surfaces
                        const surfaceCount = Object.keys(display.surfaces).length;
                        setSurfaces(surfaceCount);

                        if (created)
                        {
                            // Update resolution from primary surface
                            const primary = display.getPrimarySurface();
                            if (primary)
                            {
                                setResolution({ width: primary.width, height: primary.height });
                            }
                            callbacksRef.current?.onResize?.(width, height);
                        }
                        else
                        {
                            // Surface destroyed — recheck primary
                            const primary = display.getPrimarySurface();
                            if (primary)
                            {
                                setResolution({ width: primary.width, height: primary.height });
                            }
                            else
                            {
                                setResolution(null);
                            }
                        }
                    };
                }
            },
        };

        try
        {
            connRef.current = new SpiceMainConn(spiceOpts);
        }
        catch (e)
        {
            const err = e instanceof Error ? e : new Error(String(e));
            setStatus("error");
            setError(err);
            callbacksRef.current?.onError?.(err);
        }
    }, [disconnect, canvasRef]);

    // ---------------------------------------------------------------
    // Input control methods
    // ---------------------------------------------------------------

    const getInputs = useCallback((): SpiceInputsConn | undefined =>
    {
        const sc = connRef.current;
        if (!sc) return undefined;
        return sc.channels.inputs as SpiceInputsConn | undefined;
    }, []);

    const sendKeyDown = useCallback((scancode: number) =>
    {
        const inputs = getInputs();
        if (!inputs) return;
        const msg = new SpiceMiniData();
        const payload = new SpiceMsgcKeyDown(scancode);
        msg.buildMsg(SpiceMsgcInputs.KEY_DOWN, payload);
        inputs.sendMsg(msg);
    }, [getInputs]);

    const sendKeyUp = useCallback((scancode: number) =>
    {
        const inputs = getInputs();
        if (!inputs) return;
        const msg = new SpiceMiniData();
        const payload = new SpiceMsgcKeyUp(scancode);
        msg.buildMsg(SpiceMsgcInputs.KEY_UP, payload);
        inputs.sendMsg(msg);
    }, [getInputs]);

    const sendMouseMove = useCallback((x: number, y: number) =>
    {
        const inputs = getInputs();
        if (!inputs) return;
        const msg = new SpiceMiniData();
        const payload = new SpiceMsgcMousePosition(x, y, inputs.buttonState, 0);
        msg.buildMsg(SpiceMsgcInputs.MOUSE_POSITION, payload);
        inputs.sendMsg(msg);
    }, [getInputs]);

    const sendMouseButton = useCallback((button: number, pressed: boolean) =>
    {
        const inputs = getInputs();
        if (!inputs) return;
        const msg = new SpiceMiniData();
        if (pressed)
        {
            const payload = new SpiceMsgcMousePress(button, inputs.buttonState);
            msg.buildMsg(SpiceMsgcInputs.MOUSE_PRESS, payload);
        }
        else
        {
            const payload = new SpiceMsgcMouseRelease(button, inputs.buttonState);
            msg.buildMsg(SpiceMsgcInputs.MOUSE_RELEASE, payload);
        }
        inputs.sendMsg(msg);
    }, [getInputs]);

    const sendClipboard = useCallback((_text: string) =>
    {
        const sc = connRef.current;
        if (!sc) return;
        // Signal the guest that the client has clipboard data
        sc.sendClipboardGrab();
    }, []);

    const changeResolution = useCallback((width: number, height: number) =>
    {
        const sc = connRef.current;
        if (!sc) return;
        sc.resizeWindow(0, width, height, 32, 0, 0);
    }, []);

    const sendCtrlAltDel = useCallback(() =>
    {
        const inputs = getInputs();
        inputs?.sendCtrlAltDel();
    }, [getInputs]);

    const getConnection = useCallback(() => connRef.current, []);

    // ---------------------------------------------------------------
    // Cleanup on unmount
    // ---------------------------------------------------------------

    useEffect(() =>
    {
        return () =>
        {
            if (connRef.current)
            {
                connRef.current.stop();
                connRef.current = null;
            }
        };
    }, []);

    // ---------------------------------------------------------------
    // Return
    // ---------------------------------------------------------------

    const controls: SpiceControls = {
        connect: doConnect,
        disconnect,
        sendKeyDown,
        sendKeyUp,
        sendMouseMove,
        sendMouseButton,
        sendClipboard,
        setResolution: changeResolution,
        sendCtrlAltDel,
        getConnection,
    };

    return {
        status,
        error,
        resolution,
        surfaces,
        controls,
    };
}

export default useSpice;
