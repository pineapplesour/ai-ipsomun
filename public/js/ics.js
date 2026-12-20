// "매주 다시 보기" 캘린더 파일(.ics). 매주 월요일 오전 9시에 점검 링크를 띄운다.

function pad(n) {
  return String(n).padStart(2, "0");
}

function nextMonday9(now = new Date()) {
  const d = new Date(now);
  const add = (8 - d.getDay()) % 7 || 7;
  d.setDate(d.getDate() + add);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T090000`;
}

export function weeklyIcs({ title, url }) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ai-ipsomun//KO",
    "BEGIN:VEVENT",
    `UID:${Date.now()}@ai-ipsomun`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART;TZID=Asia/Seoul:${nextMonday9()}`,
    "DURATION:PT10M",
    "RRULE:FREQ=WEEKLY;BYDAY=MO",
    `SUMMARY:${title}`,
    `DESCRIPTION:이번 주 AI 답이 바뀌었는지 확인해요. ${url}`,
    `URL:${url}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n");
}

export function downloadIcs(opts) {
  const blob = new Blob([weeklyIcs(opts)], { type: "text/calendar;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "ai-ipsomun-weekly.ics";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 0);
}
