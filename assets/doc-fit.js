// Document fit checking: does a document plus expected output fit in each
// model's context window, and what does one call cost?
// Model of a window used here: input tokens (document + other prompt
// tokens) + expected output tokens must fit inside the context window.
// That is an approximation: some models cap input separately from output,
// and Gemini shares one pool while others treat output as a separate
// allowance — the page says so. Max output per reply is a separate,
// harder limit: 128,000 for GPT and Claude, 65,536 by default for Gemini.
// Chunk size 300 matches the RAG Text Chunker default, so the "split into
// N chunks" line agrees with that tool.
(function (root) {
  "use strict";

  var MAX_OUTPUT = { "gpt-": 128000, "claude-": 128000, "gemini-": 65536 };
  var CHUNK_SIZE = 300;

  function vendorOf(id) {
    if (id.indexOf("gpt-") === 0) return "gpt-";
    if (id.indexOf("claude-") === 0) return "claude-";
    return "gemini-";
  }

  // docTokens: tokens in the pasted document (site estimator).
  // extraTokens: system prompt + instructions + anything else in the prompt.
  // expectedOutput: tokens the reply is expected to use.
  // models: MODELS.list entries ({id, name, context, input, output}).
  // Returns rows: {model, inputNeeded, total, pct, headroom, fits,
  //   reason, cost, chunks}.
  function fitCheck(docTokens, extraTokens, expectedOutput, models) {
    var inputNeeded = docTokens + extraTokens;
    var chunks = docTokens > 0 ? Math.ceil(docTokens / CHUNK_SIZE) : 0;
    return models.map(function (m) {
      var maxOut = MAX_OUTPUT[vendorOf(m.id)];
      var total = inputNeeded + expectedOutput;
      var outputOk = expectedOutput <= maxOut;
      var windowOk = total <= m.context;
      var fits = outputOk && windowOk;
      var reason = fits ? "fits"
        : (!outputOk ? "output exceeds the " + maxOut.toLocaleString() + "-token reply cap"
        : "exceeds the window by " + (total - m.context).toLocaleString() + " tokens");
      return {
        model: m,
        inputNeeded: inputNeeded,
        total: total,
        pct: m.context > 0 ? total / m.context * 100 : 0,
        headroom: m.context - total,
        fits: fits,
        reason: reason,
        cost: inputNeeded / 1e6 * m.input + expectedOutput / 1e6 * m.output,
        chunks: chunks
      };
    });
  }

  var api = { fitCheck: fitCheck, MAX_OUTPUT: MAX_OUTPUT, CHUNK_SIZE: CHUNK_SIZE };
  root.DocFit = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
