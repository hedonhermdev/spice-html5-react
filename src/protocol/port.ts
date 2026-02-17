"use strict";
/*
   Copyright (C) 2016 by Oliver Gutierrez <ogutsua@gmail.com>
                         Miroslav Chodil <mchodil@redhat.com>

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

import { SpiceChannel, SpiceMsgPort, SpiceMsgcPort } from './enums';
import { SpiceMiniData, SpiceMsgPortInit } from './spicemsg';
import { SpiceConn, SpiceConnOptions } from './spiceconn';
import { registerChannelFactory } from './main';
import { DEBUG } from '../utils/debug';

// ---------------------------------------------------------------------------
// Callback interfaces
// ---------------------------------------------------------------------------

/**
 * Callback invoked when the port channel receives initialization data.
 */
export interface PortInitCallback {
    (portName: string, opened: boolean): void;
}

/**
 * Callback invoked when the port channel receives a port event.
 */
export interface PortEventCallback {
    (portName: string, eventData: Uint8Array): void;
}

/**
 * Callback invoked when the port channel receives data.
 */
export interface PortDataCallback {
    (portName: string, data: ArrayBuffer): void;
}

// ---------------------------------------------------------------------------
// Extended options for port channel
// ---------------------------------------------------------------------------

export interface SpicePortConnOptions extends SpiceConnOptions {
    onPortInit?: PortInitCallback;
    onPortEvent?: PortEventCallback;
    onPortData?: PortDataCallback;
}

// ---------------------------------------------------------------------------
// SpicePortConn
// ---------------------------------------------------------------------------

export class SpicePortConn extends SpiceConn {

    portName: string | null = null;
    portOpened: boolean = false;

    onPortInit: PortInitCallback | undefined;
    onPortEvent: PortEventCallback | undefined;
    onPortData: PortDataCallback | undefined;

    constructor(options: SpiceConnOptions)
    {
        super(options);
        DEBUG > 0 && console.log("SPICE port: created SPICE port channel");
        const portOpts = options as Partial<SpicePortConnOptions>;
        this.onPortInit = portOpts.onPortInit;
        this.onPortEvent = portOpts.onPortEvent;
        this.onPortData = portOpts.onPortData;
    }

    protected override processChannelMessage(msg: SpiceMiniData): boolean
    {
        if (msg.type === SpiceMsgPort.INIT)
        {
            if (this.portName === null)
            {
                if (!msg.data)
                {
                    this.logWarn("SPICE port: INIT message with no data");
                    return false;
                }
                const m = new SpiceMsgPortInit(msg.data);
                this.portName = new TextDecoder().decode(m.name);
                this.portOpened = m.opened !== 0;
                DEBUG > 0 && console.log("SPICE port: Port", this.portName, "initialized");

                if (this.onPortInit)
                {
                    this.onPortInit(this.portName, this.portOpened);
                }
                return true;
            }

            DEBUG > 0 && console.log("SPICE port: Port", this.portName, "is already initialized.");
            return true;
        }

        if (msg.type === SpiceMsgPort.EVENT)
        {
            if (!msg.data)
            {
                this.logWarn("SPICE port: EVENT message with no data");
                return false;
            }

            DEBUG > 0 && console.log("SPICE port: Port event received for", this.portName);

            if (this.onPortEvent && this.portName !== null)
            {
                this.onPortEvent(this.portName, new Uint8Array(msg.data));
            }
            return true;
        }

        if (msg.type === SpiceMsgPort.SPICEVMC_DATA)
        {
            if (!msg.data)
            {
                this.logWarn("SPICE port: DATA message with no data");
                return false;
            }

            DEBUG > 0 && console.log("SPICE port: Data received in port", this.portName);

            if (this.onPortData && this.portName !== null)
            {
                this.onPortData(this.portName, msg.data);
            }
            return true;
        }

        DEBUG > 0 && console.log("SPICE port: message type not recognized:", msg.type);
        return false;
    }

    /**
     * Send data to the port channel.
     */
    sendPortData(data: ArrayBuffer): void
    {
        const msg = new SpiceMiniData();
        const payload = {
            toBuffer(a: ArrayBuffer, at: number = 0): void
            {
                new Uint8Array(a, at).set(new Uint8Array(data));
            },
            bufferSize(): number
            {
                return data.byteLength;
            },
        };
        msg.buildMsg(SpiceMsgcPort.SPICEVMC_DATA, payload);
        this.sendMsg(msg);
    }

    /**
     * Send a port event.
     */
    sendPortEvent(eventData: ArrayBuffer): void
    {
        const msg = new SpiceMiniData();
        const payload = {
            toBuffer(a: ArrayBuffer, at: number = 0): void
            {
                new Uint8Array(a, at).set(new Uint8Array(eventData));
            },
            bufferSize(): number
            {
                return eventData.byteLength;
            },
        };
        msg.buildMsg(SpiceMsgcPort.EVENT, payload);
        this.sendMsg(msg);
    }

    override cleanup(): void
    {
        super.cleanup();
        this.onPortInit = undefined;
        this.onPortEvent = undefined;
        this.onPortData = undefined;
    }
}

// Register with the channel factory so SpiceMainConn can instantiate port channels
registerChannelFactory(SpiceChannel.PORT, SpicePortConn);

export { SpicePortConn as default };
