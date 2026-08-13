# ESP32 Sensor Robot

An ESP32-based mobile robot built in four stages, from a serial-tethered chassis to a
Wi-Fi robot with a web dashboard and an Android companion app. Each stage lives in its
own directory so the progression stays readable — later versions are not simply
refactors of earlier ones, they add whole subsystems.

## Version history

| Directory | Control method | What it adds |
|---|---|---|
| `car-initial/` | UART from a Raspberry Pi | L298N differential drive, movement primitives |
| `v2-all-sens/` | UART from a Raspberry Pi | Ultrasonic ranging, gas sensor, OLED, servo, buzzer, LED |
| `v3/` | Wi-Fi, embedded web dashboard | HTTP server, live telemetry, autonomous obstacle mode |
| `controller-app/` | Bluetooth Serial from Android | Capacitor + React control app, paired firmware |

`legacy/` holds earlier notes and scratch files kept for reference.

---

## Hardware

| Component | Interface | Pins |
|---|---|---|
| L298N motor driver | Digital | IN1 `25`, IN2 `26`, IN3 `27`, IN4 `14` |
| HC-SR04 ultrasonic | Digital | TRIG `32`, ECHO `33` |
| SSD1306 OLED (128×64) | I²C | SDA `21`, SCL `22` |
| Servo (sensor mount) | PWM | `23` |
| MQ-2 gas sensor | Analog | `35` |
| Buzzer | Digital | `13` |
| Status LED | Digital | `12` |
| Raspberry Pi link (v1–v2) | UART2 | RX `16`, TX `17` @ 115200 |

Note on pin `13`: the LED originally shared it with the buzzer. It was moved to `12`
because driving both from one pin made the buzzer tone unreliable.

---

## The four stages

### `car-initial/` — serial-controlled drive

The minimum viable robot. An ESP32 acts as a motor slave, taking single-character
commands over either USB serial or UART2 from a Raspberry Pi, and driving two motors
through an L298N in differential (tank) configuration. Movement is direction-only —
no speed control yet.

### `v2-all-sens/` — sensors and local feedback

Adds the full sensor suite and on-device display. The robot now reports distance and
gas readings on the OLED, sweeps a servo-mounted ultrasonic sensor, and signals
obstacle conditions with the buzzer and LED. Control is still Raspberry Pi over UART,
so the ESP32 remains a peripheral rather than the decision-maker.

### `v3/` — Wi-Fi and a web dashboard

The ESP32 becomes standalone. It runs a `WebServer` on port 80 serving a dashboard
stored in `PROGMEM`, pushes telemetry every 250 ms, and adds an autonomous mode that
drives on its own using ultrasonic obstacle detection. Manual and autonomous states
are tracked separately so the robot returns to the last manual direction when you
take back control.

`v2.5.ino` is the intermediate step — Wi-Fi added, dashboard not yet finished.

**Before flashing**, set your network in `v3/v3.ino`:

```cpp
const char* WIFI_SSID     = "your-network";
const char* WIFI_PASSWORD = "your-password";
```

### `controller-app/` — Android companion app

A Capacitor application wrapping a React + Vite front end, talking to the robot over
Bluetooth Serial rather than Wi-Fi. `src/lib/bluetooth.js` wraps the plugin with
capability probing and an enable-request flow, so it degrades gracefully when
Bluetooth is unavailable or permission is refused. `code.ino` is the matching firmware.

Build:

```bash
cd controller-app
npm install
npm run build
npx cap sync android
npx cap open android
```

---

## Flashing the firmware

Arduino IDE with the ESP32 board package. Libraries required:

- `Adafruit GFX`
- `Adafruit SSD1306`
- `ESP32Servo`

Select an ESP32 dev board, open the `.ino` for the stage you want, and upload.

---

## Repository housekeeping

`controller-app/node_modules/` and `controller-app/dist/` are currently committed and
account for most of the repository size. They should be removed and gitignored —
`npm install` and `npm run build` regenerate both.
