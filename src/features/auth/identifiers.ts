// What a person may type in "Username, email or School ID", and what a username may be.
// Pure functions: tested in tests/auth-passwords.test.ts.

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function normaliseUsername(username: string): string {
  return username.trim().toLowerCase();
}

// 3 to 30 letters, digits, dots, dashes or underscores. Never "@", so a username can never be
// mistaken for an email address on the sign-in form.
export function usernameProblem(username: string): string | null {
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
    return "Usernames have 3 to 30 letters, numbers, dots, dashes or underscores (no spaces).";
  }
  return null;
}

// A starting username from an email address: the part before "@", cleaned up. The caller adds a
// number when the school already has it (src/features/users/usernames.ts).
export function usernameFromEmail(email: string): string {
  const base = normaliseEmail(email).split("@")[0].replace(/[^a-z0-9._-]/g, "").slice(0, 26);
  return base.length >= 3 ? base : `${base}.user`;
}

// "@" means an email; anything else may be a username or a pupil's School ID.
export function identifierKind(identifier: string): "email" | "username-or-school-id" | "empty" {
  const value = identifier.trim();
  if (!value) return "empty";
  return value.includes("@") ? "email" : "username-or-school-id";
}
