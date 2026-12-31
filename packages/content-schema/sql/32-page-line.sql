-- Mushaf A satır düzeni (İçerik paketleri §3.2; K-59): yalnız core. Editoryal page_map'ten üretilir.
-- Şema sürümü 2'de isteğe bağlıdır: iki tablo da yoksa paket geçerlidir, Mod A kapalı kalır.
CREATE TABLE page_line (
  page            INTEGER NOT NULL CHECK (page BETWEEN 1 AND 604),
  line            INTEGER NOT NULL CHECK (line BETWEEN 1 AND 15),
  kind            TEXT NOT NULL CHECK (kind IN ('ayet', 'sure_adi', 'besmele')),
  sure            INTEGER CHECK (sure BETWEEN 1 AND 114),   -- yalnız başlık ve besmele
  first_word      TEXT CHECK (first_word GLOB 'q:[0-9]*:[0-9]*:[0-9]*'),  -- ikisi de dahil; yalnız ayet
  last_word       TEXT CHECK (last_word GLOB 'q:[0-9]*:[0-9]*:[0-9]*'),
  start_mark_ayah TEXT CHECK (start_mark_ayah GLOB 'q:[0-9]*:[0-9]*'),    -- satır başındaki işaretin âyeti
  centered        INTEGER NOT NULL CHECK (centered IN (0, 1)),
  width_milli     INTEGER CHECK (width_milli > 0),          -- doğal genişlik, em'in binde biri; yalnız ayet
  PRIMARY KEY (page, line),
  CHECK ((kind = 'ayet') = (sure IS NULL)),
  CHECK ((kind = 'ayet') = (first_word IS NOT NULL)),
  CHECK ((kind = 'ayet') = (last_word IS NOT NULL)),
  CHECK ((kind = 'ayet') = (width_milli IS NOT NULL)),
  CHECK (kind = 'ayet' OR start_mark_ayah IS NULL)
) WITHOUT ROWID;

CREATE TABLE page_layout (                   -- tek satır: düzenin kimliği ve ölçüm profili
  id             INTEGER PRIMARY KEY CHECK (id = 1),
  layout         TEXT NOT NULL,              -- 'medine-1405'
  source         TEXT NOT NULL,              -- düzen kaynağının kimliği
  source_commit  TEXT NOT NULL,
  font_sha256    TEXT NOT NULL CHECK (length(font_sha256) = 64),
  font_wght      INTEGER NOT NULL,
  harfbuzz       TEXT NOT NULL,
  direction      TEXT NOT NULL,
  script         TEXT NOT NULL,
  language       TEXT NOT NULL,
  features       TEXT NOT NULL,              -- JSON dizisi: açılan ek OpenType özellikleri
  word_separator TEXT NOT NULL,
  text_rule      TEXT NOT NULL               -- 'verbatim': normalizasyon yok, saklanan metne CGJ eklenmez
);
