/* Token estimator + model data. One shared source for the tool and the generated
   content pages, so baked numbers can never drift from the calculator.
   Estimation model (documented on the tool page, not hidden):
   - Latin words: ~1.33 tokens per word (the classic ~0.75 words per token)
   - CJK characters: ~0.6 tokens per character
   - All other characters (digits, punctuation, symbols, whitespace runs): ~0.25 per char
   Treat results as estimates within ~±20% of a real BPE tokenizer. */
"use strict";
const MODELS = {
  version: "2026.2",
  checked: "2026-11-04",
  note: "Indicative Standard-tier list prices per 1M tokens — verify on the provider pricing page; models reprice often. Claude Haiku 5.5's rate is for prompts up to 100,000 tokens ($0.50/$2.50 above). Gemini 3.8 Flash's rate holds through Dec 31, 2026 ($1.50/$7.50 from Jan 1, 2027).",
  list: [
    { id: "gpt-6-astra",   name: "GPT-6 Astra",       context: 1050000, input: 10.00, output: 50.00 },
    { id: "gpt-6.1-sol",   name: "GPT-6.1 Sol",       context: 1050000, input: 2.00,  output: 10.00 },
    { id: "gpt-6.1-terra", name: "GPT-6.1 Terra",     context: 1050000, input: 1.00,  output: 5.00 },
    { id: "gpt-6-luna",    name: "GPT-6 Luna",        context: 1050000, input: 0.10,  output: 0.50 },
    { id: "claude-opus-5.5",   name: "Claude Opus 5.5",   context: 1000000, input: 4.00, output: 20.00 },
    { id: "claude-sonnet-5.5", name: "Claude Sonnet 5.5", context: 1000000, input: 2.00, output: 10.00 },
    { id: "claude-haiku-5.5",  name: "Claude Haiku 5.5",  context: 1000000, input: 0.10, output: 0.50 },
    { id: "gemini-3.8-flash",  name: "Gemini 3.8 Flash",  context: 1048576, input: 0.75, output: 3.75 }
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
/* Batch API: all three vendors price asynchronous batch requests at 50% of
   standard input/output rates (OpenAI Batch API FAQ, Anthropic Message
   Batches API, Google Gemini Batch API — checked 2026-11-04). Batch prices
   shown on this site are always standard rate x BATCH_DISCOUNT. */
const BATCH_DISCOUNT = 0.5;
function modelById(id) { return MODELS.list.find(m => m.id === id) || MODELS.list[0]; }
function costFor(model, inTokens, outTokens) {
  return { inputCost: inTokens / 1e6 * model.input, outputCost: outTokens / 1e6 * model.output,
           total: inTokens / 1e6 * model.input + outTokens / 1e6 * model.output };
}
if (typeof module !== "undefined" && module.exports) module.exports = { MODELS, estimateTokens, modelById, costFor, BATCH_DISCOUNT };
