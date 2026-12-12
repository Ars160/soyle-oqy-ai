import { icon } from "./design.js";
import {
  ownClass,
  ownWords,
  studentSummary,
} from "../services/student-model.js";
export function studentProfile(w, { esc }) {
  const c = ownClass(w),
    s = studentSummary(w),
    initial = Array.from(w.profile.full_name || "О")[0];
  const info = (label, value) =>
    `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`;
  return `<div class="student-profile"><div class="learner-heading"><h1>Менің профилім</h1><p>Бұл — сенің оқу аккаунтың.</p></div><section class="profile-identity"><span class="profile-avatar">${esc(initial)}</span><div><h2>${esc(w.profile.full_name)}</h2><p>${c ? `${esc(c.name)} · ${c.grade}-сынып` : "Сыныпқа әлі тіркелмегенсің"}</p></div><span class="class-pill">Оқушы</span></section><div class="student-profile-grid"><section class="profile-info"><h2>Мен туралы</h2><dl>${info("Аты-жөнім", w.profile.full_name)}${info("Сыныбым", c ? `${c.name} · ${c.grade}-сынып` : "Әзірге белгіленбеген")}${info("Кіру логинім", w.login || "Мұғалім берген логин")}</dl><p class="field-hint">Атың немесе сыныбың қате болса, мұғалімге хабарлас.</p></section><section class="profile-progress"><span class="tile-icon">${icon("award")}</span><h2>${esc(s.current?.title || "Алғашқы қадам")}</h2><p>Қазіргі деңгейім</p><progress max="100" value="${s.percent}" aria-label="Келесі деңгейге жету"></progress><p>${s.next ? `Келесі деңгейге тағы ${s.next.min_points - s.points} ұпай` : "Барлық деңгейге жеттің!"}</p><button type="button" data-action="page:awards" class="outline">Жетістіктерімді көру ${icon("arrow")}</button></section></div><section class="profile-summary"><div><strong>${w.learningReady ? s.points : "—"}</strong><span>Бекітілген ұпай</span></div><div><strong>${s.mastered}/${ownWords(w).length}</strong><span>Меңгерген сөзім</span></div><div><strong>${w.submissions.filter((r) => r.student_id === w.profile.id).length}</strong><span>Орындаған тапсырмам</span></div></section><div class="profile-footer"><button type="button" data-action="page:home" class="outline">Сыныбыма оралу</button><button type="button" data-action="logout" class="profile-logout">${icon("logout")} Аккаунттан шығу</button></div></div>`;
}
