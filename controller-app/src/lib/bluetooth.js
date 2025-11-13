import { Capacitor } from '@capacitor/core';

const resolvePlugin = () => Capacitor?.Plugins?.BluetoothSerial || globalThis?.BluetoothSerial || null;

export const isBluetoothAvailable = () => {
  try {
    return Capacitor.isPluginAvailable('BluetoothSerial');
  } catch (error) {
    return !!resolvePlugin();
  }
};

export const getBluetooth = () => {
  const plugin = resolvePlugin();
  if (!plugin) {
    throw new Error('Bluetooth Serial plugin not available.');
  }
  return plugin;
};

export const ensureEnabled = async () => {
  const plugin = getBluetooth();
  try {
    if (typeof plugin.isEnabled === 'function') {
      const { enabled } = await plugin.isEnabled();
      if (enabled) {
        return true;
      }
    }
  } catch (error) {
    /* ignore probe failures */
  }

  try {
    if (typeof plugin.requestEnable === 'function') {
      await plugin.requestEnable();
      return true;
    }
    if (typeof plugin.enable === 'function') {
      const { enabled } = await plugin.enable();
      return !!enabled;
    }
  } catch (error) {
    throw new Error(error?.message || 'Bluetooth enable denied or unavailable.');
  }

  return true;
};

export const listOrScanDevices = async () => {
  const plugin = getBluetooth();
  let response = null;
  if (typeof plugin.list === 'function') {
    response = await plugin.list();
  } else if (typeof plugin.scan === 'function') {
    response = await plugin.scan();
  }

  const result = Array.isArray(response) ? response : response?.devices;
  return Array.isArray(result) ? result : [];
};

export const connect = async (address) => {
  if (!address) {
    throw new Error('Device address is required for Bluetooth connection.');
  }
  const plugin = getBluetooth();
  if (typeof plugin.connect !== 'function') {
    throw new Error('Bluetooth connect method is unavailable.');
  }
  await plugin.connect({ address });
};

export const disconnect = async (address) => {
  if (!address) {
    return;
  }
  const plugin = resolvePlugin();
  try {
    await plugin?.disableNotifications?.({ address });
  } catch (error) {
    /* ignore */
  }
  try {
    await plugin?.disconnect?.({ address });
  } catch (error) {
    /* ignore */
  }
};

export const write = async ({ address, value }) => {
  if (!address) {
    throw new Error('No active Bluetooth address.');
  }
  if (!value) {
    return;
  }
  const plugin = getBluetooth();
  if (typeof plugin.write === 'function') {
    await plugin.write({ address, value });
    return;
  }
  if (typeof plugin.writeString === 'function') {
    await plugin.writeString({ address, value });
    return;
  }
  throw new Error('Bluetooth write method is unavailable.');
};

export const subscribe = async ({ address, delimiter = '\n', onData, onError }) => {
  if (!address) {
    throw new Error('Cannot subscribe without a Bluetooth address.');
  }
  const plugin = getBluetooth();

  if (typeof plugin.readUntil === 'function') {
    let cancelled = false;
    const loop = async () => {
      while (!cancelled) {
        try {
          const data = await plugin.readUntil({ address, delimiter });
          if (typeof data === 'string') {
            onData?.(data);
          }
        } catch (error) {
          if (!cancelled) {
            onError?.(error);
          }
          break;
        }
        await Promise.resolve();
      }
    };
    loop();
    return async () => {
      cancelled = true;
    };
  }

  if (typeof plugin.enableNotifications === 'function' && typeof plugin.addListener === 'function') {
    const { eventName } = await plugin.enableNotifications({ address, delimiter });
    const listener = await plugin.addListener(eventName, (event) => {
      const payload = event?.value ?? event?.data?.value ?? event?.data ?? '';
      if (typeof payload === 'string') {
        onData?.(payload);
      }
    });
    return async () => {
      try {
        await listener?.remove?.();
      } catch (error) {
        /* ignore */
      }
      try {
        await plugin.disableNotifications?.({ address });
      } catch (error) {
        /* ignore */
      }
    };
  }

  throw new Error('Telemetry streaming is not supported by this Bluetooth plugin build.');
};
