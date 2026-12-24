let bridge;
let simEnabled = true;

let digitalState = false;
let pwmValue = 0;
let lastSentPwm = -1;
let wasConnected = false;

function setup() {
  createCanvas(windowWidth, windowHeight);

  bridge = new SerialOutBridge({
    board: "Arduino Uno R3",
    baudRate: 9600,
    names: ["digitalOut", "pwmOut", "servoOut"],
    minSendIntervalMs: 40,
  });

  window.initSerialOutUI(bridge, {
    toggleSim: () => {
      simEnabled = !simEnabled;
      return simEnabled;
    },
  });
}

function draw() {
  background(14);

  // Push initial states once on connect so hardware matches the canvas
  if (bridge.isConnected && !wasConnected) {
    bridge.setDigital(digitalState, true);
    bridge.setPwm(pwmValue, true);
    lastSentPwm = pwmValue;
  }
  wasConnected = bridge.isConnected;

  const topClearance = 64; // Leaves room for the HTML #bar toolbar
  const bottomClearance = 36;
  const usableH = max(120, height - topClearance - bottomClearance);
  const halfH = usableH * 0.5;

  // 1. Top half: hover rectangle toggles digital D 0 / D 1
  const pad = 32;
  const boxX = pad;
  const boxY = topClearance + 16;
  const boxW = max(120, width - pad * 2);
  const boxH = max(60, halfH - 28);

  const hoveringDigital =
    mouseX >= boxX &&
    mouseX <= boxX + boxW &&
    mouseY >= boxY &&
    mouseY <= boxY + boxH;

  if (hoveringDigital !== digitalState) {
    digitalState = hoveringDigital;
    bridge.setDigital(digitalState, true);
  }

  noStroke();
  fill(digitalState ? color(48, 165, 98) : color(36, 40, 48));
  rect(boxX, boxY, boxW, boxH, 8);

  fill(245);
  textFont("monospace");
  textSize(min(22, max(13, width * 0.02)));
  textAlign(CENTER, CENTER);
  text(
    `HOVER DIGITAL RECT  ->  D ${digitalState ? 1 : 0} (${digitalState ? "ON" : "OFF"})`,
    boxX + boxW * 0.5,
    boxY + boxH * 0.5,
  );

  // 2. Bottom half: mouseX sets PWM brightness (0..255)
  const pwmY = topClearance + halfH;
  const pwmH = height - pwmY - bottomClearance;
  const inPwmZone = mouseY >= pwmY && mouseY <= height - bottomClearance;

  if (!bridge.isConnected && simEnabled && !inPwmZone) {
    const t = millis() * 0.001;
    pwmValue = Math.round((Math.sin(t * 1.4) * 0.5 + 0.5) * 255);
  } else if (inPwmZone) {
    pwmValue = Math.round(constrain(map(mouseX, 0, width, 0, 255), 0, 255));
  }

  if (pwmValue !== lastSentPwm) {
    bridge.setPwm(pwmValue);
    lastSentPwm = pwmValue;
  }

  fill(22, 25, 32);
  rect(0, pwmY, width, pwmH);

  const fillW = map(pwmValue, 0, 255, 0, width);
  fill(224, 148, 62, 185);
  rect(0, pwmY, fillW, pwmH);

  fill(245);
  text(
    `PWM ZONE (mouseX)  ->  P ${pwmValue} / 255`,
    width * 0.5,
    pwmY + pwmH * 0.5,
  );

  // Footer telemetry
  textAlign(LEFT, BOTTOM);
  textSize(12);
  fill(195);
  const linkState = bridge.isConnected ? "LIVE" : "SIM/OFFLINE";
  const lastCmd = bridge.lastCommand || "none";
  const ack = bridge.lastAck || "waiting";
  text(
    `PC -> MCU [${linkState}]  last TX: ${lastCmd}  |  ACK: ${ack}`,
    16,
    height - 10,
  );
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}
