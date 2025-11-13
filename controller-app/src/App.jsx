import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Device } from '@capacitor/device';
import {
  connect as connectBluetooth,
  disconnect as disconnectBluetooth,
  ensureEnabled,
  isBluetoothAvailable,
  listOrScanDevices,
  subscribe as subscribeToBluetooth,
  write as writeBluetooth,
} from './lib/bluetooth';

const styles = {
  app: {
    minHeight: '100vh',
    margin: 0,
    padding: '24px 16px 32px',
    backgroundColor: '#08090d',
    color: '#f3f4f8',
    fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '20px',
    boxSizing: 'border-box',
  },
  card: {
    width: '100%',
    maxWidth: '520px',
    background: 'linear-gradient(160deg, rgba(26,29,41,0.95) 0%, rgba(16,18,28,0.9) 100%)',
    borderRadius: '18px',
    border: '1px solid rgba(90,94,125,0.12)',
    boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
    padding: '22px 24px',
    boxSizing: 'border-box',
  },
  header: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
    marginBottom: '20px',
  },
  title: {
    fontSize: '1.35rem',
    fontWeight: 600,
    letterSpacing: '0.03em',
  },
  status: {
    fontSize: '0.92rem',
    color: '#97a0be',
    minHeight: '1.25rem',
  },
  primaryButton: {
    width: '100%',
    padding: '15px',
    fontSize: '1rem',
    fontWeight: 600,
    borderRadius: '12px',
    border: 'none',
    cursor: 'pointer',
    transition: 'transform 0.15s ease, opacity 0.2s ease',
    background: 'linear-gradient(135deg, #3b82f6, #6366f1)',
    color: '#fff',
  },
  primaryButtonDanger: {
    background: 'linear-gradient(135deg, #f87171, #ef4444)',
  },
  primaryButtonDisabled: {
    opacity: 0.58,
    cursor: 'not-allowed',
  },
  deviceList: {
    marginTop: '18px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  deviceButton: {
    width: '100%',
    padding: '14px',
    backgroundColor: 'rgba(32,35,51,0.88)',
    borderRadius: '12px',
    border: '1px solid rgba(99,102,241,0.18)',
    cursor: 'pointer',
    textAlign: 'left',
    color: '#e5e7ff',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  telemetryContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '18px',
  },
  radar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: '18px',
    padding: '20px',
    borderRadius: '16px',
    background: 'radial-gradient(circle at 25% -10%, rgba(59,130,246,0.26), transparent 70%)',
    border: '1px solid rgba(59,130,246,0.18)',
    minHeight: '180px',
  },
  radarBar: {
    flex: 1,
    borderRadius: '12px 12px 4px 4px',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'flex-end',
    transition: 'height 0.25s ease, background 0.2s ease',
    minHeight: '65px',
  },
  radarLabel: {
    marginTop: '12px',
    textAlign: 'center',
    fontSize: '0.9rem',
    color: '#b4bad3',
  },
  radarValue: {
    padding: '8px 10px',
    fontWeight: 600,
    fontSize: '0.95rem',
  },
  gasText: {
    fontSize: '0.95rem',
    color: '#a7adc9',
    textAlign: 'center',
  },
  controlsContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '18px',
  },
  dpadGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '12px',
  },
  controlButton: {
    position: 'relative',
    height: '80px',
    borderRadius: '16px',
    backgroundColor: 'rgba(32,35,51,0.82)',
    border: '1px solid rgba(148,163,255,0.2)',
    color: '#e9ecff',
    fontSize: '1.45rem',
    fontWeight: 600,
    cursor: 'pointer',
    userSelect: 'none',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    transition: 'transform 0.08s ease, background 0.15s ease',
    touchAction: 'manipulation',
  },
  controlButtonActive: {
    transform: 'scale(0.96)',
    backgroundColor: 'rgba(99,102,241,0.34)',
    borderColor: 'rgba(99,102,241,0.75)',
  },
  controlButtonStop: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderColor: 'rgba(239,68,68,0.45)',
    color: '#fca5a5',
  },
  autoButton: {
    width: '100%',
    padding: '16px',
    borderRadius: '14px',
    border: '1px solid transparent',
    fontSize: '1rem',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background 0.2s ease, transform 0.1s ease',
  },
  footer: {
    marginTop: 'auto',
    fontSize: '0.78rem',
    color: '#7f85a3',
    textAlign: 'center',
  },
  noticeTray: {
    position: 'fixed',
    top: '16px',
    right: '16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    zIndex: 20,
  },
  notice: {
    background: 'rgba(59,130,246,0.15)',
    border: '1px solid rgba(99,102,241,0.4)',
    color: '#dbe3ff',
    borderRadius: '10px',
    padding: '10px 14px',
    fontSize: '0.85rem',
    minWidth: '220px',
    boxShadow: '0 10px 24px rgba(0,0,0,0.35)',
  },
  quickConnect: {
    marginTop: '16px',
    padding: '14px',
    borderRadius: '12px',
    border: '1px solid rgba(59,130,246,0.28)',
    background: 'rgba(37,44,78,0.65)',
    color: '#cbd5ff',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '12px',
  },
  historyList: {
    marginTop: '12px',
    borderTop: '1px solid rgba(148,163,255,0.18)',
    paddingTop: '12px',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
    fontSize: '0.82rem',
    color: '#aab2d6',
  },
};

const STORAGE_KEYS = {
  lastDevice: 'esp32:lastDevice',
  telemetry: 'esp32:telemetryHistory',
};

const DEFAULT_DIAG = {
  dist: 0,
  gas: 0,
  auto: false,
};

const COMMANDS = {
  forward: 'f',
  backward: 'b',
  left: 'l',
  right: 'r',
  stop: 's',
  toggleAuto: 'a',
};

const DISTANCE_CAP = 250;
const HISTORY_LIMIT = 40;

const normalizeOsMajor = (value) => {
  if (!value) {
    return 0;
  }
  const [major] = String(value).split('.');
  const parsed = Number.parseInt(major, 10);
  return Number.isNaN(parsed) ? 0 : parsed;
};

const loadStoredJson = (key, fallback) => {
  if (typeof window === 'undefined') {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    return fallback;
  }
};

const App = () => {
  const [status, setStatus] = useState('Ready to connect');
  const [notices, setNotices] = useState([]);
  const [isBusy, setIsBusy] = useState(false);
  const [devices, setDevices] = useState([]);
  const [showDeviceList, setShowDeviceList] = useState(false);
  const [connectedDevice, setConnectedDevice] = useState(null);
  const [diagData, setDiagData] = useState(() => ({ ...DEFAULT_DIAG }));
  const [telemetryHistory, setTelemetryHistory] = useState(() => loadStoredJson(STORAGE_KEYS.telemetry, []));
  const [deviceInfo, setDeviceInfo] = useState(null);
  const [permissionDialogShown, setPermissionDialogShown] = useState(false);
  const [lastKnownDevice, setLastKnownDevice] = useState(() => loadStoredJson(STORAGE_KEYS.lastDevice, null));

  const bluetoothAvailable = useMemo(() => isBluetoothAvailable(), []);

  const addressRef = useRef(null);
  const deviceRef = useRef(null);
  const subscriptionCleanupRef = useRef(null);
  const stopTimeoutRef = useRef(null);
  const activeCommandRef = useRef('');
  const reconnectAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef(null);
  const subscribeToTelemetryRef = useRef(null);

  const enqueueNotice = useCallback((message) => {
    const id = `${Date.now()}-${Math.random()}`;
    setNotices((prev) => [...prev, { id, message }]);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        setNotices((prev) => prev.filter((item) => item.id !== id));
      }, 3200);
    }
  }, []);

  const persistTelemetryHistory = useCallback((history) => {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEYS.telemetry, JSON.stringify(history));
    } catch (error) {
      /* ignore serialization failures */
    }
  }, []);

  const persistLastDevice = useCallback((device) => {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      if (device) {
        window.localStorage.setItem(STORAGE_KEYS.lastDevice, JSON.stringify(device));
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.lastDevice);
      }
    } catch (error) {
      /* ignore serialization failures */
    }
  }, []);

  const cleanupTelemetrySubscription = useCallback(async () => {
    const cleanup = subscriptionCleanupRef.current;
    subscriptionCleanupRef.current = null;
    if (cleanup) {
      try {
        await cleanup();
      } catch (error) {
        console.warn('Failed to remove Bluetooth listener', error);
      }
    }
  }, []);

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const cleanupConnection = useCallback(async (options = {}) => {
    clearReconnectTimer();
    reconnectAttemptsRef.current = 0;
    if (stopTimeoutRef.current) {
      clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
    activeCommandRef.current = '';
    await cleanupTelemetrySubscription();
    const currentAddress = addressRef.current;
    addressRef.current = null;
    if (bluetoothAvailable && currentAddress) {
      await disconnectBluetooth(currentAddress).catch(() => undefined);
    }
    if (!options?.preserveDeviceRef) {
      deviceRef.current = null;
    }
    if (!options?.preserveDeviceState) {
      setConnectedDevice(null);
    }
    setDiagData({ ...DEFAULT_DIAG });
    if (!options?.preserveDeviceList) {
      setShowDeviceList(false);
    }
  }, [bluetoothAvailable, cleanupTelemetrySubscription, clearReconnectTimer]);

  useEffect(() => {
    let cancelled = false;
    Device.getInfo()
      .then((info) => {
        if (!cancelled) {
          setDeviceInfo(info);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => () => {
    cleanupConnection({ preserveDeviceState: true, preserveDeviceRef: true });
  }, [cleanupConnection]);

  useEffect(() => {
    persistTelemetryHistory(telemetryHistory.slice(-HISTORY_LIMIT));
  }, [telemetryHistory, persistTelemetryHistory]);

  useEffect(() => {
    persistLastDevice(lastKnownDevice);
  }, [lastKnownDevice, persistLastDevice]);

  const checkAndRequestPermissions = useCallback(async () => {
    const info = deviceInfo || (await Device.getInfo());
    const platform = (info?.platform || '').toLowerCase();
    if (platform !== 'android') {
      return true;
    }

    const AndroidPermissions = Capacitor?.Plugins?.AndroidPermissions || globalThis?.AndroidPermissions;
    if (!AndroidPermissions) {
      return true;
    }

    const major = normalizeOsMajor(info?.osVersion);

    const checkPermission = async (name) => {
      try {
        const result = await AndroidPermissions.checkPermission({ name });
        return !!result?.hasPermission;
      } catch (error) {
        return false;
      }
    };

    const requestMany = async (names) => {
      try {
        setPermissionDialogShown(true);
        const payload = names.map((name) => ({ name }));
        const response =
          (await AndroidPermissions.requestPermissions(payload)) ||
          (await AndroidPermissions.requestPermissions({ permissions: names }));
        if (Array.isArray(response?.results)) {
          return response.results.every((entry) => entry?.granted === true);
        }
        return names.every((name) => {
          const grant =
            response?.[name] ??
            response?.permissions?.[name] ??
            response?.permissions?.find?.((entry) => entry?.permission === name)?.granted;
          if (typeof grant === 'boolean') {
            return grant;
          }
          if (typeof grant === 'string') {
            return grant.toLowerCase() === 'granted';
          }
          return false;
        });
      } catch (error) {
        return false;
      }
    };

    if (major >= 12) {
      const desired = ['android.permission.BLUETOOTH_SCAN', 'android.permission.BLUETOOTH_CONNECT'];
      const checks = await Promise.all(desired.map((name) => checkPermission(name)));
      if (checks.every(Boolean)) {
        return true;
      }
      return requestMany(desired);
    }

    const fineLocation = 'android.permission.ACCESS_FINE_LOCATION';
    if (await checkPermission(fineLocation)) {
      return true;
    }
    return requestMany([fineLocation]);
  }, [deviceInfo]);

  const handleIncomingTelemetry = useCallback((raw) => {
    raw
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .forEach((line) => {
        try {
          const parsed = JSON.parse(line);
          setDiagData((prev) => ({
            dist: Number.isFinite(parsed?.dist) ? parsed.dist : prev.dist,
            gas: Number.isFinite(parsed?.gas) ? parsed.gas : prev.gas,
            auto: typeof parsed?.auto === 'boolean' ? parsed.auto : prev.auto,
          }));
          setTelemetryHistory((prev) => {
            const next = [...prev, { ts: Date.now(), dist: parsed?.dist, gas: parsed?.gas, auto: parsed?.auto }];
            return next.slice(-HISTORY_LIMIT);
          });
        } catch (error) {
          console.warn('Invalid telemetry packet', line);
        }
      });
  }, []);

  const handleReconnect = useCallback(
    async (address) => {
      if (!address) {
        return;
      }
      clearReconnectTimer();
      reconnectAttemptsRef.current += 1;
      if (reconnectAttemptsRef.current > 3) {
        enqueueNotice('Connection lost. Tap Connect to retry.');
        setStatus('Connection lost. Tap Connect to retry.');
        await cleanupConnection({ preserveDeviceList: true, preserveDeviceRef: true });
        return;
      }
      const waitMs = 500 * Math.pow(2, reconnectAttemptsRef.current - 1);
      setStatus(`Connection dropped. Retrying (${reconnectAttemptsRef.current}/3)...`);
      enqueueNotice(`Attempting reconnect (${reconnectAttemptsRef.current}/3)`);
      reconnectTimerRef.current = setTimeout(async () => {
        try {
          await connectBluetooth(address);
          setStatus(`Reconnected to ${deviceRef.current?.name || address}.`);
          enqueueNotice('Reconnected successfully');
          reconnectAttemptsRef.current = 0;
          if (subscribeToTelemetryRef.current) {
            await subscribeToTelemetryRef.current(address);
          }
        } catch (error) {
          handleReconnect(address);
        }
      }, waitMs);
    },
    [cleanupConnection, clearReconnectTimer, enqueueNotice],
  );

  const subscribeToTelemetry = useCallback(
    async (address) => {
      if (!bluetoothAvailable) {
        return false;
      }
      await cleanupTelemetrySubscription();
      try {
        const cleanup = await subscribeToBluetooth({
          address,
          onData: handleIncomingTelemetry,
          onError: () => handleReconnect(address),
        });
        subscriptionCleanupRef.current = cleanup;
        return true;
      } catch (error) {
        console.error('Failed to subscribe to telemetry', error);
        setStatus(error?.message || 'Failed to subscribe for telemetry data.');
        enqueueNotice('Unable to subscribe to telemetry.');
        return false;
      }
    },
    [bluetoothAvailable, cleanupTelemetrySubscription, handleIncomingTelemetry, handleReconnect, enqueueNotice],
  );

  useEffect(() => {
    subscribeToTelemetryRef.current = subscribeToTelemetry;
  }, [subscribeToTelemetry]);

  const listDevices = useCallback(async () => {
    if (!bluetoothAvailable) {
      setStatus('Bluetooth Serial plugin not available on this platform.');
      return;
    }
    setIsBusy(true);
    setStatus('Preparing Bluetooth scan...');
    try {
      const permissionsGranted = await checkAndRequestPermissions();
      if (!permissionsGranted) {
        setStatus('Permissions required to scan for Bluetooth devices.');
        enqueueNotice('Grant permissions to continue.');
        return;
      }
      await ensureEnabled();
      const discovered = await listOrScanDevices();
      const sorted = discovered.sort((a, b) => {
        const aName = (a?.name || '').toLowerCase();
        const bName = (b?.name || '').toLowerCase();
        const aMatch = aName.includes('esp32_robot');
        const bMatch = bName.includes('esp32_robot');
        if (aMatch === bMatch) {
          return (a?.name || '').localeCompare(b?.name || '');
        }
        return aMatch ? -1 : 1;
      });
      setDevices(sorted);
      setShowDeviceList(true);
      if (!sorted.length) {
        setStatus('No paired devices found. Pair the ESP32 first.');
      } else {
        setStatus('Select ESP32_Robot to connect.');
      }
    } catch (error) {
      console.error('Device listing failed', error);
      setStatus(error?.message || 'Unable to list Bluetooth devices.');
      enqueueNotice('Failed to list Bluetooth devices.');
    } finally {
      setIsBusy(false);
    }
  }, [bluetoothAvailable, checkAndRequestPermissions, enqueueNotice]);

  const connectToDevice = useCallback(
    async (device) => {
      if (!device || !bluetoothAvailable) {
        setStatus('Bluetooth Serial plugin not available on this platform.');
        return;
      }
      const address = device.address || device.id;
      if (!address) {
        setStatus('Selected device has no Bluetooth address.');
        return;
      }
      setIsBusy(true);
      setStatus(`Connecting to ${device.name || 'device'}...`);
      try {
        await connectBluetooth(address);
        addressRef.current = address;
        deviceRef.current = device;
        setConnectedDevice(device);
        setShowDeviceList(false);
        reconnectAttemptsRef.current = 0;
        setStatus(`Connected to ${device.name || address}.`);
        setLastKnownDevice({ name: device.name || 'ESP32_Robot', address });
        await subscribeToTelemetry(address);
      } catch (error) {
        console.error('Connection failed', error);
        addressRef.current = null;
        setStatus(error?.message || 'Failed to connect to device.');
        enqueueNotice('Connection failed.');
      } finally {
        setIsBusy(false);
      }
    },
    [bluetoothAvailable, enqueueNotice, setLastKnownDevice, subscribeToTelemetry],
  );

  const sendCommand = useCallback(
    async (command) => {
      const address = addressRef.current;
      if (!bluetoothAvailable || !address || !command) {
        return;
      }
      try {
        await writeBluetooth({ address, value: command });
      } catch (error) {
        console.error('Command send failed', error);
        setStatus(error?.message || 'Failed to send command.');
        enqueueNotice('Command failed to send.');
      }
    },
    [bluetoothAvailable, enqueueNotice],
  );

  const handleDrivePress = useCallback(
    (command) => {
      if (!addressRef.current) {
        return;
      }
      activeCommandRef.current = command;
      sendCommand(command);
    },
    [sendCommand],
  );

  const handleDriveRelease = useCallback(() => {
    if (!addressRef.current) {
      return;
    }
    if (stopTimeoutRef.current) {
      clearTimeout(stopTimeoutRef.current);
    }
    stopTimeoutRef.current = setTimeout(() => {
      activeCommandRef.current = '';
      sendCommand(COMMANDS.stop);
    }, 20);
  }, [sendCommand]);

  const toggleAutonomous = useCallback(() => {
    if (!addressRef.current) {
      return;
    }
    sendCommand(COMMANDS.toggleAuto);
  }, [sendCommand]);

  const handleConnectToggle = useCallback(async () => {
    if (isBusy) {
      return;
    }
    if (!bluetoothAvailable) {
      setStatus('Bluetooth Serial plugin not available on this platform.');
      enqueueNotice('Bluetooth Serial plugin missing.');
      return;
    }
    if (connectedDevice) {
      setStatus('Disconnecting...');
      setIsBusy(true);
      await cleanupConnection({ preserveDeviceRef: true, preserveDeviceList: true });
      setIsBusy(false);
      setStatus('Disconnected');
      enqueueNotice('Disconnected');
      return;
    }
    await listDevices();
  }, [bluetoothAvailable, cleanupConnection, connectedDevice, enqueueNotice, isBusy, listDevices]);

  const handleQuickReconnect = useCallback(async () => {
    if (!lastKnownDevice?.address) {
      return;
    }
    await connectToDevice({ name: lastKnownDevice.name, address: lastKnownDevice.address });
  }, [connectToDevice, lastKnownDevice]);

  const distanceToHeight = (distance) => {
    const clamped = Math.max(0, Math.min(distance || 0, DISTANCE_CAP));
    const percent = Math.max(18, (clamped / DISTANCE_CAP) * 100);
    return `${percent}%`;
  };

  const distanceToColor = (distance) => {
    if ((distance || 0) < 20) {
      return 'linear-gradient(180deg, rgba(239,68,68,0.85), rgba(153,27,27,0.85))';
    }
    if ((distance || 0) < 50) {
      return 'linear-gradient(180deg, rgba(234,179,8,0.85), rgba(161,98,7,0.85))';
    }
    return 'linear-gradient(180deg, rgba(34,197,94,0.85), rgba(21,128,61,0.85))';
  };

  const renderDeviceList = () => {
    if (!showDeviceList || connectedDevice) {
      return null;
    }
    if (!devices.length) {
      return (
        <div style={{ ...styles.deviceList, color: '#9298b7', textAlign: 'center' }}>
          Pair your ESP32_Robot in Android Bluetooth settings, then refresh.
        </div>
      );
    }
    return (
      <div style={styles.deviceList}>
        {devices.map((device) => (
          <button
            key={device.address || device.id}
            style={styles.deviceButton}
            onClick={() => connectToDevice(device)}
            type="button"
          >
            <span>
              {device.name || 'Unnamed Device'}
              <div style={{ fontSize: '0.75rem', color: '#a1a7c7' }}>{device.address || device.id}</div>
            </span>
            <span style={{ fontSize: '0.75rem', color: '#a1a7c7' }}>Tap to connect</span>
          </button>
        ))}
      </div>
    );
  };

  const buildControlButton = (label, command, extraStyle = {}) => {
    if (!command) {
      return <div style={{ visibility: 'hidden' }} key={`placeholder-${label}`} />;
    }
    const isStop = command === COMMANDS.stop;
    const isActive = activeCommandRef.current === command && command !== COMMANDS.stop;
    return (
      <button
        key={`control-${command}`}
        type="button"
        style={{
          ...styles.controlButton,
          ...(isStop ? styles.controlButtonStop : {}),
          ...(isActive ? styles.controlButtonActive : {}),
          ...extraStyle,
        }}
        onPointerDown={(event) => {
          event.preventDefault();
          handleDrivePress(command);
        }}
        onPointerUp={(event) => {
          event.preventDefault();
          handleDriveRelease();
        }}
        onPointerLeave={(event) => {
          if (event.pressure === 0) {
            handleDriveRelease();
          }
        }}
        onTouchStart={(event) => {
          event.preventDefault();
          handleDrivePress(command);
        }}
        onTouchEnd={(event) => {
          event.preventDefault();
          handleDriveRelease();
        }}
        onTouchCancel={(event) => {
          event.preventDefault();
          handleDriveRelease();
        }}
      >
        {label}
      </button>
    );
  };

  const renderHistory = () => {
    if (!telemetryHistory.length) {
      return null;
    }
    const preview = [...telemetryHistory].slice(-5).reverse();
    return (
      <div style={styles.historyList}>
        {preview.map((entry) => (
          <div key={entry.ts}>
            {new Date(entry.ts).toLocaleTimeString()} · {Number.isFinite(entry.dist) ? `${Math.round(entry.dist)} cm` : 'dist ?'} ·
            gas {Number.isFinite(entry.gas) ? Math.round(entry.gas) : '?'} · {entry.auto ? 'AUTO' : 'MANUAL'}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div style={styles.app}>
      {notices.length > 0 && (
        <div style={styles.noticeTray}>
          {notices.map((notice) => (
            <div key={notice.id} style={styles.notice}>
              {notice.message}
            </div>
          ))}
        </div>
      )}

      <div style={styles.card}>
        <div style={styles.header}>
          <div style={styles.title}>ESP32 Robot Controller</div>
          <div style={styles.status}>{status}</div>
          {(deviceInfo?.platform || '').toLowerCase() === 'android' && (
            <div style={{ fontSize: '0.75rem', color: '#8b93b8' }}>
              Android {deviceInfo?.osVersion} • Ensure Nearby devices or Location permissions stay granted
            </div>
          )}
          {permissionDialogShown && (
            <div style={{ fontSize: '0.75rem', color: '#8b93b8' }}>
              If the Nearby devices or Location prompt is hidden, open Android Settings → Apps → Permissions.
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={handleConnectToggle}
          disabled={isBusy}
          style={{
            ...styles.primaryButton,
            ...(connectedDevice ? styles.primaryButtonDanger : {}),
            ...(isBusy ? styles.primaryButtonDisabled : {}),
          }}
        >
          {connectedDevice ? 'Disconnect' : 'Connect'}
        </button>
        {renderDeviceList()}
        {!connectedDevice && lastKnownDevice?.address && (
          <div style={styles.quickConnect}>
            <div>
              Last connected: {lastKnownDevice.name || 'ESP32_Robot'}
              <div style={{ fontSize: '0.75rem', color: '#94a3d3' }}>{lastKnownDevice.address}</div>
            </div>
            <button
              type="button"
              onClick={handleQuickReconnect}
              style={{
                padding: '8px 14px',
                borderRadius: '10px',
                border: '1px solid rgba(99,102,241,0.5)',
                background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
                color: '#fff',
                fontSize: '0.85rem',
                cursor: 'pointer',
              }}
            >
              Reconnect
            </button>
          </div>
        )}
      </div>

      {connectedDevice && (
        <>
          <div style={styles.card}>
            <div style={styles.header}>
              <div style={styles.title}>Diagnostics</div>
              <div style={{ color: '#8d95b8', fontSize: '0.85rem' }}>Real-time telemetry from ESP32_Robot</div>
            </div>
            <div style={styles.telemetryContainer}>
              <div style={styles.radar}>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  <div
                    style={{
                      ...styles.radarBar,
                      height: distanceToHeight(diagData.dist),
                      background: distanceToColor(diagData.dist),
                    }}
                  >
                    <span style={styles.radarValue}>{Math.round(diagData.dist)} cm</span>
                  </div>
                  <div style={styles.radarLabel}>DISTANCE</div>
                </div>
              </div>
              <div style={styles.gasText}>Gas Sensor: {diagData.gas}</div>
              {renderHistory()}
            </div>
          </div>

          <div style={styles.card}>
            <div style={styles.header}>
              <div style={styles.title}>Manual Control</div>
              <div style={{ color: '#8d95b8', fontSize: '0.85rem' }}>Hold to drive, release to stop</div>
            </div>
            <div style={styles.controlsContainer}>
              <div style={styles.dpadGrid}>
                {buildControlButton('', '', { visibility: 'hidden' })}
                {buildControlButton('▲', COMMANDS.forward)}
                {buildControlButton('', '', { visibility: 'hidden' })}
                {buildControlButton('◀', COMMANDS.left)}
                {buildControlButton('■', COMMANDS.stop)}
                {buildControlButton('▶', COMMANDS.right)}
                {buildControlButton('', '', { visibility: 'hidden' })}
                {buildControlButton('▼', COMMANDS.backward)}
                {buildControlButton('', '', { visibility: 'hidden' })}
              </div>
              <button
                type="button"
                onClick={toggleAutonomous}
                disabled={!connectedDevice}
                style={{
                  ...styles.autoButton,
                  backgroundColor: diagData.auto ? 'rgba(34,197,94,0.22)' : 'rgba(21,128,61,0.14)',
                  color: diagData.auto ? '#4ade80' : '#86efac',
                  borderColor: diagData.auto ? 'rgba(34,197,94,0.55)' : 'rgba(21,128,61,0.3)',
                }}
              >
                {diagData.auto ? 'AUTO ON' : 'AUTO OFF'}
              </button>
            </div>
          </div>
        </>
      )}

      <div style={styles.footer}>ESP32_Robot · Bluetooth Serial Controller · Capacitor 5</div>
    </div>
  );
};

export default App;
