// Shortcut for the installed school's teacher@example.com account.
// It changes only the submitted identifier, not authentication or role.
const teacherAlias = "teacher";
const teacherEmail = "teacher@example.com";

export function teacherLoginAlias(email) {
  return email?.toLowerCase() === teacherEmail ? teacherAlias : null;
}

export function resolveLoginEmail(value) {
  const login = value.trim();
  if (login.includes("@")) return login;
  if (login.toLowerCase() === teacherAlias) return teacherEmail;
  return login + "@students.soyle.invalid";
}
