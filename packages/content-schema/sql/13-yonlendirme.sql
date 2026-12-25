-- Geri çekilen (kullanim_disi) birimin çapa yönlendirmesi: yalnız metin paketleri (K-47 madde 3-6; İçerik paketleri §3.2).
-- Bir çapa ya unit ya unit_redirect tablosundadır; ikisinde birden bulunmaz (yayın kapısı ve öz denetim uygular).
CREATE TABLE unit_redirect (
  anchor     TEXT PRIMARY KEY,   -- geri çekilen birimin çapası; metni pakete girmez
  successors TEXT NOT NULL       -- JSON dizi: [{"anchor"}] ya da [{"anchor","from","to","delta"}]; hedef ofseti = kaynak ofseti + delta
) WITHOUT ROWID;
