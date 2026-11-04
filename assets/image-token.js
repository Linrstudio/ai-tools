// Image token math for the three vendors, from their own documentation.
// - OpenAI (developers.openai.com, Images & vision guide): 32x32 patches,
//   multiplier 1.2 for the GPT-6 family, token count = ceil(patches x 1.2).
//   gpt-6-astra sizing: low fits within 512x512; high allows up to 2,500
//   patches and a 65,535px max dimension; auto = original (preserve dims
//   except >65,535px scaled down; >30,000 patches = rejected, not resized).
//   The site's GPT-6.1 Sol / Terra and GPT-6 Luna rows use the same
//   gpt-6-astra family rule, since OpenAI documents the rule for astra.
// - Claude (platform.claude.com, Vision): 28x28 patches, 1 token each.
//   High-resolution tier (Claude 4.7 and later, including 5.5): 2,576px max
//   long edge, 4,784 visual-token cap; oversized images are downscaled
//   preserving aspect ratio to fit both limits.
// - Gemini 3 (Google image-understanding docs): flat token budgets per
//   image by media_resolution, independent of dimensions: low 280, medium
//   560, high 1120, ultra_high 2240. Unspecified defaults to 1120.
// All results are estimates: OpenAI notes billing can differ by one token
// from the estimate, and Claude's exact downscale rule is approximated by
// iterative shrinking to the largest size that fits both limits.
(function (root) {
  "use strict";

  var OPENAI_PATCH = 32;
  var OPENAI_MULTIPLIER = 1.2;
  var OPENAI_PATCH_BUDGET_HIGH = 2500;
  var OPENAI_MAX_DIM = 65535;
  var OPENAI_REJECT_PATCHES = 30000;
  var CLAUDE_PATCH = 28;
  var CLAUDE_MAX_LONG_EDGE = 2576;
  var CLAUDE_MAX_TOKENS = 4784;
  var GEMINI_BUDGETS = { low: 280, medium: 560, high: 1120, ultra_high: 2240 };

  function patches(w, h, size) {
    return Math.ceil(w / size) * Math.ceil(h / size);
  }

  // Scale down only (never enlarge) to fit within maxW x maxH, integer pixels.
  function fitWithin(w, h, maxW, maxH) {
    var s = Math.min(1, maxW / w, maxH / h);
    return { w: Math.max(1, Math.floor(w * s)), h: Math.max(1, Math.floor(h * s)) };
  }

  // OpenAI patch-based tokenization. detail: "auto" | "high" | "low".
  // Returns { tokens, resized: {w,h}, rejected: bool }.
  function openaiImageTokens(w, h, detail) {
    detail = detail || "auto";
    var dims = { w: w, h: h };
    if (detail === "low") {
      dims = fitWithin(w, h, 512, 512);
      return { tokens: Math.ceil(patches(dims.w, dims.h, OPENAI_PATCH) * OPENAI_MULTIPLIER), resized: dims, rejected: false };
    }
    if (detail === "high") {
      dims = fitWithin(w, h, OPENAI_MAX_DIM, OPENAI_MAX_DIM);
      var p = patches(dims.w, dims.h, OPENAI_PATCH);
      if (p > OPENAI_PATCH_BUDGET_HIGH) {
        // Official shrink formula: scale so the patch count fits the budget,
        // adjusted so the floored patch grid stays within budget.
        var shrink = Math.sqrt((OPENAI_PATCH * OPENAI_PATCH * OPENAI_PATCH_BUDGET_HIGH) / (dims.w * dims.h));
        var adj = shrink * Math.min(
          Math.floor(dims.w * shrink / OPENAI_PATCH) / (dims.w * shrink / OPENAI_PATCH),
          Math.floor(dims.h * shrink / OPENAI_PATCH) / (dims.h * shrink / OPENAI_PATCH)
        );
        dims = { w: Math.max(1, Math.floor(dims.w * adj)), h: Math.max(1, Math.floor(dims.h * adj)) };
        p = patches(dims.w, dims.h, OPENAI_PATCH);
      }
      return { tokens: Math.ceil(p * OPENAI_MULTIPLIER), resized: dims, rejected: false };
    }
    // auto / original: preserve dimensions except the 65,535px cap.
    dims = fitWithin(w, h, OPENAI_MAX_DIM, OPENAI_MAX_DIM);
    var p2 = patches(dims.w, dims.h, OPENAI_PATCH);
    if (p2 > OPENAI_REJECT_PATCHES) return { tokens: null, resized: dims, rejected: true };
    return { tokens: Math.ceil(p2 * OPENAI_MULTIPLIER), resized: dims, rejected: false };
  }

  // Claude high-resolution tier tokenization.
  function claudeImageTokens(w, h) {
    var s = Math.min(1, CLAUDE_MAX_LONG_EDGE / Math.max(w, h));
    var dims = { w: Math.max(1, Math.floor(w * s)), h: Math.max(1, Math.floor(h * s)) };
    var p = patches(dims.w, dims.h, CLAUDE_PATCH);
    var guard = 0;
    while (p > CLAUDE_MAX_TOKENS && guard < 50) {
      var f = Math.sqrt(CLAUDE_MAX_TOKENS / p);
      var nw = Math.max(1, Math.floor(dims.w * f));
      var nh = Math.max(1, Math.floor(dims.h * f));
      if (nw === dims.w && nh === dims.h) break;
      dims = { w: nw, h: nh };
      p = patches(dims.w, dims.h, CLAUDE_PATCH);
      guard++;
    }
    return { tokens: p, resized: dims, rejected: false };
  }

  // Gemini 3 media_resolution budget (dimensions do not change it).
  function geminiImageTokens(resolution) {
    return GEMINI_BUDGETS[resolution] || GEMINI_BUDGETS.high;
  }

  // Gemini PDF mode: each page bills the same flat budget as one image,
  // so a PDF costs pages x the media_resolution budget. OpenAI and Claude
  // have no fixed per-page formula (see the calculator page's note), so
  // this helper deliberately covers Gemini only.
  function geminiPdfTokens(pages, resolution) {
    return pages * geminiImageTokens(resolution);
  }

  function costPerImage(tokens, inputPricePer1M) {
    return tokens / 1e6 * inputPricePer1M;
  }

  var api = {
    openaiImageTokens: openaiImageTokens,
    claudeImageTokens: claudeImageTokens,
    geminiImageTokens: geminiImageTokens,
    geminiPdfTokens: geminiPdfTokens,
    costPerImage: costPerImage,
    GEMINI_BUDGETS: GEMINI_BUDGETS
  };
  root.ImageTokens = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
