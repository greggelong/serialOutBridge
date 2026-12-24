(() => {
  class SerialOutBridge {
    static direction = "PC_TO_MCU";

    constructor({
      board = "Arduino Uno R3",
      baudRate = 9600,
      names = ["digitalOut", "pwmOut", "servoOut"],
      minSendIntervalMs = 35,
    } = {}) {
      this.direction = "PC_TO_MCU";
      this.board = board;
      this.baudRate = baudRate;
      this.names = [...names];
      this.minSendIntervalMs = minSendIntervalMs;

      this.port = null;
      this.writer = null;
      this.readerActive = false;
      this.writeQueue = Promise.resolve();
      this.isConnected = false;

      this.lastSent = {};
      this.lastCommand = "";
      this.lastAck = "";
      this.lastSentByKey = new Map();
      this.onStatus = null;
    }

    _notify(msg) {
      if (typeof this.onStatus === "function") {
        this.onStatus(msg);
      }
    }

    setVariableNames(rawList) {
      const cleaned = (Array.isArray(rawList) ? rawList : [])
        .map((s) => String(s).trim())
        .filter(Boolean);
      if (cleaned.length > 0) {
        this.names = cleaned;
      }
    }

    applyConfig(cfg = {}) {
      if (cfg.board) this.board = cfg.board;
      if (cfg.baudRate) this.baudRate = Number(cfg.baudRate);
      if (Array.isArray(cfg.variables) && cfg.variables.length > 0) {
        this.setVariableNames(cfg.variables);
      }
    }

    toConfigObject() {
      return {
        direction: this.direction,
        board: this.board,
        baudRate: this.baudRate,
        variables: [...this.names],
      };
    }

    async connect(baudOverride) {
      if (!("serial" in navigator)) {
        this._notify("PC -> MCU Error: Web Serial unavailable");
        return false;
      }
      if (baudOverride) this.baudRate = Number(baudOverride);

      try {
        this.port = await navigator.serial.requestPort();
        await this.port.open({ baudRate: this.baudRate });
        this.writer = this.port.writable.getWriter();
        this.isConnected = true;
        this._notify(`PC -> MCU LIVE (${this.board} @ ${this.baudRate})`);
        this._readAckLoop().catch(() => {});
        return true;
      } catch (err) {
        this._notify(`PC -> MCU Error: ${err.message || err}`);
        return false;
      }
    }

    async disconnect() {
      this.isConnected = false;
      try {
        if (this.writer) {
          this.writer.releaseLock();
          this.writer = null;
        }
        if (this.port) {
          await this.port.close();
          this.port = null;
        }
      } finally {
        this._notify("PC -> MCU Disconnected");
      }
    }

    async _readAckLoop() {
      if (this.readerActive) return;
      this.readerActive = true;
      const decoder = new TextDecoder();
      let buf = "";

      try {
        while (this.port && this.port.readable && this.isConnected) {
          const reader = this.port.readable.getReader();
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buf += decoder.decode(value, { stream: true });
              const lines = buf.split("\n");
              buf = lines.pop() || "";
              for (const line of lines) {
                const clean = line.trim();
                if (!clean) continue;
                this.lastAck = clean;
                this._notify(`PC -> MCU LIVE | ${clean}`);
              }
            }
          } finally {
            reader.releaseLock();
          }
        }
      } finally {
        this.readerActive = false;
      }
    }

    send(cmd, { throttleKey = null, force = false } = {}) {
      const clean = String(cmd || "").trim();
      if (!clean) return;

      const now = performance.now();
      if (throttleKey && !force) {
        const prev = this.lastSentByKey.get(throttleKey) || 0;
        if (now - prev < this.minSendIntervalMs) return;
        this.lastSentByKey.set(throttleKey, now);
      }

      this.lastCommand = clean;
      if (!this.isConnected || !this.writer) return;

      const bytes = new TextEncoder().encode(`${clean}\n`);
      this.writeQueue = this.writeQueue
        .then(() => this.writer.write(bytes))
        .catch((err) =>
          this._notify(`PC -> MCU TX Error: ${err.message || err}`),
        );
    }

    setDigital(state, force = true) {
      const v = state ? 1 : 0;
      this.lastSent.digital = v;
      this.send(`D ${v}`, { throttleKey: "digital", force });
    }

    setPwm(value, force = false) {
      const v = Math.max(0, Math.min(255, Math.round(value)));
      this.lastSent.pwm = v;
      this.send(`P ${v}`, { throttleKey: "pwm", force });
    }

    setServo(angle, force = false) {
      const a = Math.max(0, Math.min(180, Math.round(angle)));
      this.lastSent.servo = a;
      this.send(`S ${a}`, { throttleKey: "servo", force });
    }
  }

  window.SerialOutBridge = SerialOutBridge;
})();
