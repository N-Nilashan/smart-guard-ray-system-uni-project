#define BLYNK_TEMPLATE_ID "TMPL63dwQzYE8"
#define BLYNK_TEMPLATE_NAME "Smart Guard Ray System"
#define BLYNK_AUTH_TOKEN "dfPDkgzg9rCraR1uZbDOiDYIu4zBYqT-"

#define BLYNK_PRINT Serial

#include <ESP8266WiFi.h>
#include <BlynkSimpleEsp8266.h>

// ---- Wi-Fi credentials ----
char ssid[] = "Prolink_PRT7011L_5BEAC";
char pass[] = "prolink12345";

// ---- Hardware pin mappings (NodeMCU ESP8266) ----
#define TRIG_PIN D6
#define ECHO_PIN D5
#define LDR_PIN  D1     // Digital output from LDR module
#define LED_PIN  D7
#define BUZZER_PIN D2
// #define LASER_LED_PIN D0

// ---- Virtual pins (Blynk) ----
#define V_PIN_INTRUSION 0
#define V_PIN_DISTANCE  1
#define V_PIN_LASER     2
#define V_PIN_ARM 3

// ---- Detection thresholds ----
const int DISTANCE_THRESHOLD = 20;
bool systemArmed = true;


// ---- State variables ----
bool alarmActive = false;
unsigned long lastEventTime = 0;
const unsigned long EVENT_INTERVAL = 1000;

BlynkTimer timer;

BLYNK_WRITE(V_PIN_ARM) {
  systemArmed = param.asInt();
  if (!systemArmed) {
    alarmActive = false;
    digitalWrite(LED_PIN, LOW);
    digitalWrite(BUZZER_PIN, LOW);
  }
}
void measureAndCheck() {
  // ---- Ultrasonic measurement ----
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long duration = pulseIn(ECHO_PIN, HIGH, 30000);
  int distance = duration > 0 ? duration * 0.034 / 2 : 0;

  // ---- LDR digital reading ----
  bool laserBroken = (digitalRead(LDR_PIN) == HIGH);

  // ---- Send to Blynk ----
  Blynk.virtualWrite(V_PIN_DISTANCE, distance);
  Blynk.virtualWrite(V_PIN_LASER, laserBroken ? 0 : 1);

  bool intrusion = (distance > 0 && distance < DISTANCE_THRESHOLD) || laserBroken;
  
  if (!systemArmed) return;

  if (intrusion && !alarmActive) {
    alarmActive = true;
    Blynk.virtualWrite(V_PIN_INTRUSION, 1);

    if (millis() - lastEventTime > EVENT_INTERVAL) {
      Blynk.logEvent("intrusion_detected", "Intrusion detected!");
      lastEventTime = millis();
    }
  }

  if (!intrusion && alarmActive) {
    alarmActive = false;
    Blynk.virtualWrite(V_PIN_INTRUSION, 0);
  }

  // ---- Alarm outputs ----
  if (alarmActive) {
    digitalWrite(LED_PIN, HIGH);  
    digitalWrite(BUZZER_PIN, HIGH);
    delay(100);
    digitalWrite(BUZZER_PIN,LOW);
  } else {
    digitalWrite(LED_PIN, LOW);
    digitalWrite(BUZZER_PIN,LOW);
  }

  // ---- Debug ----
  Serial.print("Distance: ");
  Serial.print(distance);
  Serial.print(" cm | Laser broken: ");
  Serial.println(laserBroken);
}

void setup() {
  Serial.begin(115200);

  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(LDR_PIN, INPUT);
  pinMode(LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  // pinMode(LASER_LED_PIN, OUTPUT);

  // digitalWrite(LASER_LED_PIN, HIGH); // Keep laser ON

  Blynk.begin(BLYNK_AUTH_TOKEN, ssid, pass);

  timer.setInterval(1000L, measureAndCheck);
}

void loop() {
  Blynk.run();
  timer.run();
}