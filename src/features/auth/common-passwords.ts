// Passwords too common to allow (brief: "reject the 1,000 most common passwords").
//
// Passwords shorter than 10 characters are already refused, so only the common ones of 10 or
// more characters matter. They are almost all one of three shapes, checked below:
//   1. a listed password (COMMON), e.g. "1234567890", "qwertyuiop", "iloveyou12";
//   2. a common word with digits or symbols added, e.g. "password123", "Welcome@2024", "jesus12345";
//   3. one character repeated, or a run of digits or keyboard letters, e.g. "aaaaaaaaaa", "0987654321".
// To use a published list instead (e.g. a top-10,000 file), add its 10+ character entries to
// COMMON. Everything is compared in lower case.

const COMMON = new Set([
  "1234567890", "0123456789", "0987654321", "9876543210", "12345678910", "123456789a", "1234567890a",
  "1q2w3e4r5t", "1q2w3e4r5t6y", "q1w2e3r4t5", "1qaz2wsx3edc", "zaq12wsxcde3", "qazwsxedcrfv", "1qazxsw23edc",
  "qwertyuiop", "asdfghjkl;", "zxcvbnm,./", "qwerty1234", "qwerty12345", "qwerty123456", "qwertyuiop123",
  "asdfghjkl1", "asdfasdfasdf", "abcdefghij", "abcdefghijk", "abcd123456", "abc1234567", "a1b2c3d4e5",
  "iloveyou12", "iloveyou123", "iloveyou1234", "iloveyou!!", "loveyou1234", "mypassword", "mypassword1",
  "passw0rd123", "p@ssw0rd123", "p@ssword123", "pa55word123", "password!!", "letmein1234", "trustno1234",
  "welcome2024", "welcome2025", "welcome2026", "changeme123", "default1234", "administrator", "admin12345",
  "superman123", "batman12345", "spiderman1", "football123", "baseball123", "basketball", "basketball1",
  "liverpool1", "chelsea1234", "arsenal1234", "manchester", "manchesterunited", "barcelona1", "realmadrid",
  "sunshine123", "princess123", "starwars123", "pokemon1234", "michael123", "jennifer123", "charlie123",
  "computer123", "internet123", "1234qwerasdf", "1q2w3e4r5t6y7u", "11111111111", "123123123123",
  "123412341234", "1234512345", "1122334455", "1212121212", "1111122222", "5555555555", "7777777777",
  "0000000000", "1111111111", "2222222222", "9999999999", "6969696969", "iloveyou2", "loveme1234",
  "goodluck123", "blessed123", "blessing123", "godisgood1", "godisgood123", "jesuslovesme", "jesusislord",
  "jesuschrist", "thankyoujesus", "favour1234", "victory123", "nigeria123", "nigeria1234", "lagos12345",
  "naija12345", "school1234", "school12345", "teacher123", "student123", "edupilot123", "wakefield1",
  "wakefield123", "password2024", "password2025", "password2026", "secret1234", "whatever123",
  "freedom123", "monkey12345", "dragon12345", "shadow12345", "master12345", "qwerty7890", "asdf123456",
]);

// Common words people pad with digits or symbols to reach a length rule.
const COMMON_WORDS = [
  "password", "passw0rd", "p@ssword", "p@ssw0rd", "qwerty", "iloveyou", "welcome", "admin", "letmein",
  "football", "monkey", "dragon", "sunshine", "princess", "master", "shadow", "superman", "batman",
  "trustno1", "abc123", "jesus", "blessed", "blessing", "nigeria", "lagos", "school", "teacher", "student",
  "changeme", "secret", "computer", "edupilot", "wakefield", "login", "hello", "freedom", "michael",
  "charlie", "jennifer", "liverpool", "chelsea", "arsenal", "football", "baseball", "soccer", "love",
];

const KEYBOARD_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm", "1234567890", "0987654321", "abcdefghijklmnopqrstuvwxyz"];

export function isCommonPassword(lowerCase: string): boolean {
  const p = lowerCase.trim();
  if (COMMON.has(p)) return true;
  // 2. a common word with only digits and symbols around it.
  const core = p.replace(/^[\d\W_]+|[\d\W_]+$/g, "");
  if (COMMON_WORDS.includes(core)) return true;
  // 3. one character repeated, or a straight run along a keyboard row or the alphabet.
  if (new Set(p).size <= 2) return true;
  return KEYBOARD_ROWS.some((row) => row.includes(p) || (row + row).includes(p));
}
