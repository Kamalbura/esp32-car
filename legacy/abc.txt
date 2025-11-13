import React, { useState, useEffect, useRef } from 'react';
// import { BluetoothSerial, type BleDevice } from '@capacitor-community/bluetooth-serial';

// --- STYLES (All in one file for simplicity) ---
const styles = {
  app: {
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    textAlign: 'center',
    background: '#1a1a1a',
    color: '#eee',
    width: '100vw',
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    padding: '20px',
    boxSizing: 'border-box',
    userSelect: 'none',
    overflowX: 'hidden',
  },
  header: {
    width: '100%',
    maxWidth: '500px',
  },
  connectButton: {
    fontSize: '16px',
    padding: '12px 20px',
    borderRadius: '8px',
    border: 'none',
    width: '100%',
    backgroundColor: '#007bff',
    color: 'white',
    cursor: 'pointer',
  },
  status: {
    fontSize: '14px',
    color: '#61dafb',
    margin: '10px 0',
  },
  deviceList: {
    listStyle: 'none',
    padding: '0',
    width: '100%',
    background: '#333',
    borderRadius: '8px',
    margin: '10px 0',
  },
  deviceItem: {
    padding: '15px',
    borderBottom: '1px solid #444',
    cursor: 'pointer',
  },
  dashboard: {
    width: '100%',
    maxWidth: '500px',
    background: '#282c34',
    borderRadius: '12px',
    padding: '20px',
    boxSizing: 'border-box',
    margin: '20px 0',
  },
  radarContainer: {
    display: 'flex',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    height: '150px',
    padding: '10px',
    border: '1px solid #444',
    borderRadius: '8px',
  },
  radarBar: {
    width: '30%',
    backgroundColor: '#4CAF50',
    transition: 'height 0.2s ease, background-color 0.2s ease',
    display: 'flex',
    alignItems: 'flex-end',
    justifyContent: 'center',
    color: '#fff',
    fontSize: '12px',
    paddingBottom: '5px',
  },
  gasText: {
    fontSize: '1.2em',
    color: '#ffc107',
    marginTop: '15px',
  },
  controls: {
    width: '100%',
    maxWidth: '500px',
    display: 'grid',
    gridTemplateColumns: '1fr 1fr 1fr',
    gridTemplateRows: 'repeat(3, 100px)',
    gap: '15px',
    margin: '20px 0',
  },
  controlButton: {
    fontSize: '40px',
    border: 'none',
    borderRadius: '20px',
    color: 'white',
    backgroundColor: '#555',
    cursor: 'pointer',
  },
  forward: { gridColumn: '2 / 3', gridRow: '1 / 2', backgroundColor: '#008CBA' },
  left: { gridColumn: '1 / 2', gridRow: '2 / 3' },
  right: { gridColumn: '3 / 4', gridRow: '2 / 3' },
  back: { gridColumn: '2 / 3', gridRow: '2 / 3', backgroundColor: '#008CBA' },
  auto: {
    gridColumn: '1 / -1',
    gridRow: '3 / 4',
    fontSize: '24px',
    backgroundColor: '#4CAF50',
  },
  autoOn: {
    backgroundColor: '#8bc34a', // Lighter green
  },
};

// --- Mock BluetoothSerial for Web Preview ---
// The real '@capacitor-community/bluetooth-serial' plugin only works inside a native Capacitor app (APK).
// This mock object is here to prevent the web preview from crashing.
// The actual plugin will be used when you build the app.
const BluetoothSerial = {
  requestEnable: async () => console.log('Mock: requestEnable'),
  list: async () => {
    console.log('Mock: list');
    // Return a fake device for testing the UI
    return [{ name: 'ESP32_Robot (Mock)', address: '00:11:22:33:44:55' }];
  },
  connect: async ({ address }) => {
    console.log('Mock: connect to', address);
    // Simulate a successful connection for the UI
    return Promise.resolve();
  },
  disconnect: async () => {
    console.log('Mock: disconnect');
    // Simulate a successful disconnection
    return Promise.resolve();
  },
  write: async ({ data }) => console.log('Mock: write', data),
  subscribe: ({ delimiter }) => {
    console.log('Mock: subscribe with delimiter', delimiter);
    // Return a dummy object that matches the 'subscribe' method's return type
    const subscription = {
      subscribe: (onData, onError) => {
        console.log('Mock: subscription started');
        
        // Simulate receiving data from the robot
        const intervalId = setInterval(() => {
          const mockData = {
            dist_l: Math.floor(Math.random() * 100) + 10,
            dist_c: Math.floor(Math.random() * 100) + 10,
            dist_r: Math.floor(Math.random() * 100) + 10,
            gas: Math.floor(Math.random() * 100) + 350,
            auto: Math.random() < 0.5,
          };
          onData(JSON.stringify(mockData));
        }, 1000);

        // Return an object with an 'unsubscribe' method
        return {
          unsubscribe: () => {
            console.log('Mock: unsubscribe');
            clearInterval(intervalId);
          },
        };
      },
    };
    return subscription;
  },
};
// --- End of Mock Object ---


// --- React App Component ---
function App() {
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [deviceList, setDeviceList] = useState([]);
  const [diagData, setDiagData] = useState(null); // This will hold the JSON from the robot
  const [error, setError] = useState('');
  
  // Ref to hold the subscription
  const subscription = useRef(null);

  // --- 1. BLUETOOTH LOGIC ---

  const listDevices = async () => {
    try {
      setError('');
      setIsConnecting(true);
      // Request permission (Android 12+)
      await BluetoothSerial.requestEnable();
      
      const devices = await BluetoothSerial.list();
      setDeviceList(devices);
      setIsConnecting(false);
    } catch (e) {
      setError('Error listing devices: ' + e.message);
      setIsConnecting(false);
    }
  };

  const connectToDevice = async (address) => {
    try {
      setError('');
      setIsConnecting(true);
      setDeviceList([]); // Hide list
      
      await BluetoothSerial.connect({ address });
      
      setIsConnected(true);
      setIsConnecting(false);
      
      // We are connected! Now, subscribe to the data stream.
      // We listen for the newline character ('\n') which the ESP32 sends
      subscription.current = BluetoothSerial.subscribe({ delimiter: '\n' }).subscribe(
        (data) => {
          // We have a complete JSON string
          try {
            const jsonData = JSON.parse(data);
            setDiagData(jsonData); // Update the state
          } catch (e) {
            console.error('Bad JSON from robot:', data);
          }
        },
        (e) => {
          // Handle subscription error
          setError('Connection lost: ' + e.message);
          disconnect();
        }
      );
      
    } catch (e) {
      setError('Error connecting: ' + e.message);
      setIsConnecting(false);
    }
  };

  const disconnect = async () => {
    try {
      if (subscription.current) {
        subscription.current.unsubscribe(); // Stop listening
        subscription.current = null;
      }
      await BluetoothSerial.disconnect();
    } catch (e) {
      // Ignore disconnect errors
    } finally {
      setIsConnected(false);
      setDiagData(null);
    }
  };

  const sendCommand = async (command) => {
    if (!isConnected) return;
    try {
      await BluetoothSerial.write({ data: command });
    } catch (e) {
      setError('Write error: ' + e.message);
    }
  };

  // --- 2. RENDER HELPER FUNCTIONS ---

  const getBarHeight = (dist) => {
    if (dist >= 100) return '100%';
    if (dist <= 0) return '10%'; // Min height
    return `${dist}%`;
  };

  const getBarColor = (dist) => {
    if (dist < 20) return '#d32f2f'; // Red (Danger)
    if (dist < 50) return '#ffc107'; // Yellow (Caution)
    return '#4CAF50'; // Green (Safe)
  };

  // --- 3. THE MAIN RENDER ---

  return (
    <div style={styles.app}>
      
      {/* --- HEADER & CONNECTION --- */}
      <div style={styles.header}>
        <h2>ESP32 Robot Controller</h2>
        
        {!isConnected ? (
          <button 
            style={styles.connectButton} 
            onClick={deviceList.length > 0 ? disconnect : listDevices}
            disabled={isConnecting}
          >
            {isConnecting ? 'Searching...' : (deviceList.length > 0 ? 'Cancel' : 'Connect to Robot')}
          </button>
        ) : (
          <button style={{...styles.connectButton, backgroundColor: '#d32f2f'}} onClick={disconnect}>
            Disconnect
          </button>
        )}

        {error && <div style={{...styles.status, color: '#f44336'}}>{error}</div>}
        {isConnecting && !error && <div style={styles.status}>Please pair "ESP32_Robot" in your phone's Bluetooth settings first.</div>}
        
        {/* --- DEVICE LIST --- */}
        <ul style={styles.deviceList}>
          {deviceList.map((device) => (
            <li 
              key={device.address} 
              style={styles.deviceItem}
              onClick={() => connectToDevice(device.address)}
            >
              {device.name || 'Unnamed Device'} ({device.address})
            </li>
          ))}
        </ul>
      </div>

      {/* --- DASHBOARD (Only show if connected) --- */}
      {isConnected && diagData && (
        <div style={styles.dashboard}>
          <h3>Live Diagnosis</h3>
          <div style={styles.radarContainer}>
            <div style={{...styles.radarBar, 
                        height: getBarHeight(diagData.dist_l), 
                        backgroundColor: getBarColor(diagData.dist_l)}}
            >
              L: {diagData.dist_l}
            </div>
            <div style={{...styles.radarBar, 
                        height: getBarHeight(diagData.dist_c), 
                        backgroundColor: getBarColor(diagData.dist_c)}}
            >
              C: {diagData.dist_c}
            </div>
            <div style={{...styles.radarBar, 
                        height: getBarHeight(diagData.dist_r), 
                        backgroundColor: getBarColor(diagData.dist_r)}}
            >
              R: {diagData.dist_r}
            </div>
          </div>
          <div style={styles.gasText}>
            Gas Sensor: {diagData.gas}
          </div>
        </div>
      )}

      {/* --- CONTROLS (Only show if connected) --- */}
      {isConnected && (
        <div style={styles.controls}>
          <button
            style={{ ...styles.controlButton, ...styles.forward }}
            onTouchStart={() => sendCommand('f')}
            onTouchEnd={() => sendCommand('s')}
          >▲</button>
          <button
            style={{ ...styles.controlButton, ...styles.left }}
            onTouchStart={() => sendCommand('l')}
            onTouchEnd={() => sendCommand('s')}
          >◄</button>
          <button
            style={{ ...styles.controlButton, ...styles.back }}
            onTouchStart={() => sendCommand('b')}
            onTouchEnd={() => sendCommand('s')}
          >▼</button>
          <button
            style={{ ...styles.controlButton, ...styles.right }}
            onTouchStart={() => sendCommand('r')}
            onTouchEnd={() => sendCommand('s')}
          >►</button>
          <button
            style={diagData?.auto 
              ? { ...styles.controlButton, ...styles.auto, ...styles.autoOn } 
              : { ...styles.controlButton, ...styles.auto }}
            onClick={() => sendCommand('a')}
          >
            {diagData?.auto ? 'AUTO ON' : 'AUTO OFF'}
          </button>
        </div>
      )}
    </div>
  );
}

export default App;