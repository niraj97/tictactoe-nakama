import { Client, Session, type Socket } from '@heroiclabs/nakama-js';

const NAKAMA_HOST = import.meta.env.VITE_NAKAMA_HOST || 'localhost';
const NAKAMA_PORT = import.meta.env.VITE_NAKAMA_PORT || '7350';
const SERVER_KEY = import.meta.env.VITE_SERVER_KEY || 'defaultkey';
const USE_SSL = import.meta.env.VITE_USE_SSL === 'true';

let client: Client | null = null;
let session: Session | null = null;
let socket: Socket | null = null;
let socketConnected = false;

export function getClient(): Client {
    if (!client) {
        client = new Client(SERVER_KEY, NAKAMA_HOST, NAKAMA_PORT, USE_SSL);
    }
    return client;
}

export function getSession(): Session | null {
    return session;
}

export async function restoreSession(): Promise<Session | null> {
    if (session && !session.isexpired(Date.now() / 1000)) {
        return session;
    }

    const storedSession = localStorage.getItem('nakama_session');
    const storedRefresh = localStorage.getItem('nakama_session_refresh') || '';
    if (storedSession) {
        try {
            const restored = Session.restore(storedSession, storedRefresh);
            if (!restored.isexpired(Date.now() / 1000)) {
                session = restored;
                return session;
            }
        } catch {
            // Session restore failed
        }
    }
    return null;
}

export async function registerUser(username: string, password: string): Promise<Session> {
    const c = getClient();
    const email = `${username.toLowerCase()}@tictactoe.local`;
    session = await c.authenticateEmail(email, password, true, username);
    
    localStorage.setItem('nakama_session', session.token);
    if (session.refresh_token) {
        localStorage.setItem('nakama_session_refresh', session.refresh_token);
    }
    return session;
}

export async function loginUser(username: string, password: string): Promise<Session> {
    const c = getClient();
    const email = `${username.toLowerCase()}@tictactoe.local`;
    session = await c.authenticateEmail(email, password, false, username);
    
    localStorage.setItem('nakama_session', session.token);
    if (session.refresh_token) {
        localStorage.setItem('nakama_session_refresh', session.refresh_token);
    }
    return session;
}

export function logoutUser() {
    disconnect();
    session = null;
    localStorage.removeItem('nakama_session');
    localStorage.removeItem('nakama_session_refresh');
}

export async function connectSocket(): Promise<Socket> {
    if (socket && socketConnected) return socket;

    const c = getClient();
    const sess = await restoreSession();
    if (!sess) throw new Error("Not authenticated");

    socket = c.createSocket(USE_SSL, false);

    socket.ondisconnect = () => {
        socketConnected = false;
    };

    await socket.connect(sess, true);
    socketConnected = true;
    return socket;
}

export function getSocket(): Socket | null {
    return socket;
}

export function isSocketConnected(): boolean {
    return socketConnected;
}

export function disconnect() {
    if (socket) {
        socket.disconnect(true);
        socket = null;
        socketConnected = false;
    }
}

export async function callRpc(rpcId: string, payload: object = {}): Promise<unknown> {
    const sess = await restoreSession();
    if (!sess) throw new Error("Not authenticated");
    const c = getClient();
    // Use the authenticated user session for RPCs (POST request), instead of HTTP key
    // Pass payload as empty object or cast if undefined to satisfy types
    const result = await c.rpc(sess, rpcId, payload);
    
    // Check if payload is a string to safely parse it
    const resPayload = result.payload as string | undefined;
    if (resPayload && typeof resPayload === 'string' && resPayload.trim().length > 0) {
        try {
            return JSON.parse(resPayload);
        } catch (e) {
            return resPayload;
        }
    }
    return resPayload ?? null;
}
