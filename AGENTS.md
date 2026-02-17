# AGENTS.md - spice-html5

## Project Overview

spice-html5 is a pure JavaScript SPICE protocol client that runs in web browsers.
It implements the SPICE remote desktop protocol to connect to SPICE servers via
WebSocket (using websockify as a proxy). The project uses ES6 modules, has no
build step for development, no test suite, no linter, and no TypeScript. It is
licensed under LGPL-3.0-or-later.

**Repository:** https://gitlab.freedesktop.org/spice/spice-html5.git
**Entry point:** `src/main.js` (exports `SpiceMainConn` and helpers)
**HTML entry:** `spice.html` (manual connect) or `spice_auto.html` (auto connect)

## Build / Run Commands

This project does **not** require a build step for development. Files are served
directly by a web server or opened in Firefox via `file://`.

```bash
# There is NO build, lint, or test command. The Makefile is only for packaging.
# package.json is generated from package.json.in and is gitignored.

# Generate package.json for npm publishing:
make package.json

# Build RPM from working directory:
make local

# Build RPM from git HEAD:
make git

# Install to system (Linux):
sudo make install

# Serve locally for development (any static HTTP server works):
python3 -m http.server 8080
# Then open http://localhost:8080/spice.html
```

There are **no tests** and **no linter** configured. The `package.json.in` has
`"test": "echo \"Error: no test specified\" && exit 1"`.

## Architecture

### Channel System (Prototypal Inheritance)
All channel types inherit from `SpiceConn` (src/spiceconn.js) using prototypal
inheritance with `Object.create()`:

| Channel Class       | File              | Purpose                        |
|---------------------|-------------------|--------------------------------|
| `SpiceConn`         | spiceconn.js      | Base connection, WebSocket I/O |
| `SpiceMainConn`     | main.js           | Master connection, agent comms |
| `SpiceDisplayConn`  | display.js        | Display rendering (canvas)     |
| `SpiceInputsConn`   | inputs.js         | Keyboard and mouse input       |
| `SpiceCursorConn`   | cursor.js         | Cursor rendering               |
| `SpicePlaybackConn` | playback.js       | Audio playback (Opus/WebM)     |
| `SpicePortConn`     | port.js           | Spice port channel             |

### Supporting Modules
- `enums.js` - All protocol constants in a single `Constants` object
- `spicemsg.js` - Message serialization/deserialization classes
- `spicetype.js` - Low-level SPICE data types (SpiceRect, SpiceImage, etc.)
- `wire.js` - WebSocket wire reader / binary message framing
- `utils.js` - Debug flags, scancode maps, hex dump utilities
- `ticket.js` - RSA encryption for authentication
- `webm.js` - WebM container construction for VP8 video streams
- `quic.js` - QUIC image decompression
- `lz.js` - LZ image decompression
- `bitmap.js` - Bitmap format conversion
- `resize.js` - Dynamic guest screen resizing via VD agent
- `filexfer.js` - File transfer (drag-and-drop upload to guest)
- `simulatecursor.js` - Software cursor rendering
- `atKeynames.js` - AT keyboard scancode names
- `code_to_scancode.js` - DOM `KeyboardEvent.code` to scancode mapping

## Code Style Guidelines

### General
- Every `.js` file begins with `"use strict";` on line 1
- Every file has the LGPL-3.0+ copyright header block immediately after
- No semicolons are required after closing braces of function bodies, but
  semicolons ARE used after statements and assignments
- 4-space indentation throughout all JS source files
- Allman-style braces (opening brace on its own line for `if`/`while`/`for`/functions)
- No trailing commas in object literals or argument lists

### Imports / Exports
- ES6 module syntax (`import`/`export`) - the project uses `<script type="module">`
- Namespace imports for large modules: `import * as Messages from './spicemsg.js';`
- Named imports for specific items: `import { Constants } from './enums.js';`
- All imports use relative paths with `./` prefix and `.js` extension
- Exports are grouped at the bottom of each file in a single `export { ... };` block
- The main entry point (`src/main.js`) re-exports key symbols for consumer use

### Naming Conventions
- **Constructor functions:** PascalCase (`SpiceMainConn`, `SpiceRect`, `SpiceMiniData`)
- **Regular functions:** snake_case (`handle_mousemove`, `process_channel_message`)
- **Constants object:** Single `Constants` export from `enums.js`, members are
  UPPER_SNAKE_CASE prefixed by subsystem (`SPICE_MSG_MAIN_INIT`, `VD_AGENT_*`)
- **Local variables:** snake_case (`draw_copy`, `source_img`, `file_xfer_task`)
- **Debug flags:** UPPER_SNAKE_CASE (`DEBUG`, `STREAM_DEBUG`, `DUMP_DRAWS`)
- **Prototype methods:** snake_case (`from_dv`, `buffer_size`, `to_buffer`)
- **Private state:** prefixed with context (e.g., `this.file_xfer_tasks`,
  `this.agent_msg_queue`) - no underscore convention

### Types and Patterns
- **No TypeScript.** All code is plain ES6 JavaScript
- Constructor functions with prototype assignment (not ES6 classes)
- Inheritance: `ChildConn.prototype = Object.create(SpiceConn.prototype);`
- `SpiceConn.apply(this, arguments);` in child constructors for super-call
- Data types use `from_dv(dv, at, mb)` pattern for deserialization from DataView
- Data types use `to_buffer(buffer, offset)` and `buffer_size()` for serialization
- Binary data handled via `ArrayBuffer`, `DataView`, `Uint8Array` (no Node Buffer)

### Error Handling
- `throw new Error(...)` for fatal initialization errors (e.g., no WebSocket)
- `this.report_error(e)` delegates to `onerror` callback or re-throws
- `this.log_err(msg)` / `this.log_warn(msg)` / `this.log_info(msg)` for runtime
  messages (writes to both `console.log` and optional DOM element)
- `this.known_unimplemented(type, name)` suppresses repeated warnings for
  unimplemented protocol features
- Many `// FIXME` comments mark known limitations and incomplete features

### Debugging
- `DEBUG` variable in `utils.js` controls verbosity (0 = off, higher = more)
- Guard debug output with `DEBUG > 0 &&` short-circuit pattern (not `if` blocks)
- `STREAM_DEBUG` and `PLAYBACK_DEBUG` control media-specific debug output
- `DUMP_DRAWS` and `DUMP_CANVASES` enable visual debug canvas rendering

### DOM Interaction
- Direct `document.getElementById()` / `document.createElement()` usage
- Canvas 2D context for all display rendering
- No framework (no React, Vue, etc.) - vanilla JS DOM manipulation
- Event listeners attached/detached in `hook_events()` / `unhook_events()`

### Commit Message Style
- Lowercase descriptive sentences (no conventional commits prefix)
- Examples: "clipboard text sharing between guest os and browser os"
- Examples: "fix keyboard mappings for international keyboard layouts"
- Examples: "optimized wire.js inbound function, reduce combine times"

## Current State (Migration Deliverable)

### What Works
- WebSocket-based SPICE connection with RSA ticket authentication
- Display rendering: QUIC, LZ_RGB, JPEG, JPEG_ALPHA, Bitmap, cached images
- Surface create/destroy, copy bits, draw fill, draw copy
- VP8 and MJPEG video streaming via MediaSource API
- Keyboard input with AT scancode translation (including international layouts)
- Mouse input (client mode and server mode)
- Audio playback via Opus codec (WebM container, MediaSource API)
- Cursor rendering (alpha, mono, color types) with software simulation
- VD agent: monitor resize, file transfer (drag-and-drop), clipboard sharing
- Spice port channel support with CustomEvent-based API

### Known Limitations (from TODO and FIXME comments)
- No LZ4 support
- No GLZ, palette (PLT), or zlib_glz image types
- Draw operations lack clipping, masking, scaling, and compositing
- No multi-head display support (only first display channel used)
- No record channel (microphone) - playback only
- No smartcard, USB redirect, tunnel, or webdav channel support
- Keyboard modifier sync is imperfect on focus changes
- Performance not profiled; image decompression is suspected bottleneck
- No automated test suite or CI pipeline

### Third-Party Dependencies (vendored in src/thirdparty/)
- `jsbn.js`, `rsa.js`, `prng4.js`, `rng.js` - RSA/BigInteger for ticket auth
- `sha1.js` - SHA1 hash
- `browser-es-module-loader/` - ES6 module polyfill for older browsers
