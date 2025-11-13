// --- LIBRARIES ---
#include <HardwareSerial.h>
#include <Wire.h>                 // For I2C (OLED)
#include <Adafruit_GFX.h>         // OLED Core Graphics
#include <Adafruit_SSD1306.h>     // OLED Driver
#include <ESP32Servo.h>           // For Servo Motor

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
#define BUZZER_PIN 13 // As requested
#define LED_PIN 12    // MOVED from 13 (pin conflict)

// Analog Inputs
#define MQ2_PIN 35    // Gas Sensor

// OLED Display (I2C)
#define SCREEN_WIDTH 128 // OLED display width, in pixels
#define SCREEN_HEIGHT 64 // OLED display height, in pixels
#define OLED_RESET -1    // Reset pin # (or -1 if sharing Arduino reset pin)
// I2C pins are typically SDA=21, SCL=22

// --- GLOBAL OBJECTS ---
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, OLED_RESET);
Servo myServo;

// --- GLOBAL VARIABLES ---
long duration;
int distance_cm;
int gasValue;
bool obstacleDetected = false;

// Non-blocking timer for sensors
unsigned long lastSensorRead = 0;
const int sensorReadInterval = 200; // Read sensors every 200ms (5 times/sec)

void setup() {
  // Serial for USB debugging
  Serial.begin(115200);

  // Start Serial2 on pins 16 (RX) and 17 (TX)
  PiSerial.begin(115200, SERIAL_8N1, 16, 17);

  // --- PINMODES ---
  // Motors
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);

  // Sensors
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(MQ2_PIN, INPUT); // Analog pin, INPUT is default but good practice

  // Outputs
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT);

  // --- INITIALIZE COMPONENTS ---
  // Start with motors stopped
  stopMotors();
  digitalWrite(BUZZER_PIN, LOW);
  digitalWrite(LED_PIN, LOW);

  // Initialize Servo
  myServo.attach(SERVO_PIN);
  myServo.write(90); // Center the servo

  // Initialize OLED
  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) { // 0x3C is a common address
    Serial.println(F("SSD1306 allocation failed"));
    for (;;); // Don't proceed, loop forever
  }
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  display.setCursor(0, 0);
  display.println("--- Robot Ready ---");
  display.println("Waiting for Pi...");
  display.display();
  delay(1000);

  Serial.println("--- Robot Slave Ready ---");
  Serial.println("Listening on USB (Serial) and Pi (Serial2)");
  PiSerial.println("ESP32 Ready.");
}

// --- MOVEMENT FUNCTIONS (Unchanged) ---
void moveMotors(int leftDirection, int rightDirection) {
  if (leftDirection > 0)      { digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW); }
  else if (leftDirection < 0) { digitalWrite(IN1, LOW);  digitalWrite(IN2, HIGH); }
  else                        { digitalWrite(IN1, LOW);  digitalWrite(IN2, LOW); }

  if (rightDirection > 0)     { digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW); }
  else if (rightDirection < 0){ digitalWrite(IN3, LOW);  digitalWrite(IN4, HIGH); }
  else                        { digitalWrite(IN3, LOW);  digitalWrite(IN4, LOW); }
}

void moveForward()  { moveMotors(1, 1); }
void moveBackward() { moveMotors(-1, -1); }
void turnLeft()     { moveMotors(1, -1); } // Pivot Left
void turnRight()    { moveMotors(-1, 1); } // Pivot Right
void stopMotors()   { moveMotors(0, 0); }


// --- NEW SENSOR FUNCTIONS ---

void readUltrasonic() {
  // Clears the trigPin
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  
  // Sets the trigPin on HIGH state for 10 micro seconds
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  
  // Reads the echoPin, returns the sound wave travel time in microseconds
  duration = pulseIn(ECHO_PIN, HIGH);
  
  // Calculate the distance
  distance_cm = duration * 0.034 / 2;
}

void readGasSensor() {
  gasValue = analogRead(MQ2_PIN);
}

void updateOLED() {
  display.clearDisplay();
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
  
  // Display Distance
  display.setCursor(0, 0);
  display.print("Dist: ");
  display.print(distance_cm);
  display.print(" cm");

  // Display Gas
  display.setCursor(0, 10);
  display.print("Gas: ");
  display.print(gasValue);

  // --- Obstacle "Animation" ---
  if (obstacleDetected) {
    display.setTextSize(2);
    display.setCursor(10, 30);
    display.println("!OBSTACLE!");
  } else {
    display.setTextSize(1);
    display.setCursor(0, 30);
    display.println("Path: CLEAR");
  }
  
  display.display();
}

void handleObstacle() {
  // Set a threshold, e.g., 20 cm
  if (distance_cm < 20 && distance_cm > 0) { // distance_cm > 0 filters out bad readings
    if (!obstacleDetected) {
      Serial.println("OBSTACLE DETECTED!");
      PiSerial.println("WARN: Obstacle!"); // Send warning to Pi
      obstacleDetected = true;
      stopMotors(); // --- SAFETY STOP ---
    }
    digitalWrite(LED_PIN, HIGH);
    digitalWrite(BUZZER_PIN, HIGH); // Sound the alarm
  } else {
    if (obstacleDetected) {
      Serial.println("Path clear.");
      obstacleDetected = false;
    }
    digitalWrite(LED_PIN, LOW);
    digitalWrite(BUZZER_PIN, LOW); // Stop the alarm
  }
}

// --- MAIN LOOP ---
void loop() {
  // Check for commands first, for responsiveness
  
  // Check if there is data from the USB Serial Monitor
  if (Serial.available() > 0) {
    char command = Serial.read();
    handleCommand(command, "USB"); // Handle command
  }

  // Check if there is data from the Raspberry Pi
  if (PiSerial.available() > 0) {
    char command = PiSerial.read();
    handleCommand(command, "Pi"); // Handle command
  }

  // Read sensors and update outputs at a fixed interval
  if (millis() - lastSensorRead > sensorReadInterval) {
    lastSensorRead = millis();
    
    readUltrasonic();
    readGasSensor();
    handleObstacle(); // This will check distance and control LED/Buzzer/Motors
    updateOLED();     // This will update the screen
  }
}

// --- COMMAND HANDLER ---
// A single function to handle commands from any source
void handleCommand(char command, String source) {

  Serial.print("Command '");
  Serial.print(command);
  Serial.print("' received from ");
  Serial.println(source);

  // Do not execute move commands if an obstacle is in the way
  // Allow 's' (stop) and 'b' (backward)
  if (obstacleDetected && command != 's' && command != 'b') {
    Serial.println("Move command ignored. Obstacle detected!");
    PiSerial.println("NACK: Move failed, obstacle!"); // Send NACK (Not Acknowledged)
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
    
    // --- You can add servo commands here ---
    case 'q': // Example: turn servo left
      myServo.write(135);
      break;
    case 'e': // Example: turn servo right
      myServo.write(45);
      break;
    case 'w': // Example: center servo
      myServo.write(90);
      break;
      
    default:
      // Don't stop motors on an unknown command
      // stopMotors(); 
      break;
  }
}