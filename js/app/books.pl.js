/**
 * The Polish library: 119 titles on the same eight shelves. Twelve can be heard, in recordings from Wolne Lektury (recordings.pl.data.js).
 *
 * THE TABLE OF ROLES. A Polish book that can be heard has the id of the English book whose place it takes in the demonstrations, so everything that names a
 * book by its id (the cover, the chapters, the queue, the badges, the downloads) always finds one with a recording. An id is never shown to a visitor.
 *
 *   id, as in books.js                 the Polish book                       its folder in audio-pl/
 *   treasure-island                    Wyspa skarbów (featured)              wyspa-skarbow
 *   around-the-world-in-eighty-days    20 000 mil podmorskiej żeglugi        20-000-mil-podmorskiej-zeglugi
 *   the-time-machine                   Wehikuł czasu                         wehikul-czasu
 *   the-war-of-the-worlds              Fabryka Absolutu (files)              fabryka-absolutu
 *   hound-of-the-baskervilles          Pies Baskerville’ów (finished)        pies-baskervilleow
 *   dr-jekyll-and-mr-hyde              Doktor Jekyll i pan Hyde (files, finished)  doktor-jekyll-i-pan-hyde
 *   the-call-of-the-wild               Studium w szkarłacie                  studium-w-szkarlacie
 *   pride-and-prejudice                Znachor (chapter 18)                  znachor
 *   frankenstein                       Portret Doriana Graya (finished)      portret-doriana-graya
 *   alice-in-wonderland                Alicja w Krainie Czarów (finished)    alicja-w-krainie-czarow
 *   the-wind-in-the-willows            O czym szumią wierzby                 o-czym-szumia-wierzby
 *   a-christmas-carol                  Opowieść wigilijna (files, part 2)    opowiesc-wigilijna
 *
 * The books of the English places that have no Polish recording are here too, silent, with ids of their own: 'pl-…' (OWN).
 * `design`: a cover follows the book and not its place, so Wojna światów has the one of The War of the Worlds. `genre`: as a Polish file would say it.
 */
const numbered = (count, name) => Array.from({ length: count }, (_, i) => name(i + 1, String(i + 1).padStart(2, '0')));
const chapters = (count) => numbered(count, (n) => `Rozdział ${n}`);

/** Those that can be heard. `start`, `favorite` and `format` come from the English book of the same id. */
const HEARD = {
  'treasure-island': { audio: 'wyspa-skarbow', title: 'Wyspa skarbów', author: 'Robert Louis Stevenson', genre: 'Przygodowe', design: 'PR04', tags: ['adventure', 'sea'] },
  'around-the-world-in-eighty-days': { audio: '20-000-mil-podmorskiej-zeglugi', title: '20\u00a0000 mil podmorskiej żeglugi', author: 'Juliusz Verne', genre: 'Przygodowe', design: 'TH05', tags: ['adventure', 'sea'] },
  'the-time-machine': { audio: 'wehikul-czasu', title: 'Wehikuł czasu', author: 'Herbert George Wells', genre: 'Fantastyka naukowa', design: 'SF05', tags: ['science fiction'] },
  'the-war-of-the-worlds': { audio: 'fabryka-absolutu', title: 'Fabryka Absolutu', author: 'Karel Čapek', genre: 'Fantastyka naukowa', design: 'UN12', tags: ['science fiction'] },
  'hound-of-the-baskervilles': { audio: 'pies-baskervilleow', title: 'Pies Baskerville’ów', author: 'Arthur Conan Doyle', genre: 'Kryminał', design: 'HO01', tags: ['mystery'] },
  'dr-jekyll-and-mr-hyde': { audio: 'doktor-jekyll-i-pan-hyde', title: 'Doktor Jekyll i pan Hyde', fileName: 'Jekyll i Hyde', author: 'Robert Louis Stevenson', genre: 'Horror', design: 'PS08', tags: ['gothic'] },
  'the-call-of-the-wild': { audio: 'studium-w-szkarlacie', title: 'Studium w szkarłacie', author: 'Arthur Conan Doyle', genre: 'Kryminał', design: 'KR07', tags: ['mystery'] },
  'pride-and-prejudice': { audio: 'znachor', title: 'Znachor', author: 'Tadeusz Dołęga-Mostowicz', genre: 'Powieść obyczajowa', design: 'UN13', tags: ['romance'] },
  frankenstein: { audio: 'portret-doriana-graya', title: 'Portret Doriana Graya', author: 'Oscar Wilde', genre: 'Klasyka', design: 'UN21', tags: ['gothic'] },
  'alice-in-wonderland': { audio: 'alicja-w-krainie-czarow', title: 'Alicja w Krainie Czarów', author: 'Lewis Carroll', genre: 'Fantastyka', design: 'FA04', tags: ['children'] },
  'the-wind-in-the-willows': { audio: 'o-czym-szumia-wierzby', title: 'O czym szumią wierzby', author: 'Kenneth Grahame', genre: 'Fantastyka', design: 'PR07', tags: ['children'] },
  'a-christmas-carol': { audio: 'opowiesc-wigilijna', title: 'Opowieść wigilijna', author: 'Charles Dickens', design: 'LP08' }, // the file says no genre, as in English
};

/** Silent books of the Polish library alone. Three stand in the places of silent books that can be heard in Polish, the others at the end of their shelves. */
const OWN = {
  'twenty-thousand-leagues': { id: 'pl-wojna-swiatow', title: 'Wojna światów', author: 'Herbert George Wells', duration: '6:42:10', titles: chapters(27), genre: 'Fantastyka naukowa', design: 'SF07', tags: ['science fiction'] },
  // Finished: the badge under the seal of chapter 13 is the one for this book (story/record.js).
  'a-study-in-scarlet': { id: 'pl-frankenstein', title: 'Frankenstein', author: 'Mary Shelley', duration: '6:12:00', titles: chapters(24), genre: 'Horror', design: 'HO06', tags: ['gothic'], start: 'finished' },
  'the-picture-of-dorian-gray': { id: 'pl-duma-i-uprzedzenie', title: 'Duma i uprzedzenie', author: 'Jane Austen', duration: '11:20:15', titles: chapters(61), genre: 'Romans', design: 'RO01', tags: ['romance'] },
};
const MORE = [
  { id: 'pl-zew-krwi', shelf: 'adventure', title: 'Zew krwi', author: 'Jack London', duration: '3:18:40', titles: chapters(7), genre: 'Przygodowe', design: 'PR06', tags: ['adventure'] },
  { id: 'pl-w-80-dni', shelf: 'adventure', title: 'W\u00a080 dni dookoła świata', author: 'Juliusz Verne', duration: '7:24:30', titles: chapters(37), genre: 'Przygodowe', design: 'PR08', tags: ['adventure'] },
  { id: 'pl-na-srebrnym-globie', shelf: 'scifi', title: 'Na srebrnym globie', author: 'Jerzy Żuławski', duration: '12:36:20', titles: chapters(32), genre: 'Fantastyka naukowa', design: 'UN11', tags: ['science fiction'] },
];

/** The genres of the silent books and the course, in the words of a Polish file. */
const GENRES = {
  Adventure: 'Przygodowe', 'Science Fiction': 'Fantastyka naukowa', Horror: 'Horror', Crime: 'Kryminał', Romance: 'Romans', Classics: 'Klasyka', Fantasy: 'Fantastyka',
  'Fairy tales': 'Baśnie', Psychology: 'Psychologia', Philosophy: 'Filozofia', 'Self-help': 'Poradnik', Language: 'Nauka języków', Podcast: 'Podcast',
};
/** What the parts of a silent book are called where they are not chapters: a word before the number, or all of them. */
const PARTS = {
  we: 'Zapis', meditations: 'Księga', 'the-adventures-of-sherlock-holmes': 'Opowiadanie', 'the-innocence-of-father-brown': 'Opowiadanie', 'the-jungle-book': 'Opowiadanie', 'the-happy-prince': 'Baśń',
  rur: ['Prolog', 'Akt I', 'Akt II', 'Akt III'],
};
/** A silent book of books.silent.js under its Polish title. Polish editions divide and name chapters each in its own way, so they have numbers only. */
function silent({ pl: [title, author], ...def }) {
  const own = PARTS[def.id];
  const titles = Array.isArray(own) ? own : def.titles?.map((_, i) => (def.format === 'files' ? `${title} - ${String(i + 1).padStart(2, '0')}` : `${own ?? 'Rozdział'} ${i + 1}`));
  return { ...def, title, author, genre: GENRES[def.genre], ...(titles && { titles }) };
}

const episodes = (names) => names.map((name, i) => `Odcinek ${String(i + 1).padStart(2, '0')} - ${name}`);
const SHOWS = {
  'kettle-and-compass': ['Czajnik i kompas', ['Nocny prom', 'Mapa bez północy', 'Herbata na granicy', 'Pociąg, który się nie spieszy', 'Zgubiony bagaż', 'Jedna ulica, cztery pory roku', 'Autobus latarnika', 'Zapowiadają deszcz', 'Niewysłane pocztówki', 'Dłuższą drogą do domu']],
  'the-lantern-hour': ['Godzina z latarnią', ['Okno zegarmistrza', 'Kroki na molo', 'Pożyczony płaszcz', 'Pod dziewiątką nikogo nie ma', 'Śnieg na torach', 'Ostatni tramwaj', 'Głos w sadzie', 'Szklany ogród']],
  'a-shed-full-of-clocks': ['Szopa pełna zegarów', ['Ten, który chodzi do tyłu', 'Kominek babci', 'Oliwa i cierpliwość', 'Kukułka bez głosu', 'Zegar dworcowy', 'Zegar słoneczny na pochmurne dni', 'Brakująca wskazówka', 'Dzień nakręcania', 'Dwanaście naraz']],
  'harbour-street-after-rain': ['Portowa po deszczu', ['Kałuże', 'Piekarz wstaje wcześnie', 'Na piętrze, nad składem sieci', 'Pożyczony parasol', 'Prom się spóźnia', 'Światła na wodzie', 'Zamykamy']],
  'the-unsent-telegram': ['Niewysłany telegram', ['Stop', 'Najwyżej czterdzieści słów', 'Urzędnik, który robił kopie', 'Zły adres', 'Odpowiedź opłacona', 'Doręczono rowerem', 'Ostatnia linijka']],
  'moss-on-the-signpost': ['Mech na drogowskazie', ['Siedem mil donikąd', 'Droga poganiaczy bydła', 'Ławka z widokiem', 'Błoto', 'Gospoda, która się przeniosła', 'Liczymy mosty', 'Na skróty', 'Do domu przy latarni']],
  'nine-kinds-of-fog': ['Dziewięć rodzajów mgły', ['Mgła od morza', 'Mgła w dolinie', 'Ta, która słucha', 'Para', 'Mgła, która zamarza', 'Dym', 'Ta żółta', 'Oddech na szybie', 'Do południa się przejaśni']],
  'the-second-hand-atlas': ['Atlas z drugiej ręki', ['Cudze notatki ołówkiem', 'Brakująca strona', 'Kraje, których już nie ma', 'Ślad po kawie na Pacyfiku', 'Źle złożona mapa', 'Indeks', 'Nie w skali', 'Tu rosną ogrody']],
  'supper-with-a-quiet-ghost': ['Kolacja z cichym duchem', ['Dodatkowe nakrycie', 'Zimna zupa', 'Krzesło przy oknie', 'Dokładka', 'Zmywanie', 'Dobranoc, kimkolwiek jesteś']],
  'notes-from-the-night-allotment': ['Zapiski z nocnej działki', ['Nasiona po ciemku', 'Ścieżka lisa', 'Ślimaki, przepraszam', 'Deszcz na dachu altanki', 'Fasola w świetle księżyca', 'Radio sąsiada', 'Pierwszy przymrozek', 'Przekopywanie']],
};

/** The Polish library, from the English one: the same shape, the same order, the same places for a first-time visitor. The courses are Italian in both. */
export function polishBooks(english) {
  return [...english.flatMap((def) => {
    if (HEARD[def.id]) { const { title, author, genre, design, tags, ...place } = def; return [{ ...place, lang: 'pl', ...HEARD[def.id] }]; }
    if (SHOWS[def.id]) { const [title, names] = SHOWS[def.id]; return [{ ...def, lang: 'pl', title, titles: episodes(names), genre: 'Podcast' }]; }
    if (def.kind === 'courses') return [{ ...def, genre: GENRES.Language }];
    const here = OWN[def.id] ? { shelf: def.shelf, ...OWN[def.id] } : silent(def);
    const last = english.findLast((other) => other.shelf === def.shelf) === def;
    return [here, ...(last ? MORE.filter((more) => more.shelf === def.shelf) : [])].map((book) => ({ ...book, lang: 'pl' }));
  })];
}

/** The first books of each shelf, those that can be heard. The silent ones follow. */
export const POLISH_FIRST = {
  adventure: ['treasure-island', 'around-the-world-in-eighty-days'],
  scifi: ['the-war-of-the-worlds', 'the-time-machine'],
  mystery: ['hound-of-the-baskervilles', 'dr-jekyll-and-mr-hyde', 'the-call-of-the-wild'],
  novels: ['pride-and-prejudice', 'frankenstein', 'a-christmas-carol'],
  bedtime: ['alice-in-wonderland', 'the-wind-in-the-willows'],
};

/** Which recording of the free catalogue is which of these books: the ones a visitor can really sample and download here (catalog/data.js). */
export const POLISH_HOSTED = {
  'wl:wyspa-skarbow': 'treasure-island', 'wl:20-000-mil-podmorskiej-zeglugi': 'around-the-world-in-eighty-days', 'wl:wells-wehikul-czasu': 'the-time-machine',
  'wl:capek-fabryka-absolutu': 'the-war-of-the-worlds', 'wl:pies-baskervilleow': 'hound-of-the-baskervilles', 'wl:stevenson-dr-jekyll-i-mr-hyde': 'dr-jekyll-and-mr-hyde',
  'wl:doyle-studium-w-szkarlacie': 'the-call-of-the-wild', 'wl:znachor': 'pride-and-prejudice', 'wl:wilde-portret-doriana-graya': 'frankenstein',
  'wl:carroll-alicja-w-krainie-czarow': 'alice-in-wonderland', 'wl:o-czym-szumia-wierzby': 'the-wind-in-the-willows',
};
