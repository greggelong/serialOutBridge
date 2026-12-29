import {
  HandLandmarker,
  FilesetResolver,
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/vision_bundle.mjs";

/* ========================================================
   PC -> MCU HAND SKETCH (NO p5.js)
   - Left translucent square  -> D 0 / D 1 (digital output)
   - Right translucent strip -> S 0..180 (servo angle: bottom=0, top=180)
   ======================================================== */

const MAX_HANDS = 2;

// Pairs of MediaPipe landmark indices that form the drawn hand skeleton
const SKELETON = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4], // Thumb
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8], // Index
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12], // Middle
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16], // Ring
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20], // Pinky
  [0, 17], // Palm base
];

// Reuse an existing <canvas> if the page has one; otherwise create it
const canvas =
  document.querySelector("canvas") ||
  (() => {
    const c = document.createElement("canvas");
    document.body.prepend(c);
    return c;
  })();
const ctx = canvas.getContext("2d");

// Hidden <video> element used as the webcam frame source for MediaPipe
const video =
  document.querySelector("video") ||
  (() => {
    const v = document.createElement("video");
    v.playsInline = true;
    v.autoplay = true;
    v.muted = true;
    v.style.display = "none";
    document.body.appendChild(v);
    return v;
  })();

// Viewport & tracking state
let W = 0;
let H = 0;
let cameraOK = false;
let handLandmarker = null;
let hands = [];
let lastVideoTime = -1;

// Outbound control state
let digitalState = false;
let servoAngle = 90; // Start near center (0..180 deg)
let lastSentServo = -1; // Tracks last angle sent to avoid duplicate writes
let wasConnected = false; // Detects the frame when Web Serial finishes connecting

// Mouse/touch fallback when no hand is detected
let pointerActive = false;
let pointerX = 0;
let pointerY = 0;

// Web Serial outbound bridge (defined in serialOutBridge.js)
const bridge = new window.SerialOutBridge({
  board: "Arduino Uno R3",
  baudRate: 9600,
  names: ["digitalOut", "servoOut"],
  minSendIntervalMs: 40, // Rate-limits continuous servo updates
});

// Helper that logs every command sent to the Arduino in DevTools Console
function sendDigitalToArduino(state, force = true) {
  const v = state ? 1 : 0;
  console.log(`[PC -> MCU] D ${v}`, { connected: bridge.isConnected, force });
  bridge.setDigital(state, force);
}

function sendServoToArduino(angle, force = false) {
  const clamped = Math.max(0, Math.min(180, Math.round(angle)));
  console.log(`[PC -> MCU] S ${clamped}`, {
    connected: bridge.isConnected,
    force,
  });
  bridge.setServo(clamped, force);
}

// Wire the top toolbar buttons to this sketch
if (typeof window.initSerialOutUI === "function") {
  window.initSerialOutUI(bridge, {
    toggleSim: () => {
      // Step servo through test angles when clicking "Demo Sim"
      servoAngle = (servoAngle + 45) % 181;
      sendServoToArduino(servoAngle, true);
      lastSentServo = servoAngle;
      return true;
    },
  });
}

// Match canvas backing store to window size and Retina/HiDPI scaling
function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = W + "px";
  canvas.style.height = H + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// Left hit zone: toggles digital output (D 0 / D 1)
function getLeftSquare() {
  const size = Math.min(W * 0.24, H * 0.34);
  const x = Math.max(28, W * 0.08);
  const y = Math.max(68, (H - size) * 0.5);
  return { x, y, w: size, h: size };
}

// Right hit zone: vertical slider controlling servo angle (S 0..180)
function getRightBar() {
  const w = Math.max(44, Math.min(70, W * 0.065));
  const h = Math.max(160, H * 0.56);
  const x = W - w - Math.max(28, W * 0.08);
  const y = Math.max(68, (H - h) * 0.5);
  return { x, y, w, h };
}

// Mirror X so hand movement matches the mirrored selfie video
function toScreen(lm) {
  return { x: (1 - lm.x) * W, y: lm.y * H };
}

function insideRect(pt, r) {
  return pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h;
}

async function startCameraAndHands() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
        width: { ideal: 960 },
        height: { ideal: 720 },
      },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    cameraOK = true;
  } catch (err) {
    console.warn("Camera unavailable, using pointer fallback:", err);
    cameraOK = false;
    return;
  }

  try {
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/wasm",
    );
    handLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numHands: MAX_HANDS,
    });
  } catch (err) {
    console.warn("HandLandmarker unavailable:", err);
  }
}

function detectHands() {
  if (!handLandmarker || !cameraOK || video.readyState < 2) return;
  if (video.currentTime === lastVideoTime) return; // Skip duplicate frames
  lastVideoTime = video.currentTime;

  const res = handLandmarker.detectForVideo(video, performance.now());
  hands = res && res.landmarks ? res.landmarks : [];
}

function updateOutboundControls() {
  // Sync current UI state as soon as the serial port opens
  if (bridge.isConnected && !wasConnected) {
    sendDigitalToArduino(digitalState, true);
    sendServoToArduino(servoAngle, true);
    lastSentServo = servoAngle;
  }
  wasConnected = bridge.isConnected;

  const sq = getLeftSquare();
  const bar = getRightBar();

  // Landmark 8 is the index fingertip; fall back to mouse/touch if no hands
  const tips = hands.map((lm) => toScreen(lm[8]));
  if (tips.length === 0 && pointerActive) {
    tips.push({ x: pointerX, y: pointerY });
  }

  // Digital state: true while any fingertip/pointer is inside the left square
  const nextDigital = tips.some((pt) => insideRect(pt, sq));
  if (nextDigital !== digitalState) {
    digitalState = nextDigital;
    sendDigitalToArduino(digitalState, true);
  }

  // Servo angle: map vertical position inside the right bar to 0..180 deg
  const barTip = tips.find((pt) => insideRect(pt, bar));
  if (barTip) {
    const norm = 1 - (barTip.y - bar.y) / bar.h; // 0 at bottom, 1 at top
    servoAngle = Math.max(0, Math.min(180, Math.round(norm * 180)));

    if (servoAngle !== lastSentServo) {
      sendServoToArduino(servoAngle);
      lastSentServo = servoAngle;
    }
  }
}

function drawBackgroundVideo() {
  if (!cameraOK || video.readyState < 2) return;

  ctx.save();
  ctx.translate(W, 0);
  ctx.scale(-1, 1);
  ctx.globalAlpha = 0.42;
  ctx.drawImage(video, 0, 0, W, H);
  ctx.restore();

  // Cool teal tint over the camera feed
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "rgba(60,110,125,0.2)";
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // Vignette to keep the overlays readable
  ctx.save();
  const vg = ctx.createRadialGradient(
    W / 2,
    H / 2,
    Math.min(W, H) * 0.28,
    W / 2,
    H / 2,
    Math.max(W, H) * 0.72,
  );
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.72)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function drawTranslucentZones() {
  const sq = getLeftSquare();
  const bar = getRightBar();

  // Left square: Digital ON/OFF indicator
  ctx.save();
  ctx.fillStyle = digitalState
    ? "rgba(95, 208, 200, 0.32)"
    : "rgba(212, 180, 140, 0.14)";
  ctx.fillRect(sq.x, sq.y, sq.w, sq.h);
  ctx.strokeStyle = digitalState
    ? "rgba(140, 240, 235, 0.9)"
    : "rgba(212, 180, 140, 0.55)";
  ctx.lineWidth = 2;
  ctx.strokeRect(sq.x, sq.y, sq.w, sq.h);

  ctx.fillStyle = "#eafffb";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = 'bold 16px "Courier New", monospace';
  ctx.fillText(
    `D ${digitalState ? 1 : 0}`,
    sq.x + sq.w / 2,
    sq.y + sq.h / 2 - 10,
  );
  ctx.font = '12px "Courier New", monospace';
  ctx.fillText(
    digitalState ? "ON" : "OFF",
    sq.x + sq.w / 2,
    sq.y + sq.h / 2 + 12,
  );
  ctx.restore();

  // Right bar: Servo angle gauge (0..180 deg)
  ctx.save();
  ctx.fillStyle = "rgba(212, 180, 140, 0.12)";
  ctx.fillRect(bar.x, bar.y, bar.w, bar.h);

  const fillH = (servoAngle / 180) * bar.h;
  ctx.fillStyle = "rgba(224, 148, 62, 0.42)";
  ctx.fillRect(bar.x, bar.y + bar.h - fillH, bar.w, fillH);

  ctx.strokeStyle = "rgba(212, 180, 140, 0.65)";
  ctx.lineWidth = 2;
  ctx.strokeRect(bar.x, bar.y, bar.w, bar.h);

  ctx.fillStyle = "#e8d5b0";
  ctx.textAlign = "center";
  ctx.font = '12px "Courier New", monospace';
  ctx.fillText(`S ${servoAngle}°`, bar.x + bar.w / 2, bar.y - 14);
  ctx.restore();
}

function drawSkeleton() {
  if (hands.length === 0) return;

  ctx.save();
  ctx.shadowColor = "rgba(95,208,200,0.9)";
  ctx.shadowBlur = 14;

  for (const lm of hands) {
    const pts = lm.map(toScreen);

    ctx.strokeStyle = "rgba(140,240,235,0.95)";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    for (const [a, b] of SKELETON) {
      ctx.beginPath();
      ctx.moveTo(pts[a].x, pts[a].y);
      ctx.lineTo(pts[b].x, pts[b].y);
      ctx.stroke();
    }

    for (let i = 0; i < pts.length; i++) {
      const r = i === 8 ? 7 : i === 0 ? 6 : 3.6;
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, r, 0, Math.PI * 2);
      if (i === 8) ctx.fillStyle = "#eafffb";
      else if (i === 0) ctx.fillStyle = "#b8f0ea";
      else ctx.fillStyle = "rgba(95,208,200,0.85)";
      ctx.fill();
    }
  }
  ctx.restore();
}

function loop() {
  requestAnimationFrame(loop);

  detectHands();
  updateOutboundControls();

  ctx.fillStyle = "#0a0c0e";
  ctx.fillRect(0, 0, W, H);

  drawBackgroundVideo();
  drawTranslucentZones();
  drawSkeleton();
}

window.addEventListener("resize", resize);
canvas.addEventListener("pointermove", (e) => {
  pointerActive = true;
  pointerX = e.clientX;
  pointerY = e.clientY;
});
canvas.addEventListener("pointerleave", () => {
  pointerActive = false;
});
window.addEventListener(
  "pointerdown",
  () => {
    if (!cameraOK) startCameraAndHands();
  },
  { once: true },
);

resize();
startCameraAndHands();
requestAnimationFrame(loop);
