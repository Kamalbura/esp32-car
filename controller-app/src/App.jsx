import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BluetoothSerial } from '@capacitor-community/bluetooth-serial';

const styles = {
  app: {
    fontFamily: 'Helvetica Neue, Arial, sans-serif',
    backgroundColor: '#0b0b0f',
    color: '#f4f4f8',
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    padding: '16px',
    boxSizing: 'border-box',
  },
  card: {
    width: '100%',
    maxWidth: '480px',
    backgroundColor: '#16161d',
    borderRadius: '14px',
    boxShadow: '0 12px 30px rgba(0, 0, 0, 0.35)',
    padding: '20px',
    marginBottom: '20px',
    boxSizing: 'border-box',
  },
  header: {
    fontSize: '1.6rem',
    fontWeight: 600,
    marginBottom: '8px',
    textAlign: 'center',
  },
  status: {
    fontSize: '0.9rem',
    color: '#7d8597',
    textAlign: 'center',
    marginBottom: '20px',
  },
  primaryButton: {
    width: '100%',
    padding: '14px',
    borderRadius: '10px',
    background: 'linear-gradient(135deg, #2575fc, #6a11cb)',
    border: 'none',
    color: '#fff',
    fontSize: '1rem',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'transform 0.2s ease, opacity 0.2s ease',
  },
  primaryButtonDisabled: {
    opacity: 0.55,
    cursor: 'not-allowed',
  },
  deviceList: {
    marginTop: '16px',
  },
  deviceButton: {
    width: '100%',
    padding: '12px',
    marginBottom: '10px',
    borderRadius: '10px',
    backgroundColor: '#20202a',
    border: '1px solid #2e2e3a',
    color: '#f8f8ff',
    fontSize: '0.95rem',
    textAlign: 'left',
    cursor: 'pointer',
  },
  radarContainer: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: '180px',
    padding: '20px',
    background: 'radial-gradient(circle at top, rgba(40, 120, 255, 0.25), transparent 65%)',
    borderRadius: '12px',
    border: '1px solid #2a2a35',
  },
  radarBar: {
    width: '30%',
    borderRadius: '8px 8px 2px 2px',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'flex-end',
    transition: 'height 0.3s ease, background-color 0.3s ease',
  },
  radarLabel: {
    marginTop: '12px',
    fontSize: '0.9rem',
    textAlign: 'center',
  },
  gasText: {
    marginTop: '12px',
    fontSize: '0.95rem',
    textAlign: 'center',
    color: '#9aa0b6',
  },
  controlsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '12px',
    marginTop: '16px',
  },
  controlButton: {
    height: '70px',
    borderRadius: '12px',
    backgroundColor: '#1f1f2b',
    border: '1px solid #2e2e3a',
    color: '#e0e6ff',
    fontSize: '1.1rem',
    fontWeight: 600,
    cursor: 'pointer',
    touchAction: 'manipulation',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    userSelect: 'none',
    transition: 'background-color 0.2s ease, transform 0.2s ease',
  },
  controlButtonActive: {
    backgroundColor: '#2f365f',
    transform: 'scale(0.97)',
  },
  autoButton: {
    width: '100%',
    padding: '14px',
    borderRadius: '10px',
    border: 'none',
    fontSize: '1rem',
    fontWeight: 600,
    cursor: 'pointer',
    marginTop: '12px',
    transition: 'background-color 0.2s ease, transform 0.2s ease',
  },
  telemetryCard: {
    textAlign: 'center',
    fontSize: '0.9rem',
    color: '#8f96ad',
  },
  footer: {
    marginTop: 'auto',
    fontSize: '0.8rem',
    color: '#5f657a',
  },
};

const defaultDiag = {
  dist: 0,
  gas: 0,
  auto: false,
};

const App = () => {
  const [isBusy, setIsBusy] = useState(false);
  const [status, setStatus] = useState('Disconnected');
  const [devices, setDevices] = useState([]);
  const [showDevicePicker, setShowDevicePicker] = useState(false);
  const [connectedDevice, setConnectedDevice] = useState(null);
  const [diagData, setDiagData] = useState(() => ({ ...defaultDiag }));
  const [activeCommand, setActiveCommand] = useState('');

  const notificationListenerRef = useRef(null);
  const connectedAddressRef = useRef(null);
  const lastCommandRef = useRef('');
  const commandDebounceRef = useRef(null);

  useEffect(() => {
    const handlePermissionUpdate = () => {
      setStatus('Bluetooth permissions updated. Ready to scan.');
    };

    const handlePermissionDenied = () => {
      setStatus('Bluetooth permissions denied. Enable Nearby devices permission in system settings.');
    };

    window.addEventListener('capacitorBluetoothPermissionsUpdated', handlePermissionUpdate);
    window.addEventListener('capacitorBluetoothPermissionsDenied', handlePermissionDenied);

    return () => {
      window.removeEventListener('capacitorBluetoothPermissionsUpdated', handlePermissionUpdate);
      window.removeEventListener('capacitorBluetoothPermissionsDenied', handlePermissionDenied);
      cleanupConnection();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cleanupConnection = async () => {
    const address = connectedAddressRef.current;
    if (!address) {
      return;
    }

    try {
      if (commandDebounceRef.current) {
        clearTimeout(commandDebounceRef.current);
        commandDebounceRef.current = null;
      }

      if (notificationListenerRef.current) {
        try {
          await notificationListenerRef.current.remove();
        } catch (listenerError) {
          console.warn('Listener removal failed:', listenerError);
        }
        notificationListenerRef.current = null;
      }

      await BluetoothSerial.disableNotifications({ address }).catch(() => undefined);
      await BluetoothSerial.disconnect({ address }).catch(() => undefined);
    } finally {
      connectedAddressRef.current = null;
      setConnectedDevice(null);
      setDevices([]);
      setShowDevicePicker(false);
      setDiagData({ ...defaultDiag });
      setStatus('Disconnected');
      setActiveCommand('');
      lastCommandRef.current = '';
    }
  };

  const ensureBluetoothEnabled = async () => {
    try {
      const { enabled } = await BluetoothSerial.isEnabled();
      if (enabled) {
        return true;
      }
    } catch (err) {
      // isEnabled may throw if unsupported
      console.warn('BluetoothSerial.isEnabled failed', err);
    }
    try {
      const { enabled } = await BluetoothSerial.enable();
      return enabled;
    } catch (err) {
      console.error('BluetoothSerial.enable failed', err);
      const reason = err?.message || 'Bluetooth permission denied or unavailable';
      setStatus(reason);
      return false;
    }
  };

  const listDevices = async () => {
    setIsBusy(true);
    setStatus('Scanning for paired devices...');
    try {
      const enabled = await ensureBluetoothEnabled();
      if (!enabled) {
        setIsBusy(false);
        return;
      }

      try {
        const response = await BluetoothSerial.list();
        const discovered = response?.devices || response || [];
        setDevices(discovered);
        setStatus(discovered.length ? 'Select a device to connect' : 'No paired devices found');
      } catch (listError) {
        const response = await BluetoothSerial.scan();
        const discovered = response?.devices || response || [];
        setDevices(discovered);
        setStatus(discovered.length ? 'Select a device to connect' : 'No devices discovered');
      }
      setShowDevicePicker(true);
    } catch (err) {
      setStatus(`Scan failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsBusy(false);
    }
  };

  const connectToDevice = async (device) => {
    if (!device) {
      return;
    }

    const address = device.address || device.id;
    if (!address) {
      setStatus('Selected device has no address');
      return;
    }

    setIsBusy(true);
    setStatus(`Connecting to ${device.name || address}...`);
    try {
      await BluetoothSerial.connect({ address });
      connectedAddressRef.current = address;
      setConnectedDevice(device);
      setShowDevicePicker(false);
      setStatus(`Connected to ${device.name || address}`);

      await subscribeToTelemetry(address);
      setDiagData((current) => ({ ...current, auto: false }));
    } catch (err) {
      setStatus(`Connection failed: ${err?.message || 'Unknown error'}`);
      connectedAddressRef.current = null;
    } finally {
      setIsBusy(false);
    }
  };

  const subscribeToTelemetry = async (address) => {
    if (!address) {
      return;
    }

    try {
      const { eventName } = await BluetoothSerial.enableNotifications({ address, delimiter: '\n' });
      if (notificationListenerRef.current) {
        try {
          await notificationListenerRef.current.remove();
        } catch (listenerError) {
          console.warn('Removing previous listener failed:', listenerError);
        }
        notificationListenerRef.current = null;
      }

      const listener = await BluetoothSerial.addListener(eventName, (payload) => {
        const raw = payload?.data?.value || payload?.data || payload?.value || '';
        if (!raw || typeof raw !== 'string') {
          return;
        }
        raw
          .split('\n')
          .map((segment) => segment.trim())
          .filter(Boolean)
          .forEach((segment) => {
            try {
              const parsed = JSON.parse(segment);
              setDiagData((current) => ({
                dist: Number(parsed.dist) || 0,
                gas: Number(parsed.gas) || 0,
                auto: Boolean(parsed.auto),
              }));
            } catch (parseError) {
              console.warn('Invalid telemetry packet:', segment);
            }
          });
      });
      notificationListenerRef.current = listener;
    } catch (err) {
      setStatus(`Subscribe failed: ${err?.message || 'Unknown error'}`);
    }
  };

  const disconnect = async () => {
    if (!connectedAddressRef.current) {
      return;
    }
    setIsBusy(true);
    setStatus('Disconnecting...');
    await cleanupConnection();
    setIsBusy(false);
  };

  const sendCommand = async (command) => {
    if (!connectedAddressRef.current || !command) {
      return;
    }

    if (commandDebounceRef.current) {
      clearTimeout(commandDebounceRef.current);
      commandDebounceRef.current = null;
    }

    lastCommandRef.current = command;
    setActiveCommand(command === 's' ? '' : command);

    try {
      await BluetoothSerial.write({ address: connectedAddressRef.current, value: command });
    } catch (err) {
      setStatus(`Command failed: ${err?.message || 'Unknown error'}`);
    }
  };

  const sendStopWithDelay = (delay = 20) => {
    if (!connectedAddressRef.current) {
      return;
    }
    if (lastCommandRef.current === 's') {
      return;
    }
    if (commandDebounceRef.current) {
      clearTimeout(commandDebounceRef.current);
    }
    commandDebounceRef.current = setTimeout(() => {
      sendCommand('s');
    }, delay);
  };

  const handlePress = (command) => {
    if (!connectedAddressRef.current || !command) {
      return;
    }
    sendCommand(command);
  };

  const handleRelease = () => {
    sendStopWithDelay();
  };

  const dPadButton = (label, command, extraStyle = {}) => {
    const isActive = activeCommand === command && command !== 's';
    return (
      <button
        key={label || command || Math.random()}
        style={{
          ...styles.controlButton,
          ...(isActive ? styles.controlButtonActive : {}),
          ...extraStyle,
        }}
        onMouseDown={() => handlePress(command)}
        onMouseUp={handleRelease}
        onMouseLeave={handleRelease}
        onTouchStart={(event) => {
          event.preventDefault();
          handlePress(command);
        }}
        onTouchEnd={(event) => {
          event.preventDefault();
          handleRelease();
        }}
        onTouchCancel={(event) => {
          event.preventDefault();
          handleRelease();
        }}
        onContextMenu={(event) => event.preventDefault()}
      >
        {label}
      </button>
    );
  };

  const distanceBars = useMemo(() => [
    { label: 'Distance', value: diagData.dist },
  ], [diagData.dist]);

  const getDistanceColor = (value) => {
    if (value < 20) {
      return '#ff5c5c';
    }
    if (value < 50) {
      return '#f6c343';
    }
    return '#3bd671';
  };

  const radarBars = distanceBars.map((bar) => {
    const height = Math.max(6, Math.min(bar.value * 1.8, 160));
    return (
      <div key={bar.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div
          style={{
            ...styles.radarBar,
            width: '60%',
            height: `${height}px`,
            backgroundColor: getDistanceColor(bar.value),
          }}
        >
          <span style={{ fontSize: '0.95rem', padding: '6px' }}>{Math.round(bar.value)}cm</span>
        </div>
        <div style={styles.radarLabel}>{bar.label}</div>
      </div>
    );
  });

  const autoButtonStyle = diagData.auto
    ? { ...styles.autoButton, backgroundColor: '#2ecc71', color: '#0b2e1f' }
    : { ...styles.autoButton, backgroundColor: '#1c3b2e', color: '#8de4a3' };

  return (
    <div style={styles.app}>
      <div style={styles.card}>
        <div style={styles.header}>ESP32 Robot Controller</div>
        <div style={styles.status}>{status}</div>
        <button
          style={{
            ...styles.primaryButton,
            ...(isBusy ? styles.primaryButtonDisabled : {}),
            ...(connectedDevice ? { background: 'linear-gradient(135deg, #ff416c, #ff4b2b)' } : {}),
          }}
          disabled={isBusy}
          onClick={() => {
            if (connectedDevice) {
              disconnect();
            } else {
              listDevices();
            }
          }}
        >
          {connectedDevice ? 'Disconnect' : 'Connect'}
        </button>

        {showDevicePicker && !connectedDevice && (
          <div style={styles.deviceList}>
            {devices.map((device) => (
              <button
                key={device.address || device.id}
                style={styles.deviceButton}
                onClick={() => connectToDevice(device)}
              >
                <strong>{device.name || 'Unnamed Device'}</strong>
                <div style={{ fontSize: '0.8rem', color: '#6f738a' }}>{device.address || device.id}</div>
              </button>
            ))}
            {!devices.length && (
              <div style={{ color: '#676d85', textAlign: 'center', marginTop: '10px' }}>
                No devices available. Pair ESP32_Robot in system settings first.
              </div>
            )}
          </div>
        )}
      </div>

      <div style={{ ...styles.card, ...styles.telemetryCard }}>
        <div style={{ fontSize: '1.1rem', marginBottom: '12px' }}>Radar Diagnostics</div>
        <div style={styles.radarContainer}>{radarBars}</div>
        <div style={styles.gasText}>Gas Sensor: {diagData.gas}</div>
      </div>

      <div style={styles.card}>
        <div style={{ fontSize: '1.1rem', marginBottom: '12px', textAlign: 'center' }}>Manual Drive</div>
        <div style={styles.controlsGrid}>
          {dPadButton(' ', '', { visibility: 'hidden' })}
          {dPadButton('▲', 'f')}
          {dPadButton(' ', '', { visibility: 'hidden' })}
          {dPadButton('◀', 'l')}
          {dPadButton('■', 's', { backgroundColor: '#361f2f' })}
          {dPadButton('▶', 'r')}
          {dPadButton(' ', '', { visibility: 'hidden' })}
          {dPadButton('▼', 'b')}
          {dPadButton(' ', '', { visibility: 'hidden' })}
        </div>
        <button
          style={autoButtonStyle}
          onClick={() => sendCommand('a')}
          disabled={!connectedDevice}
        >
          {diagData.auto ? 'AUTO MODE: ON' : 'AUTO MODE: OFF'}
        </button>
      </div>

      <div style={styles.footer}>Device target: ESP32_Robot • Bluetooth Serial link</div>
    </div>
  );
};

export default App;
