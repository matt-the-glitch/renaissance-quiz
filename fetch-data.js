const fs = require('fs');
const path = require('path');

const SPARQL_ENDPOINT = 'https://query.wikidata.org/sparql';
const USER_AGENT = 'NorthernRenaissanceQuiz/1.0 (educational art quiz)';
const THUMB_WIDTH = 960;

// era: 'early' (~1400-1500), 'high' (~1490-1560), 'late' (~1550-1600)
const ARTISTS = [
  // Flemish
  { id: 'Q102272', name: 'Jan van Eyck',              school: 'flemish', era: 'early' },
  { id: 'Q106851', name: 'Hans Memling',              school: 'flemish', era: 'early' },
  { id: 'Q68631',  name: 'Rogier van der Weyden',     school: 'flemish', era: 'early' },
  { id: 'Q130531', name: 'Hieronymus Bosch',          school: 'flemish', era: 'high' },
  { id: 'Q43270',  name: 'Pieter Bruegel the Elder',  school: 'flemish', era: 'high' },
  { id: 'Q314275', name: 'Quentin Matsys',            school: 'flemish', era: 'high' },
  { id: 'Q676247', name: 'Simon Marmion',             school: 'flemish', era: 'early' },
  { id: 'Q632385', name: 'Master of the Bartholomew Altar', school: 'flemish', era: 'early' },

  // German
  { id: 'Q5580',   name: 'Albrecht Dürer',            school: 'german', era: 'high' },
  { id: 'Q191748', name: 'Lucas Cranach the Elder',   school: 'german', era: 'high' },
  { id: 'Q48319',  name: 'Hans Holbein the Younger',  school: 'german', era: 'high' },
  { id: 'Q153746', name: 'Albrecht Altdorfer',        school: 'german', era: 'high' },
  { id: 'Q154338', name: 'Matthias Grünewald',        school: 'german', era: 'high' },
  { id: 'Q155575', name: 'Martin Schongauer',         school: 'german', era: 'early' },
  { id: 'Q70783',  name: 'Master E.S.',               school: 'german', era: 'early' },
  { id: 'Q164696', name: 'Hans Baldung Grien',        school: 'german', era: 'high' },
  { id: 'Q313163', name: 'Hans Burgkmair',            school: 'german', era: 'high' },
  { id: 'Q290812', name: 'Stefan Lochner',            school: 'german', era: 'early' },
  { id: 'Q77554',  name: 'Israhel van Meckenem',      school: 'german', era: 'early' },
  { id: 'Q62514',  name: 'Heinrich Aldegrever',       school: 'german', era: 'high' },
  { id: 'Q507825', name: 'Sebald Beham',              school: 'german', era: 'high' },
  { id: 'Q499934', name: 'Barthel Beham',             school: 'german', era: 'high' },
  { id: 'Q548407', name: 'Daniel Hopfer',             school: 'german', era: 'high' },

  // Dutch
  { id: 'Q320980', name: 'Lucas van Leyden',          school: 'dutch', era: 'high' },
  { id: 'Q360888', name: 'Geertgen tot Sint Jans',    school: 'dutch', era: 'early' },
  { id: 'Q313561', name: 'Dirk Bouts',                school: 'dutch', era: 'early' },
  { id: 'Q165367', name: 'Hendrick Goltzius',          school: 'dutch', era: 'late' },
  { id: 'Q538350', name: 'Maarten van Heemskerck',    school: 'dutch', era: 'late' },
  { id: 'Q577279', name: 'Jan Mostaert',               school: 'dutch', era: 'high' },
];

// Artwork type Q-IDs grouped by medium
// Based on actual Wikidata P31 values found for Northern Renaissance artists
const TYPE_PAINTING = [
  'Q3305213',   // painting
  'Q18761202',  // watercolor painting
  'Q21281546',  // gouache painting
  'Q55439',     // panel painting
  'Q79218',     // triptych
  'Q475476',    // diptych
  'Q1278452',   // polyptych
  'Q848330',    // tondo
  'Q15711026',  // altarpiece
  'Q46686',     // reredos
  'Q15727816',  // painting series
  'Q16905563',  // cycle of paintings
  'Q18573970',  // group of paintings
];
const TYPE_PRINT = [
  'Q11060274',  // print (main — hundreds of results)
  'Q11635',     // engraving (narrow)
  'Q11835431',  // engraving (alt — Goltzius)
  'Q18887969',  // copper engraving print
  'Q173242',    // woodcut
  'Q18219090',  // woodcut print
  'Q10859101',  // copperplate engraving
  'Q2125702',   // etching
  'Q18218093',  // etching print
  'Q34060682',  // lithograph
  'Q747704',    // line engraving
  'Q19960510',  // series of prints
];
const TYPE_DRAWING = [
  'Q860883',    // drawing
  'Q93184',     // drawing (main — hundreds of results)
  'Q5078274',   // sketch
  'Q2647254',   // study
  'Q1416517',   // cartoon (preparatory drawing)
  'Q19828370',  // drawing series
  'Q85621065',  // chalk drawing
];

const ALL_TYPES = [...TYPE_PAINTING, ...TYPE_PRINT, ...TYPE_DRAWING];

function buildSparql(artistId) {
  const typeValues = ALL_TYPES.map(t => `wd:${t}`).join(' ');
  return `
    SELECT ?artwork ?artworkLabel ?image ?type ?typeLabel ?inception WHERE {
      ?artwork wdt:P170 wd:${artistId} .
      ?artwork wdt:P31 ?type .
      VALUES ?type { ${typeValues} }
      ?artwork wdt:P18 ?image .
      OPTIONAL { ?artwork wdt:P571 ?inception . }
      SERVICE wikibase:label {
        bd:serviceParam wikibase:language "en,de" .
      }
    }
  `;
}

function transformImageUrl(sparqlImageUrl) {
  const filename = sparqlImageUrl.replace(
    'http://commons.wikimedia.org/wiki/Special:FilePath/',
    ''
  );
  return `https://commons.wikimedia.org/w/index.php?title=Special:Redirect/file/${filename}&width=${THUMB_WIDTH}`;
}

function classifyMedium(typeUri) {
  if (!typeUri) return 'other';
  const qid = typeUri.split('/').pop();
  if (TYPE_PAINTING.includes(qid)) return 'painting';
  if (TYPE_PRINT.includes(qid)) return 'print';
  if (TYPE_DRAWING.includes(qid)) return 'drawing';
  return 'other';
}

function extractYear(isoDate) {
  if (!isoDate) return null;
  const match = isoDate.match(/[+-]?(\d{4})/);
  return match ? parseInt(match[1], 10) : null;
}

function processBindings(bindings, artist) {
  const seen = new Set();
  return bindings
    .filter(b => {
      const uri = b.artwork.value;
      if (seen.has(uri)) return false;
      seen.add(uri);
      // Skip entries where label is just the Q-number
      const label = b.artworkLabel?.value || '';
      if (/^Q\d+$/.test(label)) return false;
      return true;
    })
    .map(b => ({
      id: b.artwork.value.split('/').pop(),
      title: b.artworkLabel?.value || 'Unknown',
      artist: artist.name,
      artistId: artist.id,
      school: artist.school,
      medium: classifyMedium(b.type?.value),
      era: artist.era,
      year: extractYear(b.inception?.value),
      image: transformImageUrl(b.image.value),
    }));
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function queryArtist(artist, retries = 1) {
  const sparql = buildSparql(artist.id);
  const url = `${SPARQL_ENDPOINT}?query=${encodeURIComponent(sparql)}`;

  const response = await fetch(url, {
    headers: {
      'Accept': 'application/sparql-results+json',
      'User-Agent': USER_AGENT,
    },
  });

  if (response.status === 429 && retries > 0) {
    const retryAfter = parseInt(response.headers.get('Retry-After') || '30', 10);
    console.log(`  Rate limited. Waiting ${retryAfter}s...`);
    await sleep(retryAfter * 1000);
    return queryArtist(artist, retries - 1);
  }

  if (!response.ok) {
    throw new Error(`SPARQL query failed for ${artist.name}: ${response.status}`);
  }

  const data = await response.json();
  return data.results.bindings;
}

async function main() {
  const allArtworks = [];

  for (const artist of ARTISTS) {
    console.log(`Fetching: ${artist.name} (${artist.id})...`);
    try {
      const bindings = await queryArtist(artist);
      const artworks = processBindings(bindings, artist);
      allArtworks.push(...artworks);
      console.log(`  → ${artworks.length} artworks`);
    } catch (err) {
      console.error(`  ERROR: ${err.message}`);
    }
    await sleep(2000);
  }

  const output = {
    version: 1,
    generated: new Date().toISOString(),
    artistCount: ARTISTS.length,
    artworkCount: allArtworks.length,
    artists: ARTISTS.map(a => ({
      id: a.id,
      name: a.name,
      school: a.school,
      era: a.era,
      count: allArtworks.filter(w => w.artistId === a.id).length,
    })),
    artworks: allArtworks,
  };

  const outDir = path.join(__dirname, 'public', 'data');
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  fs.writeFileSync(
    path.join(outDir, 'artworks.json'),
    JSON.stringify(output, null, 2)
  );

  console.log(`\nDone: ${output.artworkCount} artworks from ${output.artistCount} artists.`);

  // Summary per artist
  output.artists.forEach(a => {
    console.log(`  ${a.name}: ${a.count}`);
  });
}

main().catch(err => {
  console.error('Build failed:', err);
  process.exit(1);
});
