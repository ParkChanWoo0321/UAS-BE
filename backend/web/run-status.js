export const phases = {
  launching: "시작 중", waiting: "PX4 연결 대기", arming: "시동 요청 중", takeoff: "이륙 중",
  transition: "고정익 전환 중", cruise: "고정익 순항 중", patrol: "순찰 중", returning: "귀환 중",
  landed: "착륙 완료", disarmed: "시동 해제", failsafe: "안전 모드",
  signal_lost: "PX4 신호 끊김", status_delayed: "비행 상태 갱신 대기",
  stopping: "종료 중", stopped: "종료됨", failed: "실행 실패",
  interrupted: "연결 끊김",
};
export const goodPhases = new Set(["takeoff", "transition", "cruise", "patrol", "returning", "landed"]);
export const badPhases = new Set(["failsafe", "signal_lost", "failed", "interrupted"]);
