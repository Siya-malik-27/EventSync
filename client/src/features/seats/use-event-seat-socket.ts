import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL?.trim();

export type SeatConnectionState = 'connecting' | 'live' | 'offline';

type SeatSocket = {
  connection: SeatConnectionState;
  retry: () => void;
};

/**
 * One room connection per event. Every connect (including automatic
 * reconnects) re-joins the room and asks the page for a fresh snapshot, so a
 * missed broadcast can never leave the map permanently stale.
 */
export function useEventSeatSocket(eventId: string | undefined, onRefresh: () => void): SeatSocket {
  const refreshRef = useRef(onRefresh);
  const socketRef = useRef<Socket | null>(null);
  const [connection, setConnection] = useState<SeatConnectionState>('connecting');

  useEffect(() => {
    refreshRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!eventId) return;

    // In production the frontend and API live on different origins, so connect
    // directly to the API host. Locally this stays empty and io() uses the Vite
    // /socket.io proxy on the current origin.
    const socket = SOCKET_URL ? io(SOCKET_URL) : io();
    socketRef.current = socket;
    setConnection('connecting');

    let refreshTimer: number | undefined;

    function scheduleRefresh() {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => refreshRef.current(), 120);
    }

    function handleConnect() {
      setConnection('live');
      socket.emit('event:join', { eventId });
      scheduleRefresh();
    }

    function handleDisconnect() {
      setConnection('offline');
    }

    function handleConnectError() {
      setConnection('offline');
    }

    function handleReconnectAttempt() {
      setConnection('connecting');
    }

    function handleReconnectFailed() {
      setConnection('offline');
    }

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.on('availability:refresh', scheduleRefresh);
    socket.on('seats:held', scheduleRefresh);
    socket.on('seats:released', scheduleRefresh);
    socket.on('seats:booked', scheduleRefresh);
    socket.io.on('reconnect_attempt', handleReconnectAttempt);
    socket.io.on('reconnect_failed', handleReconnectFailed);

    return () => {
      window.clearTimeout(refreshTimer);
      socket.emit('event:leave', { eventId });
      socket.disconnect();
      socketRef.current = null;
    };
  }, [eventId]);

  function retry() {
    const socket = socketRef.current;
    if (socket && !socket.connected) {
      setConnection('connecting');
      socket.connect();
    }
    refreshRef.current();
  }

  return { connection, retry };
}
