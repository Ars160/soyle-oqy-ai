export function ownClass(w) {
  return (
    w.classes.find((c) =>
      w.members.some(
        (m) => m.class_id === c.id && m.student_id === w.profile.id,
      ),
    ) || null
  );
}
export function ownWords(w) {
  return w.vocabulary.filter((v) => v.student_id === w.profile.id);
}
export function practiceWords(w, mode = "study") {
  return ownWords(w).filter((v) =>
    mode === "review" ? wordMastered(w, v) : !wordMastered(w, v),
  );
}
export function missingWords(words, answer) {
  const normal = (s) =>
    String(s)
      .normalize("NFC")
      .toLocaleLowerCase("kk")
      .replace(/[^\p{L}\p{N}\s-]/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  const text = normal(answer),
    tokens = text.split(" ");
  return words.filter((v) => {
    const word = normal(v.word);
    return word.includes(" ")
      ? !text.includes(word)
      : !tokens.some((t) => t.startsWith(word));
  });
}
export function wordMastered(w, word) {
  return (
    word.status === "mastered" ||
    (w.wordProgress || []).some(
      (p) => p.vocabulary_id === word.id && p.mastered,
    )
  );
}
export function classLevels(w) {
  const c = ownClass(w);
  const custom = (w.levels || [])
    .filter((l) => l.class_id === c?.id)
    .sort((a, b) => a.min_points - b.min_points);
  if (custom.length) return custom;
  const thresholds = {
    1: [0, 20, 50, 90, 150],
    2: [0, 30, 70, 120, 200],
    3: [0, 40, 90, 150, 250],
    4: [0, 50, 110, 180, 300],
  }[c?.grade || 1];
  return [
    "Алғашқы қадам",
    "Ізденуші",
    "Сөз жинаушы",
    "Әңгімеші",
    "Сөз шебері",
  ].map((title, i) => ({
    id: "default-" + i,
    title,
    min_points: thresholds[i],
    description: `${c?.grade || 1}-сыныптың ${i + 1}-деңгейі`,
  }));
}
export function studentSummary(w) {
  const me = (w.leaderboard || []).find((p) => p.student_id === w.profile.id);
  const points = Number(me?.points || 0);
  const levels = classLevels(w);
  const earned = levels.filter((l) => l.min_points <= points);
  const current = earned.at(-1) || null;
  const next = levels.find((l) => l.min_points > points) || null;
  const base = current?.min_points || 0;
  return {
    points,
    place: me?.place ?? null,
    levels,
    current,
    next,
    percent: next
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(((points - base) / (next.min_points - base)) * 100),
          ),
        )
      : 100,
    mastered: ownWords(w).filter((v) => wordMastered(w, v)).length,
    pending: (w.rewards || []).filter(
      (r) => r.student_id === w.profile.id && r.status === "pending",
    ),
  };
}
