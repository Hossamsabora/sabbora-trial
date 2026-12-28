#!/usr/bin/env node
/*
 * Builds the trial page from a plain board file.
 *
 *   node tools/trial-wrap.js <board.html> <out.html>
 *
 * The trial page is the board plus the trial wrapper (badge, 72h device lock,
 * fixed link expiry) and its own version chip. Everything else is the board,
 * byte for byte. TRIAL_CHIP (or the second half of the board filename) sets the
 * chip text.
 *
 * Exits non-zero when the input does not look like a board file, so a broken
 * fetch can never overwrite the live trial page.
 */
const fs = require('fs');
const path = require('path');

const [, , inPath, outPath] = process.argv;
if (!inPath || !outPath) {
  console.error('usage: node tools/trial-wrap.js <board.html> <out.html>');
  process.exit(2);
}

const board = fs.readFileSync(inPath, 'utf8');
const wrapper = fs.readFileSync(path.join(__dirname, 'trial-wrapper.html'), 'utf8');

function fail(msg) {
  console.error('trial-wrap: ' + msg);
  process.exit(3);
}

// sanity: a board file has these, a partial download or an error page does not
if (board.length < 5 * 1024 * 1024) fail('input is too small to be the board (' + board.length + ' bytes)');
if (board.indexOf('id="sabbuild"') < 0) fail('no #sabbuild chip in the input');
if (board.indexOf('sabtrial72css') >= 0) fail('input already carries the trial wrapper');
if (board.lastIndexOf('\n</body>\n</html>') < 0) fail('no closing </body></html> in the input');

let chip = process.env.TRIAL_CHIP || '';
if (!chip) {
  const m = /-(b\d+)(?:[.-]|$)/.exec(path.basename(inPath));
  chip = m ? m[1] : '';
}
if (chip && !/^b[0-9]+$/.test(chip)) fail('bad chip version: ' + chip);

let out = board;

// 1) the trial chip carries the build number of the board it was made from.
//    Older boards print the chip as static text inside #sabbuild; from b71 the
//    board keeps one build number in <script id="buildtag"> (BUILD_TAG) and the
//    chip reads it at runtime, so that value is what gets rewritten there.
if (chip) {
  const staticRe = /(id="sabbuild"[^>]*>نسخة )[^<]*(<\/div>)/;
  const tagRe = /(<script id="buildtag">[\s\S]{0,400}?var BUILD_TAG=')([^']*)(';)/;
  if (staticRe.test(out)) {
    out = out.replace(staticRe, '$1' + chip + '$2');
  } else if (tagRe.test(out)) {
    out = out.replace(tagRe, '$1' + chip + '$3');
  } else {
    fail('could not find the chip text');
  }
}

// 2) the trial wrapper goes in before the closing body tag
out = out.replace(/\n<\/body>\n<\/html>\s*$/, '\n' + wrapper + '\n</body>\n</html>\n');

fs.writeFileSync(outPath, out);
console.log('trial-wrap: wrote ' + outPath + ' (' + Buffer.byteLength(out) + ' bytes, chip ' + (chip || 'unchanged') + ')');
