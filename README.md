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

# Universal Web Serial Out (PC -> MCU) + p5.js / Hand-Pose Bridge

Direction-explicit outbound Web Serial repository for sending commands from a browser to a microcontroller (**Arduino Uno R3**, **Arduino Uno R4**, or **ESP32**). Both sketches share the same `SerialOutBridge` transport layer and `PC -> MCU` toolbar wrapper, so you can switch between pointer/hover testing and camera-based hand tracking without changing your firmware.

## Repository Layout

- `index.html` — Wrapper with auto-hide `#bar` toolbar, `PC -> MCU` badge, board/baud presets, `.ino` metadata parser, JSON config import/export, and `window.initSerialOutUI`
- `serialOutBridge.js` — `SerialOutBridge` class (`direction = "PC_TO_MCU"`) with queued writes, throttling (`minSendIntervalMs`), shorthand helpers (`setDigital`, `setPwm`, `setServo`), and `ACK`/`ERR` parsing
- `sketch.js` — Classic `p5.js` test canvas (hover rectangle for digital `D 0`/`D 1`, `mouseX` band for PWM `P 0..255`)
- `sketch1.js` — ES module (`type="module"`) vanilla Canvas + MediaPipe `HandLandmarker` sketch with translucent left digital square (`D 0`/`D 1`), translucent right PWM strip (`P 0..255`), mirrored tinted video feed, glowing hand skeleton, and pointer fallback
- `pc_to_mcu_leds.ino` — Dual-LED Arduino firmware accepting newline-terminated `D` and `P` commands

## Sketches Side-by-Side

| Feature                    | `sketch.js` (`p5.js`)                 | `sketch1.js` (Vanilla + MediaPipe)                          |
| -------------------------- | ------------------------------------- | ----------------------------------------------------------- |
| Script tag in `index.html` | `<script src="./sketch.js"></script>` | `<script type="module" src="./sketch1.js"></script>`        |
| Primary input              | Hover box + `mouseX`                  | Index fingertip (`lm[8]`) + pointer fallback                |
| Digital control (`D 0/1`)  | Top hover rectangle                   | Left semi-transparent square                                |
| PWM control (`P 0..255`)   | Bottom `mouseX` zone                  | Right semi-transparent vertical bar (bottom `0`, top `255`) |
| Visual backdrop            | Dark canvas + UI bar                  | Mirrored tinted camera feed, radial vignette, hand skeleton |
| Best for                   | Quick wiring & baud checks            | Interactive/gesture-driven bench & installation tests       |

## Switching Between Sketches in `index.html`

Keep `./serialOutBridge.js` loaded **before** the active sketch so `window.SerialOutBridge` and `window.initSerialOutUI` are already defined:

- **Use `sketch.js`:**
  ```html
  <script src="./serialOutBridge.js"></script>
  <script src="./sketch.js"></script>
  ```
