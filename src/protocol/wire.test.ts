import { describe, it, expect, vi } from 'vitest';
import { SpiceWireReader, type WireOwner, type WireCallback } from './wire';
import { SpiceMiniData } from './spicemsg';

// ---------------------------------------------------------------------------
// Mock WebSocket
// ---------------------------------------------------------------------------

function createMockWebSocket() {
    const listeners: Map<string, Function[]> = new Map();
    return {
        binaryType: '' as string,
        addEventListener(event: string, fn: Function) {
            if (!listeners.has(event)) listeners.set(event, []);
            listeners.get(event)!.push(fn);
        },
        removeEventListener(event: string, fn: Function) {
            const arr = listeners.get(event);
            if (arr) {
                const idx = arr.indexOf(fn);
                if (idx >= 0) arr.splice(idx, 1);
            }
        },
        // Helper to simulate incoming data
        simulateMessage(data: ArrayBuffer) {
            const fns = listeners.get('message') || [];
            for (const fn of fns) {
                fn({ data } as MessageEvent<ArrayBuffer>);
            }
        },
        // Helper to inspect registered listeners
        getListeners(event: string): Function[] {
            return listeners.get(event) || [];
        },
    } as unknown as WebSocket & {
        simulateMessage(data: ArrayBuffer): void;
        getListeners(event: string): Function[];
    };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createOwner(ws: WebSocket): WireOwner {
    return { ws, connectionId: 1, type: 0 };
}

/** Create an ArrayBuffer filled with the given byte values. */
function makeBuffer(...bytes: number[]): ArrayBuffer {
    return new Uint8Array(bytes).buffer;
}

/** Read all bytes from an ArrayBuffer as a number array. */
function toBytes(ab: ArrayBuffer): number[] {
    return Array.from(new Uint8Array(ab));
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('SpiceWireReader', () => {
    it('should set binaryType to arraybuffer', () => {
        const ws = createMockWebSocket();
        const owner = createOwner(ws);
        const callback = vi.fn();

        new SpiceWireReader(owner, callback);

        expect(ws.binaryType).toBe('arraybuffer');
    });

    it('should add message event listener', () => {
        const ws = createMockWebSocket();
        const owner = createOwner(ws);
        const callback = vi.fn();

        new SpiceWireReader(owner, callback);

        expect(ws.getListeners('message').length).toBe(1);
    });

    it('should buffer data when no request is pending', () => {
        const ws = createMockWebSocket();
        const owner = createOwner(ws);
        const callback = vi.fn();

        new SpiceWireReader(owner, callback);

        ws.simulateMessage(makeBuffer(1, 2, 3, 4));

        expect(callback).not.toHaveBeenCalled();
    });

    it('should deliver complete frame when request is satisfied', () => {
        const ws = createMockWebSocket();
        const owner = createOwner(ws);
        const callback = vi.fn();

        const reader = new SpiceWireReader(owner, callback);
        reader.request(4);

        ws.simulateMessage(makeBuffer(10, 20, 30, 40));

        expect(callback).toHaveBeenCalledOnce();
        const receivedData = callback.mock.calls[0][0] as ArrayBuffer;
        expect(toBytes(receivedData)).toEqual([10, 20, 30, 40]);
    });

    it('should deliver data from multiple messages', () => {
        const ws = createMockWebSocket();
        const owner = createOwner(ws);
        const callback = vi.fn();

        const reader = new SpiceWireReader(owner, callback);
        reader.request(8);

        ws.simulateMessage(makeBuffer(1, 2, 3, 4));
        expect(callback).not.toHaveBeenCalled();

        ws.simulateMessage(makeBuffer(5, 6, 7, 8));
        expect(callback).toHaveBeenCalledOnce();

        const receivedData = callback.mock.calls[0][0] as ArrayBuffer;
        expect(toBytes(receivedData)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    });

    it('should handle oversized message', () => {
        const ws = createMockWebSocket();
        const owner = createOwner(ws);
        const callback = vi.fn();

        const reader = new SpiceWireReader(owner, callback);
        reader.request(4);

        ws.simulateMessage(makeBuffer(1, 2, 3, 4, 5, 6, 7, 8));

        // The optimization path fires callback with the first 4 bytes, then
        // the while loop sees size=4 >= needed=4 and fires again with the
        // remaining 4 bytes.
        expect(callback).toHaveBeenCalledTimes(2);
        const firstData = callback.mock.calls[0][0] as ArrayBuffer;
        expect(toBytes(firstData)).toEqual([1, 2, 3, 4]);
        const secondData = callback.mock.calls[1][0] as ArrayBuffer;
        expect(toBytes(secondData)).toEqual([5, 6, 7, 8]);
    });

    it('should deliver buffered remainder on next request', () => {
        const ws = createMockWebSocket();
        const owner = createOwner(ws);

        // Use a callback that sets needed to 0 after the first call,
        // simulating real protocol behavior where the callback decides
        // how many bytes to request next (or doesn't request anything
        // immediately).
        let callCount = 0;
        const receivedFrames: ArrayBuffer[] = [];
        let reader: SpiceWireReader;

        const callback: WireCallback = function (data, _header) {
            callCount++;
            receivedFrames.push(data);
            if (callCount === 1) {
                // After receiving the first frame, set needed to 0 so
                // the while loop stops and the remainder stays buffered.
                reader.request(0);
            }
        };

        reader = new SpiceWireReader(createOwner(ws), callback);
        reader.request(4);

        // Send 8 bytes when only 4 are needed
        ws.simulateMessage(makeBuffer(1, 2, 3, 4, 5, 6, 7, 8));

        // Only the first 4 bytes should have been delivered
        expect(callCount).toBe(1);
        expect(toBytes(receivedFrames[0]!)).toEqual([1, 2, 3, 4]);

        // Now request the remaining 4 bytes — they are already buffered,
        // but request() only sets needed. We need another inbound message
        // to trigger the assembly loop.
        reader.request(4);
        ws.simulateMessage(makeBuffer());

        expect(callCount).toBe(2);
        expect(toBytes(receivedFrames[1]!)).toEqual([5, 6, 7, 8]);
    });

    it('should pass saved header to callback', () => {
        const ws = createMockWebSocket();
        const owner = createOwner(ws);
        const callback = vi.fn();

        const reader = new SpiceWireReader(owner, callback);

        const header = new SpiceMiniData();
        header.type = 42;
        header.size = 100;
        reader.saveHeader(header);

        reader.request(4);
        ws.simulateMessage(makeBuffer(1, 2, 3, 4));

        expect(callback).toHaveBeenCalledOnce();
        const receivedHeader = callback.mock.calls[0][1] as SpiceMiniData;
        expect(receivedHeader).toBe(header);
        expect(receivedHeader.type).toBe(42);
        expect(receivedHeader.size).toBe(100);
    });

    it('should pass undefined header when none saved', () => {
        const ws = createMockWebSocket();
        const owner = createOwner(ws);
        const callback = vi.fn();

        const reader = new SpiceWireReader(owner, callback);
        reader.request(4);

        ws.simulateMessage(makeBuffer(1, 2, 3, 4));

        expect(callback).toHaveBeenCalledOnce();
        expect(callback.mock.calls[0][1]).toBeUndefined();
    });

    it('should clear header', () => {
        const ws = createMockWebSocket();
        const owner = createOwner(ws);
        const callback = vi.fn();

        const reader = new SpiceWireReader(owner, callback);

        const header = new SpiceMiniData();
        header.type = 99;
        reader.saveHeader(header);
        reader.clearHeader();

        reader.request(4);
        ws.simulateMessage(makeBuffer(1, 2, 3, 4));

        expect(callback).toHaveBeenCalledOnce();
        expect(callback.mock.calls[0][1]).toBeUndefined();
    });

    it('should cleanup properly', () => {
        const ws = createMockWebSocket();
        const owner = createOwner(ws);
        const callback = vi.fn();

        const reader = new SpiceWireReader(owner, callback);
        reader.request(4);
        reader.cleanup();

        // After cleanup, message listener is removed — data should not fire callback
        ws.simulateMessage(makeBuffer(1, 2, 3, 4));

        expect(callback).not.toHaveBeenCalled();
        expect(ws.getListeners('message').length).toBe(0);
    });

    it('should handle multiple sequential requests', () => {
        const ws = createMockWebSocket();
        const owner = createOwner(ws);
        const callback = vi.fn();

        const reader = new SpiceWireReader(owner, callback);

        // First request
        reader.request(4);
        ws.simulateMessage(makeBuffer(1, 2, 3, 4));
        expect(callback).toHaveBeenCalledOnce();
        expect(toBytes(callback.mock.calls[0][0] as ArrayBuffer)).toEqual([1, 2, 3, 4]);

        // Second request
        reader.request(4);
        ws.simulateMessage(makeBuffer(5, 6, 7, 8));
        expect(callback).toHaveBeenCalledTimes(2);
        expect(toBytes(callback.mock.calls[1][0] as ArrayBuffer)).toEqual([5, 6, 7, 8]);
    });

    it('should use pre-buffered data when request is made after data arrives', () => {
        const ws = createMockWebSocket();
        const owner = createOwner(ws);
        const callback = vi.fn();

        const reader = new SpiceWireReader(owner, callback);

        // Data arrives before any request — just buffered
        ws.simulateMessage(makeBuffer(10, 20, 30, 40));
        expect(callback).not.toHaveBeenCalled();

        // Now request 4 bytes — the data is buffered but request() only sets
        // needed; it doesn't trigger reassembly. We need another inbound to
        // trigger the while loop.
        reader.request(4);

        // Send another message to trigger the assembly loop
        ws.simulateMessage(makeBuffer(50));
        expect(callback).toHaveBeenCalledOnce();
        // The frame should contain the first 4 pre-buffered bytes
        expect(toBytes(callback.mock.calls[0][0] as ArrayBuffer)).toEqual([10, 20, 30, 40]);
    });
});
