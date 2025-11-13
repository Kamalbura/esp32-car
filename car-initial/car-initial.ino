// --- NEW ---
// We will use Serial2 to talk to the Raspberry Pi
#include <HardwareSerial.h>
HardwareSerial PiSerial(2); // Use UART Port 2

// --- PIN DEFINITIONS ---
#define IN1 25  // Left motor forward
#define IN2 26  // Left motor backward
#define IN3 27  // Right motor forward
#define IN4 14  // Right motor backward

void setup() {
  // Serial for USB debugging
  Serial.begin(115200);
  
  // --- NEW ---
  // Start Serial2 on pins 16 (RX) and 17 (TX)
  PiSerial.begin(115200, SERIAL_8N1, 16, 17); 
  
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);

  // Start with motors stopped
  stopMotors();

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
void turnLeft()     { moveMotors(1, -1); } // Corrected Left
void turnRight()    { moveMotors(-1, 1); } // Corrected Right
void stopMotors()   { moveMotors(0, 0); }


// --- LOOP (Checks both sources) ---
void loop() {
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
}

// --- NEW FUNCTION ---
// A single function to handle commands from any source
void handleCommand(char command, String source) {
  
  // Print where the command came from
  Serial.print("Command '");
  Serial.print(command);
  Serial.print("' received from ");
  Serial.println(source);
  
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
    default:
      stopMotors();
      break;
  }
}