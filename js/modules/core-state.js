/**
 * core-state.js
 * Central state management and taxonomy definitions.
 * FIX: Wrapped all localStorage reads in try/catch to prevent crashes in
 * private/sandboxed browsing contexts.
 */

function safeLocalGet(key, fallback) {
  try { return localStorage.getItem(key) || fallback; } catch(e) { return fallback; }
}

// Single source of truth for the taxonomy axes. Anywhere that resets or
// iterates over filter keys MUST derive from this list, never hardcode.
export const FILTER_KEYS = [
  'brand', 'designer', 'era', 'politics', 'theories',
  'gender', 'materials', 'geography', 'anatomy', 'format', 'moment'
];

export function emptyFilters() {
  return Object.fromEntries(FILTER_KEYS.map(k => [k, null]));
}

export const AppState = {
  currentView: 'grid',
  // Phase 1/2 redesign: visual (image grid) | index (brutalist table)
  viewMode: safeLocalGet('lexicon.view-mode', 'visual'),
  selectedEntryId: null,
  currentImageIndex: 0,
  activeTaxonomy: null,
  language: safeLocalGet('lexicon-lang', 'en'),
  filters: emptyFilters(),
  analyticalCat: null,
  searchQuery: '',
  bookmarksOnly: false,
  archivalFolders: [],
  activeFolderId: null,
  previousView: 'grid',
  activeHotspot: null,
  // Default: the newest additions to the archive first. (New storage key:
  // the old one could hold 'default', which the old button mislabelled "Newest".)
  sortMode: safeLocalGet('lexicon.sort', 'added-desc'),
  yearRange: { min: 1980, max: 2025 },
};

// The year filter's limits: the earliest and latest show in the archive.
// Start wide, then setYearBounds() narrows them once the shows have loaded,
// so the slider never offers years with no shows in them.
export const YEAR_BOUNDS = { min: 1980, max: 2025 };
export function setYearBounds(entries) {
  const ys = (entries || []).map(e => parseInt(e.year, 10)).filter(Number.isFinite);
  if (!ys.length) return;
  const wasAll = !isYearFiltered();
  YEAR_BOUNDS.min = Math.min(...ys);
  YEAR_BOUNDS.max = Math.max(...ys);
  const yr = AppState.yearRange;
  AppState.yearRange = wasAll ? { ...YEAR_BOUNDS } : {
    min: Math.max(YEAR_BOUNDS.min, Math.min(yr.min, YEAR_BOUNDS.max)),
    max: Math.min(YEAR_BOUNDS.max, Math.max(yr.max, YEAR_BOUNDS.min)),
  };
}
export function isYearFiltered(yr = AppState.yearRange) {
  return !!yr && (yr.min > YEAR_BOUNDS.min || yr.max < YEAR_BOUNDS.max);
}

export let gridIntersectionObserver = null;
export function setGridIntersectionObserver(observer) {
  gridIntersectionObserver = observer;
}

// (stickyNotes export removed — render-detail.js uses its own internal
// colors map and no other module reads this. See audit pass 2.)

// replace=true → replaceState (same entry, different image); false → pushState (new entry)
export function updateHash(id, replace = false) {
  if (id && id.startsWith('detail/')) {
    const parts = id.split('/');
    const entryId = parts[1];
    const imgIdx  = parts[2] || '0';
    // The first look is the entry itself: /entry/slug, not /entry/slug/0
    // (a trailing /0 read like a bug). Later looks keep their number.
    const url = imgIdx === '0' ? `/entry/${entryId}` : `/entry/${entryId}/${imgIdx}`;
    if (replace) {
      history.replaceState({ entryId, imgIdx }, '', url);
    } else {
      history.pushState({ entryId, imgIdx }, '', url);
    }
  } else if (id) {
    // non-detail hash (legacy fallback, e.g. grid views)
    window.location.hash = id;
  } else {
    // closing detail — replace rather than push so the entry doesn't live in
    // the back-stack. Filter state is restored by syncHashFromState() in app.js.
    history.replaceState(null, '', '/');
  }
}

export const taxonomyData = {
  brand: [
    '5000','Aaron Esh','Acne Studios','Alessandra Rich','Alexander McQueen','Alexander Wang','Altuzarra','Ann Demeulemeester',
    'Anna Sui','Anrealage','Ashish','Avavav','Azzedine Alaïa','Balenciaga','Balmain','Barragán','Batsheva','Bethany Williams','Bode','Bora Aksu','Bottega Veneta',
    'Botter','Brunello Cucinelli','Burberry','Calvin Klein','Carolina Herrera','Celine','Chanel','Charles Jeffrey Loverboy','Charlie Constantinou',
    'Chloé', 'Chopova Lowena','Christian Siriano','Chromat','Christian Dior','Christian Lacroix','Christopher John Rogers','Christopher Kane','Collina Strada','Comme des Garçons',
    'Coperni','Courrèges','Craig Green','Di Petsa','Diesel','Dilara Findikoglu','Dolce & Gabbana','Donna Karan',
    'Doublet','Dries Van Noten','Dsquared2','Duran Lantink','Eckhaus Latta','Edeline Lee','Elena Velez','Elie Saab','Emilia Wickstead','Erdem','Ermenegildo Zegna','Etro','Eudon Choi','Fashion East','Fear of God',
    'Fendi','FILIPINXT','Francesca Lake','Gabriela Hearst','Ganni','Gareth Pugh','Gaurav Gupta','Giorgio Armani','Givenchy','Gosha Rubchinskiy','Gucci','Guo Pei',
    'Gypsy Sport','Haider Ackermann','Harris Reed','Helmut Lang','Hermès','Hood By Air','Hussein Chalayan','Imane Ayissi','Imitation of Christ','Iris van Herpen','Isaac Mizrahi','Issey Miyake',
    'JW Anderson','Jacquemus','Jean Paul Gaultier','Jil Sander','John Galliano',
    'Junya Watanabe','Kenneth Ize','Kenzo','Khaite','Kiko Kostadinov','Labrum London','Lagos Space Programme','Lanvin','Loewe','Loro Piana',
    'Louis Vuitton','Luar','Lukhanyo Mdingi','Maison Margiela','Manish Arora','Marc Jacobs','Marine Serre','Mark Fast','Marni','Martine Rose','Martine Sitbon','Masha Popova','Matières Fécales','Max Mara',
    'Michael Kors','Miguel Adrover','Missoni','Mithridate','Miu Miu','Molly Goddard','Moschino','Mowalola','Mulberry','Natasha Zinko','Noir Kei Ninomiya','Off-White','Olivier Theyskens',
    'Oscar de la Renta','Oscar Ouyang','Paco Rabanne','Paolo Carzana','Patrick McDowell','Pauline Dujancourt','Pedro Lourenço','Perry Ellis','Petra Fagerström','Philip Treacy','Prabal Gurung','Prada','Proenza Schouler','Pyer Moss','Raf Simons','Rahul Mishra','Ralph Lauren',
    'Richard Quinn','Rick Owens','Robert Wun','Roberto Cavalli','Rodarte','Roksanda','Romeo Gigli','Sacai','Saint Laurent',
    'Salvatore Ferragamo','Schiaparelli','Simone Rocha','Sonia Rykiel','Stefan Cooke','Stella Jean','Stella McCartney','Sunnei','Susan Fang','Talia Byre','Telfar',
    'The Row','Thebe Magugu','Thierry Mugler','Thom Browne','Todd Oldham',"Tod's",'Toga','Tolu Coker','Tom Ford','Tomo Koizumi','Trussardi',
    'Undercover','Valentino','Vaquera','Versace','Vetements','Viktor & Rolf','Vivienne Westwood',
    'Wales Bonner','Walter Van Beirendonck','Who Decides War','Willy Chavarria','Wooyoungmi','Xuly Bët','Y/Project','Yaku','Yeezy','Yohji Yamamoto','Yuhan Wang'
  ],
  designer: [
    'Aaron Esh','Adante Leyesa','Adeju Thompson','Alber Elbaz','Alessandra Rich','Alessandro Michele','Alessandro Sartori',
    'Alexander McQueen','Alexander Wang','Angela Missoni','Ann Demeulemeester','Anna Sui','Arnaud Vaillant','Ashish Gupta','Azzedine Alaïa','Batsheva Hay','Beate Karlsson','Becca McCharen-Tran','Benjamin A. Huseby',
    'Bessie Besana','Bethany Williams','Bora Aksu','Brunello Cucinelli','Bryn Taubensee','Calvin Klein','Carolina Herrera','Catherine Holstein','Charles Jeffrey','Charlie Constantinou','Chemena Kamali','Chitose Abe','Christian Lacroix',
    'Christian Siriano','Christopher John Rogers','Christopher Kane','Consuelo Castiglioni','Craig Green','Dan Caten','Daniel Fletcher','Daniel Lee',
    'Daniel Roseberry','Dean Caten','Demna Gvasalia','Dilara Findikoglu','Dimitra Petsa','Ditte Reffstrup','Domenico Dolce','Donatella Versace','Donna Karan',
    'Dries Van Noten','Duran Lantink','Edeline Lee','Elena Velez','Elie Saab','Emilia Wickstead',
    'Emily Adams Bode','Emma Chopova','Erdem Moralıoğlu','Eudon Choi','Everard Best','Fausto Puglisi','Fernando Garcia','Foday Dumbuya',
    'Francesca Lake','Franco Moschino','Gabby Garcia','Gabriela Hearst','Gareth Pugh','Gaurav Gupta','Gianni Versace','Giorgio Armani','Glenn Martens','Gosha Rubchinskiy','Grace Wales Bonner','Guo Pei',
    'Haider Ackermann','Hannah Rose Dalton','Harris Reed','Hedi Slimane',
    'Helmut Lang','Hillary Taymour','Hubert de Givenchy','Hussein Chalayan','Ian Griffiths','Imane Ayissi','In-house Design Team','Iris van Herpen','Isaac Mizrahi','Issey Miyake',
    'Jack McCollough','Jake Burt','Jasmine Baac','Jean Paul Gaultier','Jeremy Scott','Jerry Lorenzo',
    'John Galliano','Jonathan Anderson','Jonny Johansson','Joseph Altuzarra','Julien Dossena','Jun Takahashi','Junya Watanabe',
    'Kanye West','Karl Lagerfeld','Kate Mulleavy','Kei Ninomiya','Kenneth Ize','Kerby Jean-Raymond','Kiko Kostadinov','Kim Jones','Kunihiko Morinaga',
    'Lamine Badian Kouyaté','Laura Kim','Laura Lowena','Laura Mulleavy','Lazaro Hernandez','Leo Bartolome','Lisi Herrebrugh','Loris Messina','Lukhanyo Mdingi','Manish Arora','Marc Jacobs',
    'Marco De Vincenzo','Maria Grazia Chiuri','Marine Serre','Mark Fast','Martin Margiela','Martine Rose','Martine Sitbon','Masayuki Ino','Masha Popova','Matt Damhave','Matteo Tamburini','Matthew M. Williams','Matthieu Blazy','Maximilian Davis',
    'Michael Kors','Miguel Adrover','Mike Eckhaus','Miuccia Prada','Molly Goddard','Mowalola Ogunlesi',
    'Natasha Zinko','Nicolas Di Felice','Nicolas Ghesquière','Nigo','Olivier Rousteing','Olivier Theyskens','Oscar Ouyang','Paolo Carzana','Patric DiCaprio','Patrick McDowell',
    'Pauline Dujancourt','Pedro Lourenço','Petra Fagerström','Pharrell Williams','Philip Treacy','Phoebe Philo','Pierpaolo Piccioli',
    'Pieter Mulier','Prabal Gurung','Raf Simons','Rahul Mishra','Ralph Lauren','Raul Lopez','Rei Kawakubo','Riccardo Tisci','Richard Quinn',
    'Rick Owens','Rio Uribe','Robert Wun','Robyn Lynch','Roksanda Ilincic','Rolf Snoeren','Romeo Gigli',
    'Rushemy Botter','Seán McGirr','Sébastien Meyer','Serhat Işık','Shayne Oliver','Simon Porte Jacquemus',
    'Simone Rizzo','Simone Rocha','Sonia Rykiel','Stefan Cooke','Stefano Gabbana','Stella Jean','Stella McCartney','Steven Raj Bhaskaran',
    'Susan Fang','Talia Byre','Tara Subkoff','Taylor Thompson',"Téla D'Amore",'Telfar Clemens','Thebe Magugu','Thierry Mugler','Thom Browne','Todd Oldham','Tolu Coker',
    'Tom Ford','Tomo Koizumi','Valentino Garavani','Victor Barragán','Viktor Horsting','Virgil Abloh','Vivienne Westwood',
    'Walter Van Beirendonck','Willy Chavarria','Woo Youngmi','Yaku Stapleton','Yasuko Furuta','Yohji Yamamoto','Yuhan Wang','Yves Saint Laurent','Zoe Latta'
  ],
  moment: [
    'Debut', 'New Creative Director', 'Farewell', 'Anniversary', 'Controversy'
  ],
  era: [
    '1960s', '1970s', '1980s', '1990s', '2000s', '2010s', '2020s'
  ],
  politics: [
    'Queer & Subculture', 'Gender & Fluidity', 'The Body', 'Class & Taste', 'Colonialism & Diaspora', 'Against the Fashion System', 'Activism & Crisis', 'Globalisation & Mixed Cultures', 'Technology & Surveillance', 'Ecology & Resources', 'Labour & Industry', 'Feminism & The Gaze', 'Race & Representation'
  ],
  theories: [
    'Minimalism & Reduction','Affect Theory',
    'Radical Romanticism','Bodily Autonomy and Transgression','Camp and Kitsch Subversion',
    'The Grotesque and Abject','Surrealism and the Uncanny','Class Distinctions and Signalling',
    'Trickle-Down and Bubble-Up Dynamics','Consumer Culture & Capitalism','Subcultural Resistance Theory',
    'Institutional Critique','Signs and Myths (Barthes)',
    'Narrative Curation','Deconstructionist Logic (Derrida)','Postmodern Pastiche',
    'Hauntology (Fisher)','Hyperreality (Baudrillard)','The Society of the Spectacle (Debord)',
    'Identity and Subjectivity','Intersectionality','Feminist Theory & the Gaze',
    'Gender Deconstruction','Post-Colonial Critique',
    'Globalisation and Diaspora','Biopolitics and Surveillance (Foucault)','Post-Humanism',
    'Techno-Optimism and Accelerationism','Craft and Technology',
    'Ecocriticism (The Anthropocene)'
  ],
  gender: [
    'Womenswear', 'Menswear', 'Unisex & Non-Binary'
  ],
  materials: [
    'Leather & Skins','Fur & Shearling','Feathers & Organic Matter',
    'Wool & Tweed','Silk & Satin','Cotton & Plant Fibres',
    'Denim','Velvet','Knit & Jersey',
    'Lace, Tulle & Sheers','Prints, Checks & Patchwork','Technical & Stretch Fabrics',
    'Plastics, Vinyl & Rubber','Sequins, Crystals & Shine','Metal & Hardware',
    'Wood & Rigid Structures','Padding & Quilting','Recycled & Found Materials',
    'Distressed & Coated Fabrics','3D Printing & Smart Textiles'
  ],
  geography: [
    'London', 'Paris', 'Milan', 'Rome', 'New York', 'Tokyo', 'Shanghai', 'Copenhagen', 'Provence', 'Kaliningrad', 'Los Angeles', 'Mumbai'
  ],
  format: [
    'Runway', 'Theatrical Show', 'Live Performance', 'Site-Specific', 'Immersive Set', 'Street Show', 'Salon Presentation', 'Lookbook', 'Digital Release'
  ],
  anatomy: [
    'Suspended Drape','Tailored Rigidity','Topographic Layering',
    'Monolithic Massing','Compressed Proportions','Linear Elongation',
    'Radical Asymmetry','Geometric Abstraction','Pleat and Fold Architecture',
    'Kinetic Movement','Modular Componentry','Deconstructed Assembly',
    'Surface Erosion and Degradation','Architectural Shielding and Armour','Sartorial Restriction',
    'Prosthetic Extension','Displaced Anatomy and Padding','Anatomical Interaction',
    "Trompe l'Oeil (Body Illusion)",'Membrane and Transparency','Clinical Exposure and Nudity',
    'Bodily Obfuscation','Historical Pastiche','Utilitarian Hardware'
  ]
};
