import { useEffect, useMemo, useRef, useState } from 'react';
import { decodeCsvFile, detectCsvDelimiter, importWinesFromCsv, suggestCsvMapping } from './csvImport.js';
import { importWinesFromJson, reconcileImportedWines } from './wineImport.js';
import { downloadWineExport, selectWinesForExport } from './wineExport.js';
import { readFileAsArrayBuffer, readFileAsText } from './fileReader.js';
import { getWineFormError, hasTastingNotes } from './wineForm.js';
import { readImageFile } from './wineImage.js';
import { toStoredImageCrop } from './imageCrop.js';
import { WineImage } from './WineImage.jsx';
import { ImageCropEditor } from './ImageCropEditor.jsx';
import { ImageLightbox } from './ImageLightbox.jsx';
import { imageStore } from './imageStore.js';
import { isQuotaError, readWines, saveWines } from './wineStorage.js';
import { embedImages, getImageIds, moveInlineImages, needsImageMove, removeOrphanImages } from './wineImages.js';
import { useImageUrls } from './useImageUrls.js';
import { scanWineLabel } from './labelScan.js';
import { applyLabelSuggestions } from './labelSuggestions.js';
import { getCountryFlagEmoji } from './countryFlag.js';
import { transitionImportExportMenu } from './importExportMenu.js';
import { countActiveFilters, filterWines, getWineFilterOptions } from './wineFilters.js';
import { AutocompleteInput } from './AutocompleteInput.jsx';
import { suggestGrapes } from './grapeVarieties.js';
import { regionCountry, regionCountryMismatch, suggestCountries, suggestRegions } from './wineOrigins.js';
import { ShelfGrid, ShelfLegend } from './ShelfGrid.jsx';
import { DrinkBottleDialog } from './DrinkBottleDialog.jsx';
import { ShelfSetupDialog } from './ShelfSetupDialog.jsx';
import { SHELF_SETTINGS_KEY, parseShelfSettings, shelfFromSettings } from './shelfSettings.js';
import {
  drinkBottle,
  formatPositions,
  getOccupiedPositions,
  getPositionError,
  releaseAllPositions,
  togglePosition,
} from './winePositions.js';

const STORAGE_KEY = 'weinkeller-wines-v2';

const TYPE_META = {
  red: { color: '#b83232' },
  white: { color: '#b8860b' },
  sparkling: { color: '#1a8f68' },
  rose: { color: '#b85070' },
};

const T = {
  de: {
    wineTypes: {
      red: 'Rotwein',
      white: 'Weißwein',
      sparkling: 'Schaumwein',
      rose: 'Rosé',
    },
    navCellar: 'Mein Keller',
    navArchive: 'Archiv',
    addWine: 'Wein hinzufügen',
    importExport: 'Import / Export',
    importAction: 'Importieren',
    exportAction: 'Exportieren',
    backToImportExport: 'Zurück',
    exportWines: 'Exportieren',
    exportScope: 'Umfang',
    exportAll: 'Alle Weine',
    exportVisible: 'Sichtbare Weine',
    exportSelected: 'Ausgewählte Weine',
    exportFormat: 'Format',
    exportJson: 'JSON',
    exportCsv: 'CSV',
    exportSelection: 'Für Export auswählen',
    importSuccess: 'Import erfolgreich',
    importError: 'Import fehlgeschlagen',
    importHelp: 'Wähle eine JSON-Datei mit Wein-Daten aus.',
    csvImportTitle: 'CSV-Import prüfen',
    csvDelimiter: 'Trennzeichen',
    csvColumnMapping: 'Spalten zuordnen',
    csvPreview: 'Vorschau',
    csvConfirm: 'Gültige Weine importieren',
    csvReady: 'Bereit',
    csvDuplicate: 'Duplikat',
    csvStatus: 'Prüfung',
    csvNoRows: 'Keine gültigen Zeilen zur Vorschau.',
    csvFields: {
      producer: 'Weingut / Produzent',
      name: 'Weinname',
      vintage: 'Jahrgang',
      region: 'Anbaugebiet',
      country: 'Land',
      type: 'Weinart',
      qty: 'Kellerbestand',
      price: 'Preis',
      rating: 'Bewertung',
      alcohol: 'Alkohol (%)',
      notes: 'Notizen',
      grapes: 'Rebsorten',
      drinkFrom: 'Bereit ab',
      drinkUntil: 'Trinken bis',
    },
    addToCellar: 'Zum Keller hinzufügen',
    saveChanges: 'Änderungen speichern',
    search: 'Wein oder Weingut …',
    filterCountry: 'Land',
    filterProducer: 'Produzent / Weingut',
    filterGrape: 'Rebsorte',
    filterRegion: 'Anbaugebiet',
    filterVintage: 'Jahrgang',
    clearFilters: 'Filter zurücksetzen',
    filters: 'Filter',
    activeFilters: (count) => (count === 1 ? '1 Filter aktiv' : `${count} Filter aktiv`),
    wineDetails: 'Weindaten',
    closeDetails: 'Weindaten schließen',
    wineName: 'Weinname',
    producer: 'Produzent / Weingut',
    vintage: 'Jahrgang',
    alcohol: 'Alkohol (%)',
    wineType: 'Weinart',
    region: 'Anbaugebiet',
    country: 'Land',
    qty: 'Menge',
    price: 'Preis (€)',
    drinkFrom: 'Bereit ab',
    drinkUntil: 'Trinken bis',
    grapes: 'Rebsorten',
    grapeSuggestions: 'Rebsorten-Vorschläge',
    countrySuggestions: 'Länder-Vorschläge',
    regionSuggestions: 'Anbaugebiet-Vorschläge',
    regionCountryHint: (region, country) => `${region} liegt in ${country}.`,
    useCountry: (country) => `Land auf ${country} setzen`,
    notes: 'Notizen',
    rating: 'Bewertung',
    sort: 'Sortieren',
    noNotes: 'Keine Notizen vorhanden.',
    emptyCellar: 'Dein Keller ist noch leer.',
    archiveEmpty: 'Noch keine archivierten Weine.',
    totalBottles: 'Flaschen total',
    differentWines: 'Verschiedene Weine',
    averageRating: 'Ø Bewertung',
    all: 'Alle',
    bottle: 'Flasche',
    bottles: 'Flaschen',
    archiveTitle: 'Archiv',
    edit: 'Bearbeiten',
    delete: 'Löschen',
    close: 'Schließen',
    cancel: 'Abbrechen',
    cellar: 'Keller',
    tastingNotes: 'Verkostungsnotizen',
    picture: 'Bild',
    choosePicture: 'Bild auswählen',
    removePicture: 'Bild entfernen',
    pictureHelp: 'JPG, PNG oder WebP, maximal 5 MB. Bei einem Foto des Etiketts werden erkannte Angaben automatisch eingetragen.',
    pictureError: 'Das Bild konnte nicht gespeichert werden.',
    storageFull: 'Der Speicher ist voll, die Änderung wurde nicht gespeichert. Exportiere ein Backup und entferne Bilder, die du nicht brauchst.',
    storageWriteError: 'Die Änderung konnte nicht gespeichert werden. Der Browser erlaubt gerade keinen Zugriff auf den Speicher.',
    importPicturesFull: (names) => `Bilder nicht übernommen, weil der Speicher voll ist: ${names.join(', ')}.`,
    importPicturesFailed: (names) => `Bilder konnten nicht übernommen werden: ${names.join(', ')}.`,
    exportError: 'Der Export konnte nicht erstellt werden.',
    cropArea: 'Bildausschnitt',
    cropHelp: 'Bild ziehen, um es zu verschieben. Zoomen mit dem Regler, dem Mausrad oder zwei Fingern. Der Rahmen zeigt, was in der Karte und der Detailansicht zu sehen ist.',
    cropHelpWhole: 'Das ganze Bild wird gezeigt. Zum Zuschneiden zoomen oder „Ganzes Bild zeigen“ ausschalten.',
    cropZoom: 'Zoom',
    cropShowWhole: 'Ganzes Bild zeigen',
    cropReset: 'Zurücksetzen',
    enlargePicture: 'Bild vergrößern',
    closePicture: 'Bild schließen',
    labelScanBusy: 'Etikett wird gelesen … (beim ersten Mal wird die Texterkennung geladen, ca. 30 MB)',
    labelScanSuccess: (fields) => `Vom Etikett übernommen: ${fields.join(', ')}. Bitte prüfen.`,
    labelScanNothingNew: 'Etikett gelesen – die erkannten Angaben sind bereits ausgefüllt.',
    labelScanNothing: 'Auf dem Bild wurden keine Weindaten erkannt. Bitte die Angaben manuell eingeben.',
    labelScanError: 'Das Etikett konnte nicht gelesen werden (Texterkennung nicht verfügbar – evtl. offline?). Bitte die Angaben manuell eingeben.',
    labelScanFields: {
      name: 'Weinname', producer: 'Produzent', vintage: 'Jahrgang', alcohol: 'Alkohol', type: 'Weinart',
      region: 'Anbaugebiet', country: 'Land', grapes: 'Rebsorten',
    },
    requiredFieldsError: 'Bitte Pflichtfelder ausfüllen.',
    drinkOne: 'Flasche trinken',
    restore: 'Wiederherstellen',
    shelf: 'Regalplätze',
    shelfPosition: 'Regalplatz',
    noShelfPosition: 'Kein Platz vergeben',
    shelfCount: (placed, qty) => `${placed} von ${qty} ${qty === 1 ? 'Flasche hat' : 'Flaschen haben'} einen Platz`,
    shelfFull: 'Alle Flaschen haben einen Platz. Gib einen Platz frei, um einen anderen zu wählen.',
    shelfTooMany: (placed, qty) => `Die Menge (${qty}) ist kleiner als die Zahl der Regalplätze (${placed}). Tippe ${placed - qty === 1 ? 'den Platz' : `${placed - qty} Plätze`} an, ${placed - qty === 1 ? 'der' : 'die'} frei werden ${placed - qty === 1 ? 'soll' : 'sollen'}.`,
    shelfTooManyError: 'Bitte zuerst überzählige Regalplätze freigeben.',
    shelfNoBottles: 'Setze die Menge auf mindestens 1, um Plätze zu vergeben.',
    slotFree: 'frei',
    slotOwn: 'dieser Wein, antippen zum Freigeben',
    slotTake: 'Flasche von hier entnehmen',
    slotOther: (name) => `belegt von ${name}`,
    legendOwn: 'Dieser Wein',
    legendOther: 'Anderer Wein',
    legendFree: 'Frei',
    drinkTitle: 'Welche Flasche hast du entnommen?',
    drinkHelp: 'Tippe den Platz an, aus dem die Flasche stammt. Er wird danach frei.',
    drinkUnplaced: 'Flasche ohne Regalplatz',
    shelfSettings: 'Weinregal',
    shelfSetupTitle: 'Willkommen in deinem Weinkeller',
    shelfSetupIntro: 'Hast du ein Weinregal mit festen Flaschenplätzen? Dann kannst du jeder Flasche einen Platz zuweisen und sie schneller wiederfinden.',
    shelfQuestion: 'Hast du ein Weinregal?',
    shelfYes: 'Ja, ich habe ein Weinregal',
    shelfNo: 'Nein, kein Weinregal',
    shelfRows: 'Reihen',
    shelfSlots: 'Plätze pro Reihe',
    shelfSizeSummary: (rows, slots) => `${rows} × ${slots} = ${rows * slots} Flaschenplätze`,
    shelfRangeError: (label, min, max) => `${label}: bitte eine ganze Zahl von ${min} bis ${max} eingeben.`,
    shelfConflicts: 'Diese Plätze gäbe es im neuen Regal nicht mehr. Gib sie zuerst in den Weinen frei:',
    shelfNoneConflicts: 'Diese Weine haben noch Regalplätze. Gib sie zuerst in den Weinen frei:',
    shelfLaterHint: 'Du kannst das später über „Weinregal“ ändern.',
    shelfStart: 'Los geht’s',
    shelfSave: 'Speichern',
  },
  en: {
    wineTypes: {
      red: 'Red wine',
      white: 'White wine',
      sparkling: 'Bubbles',
      rose: 'Rosé',
    },
    navCellar: 'My Cellar',
    navArchive: 'Archive',
    addWine: 'Add wine',
    importExport: 'Import / Export',
    importAction: 'Import',
    exportAction: 'Export',
    backToImportExport: 'Back',
    exportWines: 'Export',
    exportScope: 'Scope',
    exportAll: 'All wines',
    exportVisible: 'Visible wines',
    exportSelected: 'Selected wines',
    exportFormat: 'Format',
    exportJson: 'JSON',
    exportCsv: 'CSV',
    exportSelection: 'Select for export',
    importSuccess: 'Import successful',
    importError: 'Import failed',
    importHelp: 'Choose a JSON file containing wine data.',
    csvImportTitle: 'Review CSV import',
    csvDelimiter: 'Delimiter',
    csvColumnMapping: 'Map columns',
    csvPreview: 'Preview',
    csvConfirm: 'Import valid wines',
    csvReady: 'Ready',
    csvDuplicate: 'Duplicate',
    csvStatus: 'Validation',
    csvNoRows: 'No rows available to preview.',
    csvFields: {
      producer: 'Winery / producer',
      name: 'Wine name',
      vintage: 'Vintage',
      region: 'Region',
      country: 'Country',
      type: 'Wine type',
      qty: 'Cellar count',
      price: 'Price',
      rating: 'Rating',
      alcohol: 'Alcohol (%)',
      notes: 'Notes',
      grapes: 'Grapes',
      drinkFrom: 'Drink from',
      drinkUntil: 'Drink until',
    },
    addToCellar: 'Add to cellar',
    saveChanges: 'Save changes',
    search: 'Wine or producer…',
    filterCountry: 'Country',
    filterProducer: 'Producer / Winery',
    filterGrape: 'Grape variety',
    filterRegion: 'Region',
    filterVintage: 'Vintage',
    clearFilters: 'Clear filters',
    filters: 'Filters',
    activeFilters: (count) => (count === 1 ? '1 filter active' : `${count} filters active`),
    wineDetails: 'Wine details',
    closeDetails: 'Close wine details',
    wineName: 'Wine name',
    producer: 'Producer / Winery',
    vintage: 'Vintage',
    alcohol: 'Alcohol (%)',
    wineType: 'Wine type',
    region: 'Region',
    country: 'Country',
    qty: 'Quantity',
    price: 'Price (€)',
    drinkFrom: 'Drink from',
    drinkUntil: 'Drink until',
    grapes: 'Grapes',
    grapeSuggestions: 'Grape suggestions',
    countrySuggestions: 'Country suggestions',
    regionSuggestions: 'Region suggestions',
    regionCountryHint: (region, country) => `${region} is in ${country}.`,
    useCountry: (country) => `Set country to ${country}`,
    notes: 'Notes',
    rating: 'Rating',
    sort: 'Sort',
    noNotes: 'No tasting notes yet.',
    emptyCellar: 'Your cellar is empty.',
    archiveEmpty: 'No archived wines yet.',
    totalBottles: 'Total bottles',
    differentWines: 'Different wines',
    averageRating: 'Avg. rating',
    all: 'All',
    bottle: 'bottle',
    bottles: 'bottles',
    archiveTitle: 'Archive',
    edit: 'Edit',
    delete: 'Delete',
    close: 'Close',
    cancel: 'Cancel',
    cellar: 'Cellar',
    tastingNotes: 'Tasting notes',
    picture: 'Picture',
    choosePicture: 'Choose picture',
    removePicture: 'Remove picture',
    pictureHelp: 'JPG, PNG, or WebP, up to 5 MB. For a photo of the label, recognised details are filled in automatically.',
    pictureError: 'The picture could not be saved.',
    storageFull: 'Storage is full, so the change was not saved. Export a backup and remove pictures you no longer need.',
    storageWriteError: 'The change could not be saved. The browser does not allow access to storage right now.',
    importPicturesFull: (names) => `Pictures not imported because storage is full: ${names.join(', ')}.`,
    importPicturesFailed: (names) => `Pictures could not be imported: ${names.join(', ')}.`,
    exportError: 'The export could not be created.',
    cropArea: 'Picture crop',
    cropHelp: 'Drag the picture to move it. Zoom with the slider, the mouse wheel or two fingers. The frame shows what the card and the detail view show.',
    cropHelpWhole: 'The whole picture is shown. Zoom in or turn off “Show whole picture” to crop it.',
    cropZoom: 'Zoom',
    cropShowWhole: 'Show whole picture',
    cropReset: 'Reset',
    enlargePicture: 'Enlarge picture',
    closePicture: 'Close picture',
    labelScanBusy: 'Reading label … (the first time, text recognition is downloaded, about 30 MB)',
    labelScanSuccess: (fields) => `Taken from the label: ${fields.join(', ')}. Please check.`,
    labelScanNothingNew: 'Label read – the recognised details are already filled in.',
    labelScanNothing: 'No wine details were recognised in the picture. Please enter them manually.',
    labelScanError: 'The label could not be read (text recognition unavailable – offline?). Please enter the details manually.',
    labelScanFields: {
      name: 'wine name', producer: 'producer', vintage: 'vintage', alcohol: 'alcohol', type: 'wine type',
      region: 'region', country: 'country', grapes: 'grapes',
    },
    requiredFieldsError: 'Please fill in the required fields.',
    drinkOne: 'Drink one',
    restore: 'Restore',
    shelf: 'Shelf positions',
    shelfPosition: 'Shelf position',
    noShelfPosition: 'No position assigned',
    shelfCount: (placed, qty) => `${placed} of ${qty} ${qty === 1 ? 'bottle has' : 'bottles have'} a position`,
    shelfFull: 'Every bottle has a position. Release one to choose another.',
    shelfTooMany: (placed, qty) => `The quantity (${qty}) is lower than the number of shelf positions (${placed}). Tap ${placed - qty === 1 ? 'the position' : `${placed - qty} positions`} to release.`,
    shelfTooManyError: 'Please release the extra shelf positions first.',
    shelfNoBottles: 'Set the quantity to at least 1 to assign positions.',
    slotFree: 'free',
    slotOwn: 'this wine, tap to release',
    slotTake: 'take the bottle from here',
    slotOther: (name) => `taken by ${name}`,
    legendOwn: 'This wine',
    legendOther: 'Other wine',
    legendFree: 'Free',
    drinkTitle: 'Which bottle did you take?',
    drinkHelp: 'Tap the position the bottle came from. It will be freed.',
    drinkUnplaced: 'Bottle without a position',
    shelfSettings: 'Wine rack',
    shelfSetupTitle: 'Welcome to your wine cellar',
    shelfSetupIntro: 'Do you have a wine rack with fixed bottle slots? Then you can give every bottle a position and find it faster.',
    shelfQuestion: 'Do you have a wine rack?',
    shelfYes: 'Yes, I have a wine rack',
    shelfNo: 'No wine rack',
    shelfRows: 'Rows',
    shelfSlots: 'Slots per row',
    shelfSizeSummary: (rows, slots) => `${rows} × ${slots} = ${rows * slots} bottle slots`,
    shelfRangeError: (label, min, max) => `${label}: please enter a whole number from ${min} to ${max}.`,
    shelfConflicts: 'These positions would no longer exist. Release them in the wines first:',
    shelfNoneConflicts: 'These wines still have shelf positions. Release them in the wines first:',
    shelfLaterHint: 'You can change this later under “Wine rack”.',
    shelfStart: 'Get started',
    shelfSave: 'Save',
  },
};

const sortOptions = {
  rating: { de: 'Bewertung', en: 'Rating' },
  vintage: { de: 'Jahrgang', en: 'Vintage' },
  price: { de: 'Preis', en: 'Price' },
  qty: { de: 'Menge', en: 'Qty' },
  name: { de: 'Name', en: 'Name' },
};

const createId = () => {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  return `wine-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const createGrape = () => ({ id: createId(), name: '', pct: '' });

const createDefaultWine = () => ({
  id: createId(),
  name: '',
  producer: '',
  vintage: new Date().getFullYear(),
  alcohol: '13.5',
  type: 'red',
  region: '',
  country: 'Deutschland',
  cellar: 'Keller 1',
  qty: 1,
  price: '24.90',
  drinkFrom: '',
  drinkUntil: '',
  grapes: [createGrape()],
  notes: '',
  rating: 0,
  imageId: null,
  imageCrop: null,
  positions: [],
});

// Picture of a wine or of the form: a new upload, a stored picture, or an old inline one.
const pictureSrc = (wine, imageUrls) => wine.pendingImage?.url
  ?? (wine.imageId ? imageUrls[wine.imageId] : wine.image)
  ?? '';

// Asks the browser not to evict our data (mainly Safari/iOS). Best effort.
const requestPersistentStorage = () => {
  navigator.storage?.persist?.().catch(() => {});
};

function CountryFlag({ country }) {
  const flag = getCountryFlagEmoji(country);
  if (!flag) return null;

  return (
    <span className="country-flag" role="img" aria-label={`${country} flag`} title={country}>
      {flag}
    </span>
  );
}

function App() {
  const [lang, setLang] = useState('de');
  // Whether the stored wines could be read at start; the orphan cleanup relies on it.
  const initialLoadRef = useRef(null);
  if (!initialLoadRef.current) initialLoadRef.current = readWines(localStorage, STORAGE_KEY);
  const [wines, setWines] = useState(() => initialLoadRef.current.wines);
  const winesRef = useRef(wines);
  winesRef.current = wines;
  // 'quota' or 'write' when the last change could not be stored.
  const [storageError, setStorageError] = useState(null);
  const imageIds = useMemo(() => getImageIds(wines), [wines]);
  const imageUrls = useImageUrls(imageStore, imageIds);
  const imageMigrationRef = useRef(false);
  const savingRef = useRef(false);
  // While a wine is being saved the form must stay open (see handleSaveWine).
  const [isSaving, setIsSaving] = useState(false);
  const [tab, setTab] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedExportIds, setSelectedExportIds] = useState([]);
  const [exportScope, setExportScope] = useState('all');
  const [exportFormat, setExportFormat] = useState('json');
  const [importExportMenu, setImportExportMenu] = useState('closed');
  const importExportRef = useRef(null);
  const importExportTriggerRef = useRef(null);
  const importActionRef = useRef(null);
  const exportScopeRef = useRef(null);
  const importFileInputRef = useRef(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [metadataFilters, setMetadataFilters] = useState({
    country: '',
    producer: '',
    grape: '',
    region: '',
    vintage: '',
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const detailCloseRef = useRef(null);
  const detailTriggerRef = useRef(null);
  const [sort, setSort] = useState({ key: 'rating', dir: 'desc' });
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(createDefaultWine());
  const [importFeedback, setImportFeedback] = useState(null);
  const [isImporting, setIsImporting] = useState(false);
  const [csvDraft, setCsvDraft] = useState(null);
  const [imageError, setImageError] = useState('');
  const [formError, setFormError] = useState('');
  const [labelScan, setLabelScan] = useState(null);
  const [drinkingId, setDrinkingId] = useState(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  // undefined until the user has answered the wine rack question.
  const [shelfSettings, setShelfSettings] = useState(() => parseShelfSettings(localStorage.getItem(SHELF_SETTINGS_KEY)));
  const [shelfDialogOpen, setShelfDialogOpen] = useState(false);
  const shelf = shelfFromSettings(shelfSettings);
  const labelScanTokenRef = useRef(0);
  const formRef = useRef(form);
  formRef.current = form;
  const formPicture = pictureSrc(form, imageUrls);
  const pendingImageUrl = form.pendingImage?.url;

  // Frees the preview of a new picture once it is replaced, saved or discarded.
  useEffect(() => () => {
    if (pendingImageUrl) URL.revokeObjectURL(pendingImageUrl);
  }, [pendingImageUrl]);

  const t = T[lang];

  useEffect(() => {
    if (importExportMenu === 'main') importActionRef.current?.focus();
    if (importExportMenu === 'export') exportScopeRef.current?.focus();
  }, [importExportMenu]);

  useEffect(() => {
    if (importExportMenu === 'closed') return undefined;

    const handlePointerDown = (event) => {
      if (!importExportRef.current?.contains(event.target)) {
        setImportExportMenu((current) => transitionImportExportMenu(current, { type: 'outside-click' }));
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setImportExportMenu((current) => transitionImportExportMenu(current, { type: 'escape' }));
        importExportTriggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [importExportMenu]);
  const csvPreview = useMemo(() => (
    csvDraft
      ? importWinesFromCsv(csvDraft.text, wines, () => 'csv-preview', {
        delimiter: csvDraft.delimiter,
        mapping: csvDraft.mapping,
        corrections: csvDraft.corrections,
      })
      : null
  ), [csvDraft, wines]);

  useEffect(() => {
    const result = saveWines(localStorage, STORAGE_KEY, wines);
    if (!result.ok) console.error('Saving wines failed', result.error);
    setStorageError(result.ok ? null : result.quota ? 'quota' : 'write');
  }, [wines]);

  // Once per start: delete pictures no wine refers to, then move pictures of older
  // versions out of localStorage into the image store.
  useEffect(() => {
    if (imageMigrationRef.current) return;
    imageMigrationRef.current = true;

    (async () => {
      // Only with a reliably loaded, non-empty list: an unreadable or empty list would
      // make every stored picture look unused. Recent orphans are kept, see removeOrphanImages.
      if (initialLoadRef.current.ok && winesRef.current.length) {
        await removeOrphanImages(winesRef.current, imageStore);
      }

      const legacy = winesRef.current.filter(needsImageMove);
      if (legacy.length) {
        const result = await moveInlineImages(legacy, imageStore, createId);
        if (result.failed.length) console.warn('Some pictures could not be moved to IndexedDB', result.failed);
        const migrated = new Map(legacy.map((wine, index) => [wine.id, { before: wine, after: result.wines[index] }]));
        // Skip wines the user changed meanwhile; their new picture is cleaned up next start.
        setWines((current) => current.map((wine) => {
          const entry = migrated.get(wine.id);
          return entry && entry.before === wine ? entry.after : wine;
        }));
      }
      if (getImageIds(winesRef.current).length || legacy.length) requestPersistentStorage();
    })().catch((error) => console.error('Picture migration failed', error));
  }, []);

  const cellarWines = useMemo(() => wines.filter((wine) => wine.qty > 0), [wines]);
  const archiveWines = useMemo(() => wines.filter((wine) => wine.qty <= 0), [wines]);
  const filterOptions = useMemo(() => getWineFilterOptions(wines), [wines]);
  const knownOrigins = useMemo(() => wines.map(({ region, country }) => ({ region, country })), [wines]);
  // Slots held by the other wines while the form is open.
  const otherWinesSlots = useMemo(
    () => (modalOpen ? getOccupiedPositions(wines, { excludeId: editingId }) : new Map()),
    [editingId, modalOpen, wines],
  );

  const visibleList = useMemo(() => {
    const list = filterWines(tab === 0 ? cellarWines : archiveWines, {
      search,
      type: typeFilter,
      ...metadataFilters,
    });

    return [...list].sort((a, b) => {
      const direction = sort.dir === 'asc' ? 1 : -1;
      const left = a[sort.key] ?? 0;
      const right = b[sort.key] ?? 0;

      if (sort.key === 'name') {
        return String(left).localeCompare(String(right)) * direction;
      }

      return (Number(left) - Number(right)) * direction;
    });
  }, [archiveWines, cellarWines, metadataFilters, search, sort, tab, typeFilter]);

  const stats = useMemo(() => {
    const active = cellarWines;
    const totalBottles = active.reduce((sum, wine) => sum + Number(wine.qty || 0), 0);
    const avgRating = active.length
      ? active.reduce((sum, wine) => sum + Number(wine.rating || 0), 0) / active.length
      : 0;
    const typeCounts = active.reduce((acc, wine) => {
      acc[wine.type] = (acc[wine.type] || 0) + Number(wine.qty || 0);
      return acc;
    }, {});

    return {
      totalBottles,
      uniqueWines: active.length,
      avgRating: avgRating.toFixed(1),
      typeCounts,
    };
  }, [cellarWines]);

  const selectedWine = useMemo(
    () => wines.find((wine) => wine.id === selectedId) || null,
    [selectedId, wines],
  );
  const activeFilterCount = countActiveFilters({ type: typeFilter, ...metadataFilters });

  const openWineDetails = (id, trigger) => {
    detailTriggerRef.current = trigger || null;
    setSelectedId(id);
  };

  const closeWineDetails = () => {
    setSelectedId(null);
    setLightboxOpen(false);
    detailTriggerRef.current?.focus?.();
    detailTriggerRef.current = null;
  };

  const resetFilters = () => {
    setTypeFilter('all');
    setMetadataFilters({
      country: '',
      producer: '',
      grape: '',
      region: '',
      vintage: '',
    });
  };

  const switchTab = (nextTab) => {
    setTab(nextTab);
    setSelectedId(null);
  };

  useEffect(() => {
    if (!selectedWine) return undefined;
    detailCloseRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedWine?.id]);

  useEffect(() => {
    if (!selectedWine || modalOpen || csvDraft || drinkingId || shelfDialogOpen || lightboxOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') closeWineDetails();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectedWine, modalOpen, csvDraft, drinkingId, shelfDialogOpen, lightboxOpen]);

  const handleSaveWine = async () => {
    if (savingRef.current) return;
    const { pendingImage, ...cleaned } = form;
    cleaned.name = cleaned.name.trim();
    cleaned.producer = cleaned.producer.trim();
    cleaned.region = cleaned.region.trim();
    cleaned.country = cleaned.country.trim();
    cleaned.qty = Number(cleaned.qty || 0);
    cleaned.price = Number(cleaned.price || 0);
    cleaned.vintage = Number(cleaned.vintage || new Date().getFullYear());
    cleaned.rating = Number(cleaned.rating || 0);
    cleaned.grapes = Array.isArray(cleaned.grapes) && cleaned.grapes.length
      ? cleaned.grapes.filter((grape) => grape.name && grape.name.trim()).map((grape) => ({
          name: grape.name.trim(),
          pct: Number(grape.pct || 0),
        }))
      : [{ name: '', pct: 0 }];

    const validationError = getWineFormError(cleaned);
    if (validationError) {
      setFormError(`${t.requiredFieldsError} ${validationError}`);
      return;
    }
    // Never drop positions silently: the user has to release extra slots first.
    cleaned.positions = Array.isArray(cleaned.positions) ? cleaned.positions : [];
    if (getPositionError(cleaned)) {
      setFormError(t.shelfTooManyError);
      return;
    }

    // The picture is stored first. The wine is only saved once that worked,
    // and the form stays open with the user's input if anything fails.
    savingRef.current = true;
    setIsSaving(true);
    try {
      if (pendingImage) {
        const imageId = createId();
        try {
          await imageStore.saveImage(imageId, pendingImage.blob);
        } catch (error) {
          console.error('Saving the picture failed', error);
          setFormError(isQuotaError(error) ? t.storageFull : t.pictureError);
          return;
        }
        cleaned.imageId = imageId;
        delete cleaned.image; // replaces an old inline picture
        requestPersistentStorage();
      }
      if (!cleaned.imageId) cleaned.imageId = null;
      if (!cleaned.image) delete cleaned.image; // only old, not yet migrated wines have one
      cleaned.imageCrop = cleaned.imageId || cleaned.image ? toStoredImageCrop(cleaned.imageCrop) : null;

      const current = winesRef.current;
      const previous = editingId ? current.find((wine) => wine.id === editingId) : null;
      // The startup migration may have moved the old inline picture while the form was
      // open. If the user kept that picture, keep the moved copy instead of the inline one.
      if (!pendingImage && !cleaned.imageId && previous?.imageId && cleaned.image && !('image' in previous)) {
        cleaned.imageId = previous.imageId;
        delete cleaned.image;
      }
      const updateEdited = (wine) => {
        if (wine.id !== editingId) return wine;
        const { image, ...rest } = wine; // the form decides whether an old inline picture stays
        return { ...rest, ...cleaned };
      };
      const nextWines = editingId ? current.map(updateEdited) : [{ ...cleaned, id: createId() }, ...current];

      const result = saveWines(localStorage, STORAGE_KEY, nextWines);
      if (!result.ok) {
        console.error('Saving wines failed', result.error);
        if (pendingImage) imageStore.deleteImage(cleaned.imageId).catch(() => {});
        setFormError(result.quota ? t.storageFull : t.storageWriteError);
        return;
      }

      setWines(nextWines);
      if (previous?.imageId && previous.imageId !== cleaned.imageId) {
        imageStore.deleteImage(previous.imageId).catch(() => {});
      }
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
    if (!editingId) setTab(0);

    setModalOpen(false);
    setEditingId(null);
    setImageError('');
    setFormError('');
    resetLabelScan();
    setForm(createDefaultWine());
  };

  const handleDeleteWine = (id) => {
    const imageId = winesRef.current.find((wine) => wine.id === id)?.imageId;
    const nextWines = winesRef.current.filter((wine) => wine.id !== id);
    // Keep the wine (and its picture) if the deletion cannot be stored.
    const result = saveWines(localStorage, STORAGE_KEY, nextWines);
    if (!result.ok) {
      setStorageError(result.quota ? 'quota' : 'write');
      return;
    }
    setWines(nextWines);
    if (imageId) imageStore.deleteImage(imageId).catch(() => {});
    setSelectedExportIds((current) => current.filter((selectedId) => selectedId !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const handleExport = async () => {
    const exportWines = selectWinesForExport(
      wines,
      exportScope,
      visibleList.map((wine) => wine.id),
      selectedExportIds,
    );
    try {
      // JSON keeps the pictures inline, as before; CSV has no pictures.
      const content = exportFormat === 'json' ? await embedImages(exportWines, imageStore) : exportWines;
      downloadWineExport(content, exportFormat);
    } catch (error) {
      console.error('Export failed', error);
      setImportFeedback({ kind: 'error', text: t.exportError });
    }
  };

  const toggleExportSelection = (id) => {
    setSelectedExportIds((current) => (
      current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id]
    ));
  };

  const handleToggleArchive = (id) => {
    setWines((current) => current.map((wine) => {
      if (wine.id !== id) return wine;
      const isArchived = Number(wine.qty || 0) <= 0;
      return releaseAllPositions({ ...wine, qty: isArchived ? 1 : 0 });
    }));

    if (tab === 1) {
      setTab(0);
      setSelectedId(id);
    }
  };

  const drinkFrom = (id, position) => {
    setWines((current) => current.map((wine) => (wine.id === id ? drinkBottle(wine, position) : wine)));
    setDrinkingId(null);
  };

  // With shelf positions, ask which bottle was taken so its slot is freed.
  const handleDrinkOne = (wine) => {
    if (shelf && wine.positions?.length) {
      setDrinkingId(wine.id);
    } else {
      drinkFrom(wine.id, null);
    }
  };

  const handleSetRating = (id, value) => {
    setWines((current) => current.map((wine) => (wine.id === id ? { ...wine, rating: value } : wine)));
  };

  const openAddModal = () => {
    setEditingId(null);
    setForm(createDefaultWine());
    setImageError('');
    setFormError('');
    resetLabelScan();
    setModalOpen(true);
  };

  const openEditModal = (wine) => {
    setEditingId(wine.id);
    setImageError('');
    setFormError('');
    resetLabelScan();
    setForm({
      ...wine,
      pendingImage: null,
      positions: wine.positions || [],
      grapes: wine.grapes?.length
        ? wine.grapes.map((grape) => ({ ...grape, id: grape.id || createId() }))
        : [createGrape()],
    });
    setModalOpen(true);
  };

  const handleImageChange = async (event) => {
    const [file] = event.target.files || [];
    event.target.value = '';
    if (!file) return;

    scanLabel(file);
    try {
      const blob = await readImageFile(file);
      // Stored when the wine is saved. A new picture starts centred again.
      setForm((current) => ({ ...current, pendingImage: { blob, url: URL.createObjectURL(blob) }, imageCrop: null }));
      setImageError('');
    } catch (error) {
      setImageError(error.message || t.pictureError);
    }
  };

  const resetLabelScan = () => {
    labelScanTokenRef.current += 1; // ignore results of scans still running
    setLabelScan(null);
  };

  const scanLabel = async (file) => {
    labelScanTokenRef.current += 1;
    const token = labelScanTokenRef.current;
    setLabelScan({ kind: 'busy', text: t.labelScanBusy });
    try {
      const { suggestions } = await scanWineLabel(file);
      if (token !== labelScanTokenRef.current) return;
      const { form: next, filled } = applyLabelSuggestions(formRef.current, suggestions, createDefaultWine(), createGrape);
      if (filled.length) {
        setForm(next);
        setLabelScan({ kind: 'success', text: t.labelScanSuccess(filled.map((field) => t.labelScanFields[field])) });
      } else if (Object.keys(suggestions).length) {
        setLabelScan({ kind: 'info', text: t.labelScanNothingNew });
      } else {
        setLabelScan({ kind: 'error', text: t.labelScanNothing });
      }
    } catch (error) {
      console.error('Label scan failed', error);
      if (token === labelScanTokenRef.current) setLabelScan({ kind: 'error', text: t.labelScanError });
    }
  };

  const handleImport = async (event) => {
    const [file] = event.target.files || [];
    event.target.value = '';
    if (!file) return;

    setIsImporting(true);
    try {
      const result = importWinesFromJson(await readFileAsText(file), wines, createId, { shelf });
      const stored = await moveInlineImages(result.wines, imageStore, createId, { dropFailed: true });
      const full = stored.failed.filter(({ quota }) => quota).map(({ name }) => name);
      const otherFailures = stored.failed.filter(({ quota }) => !quota).map(({ name }) => name);
      if (full.length) result.messages.push(t.importPicturesFull(full));
      if (otherFailures.length) result.messages.push(t.importPicturesFailed(otherFailures));
      if (stored.moved) requestPersistentStorage();
      // Storing the pictures took a while: check against the wines as they are now.
      const reconciled = reconcileImportedWines(stored.wines, winesRef.current);
      reconciled.dropped.forEach(({ imageId }) => {
        if (imageId) imageStore.deleteImage(imageId).catch(() => {});
      });
      result.wines = reconciled.wines;
      result.messages.push(...reconciled.messages);
      if (result.wines.length) {
        setWines((current) => [...result.wines, ...current]);
        setTab(0);
      }
      const details = [...result.errors, ...result.messages];
      const summary = `${result.wines.length} ${result.wines.length === 1 ? t.bottle : t.bottles} imported.`;
      setImportFeedback({
        kind: result.errors.length && !result.wines.length ? 'error' : 'success',
        text: result.errors.length
          ? `${result.wines.length ? summary : t.importError}: ${details.join(' ')}`
          : `${t.importSuccess}: ${summary}${result.messages.length ? ` ${result.messages.join(' ')}` : ''}`,
      });
    } catch {
      setImportFeedback({ kind: 'error', text: `${t.importError}: ${t.importHelp}` });
    } finally {
      setIsImporting(false);
    }
  };

  const handleCsvSelect = async (event) => {
    const [file] = event.target.files || [];
    event.target.value = '';
    if (!file) return;

    setIsImporting(true);
    try {
      const text = decodeCsvFile(await readFileAsArrayBuffer(file));
      setCsvDraft({
        fileName: file.name,
        text,
        delimiter: detectCsvDelimiter(text),
        mapping: {},
      });
      setImportFeedback(null);
    } catch (error) {
      setImportFeedback({
        kind: 'error',
        text: `${t.importError}: ${error.message || 'The CSV file could not be read.'}`,
      });
    } finally {
      setIsImporting(false);
    }
  };

  const handleImportSelection = (event) => {
    const [file] = event.target.files || [];
    if (!file) return;

    if (file.type === 'text/csv' || file.name.toLowerCase().endsWith('.csv')) {
      handleCsvSelect(event);
    } else {
      handleImport(event);
    }
  };

  const confirmCsvImport = () => {
    if (!csvDraft || !csvPreview) return;
    const result = importWinesFromCsv(csvDraft.text, wines, createId, {
      delimiter: csvDraft.delimiter,
      mapping: csvDraft.mapping,
      corrections: csvDraft.corrections,
    });
    if (result.wines.length) {
      setWines((current) => [...result.wines, ...current]);
      setTab(0);
    }
    const summary = `${result.wines.length} ${result.wines.length === 1 ? t.bottle : t.bottles} imported.`;
    const details = [...result.errors, ...result.messages];
    setImportFeedback({
      kind: result.errors.length && !result.wines.length ? 'error' : 'success',
      text: result.errors.length && !result.wines.length
        ? `${t.importError}: ${details.join(' ') || 'No valid wines were found.'}`
        : `${t.importSuccess}: ${summary}${details.length ? ` ${details.join(' ')}` : ''}`,
    });
    setCsvDraft(null);
  };

  const updateForm = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const updateGrape = (index, field, value) => {
    setForm((current) => {
      const grapes = [...(current.grapes || [createGrape()])];
      grapes[index] = { ...grapes[index], [field]: value };
      return { ...current, grapes };
    });
  };

  // Picking a region also fills in its country, but never overwrites one that is already set.
  const selectRegion = (region) => {
    setForm((current) => ({
      ...current,
      region,
      country: String(current.country || '').trim() ? current.country : regionCountry(region, knownOrigins, { lang }),
    }));
  };
  const regionHintCountry = regionCountryMismatch(form.region, form.country, knownOrigins, { lang });

  const toggleFormPosition = (position) => {
    setForm((current) => ({
      ...current,
      positions: togglePosition(current.positions || [], position, {
        max: Math.max(0, Number(current.qty || 0)),
        occupied: otherWinesSlots,
        shelf,
      }),
    }));
  };

  const addGrapeRow = () => {
    setForm((current) => ({
      ...current,
      grapes: [...(current.grapes || []), createGrape()],
    }));
  };

  const formQty = Math.max(0, Number(form.qty || 0));
  const formPlaced = form.positions?.length || 0;
  const drinkingWine = drinkingId ? wines.find((wine) => wine.id === drinkingId) : null;

  const saveShelfSettings = (next) => {
    localStorage.setItem(SHELF_SETTINGS_KEY, JSON.stringify(next));
    setShelfSettings(next);
    setShelfDialogOpen(false);
  };

  const pieSegments = Object.entries(stats.typeCounts)
    .map(([type, qty], index, all) => {
      const meta = TYPE_META[type] || { color: '#d4d4d8' };
      const total = all.reduce((sum, [, amount]) => sum + amount, 0) || 1;
      const start = all.slice(0, index).reduce((sum, [, amount]) => sum + amount, 0) / total * 100;
      const end = (all.slice(0, index + 1).reduce((sum, [, amount]) => sum + amount, 0) / total * 100);
      return { type, qty, start, end, color: meta.color };
    });

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Wine Cellar Management</p>
          <h1>{tab === 0 ? t.navCellar : t.archiveTitle}</h1>
        </div>
        <div className="toolbar">
          <button className="ghost-button" onClick={() => setLang((current) => (current === 'de' ? 'en' : 'de'))}>
            {lang === 'de' ? 'EN' : 'DE'}
          </button>
          <div className="import-export" ref={importExportRef}>
            <button
              className="ghost-button"
              type="button"
              ref={importExportTriggerRef}
              aria-expanded={importExportMenu !== 'closed'}
              aria-controls="import-export-panel"
              onClick={() => setImportExportMenu((current) => transitionImportExportMenu(current, { type: 'toggle-main' }))}
            >
              {t.importExport}
            </button>
            {importExportMenu !== 'closed' && (
              <div className="import-export-panel" id="import-export-panel">
                {importExportMenu === 'main' ? (
                  <div className="import-export-actions" aria-label={t.importExport}>
                    <button
                      className="ghost-button"
                      type="button"
                      ref={importActionRef}
                      disabled={isImporting}
                      onClick={() => {
                        importFileInputRef.current?.click();
                        setImportExportMenu('closed');
                      }}
                    >
                      {isImporting ? '…' : t.importAction}
                    </button>
                    <button
                      className="ghost-button"
                      type="button"
                      onClick={() => setImportExportMenu((current) => transitionImportExportMenu(current, { type: 'open-export' }))}
                    >
                      {t.exportAction}
                    </button>
                  </div>
                ) : (
                  <div className="export-menu">
                    <button
                      className="export-menu-back"
                      type="button"
                      onClick={() => setImportExportMenu((current) => transitionImportExportMenu(current, { type: 'back-to-main' }))}
                    >
                      ← {t.backToImportExport}
                    </button>
                    <label>
                      <span>{t.exportScope}</span>
                      <select ref={exportScopeRef} value={exportScope} onChange={(event) => setExportScope(event.target.value)}>
                        <option value="all">{t.exportAll}</option>
                        <option value="visible">{t.exportVisible}</option>
                        <option value="selected">{t.exportSelected}</option>
                      </select>
                    </label>
                    <label>
                      <span>{t.exportFormat}</span>
                      <select value={exportFormat} onChange={(event) => setExportFormat(event.target.value)}>
                        <option value="json">{t.exportJson}</option>
                        <option value="csv">{t.exportCsv}</option>
                      </select>
                    </label>
                    <button
                      className="primary-button"
                      type="button"
                      onClick={() => {
                        handleExport();
                        setImportExportMenu('closed');
                        importExportTriggerRef.current?.focus();
                      }}
                      disabled={exportScope === 'selected' && !selectedExportIds.length}
                    >
                      {t.exportWines}
                    </button>
                  </div>
                )}
              </div>
            )}
            <input
              className="visually-hidden"
              ref={importFileInputRef}
              type="file"
              accept="application/json,.json,text/csv,.csv"
              onChange={handleImportSelection}
              disabled={isImporting}
              aria-hidden="true"
              tabIndex={-1}
            />
          </div>
          <button className="ghost-button" type="button" onClick={() => setShelfDialogOpen(true)}>{t.shelfSettings}</button>
          <button className="primary-button" onClick={openAddModal}>{t.addWine}</button>
        </div>
      </header>

      {storageError && (
        <div className="import-feedback error" role="alert">
          <span>{storageError === 'quota' ? t.storageFull : t.storageWriteError}</span>
        </div>
      )}

      {importFeedback && (
        <div className={`import-feedback ${importFeedback.kind}`} role="status">
          <span>{importFeedback.text}</span>
          <button className="feedback-close" onClick={() => setImportFeedback(null)} aria-label={t.close}>×</button>
        </div>
      )}

      <nav className="tab-nav" aria-label="Main navigation">
        <button className={tab === 0 ? 'tab-button active' : 'tab-button'} onClick={() => switchTab(0)}>
          {t.navCellar}
        </button>
        <button className={tab === 1 ? 'tab-button active' : 'tab-button'} onClick={() => switchTab(1)}>
          {t.navArchive}
        </button>
      </nav>

      <div className="layout">
        <aside className="sidebar">
          <div className="search-box">
            <span className="search-icon">⌕</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t.search} />
          </div>

          <div className="filter-bar">
            <button
              type="button"
              className={filtersOpen ? 'filter-toggle open' : 'filter-toggle'}
              aria-expanded={filtersOpen}
              aria-controls="wine-filters"
              onClick={() => setFiltersOpen((current) => !current)}
            >
              <span className="filter-toggle-icon" aria-hidden="true" />
              {t.filters}
              {activeFilterCount > 0 && (
                <span className="filter-count" aria-label={t.activeFilters(activeFilterCount)}>
                  {activeFilterCount}
                </span>
              )}
              <span className="filter-caret" aria-hidden="true" />
            </button>
            {activeFilterCount > 0 && !filtersOpen && (
              <button type="button" className="text-button" onClick={resetFilters}>
                {t.clearFilters}
              </button>
            )}
          </div>

          {filtersOpen && (
          <div id="wine-filters" className="filter-panel">
          <div className="filter-list">
            <button className={typeFilter === 'all' ? 'filter-chip active' : 'filter-chip'} onClick={() => setTypeFilter('all')}>
              {t.all}
            </button>
            {Object.entries(TYPE_META).map(([key]) => (
              <button key={key} className={typeFilter === key ? 'filter-chip active' : 'filter-chip'} onClick={() => setTypeFilter(key)}>
                {t.wineTypes[key]}
              </button>
            ))}
          </div>

          <div className="metadata-filters">
            {[
              ['country', t.filterCountry],
              ['producer', t.filterProducer],
              ['grape', t.filterGrape],
              ['region', t.filterRegion],
              ['vintage', t.filterVintage],
            ].map(([key, label]) => (
              <label key={key}>
                {label}
                <select
                  aria-label={label}
                  value={metadataFilters[key]}
                  onChange={(event) => setMetadataFilters((current) => ({
                    ...current,
                    [key]: event.target.value,
                  }))}
                >
                  <option value="">{t.all}</option>
                  {filterOptions[key].map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </label>
            ))}
            {activeFilterCount > 0 && (
              <button className="ghost-button small" onClick={resetFilters}>
                {t.clearFilters}
              </button>
            )}
          </div>
          </div>
          )}

          <div className="sort-box">
            <label>{t.sort}</label>
            <select value={sort.key} onChange={(event) => setSort((current) => ({ ...current, key: event.target.value }))}>
              {Object.entries(sortOptions).map(([key, label]) => (
                <option key={key} value={key}>{label[lang]}</option>
              ))}
            </select>
            <button className="ghost-button small" onClick={() => setSort((current) => ({ ...current, dir: current.dir === 'asc' ? 'desc' : 'asc' }))}>
              {sort.dir === 'asc' ? '↑' : '↓'}
            </button>
          </div>

          <div className="stat-card">
            <div className="ring" style={{ background: pieSegments.length ? `conic-gradient(${pieSegments.map((segment) => `${segment.color} ${segment.start}% ${segment.end}%`).join(', ')})` : 'conic-gradient(#e4e4e7 0% 100%)' }}>
              <span>{stats.totalBottles}</span>
            </div>
            <div>
              <p>{t.totalBottles}</p>
              <strong>{stats.uniqueWines} wines</strong>
            </div>
          </div>
        </aside>

        <main className="content-panel">
          <div className="stats-grid">
            <div className="metric-card">
              <span>{t.totalBottles}</span>
              <strong>{stats.totalBottles}</strong>
            </div>
            <div className="metric-card">
              <span>{t.differentWines}</span>
              <strong>{stats.uniqueWines}</strong>
            </div>
            <div className="metric-card">
              <span>{t.averageRating}</span>
              <strong>{stats.avgRating}</strong>
            </div>
            <div className="metric-card">
              <span>{t.archiveTitle}</span>
              <strong>{archiveWines.length}</strong>
            </div>
          </div>

          {visibleList.length ? (
            <div className="card-grid">
              {visibleList.map((wine) => (
                <article
                  key={wine.id}
                  className={selectedWine?.id === wine.id ? 'wine-card selected' : 'wine-card'}
                  tabIndex={0}
                  aria-haspopup="dialog"
                  aria-label={`${wine.name}, ${wine.producer || ''} – ${t.wineDetails}`}
                  onClick={(event) => openWineDetails(wine.id, event.currentTarget)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      openWineDetails(wine.id, event.currentTarget);
                    }
                  }}
                >
                <input
                  className="wine-export-checkbox"
                  type="checkbox"
                  aria-label={`${t.exportSelection}: ${wine.name}`}
                  checked={selectedExportIds.includes(wine.id)}
                  onClick={(event) => event.stopPropagation()}
                  onChange={() => toggleExportSelection(wine.id)}
                />
                {pictureSrc(wine, imageUrls) ? (
                  <WineImage className="wine-image" src={pictureSrc(wine, imageUrls)} crop={wine.imageCrop} alt={wine.name} />
                ) : (
                  <div className="wine-image" style={{ background: TYPE_META[wine.type]?.color || '#cbd5e1' }}>
                    {wine.name?.slice(0, 2).toUpperCase() || 'W'}
                  </div>
                )}
                  <div className="wine-meta">
                    <div className="topline">
                      <span className="chip" style={{ backgroundColor: `${TYPE_META[wine.type]?.color || '#cbd5e1'}22`, color: TYPE_META[wine.type]?.color || '#334155' }}>
                        {t.wineTypes[wine.type] || wine.type}
                      </span>
                      <span className="rating">★ {Number(wine.rating || 0).toFixed(1)}</span>
                    </div>
                    <h3>{wine.name}</h3>
                    <p>{wine.producer}</p>
                    <p className="wine-country">
                      <CountryFlag country={wine.country} />
                      {wine.country || '-'}
                    </p>
                    <div className="facts">
                      <span>{wine.vintage}</span>
                      <span>{wine.qty} {wine.qty === 1 ? t.bottle : t.bottles}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <p>{tab === 0 ? t.emptyCellar : t.archiveEmpty}</p>
            </div>
          )}

        </main>
      </div>

          {selectedWine && (
            <div className="detail-backdrop" onClick={closeWineDetails}>
            <section
              className="detail-panel"
              role="dialog"
              aria-modal="true"
              aria-labelledby="wine-detail-title"
              style={{ '--wine-accent': TYPE_META[selectedWine.type]?.color || '#94a3b8' }}
              onClick={(event) => event.stopPropagation()}
            >
              <button
                ref={detailCloseRef}
                type="button"
                className="detail-close"
                onClick={closeWineDetails}
                aria-label={t.closeDetails}
              >
                ×
              </button>
              <div className="detail-header">
                <div className="detail-title">
                  {pictureSrc(selectedWine, imageUrls) && (
                    <button
                      type="button"
                      className="detail-image-button"
                      onClick={() => setLightboxOpen(true)}
                      aria-label={`${t.enlargePicture}: ${selectedWine.name}`}
                    >
                      <WineImage className="detail-image" src={pictureSrc(selectedWine, imageUrls)} crop={selectedWine.imageCrop} alt="" />
                    </button>
                  )}
                  <div>
                  <p className="eyebrow">{t.wineTypes[selectedWine.type] || selectedWine.type}</p>
                  <h2 id="wine-detail-title">{selectedWine.name}</h2>
                  </div>
                </div>
                <div className="actions">
                  <button className="ghost-button" onClick={() => openEditModal(selectedWine)}>{t.edit}</button>
                  <button className="ghost-button danger" onClick={() => handleDeleteWine(selectedWine.id)}>{t.delete}</button>
                </div>
              </div>

              <div className="detail-grid">
                <div className="detail-item">
                  <span>{t.producer}</span>
                  <strong>{selectedWine.producer}</strong>
                </div>
                <div className="detail-item">
                  <span>{t.region}</span>
                  <strong>{selectedWine.region || '-'}</strong>
                </div>
                <div className="detail-item">
                  <span>{t.country}</span>
                  <strong className="country-origin">
                    <CountryFlag country={selectedWine.country} />
                    {selectedWine.country || '-'}
                  </strong>
                </div>
                <div className="detail-item">
                  <span>{t.vintage}</span>
                  <strong>{selectedWine.vintage}</strong>
                </div>
                <div className="detail-item">
                  <span>{t.qty}</span>
                  <strong>{selectedWine.qty}</strong>
                </div>
                <div className="detail-item">
                  <span>{t.price}</span>
                  <strong>{selectedWine.price} €</strong>
                </div>
                <div className="detail-item">
                  <span>{t.alcohol}</span>
                  <strong>{selectedWine.alcohol}%</strong>
                </div>
              </div>

              {shelf && Number(selectedWine.qty || 0) > 0 && (
                <div className="shelf-box">
                  <div className="shelf-box-text">
                    <span>{t.shelfPosition}</span>
                    <strong>{formatPositions(selectedWine.positions) || t.noShelfPosition}</strong>
                    {selectedWine.positions?.length > 0 && (
                      <small>{t.shelfCount(selectedWine.positions.length, Number(selectedWine.qty))}</small>
                    )}
                  </div>
                  {selectedWine.positions?.length > 0 && (
                    <ShelfGrid positions={selectedWine.positions} mode="view" labels={t} shelf={shelf} />
                  )}
                </div>
              )}

              <div className="notes-box">
                <h3>{t.tastingNotes}</h3>
                {hasTastingNotes(selectedWine.notes)
                  ? <p>{selectedWine.notes}</p>
                  : <p className="notes-empty">{t.noNotes}</p>}
              </div>

              <div className="rating-row">
                <span>{t.rating}</span>
                <div className="stars">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button key={star} className={star <= Number(selectedWine.rating || 0) ? 'star active' : 'star'} onClick={() => handleSetRating(selectedWine.id, star)}>
                      ★
                    </button>
                  ))}
                </div>
              </div>

              <div className="detail-actions">
                {tab === 0 ? (
                  <button className="primary-button" onClick={() => handleDrinkOne(selectedWine)}>{t.drinkOne}</button>
                ) : (
                  <button className="primary-button" onClick={() => handleToggleArchive(selectedWine.id)}>{t.restore}</button>
                )}
              </div>
            </section>
            </div>
          )}

      {lightboxOpen && selectedWine && pictureSrc(selectedWine, imageUrls) && (
        <ImageLightbox
          src={pictureSrc(selectedWine, imageUrls)}
          alt={selectedWine.name}
          labels={t}
          onClose={() => setLightboxOpen(false)}
        />
      )}

      {drinkingWine && (
        <DrinkBottleDialog
          wine={drinkingWine}
          labels={t}
          shelf={shelf}
          onDrink={(position) => drinkFrom(drinkingWine.id, position)}
          onCancel={() => setDrinkingId(null)}
        />
      )}

      {(shelfSettings === undefined || shelfDialogOpen) && (
        <ShelfSetupDialog
          settings={shelfSettings}
          firstRun={shelfSettings === undefined}
          wines={wines}
          labels={t}
          onSave={saveShelfSettings}
          onCancel={() => setShelfDialogOpen(false)}
        />
      )}

      {csvDraft && csvPreview && (
        <div className="modal-backdrop" onClick={() => setCsvDraft(null)}>
          <section
            className="modal-card csv-import-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="csv-import-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h3 id="csv-import-title">{t.csvImportTitle}</h3>
                <small>{csvDraft.fileName}</small>
              </div>
              <button className="ghost-button small" onClick={() => setCsvDraft(null)} aria-label={t.close}>×</button>
            </div>

            <div className="csv-import-settings">
              <label>
                <span>{t.csvDelimiter}</span>
                <input
                  aria-label={t.csvDelimiter}
                  maxLength="1"
                  value={csvDraft.delimiter}
                  onChange={(event) => setCsvDraft((current) => ({
                    ...current,
                    delimiter: event.target.value,
                    corrections: {},
                  }))}
                />
              </label>
              <span>{csvPreview.wines.length} valid · {csvPreview.errors.length} errors · {csvPreview.skipped} duplicates</span>
            </div>

            <h4>{t.csvColumnMapping}</h4>
            <div className="csv-mapping-grid">
              {Object.entries(t.csvFields).map(([field, label]) => {
                const suggestion = suggestCsvMapping(csvPreview.headers)[field] || '';
                const selected = Object.hasOwn(csvDraft.mapping, field) ? csvDraft.mapping[field] : suggestion;
                return (
                  <label key={field}>
                    <span>{label}</span>
                    <select
                      value={selected}
                      onChange={(event) => setCsvDraft((current) => ({
                        ...current,
                        mapping: { ...current.mapping, [field]: event.target.value },
                      }))}
                    >
                      <option value="">—</option>
                      {csvPreview.headers.map((header, index) => (
                        <option key={`${header}-${index}`} value={header}>{header}</option>
                      ))}
                    </select>
                  </label>
                );
              })}
            </div>

            {csvPreview.errors.length > 0 && (
              <div className="csv-import-errors" role="alert">
                <strong>{t.importError}</strong>
                <ul>{csvPreview.errors.map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}</ul>
              </div>
            )}
            {csvPreview.messages.length > 0 && (
              <p className="csv-import-notice">{csvPreview.messages.join(' ')}</p>
            )}

            <h4>{t.csvPreview}</h4>
            {csvPreview.rows.length ? (
              <div className="csv-preview-table-wrap">
                <table className="csv-preview-table">
                  <thead>
                    <tr>
                      {Object.keys(t.csvFields).map((field) => (
                        <th key={field}>{t.csvFields[field]}</th>
                      ))}
                      <th>{t.csvStatus}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {csvPreview.rows.map((row) => (
                      <tr key={row.lineNumber}>
                        {Object.keys(t.csvFields).map((field) => (
                          <td key={field}>
                            <input
                              className="csv-preview-input"
                              aria-label={`${t.csvFields[field]}, row ${row.lineNumber}`}
                              value={row.values[field]}
                              onChange={(event) => setCsvDraft((current) => ({
                                ...current,
                                corrections: {
                                  ...current.corrections,
                                  [row.lineNumber]: {
                                    ...current.corrections?.[row.lineNumber],
                                    [field]: event.target.value,
                                  },
                                },
                              }))}
                            />
                          </td>
                        ))}
                        <td className={row.error ? 'csv-row-error' : ''}>
                          {row.error || (row.duplicate ? t.csvDuplicate : t.csvReady)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>{t.csvNoRows}</p>
            )}

            <div className="modal-actions">
              <button className="ghost-button" onClick={() => setCsvDraft(null)}>{t.cancel}</button>
              <button
                className="primary-button"
                onClick={confirmCsvImport}
                disabled={!csvPreview.wines.length}
              >
                {t.csvConfirm}
              </button>
            </div>
          </section>
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => { if (!isSaving) setModalOpen(false); }}>
          <div className="modal-card" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingId ? 'Wein bearbeiten' : t.addWine}</h3>
              <button className="ghost-button small" onClick={() => setModalOpen(false)} disabled={isSaving}>×</button>
            </div>

            <div className="modal-form">
              <label>
                <span>{t.wineName}</span>
                <input required value={form.name || ''} onChange={(event) => updateForm('name', event.target.value)} />
              </label>
              <label>
                <span>{t.producer}</span>
                <input required value={form.producer || ''} onChange={(event) => updateForm('producer', event.target.value)} />
              </label>
              <div className="two-column">
                <label>
                  <span>{t.vintage}</span>
                  <input type="number" value={form.vintage || ''} onChange={(event) => updateForm('vintage', event.target.value)} />
                </label>
                <label>
                  <span>{t.alcohol}</span>
                  <input value={form.alcohol || ''} onChange={(event) => updateForm('alcohol', event.target.value)} />
                </label>
              </div>
              <div className="two-column">
                <label>
                  <span>{t.wineType}</span>
                  <select value={form.type || 'red'} onChange={(event) => updateForm('type', event.target.value)}>
                    {Object.entries(TYPE_META).map(([key]) => (
                      <option key={key} value={key}>{t.wineTypes[key]}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span id="wine-country-label">{t.country}</span>
                  <div className="country-input-wrap">
                    <CountryFlag country={form.country} />
                    <AutocompleteInput
                      aria-labelledby="wine-country-label"
                      value={form.country || ''}
                      onChange={(value) => updateForm('country', value)}
                      suggest={(value) => suggestCountries(value, filterOptions.country, { lang })}
                      renderOption={(name) => <><CountryFlag country={name} />{name}</>}
                      listLabel={t.countrySuggestions}
                    />
                  </div>
                </label>
              </div>
              <div className="two-column">
                <label>
                  <span id="wine-region-label">{t.region}</span>
                  <AutocompleteInput
                    required
                    aria-labelledby="wine-region-label"
                    aria-describedby={regionHintCountry ? 'wine-region-hint' : undefined}
                    value={form.region || ''}
                    onChange={(value) => updateForm('region', value)}
                    onSelect={selectRegion}
                    suggest={(value) => suggestRegions(value, form.country, knownOrigins)}
                    listLabel={t.regionSuggestions}
                  />
                  {regionHintCountry && (
                    <small id="wine-region-hint" className="field-hint">
                      {t.regionCountryHint(form.region.trim(), regionHintCountry)}{' '}
                      <button type="button" className="text-button" onClick={() => updateForm('country', regionHintCountry)}>
                        {t.useCountry(regionHintCountry)}
                      </button>
                    </small>
                  )}
                </label>
                <label>
                  <span>{t.cellar}</span>
                  <input value={form.cellar || ''} onChange={(event) => updateForm('cellar', event.target.value)} />
                </label>
              </div>
              <div className="two-column">
                <label>
                  <span>{t.qty}</span>
                  <input type="number" min="0" value={form.qty || 0} onChange={(event) => updateForm('qty', Number(event.target.value))} />
                </label>
                <label>
                  <span>{t.price}</span>
                  <input value={form.price || ''} onChange={(event) => updateForm('price', event.target.value)} />
                </label>
              </div>

              {shelf && (
              <fieldset className="shelf-field">
                <legend>{t.shelf}</legend>
                <p id="shelf-field-status" className={formPlaced > formQty ? 'field-error' : 'field-hint'} role={formPlaced > formQty ? 'alert' : undefined}>
                  {formPlaced > formQty
                    ? t.shelfTooMany(formPlaced, formQty)
                    : formQty === 0
                      ? t.shelfNoBottles
                      : `${t.shelfCount(formPlaced, formQty)}${formPlaced > 0 ? ` · ${formatPositions(form.positions)}` : ''}`}
                  {formQty > 0 && formPlaced === formQty && <><br />{t.shelfFull}</>}
                </p>
                <ShelfGrid
                  positions={form.positions || []}
                  occupied={otherWinesSlots}
                  canAdd={formPlaced < formQty}
                  onSelect={toggleFormPosition}
                  labels={t}
                  shelf={shelf}
                  describedBy="shelf-field-status"
                />
                <ShelfLegend labels={t} showOther={otherWinesSlots.size > 0} />
              </fieldset>
              )}
              <div className="two-column">
                <label>
                  <span>{t.drinkFrom}</span>
                  <input type="date" value={form.drinkFrom || ''} onChange={(event) => updateForm('drinkFrom', event.target.value)} />
                </label>
                <label>
                  <span>{t.drinkUntil}</span>
                  <input type="date" value={form.drinkUntil || ''} onChange={(event) => updateForm('drinkUntil', event.target.value)} />
                </label>
              </div>

              <div className="grapes-box">
                <label>{t.grapes}</label>
                {(form.grapes || [createGrape()]).map((grape, index) => (
                  <div className="grape-row" key={grape.id || index}>
                    <AutocompleteInput
                      value={grape.name || ''}
                      placeholder={t.grapes}
                      listLabel={t.grapeSuggestions}
                      suggest={(value) => suggestGrapes(value, filterOptions.grape)}
                      onChange={(value) => updateGrape(index, 'name', value)}
                    />
                    <input value={grape.pct || ''} placeholder="%" onChange={(event) => updateGrape(index, 'pct', event.target.value)} />
                  </div>
                ))}
                <button className="ghost-button small" onClick={addGrapeRow}>+ {t.grapes}</button>
              </div>

              <label>
                <span>{t.notes}</span>
                <textarea rows="4" value={form.notes || ''} onChange={(event) => updateForm('notes', event.target.value)} />
              </label>

              <div className="picture-field">
                <span className="field-label">{t.picture}</span>
                {formPicture && (
                  <ImageCropEditor
                    src={formPicture}
                    crop={form.imageCrop}
                    alt={form.name || t.picture}
                    labels={t}
                    onChange={(imageCrop) => updateForm('imageCrop', imageCrop)}
                  />
                )}
                <div className="picture-actions">
                  <label className="ghost-button small file-button">
                    <span>{t.choosePicture}</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImageChange} />
                  </label>
                  {(formPicture || form.imageId) && (
                    <button className="ghost-button small danger" type="button" onClick={() => setForm((current) => ({ ...current, image: '', imageId: null, pendingImage: null, imageCrop: null }))}>
                      {t.removePicture}
                    </button>
                  )}
                </div>
                <small>{t.pictureHelp}</small>
                {imageError && <p className="field-error" role="alert">{imageError}</p>}
                {labelScan && (
                  <p className={`label-scan label-scan-${labelScan.kind}`} role={labelScan.kind === 'error' ? 'alert' : 'status'}>
                    {labelScan.kind === 'busy' && <span className="label-scan-spinner" aria-hidden="true" />}
                    {labelScan.text}
                  </p>
                )}
              </div>
            </div>

            <div className="modal-actions">
              {formError && <p className="field-error" role="alert">{formError}</p>}
              <button className="ghost-button" onClick={() => setModalOpen(false)} disabled={isSaving}>{t.cancel}</button>
              <button className="primary-button" onClick={handleSaveWine} disabled={isSaving} aria-busy={isSaving}>
                {isSaving ? '…' : editingId ? t.saveChanges : t.addToCellar}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
