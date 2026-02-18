# spice-html5 Example App

A minimal React application demonstrating how to embed the `SpiceDisplay` component from `spice-html5-react`.

## Prerequisites

- A running SPICE server (e.g. QEMU with `-spice port=5900,disable-ticketing=on`)
- A [websockify](https://github.com/novnc/websockify) proxy bridging WebSocket to the SPICE TCP port:
  ```bash
  websockify 5959 localhost:5900
  ```

## Getting Started

```bash
# From the repository root, build the library first
npm install
npm run build

# Then install and run the example
cd example
npm install
npm run dev
```

The dev server starts at `http://localhost:3000`. Enter your SPICE host/port (matching the websockify proxy), optionally a password, and click **Connect**.

## What This Demonstrates

- Embedding `SpiceDisplay` with grouped props (`connection`, `display`, `features`)
- Using `ref` to access the imperative handle (`sendCtrlAltDel`, `disconnect`, `reconnect`)
- Handling connection lifecycle callbacks (`onConnect`, `onDisconnect`, `onError`, `onResize`)
- Conditional rendering of the display based on connection state

## Project Structure

```
example/
├── index.html          # HTML entry point
├── package.json        # Dependencies (links to parent library)
├── tsconfig.json       # TypeScript config
├── vite.config.ts      # Vite dev server config
└── src/
    ├── main.tsx        # React root
    └── App.tsx         # Main app with SpiceDisplay
```
