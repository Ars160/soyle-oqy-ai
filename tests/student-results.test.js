import test from "node:test";
import assert from "node:assert/strict";
import {
  readingChange,
  studentReadingResults,
  studentReadingDetail,
} from "../src/pages/student-results.js";
import { readingHistory } from "../src/pages/progress-reading.js";
const esc = (s) =>
  String(s ?? "")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
function fixture() {
  return {
    profile: { id: "a" },
    tasks: [
      {
        id: "t",
        kind: "read",
        title: "Менің отбасым",
        content: "Біздің отбасымыз тату",
      },
      { id: "other", kind: "read", title: "Басқа мәтін", content: "Күн жылы" },
      { id: "speak", kind: "speak", title: "Менің әңгімем" },
    ],
    submissions: [
      {
        id: "new",
        student_id: "a",
        task_id: "t",
        transcript: "Біздің отбасымыз тату",
        duration: 30,
        created_at: "2026-12-11T10:00:00Z",
      },
      {
        id: "old",
        student_id: "a",
        task_id: "t",
        transcript: "Біздің отбасымыз тату",
        duration: 60,
        created_at: "2026-12-10T10:00:00Z",
      },
      {
        id: "private",
        student_id: "b",
        task_id: "t",
        transcript: "PrivateOtherStudent",
        duration: 30,
        created_at: "2026-12-12",
      },
    ],
    reviews: [
      {
        submission_id: "new",
        corrected_text: "Біздің отбасымыз тату",
        feedback: "<Good feedback>",
        updated_at: "2026-12-12T19:15:00Z",
      },
    ],
    measurements: [],
  };
}
test("child reading results explain latest work and separate teacher review from points", () => {
  const w = fixture(),
    html = studentReadingResults(w, { esc });
  assert.match(html, /Мен қалай оқып жүрмін/);
  assert.match(html, /3<\/strong> сөз/);
  assert.match(html, /30 секундта оқыдым/);
  assert.match(html, /Болжам:.*шамамен 6 сөз/);
  assert.match(html, /&lt;Good feedback&gt;/);
  assert.match(html, /Соңғы тексеру:/);
  assert.match(html, /datetime="2026-12-12T19:15:00.000Z"/);
  assert.match(html, /00:15/);
  assert.match(html, /3 сөз\/мин жылдамырақ/);
  assert.match(html, /Рейтинг ұпайын мұғалім бөлек/);
  assert.match(html, /page:reading-result:old/);
  assert.doesNotMatch(
    html,
    /PrivateOtherStudent|Орташа мәтін сәйкестігі|4-сынып оқу жылдамдығының нормасы/,
  );
  assert.deepEqual(readingChange(readingHistory(w, "a")), {
    previous: 3,
    current: 6,
    delta: 3,
  });
});
test("different texts are not presented as an improvement comparison", () => {
  const w = fixture();
  w.submissions[1].task_id = "other";
  assert.equal(readingChange(readingHistory(w, "a")), null);
  w.submissions[0].transcript = "";
  w.reviews = [];
  const html = studentReadingResults(w, { esc });
  assert.match(html, /Жазбаң сақталды/);
  assert.doesNotMatch(html, /0<\/strong> сөз\/мин/);
  assert.doesNotMatch(html, /Соңғы тексеру:/);
});
test("empty state, speaking feedback and manual monthly readings remain accessible", () => {
  const w = fixture();
  w.submissions = [
    {
      id: "s",
      student_id: "a",
      task_id: "speak",
      created_at: "2026-12-11",
      transcript: "Менің әңгімем",
    },
  ];
  w.reviews = [];
  w.measurements = [
    { student_id: "a", school_year: 2026, month: 10, wpm: 40 },
    { student_id: "b", school_year: 2026, month: 10, wpm: 299 },
  ];
  const html = studentReadingResults(w, { esc });
  assert.match(html, /Алғашқы оқу нәтижең алда/);
  assert.match(html, /page:reading-result:s/);
  assert.match(html, /40 сөз\/мин/);
  assert.doesNotMatch(html, /299 сөз/);
  const detail = studentReadingDetail(w, "s", { esc });
  assert.match(detail, /Менің әңгімем/);
  assert.match(detail, /Мұғалімнің кеңесі/);
  assert.doesNotMatch(detail, /Оқу жылдамдығым/);
  w.reviews=[{submission_id:'s',updated_at:'2026-12-12T19:15:00Z',feedback:'Жақсы'}];
  assert.match(studentReadingDetail(w,'s',{esc}),/Соңғы тексеру:.*00:15/);
  w.reviews[0].updated_at='invalid';
  assert.doesNotMatch(studentReadingDetail(w,'s',{esc}),/Соңғы тексеру:|Invalid Date/);
  assert.match(
    studentReadingDetail(fixture(), "private", { esc }),
    /Жұмыс табылмады/,
  );
});
