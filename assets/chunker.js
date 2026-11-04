// Sentence-aware, token-budgeted text chunking for RAG / embeddings prep.
// Token counts come from the site's own estimator (token-est.js), so the
// numbers match the Token Counter page exactly. These are estimates, not
// exact tiktoken/BPE counts — good for planning chunk sizes, not for billing.
(function (root) {
  // Same formula as token-est.js (1.33 per English word, 0.6 per CJK char,
  // 0.25 per other char) but WITHOUT the final rounding: rounding is applied
  // once per chunk for display, so a chunk's token count always matches what
  // the Token Counter shows for the same text.
  function tok(text) {
    var cjk = (text.match(/[\u2E80-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/g) || []).length;
    var words = (text.match(/[A-Za-z]+(?:['-][A-Za-z]+)*/g) || []).length;
    var other = text.replace(/[\u2E80-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/g, "")
      .replace(/[A-Za-z]+(?:['-][A-Za-z]+)*/g, "").replace(/\s+/g, "").length;
    return words * 1.33 + cjk * 0.6 + other * 0.25;
  }

  // Split text into sentences, keeping each sentence's offsets in the source.
  // Lines are split first so lists, code and markdown structure stay intact.
  function splitSentences(text) {
    var out = [];
    var lines = text.split("\n");
    var pos = 0;
    lines.forEach(function (line) {
      var lineStart = pos;
      pos += line.length + 1; // +1 for the \n we split on
      // Within a line, cut after . ! ? and CJK terminators, keeping them.
      var re = /[^.!?\u3002\uff01\uff1f]+[.!?\u3002\uff01\uff1f]?/g;
      var m;
      while ((m = re.exec(line)) !== null) {
        var s = m[0].trim();
        if (!s) continue;
        var lead = m[0].length - m[0].trimStart().length;
        out.push({ text: s, start: lineStart + m.index + lead, end: lineStart + m.index + m[0].length });
      }
    });
    return out;
  }

  // Split one oversized unit (a sentence or a word) into token-budgeted pieces.
  function splitByWords(unit, budget) {
    var words = unit.text.split(/(\s+)/).filter(function (w) { return w.length > 0; });
    var pieces = [];
    var cur = "", curTok = 0, curStart = unit.start;
    words.forEach(function (w) {
      var wt = tok(w);
      if (wt > budget && cur === "") {
        // A single CJK run with no spaces: slice it by characters.
        var perChar = Math.max(tok(w) / w.length, 0.1);
        var sliceLen = Math.max(1, Math.floor(budget / perChar));
        for (var i = 0; i < w.length; i += sliceLen) {
          var slice = w.slice(i, i + sliceLen);
          pieces.push({ text: slice, start: unit.start + i, end: unit.start + Math.min(w.length, i + sliceLen) });
        }
        return;
      }
      if (cur !== "" && curTok + wt > budget) {
        pieces.push({ text: cur, start: curStart, end: curStart + cur.length });
        cur = ""; curTok = 0; curStart = unit.start;
      }
      if (cur === "") curStart = unit.start;
      cur += w; curTok += wt;
    });
    if (cur !== "") pieces.push({ text: cur, start: curStart, end: curStart + cur.length });
    return pieces;
  }

  // Greedy sentence packing with token overlap carried from the previous chunk.
  function chunkText(text, chunkSize, overlap) {
    chunkSize = Math.max(50, Math.floor(chunkSize) || 500);
    overlap = Math.max(0, Math.min(Math.floor(overlap) || 0, chunkSize - 1));
    var sentences = splitSentences(text);
    if (sentences.length === 0) return { chunks: [], sentences: 0, totalTokens: 0 };
    // Pre-split oversized sentences so no single unit can blow the budget.
    var units = [];
    sentences.forEach(function (s) {
      if (tok(s.text) > chunkSize) units = units.concat(splitByWords(s, chunkSize));
      else units.push(s);
    });
    var chunks = [];
    var i = 0;
    var carry = []; // sentences carried as overlap into the next chunk
    while (i < units.length) {
      var items = carry.slice();
      var used = items.reduce(function (sum, u) { return sum + tok(u.text); }, 0);
      while (i < units.length) {
        var t = tok(units[i].text);
        if (used > 0 && used + t > chunkSize) break;
        items.push(units[i]);
        used += t;
        i++;
      }
      if (items.length === 0) { // defensive: never stall
        items.push(units[i]);
        i++;
      }
      var overlapTokens = carry.reduce(function (sum, u) { return sum + tok(u.text); }, 0);
      var joined = items.map(function (u) { return u.text; }).join(" ");
      chunks.push({
        index: chunks.length + 1,
        text: joined,
        tokens: Math.round(used),
        overlapTokens: Math.round(overlapTokens),
        start: items[0].start,
        end: items[items.length - 1].end
      });
      // Build the next carry: trailing sentences of this chunk within budget.
      carry = [];
      var carryTok = 0;
      for (var j = items.length - 1; j >= 0; j--) {
        var ct = tok(items[j].text);
        if (carryTok + ct > overlap) break;
        carry.unshift(items[j]);
        carryTok += ct;
      }
      // If we carried everything (chunk smaller than overlap), avoid an
      // infinite loop by requiring forward progress.
      if (i < units.length && carry.length === items.length) carry = carry.slice(1);
    }
    return { chunks: chunks, sentences: sentences.length, totalTokens: Math.round(tok(text)) };
  }

  function stats(result) {
    var toks = result.chunks.map(function (c) { return c.tokens; });
    var sorted = toks.slice().sort(function (a, b) { return a - b; });
    var sum = toks.reduce(function (a, b) { return a + b; }, 0);
    var overlapSum = result.chunks.reduce(function (a, c) { return a + c.overlapTokens; }, 0);
    return {
      count: result.chunks.length,
      totalTokens: result.totalTokens,
      sumChunkTokens: sum,
      avg: toks.length ? Math.round(sum / toks.length) : 0,
      median: sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0,
      min: sorted.length ? sorted[0] : 0,
      max: sorted.length ? sorted[sorted.length - 1] : 0,
      overlapTokens: overlapSum,
      duplicationPct: sum ? Math.round(overlapSum / sum * 100) : 0
    };
  }

  var api = { splitSentences: splitSentences, chunkText: chunkText, stats: stats, tok: tok };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TextChunker = api;
})(typeof window !== "undefined" ? window : globalThis);
