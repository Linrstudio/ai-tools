/* Token estimator + model data. One shared source for the tool and the generated
   content pages, so baked numbers can never drift from the calculator.
   Estimation model (documented on the tool page, not hidden):
   - Latin words: ~1.33 tokens per word (the classic ~0.75 words per token)
   - CJK characters: ~0.6 tokens per character
   - All other characters (digits, punctuation, symbols, whitespace runs): ~0.25 per char
   Treat results as estimates within ~±20% of a real BPE tokenizer. */
"use strict";
const MODELS = {
  version: "2026.1",
  checked: "2026-11-02",
  note: "Indicative list prices per 1M tokens — verify on the provider pricing page; models reprice often.",
  list: [
    { id: "gpt-5",      name: "GPT-5",           context: 400000,  input: 1.25, output: 10.00 },
    { id: "gpt-5-mini", name: "GPT-5 mini",      context: 400000,  input: 0.25, output: 2.00 },
    { id: "gpt-4o",     name: "GPT-4o",          context: 128000,  input: 2.50, output: 10.00 },
    { id: "claude-sonnet", name: "Claude Sonnet 4.5", context: 200000, input: 3.00, output: 15.00 },
    { id: "claude-haiku",  name: "Claude Haiku 4.5",  context: 200000, input: 1.00, output: 5.00 },
    { id: "gemini-pro",  name: "Gemini 2.5 Pro",  context: 1000000, input: 1.25, output: 10.00 },
    { id: "gemini-flash", name: "Gemini 2.5 Flash", context: 1000000, input: 0.30, output: 2.50 }
  ]
};
function estimateTokens(text) {
  const cjk = (text.match(/[\u2E80-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/g) || []).length;
  const wordList = text.match(/[A-Za-z]+(?:['-][A-Za-z]+)*/g) || [];
  const words = wordList.length;
  // Other = punctuation/symbols/digits; whitespace is excluded (it rides inside tokens).
  const other = text.replace(/[\u2E80-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/g, "").replace(/[A-Za-z]+(?:['-][A-Za-z]+)*/g, "").replace(/\s+/g, "").length;
  const tokens = Math.round(words * 1.33 + cjk * 0.6 + other * 0.25);
  return { chars: text.length, words, cjk, other, tokens };
}
function modelById(id) { return MODELS.list.find(m => m.id === id) || MODELS.list[0]; }
function costFor(model, inTokens, outTokens) {
  return { inputCost: inTokens / 1e6 * model.input, outputCost: outTokens / 1e6 * model.output,
           total: inTokens / 1e6 * model.input + outTokens / 1e6 * model.output };
}
if (typeof module !== "undefined" && module.exports) module.exports = { MODELS, estimateTokens, modelById, costFor };
