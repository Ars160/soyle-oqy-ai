export class AudioRecorder {
  async start(onTick, onStop, { maxSeconds = 120, countdown = 0 } = {}) {
    this.cancelled = false;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      throw new Error("Микрофон үшін HTTPS немесе localhost қажет.");
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (this.cancelled) {
      this.cleanup();
      return false;
    }
    try {
      const mime = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"].find(
        (m) => MediaRecorder.isTypeSupported(m),
      );
      this.recorder = new MediaRecorder(
        this.stream,
        mime ? { mimeType: mime } : undefined,
      );
      const chunks = [];
      this.recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      this.recorder.onstop = () => {
        this.cleanup();
        onStop(
          new Blob(chunks, { type: this.recorder.mimeType }),
          Math.max(1, Math.round((performance.now() - this.started) / 1000)),
        );
      };
      for (let n = countdown; n > 0; n--) {
        onTick(-n);
        await new Promise((r) => setTimeout(r, 1000));
        if (this.cancelled) {
          this.cleanup();
          return false;
        }
      }
      this.started = performance.now();
      this.recorder.start();
      this.timer = setInterval(() => {
        const seconds = Math.floor((performance.now() - this.started) / 1000);
        onTick(seconds);
        if (seconds >= maxSeconds) this.stop();
      }, 200);
      return true;
    } catch (e) {
      this.cleanup();
      throw e;
    }
  }
  stop() {
    this.cancelled = true;
    if (this.recorder?.state === "recording") this.recorder.stop();
    else this.cleanup();
  }
  cleanup() {
    clearInterval(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
  }
}
