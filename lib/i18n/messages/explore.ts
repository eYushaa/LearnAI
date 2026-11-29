const tr = {
  title: "Açık Kaynak Dil ve Kaynak Keşfi",
  subtitle:
    "Free Dictionary API ve Open Library açık kaynaklı RESTful servislerinden canlı veri çekerek kelime tanımları, telaffuz sesleri ve okuma kaynaklarını keşfedin.",
  badge: "Canlı Açık Kaynak REST API",
  tabs: {
    dictionary: "Sözlük ve Telaffuz (Free Dictionary API)",
    books: "Okuma Kitaplığı (Open Library API)",
  },
  dictionary: {
    searchLabel: "İngilizce kelime ara",
    placeholder: "Bir İngilizce kelime yazın (ör. algorithm, fluent, iterate)…",
    searchButton: "Sorgula",
    quickWords: ["algorithm", "resilience", "ephemeral", "syntax", "eloquent", "curiosity"],
    playAudio: "Telaffuzu dinle",
    synonyms: "Eş anlamlılar",
    antonyms: "Zıt anlamlılar",
    example: "Örnek",
    notFound: "\"{word}\" kelimesi Free Dictionary API üzerinde bulunamadı. Başka bir İngilizce kelime deneyin.",
    savePrompt: "Kelimeyi deftere kaydetmek için giriş yapın",
    sourceNote: "Kaynak: Free Dictionary API (api.dictionaryapi.dev)",
  },
  books: {
    searchLabel: "Konu veya başlık ara",
    placeholder: "Konu, alan veya kitap adı yazın (ör. programming, history, science)…",
    searchButton: "Kitap ara",
    quickTopics: ["programming", "artificial intelligence", "literature", "history", "gaming", "philosophy"],
    firstPublished: "İlk baskı: {year}",
    editions: "{n} baskı",
    unknownAuthor: "Bilinmeyen yazar",
    viewOnOpenLibrary: "Open Library'de incele",
    empty: "Bu arama için kitap bulunamadı. Farklı bir konu deneyin.",
    sourceNote: "Kaynak: Open Library Search REST API (openlibrary.org)",
  },
};

const en: typeof tr = {
  title: "Open-Source Language & Reading Explorer",
  subtitle:
    "Query live data from open-source RESTful APIs—Free Dictionary API for definitions and phonetics, and Open Library for level-aligned reading books.",
  badge: "Live Open-Source REST APIs",
  tabs: {
    dictionary: "Dictionary & Phonetics (Free Dictionary API)",
    books: "Reading Library (Open Library API)",
  },
  dictionary: {
    searchLabel: "Look up an English word",
    placeholder: "Enter an English word (e.g. algorithm, fluent, iterate)…",
    searchButton: "Look up",
    quickWords: ["algorithm", "resilience", "ephemeral", "syntax", "eloquent", "curiosity"],
    playAudio: "Listen to pronunciation",
    synonyms: "Synonyms",
    antonyms: "Antonyms",
    example: "Example",
    notFound: "No entry found for \"{word}\" in Free Dictionary API. Try another English word.",
    savePrompt: "Sign in to save to notebook",
    sourceNote: "Source: Free Dictionary API (api.dictionaryapi.dev)",
  },
  books: {
    searchLabel: "Search topic or book title",
    placeholder: "Enter a topic or title (e.g. programming, history, science)…",
    searchButton: "Search books",
    quickTopics: ["programming", "artificial intelligence", "literature", "history", "gaming", "philosophy"],
    firstPublished: "First published: {year}",
    editions: "{n} editions",
    unknownAuthor: "Unknown author",
    viewOnOpenLibrary: "View on Open Library",
    empty: "No books found for this query. Try another topic.",
    sourceNote: "Source: Open Library Search REST API (openlibrary.org)",
  },
};

export default { tr, en };
