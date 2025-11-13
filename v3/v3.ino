// Bluetooth-based smart robot control with ultrasonic scanner
#include <BluetoothSerial.h>
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <ESP32Servo.h>

// Motor driver (L298N)
#define IN1 25
#define IN2 26
#define IN3 27
#define IN4 14

// Ultrasonic sensor (HC-SR04)
#define TRIG_PIN 32
#define ECHO_PIN 33

// Servo mounting the ultrasonic sensor
#define SERVO_PIN 23

// Outputs
#define BUZZER_PIN 13
#define LED_PIN 12

// Analog input
#define MQ2_PIN 35

// OLED
#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
#define OLED_RESET -1

// Servo scan parameters
constexpr int SERVO_LEFT_ANGLE = 135;
constexpr int SERVO_CENTER_ANGLE = 90;
constexpr int SERVO_RIGHT_ANGLE = 45;
constexpr unsigned long SERVO_SETTLE_MS = 200;

// Diagnostics timing
constexpr unsigned long TELEMETRY_INTERVAL_MS = 250;
constexpr unsigned long OLED_UPDATE_INTERVAL_MS = 200;

BluetoothSerial SerialBT;
Servo myServo;
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, OLED_RESET);

// Scanner / servo state
unsigned long lastServoMove = 0;

// Telemetry timers
unsigned long lastTelemetrySend = 0;
unsigned long lastOledUpdate = 0;

// Sensor data (single ultrasonic distance read)
int dist = 999;
int gasValue = 0;

// Mode tracking
bool autonomousMode = false;
bool obstacleAlertActive = false;

// Motion descriptions
const char* currentMotion = "Stopped";
const char* lastManualDirection = "Stopped";

// Forward declarations
void runScanner();
void runAutonomousMode();
void sendDiagnosisData();
void updateOLED();
void processBluetooth();
void handleCommand(char command, const char* source);
void handleObstacle();
int readUltrasonic();
void moveMotors(int leftDirection, int rightDirection);
void moveForward();
void moveBackward();
void turnLeft();
void turnRight();
void stopMotors();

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
  pinMode(MQ2_PIN, INPUT);

  stopMotors();
  digitalWrite(BUZZER_PIN, LOW);
  digitalWrite(LED_PIN, LOW);

  myServo.attach(SERVO_PIN);
  myServo.write(SERVO_CENTER_ANGLE);
  lastServoMove = millis();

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

  if (!SerialBT.begin("ESP32_Robot")) {
    Serial.println("Bluetooth init failed");
  } else {
    Serial.println("Bluetooth ready as ESP32_Robot");
  }
}

void loop() {
  // keep servo centered and read single ultrasonic distance
  handleObstacle();
  dist = readUltrasonic();
  processBluetooth();

  if (autonomousMode) {
    runAutonomousMode();
  }

  sendDiagnosisData();
  updateOLED();
}

void processBluetooth() {
  while (SerialBT.available()) {
    char cmd = static_cast<char>(SerialBT.read());
    handleCommand(cmd, "Bluetooth");
  }
}

// No multi-point scanner: servo remains centered and we read single distance
// (If you want to sweep later, implement a timed sweep here and set `dist`.)

void runAutonomousMode() {
  // Use single distance reading to avoid obstacles
  if (dist > 0 && dist < 20) {
    stopMotors();
    // simple avoidance: turn right by default
    turnRight();
  } else {
    moveForward();
  }
}

void sendDiagnosisData() {
  unsigned long now = millis();
  if (now - lastTelemetrySend < TELEMETRY_INTERVAL_MS) {
    return;
  }

  lastTelemetrySend = now;
  gasValue = analogRead(MQ2_PIN);

  char payload[64];
  // Send single distance value plus gas and mode
  snprintf(payload, sizeof(payload),
           "{\"dist\": %d, \"gas\": %d, \"auto\": %s}",
           dist, gasValue, autonomousMode ? "true" : "false");
  SerialBT.println(payload);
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
  if (SerialBT.hasClient()) {
    display.println("Client Connected!");
  } else {
    display.println("Pair: ESP32_Robot");
  }

  display.setCursor(0, 12);
  if (autonomousMode) {
    display.println("Mode: AUTO MODE");
  } else {
    display.print("Mode: MANUAL: ");
    display.println(lastManualDirection);
  }

  display.setCursor(0, 24);
  display.print("Distance:");
  display.println(dist);

  display.setCursor(0, 36);
  display.print("G:");
  display.println(gasValue);

  display.display();
}

void handleCommand(char command, const char* source) {
  Serial.print("Command '");
  Serial.print(command);
  Serial.print("' from ");
  Serial.println(source);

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

void handleObstacle() {
  bool close = (dist_center > 0 && dist_center < 15);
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

void moveMotors(int leftDirection, int rightDirection) {
  if (leftDirection > 0) {
    digitalWrite(IN1, HIGH);
    digitalWrite(IN2, LOW);
  } else if (leftDirection < 0) {
    digitalWrite(IN1, LOW);
    digitalWrite(IN2, HIGH);
  } else {
    digitalWrite(IN1, LOW);
    digitalWrite(IN2, LOW);
  }

  if (rightDirection > 0) {
    digitalWrite(IN3, HIGH);
    digitalWrite(IN4, LOW);
  } else if (rightDirection < 0) {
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