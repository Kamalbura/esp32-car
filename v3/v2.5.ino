// --- LIBRARIES ---
#include <HardwareSerial.h>
#include <Wire.h>                 // For I2C (OLED)
#include <Adafruit_GFX.h>         // OLED Core Graphics
#include <Adafruit_SSD1306.h>     // OLED Driver
#include <ESP32Servo.h>           // For Servo Motor
#include <WiFi.h>                 // For WiFi

// --- WIFI CREDENTIALS ---
const char* ssid = "test";
const char* password = "test@12345";

// --- SERIAL TO RASPBERRY PI ---
HardwareSerial PiSerial(2); // Use UART Port 2 (RX2=16, TX2=17)

// --- PIN DEFINITIONS ---
// Motors (L298N)
#define IN1 25  // Left motor forward
#define IN2 26  // Left motor backward
#define IN3 27  // Right motor forward
#define IN4 14  // Right motor backward

// Ultrasonic Sensor (HC-SR04)
#define TRIG_PIN 32
#define ECHO_PIN 33

// Servo Motor
#define SERVO_PIN 23

// Outputs
#define BUZZER_PIN 13
#define LED_PIN 12

// Analog Inputs
#define MQ2_PIN 35    // Gas Sensor

// OLED Display (I2C)
#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
#define OLED_RESET -1
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, OLED_RESET);

// --- GLOBAL OBJECTS ---
Servo myServo;

// --- GLOBAL VARIABLES ---
long duration;
int distance_cm;
int gasValue;
bool obstacleDetected = false;
bool autonomousMode = false;      // Flag for autonomous mode
String currentDirection = "Stopped"; // For OLED display

// Non-blocking timer for sensors
unsigned long lastSensorRead = 0;
const int sensorReadInterval = 100; // Read sensors 10 times/sec

// --- SETUP FUNCTIONS ---

void setupWiFi() {
  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.println("Connecting to WiFi:");
  display.println(ssid);
  display.display();
  Serial.println("Connecting to WiFi...");

  WiFi.begin(ssid, password);
  int attempt = 0;
  while (WiFi.status() != WL_CONNECTED && attempt < 20) {
    delay(500);
    Serial.print(".");
    display.print(".");
    display.display();
    attempt++;
  }

  display.clearDisplay();
  display.setCursor(0, 0);
  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\nWiFi Connected!");
    Serial.print("IP Address: ");
    Serial.println(WiFi.localIP());
    display.println("WiFi Connected!");
    display.print("IP: ");
    display.println(WiFi.localIP());
  } else {
    Serial.println("\nWiFi Failed.");
    display.println("WiFi Failed.");
  }
  display.display();
  delay(2000); // Show IP for 2 seconds
}

void setup() {
  Serial.begin(115200);
  PiSerial.begin(115200, SERIAL_8N1, 16, 17);

  // --- PINMODES ---
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(MQ2_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT);

  // --- INITIALIZE COMPONENTS ---
  stopMotors();
  digitalWrite(BUZZER_PIN, LOW);
  digitalWrite(LED_PIN, LOW);

  myServo.attach(SERVO_PIN);
  myServo.write(90); // Center the servo

  // Initialize OLED
  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println(F("SSD1306 allocation failed"));
    for (;;);
  }
  
  // Connect to WiFi and display status
  setupWiFi();

  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0, 0);
  display.println("--- Robot Ready ---");
  display.println("Waiting for command...");
  display.display();

  Serial.println("--- Robot Slave Ready ---");
  PiSerial.println("ESP32 Ready.");
}


// --- MOVEMENT FUNCTIONS ---
void moveMotors(int leftDirection, int rightDirection) {
  if (leftDirection > 0)      { digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW); }
  else if (leftDirection < 0) { digitalWrite(IN1, LOW);  digitalWrite(IN2, HIGH); }
  else                        { digitalWrite(IN1, LOW);  digitalWrite(IN2, LOW); }

  if (rightDirection > 0)     { digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW); }
  else if (rightDirection < 0){ digitalWrite(IN3, LOW);  digitalWrite(IN4, HIGH); }
  else                        { digitalWrite(IN3, LOW);  digitalWrite(IN4, LOW); }
}

// These functions now also update the direction display
void moveForward()  { moveMotors(1, 1);   currentDirection = "Forward"; }
void moveBackward() { moveMotors(-1, -1); currentDirection = "Backward"; }
void turnLeft()     { moveMotors(1, -1);  currentDirection = "Left"; }
void turnRight()    { moveMotors(-1, 1);  currentDirection = "Right"; }
void stopMotors()   { moveMotors(0, 0);   currentDirection = "Stopped"; }


// --- SENSOR FUNCTIONS ---
void readUltrasonic() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  duration = pulseIn(ECHO_PIN, HIGH, 25000); // 25ms timeout
  distance_cm = duration * 0.034 / 2;

  if (distance_cm == 0) { // Handle timeout or bad reading
    distance_cm = 999; // Set to a "safe" high value
  }
}

void readGasSensor() {
  gasValue = analogRead(MQ2_PIN);
}

void updateOLED() {
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);

  // --- Top Line: Status ---
  display.setCursor(0, 0);
  display.print("Dist: ");
  display.print(distance_cm);
  display.print("cm Gas: ");
  display.print(gasValue);

  // --- Middle Line: Direction ---
  display.setCursor(0, 16);
  display.setTextSize(2); // Larger font for direction
  display.print(currentDirection);

  // --- Bottom Line: Mode / Obstacle ---
  display.setCursor(0, 40);
  if (obstacleDetected) {
    display.setTextSize(3); // *** INCREASED FONT SIZE ***
    display.print("!STOP!");
  } else if (autonomousMode) {
    display.setTextSize(2);
    display.print("AUTO MODE");
  } else {
    display.setTextSize(2);
    display.print("MANUAL");
  }
  display.display();
}

void handleObstacle() {
  // This function ONLY controls alarms and the obstacle flag
  // It does NOT stop the motors anymore.
  if (distance_cm < 20) { 
    if (!obstacleDetected) {
      Serial.println("OBSTACLE DETECTED!");
      PiSerial.println("WARN: Obstacle!");
      obstacleDetected = true;
    }
    digitalWrite(LED_PIN, HIGH);
    digitalWrite(BUZZER_PIN, HIGH);
  } else {
    if (obstacleDetected) {
      Serial.println("Path clear.");
      obstacleDetected = false;
    }
    digitalWrite(LED_PIN, LOW);
    digitalWrite(BUZZER_PIN, LOW);
  }
}

// --- NEW AUTONOMOUS FUNCTION ---
void runAutonomousMode() {
  currentDirection = "Auto..."; // Set base status
  if (obstacleDetected) {
    // Obstacle detected! Perform avoidance maneuver.
    // These delays ARE blocking, but it's the simplest way to code a sequence.
    
    currentDirection = "Auto: Stop";
    stopMotors();
    updateOLED(); // Update screen to show stop
    delay(100);

    currentDirection = "Auto: Back";
    moveBackward();
    updateOLED();
    delay(400); // Back up for 0.4 seconds

    currentDirection = "Auto: Turn";
    turnRight(); // Turn right
    updateOLED();
    delay(500); // Turn for 0.5 seconds

    currentDirection = "Auto: Stop";
    stopMotors();
    updateOLED();
    delay(100);
    
  } else {
    // Path is clear, move forward.
    currentDirection = "Auto: Fwd";
    moveForward();
  }
}

// --- MAIN LOOP ---
void loop() {
  // 1. Check for commands
  if (Serial.available() > 0) {
    char cmd = Serial.read();
    // 'a' command always works, to stop autonomous mode
    if (cmd == 'a') {
      handleCommand(cmd, "USB");
    } 
    // Other commands only work if autonomous mode is OFF
    else if (!autonomousMode) {
      handleCommand(cmd, "USB");
    }
  }

  if (PiSerial.available() > 0) {
    char cmd = PiSerial.read();
    if (cmd == 'a') {
      handleCommand(cmd, "Pi");
    }
    else if (!autonomousMode) {
      handleCommand(cmd, "Pi");
    }
  }

  // 2. Read sensors and update alarms/OLED
  if (millis() - lastSensorRead > sensorReadInterval) {
    lastSensorRead = millis();
    readUltrasonic();
    readGasSensor();
    handleObstacle(); // This sets the obstacleDetected flag
    updateOLED();     // This updates the screen
  }

  // 3. Run autonomous logic if enabled
  if (autonomousMode) {
    runAutonomousMode();
  }
}

// --- COMMAND HANDLER ---
void handleCommand(char command, String source) {
  Serial.print("Command '");
  Serial.print(command);
  Serial.print("' received from ");
  Serial.println(source);

  // Safety check: Do not execute forward/left/right moves if obstacle detected
  if (obstacleDetected && command != 's' && command != 'b' && command != 'a') {
    Serial.println("Move command ignored. Obstacle detected!");
    PiSerial.println("NACK: Move failed, obstacle!");
    stopMotors();
    return;
  }

  switch (command) {
    case 'f':
      moveForward();
      break;
    case 'b':
      moveBackward();
      break;
    case 'l':
      turnLeft();
      break;
    case 'r':
      turnRight();
      break;
    case 's':
      stopMotors();
      break;

    // --- NEW AUTONOMOUS TOGGLE ---
    case 'a':
      autonomousMode = !autonomousMode; // Toggle the mode
      if (autonomousMode) {
        Serial.println("Autonomous Mode ON");
        currentDirection = "Auto Start";
      } else {
        Serial.println("Autonomous Mode OFF");
        stopMotors(); // CRITICAL: Stop the robot when turning off auto mode
      }
      break;

    // --- Servo Commands ---
    case 'q': // Servo left
      myServo.write(135);
      break;
    case 'e': // Servo right
      myServo.write(45);
      break;
    case 'w': // Servo center
      myServo.write(90);
      break;

    default:
      break;
  }
}