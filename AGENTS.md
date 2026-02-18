# AGENTS.md - spice-html5

## Project Overview

spice-html5 is a TypeScript + React SPICE protocol client library (`spice-html5-react`).
It implements the SPICE remote desktop protocol to connect to SPICE servers via WebSocket
(using websockify as a proxy). The codebase was migrated from vanilla ES6 JavaScript to
TypeScript with ES6 classes. It ships as an npm library with ESM, CJS, and type declaration
outputs.

**Repository:** https://gitlab.freedesktop.org/spice/spice-html5.git
**Entry point:** `src/index.ts` (barrel export of components, hooks, and protocol modules)

## Build / Run / Test Commands

```bash
# Install dependencies
npm install

# Type-check (no emit)
npm run typecheck          # tsc --noEmit

# Build library (type-check + Vite library build)
npm run build              # tsc --noEmit && vite build
# Output: dist/index.mjs (ESM), dist/index.cjs (CJS), dist/index.d.ts

# Run ALL tests
npm run test               # vitest run

# Run a SINGLE test file
npx vitest run src/protocol/bitmap.test.ts

# Run tests matching a name pattern
npx vitest run -t "should return undefined"

# Run tests in watch mode (not in scripts, but useful for dev)
npx vitest

# Dev server (Vite)
npm run dev
```

There is **no linter** and **no formatter** configured (no ESLint, Prettier, etc.).

## Architecture

### Source Layout

```
src/
├── index.ts                  # Package barrel export
├── components/
│   └── SpiceDisplay.tsx      # React component (forwardRef)
├── hooks/
│   └── useSpice.ts           # React hook for connection lifecycle
├── protocol/                 # All SPICE protocol modules (.ts + .test.ts)
│   ├── spiceconn.ts          # Base connection class, WebSocket I/O
│   ├── main.ts               # Main channel, agent comms, clipboard, file xfer
│   ├── display.ts            # Display rendering (canvas 2D)
│   ├── inputs.ts             # Keyboard and mouse input
│   ├── cursor.ts             # Cursor rendering
│   ├── playback.ts           # Audio playback (Opus/WebM)
│   ├── port.ts               # Spice port channel
│   ├── enums.ts              # Protocol constants (`as const` objects)
│   ├── spicemsg.ts           # Message serialization/deserialization classes
│   ├── spicetype.ts          # Low-level SPICE data types
│   ├── wire.ts               # WebSocket wire reader / binary framing
│   ├── ticket.ts             # RSA encryption (Web Crypto API)
│   ├── quic.ts, lz.ts        # Image decompression
│   ├── bitmap.ts, png.ts     # Image format conversion
│   ├── webm.ts               # WebM container for VP8 streams
│   ├── resize.ts             # Guest screen resizing via VD agent
│   ├── filexfer.ts           # File transfer (drag-and-drop)
│   ├── simulatecursor.ts     # Software cursor rendering
│   └── index.ts              # Protocol barrel export
├── utils/
│   ├── debug.ts              # Debug flags and hex dump utilities
│   ├── atKeynames.ts         # AT keyboard scancode names
│   └── codeToScancode.ts     # DOM KeyboardEvent.code → scancode mapping
└── types/                    # (empty, reserved for shared type definitions)
```

### Channel Inheritance (ES6 Classes)
All channels extend `SpiceConn` (src/protocol/spiceconn.ts):

| Channel Class       | File           | Purpose                        |
|---------------------|----------------|--------------------------------|
| `SpiceConn`         | spiceconn.ts   | Base connection, WebSocket I/O |
| `SpiceMainConn`     | main.ts        | Main channel, agent, clipboard |
| `SpiceDisplayConn`  | display.ts     | Display rendering (canvas)     |
| `SpiceInputsConn`   | inputs.ts      | Keyboard and mouse input       |
| `SpiceCursorConn`   | cursor.ts      | Cursor rendering               |
| `SpicePlaybackConn` | playback.ts    | Audio playback (Opus/WebM)     |
| `SpicePortConn`     | port.ts        | Spice port channel             |

### Key Patterns
- **Circular dependency avoidance:** Factory/registration pattern (`registerChannelFactory`,
  `registerSpiceQuicFactory`) and interface-based injection (`WireOwner`, `SpiceInputsLike`)
- **SSR safety:** Guards like `typeof document !== 'undefined'`, `typeof WebSocket === 'undefined'`
- **Path aliases:** `@protocol/`, `@components/`, `@hooks/`, `@utils/`, `@types/` (configured
  in tsconfig.json and vite.config.ts)

## Code Style Guidelines

### File Structure
- New files (2024+) may include `"use strict";` on line 1
- Block comments with `/*---...---*/` describe file purpose and user story IDs

### TypeScript
- **Strict mode:** `strict: true`, `noUncheckedIndexedAccess: true`, target ES2020
- ES6 classes (not prototypal inheritance)
- `as const` objects for protocol constants (not TypeScript `enum`)
- Explicit type annotations on class properties
- `import type { ... }` for type-only imports
- `Record<number, X>` for maps; `bigint` via `getBigUint64` for 64-bit fields
- Non-null assertions (`!`) used sparingly where protocol guarantees validity

### Formatting
- 4-space indentation throughout
- Allman-style braces (opening brace on its own line) for control flow and functions
- Exception: some converted files (spicemsg.ts, spicetype.ts) use K&R style
- Semicolons after all statements
- No trailing commas

### Imports / Exports
- Named imports from relative paths **without** `.ts` extension: `import { SpiceConn } from './spiceconn';`
- `import type` for type-only imports: `import type { SpiceConnOptions } from './spiceconn';`
- Both inline `export class/function/const` and grouped `export { ... }` at file bottom
- Barrel re-exports via `index.ts` files

### Naming Conventions
- **Classes/Interfaces/Types:** PascalCase (`SpiceMainConn`, `SpiceConnOptions`, `Serializable`)
- **Constants objects:** PascalCase name, UPPER_SNAKE_CASE values: `SpiceMsgMain.INIT`
- **Top-level constants:** UPPER_SNAKE_CASE (`SPICE_MAGIC`, `VD_AGENT_MAX_DATA_SIZE`)
- **Functions/methods:** camelCase (`processChannelMessage`, `buildInputMsg`)
- **Properties:** camelCase (`connectionId`, `mouseMode`, `fileXferTasks`)
- **Debug flags:** UPPER_SNAKE_CASE exported `let` (`DEBUG`, `STREAM_DEBUG`, `DUMP_DRAWS`)
- **Private members:** TypeScript `private` keyword, no underscore prefix

### Error Handling
- `throw new Error(...)` for fatal initialization errors
- `this.reportError(e)` delegates to `onerror` callback or re-throws
- `this.logErr()` / `this.logWarn()` / `this.logInfo()` for runtime messages
- `this.knownUnimplemented(type, name)` suppresses repeated warnings
- `// FIXME` comments mark known limitations

### Debugging
- Guard debug output with short-circuit: `DEBUG > 0 && console.log(...)`
- `STREAM_DEBUG` and `PLAYBACK_DEBUG` for media-specific debug output

### React Patterns
- Functional components with `forwardRef` and `useImperativeHandle`
- `useCallback`, `useEffect`, `useRef`, `useState` hooks
- Stable callback refs to avoid unnecessary re-renders

### Testing (Vitest)
- Test files colocated as `*.test.ts` next to source files
- Import from `'vitest'`: `import { describe, it, expect, vi } from 'vitest';`
- Mock functions with `vi.fn()` and `vi.spyOn()`
- Environment: `node` with `globals: true`

### Commit Message Style
- Conventional-commits-like format: `feat: [US-XXX] - description`
- Prefixes: `feat:`, `chore:`, `docs:`
- User story IDs in brackets when applicable
- Lowercase descriptions after the prefix
