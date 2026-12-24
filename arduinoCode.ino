// @board: Arduino Uno R3
// @serial vars: digitalOut, pwmOut
//
// Outbound Web Serial receiver (PC -> MCU) for Arduino Uno R3 and Uno R4.
// Supports two LEDs:
//   D <0|1>     -> Digital ON/OFF on LED_DIGITAL_PIN
//   P <0..255>  -> PWM brightness on LED_PWM_PIN

const int LED_DIGITAL_PIN = 8; // Digital on/off LED (via 220 ohm resistor to GND)
const int LED_PWM_PIN = 9;     // PWM dimming LED (pin 9 supports ~PWM on R3 and R4)

String lineBuffer = "";

void setup()
{
    pinMode(LED_DIGITAL_PIN, OUTPUT);
    pinMode(LED_PWM_PIN, OUTPUT);

    digitalWrite(LED_DIGITAL_PIN, LOW);
    analogWrite(LED_PWM_PIN, 0);

    Serial.begin(9600);
}

void applyCommand(String cmd)
{
    cmd.trim();
    if (cmd.length() == 0)
        return;

    char mode = toupper(cmd.charAt(0));
    int spaceIdx = cmd.indexOf(' ');
    if (spaceIdx < 0)
        return;

    int value = cmd.substring(spaceIdx + 1).toInt();

    switch (mode)
    {
    case 'D':
    {
        int state = (value != 0) ? HIGH : LOW;
        digitalWrite(LED_DIGITAL_PIN, state);
        Serial.print("ACK D ");
        Serial.println(state);
        break;
    }
    case 'P':
    {
        int pwm = constrain(value, 0, 255);
        analogWrite(LED_PWM_PIN, pwm);
        Serial.print("ACK P ");
        Serial.println(pwm);
        break;
    }
    default:
        Serial.print("ERR ");
        Serial.println(cmd);
        break;
    }
}

void loop()
{
    while (Serial.available() > 0)
    {
        char c = (char)Serial.read();
        if (c == '\n')
        {
            applyCommand(lineBuffer);
            lineBuffer = "";
        }
        else if (c != '\r')
        {
            lineBuffer += c;
            if (lineBuffer.length() > 64)
            {
                lineBuffer = "";
            }
        }
    }
}