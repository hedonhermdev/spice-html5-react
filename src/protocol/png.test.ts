// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll } from 'vitest';

// Polyfill ImageData for jsdom (it doesn't provide ImageData)
beforeAll(() => {
    if (typeof globalThis.ImageData === 'undefined') {
        (globalThis as Record<string, unknown>).ImageData = class ImageData {
            readonly width: number;
            readonly height: number;
            readonly data: Uint8ClampedArray;

            constructor(dataOrWidth: Uint8ClampedArray | number, widthOrHeight: number, height?: number) {
                if (dataOrWidth instanceof Uint8ClampedArray) {
                    this.data = dataOrWidth;
                    this.width = widthOrHeight;
                    this.height = height!;
                } else {
                    this.width = dataOrWidth;
                    this.height = widthOrHeight;
                    this.data = new Uint8ClampedArray(this.width * this.height * 4);
                }
            }
        };
    }
});

// We need to mock the canvas since jsdom's canvas doesn't support toDataURL
// or putImageData in a meaningful way.
beforeAll(() => {
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string, options?: ElementCreationOptions) => {
        if (tag === 'canvas') {
            const fakeCanvas = origCreateElement('canvas', options) as HTMLCanvasElement;
            // Override getContext to return a mock 2d context
            fakeCanvas.getContext = (() => {
                return {
                    putImageData: () => { /* no-op */ },
                } as unknown as CanvasRenderingContext2D;
            }) as unknown as typeof fakeCanvas.getContext;
            // Override toDataURL
            fakeCanvas.toDataURL = (type?: string) => {
                return `data:${type ?? 'image/png'};base64,AAAA`;
            };
            return fakeCanvas;
        }
        return origCreateElement(tag, options);
    });
});

import { createRgbaPng } from './png';

describe('createRgbaPng', () => {
    it('should return a data URI string', () => {
        // 1x1 red pixel (RGBA)
        const pixels = new Uint8Array([255, 0, 0, 255]);
        const result = createRgbaPng(1, 1, pixels.buffer);
        expect(result).toMatch(/^data:image\/png;base64,/);
    });

    it('should create a PNG from a 2x2 pixel buffer', () => {
        // 2x2 pixels, all white
        const pixels = new Uint8Array(2 * 2 * 4);
        pixels.fill(255);
        const result = createRgbaPng(2, 2, pixels.buffer);
        expect(result).toMatch(/^data:image\/png;base64,/);
    });

    it('should handle transparent pixels', () => {
        // 1x1 fully transparent pixel
        const pixels = new Uint8Array([0, 0, 0, 0]);
        const result = createRgbaPng(1, 1, pixels.buffer);
        expect(result).toMatch(/^data:image\/png;base64,/);
    });

    it('should handle larger images', () => {
        // 16x16 image
        const width = 16;
        const height = 16;
        const pixels = new Uint8Array(width * height * 4);
        for (let i = 0; i < pixels.length; i += 4) {
            pixels[i] = 128;     // R
            pixels[i + 1] = 64;  // G
            pixels[i + 2] = 32;  // B
            pixels[i + 3] = 255; // A
        }
        const result = createRgbaPng(width, height, pixels.buffer);
        expect(result).toMatch(/^data:image\/png;base64,/);
    });

    it('should throw when document is not available', () => {
        // Temporarily remove document
        const origDoc = globalThis.document;
        Object.defineProperty(globalThis, 'document', { value: undefined, writable: true, configurable: true });
        const pixels = new Uint8Array([255, 0, 0, 255]);
        expect(() => createRgbaPng(1, 1, pixels.buffer)).toThrow('No document available');
        Object.defineProperty(globalThis, 'document', { value: origDoc, writable: true, configurable: true });
    });
});
