// The people on the Organizers board: the people who run AI Beavers, each with their lodge (the city they run), their
// name and their link, kept for a later change and not drawn (the address as text, without https:// and www.; text
// only, never a click). Changing who is on the board is a change to this list alone; the drawing reads it (board.ts,
// layout.ts).
//
// Taken from the Beavership page of the AI Beavers website (https://ai-beavers.com/beavership) as read on 2026-12-04,
// in the page's order, and confirmed by the maintainer that day. Only a maintainer adds, changes or removes an entry:
// never make up, complete or correct a name or a link. The entries of a lodge stand together.

export interface Organizer {
  /** The city the person runs, written as the website writes it. */
  lodge: string;
  /** As the person wants it written. */
  name: string;
  /** Their link as text, without https:// and www. */
  link: string;
}

/** Characters a lodge and a name may have, so that each fits on one line of its column in large writing (list.test.ts
 *  holds the list to these; layout.ts `fit` writes everything smaller where the widest would not fit its column). The link
 *  is kept, not drawn. */
export const LODGE_CHARS = 16, NAME_CHARS = 12;

export const ORGANIZERS: readonly Organizer[] = [
  { lodge: "Berlin", name: "Asami", link: "linkedin.com/in/asami-morita" },
  { lodge: "Cluj-Napoca", name: "Vasile", link: "linkedin.com/in/vasile-schipor-57130921a" },
  { lodge: "Denver", name: "CJ", link: "linkedin.com/in/brewercj" },
  { lodge: "Dortmund", name: "Opeyemi", link: "linkedin.com/in/opeyemi-emmanuel-osoba" },
  { lodge: "Dortmund", name: "Ikechukwu", link: "linkedin.com/in/chibuikeikechukwu" },
  { lodge: "Frankfurt", name: "Ron", link: "linkedin.com/in/ronjuniorvancann" },
  { lodge: "Hamburg", name: "Alex", link: "linkedin.com/in/alexanderzakharov11" },
  { lodge: "Hamburg", name: "Vlady", link: "linkedin.com/in/v-nyz" },
  { lodge: "Hamburg", name: "Malte", link: "linkedin.com/in/sussdorff" },
  { lodge: "Hamburg", name: "Andreas", link: "linkedin.com/in/andreaswissel" },
  { lodge: "Hamburg", name: "Jurij", link: "linkedin.com/in/jurij-koch" },
  { lodge: "Hamburg", name: "Sebil", link: "linkedin.com/in/sebil-satici" },
  { lodge: "Hamburg", name: "Rodrigo", link: "linkedin.com/in/rodrigo-r-espitia-2235023aa" },
  { lodge: "Hamburg", name: "Jonah", link: "linkedin.com/in/grosshanten" },
  { lodge: "Hamburg", name: "Shrouk", link: "linkedin.com/in/shroukehab" },
  { lodge: "Hamburg", name: "Alexander", link: "linkedin.com/in/alexander-nguyen-318158181" },
  { lodge: "Hamburg", name: "Hendrik", link: "linkedin.com/in/hendrik-johannsen-336420169" },
  { lodge: "Istanbul", name: "Resat", link: "linkedin.com/in/resatugurulu" },
  { lodge: "Kiel", name: "Gerret", link: "linkedin.com/in/gerret-halberstadt" },
  { lodge: "Kiel", name: "Daniel", link: "linkedin.com/in/dbanck" },
  { lodge: "London", name: "Igor", link: "linkedin.com/in/iveselukha" },
  { lodge: "Lüneburg", name: "Silas", link: "linkedin.com/in/silas-johannes-kruckenberg" },
  { lodge: "Milan", name: "Fabio", link: "linkedin.com/in/fabiogeisler" },
  { lodge: "Milan", name: "Sam", link: "linkedin.com/in/sam-luka-sonntag-483ab3242" },
  { lodge: "Munich", name: "Saman", link: "linkedin.com/in/saman-hashemian-0b559332" },
  { lodge: "New York", name: "Gregory", link: "linkedin.com/in/gregory-mcgann-261851ab" },
  { lodge: "New York", name: "simon", link: "linkedin.com/in/simonrglenn" },
  { lodge: "Padova", name: "Victor", link: "linkedin.com/in/victormotricala" },
  { lodge: "San Francisco", name: "Federico", link: "linkedin.com/in/federicodeponte" },
  { lodge: "San Francisco", name: "Najmuzzaman", link: "linkedin.com/in/najmuzzaman" },
  { lodge: "San Francisco", name: "Brandon", link: "linkedin.com/in/brandon-corona-bhardwaj" },
  { lodge: "San Salvador", name: "Walter", link: "linkedin.com/in/wmoralesdev" },
  { lodge: "Vienna", name: "Vincent", link: "linkedin.com/in/vincent-rohde-wu" },
  { lodge: "Vienna", name: "Kiarash", link: "linkedin.com/in/kiarash-na" },
  { lodge: "Bangkok", name: "Peak", link: "linkedin.com/in/peak-euarchukiati-a5915679" },
  { lodge: "Buenos Aires", name: "Juampi", link: "linkedin.com/in/juampihernandez" },
  { lodge: "Cambridge", name: "Alexey", link: "linkedin.com/in/zakalex-work" },
  { lodge: "Dublin", name: "Gokmen", link: "linkedin.com/in/gokmen-o-3350b727a" },
  { lodge: "Dublin", name: "Adam", link: "linkedin.com/in/adam-alioua" },
  { lodge: "Gothenburg", name: "Marten", link: "linkedin.com/in/marten-winkler" },
  { lodge: "Limassol", name: "Oleg", link: "linkedin.com/in/chumakovo" },
  { lodge: "Stuttgart", name: "Niklas", link: "linkedin.com/in/niklasknezevic" },
];
