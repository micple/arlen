/**
 * The words of story/hooks.js, under their Android resource names. Written by tools/reports/badges/build-strings.mjs from tools/app2/strings: correct them there, not here.
 * A list (an Android string-array) is registered item by item: story_ranks:0, story_ranks:1. register() does that for any language.
 */
import { registerAppLanguage } from '../index.js';

export function register(code, dict) {
  registerAppLanguage(code, Object.fromEntries(Object.entries(dict).flatMap(([key, text]) => (Array.isArray(text) ? text.map((item, i) => [`${key}:${i}`, item]) : [[key, text]]))));
}

register('en', {
  story_display_full: "Full screen",
  story_display_brief: "Briefly above the cover",
  story_display_quiet: "No message",
  story_mode_hidden: "Hidden",
  story_ranks: ["New listener","Story explorer","Story collector","Keeper of books","Chronicler","Story weaver","Library sage","Grand archivist","Master of imagination","Circle of legends","Legend of Arlen"],
  story_new_badge_count: "New badges · %1$s",
});

register('pl', {
  story_display_full: "Na pełnym ekranie",
  story_display_brief: "Krótko nad okładką",
  story_display_quiet: "Bez komunikatu",
  story_mode_hidden: "Ukryty",
  story_ranks: ["Początkujący słuchacz","Odkrywca opowieści","Kolekcjoner historii","Strażnik ksiąg","Kronikarz","Tkacz opowieści","Mędrzec biblioteki","Wielki archiwista","Władca wyobraźni","Krąg legend","Legenda Arlen"],
  story_new_badge_count: "Nowe odznaki · %1$s",
});
