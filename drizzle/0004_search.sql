-- One row per model with rowid = models.id, kept up to date by src/lib/server/library/search-index.ts.
-- Trigrams also find parts of words, which German compounds need: "halter" finds "Kabelhalter".
CREATE VIRTUAL TABLE `models_search` USING fts5(title, path, tags, notes, tokenize = "trigram remove_diacritics 1");
