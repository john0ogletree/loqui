(function (global) {
  'use strict';

  function applyCase(source, target) {
    if (source === source.toUpperCase() && source !== source.toLowerCase()) {
      return target.toUpperCase();
    }
    if (
      source.charAt(0) === source.charAt(0).toUpperCase() &&
      source.charAt(0) !== source.charAt(0).toLowerCase()
    ) {
      return target.charAt(0).toUpperCase() + target.slice(1);
    }
    return target;
  }

  function invertPack(pack) {
    const reversedLexicon = {};
    for (const [src, tgt] of Object.entries(pack.lexicon || {})) {
      const key = tgt.toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(reversedLexicon, key)) {
        reversedLexicon[key] = src;
      }
    }
    return {
      name: `${pack.name || 'Pack'} (Reversed)`,
      lexicon: reversedLexicon
    };
  }

  function createTranslator(pack) {
    const lexicon = pack.lexicon || {};
    const phrases = Object.keys(lexicon)
      .filter((k) => k.includes(' '))
      .sort((a, b) => b.length - a.length);

    function lookupWord(word) {
      const lower = word.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(lexicon, lower)) {
        return applyCase(word, lexicon[lower]);
      }

      const stems = [
        lower.endsWith('ies') ? lower.slice(0, -3) + 'y' : null,
        lower.endsWith('es') ? lower.slice(0, -2) : null,
        lower.endsWith('s') && lower.length > 3 ? lower.slice(0, -1) : null,
        lower.endsWith('ed') && lower.length > 4 ? lower.slice(0, -2) : null,
        lower.endsWith('ed') && lower.length > 4 ? lower.slice(0, -1) : null,
        lower.endsWith('ing') && lower.length > 5 ? lower.slice(0, -3) : null,
        lower.endsWith('ing') && lower.length > 5 ? lower.slice(0, -3) + 'e' : null
      ];

      for (const stem of stems) {
        if (stem && Object.prototype.hasOwnProperty.call(lexicon, stem)) {
          return applyCase(word, lexicon[stem]);
        }
      }

      return word;
    }

    return function translate(text) {
      if (!text || !text.trim()) return '';

      const placeholders = [];
      let working = text;

      for (const phrase of phrases) {
        const esc = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        working = working.replace(
          new RegExp(`(?<![\\p{L}\\p{N}_])${esc}(?![\\p{L}\\p{N}_])`, 'giu'),
          (m) => {
            const tok = `\uE000${placeholders.length}\uE001`;
            placeholders.push(applyCase(m, lexicon[phrase]));
            return tok;
          }
        );
      }

      // The punctuation branch must not swallow a placeholder's delimiter, or a
      // token sitting after a space is split apart and never restored.
      const parts = working.split(/(\uE000\d+\uE001|[^\p{L}\p{N}_'\uE000\uE001-]+)/u);
      let out = '';

      for (const part of parts) {
        if (!part) continue;
        if (part.startsWith('\uE000') && part.endsWith('\uE001')) {
          out += placeholders[Number(part.slice(1, -1))];
        } else if (/^[^\p{L}\p{N}_'-]+$/u.test(part)) {
          out += part;
        } else {
          out += lookupWord(part);
        }
      }

      return out;
    };
  }

  global.Loqui = { applyCase, invertPack, createTranslator };
})(typeof globalThis !== 'undefined' ? globalThis : this);
