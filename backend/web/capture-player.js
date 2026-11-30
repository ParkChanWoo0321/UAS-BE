const dialog = document.getElementById("capture-dialog");
const player = document.getElementById("capture-player");
const download = document.getElementById("capture-download");
const title = document.getElementById("capture-player-title");

export function openCaptureVideo(item) {
  player.src = "/api/captures/" + item.run_id + "/" + item.id + "/video";
  title.textContent = item.video_name || "순찰 영상";
  download.href = player.src;
  const filename = item.video_name?.replace(/[<>:"\/\\|?*]+/g, "-").replace(/\.webm$/i, "").replace(/[. ]+$/, "");
  download.download = filename
    ? filename + ".webm"
    : "patrol-" + item.run_id + "-" + item.id + ".webm";
  dialog.showModal();
}

dialog.addEventListener("close", () => {
  player.pause();
  player.removeAttribute("src");
  player.load();
});
window.addEventListener("hashchange", () => {
  if (dialog.open) dialog.close();
});
