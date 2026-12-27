-- scripts/sql/unit-redirect.sql
-- Çapa yönlendirmesini editoryal veritabanına yazar (K-47 madde 3-5; Çapa şeması §6): birim geri çekme, bölme ve bunların geri alınması.
-- Yalnız icerik.unit tablosunun status, successors ve updated_at sütunları değişir; metin, content_hash ve öteki tablolar değişmez.
--
-- SIRA
--   1. Proje sahibinin kararı.
--   2. Yedek: powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/backup-db.ps1
--   3. Bu betik (aşağıdaki çağrı); çıktı data/reports/ altına kaydedilir.
--   4. dotnet run --project server/Mutalaa.Publisher -- publish --flavor dev
--   5. Yayın reddedilirse aynı girdiyle yon=geri çalıştırılır. Tam yedekten dönüş son çaredir.
--      yon=geri yalnız yönlendirmeyi geri alır. Bölmede kısalan metin ve yeni birim de elle geri alınır; yoksa sonraki yayın bölmeyi yönlendirmesiz
--      yayımlar.
-- Bölmede yeni birimin satırı ve kısalan metin (content_hash ile birlikte) bu betikten ÖNCE yazılmış olmalıdır; betik yalnız yönlendirmeyi yazar.
-- Bölme ya da geri çekme birimin page_map satırlarını etkiliyorsa (start_offset, end_offset) onlar da güncellenir; betik page_map'e bakmaz.
--
-- GİRDİ (psql değişkenleri, -v ile)
--   girdi  Zorunlu. JSON dosyasının yolu; psql'in çalıştığı yerde (kapsayıcının içinde) okunur.
--   yon    ileri (varsayılan): "eski" beklenir, "yeni" yazılır. geri: "yeni" beklenir, "eski" yazılır.
--
-- ÇAĞRI (proje kökünden, Git Bash)
--   docker compose cp scripts/sql/unit-redirect.sql postgres:/tmp/unit-redirect.sql
--   docker compose cp <girdi>.json postgres:/tmp/unit-redirect.json
--   docker compose exec -T postgres sh -c 'psql -X -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v girdi=/tmp/unit-redirect.json -v yon=ileri -f /tmp/unit-redirect.sql' > "data/reports/unit-redirect-$(date +%Y%m%d-%H%M%S)-ileri.json"
--   (Ada saat girer: ikinci çalıştırma ya da başarısız çağrı önceki raporun üstüne yazmaz.)
--
-- GİRDİ DOSYASI (UTF-8)
--   {
--     "satir_sayisi": 2,                                  satirlar dizisinin uzunluğu; elle yazılır, tutmazsa hiçbir şey yazılmaz
--     "satirlar": [
--       { "anchor": "k:deneme:bolum-1:p1",                geri çekme
--         "content_hash": "<birimin veritabanındaki değeri, 64 hane>",
--         "eski": { "status": "etkin", "successors": null },
--         "yeni": { "status": "kullanim_disi", "successors": [{ "anchor": "k:deneme:bolum-1:p2" }] } },
--       { "anchor": "k:deneme:bolum-1:p3",                bölme: birim etkin kalır
--         "content_hash": "<bölünmeden SONRAKİ metnin değeri>",
--         "eski_uzunluk": 640,                            bölünmeden ÖNCEKİ metnin kod noktası sayısı; etkin birimde aralık varsa zorunlu
--         "eski": { "status": "etkin", "successors": null },
--         "yeni": { "status": "etkin", "successors": [{ "anchor": "k:deneme:bolum-1:p4", "from": 312, "to": 640, "delta": -312 }] } }
--     ]
--   }
--   Geri çekilen birimde eski uzunluk satırdaki metinden alınır; "eski_uzunluk" verilirse aynı olmalıdır.
--
-- DAVRANIŞ
--   - Tek işlemdir. Satır sayısı, content_hash ya da beklenen değer bir satırda bile tutmazsa hiçbir şey yazılmaz (çıkış kodu 3).
--   - Satır zaten hedef değerdeyse dokunulmaz: ikinci çalıştırma 0 satır değiştirir.
--   - Listeye yeni eklenen her ögede sınırlar kesindir: 0 <= from < to <= eski uzunluk, 0 <= from + delta, to + delta <= hedef uzunluğu (Unicode kod
--     noktası). Bölmede ayrıca from >= kalan metnin uzunluğu ve yeni aralıkların en büyük "to" değeri eski uzunluk (bölme sondan yapılır). Listede
--     zaten duran ögeler yeniden sınanmaz: ikinci bölme ve bölünmüş birimin geri çekilmesi eski ögeler listede tutularak yapılır. yon=geri eski değeri
--     olduğu gibi geri koyar, içeriğini yeniden denetlemez.
--   - Hedefi âyet (q:) olan ögede aralık olmaz.
--   - Geri çekilen birimin yeni aralıklı ögesinde eski metnin dilimi hedefteki [from + delta, to + delta) dilimiyle karşılaştırılır (kod noktası).
--     Tutmazsa UYARI yazılır, satır yine yazılır (hedef sonradan düzeltilmiş olabilir): uyarı görülünce delta elle doğrulanır, yanlışsa yon=geri.
--     Bölmede eski metin artık olmadığı için bu karşılaştırma yapılmaz.
--   - Birimin ve hedeflerin content_hash değeri metne uymuyorsa (SHA-256, UTF-8) hiçbir şey yazılmaz.
--   - Kur'an âyeti (kind = 'ayet' ya da kaynağı kuran_metni) geri çekilmez ve bölünmez: çapaları sabittir.
--   - Kaynağı metin_degismez olan birim bölünmez (K-53 madde 1); geri çekilebilir.
--   - Döngü, zincir uzunluğu ve hedefin yayın kapsamı burada denetlenmez; onları yayın kapısı reddeder.
--   - Standart çıktıya yalnız JSON rapor yazılır (her satırın önceki ve sonraki değeri); hata ve uyarı iletileri standart hataya gider.

\set ON_ERROR_STOP on
\set QUIET on
\encoding UTF8
\pset format unaligned
\pset tuples_only on

\if :{?yon}
\else
  \set yon ileri
\endif

\if :{?girdi}
\else
  DO $$ BEGIN RAISE EXCEPTION 'girdi verilmedi: -v girdi=<JSON dosyasinin yolu>'; END $$;
\endif

\set icerik `cat :'girdi'`

BEGIN;
SET LOCAL lock_timeout = '30s';

-- psql değişkeni DO bloğunun içinde açılmaz; girdi geçici tabloyla aktarılır.
CREATE TEMP TABLE yonlendirme_girdi ON COMMIT DROP AS
  SELECT :'icerik'::jsonb AS belge, :'yon'::text AS yon;

CREATE TEMP TABLE yonlendirme_satir (
  anchor           text PRIMARY KEY,
  content_hash     text NOT NULL,
  eski_uzunluk     integer,
  beklenen_status  text NOT NULL,
  beklenen_yonler  jsonb,
  hedef_status     text NOT NULL,
  hedef_yonler     jsonb,
  onceki_status    text,
  onceki_yonler    jsonb,
  degisecek        boolean
) ON COMMIT DROP;

DO $$
DECLARE
  v_belge    jsonb;
  v_yon      text;
  v_satir    jsonb;
  v_deger    jsonb;
  v_ad       text;
  v_oge      jsonb;
  v_hatalar  text[] := '{}';
  v_kayit    record;
  v_birim    record;
  v_uzunluk  integer;
  v_hedef    integer;
  v_tutarli  boolean;
  v_from     bigint;
  v_to       bigint;
  v_delta    bigint;
  v_sayi     bigint;
  v_yazilan  bigint;
BEGIN
  SELECT belge, yon INTO STRICT v_belge, v_yon FROM pg_temp.yonlendirme_girdi;

  -- 1. Girdinin biçimi.
  IF v_yon NOT IN ('ileri', 'geri') THEN
    RAISE EXCEPTION 'yon ileri ya da geri olmali: %', v_yon;
  END IF;
  IF jsonb_typeof(v_belge) IS DISTINCT FROM 'object'
     OR jsonb_typeof(v_belge -> 'satirlar') IS DISTINCT FROM 'array'
     OR jsonb_typeof(v_belge -> 'satir_sayisi') IS DISTINCT FROM 'number'
     OR (v_belge - 'satirlar' - 'satir_sayisi') <> '{}'::jsonb THEN
    RAISE EXCEPTION 'girdi {"satir_sayisi": N, "satirlar": [...]} olmali';
  END IF;
  IF jsonb_array_length(v_belge -> 'satirlar') = 0
     OR (v_belge ->> 'satir_sayisi')::numeric <> jsonb_array_length(v_belge -> 'satirlar') THEN
    RAISE EXCEPTION 'satir sayisi tutmuyor: satir_sayisi %, satirlar %', v_belge ->> 'satir_sayisi', jsonb_array_length(v_belge -> 'satirlar');
  END IF;

  FOR v_satir IN SELECT value FROM jsonb_array_elements(v_belge -> 'satirlar') LOOP
    IF jsonb_typeof(v_satir) <> 'object'
       OR (v_satir - 'anchor' - 'content_hash' - 'eski_uzunluk' - 'eski' - 'yeni') <> '{}'::jsonb
       OR jsonb_typeof(v_satir -> 'anchor') IS DISTINCT FROM 'string'
       OR jsonb_typeof(v_satir -> 'content_hash') IS DISTINCT FROM 'string'
       OR (v_satir ? 'eski_uzunluk' AND (v_satir ->> 'eski_uzunluk') !~ '^[0-9]{1,9}$') THEN
      RAISE EXCEPTION 'satir bicimi gecersiz: %', v_satir;
    END IF;
    FOREACH v_ad IN ARRAY ARRAY['eski', 'yeni'] LOOP
      v_deger := v_satir -> v_ad;
      IF jsonb_typeof(v_deger) IS DISTINCT FROM 'object'
         OR (v_deger - 'status' - 'successors') <> '{}'::jsonb
         OR NOT (v_deger ? 'successors')
         OR jsonb_typeof(v_deger -> 'successors') NOT IN ('null', 'array')
         OR coalesce(v_deger ->> 'status', '') NOT IN ('etkin', 'kullanim_disi') THEN
        RAISE EXCEPTION '%: "%" degeri gecersiz', v_satir ->> 'anchor', v_ad;
      END IF;
    END LOOP;
    IF v_satir -> 'eski' = v_satir -> 'yeni' THEN
      RAISE EXCEPTION '%: "eski" ve "yeni" ayni', v_satir ->> 'anchor';
    END IF;

    v_deger := CASE v_yon WHEN 'ileri' THEN v_satir -> 'eski' ELSE v_satir -> 'yeni' END;
    v_oge   := CASE v_yon WHEN 'ileri' THEN v_satir -> 'yeni' ELSE v_satir -> 'eski' END;
    INSERT INTO pg_temp.yonlendirme_satir (anchor, content_hash, eski_uzunluk, beklenen_status, beklenen_yonler, hedef_status, hedef_yonler)
    VALUES (
      v_satir ->> 'anchor',
      v_satir ->> 'content_hash',
      (v_satir ->> 'eski_uzunluk')::integer,
      v_deger ->> 'status', nullif(v_deger -> 'successors', 'null'::jsonb),
      v_oge ->> 'status', nullif(v_oge -> 'successors', 'null'::jsonb))
    ON CONFLICT (anchor) DO NOTHING;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'capa girdide iki kez var: %', v_satir ->> 'anchor';
    END IF;
  END LOOP;

  -- 2. Birimler kilitlenir; hedeflerin metni işlem bitene kadar değişemez.
  PERFORM 1 FROM icerik.unit u JOIN pg_temp.yonlendirme_satir s ON s.anchor = u.anchor ORDER BY u.anchor FOR UPDATE OF u;
  PERFORM 1 FROM icerik.unit u
    WHERE u.anchor IN (
      SELECT o.value ->> 'anchor'
      FROM pg_temp.yonlendirme_satir s
      CROSS JOIN LATERAL jsonb_array_elements(coalesce(s.hedef_yonler, '[]'::jsonb)) o
      WHERE jsonb_typeof(o.value) = 'object')
    ORDER BY u.anchor FOR SHARE;

  -- 3. Beklenen değerler: her satır ya beklenen eski değerdedir ya zaten hedef değerdedir.
  FOR v_kayit IN SELECT * FROM pg_temp.yonlendirme_satir ORDER BY anchor LOOP
    SELECT u.status::text AS status, nullif(u.successors, 'null'::jsonb) AS yonler, u.content_hash::text AS content_hash,
           u.kind::text AS kind, k.tur::text AS tur, k.metin_degismez, char_length(u.metin) AS uzunluk,
           encode(sha256(convert_to(u.metin, 'UTF8')), 'hex') = u.content_hash::text AS ozet_tutarli
      INTO v_birim
      FROM icerik.unit u JOIN icerik.source k ON k.slug = u.source_id
      WHERE u.anchor = v_kayit.anchor;
    IF NOT FOUND THEN
      v_hatalar := v_hatalar || format('%s: birim yok', v_kayit.anchor);
      CONTINUE;
    END IF;
    IF v_birim.kind = 'ayet' OR v_birim.tur = 'kuran_metni' THEN
      v_hatalar := v_hatalar || format('%s: Kur''an ayetinin capasi sabittir', v_kayit.anchor);
      CONTINUE;
    END IF;
    IF v_birim.content_hash <> v_kayit.content_hash THEN
      v_hatalar := v_hatalar || format('%s: content_hash tutmuyor', v_kayit.anchor);
      CONTINUE;
    END IF;
    -- Metin elle degistirilip ozet unutulmussa paket bayat ozetle cikar ve cihaz eski ofsetleri korur (Capa semasi §7, §9).
    IF NOT v_birim.ozet_tutarli THEN
      v_hatalar := v_hatalar || format('%s: content_hash metne uymuyor', v_kayit.anchor);
      CONTINUE;
    END IF;

    UPDATE pg_temp.yonlendirme_satir
      SET onceki_status = v_birim.status, onceki_yonler = v_birim.yonler,
          degisecek = v_birim.status <> hedef_status OR v_birim.yonler IS DISTINCT FROM hedef_yonler
      WHERE anchor = v_kayit.anchor;
    IF v_birim.status = v_kayit.hedef_status AND v_birim.yonler IS NOT DISTINCT FROM v_kayit.hedef_yonler THEN
      CONTINUE;
    END IF;
    IF v_birim.status <> v_kayit.beklenen_status OR v_birim.yonler IS DISTINCT FROM v_kayit.beklenen_yonler THEN
      v_hatalar := v_hatalar || format('%s: beklenen eski deger tutmuyor (veritabaninda status=%s successors=%s)',
        v_kayit.anchor, v_birim.status, coalesce(v_birim.yonler::text, 'null'));
      CONTINUE;
    END IF;

    -- 4. Yazılacak yönlendirmenin sözleşmesi (K-47 madde 4). Geri dönüş önceki değeri olduğu gibi koyar.
    IF v_yon = 'geri' THEN
      CONTINUE;
    END IF;
    IF v_kayit.hedef_yonler IS NULL THEN
      IF v_kayit.hedef_status = 'kullanim_disi' THEN
        v_hatalar := v_hatalar || format('%s: geri cekilen birimin yonlendirmesi yok', v_kayit.anchor);
      END IF;
      CONTINUE;
    END IF;
    IF jsonb_array_length(v_kayit.hedef_yonler) = 0 THEN
      v_hatalar := v_hatalar || format('%s: yonlendirme listesi bos', v_kayit.anchor);
      CONTINUE;
    END IF;
    -- Bolme eski birimin metnini kisaltir; degismez metinde bolme olmaz (K-53 madde 1).
    IF v_kayit.hedef_status = 'etkin' AND v_birim.metin_degismez THEN
      v_hatalar := v_hatalar || format('%s: metni degismez kaynagin birimi bolunemez', v_kayit.anchor);
      CONTINUE;
    END IF;

    v_uzunluk := v_kayit.eski_uzunluk;
    IF v_kayit.hedef_status = 'kullanim_disi' THEN
      IF v_kayit.eski_uzunluk IS NOT NULL AND v_kayit.eski_uzunluk <> v_birim.uzunluk THEN
        v_hatalar := v_hatalar || format('%s: eski_uzunluk %s, metin %s kod noktasi', v_kayit.anchor, v_kayit.eski_uzunluk, v_birim.uzunluk);
      END IF;
      v_uzunluk := v_birim.uzunluk;
    END IF;

    FOR v_oge IN SELECT value FROM jsonb_array_elements(v_kayit.hedef_yonler) LOOP
      IF jsonb_typeof(v_oge) <> 'object'
         OR (v_oge - 'anchor' - 'from' - 'to' - 'delta') <> '{}'::jsonb
         OR jsonb_typeof(v_oge -> 'anchor') IS DISTINCT FROM 'string' THEN
        v_hatalar := v_hatalar || format('%s: oge gecersiz: %s', v_kayit.anchor, v_oge);
        CONTINUE;
      END IF;
      IF v_oge ->> 'anchor' = v_kayit.anchor THEN
        v_hatalar := v_hatalar || format('%s: birim kendisine yonleniyor', v_kayit.anchor);
      END IF;
      SELECT char_length(u.metin), encode(sha256(convert_to(u.metin, 'UTF8')), 'hex') = u.content_hash::text
        INTO v_hedef, v_tutarli
        FROM icerik.unit u WHERE u.anchor = v_oge ->> 'anchor';
      IF NOT FOUND THEN
        v_hatalar := v_hatalar || format('%s: hedef birim yok: %s', v_kayit.anchor, v_oge ->> 'anchor');
        CONTINUE;
      END IF;
      IF NOT v_tutarli THEN
        v_hatalar := v_hatalar || format('%s: hedefin content_hash degeri metne uymuyor: %s', v_kayit.anchor, v_oge ->> 'anchor');
        CONTINUE;
      END IF;
      -- Listede zaten duran öge yayimlanmistir ve o gunku metni anlatir; sinirlari bugunku uzunluklarla yeniden denetlenmez. Ortusme ve yinelenen
      -- hedef denetimi asagida butun listeye uygulanir.
      IF EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(v_kayit.beklenen_yonler, '[]'::jsonb)) e WHERE e.value = v_oge) THEN
        CONTINUE;
      END IF;

      v_sayi := (SELECT count(*) FROM unnest(ARRAY['from', 'to', 'delta']) a WHERE v_oge ? a);
      IF v_sayi = 0 THEN
        CONTINUE;
      END IF;
      IF v_sayi <> 3 THEN
        v_hatalar := v_hatalar || format('%s: from, to ve delta birlikte verilir: %s', v_kayit.anchor, v_oge);
        CONTINUE;
      END IF;
      -- Ayet hedefine aralik tasinmaz: istemci onu yalniz gezinme sayar.
      IF starts_with(v_oge ->> 'anchor', 'q:') THEN
        v_hatalar := v_hatalar || format('%s: ayet hedefine aralik tasinmaz: %s', v_kayit.anchor, v_oge);
        CONTINUE;
      END IF;
      IF EXISTS (SELECT 1 FROM unnest(ARRAY['from', 'to', 'delta']) a
                 WHERE jsonb_typeof(v_oge -> a) <> 'number' OR (v_oge ->> a) !~ '^-?[0-9]{1,9}$') THEN
        v_hatalar := v_hatalar || format('%s: from, to ve delta tamsayi olmali: %s', v_kayit.anchor, v_oge);
        CONTINUE;
      END IF;
      IF v_uzunluk IS NULL THEN
        v_hatalar := v_hatalar || format('%s: etkin birimin aralikli yonlendirmesinde eski_uzunluk zorunlu', v_kayit.anchor);
        CONTINUE;
      END IF;
      v_from  := (v_oge ->> 'from')::bigint;
      v_to    := (v_oge ->> 'to')::bigint;
      v_delta := (v_oge ->> 'delta')::bigint;
      IF NOT (0 <= v_from AND v_from < v_to AND v_to <= v_uzunluk AND 0 <= v_from + v_delta AND v_to + v_delta <= v_hedef) THEN
        v_hatalar := v_hatalar || format('%s: aralik sinir disi: %s (eski uzunluk %s, hedef uzunlugu %s)', v_kayit.anchor, v_oge, v_uzunluk, v_hedef);
      ELSIF v_kayit.hedef_status = 'etkin' THEN
        -- Bolme sondan yapilir (Capa semasi §6): tasinan aralik kalan metnin icinde baslayamaz.
        IF v_from < v_birim.uzunluk THEN
          v_hatalar := v_hatalar || format('%s: bolunen aralik kalan metnin icinde basliyor: %s (kalan uzunluk %s)', v_kayit.anchor, v_oge, v_birim.uzunluk);
        END IF;
      ELSIF NOT EXISTS (
              SELECT 1 FROM icerik.unit e JOIN icerik.unit h ON h.anchor = v_oge ->> 'anchor'
              WHERE e.anchor = v_kayit.anchor
                AND substr(e.metin, v_from::integer + 1, (v_to - v_from)::integer)
                  = substr(h.metin, (v_from + v_delta)::integer + 1, (v_to - v_from)::integer)) THEN
        -- Geri cekilen birimin metni durur: tasinan dilim hedefte from + delta konumunda aranir. Tutmamasi yanlis delta olabilir, hedefin sonradan
        -- duzeltilmesi de olabilir; bu yuzden uyarilir, satir yine yazilir.
        RAISE WARNING '%: tasinan dilim hedefteki dilimle tutmuyor (delta yanlis ya da hedef metni degismis olabilir): %', v_kayit.anchor, v_oge;
      END IF;
    END LOOP;

    -- Bolmede yeni araliklar eski metnin sonuna uzanir (kuyruk tasinir); ortada bir parca tasinip sonu yerinde kalamaz.
    IF v_kayit.hedef_status = 'etkin' AND EXISTS (
         SELECT 1 FROM jsonb_array_elements(v_kayit.hedef_yonler) o
         WHERE jsonb_typeof(o.value -> 'to') = 'number'
           AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(v_kayit.beklenen_yonler, '[]'::jsonb)) e WHERE e.value = o.value)
         HAVING max((o.value ->> 'to')::numeric) <> v_uzunluk) THEN
      v_hatalar := v_hatalar || format('%s: bolunen araliklar eski metnin sonuna uzanmiyor (eski uzunluk %s)', v_kayit.anchor, v_uzunluk);
    END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_kayit.hedef_yonler) o GROUP BY o.value ->> 'anchor' HAVING count(*) > 1) THEN
      v_hatalar := v_hatalar || format('%s: ayni hedef listede iki kez var', v_kayit.anchor);
    END IF;
    IF EXISTS (
      SELECT 1 FROM (
        SELECT (o.value ->> 'from')::numeric AS bas, lag((o.value ->> 'to')::numeric) OVER (ORDER BY (o.value ->> 'from')::numeric) AS onceki_son
        FROM jsonb_array_elements(v_kayit.hedef_yonler) o
        WHERE jsonb_typeof(o.value -> 'from') = 'number' AND jsonb_typeof(o.value -> 'to') = 'number') a
      WHERE a.bas < a.onceki_son) THEN
      v_hatalar := v_hatalar || format('%s: kaynak araliklari ortusuyor', v_kayit.anchor);
    END IF;
  END LOOP;

  IF cardinality(v_hatalar) > 0 THEN
    RAISE EXCEPTION E'hicbir satir yazilmadi, % hata:\n%', cardinality(v_hatalar), array_to_string(v_hatalar[1:50], E'\n');
  END IF;

  -- 5. Yazma: yalnız hedef değerde olmayan satırlar.
  UPDATE icerik.unit u
    SET status = s.hedef_status::icerik.unit_status, successors = s.hedef_yonler, updated_at = now()
    FROM pg_temp.yonlendirme_satir s
    WHERE s.anchor = u.anchor AND s.degisecek;
  GET DIAGNOSTICS v_yazilan = ROW_COUNT;
  SELECT count(*) INTO v_sayi FROM pg_temp.yonlendirme_satir WHERE degisecek;
  IF v_yazilan <> v_sayi THEN
    RAISE EXCEPTION 'beklenen % satir, yazilan %', v_sayi, v_yazilan;
  END IF;
END
$$;

SELECT jsonb_pretty(jsonb_build_object(
  'yon', (SELECT yon FROM pg_temp.yonlendirme_girdi),
  'zaman', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'satir_sayisi', count(*),
  'degisen', count(*) FILTER (WHERE s.degisecek),
  'zaten_hedefte', count(*) FILTER (WHERE NOT s.degisecek),
  'satirlar', jsonb_agg(jsonb_build_object(
    'anchor', s.anchor,
    'content_hash', u.content_hash::text,
    'degisti', s.degisecek,
    'onceki', jsonb_build_object('status', s.onceki_status, 'successors', s.onceki_yonler),
    'sonraki', jsonb_build_object('status', u.status::text, 'successors', u.successors)) ORDER BY s.anchor)))
FROM pg_temp.yonlendirme_satir s
JOIN icerik.unit u ON u.anchor = s.anchor;

COMMIT;
