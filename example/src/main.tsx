import ReactDOM from 'react-dom/client';
import App from './App';

// Note: React.StrictMode is intentionally omitted here.
// StrictMode double-mounts components in development, which causes the
// WebSocket connection to be opened and immediately closed before the
// handshake completes, resulting in "WebSocket is closed before the
// connection is established" errors.
ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
