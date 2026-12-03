'use strict';

// Run with: node test.js
// No dependencies: it loads engine.js and index.html exactly as shipped, and
// drives the page's own script against a stub DOM and the real packs on disk.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

require('./engine.js');
const ROOT = __dirname;
const readFile = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const engineSource = readFile('engine.js');
const pageSource = readFile('index.html');
const inlineSource = [...pageSource.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
  .map((match) => match[1])
  .join('\n');
const manifest = JSON.parse(readFile('data/manifest.json'));
const packFor = (file) => JSON.parse(readFile(file.replace(/^\.\//, '')));
const hasPlaceholderChars = (text) => /[\uE000-\uF8FF]/u.test(text);
const response = (data) => Promise.resolve({ ok: true, json: () => Promise.resolve(data) });

function makeElement(id) {
  const element = {
    id,
    value: '',
    textContent: '',
    title: '',
    disabled: false,
    selectedIndex: -1,
    style: {},
    children: [],
    listeners: {},
    files: null,
    addEventListener(type, handler) { this.listeners[type] = handler; },
    appendChild(child) { this.children.push(child); this.options = this.children; },
    focus() {}
  };
  Object.defineProperty(element, 'innerHTML', {
    get() { return ''; },
    set() {
      this.children = [];
      this.options = this.children;
      this.value = '';
      this.selectedIndex = -1;
    }
  });
  return element;
}

// Boots index.html's inline script with engine.js already loaded, so tests
// exercise the same code the browser runs.
function bootPage(options = {}) {
  const elements = {};
  ['filter', 'select', 'swap', 'picker', 'status', 'input', 'output'].forEach((id) => {
    elements[id] = makeElement(id);
  });
  elements.input.value = 'Hello! How are you today? My friend has two new books.';

  const document = {
    getElementById: (id) => elements[id] || (elements[id] = makeElement(id)),
    createElement: (tag) => makeElement(tag)
  };

  const calls = [];
  const sandbox = {
    console, document, setTimeout,
    Promise, Object, JSON, Error, Math, Number, RegExp, String, Array
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.location = { protocol: 'http:' };
  sandbox.fetch = (url) => {
    calls.push(url);
    if (options.intercept) {
      const custom = options.intercept(url);
      if (custom) return custom;
    }
    if (url.endsWith('manifest.json')) return response(options.manifest || manifest);
    return response(packFor(url));
  };

  vm.createContext(sandbox);
  vm.runInContext(engineSource, sandbox);
  vm.runInContext(inlineSource, sandbox);

  return {
    elements,
    calls,
    settle: () => new Promise((resolve) => setTimeout(resolve, 30))
  };
}

test('phrase tokens are restored next to spaces and punctuation', () => {
  const { createTranslator } = globalThis.Loqui;
  const translate = createTranslator({
    lexicon: { 'à toi': 'thee', 'are': 'square decametre', 'hi': 'salut' }
  });

  assert.equal(translate('à toi'), 'thee', 'token at the start of the text');
  assert.equal(translate('are à toi'), 'square decametre thee', 'token after a space');
  assert.equal(translate('hi, à toi!'), 'salut, thee!', 'token after punctuation');

  for (const input of ['à toi', 'are à toi', 'hi, à toi!']) {
    assert.equal(hasPlaceholderChars(translate(input)), false, 'placeholder leaked for: ' + input);
  }
});

test('a real reverse pack translates without placeholder characters', () => {
  const { createTranslator } = globalThis.Loqui;
  const translate = createTranslator(packFor('./data/fra-eng.json'));
  const output = translate("Allô! Comment are à toi aujourd'hui?");

  assert.equal(hasPlaceholderChars(output), false, 'output still carries \\uE000/\\uE001');
  assert.match(output, /thee/, 'the phrase à toi should come from the lexicon: ' + output);
});

test('swap loads the reverse pack from the manifest', async () => {
  const page = bootPage();
  await page.settle();

  assert.equal(page.elements.select.children.length, manifest.packs.length);
  assert.equal(page.elements.status.textContent, 'English → French · 8782 entries');

  page.elements.swap.listeners.click();
  await page.settle();

  assert.equal(page.calls[page.calls.length - 1], './data/fra-eng.json', 'should fetch the real reverse pack');
  assert.equal(page.elements.status.textContent, 'French → English · 8249 entries');
  assert.doesNotMatch(page.elements.status.textContent, /reversed/, 'the real pack is not an inversion');
  assert.equal(page.elements.select.value, './data/fra-eng.json');

  const callsAfterSwap = page.calls.length;
  page.elements.swap.listeners.click();
  await page.settle();

  assert.equal(page.elements.status.textContent, 'English → French · 8782 entries');
  assert.equal(page.calls.length, callsAfterSwap, 'swapping back should come from cache');
});

test('swap falls back to inverting when the pair has no reverse pack', async () => {
  assert.equal(manifest.packs.some((pack) => pack.id === 'deu-afr'), false, 'afr-deu must have no counterpart');

  const page = bootPage();
  await page.settle();

  page.elements.select.value = './data/afr-deu.json';
  page.elements.select.listeners.change();
  await page.settle();

  const callsBeforeSwap = page.calls.length;
  page.elements.swap.listeners.click();
  await page.settle();

  assert.equal(page.calls.length, callsBeforeSwap, 'inverting must not fetch anything');
  assert.match(page.elements.status.textContent, /^German → Afrikaans \(reversed\) · \d+ entries$/);
});

test('every pack in the manifest carries entries', () => {
  assert.ok(manifest.packs.length > 0, 'manifest is empty');

  for (const pack of manifest.packs) {
    const entries = Object.keys(packFor(pack.file).lexicon || {}).length;
    assert.ok(entries > 0, pack.id + ' has no entries');
  }
});

test('the retired empty packs stay out of the manifest', () => {
  const retired = [
    'eng-ell', 'eng-pol', 'eng-swh', 'eng-tur_P4', 'swh-eng', 'swh-pol',
    'la1-la2.template', 'bel-fra', 'lg1-lg2'
  ];

  for (const id of retired) {
    assert.equal(manifest.packs.some((pack) => pack.id === id), false, id + ' is back in the manifest');
  }
});

test('a pack with no entries is rejected instead of loaded', async () => {
  const emptyPack = { name: 'eng-xyz', lexicon: {} };
  const page = bootPage({
    manifest: {
      packs: [
        { id: 'eng-fra', label: 'eng-fra', file: './data/eng-fra.json' },
        { id: 'eng-xyz', label: 'eng-xyz', file: './data/eng-xyz.json' }
      ]
    },
    intercept: (url) => (url.endsWith('eng-xyz.json') ? response(emptyPack) : null)
  });
  await page.settle();

  const translationBefore = page.elements.output.value;
  assert.notEqual(translationBefore, '');

  page.elements.select.value = './data/eng-xyz.json';
  page.elements.select.listeners.change();
  await page.settle();

  assert.match(page.elements.status.textContent, /no entries/i);
  assert.doesNotMatch(page.elements.status.textContent, /· 0 entries/);
  assert.equal(page.elements.output.value, translationBefore, 'the previous translation should stand');
});

test('a picked file with no entries is rejected', async () => {
  const page = bootPage();
  await page.settle();

  const translationBefore = page.elements.output.value;
  page.elements.picker.files = [{
    name: 'empty.json',
    text: () => Promise.resolve(JSON.stringify({ name: 'empty', lexicon: {} }))
  }];

  page.elements.picker.listeners.change({ target: page.elements.picker });
  await page.settle();

  assert.match(page.elements.status.textContent, /no entries/i);
  assert.equal(page.elements.output.value, translationBefore);
});
