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
