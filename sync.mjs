import { readFile, writeFile, rename } from 'node:fs/promises';

const API = 'https://cms.myfitri.it/api/eventi';
const FILE = 'public/calendar.json';

const year = new Date().getFullYear();
const years = [year, year + 1];

const old = JSON.parse(await readFile(FILE, 'utf8'));

const clean = v => String(v ?? '').trim();

const normalize = v =>
  clean(v).normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

function parseDate(value) {
  const s = clean(value);

  const iso = s.match(/^(\d{4}-\d{2}-\d{2})/);
  if (iso) return iso[1];

  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

function categories(text) {
  const patterns = {
    MC: /\bMC\b|minicuccioli/i,
    CU: /\bCU\b|\bcuccioli\b/i,
    ES: /\bES\b|esordienti/i,
    RA: /\bRA\b|\bragazzi\b/i,
    YA: /\bYA\b|youth\s*A\b/i,
    YB: /\bYB\b|youth\s*B\b/i,
    JU: /\bJU\b|junior/i,
    U23: /\bU23\b|under\s*23/i
  };

  return Object.entries(patterns)
    .filter(([id, regex]) => regex.test(text))
    .map(([id]) => id);
}

function classify(event, race) {
  const text = normalize([
    event.denominazione,
    race.denominazione,
    race.circuito,
    race.altricircuiti,
    race.TAGMYFITRI,
    event.altricircuiti
  ].join(' '));

  const types = [];

  if (race.regionale_prom === true ||
      /promozional/.test(text))
    types.push('Promozionale');

  if (/campionat[oi]\s+italian/.test(text))
    types.push('Campionato Italiano');

  if (/campionat[oi]\s+regional/.test(text))
    types.push('Campionato Regionale');

  if (/coppa\s+italia/.test(text))
    types.push('Coppa Italia');

  if (/trofeo\s+sviluppo/.test(text))
    types.push('Trofeo Sviluppo');

  if (/macroarea.{0,30}puglia|interregional.{0,30}puglia/.test(text))
    types.push('Interregionale macroarea Puglia');

  return types.length ? types : ['Da verificare'];
}

async function acquire(y) {
  let start = 0;
  let result = [];

  while (true) {
    const params = new URLSearchParams();

    params.set('populate', 'Gare');

    params.set(
      'filters[$and][0][dataInizio][$gte]',
      `${y}-01-01`
    );

    params.set(
      'filters[$and][1][dataInizio][$lte]',
      `${y}-12-31`
    );

    params.set('sort[0]', 'dataInizio');
    params.set('pagination[start]', String(start));
    params.set('pagination[limit]', '100');

    const response = await fetch(
      `${API}?${params.toString()}`,
      {
        headers: {
          Accept: 'application/json'
        },
        signal: AbortSignal.timeout(60000)
      }
    );

    if (!response.ok)
      throw new Error(`FITri HTTP ${response.status}`);

    const json = await response.json();

    if (!Array.isArray(json.data))
      throw new Error('Risposta FITri non valida');

    const total = json.meta?.pagination?.total;

    if (!Number.isInteger(total))
      throw new Error('Paginazione FITri non disponibile');

    result.push(...json.data);

    console.log(
      `Stagione ${y}: ${result.length}/${total} eventi`
    );

    if (result.length >= total) break;

    if (!json.data.length)
      throw new Error('Paginazione incompleta');

    start += json.data.length;
  }

  return result;
}

try {
  const events = [];

  for (const y of years) {
    const source = await acquire(y);

    for (const event of source) {
      if (!Array.isArray(event.Gare))
        throw new Error('Struttura Gare non valida');

      for (const race of event.Gare) {

        const raceText = [
          race.denominazione,
          race.specializzazione,
          race.circuito,
          race.TAGMYFITRI
        ].join(' ');

        const cats = categories(raceText);

        const relevant =
          race.giovanile === true ||
          cats.length > 0 ||
          /kids|youth|junior|under\s*23/i.test(raceText);

        if (!relevant) continue;

        const date = parseDate(
          race.data_gara || event.dataInizio
        );

        const raceId = race.id_gara || race.id;

        if (!date || !raceId) continue;

        const deadline = parseDate(
          race.scadenza_iscrizioni
        );

        const disciplineName = normalize(race.tipoevento);

        const disciplineMap = {
          triathlon: 'Triathlon',
          duathlon: 'Duathlon',
          aquathlon: 'Aquathlon'
        };

        const discipline =
          disciplineMap[disciplineName] || 'Altro';

        const region = clean(event.regione)
          .replace('Friuli Venezia Giulia',
                   'Friuli-Venezia Giulia')
          .replace('Emilia Romagna', 'Emilia-Romagna')
          .replace('Trentino Alto Adige',
                   'Trentino-Alto Adige');

        const state = normalize(event.statoEvento);

        const status =
          /annullat|cancellat/.test(state)
            ? 'Annullata'
            : state === 'approvato'
              ? 'Confermata'
              : 'Da verificare';

        const formula =
          /mixed\s*relay/i.test(raceText)
            ? ['Mixed relay']
            : race.staffetta === true ||
              /staffetta/i.test(raceText)
              ? ['Staffetta']
              : ['Da verificare'];

        events.push({
          id: String(raceId),
          eventId: String(event.id_evento || event.id),
          title: clean(race.denominazione ||
                       event.denominazione),
          date,
          place: [
            event.comune,
            event.provincia,
            event.luogo
          ].filter(Boolean).join(' - '),
          region: region || 'Da verificare',
          discipline: [discipline],
          disciplineOfficial: clean(race.tipoevento),
          categories: cats.length
            ? cats
            : ['Da verificare'],
          types: classify(event, race),
          deadline,
          deadlineOriginal: race.scadenza_iscrizioni,
          formula,
          status,
          specialization: race.specializzazione,
          circuit: race.circuito,
          technicalGuide: race.link_guida_tecnica,
          information: race.link_informazioni,
          program: event.programma,
          registration: event.iscrizione,
          updatedAt: event.updatedAt,
          url: 'https://www.myfitri.it/calendario'
        });
      }
    }
  }

  if (!events.length)
    throw new Error('Nessuna gara giovanile acquisita');

  const merged = new Map(
    (old.events || []).map(e => [e.id, e])
  );

  for (const event of events)
    merged.set(event.id, event);

  const finalEvents = [...merged.values()]
    .sort((a, b) => a.date.localeCompare(b.date));

  const output = {
    updatedAt: new Date().toISOString(),
    source: API,
    partial: true,
    events: finalEvents
  };

  await writeFile(
    `${FILE}.tmp`,
    JSON.stringify(output, null, 2)
  );

  await rename(`${FILE}.tmp`, FILE);

  console.log('SINCRONIZZAZIONE COMPLETATA');
  console.log(`Gare acquisite: ${events.length}`);
  console.log(`Gare in archivio: ${finalEvents.length}`);

} catch (error) {
  console.error('ERRORE SINCRONIZZAZIONE FITRI');
  console.error(error);
  console.error('Calendario precedente conservato');
  process.exitCode = 1;
}
