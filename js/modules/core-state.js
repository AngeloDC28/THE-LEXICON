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
  'gender', 'materials', 'geography', 'anatomy', 'format'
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
    'Anna Sui','Azzedine Alaïa','Balenciaga','Balmain','Bode','Bora Aksu','Bottega Veneta',
    'Brunello Cucinelli','Burberry','Calvin Klein','Carolina Herrera','Celine','Chanel','Charlie Constantinou',
    'Chloé', 'Chopova Lowena','Chromat','Christian Dior','Christian Lacroix','Christopher Kane','Comme des Garçons',
    'Coperni','Courrèges','Craig Green','Di Petsa','Diesel','Dolce & Gabbana','Donna Karan',
    'Dries Van Noten','Dsquared2','Edeline Lee','Elie Saab','Emilia Wickstead','Erdem','Ermenegildo Zegna','Etro','Eudon Choi','Fashion East','Fear of God',
    'Fendi','Ganni','Gareth Pugh','Giorgio Armani','Givenchy','Gosha Rubchinskiy','Gucci',
    'Haider Ackermann','Harris Reed','Helmut Lang','Hermès','Hood By Air','Hussein Chalayan','Iris van Herpen','Issey Miyake',
    'JW Anderson','Jacquemus','Jean Paul Gaultier','Jil Sander','John Galliano',
    'Junya Watanabe','Kenzo','Khaite','Kiko Kostadinov','Labrum London','Lanvin','Loewe','Loro Piana',
    'Louis Vuitton','Maison Margiela','Marc Jacobs','Marine Serre','Martine Rose','Matières Fécales','Max Mara',
    'Michael Kors','Miguel Adrover','Missoni','Mithridate','Miu Miu','Molly Goddard','Moschino','Mowalola','Mulberry','Noir Kei Ninomiya','Off-White','Olivier Theyskens',
    'Oscar de la Renta','Oscar Ouyang','Paco Rabanne','Patrick McDowell','Pauline Dujancourt','Perry Ellis','Petra Fagerström','Prada','Proenza Schouler','Pyer Moss','Raf Simons','Ralph Lauren',
    'Richard Quinn','Rick Owens','Roberto Cavalli','Roksanda','Romeo Gigli','Sacai','Saint Laurent',
    'Salvatore Ferragamo','Schiaparelli','Simone Rocha', 'Stefan Cooke','Stella McCartney','Telfar',
    'The Row','Thierry Mugler','Thom Browne',"Tod's",'Tolu Coker','Tom Ford','Trussardi',
    'Undercover','Valentino','Versace','Vetements','Viktor & Rolf','Vivienne Westwood',
    'Wales Bonner','Walter Van Beirendonck','Willy Chavarria','Xuly Bët','Y/Project','Yaku','Yeezy','Yohji Yamamoto'
  ],
  designer: [
    'Aaron Esh','Alber Elbaz','Alessandra Rich','Alessandro Michele',
    'Alexander McQueen','Ann Demeulemeester','Arnaud Vaillant','Becca McCharen-Tran',
    'Bora Aksu','Calvin Klein','Charlie Constantinou','Christian Lacroix',
    'Christopher Kane','Craig Green','Daniel Fletcher','Daniel Lee',
    'Daniel Roseberry','Demna Gvasalia','Dimitra Petsa','Domenico Dolce',
    'Dries Van Noten','Edeline Lee','Elie Saab','Emilia Wickstead',
    'Emma Chopova','Erdem Moralıoğlu','Eudon Choi','Foday Dumbuya',
    'Gareth Pugh','Gianni Versace','Giorgio Armani','Gosha Rubchinskiy',
    'Haider Ackermann','Hannah Rose Dalton','Harris Reed','Hedi Slimane',
    'Helmut Lang','Hussein Chalayan','Iris van Herpen','Issey Miyake',
    'Jack McCollough','Jake Burt','Jean Paul Gaultier','Jeremy Scott',
    'John Galliano','Jonathan Anderson','Jun Takahashi','Junya Watanabe',
    'Kanye West','Karl Lagerfeld','Kerby Jean-Raymond','Kim Jones',
    'Lamine Badian Kouyaté','Laura Lowena','Lazaro Hernandez','Marc Jacobs',
    'Maria Grazia Chiuri','Marine Serre','Martin Margiela','Martine Rose',
    'Miguel Adrover','Miuccia Prada','Molly Goddard','Mowalola Ogunlesi',
    'Nicolas Ghesquière','Olivier Theyskens','Oscar Ouyang','Patrick McDowell',
    'Pauline Dujancourt','Petra Fagerström','Phoebe Philo','Pierpaolo Piccioli',
    'Raf Simons','Rei Kawakubo','Riccardo Tisci','Richard Quinn',
    'Rick Owens','Robyn Lynch','Rolf Snoeren','Romeo Gigli',
    'Seán McGirr','Sébastien Meyer','Shayne Oliver','Simon Porte Jacquemus',
    'Simone Rocha','Stefan Cooke','Stefano Gabbana','Steven Raj Bhaskaran',
    'Taylor Thompson','Thierry Mugler','Thom Browne','Tolu Coker',
    'Tom Ford','Valentino Garavani','Viktor Horsting','Vivienne Westwood',
    'Walter Van Beirendonck','Willy Chavarria','Yaku Stapleton','Yohji Yamamoto'
  ],
  era: [
    '1980 to 1989; The Post-Modern Shift',
    '1990 to 1999; The Deconstructionist Decade',
    '2000 to 2009; The Global Conglomerate Era',
    '2010 to 2019; The Digital and Streetwear Pivot',
    '2020 to Present; The Post-Pandemic and Surrealist Current'
  ],
  politics: [
    'Queer Theory & Subcultural Systems','Gender Deconstruction & Fluidity',
    'Body Politics & Corporeal Interventions','Class Dynamics & Anti-Elitism',
    'Post-Colonialism & Diasporic Narratives','Anti-Consumerism & Institutional Critique',
    'Activism & Crisis Response','Globalisation & Cultural Hybridity',
    'Surveillance & Architectural Shielding','Ecological Politics & Resource Extraction',
    'Labour Politics & Industrial Production','Feminist Theory & The Subverted Gaze',
    'Racial Identity & Representation','Censorship & Provocation',
    'Techno-Politics & Digital Identities'
  ],
  theories: [
    'Aesthetic Philosophy','Minimalism & Reduction','Affect Theory',
    'Radical Romanticism','Bodily Autonomy and Transgression','Camp and Kitsch Subversion',
    'The Grotesque and Abject','Surrealism and the Uncanny','Class Distinctions and Signalling',
    'Trickle-Down and Bubble-Up Dynamics','Consumer Culture & Capitalism','Subcultural Resistance Theory',
    'Institutional Critique','Cultural Semiotics','Mythology and Contemporary Lore (Barthes)',
    'Narrative Curation','Deconstructionist Logic (Derrida)','Postmodern Pastiche',
    'Hauntology (Fisher)','Hyperreality (Baudrillard)','The Society of the Spectacle (Debord)',
    'Identity and Subjectivity','Intersectionality','Feminist Theory',
    'The Subverted Gaze','Gender Deconstruction','Post-Colonial Critique',
    'Globalisation and Diaspora','Biopolitics and Surveillance (Foucault)','Post-Humanism',
    'Cyborg Theory (Donna Haraway)','Techno-Optimism and Accelerationism','Craft and Technology',
    'Ecocriticism (The Anthropocene)'
  ],
  gender: [
    'Menswear','Womenswear','Unisex / Neutral','Conceptual / Post-Binary Form'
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
    'Paris (Chambre Syndicale)','Paris (Fédération de la Haute Couture)',
    'Milan (Camera Nazionale)','London (BFC)','New York (CFDA)',
    'Tokyo (Rakuten Fashion Week)','Shanghai / Seoul','Alternative Capital',
    'Non-Capital Site','Site-Specific Intervention','Industrial / Warehouse Site',
    'Digital / Meta-Geographic Space','Private / Salon Presentation',
    'Street / Guerrilla Site','The Antwerp Scene','Tokyo Avant-Garde',
    'Japanese Minimalist System','French Bourgeois Tradition','Italian Industrial Excellence',
    'Mediterranean Vernacular','American Utilitarianism','American Minimalist (Nineties)',
    'British Eccentricity','London Underground / Club Culture','NYC Ballroom',
    'Nordic / Scandinavian Functionalism','Eastern Bloc / Post-Soviet Archive',
    'Latin American Surrealism / Craft','Global South / Indigenous',
    'Diasporic Narrative / Hybrid Identity','Pan-European Luxury Hegemony',
    'Subcultural Origin','Academic / Institutional Lineage',
    'Digital-Native / Algorithm-Led','Retro-Futurist Heritage',
    'Historical Revisionist / Period Archive','Corporate / Executive Nihilism',
    'Neoclassical / Sacred Iconography'
  ],
  format: [
    'Traditional Runway','Circular / Arena Format','Theatrical Stage Performance',
    'Site-Specific Intervention','Guerrilla / Street Presentation',
    'Gallery / Museum Installation','Static Presentation','Salon / Intimate Appointment',
    'Immersive Environment','Performance Art / Live Action','Kinetic / Mechanical Runway',
    'Public / Open-Access Spectacle','Pop-Up / Temporary Structure','Live Streamed Event',
    'Lookbook / Still Photography',
    'Social Media Native Campaign','Augmented Reality (AR)','3D Rendered Environment',
    'Editorial Exclusive Release',
    'Interactive Web Experience','Virtual Showroom / Portal'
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
