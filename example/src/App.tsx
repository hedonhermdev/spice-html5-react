import { useCallback, useRef, useState } from 'react';
import { SpiceDisplay } from 'spice-html5-react';
import type { SpiceDisplayHandle } from 'spice-html5-react';

type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

const DEFAULT_HOST = 'localhost';
const DEFAULT_PORT = '5959';
const DEFAULT_PASSWORD = '';

function App() {
    const displayRef = useRef<SpiceDisplayHandle>(null);

    // Connection form state
    const [host, setHost] = useState(DEFAULT_HOST);
    const [port, setPort] = useState(DEFAULT_PORT);
    const [password, setPassword] = useState(DEFAULT_PASSWORD);

    // Runtime state
    // `showDisplay` controls whether <SpiceDisplay> is mounted.
    // It is set to true on Connect and only set to false on explicit Disconnect.
    // Errors update `status` but do NOT unmount the component, avoiding the
    // mount/unmount cascade that kills the WebSocket before it connects.
    const [status, setStatus] = useState<ConnectionStatus>('disconnected');
    const [errorMessage, setErrorMessage] = useState('');
    const [showDisplay, setShowDisplay] = useState(false);

    // --- Callbacks ---

    const onConnect = useCallback(() => {
        setStatus('connected');
        setErrorMessage('');
    }, []);

    const onDisconnect = useCallback(() => {
        setStatus('disconnected');
    }, []);

    const onError = useCallback((e: Error) => {
        console.error('[Example] Connection error:', e);
        setStatus('error');
        setErrorMessage(e.message || 'Unknown error');
        // NOTE: We intentionally do NOT unmount <SpiceDisplay> here.
        // Unmounting would destroy the WebSocket mid-handshake on transient errors.
    }, []);

    const onResize = useCallback((width: number, height: number) => {
        console.log(`[Example] Display resized: ${width}x${height}`);
    }, []);

    // --- Actions ---

    const handleConnect = () => {
        setStatus('connecting');
        setErrorMessage('');
        setShowDisplay(true);
    };

    const handleDisconnect = () => {
        displayRef.current?.disconnect();
        setStatus('disconnected');
        setShowDisplay(false);
    };

    const handleCtrlAltDel = () => {
        displayRef.current?.sendCtrlAltDel();
    };

    const handleReconnect = () => {
        displayRef.current?.reconnect();
        setStatus('connecting');
        setErrorMessage('');
    };

    // --- Derived state ---

    const isActive = showDisplay && status !== 'disconnected';

    const statusColor: Record<ConnectionStatus, string> = {
        disconnected: '#888',
        connecting: '#e6a817',
        connected: '#2ea043',
        error: '#d73a49',
    };

    return (
        <div style={styles.root}>
            <header style={styles.header}>
                <h1 style={styles.title}>SPICE HTML5 Example</h1>
                <span style={{ ...styles.statusBadge, backgroundColor: statusColor[status] }}>
                    {status}
                </span>
            </header>

            {/* Connection form */}
            <div style={styles.controls}>
                <label style={styles.label}>
                    Host
                    <input
                        style={styles.input}
                        type="text"
                        value={host}
                        onChange={(e) => setHost(e.target.value)}
                        placeholder="localhost"
                        disabled={showDisplay}
                    />
                </label>
                <label style={styles.label}>
                    Port
                    <input
                        style={styles.input}
                        type="text"
                        value={port}
                        onChange={(e) => setPort(e.target.value)}
                        placeholder="3000"
                        disabled={showDisplay}
                    />
                </label>
                <label style={styles.label}>
                    Password
                    <input
                        style={styles.input}
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="(optional)"
                        disabled={showDisplay}
                    />
                </label>

                <div style={styles.buttonGroup}>
                    {!showDisplay ? (
                        <button style={styles.btnPrimary} onClick={handleConnect}>
                            Connect
                        </button>
                    ) : (
                        <>
                            <button style={styles.btnDanger} onClick={handleDisconnect}>
                                Disconnect
                            </button>
                            <button style={styles.btn} onClick={handleReconnect}>
                                Reconnect
                            </button>
                            {isActive && (
                                <button style={styles.btn} onClick={handleCtrlAltDel}>
                                    Ctrl+Alt+Del
                                </button>
                            )}
                        </>
                    )}
                </div>
            </div>

            {/* Error banner */}
            {errorMessage && (
                <div style={styles.errorBanner}>
                    Error: {errorMessage}
                </div>
            )}

            {/* SPICE Display */}
            <div style={styles.displayContainer}>
                {showDisplay ? (
                    <SpiceDisplay
                        ref={displayRef}
                        connection={{
                            host,
                            port: parseInt(port, 10),
                            password: password || undefined,
                        }}
                        display={{
                            fitContainer: true,
                        }}
                        features={{
                            enableClipboard: true,
                            enableFileTransfer: true,
                        }}
                        onConnect={onConnect}
                        onDisconnect={onDisconnect}
                        onError={onError}
                        onResize={onResize}
                    />
                ) : (
                    <div style={styles.placeholder}>
                        <p style={styles.placeholderText}>
                            Enter the SPICE server details above and click <strong>Connect</strong>.
                        </p>
                        <p style={styles.placeholderHint}>
                            A websockify proxy must be running to bridge WebSocket traffic
                            to the SPICE server's TCP port.
                        </p>
                    </div>
                )}
            </div>

            <footer style={styles.footer}>
                Powered by{' '}
                <a
                    href="https://gitlab.freedesktop.org/spice/spice-html5"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={styles.link}
                >
                    spice-html5-react
                </a>
            </footer>
        </div>
    );
}

// --- Inline styles ---

const styles: Record<string, React.CSSProperties> = {
    root: {
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        maxWidth: 1200,
        margin: '0 auto',
        padding: 16,
        color: '#e6edf3',
        backgroundColor: '#0d1117',
        minHeight: '100vh',
        boxSizing: 'border-box',
    },
    header: {
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        marginBottom: 16,
    },
    title: {
        fontSize: 20,
        fontWeight: 600,
        margin: 0,
    },
    statusBadge: {
        fontSize: 12,
        fontWeight: 600,
        padding: '2px 8px',
        borderRadius: 12,
        color: '#fff',
        textTransform: 'uppercase' as const,
        letterSpacing: '0.05em',
    },
    controls: {
        display: 'flex',
        flexWrap: 'wrap' as const,
        alignItems: 'flex-end',
        gap: 12,
        padding: 12,
        backgroundColor: '#161b22',
        borderRadius: 6,
        border: '1px solid #30363d',
        marginBottom: 12,
    },
    label: {
        display: 'flex',
        flexDirection: 'column' as const,
        fontSize: 12,
        fontWeight: 600,
        color: '#8b949e',
        gap: 4,
    },
    input: {
        padding: '6px 10px',
        fontSize: 14,
        backgroundColor: '#0d1117',
        border: '1px solid #30363d',
        borderRadius: 4,
        color: '#e6edf3',
        width: 160,
        outline: 'none',
    },
    buttonGroup: {
        display: 'flex',
        gap: 8,
        marginLeft: 'auto',
    },
    btn: {
        padding: '6px 14px',
        fontSize: 13,
        fontWeight: 600,
        backgroundColor: '#21262d',
        color: '#c9d1d9',
        border: '1px solid #363b42',
        borderRadius: 6,
        cursor: 'pointer',
    },
    btnPrimary: {
        padding: '6px 14px',
        fontSize: 13,
        fontWeight: 600,
        backgroundColor: '#238636',
        color: '#fff',
        border: '1px solid #2ea043',
        borderRadius: 6,
        cursor: 'pointer',
    },
    btnDanger: {
        padding: '6px 14px',
        fontSize: 13,
        fontWeight: 600,
        backgroundColor: '#da3633',
        color: '#fff',
        border: '1px solid #f85149',
        borderRadius: 6,
        cursor: 'pointer',
    },
    errorBanner: {
        padding: '8px 12px',
        backgroundColor: '#3d1214',
        border: '1px solid #f85149',
        borderRadius: 6,
        color: '#f85149',
        fontSize: 13,
        marginBottom: 12,
    },
    displayContainer: {
        width: '100%',
        height: 600,
        backgroundColor: '#010409',
        border: '1px solid #30363d',
        borderRadius: 6,
        overflow: 'hidden',
        position: 'relative' as const,
    },
    placeholder: {
        display: 'flex',
        flexDirection: 'column' as const,
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        color: '#484f58',
    },
    placeholderText: {
        fontSize: 16,
        margin: '0 0 8px',
    },
    placeholderHint: {
        fontSize: 13,
        margin: 0,
        maxWidth: 480,
        textAlign: 'center' as const,
        lineHeight: 1.5,
    },
    footer: {
        marginTop: 16,
        textAlign: 'center' as const,
        fontSize: 12,
        color: '#484f58',
    },
    link: {
        color: '#58a6ff',
        textDecoration: 'none',
    },
};

export default App;
