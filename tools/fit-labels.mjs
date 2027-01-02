/* Makes every protein's name fit inside its shape in the website's copies of
   the drawings. The originals in the dissertation stay as they are.

   Used by split-models.mjs and split-lecture.mjs when they write the copies,
   and by tests/guided-frames.mjs, which checks the copies against originals
   with the same changes. Positions are in drawing units. */

// Names set along a slanted shape: [shape's path, angle, middle x, middle y]
const SLANTED = [
  ['M429.0 178.5 L437.0 178.5 L444.0 187.5 L449.0 187.5 L445.0 202.2 L429.0 185.0 Z', 44, 438.1, 187.6],     // NSD, seated
  ['M149.0 170.5 L157.0 170.5 L164.0 179.5 L169.0 179.5 L165.0 194.2 L149.0 177.0 Z', 44, 158.1, 179.6],
  ['M445.7 185.5 L445.0 177.5 L453.4 169.7 L452.9 164.8 L467.9 167.5 L452.2 184.9 Z', -48, 454.8, 175.3],    // NSD, released
  ['M638.0 190.0 Q622.5 177.0 607.0 155.0 L607.0 167.0 Q622.5 189.0 638.0 202.0 Z', 48, 625.9, 184.4],       // Cdt1
  ['M522.0 116.0 Q547.5 138.0 573.0 168.0 L573.0 180.0 Q547.5 150.0 522.0 128.0 Z', 44, 535.3, 134.2],
  ['M360.5 156.0 Q373.2 178.0 386.0 168.0 L386.0 180.0 Q373.2 190.0 360.5 168.0 Z', 24, 375.2, 174.9],
  ['M329.0 126.0 Q357.5 147.0 386.0 168.0 L386.0 180.0 Q357.5 159.0 329.0 138.0 Z', 36, 359.8, 154.7],
  ['M551.0 126.0 Q522.5 140.5 494.0 155.0 L494.0 167.0 Q522.5 152.5 551.0 138.0 Z', -28, 522.7, 146.3]
];
const CAP_HALF = { NSD: 2.3, Cdt1: 2.8 };   // half the height of the capitals

// Pol alpha-primase: the arrow's tip stays, its tail is longer
const ARROWS = [
  ['176,196 176,216 126,216 126,226 92,206 126,186 126,196', '192,196 192,216 126,216 126,226 92,206 126,186 126,196', 'x="151" y="210"', 'x="150" y="210"'],
  ['764,196 764,216 736,216 736,226 702,206 736,186 736,196', '802,196 802,216 736,216 736,226 702,206 736,186 736,196', 'x="750" y="210"', 'x="760" y="210"']
];

// Parts that cover each other's names in one drawing: [drawing, text to find, its replacement]
const PLACES = [
  // Telomere step 2: Cdk1 lines up with the Sir2-3-4 box below it, and its arrow starts at the box again
  ['step02', '<rect class="protbody" x="60" y="30" width="74" height="26" rx="6"/>\n<text class="glyphlab" x="97" y="47">Cdk1', '<rect class="protbody" x="58" y="30" width="66" height="26" rx="6"/>\n<text class="glyphlab" x="91" y="47">Cdk1'],
  ['step02', 'd="M 138 43 L 210 43"', 'd="M 128 43 L 210 43"'],
  ['step02', 'class="arrowlab" x="174" y="36">phosphorylates', 'class="arrowlab" x="169" y="36">phosphorylates'],
  // Replication: Pol epsilon sits beside GINS, as in step 10, and not on it
  ...['step11', 'cstPOLA'].map(key => [key, '<g id="actor-polein-r" class="act"><g class="pol pole">', '<g id="actor-polein-r" class="act"><g class="pol pole" transform="translate(26 1)">']),
  // The fork lines stop above the letters of GINS and go on below them
  ...['step10', 'cstEJPR', 'cstEJSS'].map(key => [key, /(class="forkline" d="M([\d.]+) 104\.0 L\2 )208\.0"/g, '$1191.0 M$2 209.0 L$2 214.0"']),
  // The line to this name ends above it
  ['cstPOLA', 'x="440.0" y="239.0">proposed', 'x="440.0" y="249.0">proposed'],
  ['cstPOLA', 'x="440.0" y="250.0">origin', 'x="440.0" y="260.0">origin'],
  // The forks run past the origin state, so it moves up
  ['step11', '<g class="capbar">', '<g class="capbar" transform="translate(0 -84)">'],
  // The chromosome: the time marker stays off the phase names, and the names
  // of the origins sit below the DNA that parts in anaphase
  ['chrLIVE', 'class="chrplayhead" d="M50.0 11.0 V31.0"', 'class="chrplayhead" d="M50.0 4.0 V13.5 M50.0 28.5 V31.0"'],
  ['chrLIVE', /(class="chrstate(?: alt)?" x="[\d.]+" y=")(206|218)\.0/g, (m, a, y) => a + (+y + 5) + '.0'],
  ['chrLIVE', /(class="chrstate alt" x="[\d.]+" y=")232\.0/g, '$1233.0'],
  ['chrLIVE', /(class="chrev" x="324.0" y=")218\.0/g, '$1223.0'],
  ['chrLIVE', 'class="chrselring" x="380.0" y="196.0"', 'class="chrselring" x="380.0" y="201.0"'],
  ['chrLIVE', '<rect x="436.0" y="190.0" width="8" height="7.0"/>', '<rect x="436.0" y="190.0" width="8" height="12.0"/>'],
  ['chrLIVE', '<rect x="436.0" y="209.0" width="8" height="33.0"/>', '<rect x="436.0" y="214.0" width="8" height="28.0"/>'],
  ['chrLIVE', 'class="chrtag" x="406.0" y="153.0"', 'class="chrtag" x="406.0" y="151.0"'],
  // Parts come in from below, so the notes move down
  ['step07', /(<text class="notelab" x="[\d.]+" y=")(258|271|284)/g, (m, a, y) => a + (+y + 50)],
  ['step09', /(<text class="notelab" x="[\d.]+" y=")(258|271|284)/g, (m, a, y) => a + (+y + 60)]
];

const SIZES = `
/* Names that need a smaller size to fit their shape (tools/fit-labels.mjs) */
.rif1 + .glyphlab.sm, .rif2 + .glyphlab.sm { font-size: 10px; }
.rad50 + .glyphlab { font-size: 10.5px; }
.phosstar + .glyphlab.xs { font-size: 6px; }
.prot.mind .glyphlab, .prot.tof1 .glyphlab { font-size: 9px; }
.pola .polpath + .glyphlab.sm { font-size: 7.6px; }
`;

function fitLabels(html) {
  // CONTROLLER: the text of a page, a style sheet or a drawing, with names that fit
  return addSizes(widenStars(widenArrows(slantNames(movePlaces(html)))));

  function movePlaces(text) {
    // MODEL: each drawing with its own changes. A drawing may sit in a page or,
    // with its quotes escaped, in a script (TERMINAL)
    return PLACES.reduce((all, [key, from, to]) => all.replace(
      new RegExp(`((?:id="p-${key}"|data-key=\\\\?"${key}\\\\?")[^>]*>)([\\s\\S]*?</svg>)`, 'g'), (m, head, body) => {
        const escaped = body.includes('\\"'), plain = escaped ? body.replaceAll('\\"', '"') : body, moved = plain.replace(from, to);
        return head + (escaped ? moved.replaceAll('"', '\\"') : moved);
      }), text.replace('"anaDy": 20.0', '"anaDy": 10.0'));   // the DNA parts this far in anaphase, short of the names
  }

  function slantNames(text) {
    // MODEL: names turned to run along their shape (TERMINAL)
    return SLANTED.reduce((all, [path, angle, x, y]) => all.replaceAll(
      new RegExp(`(d=(\\\\?")${path.replace(/\./g, '\\.')}\\\\?"/><text class=\\\\?"[\\w ]+\\\\?") x=\\\\?"[\\d.]+\\\\?" y=\\\\?"[\\d.]+\\\\?">(NSD|Cdt1)<`, 'g'),
      (m, before, q, name) => `${before} x=${q}${x}${q} y=${q}${(y + CAP_HALF[name]).toFixed(1)}${q} transform=${q}rotate(${angle} ${x} ${y})${q}>${name}<`), text);
  }
  function widenArrows(text) {
    // MODEL: arrows long enough for their name (TERMINAL)
    return ARROWS.reduce((all, [from, to, at, now]) => all.replaceAll(`points="${from}"/><text class="glyphlab" ${at}`, `points="${to}"/><text class="glyphlab" ${now}`), text);
  }
  function widenStars(text) {
    // MODEL: phosphate stars, and the cleft they seat in, with a middle that holds the P (TERMINAL)
    return text.replace(/(class=\\?"(?:phosstar|archcleft)[\w ]*\\?" d=\\?")M([\d.]+) ([\d.]+) L[^Z]*Z/g, (m, before, x, top) => {
      const cx = +x, cy = +top + 5.5, at = (dx, dy) => `${(cx + dx).toFixed(1)} ${(cy + dy).toFixed(1)}`;
      return `${before}M${at(0, -5.5)} L${at(2.4, -2.4)} L${at(5.5, 0)} L${at(2.4, 2.4)} L${at(0, 5.5)} L${at(-2.4, 2.4)} L${at(-5.5, 0)} L${at(-2.4, -2.4)} Z`;
    });
  }
  function addSizes(text) {
    // MODEL: the smaller sizes, after the drawing's own (TERMINAL)
    return text.replace(/\n\.glyphlab\.(sm|xs) ?\{[^}]*\}\n(?!\.glyphlab\.xs)/, (rule) => rule + SIZES.trimStart());
  }
}

export { fitLabels };
