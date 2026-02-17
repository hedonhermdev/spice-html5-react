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

import React, {
    forwardRef,
    useCallback,
    useEffect,
    useImperativeHandle,
    useRef,
    useState,
} from 'react';

import { SpiceMainConn } from '../protocol/main';
import { SpiceDisplayConn } from '../protocol/display';
import { SpiceInputsConn } from '../protocol/inputs';
import { handleFileDragover, handleFileDrop } from '../protocol/filexfer';
import { resizeHelper, observeContainerResize } from '../protocol/resize';

import type { SpiceConnOptions } from '../protocol/spiceconn';
import type {
    ClipboardCallback,
    FileXferProgressCallback,
    FileXferCompleteCallback,
} from '../protocol/main';

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

/** Connection configuration props. */
export interface SpiceConnectionProps {
    /** WebSocket host (e.g. "localhost"). */
    host: string;
    /** WebSocket port number. */
    port: number;
    /** SPICE password for ticket authentication. */
    password?: string;
    /** Authentication token (set as a cookie for nova-spiceproxy). */
    token?: string;
    /** WebSocket protocol scheme ("ws" or "wss"). Defaults to "ws". */
    scheme?: "ws" | "wss";
    /** WebSocket path (e.g. "websockify"). */
    path?: string;
}

/** Display behaviour props. */
export interface SpiceDisplayOptions {
    /** Whether to scale the display to fit the container. */
    scale?: boolean;
    /** Whether to enable dynamic guest resizing to match the container. */
    resize?: boolean;
    /** Whether to resize the guest to fit the container div. */
    fitContainer?: boolean;
}

/** Feature-toggle props. */
export interface SpiceFeatureToggles {
    /** Enable keyboard input forwarding. Default: true. */
    enableKeyboard?: boolean;
    /** Enable mouse input forwarding. Default: true. */
    enableMouse?: boolean;
    /** Enable clipboard sharing. Default: true. */
    enableClipboard?: boolean;
    /** Enable file transfer (drag-and-drop). Default: true. */
    enableFileTransfer?: boolean;
    /** Enable audio playback. Default: true. */
    enableAudio?: boolean;
}

/** Audio props. */
export interface SpiceAudioProps {
    /** Audio volume (0.0 – 1.0). */
    volume?: number;
    /** Whether audio is muted. */
    muted?: boolean;
}

/** Event callback props. */
export interface SpiceEventCallbacks {
    /** Called when the SPICE connection is established. */
    onConnect?: () => void;
    /** Called when the SPICE connection is closed. */
    onDisconnect?: () => void;
    /** Called when a connection error occurs. */
    onError?: (error: Error) => void;
    /** Called when the display is resized (width, height in pixels). */
    onResize?: (width: number, height: number) => void;
    /** Called when clipboard text is received from the guest. */
    onClipboard?: ClipboardCallback;
    /** Called to report file transfer progress. */
    onFileTransferProgress?: FileXferProgressCallback;
    /** Called when a file transfer completes. */
    onFileTransferComplete?: FileXferCompleteCallback;
    /** Called when data is received on a port channel. */
    onPortData?: (portName: string, data: ArrayBuffer) => void;
}

/** Full set of SpiceDisplay component props. */
export interface SpiceDisplayProps extends SpiceEventCallbacks {
    /** Connection settings. */
    connection: SpiceConnectionProps;
    /** Display options. */
    display?: SpiceDisplayOptions;
    /** Feature toggles. */
    features?: SpiceFeatureToggles;
    /** Audio settings. */
    audio?: SpiceAudioProps;
    /** CSS class name applied to the outer div. */
    className?: string;
    /** Inline styles applied to the outer div. */
    style?: React.CSSProperties;
}

/** Imperative handle exposed via ref. */
export interface SpiceDisplayHandle {
    /** Send Ctrl+Alt+Delete to the guest. */
    sendCtrlAltDel: () => void;
    /** Disconnect from the SPICE server. */
    disconnect: () => void;
    /** Reconnect using current props. */
    reconnect: () => void;
    /** Get the underlying SpiceMainConn instance, if connected. */
    getConnection: () => SpiceMainConn | null;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

const DEFAULT_SCREEN_ID = "spice-screen";

function buildUri(conn: SpiceConnectionProps): string
{
    const scheme = conn.scheme ?? "ws";
    let uri = `${scheme}://${conn.host}:${conn.port}`;
    if (conn.path)
    {
        uri += conn.path.startsWith("/") ? conn.path : `/${conn.path}`;
    }
    return uri;
}

function setTokenCookie(token: string): void
{
    if (typeof document === "undefined") return;
    const date = new Date();
    date.setTime(date.getTime() + 24 * 60 * 60 * 1000); // 1 day
    document.cookie = `token=${token}; expires=${date.toUTCString()}; path=/`;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

/**
 * React component that renders a SPICE remote desktop session.
 *
 * Usage:
 * ```tsx
 * <SpiceDisplay
 *   ref={spiceRef}
 *   connection={{ host: "localhost", port: 5900, password: "secret" }}
 *   features={{ enableKeyboard: true, enableMouse: true }}
 *   onConnect={() => console.log("connected")}
 *   onError={(e) => console.error(e)}
 * />
 * ```
 */
export const SpiceDisplay = forwardRef<SpiceDisplayHandle, SpiceDisplayProps>(
    function SpiceDisplay(props, ref)
    {
        const {
            connection: connProps,
            display: displayProps,
            features,
            audio: _audio,
            className,
            style,
            onConnect,
            onDisconnect,
            onError,
            onResize,
            onClipboard,
            onFileTransferProgress,
            onFileTransferComplete,
            onPortData,
        } = props;

        // Refs
        const containerRef = useRef<HTMLDivElement>(null);
        const screenRef = useRef<HTMLDivElement>(null);
        const connRef = useRef<SpiceMainConn | null>(null);
        const cleanupRef = useRef<(() => void) | null>(null);

        // Stable callback refs — avoid re-connecting on callback identity changes
        const callbacksRef = useRef({
            onConnect,
            onDisconnect,
            onError,
            onResize,
            onClipboard,
            onFileTransferProgress,
            onFileTransferComplete,
            onPortData,
        });
        callbacksRef.current = {
            onConnect,
            onDisconnect,
            onError,
            onResize,
            onClipboard,
            onFileTransferProgress,
            onFileTransferComplete,
            onPortData,
        };

        // Feature defaults
        const enableKeyboard = features?.enableKeyboard ?? true;
        const enableMouse = features?.enableMouse ?? true;
        const enableClipboard = features?.enableClipboard ?? true;
        const enableFileTransfer = features?.enableFileTransfer ?? true;
        const fitContainer = displayProps?.fitContainer ?? false;

        // Generate a stable screen id for this component instance
        const [screenId] = useState(() => `spice-screen-${Math.random().toString(36).slice(2, 9)}`);

        // ---------------------------------------------------------------
        // Imperative handle
        // ---------------------------------------------------------------

        const disconnect = useCallback(() =>
        {
            if (cleanupRef.current)
            {
                cleanupRef.current();
                cleanupRef.current = null;
            }
            if (connRef.current)
            {
                connRef.current.stop();
                connRef.current = null;
            }
            callbacksRef.current.onDisconnect?.();
        }, []);

        const connect = useCallback(() =>
        {
            // SSR guard
            if (typeof document === "undefined") return;

            // Clean up any previous connection
            disconnect();

            // Set token cookie if provided
            if (connProps.token)
            {
                setTokenCookie(connProps.token);
            }

            const uri = buildUri(connProps);
            const cbs = callbacksRef.current;

            const options: SpiceConnOptions = {
                uri,
                screenId,
                password: connProps.password ?? "",
                onerror: (e: Error) =>
                {
                    callbacksRef.current.onError?.(e);
                },
                onsuccess: () =>
                {
                    callbacksRef.current.onConnect?.();
                },
                onagent: () =>
                {
                    const sc = connRef.current;
                    if (!sc) return;

                    // Wire up callbacks
                    if (callbacksRef.current.onClipboard)
                    {
                        sc.onClipboard = (text: string) =>
                            callbacksRef.current.onClipboard?.(text);
                    }
                    sc.onFileXferProgress = (taskId, bytes, total, filename) =>
                        callbacksRef.current.onFileTransferProgress?.(taskId, bytes, total, filename);
                    sc.onFileXferComplete = (taskId, filename, error) =>
                        callbacksRef.current.onFileTransferComplete?.(taskId, filename, error);

                    // Set up display surface callback
                    const display = sc.channels.display as SpiceDisplayConn | undefined;
                    if (display)
                    {
                        display.onSurface = (surfaceId, width, height, created) =>
                        {
                            if (created)
                            {
                                callbacksRef.current.onResize?.(width, height);
                            }
                        };
                    }

                    // Set up resize handling
                    if (fitContainer && containerRef.current)
                    {
                        resizeHelper(sc);
                        const cleanupObserver = observeContainerResize(
                            containerRef.current,
                            sc,
                        );
                        if (cleanupObserver)
                        {
                            const prevCleanup = cleanupRef.current;
                            cleanupRef.current = () =>
                            {
                                cleanupObserver();
                                prevCleanup?.();
                            };
                        }
                    }

                    // Set up file transfer (drag-and-drop)
                    if (enableFileTransfer && containerRef.current)
                    {
                        const container = containerRef.current;
                        const dragHandler = (e: Event) =>
                            handleFileDragover(e as DragEvent);
                        const dropHandler = (e: Event) =>
                            handleFileDrop(e as DragEvent, sc);
                        container.addEventListener("dragover", dragHandler, false);
                        container.addEventListener("drop", dropHandler, false);

                        const prevCleanup = cleanupRef.current;
                        cleanupRef.current = () =>
                        {
                            container.removeEventListener("dragover", dragHandler, false);
                            container.removeEventListener("drop", dropHandler, false);
                            prevCleanup?.();
                        };
                    }

                    // Set up port data callback
                    if (callbacksRef.current.onPortData)
                    {
                        for (const port of sc.channels.ports)
                        {
                            const portConn = port as { onPortData?: (name: string, data: ArrayBuffer) => void };
                            portConn.onPortData = (name, data) =>
                                callbacksRef.current.onPortData?.(name, data);
                        }
                    }
                },
            };

            try
            {
                connRef.current = new SpiceMainConn(options);
            }
            catch (e)
            {
                const err = e instanceof Error ? e : new Error(String(e));
                cbs.onError?.(err);
            }
        }, [connProps.host, connProps.port, connProps.password, connProps.token,
            connProps.scheme, connProps.path, screenId, disconnect,
            enableFileTransfer, fitContainer, enableClipboard]);

        useImperativeHandle(ref, () => ({
            sendCtrlAltDel: () =>
            {
                const sc = connRef.current;
                if (!sc) return;
                const inputs = sc.channels.inputs as SpiceInputsConn | undefined;
                inputs?.sendCtrlAltDel();
            },
            disconnect,
            reconnect: connect,
            getConnection: () => connRef.current,
        }), [disconnect, connect]);

        // ---------------------------------------------------------------
        // Keyboard & mouse event wiring
        // ---------------------------------------------------------------

        useEffect(() =>
        {
            const screenEl = screenRef.current;
            if (!screenEl) return;

            const getInputs = (): SpiceInputsConn | undefined =>
            {
                const sc = connRef.current;
                if (!sc) return undefined;
                return sc.channels.inputs as SpiceInputsConn | undefined;
            };

            const handlers: Array<[string, EventListener]> = [];

            if (enableKeyboard)
            {
                const onKeyDown = (e: Event) =>
                {
                    const inputs = getInputs();
                    inputs?.handleKeyDown(e as KeyboardEvent);
                };
                const onKeyUp = (e: Event) =>
                {
                    const inputs = getInputs();
                    inputs?.handleKeyUp(e as KeyboardEvent);
                };
                handlers.push(["keydown", onKeyDown], ["keyup", onKeyUp]);
            }

            if (enableMouse)
            {
                const onMouseMove = (e: Event) =>
                {
                    const inputs = getInputs();
                    inputs?.handleMouseMove(e as MouseEvent);
                };
                const onMouseDown = (e: Event) =>
                {
                    const inputs = getInputs();
                    inputs?.handleMouseDown(e as MouseEvent);
                };
                const onMouseUp = (e: Event) =>
                {
                    const inputs = getInputs();
                    inputs?.handleMouseUp(e as MouseEvent);
                };
                const onWheel = (e: Event) =>
                {
                    const inputs = getInputs();
                    inputs?.handleMouseWheel(e as WheelEvent);
                };
                const onContextMenu = (e: Event) =>
                {
                    const inputs = getInputs();
                    inputs?.handleContextMenu(e as MouseEvent);
                };
                handlers.push(
                    ["mousemove", onMouseMove],
                    ["mousedown", onMouseDown],
                    ["mouseup", onMouseUp],
                    ["wheel", onWheel],
                    ["contextmenu", onContextMenu],
                );
            }

            for (const [event, handler] of handlers)
            {
                screenEl.addEventListener(event, handler);
            }

            return () =>
            {
                for (const [event, handler] of handlers)
                {
                    screenEl.removeEventListener(event, handler);
                }
            };
        }, [enableKeyboard, enableMouse]);

        // ---------------------------------------------------------------
        // Connection lifecycle
        // ---------------------------------------------------------------

        useEffect(() =>
        {
            connect();
            return () =>
            {
                disconnect();
            };
        }, [connect, disconnect]);

        // ---------------------------------------------------------------
        // Render
        // ---------------------------------------------------------------

        return (
            <div
                ref={containerRef}
                className={className}
                style={{
                    position: "relative",
                    overflow: "hidden",
                    ...style,
                }}
            >
                <div
                    ref={screenRef}
                    id={screenId}
                    tabIndex={0}
                    style={{
                        outline: "none",
                        width: "100%",
                        height: "100%",
                    }}
                />
            </div>
        );
    }
);

SpiceDisplay.displayName = "SpiceDisplay";

export default SpiceDisplay;
