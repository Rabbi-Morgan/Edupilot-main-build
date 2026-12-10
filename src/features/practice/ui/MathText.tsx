// Question text with maths between $ signs rendered by KaTeX (on the server).
// Plain parts are React text, so nothing a writer types can become HTML; only KaTeX's own
// escaped output is inserted as HTML.
import { mathHtml, splitMath } from "../math";

export function MathText({ text }: { text: string }) {
  return (
    <>
      {splitMath(text).map((part, i) =>
        part.math ? <span key={i} dangerouslySetInnerHTML={{ __html: mathHtml(part.text) }} /> : <span key={i}>{part.text}</span>,
      )}
    </>
  );
}
