// Wi-Fi based smart robot control with embedded web dashboard
#include <WiFi.h>
#include <WebServer.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <ESP32Servo.h>

// --------------------------- Hardware Mapping ---------------------------
constexpr uint8_t IN1 = 25;   // Motor driver (L298N)
constexpr uint8_t IN2 = 26;
constexpr uint8_t IN3 = 27;
constexpr uint8_t IN4 = 14;

constexpr uint8_t TRIG_PIN = 32;  // Ultrasonic sensor (HC-SR04)
constexpr uint8_t ECHO_PIN = 33;

constexpr uint8_t SERVO_PIN = 23; // Sensor servo (kept centred)

constexpr uint8_t BUZZER_PIN = 13;
constexpr uint8_t LED_PIN = 12;

constexpr uint8_t MQ2_PIN = 35;   // Gas sensor input

constexpr uint8_t SCREEN_WIDTH = 128; // OLED
constexpr uint8_t SCREEN_HEIGHT = 64;
constexpr int OLED_RESET = -1;

constexpr int SERVO_CENTER_ANGLE = 90;

constexpr unsigned long TELEMETRY_INTERVAL_MS = 250;
constexpr unsigned long OLED_UPDATE_INTERVAL_MS = 250;

// --------------------------- Network Settings ---------------------------
// Fill these in with your Wi-Fi credentials before flashing
const char* WIFI_SSID = "abc";
const char* WIFI_PASSWORD = "12345678";

WebServer server(80);

Servo sensorServo;
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, OLED_RESET);

unsigned long lastTelemetrySend = 0;
unsigned long lastOledUpdate = 0;

int distanceCm = 999;
int gasValue = 0;

bool autonomousMode = false;
bool obstacleAlertActive = false;

const char* currentMotion = "Stopped";
const char* lastManualDirection = "Stopped";

// --------------------------- HTML Dashboard -----------------------------
static constexpr const char INDEX_HTML[] PROGMEM = R"HTML(
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ESP32 Robot Controller</title>
  <style>
    :root {
      color-scheme: dark;
      font-family: "Segoe UI", system-ui, sans-serif;
      background: #07090f;
      color: #f5f7ff;
    }
    body {
      margin: 0;
      display: flex;
      min-height: 100vh;
      align-items: center;
      justify-content: center;
    }
    .card {
      width: min(440px, 94vw);
      padding: 26px;
      border-radius: 18px;
      background: linear-gradient(160deg, rgba(22,26,38,0.96), rgba(12,15,28,0.94));
      box-shadow: 0 24px 65px rgba(0,0,0,0.4);
      border: 1px solid rgba(90,104,160,0.18);
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    h1 { margin: 0; font-size: 1.6rem; letter-spacing: 0.06em; }
    .status { color: #97a2cc; min-height: 1.2rem; font-size: 0.95rem; }
    button {
      border: none;
      border-radius: 12px;
      padding: 14px;
      font-weight: 600;
      font-size: 1rem;
      cursor: pointer;
      transition: transform 0.1s ease, opacity 0.2s ease;
    }
    button:active { transform: scale(0.96); }
    button:disabled { opacity: 0.52; cursor: not-allowed; }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
    }
    .drive-btn {
      height: 80px;
      background: rgba(36,40,58,0.88);
      color: #e6e8ff;
      font-size: 1.6rem;
      border: 1px solid rgba(124,138,235,0.28);
    }
    .drive-btn.stop {
      background: rgba(220,38,38,0.18);
      color: #fca5a5;
      border-color: rgba(248,113,113,0.4);
    }
    .cta {
      width: 100%;
      background: linear-gradient(135deg, #3b82f6, #6366f1);
      color: #fff;
    }
    .auto-toggle {
      background: rgba(21,128,61,0.14);
      border: 1px solid rgba(34,197,94,0.32);
      color: #86efac;
    }
    .auto-toggle.on {
      background: rgba(34,197,94,0.2);
      border-color: rgba(34,197,94,0.55);
      color: #4ade80;
    }
    .telemetry {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
      font-size: 0.95rem;
      color: #c3c7e6;
    }
    .footer { font-size: 0.75rem; color: #7a809f; text-align: center; }
  </style>
</head>
<body>
  <div class="card">
    <div>
      <h1>ESP32 Robot Controller</h1>
      <div class="status" id="status">Connecting...</div>
      <div style="font-size:0.8rem;color:#6d7595" id="ip"></div>
    </div>
    <button class="cta" id="refresh" onclick="refreshTelemetry(true)">Refresh Telemetry</button>
    <div class="grid">
      <div></div>
      <button class="drive-btn" onclick="sendCommand('f')">▲</button>
      <div></div>
      <button class="drive-btn" onclick="sendCommand('l')">◀</button>
      <button class="drive-btn stop" onclick="sendCommand('s')">■</button>
      <button class="drive-btn" onclick="sendCommand('r')">▶</button>
      <div></div>
      <button class="drive-btn" onclick="sendCommand('b')">▼</button>
      <div></div>
    </div>
    <button class="auto-toggle" id="auto" onclick="sendCommand('a')">AUTO OFF</button>
    <div class="telemetry">
      <div>Distance: <span id="distance">--</span> cm</div>
      <div>Gas: <span id="gas">--</span></div>
      <div>Mode: <span id="mode">MANUAL</span></div>
      <div>Motion: <span id="motion">Stopped</span></div>
    </div>
    <div class="footer">Control panel served directly by ESP32 · Keep page open while driving</div>
  </div>
  <script>
    async function refreshTelemetry(forceButton) {
      try {
        const res = await fetch('/telemetry');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        document.getElementById('distance').textContent = data.dist;
        document.getElementById('gas').textContent = data.gas;
        document.getElementById('mode').textContent = data.auto ? 'AUTO' : 'MANUAL';
        document.getElementById('motion').textContent = data.motion;
        document.getElementById('status').textContent = data.status;
        document.getElementById('ip').textContent = data.ip ? 'Device IP: ' + data.ip : '';
        const autoBtn = document.getElementById('auto');
        if (data.auto) {
          autoBtn.classList.add('on');
          autoBtn.textContent = 'AUTO ON';
        } else {
          autoBtn.classList.remove('on');
          autoBtn.textContent = 'AUTO OFF';
        }
        if (forceButton) {
          const btn = document.getElementById('refresh');
          btn.textContent = 'Telemetry Updated';
          setTimeout(() => btn.textContent = 'Refresh Telemetry', 1500);
        }
      } catch (err) {
        document.getElementById('status').textContent = 'Telemetry unavailable';
      }
    }

    async function sendCommand(cmd) {
      try {
        const res = await fetch('/command?cmd=' + encodeURIComponent(cmd));
        if (!res.ok) throw new Error('Command failed');
        const data = await res.json();
        document.getElementById('status').textContent = data.status;
        refreshTelemetry();
      } catch (err) {
        document.getElementById('status').textContent = 'Command error';
      }
    }

    setInterval(refreshTelemetry, 1000);
    refreshTelemetry();
  </script>
</body>
</html>
)HTML";

// --------------------------- Forward Declarations -----------------------
void handleObstacle();
int readUltrasonic();
void runAutonomousMode();
void moveForward();
void moveBackward();
void turnLeft();
void turnRight();
void stopMotors();
void moveMotors(int leftDir, int rightDir);
void updateTelemetry();
void updateOLED();
void handleCommand(char command, const char* source);

// --------------------------- Utility Helpers ---------------------------
String buildTelemetryJson() {
  char buffer[192];
  IPAddress ip = WiFi.localIP();
  snprintf(
    buffer,
    sizeof(buffer),
    "{\"dist\":%d,\"gas\":%d,\"auto\":%s,\"motion\":\"%s\",\"status\":\"%s\",\"ip\":\"%u.%u.%u.%u\"}",
    distanceCm,
    gasValue,
    autonomousMode ? "true" : "false",
    currentMotion,
    autonomousMode ? "Autonomous navigation" : "Manual control ready",
    ip[0], ip[1], ip[2], ip[3]
  );
  return String(buffer);
}

void handleRoot() {
  server.send_P(200, "text/html", INDEX_HTML);
}

void handleCommandRoute() {
  if (!server.hasArg("cmd") || server.arg("cmd").isEmpty()) {
    server.send(400, "application/json", "{\"error\":\"missing cmd\"}");
    return;
  }

  char command = server.arg("cmd").charAt(0);
  handleCommand(command, "HTTP");
  server.send(200, "application/json", buildTelemetryJson());
}

void handleTelemetryRoute() {
  updateTelemetry();
  server.send(200, "application/json", buildTelemetryJson());
}

void handleNotFound() {
  server.send(404, "text/plain", "Not found");
}

// --------------------------- Setup / Loop -------------------------------
void setup() {
  Serial.begin(115200);

  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT);

  stopMotors();
  digitalWrite(BUZZER_PIN, LOW);
  digitalWrite(LED_PIN, LOW);

  sensorServo.attach(SERVO_PIN);
  sensorServo.write(SERVO_CENTER_ANGLE);

  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println(F("SSD1306 allocation failed"));
    while (true) {
      delay(100);
    }
  }

  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0, 0);
  display.println("Booting...");
  display.display();

  Serial.println();
  Serial.println("Connecting to WiFi...");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED) {
    delay(250);
    Serial.print('.');
    if (millis() - startAttempt > 20000) {
      Serial.println("\nWiFi connection timed out, rebooting...");
      ESP.restart();
    }
  }

  Serial.printf("\nConnected! IP address: %s\n", WiFi.localIP().toString().c_str());

  display.clearDisplay();
  display.setCursor(0, 0);
  display.println("WiFi connected");
  display.print("IP: ");
  display.println(WiFi.localIP());
  display.display();

  server.on("/", handleRoot);
  server.on("/command", handleCommandRoute);
  server.on("/telemetry", handleTelemetryRoute);
  server.onNotFound(handleNotFound);
  server.begin();
}

void loop() {
  server.handleClient();

  distanceCm = readUltrasonic();
  handleObstacle();

  if (autonomousMode) {
    runAutonomousMode();
  }

  updateTelemetry();
  updateOLED();
}

// --------------------------- Core Logic ---------------------------------
void updateTelemetry() {
  unsigned long now = millis();
  if (now - lastTelemetrySend < TELEMETRY_INTERVAL_MS) {
    return;
  }
  lastTelemetrySend = now;
  gasValue = analogRead(MQ2_PIN);
}

void updateOLED() {
  unsigned long now = millis();
  if (now - lastOledUpdate < OLED_UPDATE_INTERVAL_MS) {
    return;
  }
  lastOledUpdate = now;

  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);

  display.setCursor(0, 0);
  if (WiFi.status() == WL_CONNECTED) {
    display.println("WiFi OK");
    display.print("IP ");
    display.println(WiFi.localIP());
  } else {
    display.println("WiFi lost!");
  }

  display.setCursor(0, 24);
  display.print("Mode: ");
  display.println(autonomousMode ? "AUTO" : lastManualDirection);

  display.setCursor(0, 36);
  display.print("Dist: ");
  display.println(distanceCm);

  display.setCursor(0, 48);
  display.print("Gas: ");
  display.println(gasValue);

  display.display();
}

void handleCommand(char command, const char* source) {
  Serial.printf("Command '%c' from %s\n", command, source);

  switch (command) {
    case 'f':
      if (!autonomousMode) {
        moveForward();
        lastManualDirection = "Forward";
      }
      break;
    case 'b':
      if (!autonomousMode) {
        moveBackward();
        lastManualDirection = "Backward";
      }
      break;
    case 'l':
      if (!autonomousMode) {
        turnLeft();
        lastManualDirection = "Left";
      }
      break;
    case 'r':
      if (!autonomousMode) {
        turnRight();
        lastManualDirection = "Right";
      }
      break;
    case 's':
      stopMotors();
      lastManualDirection = "Stopped";
      break;
    case 'a':
      autonomousMode = !autonomousMode;
      Serial.println(autonomousMode ? "Autonomous mode enabled" : "Autonomous mode disabled");
      if (!autonomousMode) {
        stopMotors();
        lastManualDirection = "Stopped";
      }
      break;
    default:
      break;
  }
}

void runAutonomousMode() {
  if (distanceCm > 0 && distanceCm < 20) {
    stopMotors();
    turnRight();
  } else {
    moveForward();
  }
}

void handleObstacle() {
  bool close = (distanceCm > 0 && distanceCm < 15);
  if (close == obstacleAlertActive) {
    return;
  }

  obstacleAlertActive = close;
  digitalWrite(LED_PIN, close ? HIGH : LOW);
  digitalWrite(BUZZER_PIN, close ? HIGH : LOW);
}

int readUltrasonic() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  unsigned long duration = pulseIn(ECHO_PIN, HIGH, 30000);
  if (duration == 0) {
    return 999;
  }

  int cm = static_cast<int>((duration * 0.0343f) / 2.0f);
  if (cm <= 0) {
    cm = 999;
  }
  return cm;
}

void moveMotors(int leftDir, int rightDir) {
  if (leftDir > 0) {
    digitalWrite(IN1, HIGH);
    digitalWrite(IN2, LOW);
  } else if (leftDir < 0) {
    digitalWrite(IN1, LOW);
    digitalWrite(IN2, HIGH);
  } else {
    digitalWrite(IN1, LOW);
    digitalWrite(IN2, LOW);
  }

  if (rightDir > 0) {
    digitalWrite(IN3, HIGH);
    digitalWrite(IN4, LOW);
  } else if (rightDir < 0) {
    digitalWrite(IN3, LOW);
    digitalWrite(IN4, HIGH);
  } else {
    digitalWrite(IN3, LOW);
    digitalWrite(IN4, LOW);
  }
}

void moveForward() {
  moveMotors(1, 1);
  currentMotion = "Forward";
}

void moveBackward() {
  moveMotors(-1, -1);
  currentMotion = "Backward";
}

void turnLeft() {
  moveMotors(1, -1);
  currentMotion = "Left";
}

void turnRight() {
  moveMotors(-1, 1);
  currentMotion = "Right";
}

void stopMotors() {
  moveMotors(0, 0);
  currentMotion = "Stopped";
  if (!autonomousMode) {
    lastManualDirection = "Stopped";
  }
}