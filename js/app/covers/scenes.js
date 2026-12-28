/** The ten landscapes of a drawn jacket (CoverScene.kt) and the rule that gives a book its own. */
import { javaHash } from './designs.js';

const FOLDER = new URL('../../../assets/scenes/', import.meta.url).href;
// The order is part of the rule. [name, paper, ink, base]
const SCENES = [
  ['river', '#8ED8CC', '#0C3640', '#12344D'], ['hills', '#F5C2AE', '#4C223D', '#362749'], ['orbit', '#E2DFB6', '#252933', '#252933'],
  ['dunes', '#FFD981', '#68231B', '#5B2A34'], ['lake', '#96C7DD', '#0F2C46', '#112C46'], ['meadow', '#FFB973', '#47201B', '#273C39'],
  ['city', '#39335B', '#FFDFB4', '#1B1B38'], ['beacon', '#FFDFA8', '#143040', '#133949'], ['moon', '#423978', '#FFEAC6', '#261D45'],
  ['valley', '#F9D697', '#163831', '#10362E'],
];
/** 'river' … 'valley', and also 'coast', 'coast-night', 'beacon-night'. */
export const sceneUrl = (name) => `${FOLDER}${name}.svg`;

export function sceneOf(title, author) {
  const key = javaHash(`${String(title ?? '').trim()}|${String(author ?? '').trim()}`.normalize('NFC').toLowerCase());
  const [name, paper, ink, base] = SCENES[key % 10];
  return { name, paper, ink, base, mirrored: Math.floor(key / 10) % 2 === 1 };
}

/** coverTitleSize: in 300ths of the jacket's width. */
export const jacketTitle = (title) => (title.length <= 13 && title.split(' ').every((word) => word.length <= 9) ? 45 : title.length <= 22 ? 37 : 30);
