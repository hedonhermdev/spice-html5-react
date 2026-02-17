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
**  main.ts
**      TypeScript implementation of the SPICE main connection channel.
**      Converted from main.js using ES6 class syntax.
**
**      US-015: Core session management — INIT, CHANNELS_LIST, MOUSE_MODE
**              message handling and sub-channel spawning.
**      US-016 (future): VD agent communication — agent messages, clipboard,
**              file transfer will be added to this class.
**--------------------------------------------------------------------------*/

import {
    SpiceMsgMain,
    SpiceMsgcMain,
    SpiceMouseMode,
    SpiceChannel,
    VD_AGENT_MAX_DATA_SIZE,
    VdAgentMsg,
    VdAgentCap,
    VdAgentFileXferStatus,
    VdAgentClipboard,
} from './enums';

import {
    SpiceMiniData,
    SpiceMsgMainInit,
    SpiceMsgChannels,
    SpiceMsgMainMouseMode,
    SpiceMsgMainAgentData,
    SpiceMsgMainAgentTokens,
    SpiceMsgcMainMouseModeRequest,
    SpiceMsgcMainAgentStart,
    SpiceMsgcMainAgentData,
    VDAgentAnnounceCapabilities,
    VDAgentMonitorsConfig,
    VDAgentFileXferStatusMessage,
    VDAgentFileXferStartMessage,
    VDAgentFileXferDataMessage,
    SpiceMsgClipboardGrab,
    SpiceMsgClipboardReceive,
    SpiceMsgClipboardRequest,
    SpiceMsgClipboardSend,
    Serializable,
} from './spicemsg';

import { SpiceConn, SpiceConnOptions, ConnectionState } from './spiceconn';
import { DEBUG } from '../utils/debug';

// ---------------------------------------------------------------------------
// Channel map — typed registry for spawned sub-channels
// ---------------------------------------------------------------------------

/**
 * Interface for sub-channel constructors.
 * Each sub-channel class must accept SpiceConnOptions and extend SpiceConn.
 */
export interface ChannelConstructor {
    new (options: SpiceConnOptions): SpiceConn;
}

/**
 * Typed map of spawned sub-channels, keyed by channel role.
 */
export interface ChannelMap {
    display: SpiceConn | undefined;
    inputs: SpiceInputsLike | undefined;
    cursor: SpiceConn | undefined;
    playback: SpiceConn | undefined;
    ports: SpiceConn[];
    extra: SpiceConn[];
}

/**
 * Minimal interface for an inputs channel that supports mouse mode.
 * Avoids importing the concrete SpiceInputsConn class to prevent
 * circular dependencies.
 */
export interface SpiceInputsLike extends SpiceConn {
    mouseMode: number;
}

// ---------------------------------------------------------------------------
// Channel factory registry
// ---------------------------------------------------------------------------

/**
 * Registry of channel constructor factories.
 * Call `registerChannelFactory()` to register constructors for each
 * channel type.  This avoids circular imports: the concrete channel
 * classes register themselves at module load time rather than being
 * imported directly by SpiceMainConn.
 */
const channelFactories = new Map<number, ChannelConstructor>();

/**
 * Register a channel constructor for a given SPICE channel type.
 *
 * @param type - The SpiceChannel.* constant (e.g., SpiceChannel.DISPLAY)
 * @param ctor - The constructor function for that channel type
 */
export function registerChannelFactory(type: number, ctor: ChannelConstructor): void
{
    channelFactories.set(type, ctor);
}

// ---------------------------------------------------------------------------
// SpiceMainConn — master connection class
// ---------------------------------------------------------------------------

/**
 * The main SPICE connection channel.  Handles session init, channel
 * list, mouse mode negotiation, and sub-channel spawning.
 *
 * Invocation: pass a SpiceConnOptions object with at least `uri` and
 * `password`.  Optional: `screenId`, `dumpId`, `messageId`, `onerror`,
 * `onsuccess`, `onagent`.
 */
export class SpiceMainConn extends SpiceConn {
    // -- Session state --
    mainInit: SpiceMsgMainInit | undefined;
    mouseMode: number = 0;
    ourMmTime: number = 0;
    mmTime: number = 0;

    // -- Sub-channels --
    channels: ChannelMap = {
        display: undefined,
        inputs: undefined,
        cursor: undefined,
        playback: undefined,
        ports: [],
        extra: [],
    };

    // -- VD Agent state (prepared for US-016) --
    agentConnected: boolean = false;
    agentTokens: number = 0;
    agentMsgQueue: SpiceMiniData[] = [];
    agentCaps: number[] = [0];

    constructor(options: SpiceConnOptions)
    {
        if (typeof WebSocket === "undefined")
        {
            throw new Error("WebSocket unavailable.  You need to use a different browser.");
        }

        super(options);
    }

    // -----------------------------------------------------------------------
    // Channel-specific message processing
    // -----------------------------------------------------------------------

    protected override processChannelMessage(msg: SpiceMiniData): boolean
    {
        if (msg.type === SpiceMsgMain.MIGRATE_BEGIN)
        {
            this.knownUnimplemented(msg.type, "Main Migrate Begin");
            return true;
        }

        if (msg.type === SpiceMsgMain.MIGRATE_CANCEL)
        {
            this.knownUnimplemented(msg.type, "Main Migrate Cancel");
            return true;
        }

        if (msg.type === SpiceMsgMain.INIT)
        {
            return this.handleInit(msg);
        }

        if (msg.type === SpiceMsgMain.MOUSE_MODE)
        {
            return this.handleMouseModeMsg(msg);
        }

        if (msg.type === SpiceMsgMain.MULTI_MEDIA_TIME)
        {
            this.knownUnimplemented(msg.type, "Main Multi Media Time");
            return true;
        }

        if (msg.type === SpiceMsgMain.CHANNELS_LIST)
        {
            return this.handleChannelsList(msg);
        }

        if (msg.type === SpiceMsgMain.AGENT_CONNECTED)
        {
            this.connectAgent();
            return true;
        }

        if (msg.type === SpiceMsgMain.AGENT_CONNECTED_TOKENS)
        {
            if (msg.data)
            {
                const connectedTokens = new SpiceMsgMainAgentTokens(msg.data);
                this.agentTokens = connectedTokens.numTokens;
            }
            this.connectAgent();
            return true;
        }

        if (msg.type === SpiceMsgMain.AGENT_TOKEN)
        {
            return this.handleAgentToken(msg);
        }

        if (msg.type === SpiceMsgMain.AGENT_DISCONNECTED)
        {
            this.agentConnected = false;
            return true;
        }

        if (msg.type === SpiceMsgMain.AGENT_DATA)
        {
            return this.handleAgentData(msg);
        }

        if (msg.type === SpiceMsgMain.MIGRATE_SWITCH_HOST)
        {
            this.knownUnimplemented(msg.type, "Main Migrate Switch Host");
            return true;
        }

        if (msg.type === SpiceMsgMain.MIGRATE_END)
        {
            this.knownUnimplemented(msg.type, "Main Migrate End");
            return true;
        }

        if (msg.type === SpiceMsgMain.NAME)
        {
            this.knownUnimplemented(msg.type, "Main Name");
            return true;
        }

        if (msg.type === SpiceMsgMain.UUID)
        {
            this.knownUnimplemented(msg.type, "Main UUID");
            return true;
        }

        if (msg.type === SpiceMsgMain.MIGRATE_BEGIN_SEAMLESS)
        {
            this.knownUnimplemented(msg.type, "Main Migrate Begin Seamless");
            return true;
        }

        if (msg.type === SpiceMsgMain.MIGRATE_DST_SEAMLESS_ACK)
        {
            this.knownUnimplemented(msg.type, "Main Migrate Dst Seamless ACK");
            return true;
        }

        if (msg.type === SpiceMsgMain.MIGRATE_DST_SEAMLESS_NACK)
        {
            this.knownUnimplemented(msg.type, "Main Migrate Dst Seamless NACK");
            return true;
        }

        return false;
    }

    // -----------------------------------------------------------------------
    // INIT message handling
    // -----------------------------------------------------------------------

    private handleInit(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logWarn("INIT message with no data");
            return true;
        }

        this.logInfo("Connected to " + this.ws.url);
        this.reportSuccess("Connected");

        this.mainInit = new SpiceMsgMainInit(msg.data);
        this.connectionId = this.mainInit.sessionId;
        this.agentTokens = this.mainInit.agentTokens;

        if (DEBUG > 0)
        {
            this.logInfo(
                "session id " + this.mainInit.sessionId +
                " ; display_channels_hint " + this.mainInit.displayChannelsHint +
                " ; supported_mouse_modes " + this.mainInit.supportedMouseModes +
                " ; current_mouse_mode " + this.mainInit.currentMouseMode +
                " ; agent_connected " + this.mainInit.agentConnected +
                " ; agent_tokens " + this.mainInit.agentTokens +
                " ; multi_media_time " + this.mainInit.multiMediaTime +
                " ; ram_hint " + this.mainInit.ramHint
            );
        }

        this.ourMmTime = Date.now();
        this.mmTime = this.mainInit.multiMediaTime;

        this.handleMouseMode(
            this.mainInit.currentMouseMode,
            this.mainInit.supportedMouseModes
        );

        if (this.mainInit.agentConnected)
        {
            this.connectAgent();
        }

        // Request the channels list
        const attach = new SpiceMiniData();
        attach.type = SpiceMsgcMain.ATTACH_CHANNELS;
        attach.size = attach.bufferSize();
        this.sendMsg(attach);

        return true;
    }

    // -----------------------------------------------------------------------
    // CHANNELS_LIST message handling — sub-channel spawning
    // -----------------------------------------------------------------------

    private handleChannelsList(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logWarn("CHANNELS_LIST message with no data");
            return true;
        }

        DEBUG > 0 && console.log("channels");
        const chans = new SpiceMsgChannels(msg.data);

        for (let i = 0; i < chans.channels.length; i++)
        {
            const chanInfo = chans.channels[i]!;
            const connOpts: SpiceConnOptions = {
                uri: this.ws.url,
                parent: this,
                connectionId: this.connectionId,
                type: chanInfo.type,
                chanId: chanInfo.id,
            };

            if (chanInfo.type === SpiceChannel.DISPLAY)
            {
                if (chanInfo.id === 0)
                {
                    this.channels.display = this.createChannel(
                        SpiceChannel.DISPLAY,
                        connOpts
                    );
                }
                else
                {
                    this.logWarn(
                        "The spice-html5 client does not handle multiple heads."
                    );
                }
            }
            else if (chanInfo.type === SpiceChannel.INPUTS)
            {
                const inputsConn = this.createChannel(
                    SpiceChannel.INPUTS,
                    connOpts
                );
                if (inputsConn && 'mouseMode' in inputsConn)
                {
                    this.channels.inputs = inputsConn as SpiceInputsLike;
                    this.channels.inputs.mouseMode = this.mouseMode;
                }
                else if (inputsConn)
                {
                    // Fallback: store as generic channel
                    this.channels.inputs = inputsConn as SpiceInputsLike;
                }
            }
            else if (chanInfo.type === SpiceChannel.CURSOR)
            {
                this.channels.cursor = this.createChannel(
                    SpiceChannel.CURSOR,
                    connOpts
                );
            }
            else if (chanInfo.type === SpiceChannel.PLAYBACK)
            {
                this.channels.playback = this.createChannel(
                    SpiceChannel.PLAYBACK,
                    connOpts
                );
            }
            else if (chanInfo.type === SpiceChannel.PORT)
            {
                const port = this.createChannel(
                    SpiceChannel.PORT,
                    connOpts
                );
                if (port)
                {
                    this.channels.ports.push(port);
                }
            }
            else
            {
                // Unknown channel type — create a basic SpiceConn
                const extra = new SpiceConn(connOpts);
                this.channels.extra.push(extra);
                this.logErr("Channel type " + extra.channelType() + " not implemented");
            }
        }

        return true;
    }

    /**
     * Create a sub-channel using the registered factory, or fall back
     * to a generic SpiceConn if no factory is registered.
     */
    private createChannel(
        type: number,
        options: SpiceConnOptions
    ): SpiceConn | undefined
    {
        const factory = channelFactories.get(type);
        if (factory)
        {
            return new factory(options);
        }

        // No factory registered — create a generic connection and warn
        this.logWarn(
            "No factory registered for channel type " + type +
            "; creating generic SpiceConn"
        );
        return new SpiceConn(options);
    }

    // -----------------------------------------------------------------------
    // MOUSE_MODE message handling
    // -----------------------------------------------------------------------

    private handleMouseModeMsg(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logWarn("MOUSE_MODE message with no data");
            return true;
        }

        const mode = new SpiceMsgMainMouseMode(msg.data);
        DEBUG > 0 && this.logInfo(
            "Mouse supported modes " + mode.supportedModes +
            "; current " + mode.currentMode
        );
        this.handleMouseMode(mode.currentMode, mode.supportedModes);
        return true;
    }

    /**
     * Handle mouse mode: prefer client mode, update inputs channel.
     */
    private handleMouseMode(current: number, supported: number): void
    {
        this.mouseMode = current;

        if (current !== SpiceMouseMode.CLIENT &&
            (supported & SpiceMouseMode.CLIENT))
        {
            const modeRequest = new SpiceMsgcMainMouseModeRequest(
                SpiceMouseMode.CLIENT
            );
            const mr = new SpiceMiniData();
            mr.buildMsg(SpiceMsgcMain.MOUSE_MODE_REQUEST, modeRequest);
            this.sendMsg(mr);
        }

        if (this.channels.inputs)
        {
            this.channels.inputs.mouseMode = current;
        }
    }

    // -----------------------------------------------------------------------
    // Agent connection — stub for US-015; full impl in US-016
    // -----------------------------------------------------------------------

    /**
     * Connect to the VD agent. Sends AGENT_START and announces
     * capabilities.  Calls the onagent callback if provided.
     */
    connectAgent(): void
    {
        this.agentConnected = true;

        const agentStart = new SpiceMsgcMainAgentStart(~0 >>> 0);
        const mr = new SpiceMiniData();
        mr.buildMsg(SpiceMsgcMain.AGENT_START, agentStart);
        this.sendMsg(mr);

        this.announceAgentCapabilities(1);

        if (this.onagent !== undefined)
        {
            this.onagent();
        }
    }

    /**
     * Announce agent capabilities to the server.
     */
    announceAgentCapabilities(request: number): void
    {
        const caps = new VDAgentAnnounceCapabilities(
            request,
            (1 << VdAgentCap.MOUSE_STATE) |
            (1 << VdAgentCap.MONITORS_CONFIG) |
            (1 << VdAgentCap.REPLY) |
            (1 << VdAgentCap.CLIPBOARD_SELECTION) |
            (1 << VdAgentCap.CLIPBOARD_BY_DEMAND)
        );
        this.sendAgentMessage(VdAgentMsg.ANNOUNCE_CAPABILITIES, caps);
    }

    // -----------------------------------------------------------------------
    // Agent message sending
    // -----------------------------------------------------------------------

    /**
     * Queue a message for delivery to the VD agent, respecting token flow
     * control.
     */
    sendAgentMessageQueue(message?: SpiceMiniData): void
    {
        if (!this.agentConnected)
        {
            return;
        }

        if (message)
        {
            this.agentMsgQueue.push(message);
        }

        while (this.agentTokens > 0 && this.agentMsgQueue.length > 0)
        {
            const mr = this.agentMsgQueue.shift();
            if (mr)
            {
                this.sendMsg(mr);
                this.agentTokens--;
            }
        }
    }

    /**
     * Send a typed message to the VD agent, splitting into chunks if
     * the message exceeds the maximum agent data size.
     */
    sendAgentMessage(type: number, message: Serializable): void
    {
        const agentData = new SpiceMsgcMainAgentData(type, message);
        const maxsize = VD_AGENT_MAX_DATA_SIZE -
            new SpiceMiniData().bufferSize();
        const data = new ArrayBuffer(agentData.bufferSize());
        agentData.toBuffer(data);

        let sb = 0;
        while (sb < agentData.bufferSize())
        {
            const eb = Math.min(sb + maxsize, agentData.bufferSize());
            const mr = new SpiceMiniData();
            mr.type = SpiceMsgcMain.AGENT_DATA;
            mr.size = eb - sb;
            mr.data = data.slice(sb, eb);
            this.sendAgentMessageQueue(mr);
            sb = eb;
        }
    }

    // -----------------------------------------------------------------------
    // Agent token handling
    // -----------------------------------------------------------------------

    private handleAgentToken(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logWarn("AGENT_TOKEN message with no data");
            return true;
        }

        const tokens = new SpiceMsgMainAgentTokens(msg.data);
        this.agentTokens += tokens.numTokens;
        this.sendAgentMessageQueue();
        return true;
    }

    // -----------------------------------------------------------------------
    // Agent data handling — stub dispatches for US-016
    // -----------------------------------------------------------------------

    /**
     * Handle incoming VD agent data.  Full implementation will be
     * added in US-016.  For now, handles ANNOUNCE_CAPABILITIES and
     * marks other agent message types as known-unimplemented.
     */
    private handleAgentData(msg: SpiceMiniData): boolean
    {
        if (!msg.data)
        {
            this.logWarn("AGENT_DATA message with no data");
            return true;
        }

        const agentData = new SpiceMsgMainAgentData(msg.data);

        if (agentData.type === VdAgentMsg.ANNOUNCE_CAPABILITIES)
        {
            if (agentData.data)
            {
                const agentCapsMsg = new VDAgentAnnounceCapabilities(
                    agentData.data
                );
                this.agentCaps = [agentCapsMsg.caps];
                if (agentCapsMsg.request)
                {
                    this.announceAgentCapabilities(0);
                }
            }
            return true;
        }

        if (agentData.type === VdAgentMsg.FILE_XFER_STATUS)
        {
            // Will be fully handled in US-016
            this.knownUnimplemented(
                agentData.type,
                "VD Agent File Xfer Status"
            );
            return true;
        }

        if (agentData.type === VdAgentMsg.CLIPBOARD_GRAB)
        {
            // Will be fully handled in US-016
            this.knownUnimplemented(
                agentData.type,
                "VD Agent Clipboard Grab"
            );
            return true;
        }

        if (agentData.type === VdAgentMsg.CLIPBOARD)
        {
            // Will be fully handled in US-016
            this.knownUnimplemented(
                agentData.type,
                "VD Agent Clipboard"
            );
            return true;
        }

        if (agentData.type === VdAgentMsg.CLIPBOARD_REQUEST)
        {
            // Will be fully handled in US-016
            this.knownUnimplemented(
                agentData.type,
                "VD Agent Clipboard Request"
            );
            return true;
        }

        if (agentData.type === VdAgentMsg.CLIPBOARD_RELEASE)
        {
            // Currently we don't need to do anything when the agent
            // releases the clipboard
            return true;
        }

        return false;
    }

    // -----------------------------------------------------------------------
    // Resize window — delegates to VD agent (for US-016 / US-025)
    // -----------------------------------------------------------------------

    /**
     * Send a monitor configuration message to resize the guest display.
     */
    resizeWindow(
        flags: number,
        width: number,
        height: number,
        depth: number,
        x: number,
        y: number
    ): void
    {
        const monitorsConfig = new VDAgentMonitorsConfig(
            flags,
            width,
            height,
            depth,
            x,
            y
        );
        this.sendAgentMessage(VdAgentMsg.MONITORS_CONFIG, monitorsConfig);
    }

    // -----------------------------------------------------------------------
    // Relative time
    // -----------------------------------------------------------------------

    /**
     * Shift current time to attempt to get a time matching that of the
     * server.
     */
    relativeNow(): number
    {
        return (Date.now() - this.ourMmTime) + this.mmTime;
    }

    // -----------------------------------------------------------------------
    // Stop / cleanup
    // -----------------------------------------------------------------------

    /**
     * Stop the main connection and all sub-channels.
     */
    stop(): void
    {
        this.state = ConnectionState.CLOSING;

        if (this.channels.inputs)
        {
            this.channels.inputs.cleanup();
            this.channels.inputs = undefined;
        }

        if (this.channels.cursor)
        {
            this.channels.cursor.cleanup();
            this.channels.cursor = undefined;
        }

        if (this.channels.display)
        {
            this.channels.display.cleanup();
            this.channels.display = undefined;
        }

        if (this.channels.playback)
        {
            this.channels.playback.cleanup();
            this.channels.playback = undefined;
        }

        for (const port of this.channels.ports)
        {
            port.cleanup();
        }
        this.channels.ports = [];

        this.cleanup();

        for (const extra of this.channels.extra)
        {
            extra.cleanup();
        }
        this.channels.extra = [];
    }
}

export { SpiceMainConn as default };
