export function validStudentLogin(value) {
  return typeof value === "string" && /^s[a-z0-9_-]{3,30}$/.test(value);
}

export const PASSWORD_MIN = 8;
export function validatePassword(value) {
  if (
    typeof value !== "string" ||
    value.length < PASSWORD_MIN ||
    value.length > 128
  )
    throw new Error("Құпиясөз 8–128 таңбадан тұруы керек.");
  return value;
}
export function validateName(value, max = 120) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > max ||
    !/[\p{L}\p{N}]/u.test(value)
  )
    throw new Error(`Атауын дұрыс енгізіңіз (1–${max} таңба).`);
  return value.trim().normalize("NFC");
}
