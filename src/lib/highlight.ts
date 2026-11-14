/** Light syntax colouring for the read-only "Sumber" (source) view. */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const inline = (s: string) =>
  s
    .replace(/`([^`]+)`/g, '<span class="tk-mark">`</span><span class="tk-code">$1</span><span class="tk-mark">`</span>')
    .replace(/(\*\*|~~)(.+?)\1/g, '<span class="tk-mark">$1</span>$2<span class="tk-mark">$1</span>');

export function highlightMarkdown(md: string): string {
  let fence = false;
  return md
    .split("\n")
    .map((line) => {
      const l = esc(line);
      let m: RegExpMatchArray | null;
      if (/^\s*(```|~~~)/.test(line)) {
        fence = !fence;
        return `<span class="tk-mark">${l}</span>`;
      }
      if (fence) return `<span class="tk-code">${l}</span>`;
      if ((m = l.match(/^(#{1,6} )(.*)$/))) return `<span class="tk-mark">${m[1]}</span><span class="tk-h">${inline(m[2])}</span>`;
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(l)) return `<span class="tk-mark">${l}</span>`;
      if ((m = l.match(/^(\s*(?:&gt; |[-*+] \[[ xX]\] |[-*+] |\d+[.)] ))(.*)$/))) return `<span class="tk-mark">${m[1]}</span>${inline(m[2])}`;
      if (l.startsWith("|")) return inline(l).replace(/\|(?![^<]*>)/g, '<span class="tk-mark">|</span>');
      return inline(l);
    })
    .join("\n");
}
