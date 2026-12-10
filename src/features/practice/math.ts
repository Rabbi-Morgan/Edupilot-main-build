// Maths in question text (owner's choice, S15: KaTeX). Writers put maths between dollar
// signs: "Simplify $\frac{6}{8}$". Everything outside the dollars is plain text.
// KaTeX renders on the server, so pupils' phones get finished HTML and no script.
import katex from "katex";

export type TextPart = { math: boolean; text: string };

// "a $x^2$ b" → [{a }, {x^2, math}, { b}]. "\$" is a real dollar sign (₦ prices use ₦).
export function splitMath(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let current = "";
  let inMath = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\" && text[i + 1] === "$") {
      current += "$";
      i++;
    } else if (ch === "$") {
      if (current) parts.push({ math: inMath, text: current });
      current = "";
      inMath = !inMath;
    } else {
      current += ch;
    }
  }
  if (inMath) return [{ math: false, text }]; // unclosed: show as typed (checkMath reports it)
  if (current) parts.push({ math: false, text: current });
  return parts;
}

// Null when every $…$ part is valid maths, otherwise what to tell the writer.
export function mathProblem(text: string): string | null {
  const dollars = text.replace(/\\\$/g, "").split("$").length - 1;
  if (dollars % 2 === 1) return "a $ sign is not closed";
  for (const part of splitMath(text)) {
    if (!part.math) continue;
    try {
      katex.renderToString(part.text, { throwOnError: true });
    } catch {
      return `the maths "${part.text}" could not be read`;
    }
  }
  return null;
}

// HTML for one maths part. KaTeX escapes everything it outputs.
export function mathHtml(tex: string): string {
  return katex.renderToString(tex, { throwOnError: false, output: "htmlAndMathml" });
}
