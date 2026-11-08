// One HTML file holding the page, its code and a season's files: it opens from the disk or any web
// server with nothing else, and keeps what is changed on it in memory (src/store-memory.js).
//
//   node tools/single-page.mjs --dir <season folder> --out <file.html> [--asof YYYY-MM-DD] [--lang en|pt] [--title <text>]
//
// --asof is the date the page takes as today unless its address has ?asof=, for a season that has
// ended or not begun; --lang the language it starts in unless the viewer has chosen one.
// The modules are kept as they are and loaded from blob: URLs, each import of a
// sibling module pointed at that module's URL, so nothing is bundled or renamed. The GitHub store
// is left out.

import fs from 'node:fs';
import nodePath from 'node:path';
import { fileURLToPath } from 'node:url';
import { diskStore } from '../src/store-disk.js';
import { isDate } from '../src/dates.js';

const here = nodePath.dirname(fileURLToPath(import.meta.url)), root = nodePath.join(here, '..');

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!/^--(dir|out|asof|lang|title)$/.test(argv[i]) || argv[i + 1] === undefined) throw new Error('usage: node tools/single-page.mjs --dir <season folder> --out <file.html> [--asof YYYY-MM-DD] [--lang en|pt] [--title <text>]');
    out[argv[i].slice(2)] = argv[i + 1];
  }
  if (!out.dir || !out.out) throw new Error('--dir and --out are needed');
  if (out.asof && !isDate(out.asof)) throw new Error('--asof is a date, YYYY-MM-DD');
  if (out.lang && !/^(en|pt)$/.test(out.lang)) throw new Error('--lang is en or pt');
  return out;
}

// inside a <script>, nothing may read as a closing tag
const inline = value => JSON.stringify(value).replace(/</g, '\\u003c');

export async function singlePage({ dir, asof, lang, title }) {
  const store = diskStore(dir), files = {};
  for (const path of await store.list()) files[path] = (await store.read(path)).text;
  const src = nodePath.join(root, 'src'), modules = {};
  // store-disk.js needs Node and is never imported by the page
  for (const name of fs.readdirSync(src).filter(n => n.endsWith('.js') && n !== 'store-disk.js')) modules[name] = fs.readFileSync(nodePath.join(src, name), 'utf8');
  // the page reaches GitHub only when it carries no season: in its place, the same names doing nothing
  modules['store-github.js'] = "const none = () => { throw new Error('this page holds its season and has no GitHub'); };\n" +
    'export const githubStore = none, setupLink = none, readSetup = () => null;\n';
  const css = fs.readFileSync(nodePath.join(src, 'page.css'), 'utf8');
  return '<!doctype html>\n<html lang="pt">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + String(title || 'Kayplan').replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</title>\n<style>\n' + css.replace(/<\/style/gi, '<\\/style') + '</style>\n</head>\n<body>\n' +
    '<div id="root"></div>\n<div id="tip" class="tip" role="tooltip" hidden></div>\n' +
    '<script>window.KAYPLAN_SEASON = ' + inline({ files, asof: asof || null, lang: lang || null }) + ';</script>\n' +
    '<script>\n(function () {\n' +
    '  var src = ' + inline(modules) + ', url = {}, busy = {};\n' +
    '  function make(name) {\n' +
    '    if (url[name]) return url[name];\n' +
    '    if (busy[name]) throw new Error("the modules import each other: " + name);\n' +
    '    busy[name] = true;\n' +
    '    var text = src[name].replace(/(\\bfrom\\s*|\\bimport\\s*)([\'"])\\.\\/([\\w-]+\\.js)\\2/g, function (m, kw, q, dep) { return kw + q + make(dep) + q; });\n' +
    '    return url[name] = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));\n' +
    '  }\n' +
    '  import(make("page.js"));\n' +
    '})();\n</script>\n</body>\n</html>\n';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === nodePath.resolve(process.argv[1])) {
  try {
    const a = args(process.argv.slice(2));
    fs.writeFileSync(a.out, await singlePage(a));
    console.log('wrote ' + a.out);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
