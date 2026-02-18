"use strict";
// ---------------------------------------------------------------------------
// spice-html5-react — Main package entry point
//
// This file exports the public API of the package.
// ---------------------------------------------------------------------------

/** Package version. */
export const VERSION = '0.1.0';

// ---------------------------------------------------------------------------
// React components
// ---------------------------------------------------------------------------

export { SpiceDisplay } from './components/SpiceDisplay';

export type {
    SpiceConnectionProps,
    SpiceDisplayOptions,
    SpiceFeatureToggles,
    SpiceAudioProps,
    SpiceEventCallbacks,
    SpiceDisplayProps,
    SpiceDisplayHandle,
} from './components/SpiceDisplay';

// ---------------------------------------------------------------------------
// React hooks
// ---------------------------------------------------------------------------

export { useSpice } from './hooks/useSpice';

export type {
    SpiceStatus,
    SpiceResolution,
    SpiceConfig,
    UseSpiceCallbacks,
    UseSpiceOptions,
    SpiceControls,
    UseSpiceReturn,
} from './hooks/useSpice';

// ---------------------------------------------------------------------------
// Protocol layer
// ---------------------------------------------------------------------------

export * from './protocol';
