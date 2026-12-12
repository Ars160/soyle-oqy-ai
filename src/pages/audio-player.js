import { icon } from "./design.js";
const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function audioPlayer(
  id,
  duration = 0,
  { src = "", title = "Оқу жазбасы" } = {},
) {
  const seconds = Math.max(0, Number(duration) || 0);
  return `<section class="recording-player" data-recording="${escape(id)}" data-audio-source="${escape(src)}" data-duration="${seconds}" aria-label="Оқу жазбасының плеері"><audio preload="none" ${src ? `src="${escape(src)}"` : ""}></audio><button type="button" class="recording-toggle" data-player-toggle aria-label="Жазбаны тыңдау">${icon("play")}</button><div class="recording-track"><div class="recording-heading"><strong>${escape(title)}</strong><span class="recording-time"><span data-player-current>0:00</span><span aria-hidden="true"> / </span><span data-player-total>${audioTime(seconds)}</span></span></div><input type="range" data-player-seek min="0" max="100" step="0.1" value="0" disabled aria-label="Жазбадағы орынды таңдау"><span class="recording-status" data-player-status role="status"></span></div><button type="button" class="recording-rate" data-player-rate aria-label="Ойнату жылдамдығы: 1 есе">1×</button></section>`;
}
export function audioTime(seconds) {
  const n = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
}
export function installAudioPlayers(root, getSource, onError) {
  const update = (audio) => {
    const player = audio.closest(".recording-player");
    if (!player) return;
    const total =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : Number(player.dataset.duration) || 0;
    player.querySelector("[data-player-current]").textContent = audioTime(
      audio.currentTime,
    );
    player.querySelector("[data-player-total]").textContent = audioTime(total);
    const seek = player.querySelector("[data-player-seek]");
    seek.disabled = !total || audio.readyState === 0;
    seek.value = total ? Math.min(100, (audio.currentTime / total) * 100) : 0;
    seek.style.setProperty("--played", seek.value + "%");
    const button = player.querySelector("[data-player-toggle]");
    button.innerHTML = audio.paused
      ? icon("play")
      : '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zm6 0h4v14h-4z"/></svg>';
    button.setAttribute(
      "aria-label",
      audio.paused ? "Жазбаны тыңдау" : "Кідірту",
    );
    player.classList.toggle("is-playing", !audio.paused);
  };
  for (const type of [
    "timeupdate",
    "loadedmetadata",
    "durationchange",
    "play",
    "pause",
    "ended",
  ])
    root.addEventListener(
      type,
      (e) => {
        if (e.target.matches("audio")) update(e.target);
      },
      true,
    );
  root.addEventListener("click", async (e) => {
    const button = e.target.closest("[data-player-toggle],[data-player-rate]");
    if (!button) return;
    const player = button.closest(".recording-player"),
      audio = player.querySelector("audio"),
      status = player.querySelector("[data-player-status]");
    if (button.hasAttribute("data-player-rate")) {
      const rates = [1, 1.25, 1.5, 2];
      audio.playbackRate =
        rates[(rates.indexOf(audio.playbackRate) + 1) % rates.length];
      audio.defaultPlaybackRate = audio.playbackRate;
      button.textContent = audio.playbackRate + "×";
      button.setAttribute(
        "aria-label",
        "Ойнату жылдамдығы: " + audio.playbackRate + " есе",
      );
      return;
    }
    if (!audio.paused) {
      audio.pause();
      return;
    }
    button.disabled = true;
    status.textContent = "Жүктелуде…";
    try {
      if (!audio.getAttribute("src")) {
        const url =
          player.dataset.audioSource ||
          (await getSource(player.dataset.recording));
        if (!player.isConnected) return;
        audio.src = url;
      }
      root.querySelectorAll(".recording-player audio").forEach((other) => {
        if (other !== audio) other.pause();
      });
      await audio.play();
      status.textContent = "";
    } catch (error) {
      if (player.isConnected) {
        status.textContent = "Жазба ашылмады. Қайта басып көріңіз.";
        audio.removeAttribute("src");
        audio.load();
        onError?.(error, button);
      }
    } finally {
      button.disabled = false;
      update(audio);
    }
  });
  root.addEventListener("input", (e) => {
    if (!e.target.matches("[data-player-seek]")) return;
    const player = e.target.closest(".recording-player"),
      audio = player.querySelector("audio");
    const total =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : Number(player.dataset.duration) || 0;
    if (total && audio.readyState > 0) {
      audio.currentTime = (Number(e.target.value) / 100) * total;
      update(audio);
    }
  });
}
