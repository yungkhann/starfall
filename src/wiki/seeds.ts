/**
 * Hand-picked English articles that open good rabbit holes. "Random topic" draws from these
 * because Wikipedia's own random article is mostly sports seasons and minor athletes.
 */
export const SEEDS: readonly string[] = [
  // the strange and unexplained
  'Voynich manuscript', 'Antikythera mechanism', 'Tunguska event', 'Dancing plague of 1518', 'Great Emu War',
  'Phantom island', 'Wow! signal', 'Mpemba effect', 'Mary Celeste', 'Roanoke Colony', 'Dyatlov Pass incident',
  'Ball lightning', 'Will-o\'-the-wisp', 'Baghdad Battery', 'Codex Seraphinianus', 'Cargo cult', 'Tulip mania',
  // living things
  'Tardigrade', 'Bioluminescence', 'Axolotl', 'Octopus', 'Mycorrhizal network', 'Slime mold', 'Lichen',
  'Turritopsis dohrnii', 'Naked mole-rat', 'Platypus', 'Coelacanth', 'Ginkgo biloba', 'Welwitschia',
  'Venus flytrap', 'Thylacine', 'Passenger pigeon', 'Woolly mammoth', 'Hydrothermal vent',
  // earth and sky
  'Cambrian explosion', 'Snowball Earth', 'Great Oxidation Event', 'Mariana Trench', 'Sargasso Sea', 'Aurora',
  'Tidal locking', 'Lagrange point', 'Neutron star', 'Dark matter', 'Cosmic microwave background',
  'Pale Blue Dot', 'Voyager Golden Record', 'Kessler syndrome', 'Dyson sphere', 'Olbers\'s paradox',
  'Harmonia Macrocosmica', 'Celestial cartography', 'Astrolabe', 'Orrery', 'Sundial',
  // numbers and puzzles
  'Fermi paradox', 'Boltzmann brain', 'Ship of Theseus', 'Banach–Tarski paradox', 'Monty Hall problem',
  'Zeno\'s paradoxes', 'Gödel\'s incompleteness theorems', 'Golden ratio', 'Riemann hypothesis', 'Penrose tiling',
  'Klein bottle', 'Möbius strip', 'Mandelbrot set', 'Conway\'s Game of Life', 'Turing machine', 'Butterfly effect',
  'Maxwell\'s demon', 'Schrödinger\'s cat', 'Double-slit experiment', 'Simulation hypothesis', 'Trolley problem',
  // making things
  'Kintsugi', 'Damascus steel', 'Greek fire', 'Roman concrete', 'Aerogel', 'Vantablack', 'Tyrian purple',
  'Ultramarine', 'Prussian blue', 'Cochineal', 'Risograph', 'Movable type', 'Gutenberg Bible', 'Paper marbling',
  'Origami', 'Jacquard machine', 'Difference engine', 'Mechanical Turk', 'Automaton', 'Enigma machine',
  // places and pasts
  'Library of Alexandria', 'Göbekli Tepe', 'Nazca Lines', 'Rongorongo', 'Linear A', 'Rosetta Stone',
  'Dead Sea Scrolls', 'Terracotta Army', 'Silk Road', 'Timbuktu', 'Petra', 'Angkor Wat', 'Hagia Sophia',
  'Mansa Musa', 'Zimmermann Telegram', 'Quipu', 'Cuneiform',
  // minds and senses
  'Synesthesia', 'Placebo', 'Lucid dream', 'Déjà vu', 'Method of loci', 'Phantom limb', 'Tetrachromacy',
  'Overview effect', 'Circadian rhythm',
  // sound, language and art
  'Theremin', 'Gamelan', 'Tuvan throat singing', 'Musique concrète', 'Glass harmonica', 'Esperanto',
  'Toki Pona', 'Whistled language', 'Pirahã language', 'Ukiyo-e', 'The Garden of Earthly Delights',
  'Bauhaus', 'Brutalist architecture', 'Lorem ipsum', 'Alice\'s Adventures in Wonderland',
];

/** A seed not among the recent ones (unless every seed is recent). */
export function pickSeed(recent: string[], rand: () => number = Math.random): string {
  const skip = new Set(recent);
  const pool = SEEDS.filter((s) => !skip.has(s));
  const from = pool.length ? pool : SEEDS;
  return from[Math.min(from.length - 1, Math.floor(rand() * from.length))];
}
