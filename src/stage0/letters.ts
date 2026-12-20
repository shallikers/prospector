import glyphs from '../data/letters.json';

/**
 * The series' display letters: chunky polygon glyphs with a gold face and a
 * dark edge, as in Space Protector. Each glyph is an outline and its holes,
 * in units where a letter is 1 wide and 1.3 tall, with y going up. They are
 * drawn as SVG paths, so they are sharp at any size.
 */

interface Glyph {
  readonly o: readonly (readonly [number, number])[];
  readonly h: readonly (readonly (readonly [number, number])[])[];
}

const GLYPHS = glyphs as unknown as Readonly<Record<string, readonly Glyph[]>>;
const HEIGHT = 1.3;
/** Each letter's advance, as a share of its width. */
const ADVANCE = 1.28;
const SVG = 'http://www.w3.org/2000/svg';

/** The path data for a piece of text, in glyph units. Letters it lacks are left as spaces. */
export function lettersPath(text: string): { d: string; width: number } {
  let d = '';
  const upper = text.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    const parts = GLYPHS[upper[i]!];
    if (!parts) continue;
    const x0 = i * ADVANCE;
    for (const part of parts) {
      for (const ring of [part.o, ...part.h]) {
        ring.forEach(([x, y], j) => {
          d += `${j === 0 ? 'M' : 'L'}${(x0 + x).toFixed(3)} ${(HEIGHT - y).toFixed(3)}`;
        });
        d += 'Z';
      }
    }
  }
  return { d, width: Math.max(0, upper.length * ADVANCE - (ADVANCE - 1)) };
}

let gradients = 0;

/**
 * An SVG element showing text in the display letters, scaled by CSS to its
 * box's height. The face is the series' gold, over a dark edge offset down
 * and right.
 */
export function letters(text: string, className = 'letters'): SVGSVGElement {
  const { d, width } = lettersPath(text);
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', className);
  svg.setAttribute('viewBox', `0 0 ${(width + 0.06).toFixed(3)} ${HEIGHT + 0.06}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', text);
  const id = `gold-${++gradients}`;
  svg.innerHTML =
    `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">` +
    '<stop offset="0" stop-color="#FFE08A"/><stop offset="0.5" stop-color="#FFC21F"/><stop offset="1" stop-color="#E09A10"/>' +
    '</linearGradient></defs>' +
    `<path d="${d}" fill="#7A2E0C" fill-rule="evenodd" transform="translate(0.045 0.045)"/>` +
    `<path d="${d}" fill="url(#${id})" fill-rule="evenodd"/>`;
  return svg;
}

/** Put text in the display letters into an element, replacing what was there. */
export function setLetters(el: Element, text: string): void {
  if (el.getAttribute('data-text') === text) return;
  el.setAttribute('data-text', text);
  el.replaceChildren(letters(text));
}
