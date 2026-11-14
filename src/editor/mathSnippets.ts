/**
 * LaTeX snippets offered in the formula dialog. `insert` is what gets typed;
 * the first `{…}` group (if any) is selected afterwards so you can type over it.
 */
export type MathSnippet = {
  id: string;
  label: string;
  insert: string;
  keywords: string;
  /** Compact LaTeX shown on buttons and in the list when `insert` renders too big. */
  icon?: string;
};

/** What to draw for a snippet on a small button or list row. */
export const snippetIcon = (s: MathSnippet) => s.icon ?? s.insert;

export const MATH_SNIPPETS: MathSnippet[] = [
  { id: "frac", label: "Fraction", insert: "\\frac{a}{b}", keywords: "fraction divide pecahan bagi", icon: "\\tfrac{a}{b}" },
  { id: "sqrt", label: "Square root", insert: "\\sqrt{x}", keywords: "root akar" },
  { id: "nroot", label: "n-th root", insert: "\\sqrt[n]{x}", keywords: "root akar pangkat" },
  { id: "pow", label: "Power", insert: "x^{2}", keywords: "power exponent pangkat superscript" },
  { id: "sub", label: "Subscript", insert: "x_{i}", keywords: "subscript index indeks" },
  { id: "sum", label: "Sum", insert: "\\sum_{i=1}^{n}", keywords: "sum sigma jumlah", icon: "\\Sigma" },
  { id: "prod", label: "Product", insert: "\\prod_{i=1}^{n}", keywords: "product pi perkalian", icon: "\\Pi" },
  { id: "int", label: "Integral", insert: "\\int_{a}^{b}", keywords: "integral", icon: "\\smallint" },
  { id: "iint", label: "Double integral", insert: "\\iint_{D}", keywords: "integral ganda double", icon: "\\iint" },
  { id: "lim", label: "Limit", insert: "\\lim_{x \\to \\infty}", keywords: "limit", icon: "\\lim" },
  { id: "deriv", label: "Derivative", insert: "\\frac{d}{dx}", keywords: "derivative turunan", icon: "\\tfrac{d}{dx}" },
  { id: "partial", label: "Partial derivative", insert: "\\frac{\\partial f}{\\partial x}", keywords: "partial turunan parsial", icon: "\\tfrac{\\partial f}{\\partial x}" },
  { id: "matrix", label: "Matrix 2×2", insert: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}", keywords: "matrix matriks", icon: "[\\,\\begin{smallmatrix}a&b\\\\c&d\\end{smallmatrix}\\,]" },
  { id: "cases", label: "Cases", insert: "\\begin{cases} a & x > 0 \\\\ b & x \\le 0 \\end{cases}", keywords: "cases piecewise kasus", icon: "\\{\\,\\begin{smallmatrix}a\\\\b\\end{smallmatrix}" },
  { id: "binom", label: "Binomial", insert: "\\binom{n}{k}", keywords: "binomial choose kombinasi", icon: "\\tbinom{n}{k}" },
  { id: "vec", label: "Vector", insert: "\\vec{v}", keywords: "vector vektor" },
  { id: "hat", label: "Hat", insert: "\\hat{x}", keywords: "hat topi" },
  { id: "bar", label: "Overline", insert: "\\overline{x}", keywords: "overline bar mean rata" },
  { id: "abs", label: "Absolute value", insert: "\\left| x \\right|", keywords: "absolute abs mutlak" },
  { id: "paren", label: "Big parentheses", insert: "\\left( x \\right)", keywords: "parentheses kurung" },
  { id: "sin", label: "Sine", insert: "\\sin(x)", keywords: "sin trigonometry trigonometri" },
  { id: "cos", label: "Cosine", insert: "\\cos(x)", keywords: "cos trigonometry trigonometri" },
  { id: "tan", label: "Tangent", insert: "\\tan(x)", keywords: "tan trigonometry trigonometri" },
  { id: "log", label: "Logarithm", insert: "\\log_{b}(x)", keywords: "log logaritma" },
  { id: "ln", label: "Natural log", insert: "\\ln(x)", keywords: "ln natural logaritma" },
  { id: "inf", label: "Infinity", insert: "\\infty", keywords: "infinity tak hingga" },
  { id: "pm", label: "Plus-minus", insert: "\\pm", keywords: "plus minus" },
  { id: "times", label: "Times", insert: "\\times", keywords: "times multiply kali" },
  { id: "cdot", label: "Dot", insert: "\\cdot", keywords: "dot multiply kali titik" },
  { id: "div", label: "Divide", insert: "\\div", keywords: "divide bagi" },
  { id: "neq", label: "Not equal", insert: "\\neq", keywords: "not equal tidak sama" },
  { id: "le", label: "Less or equal", insert: "\\le", keywords: "less equal kurang dari" },
  { id: "ge", label: "Greater or equal", insert: "\\ge", keywords: "greater equal lebih dari" },
  { id: "approx", label: "Approximately", insert: "\\approx", keywords: "approx kira-kira" },
  { id: "to", label: "Arrow", insert: "\\rightarrow", keywords: "arrow to panah" },
  { id: "implies", label: "Implies", insert: "\\Rightarrow", keywords: "implies maka panah" },
  { id: "in", label: "Element of", insert: "\\in", keywords: "in element anggota" },
  { id: "forall", label: "For all", insert: "\\forall", keywords: "forall untuk semua" },
  { id: "exists", label: "Exists", insert: "\\exists", keywords: "exists ada" },
  { id: "dots", label: "Dots", insert: "\\ldots", keywords: "dots ellipsis titik" },
  { id: "alpha", label: "Alpha", insert: "\\alpha", keywords: "greek yunani" },
  { id: "beta", label: "Beta", insert: "\\beta", keywords: "greek yunani" },
  { id: "gamma", label: "Gamma", insert: "\\gamma", keywords: "greek yunani" },
  { id: "delta", label: "Delta", insert: "\\Delta", keywords: "greek yunani change selisih" },
  { id: "theta", label: "Theta", insert: "\\theta", keywords: "greek yunani angle sudut" },
  { id: "lambda", label: "Lambda", insert: "\\lambda", keywords: "greek yunani" },
  { id: "mu", label: "Mu", insert: "\\mu", keywords: "greek yunani mean" },
  { id: "pi", label: "Pi", insert: "\\pi", keywords: "greek yunani" },
  { id: "sigma", label: "Sigma", insert: "\\sigma", keywords: "greek yunani deviation" },
  { id: "phi", label: "Phi", insert: "\\phi", keywords: "greek yunani" },
  { id: "omega", label: "Omega", insert: "\\omega", keywords: "greek yunani" },
];

/** Shown as one-click buttons above the editor. */
export const QUICK_SNIPPETS = ["frac", "sqrt", "pow", "sub", "sum", "int", "lim", "matrix", "pi", "le"]
  .map((id) => MATH_SNIPPETS.find((s) => s.id === id))
  .filter((s): s is MathSnippet => Boolean(s));

export function findSnippets(query: string): MathSnippet[] {
  const q = query.toLowerCase();
  if (!q) return MATH_SNIPPETS;
  const starts = MATH_SNIPPETS.filter((s) => s.id.startsWith(q) || s.insert.slice(1).toLowerCase().startsWith(q));
  const rest = MATH_SNIPPETS.filter((s) => !starts.includes(s) && (s.label.toLowerCase().includes(q) || s.keywords.includes(q)));
  return [...starts, ...rest];
}

/**
 * The "/" or "\" trigger right before the caret, if any. "/" only counts at a word
 * start (so "a/b" stays a division); "\" always starts a command.
 */
export function triggerBefore(text: string): { start: number; query: string } | null {
  const m = text.match(/(^|[\s{}()=+\-*,^_&])\/([a-zA-Z]*)$/) ?? text.match(/()\\([a-zA-Z]*)$/);
  if (!m || m.index === undefined) return null;
  const start = m.index + m[1].length;
  return { start, query: m[2] };
}

/** Where to put the selection after inserting a snippet: the first `{…}` group, or the end. */
export function selectionAfter(insert: string, at: number): [number, number] {
  const open = insert.indexOf("{");
  const close = open >= 0 ? insert.indexOf("}", open) : -1;
  if (open >= 0 && close > open + 1 && !insert.startsWith("\\begin")) return [at + open + 1, at + close];
  return [at + insert.length, at + insert.length];
}
