export const words = (text) =>
  String(text)
    .toLocaleLowerCase("kk-KZ")
    .match(/[а-яәғқңөұүһіёa-z]+/giu) || [];
export function analyse(original, spoken, duration) {
  const a = words(original),
    b = words(spoken),
    dp = Array.from(
      { length: a.length + 1 },
      () => new Uint16Array(b.length + 1),
    );
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
  let i = a.length,
    j = b.length,
    steps = [];
  while (i || j) {
    if (i && j && a[i - 1] === b[j - 1]) {
      steps.push({ type: "correct", word: a[--i] });
      j--;
    } else if (i && j && dp[i][j] === dp[i - 1][j - 1] + 1) {
      steps.push({ type: "wrong", word: a[--i], heard: b[--j] });
    } else if (j && dp[i][j] === dp[i][j - 1] + 1) {
      steps.push({ type: "extra", heard: b[--j] });
    } else steps.push({ type: "skip", word: a[--i] });
  }
  steps.reverse();
  const last = steps.findLastIndex((s) =>
    ["correct", "wrong"].includes(s.type),
  );
  steps.forEach((s, k) => {
    if (s.type === "skip" && k > last) s.type = "unread";
  });
  const correct = steps.filter((s) => s.type === "correct").length,
    errors = steps.filter((s) =>
      ["wrong", "skip", "extra"].includes(s.type),
    ).length;
  return {
    correct,
    errors,
    accuracy: Math.round((correct / Math.max(1, correct + errors)) * 1000) / 10,
    wpm: Math.round((b.length * 60) / Math.max(1, duration)),
    steps,
  };
}
