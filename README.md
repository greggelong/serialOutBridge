# Universal Web Serial Out (PC -> MCU) + p5.js Bridge

Direction-explicit outbound Web Serial bridge for sending real-time commands from a browser (`p5.js`) to a microcontroller (**Arduino Uno R3**, **Arduino Uno R4**, or **ESP32**).

## Repo Layout

- `index.html` — Wrapper with auto-hide top bar, board/baud presets, `.ino` metadata parser, JSON config import/export, and `window.initSerialOutUI`
- `serialOutBridge.js` — `SerialOutBridge` class (`direction = "PC_TO_MCU"`) with queued writes, throttling (`minSendIntervalMs`), and `ACK`/`ERR` line parsing
- `sketch.js` — Interactive `p5.js` test canvas (hover zone for digital toggle, `mouseX` zone for PWM brightness)
- `pc_to_mcu_leds.ino` — Dual-LED firmware using newline-terminated ASCII commands

## Hardware Wiring (Dual-LED Bench)

- **Digital LED (`digitalOut`):** Pin `8` -> `220 ohm` resistor -> LED anode (`+`), LED cathode (`-`) -> `GND`
- **PWM LED (`pwmOut`):** Pin `9` (`~` PWM) -> `220 ohm` resistor -> LED anode (`+`), LED cathode (`-`) -> `GND`

## Wire Protocol (`\n`-terminated)

- `D 1` / `D 0` — Digital ON/OFF (`digitalWrite` on pin `8`)
- `P 0`..`P 255` — PWM duty cycle (`analogWrite` on pin `9`)

## Quick Start

1. Flash `pc_to_mcu_leds.ino` in the Arduino IDE (`9600` baud) and **close Serial Monitor**.
2. Serve the folder over HTTP/HTTPS (Web Serial requires a secure context; `localhost` works).
3. Open `index.html` in Chrome or Edge, click **Connect Serial**, and select the board port.
4. Hover the top zone to toggle `D 1`/`D 0`; move `mouseX` across the lower zone to sweep `P 0..255`.

## Future Expansion

- Add a `S <0..180>` case in `applyCommand()` and call `bridge.setServo(angle)` for servos.
- Feed hand-pose/gesture states into `bridge.setDigital()` and `bridge.setPwm()` without changing `serialOutBridge.js`.
