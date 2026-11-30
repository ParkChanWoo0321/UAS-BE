const number = new Intl.NumberFormat("ko-KR");
const stages = {
  disabled: "꺼짐",
  patrol_waiting: "순찰 시작 대기",
  camera_waiting: "카메라 입력 대기",
  no_camera_frames: "수신된 카메라 프레임 없음",
  analyzing: "카메라 영상 분석 중",
  analysis_incomplete: "카메라 분석 미완료",
  no_detection: "선박 감지 없음",
  detected: "선박 감지 · 저장 기록 없음",
  recording: "영상 녹화 중",
  saved: "영상 저장 완료",
  storage_error: "저장 실패",
  camera_error: "카메라 처리 오류",
  patrol_ended: "순찰 종료",
  patrol_not_reached: "순찰 단계 미도달",
  archive_only: "영상 촬영 완료 · 보관 기록 없음",
};

export function renderCaptureStatus(panel, diagnostics, { enabled, captures } = {}) {
  const result = Array.isArray(captures);
  const videoCount = result ? captures.filter(item => item.has_video).length : diagnostics?.videos;
  let stage = diagnostics?.stage;
  const saveErrors = diagnostics?.save_errors;
  if (result && videoCount && saveErrors) stage = "partial_save";
  else if ((result || stage === "patrol_ended") && videoCount) stage = "saved";
  else if (result && stage === "saved") stage = "archive_only";
  else if (result && stage === "patrol_waiting") stage = "patrol_not_reached";
  else if (stage === "patrol_ended" && diagnostics.analyses && !diagnostics.detections) stage = "no_detection";
  else if (!stage && !result && enabled !== undefined) stage = enabled ? "patrol_waiting" : "disabled";
  const label = panel.querySelector("[data-capture-stage]");
  const text = stage === "partial_save"
    ? "영상 " + number.format(videoCount) + "건 저장 · 저장 실패 " + number.format(saveErrors) + "회"
    : stages[stage] || (result ? "카메라 진단 기록 없음" : "확인 중");
  if (label.textContent !== text) label.textContent = text;
  panel.dataset.captureStage = stage || "";
  const details = [];
  if (diagnostics && Number.isInteger(diagnostics.frames)) {
    details.push("프레임 " + number.format(diagnostics.frames), "감지 프레임 " + number.format(diagnostics.detections || 0));
  }
  if (stage !== "partial_save") {
    if (Number.isInteger(videoCount)) details.push("영상 " + number.format(videoCount) + "건");
    if (saveErrors) details.push("저장 실패 " + number.format(saveErrors) + "회");
  }
  const summary = panel.querySelector("[data-capture-counts]");
  const value = details.join(" · ");
  if (summary.textContent !== value) summary.textContent = value;
}
