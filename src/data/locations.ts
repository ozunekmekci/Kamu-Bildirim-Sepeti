export const TURKISH_CITIES = [
  'ADANA', 'ADIYAMAN', 'AFYONKARAHİSAR', 'AĞRI', 'AKSARAY', 'AMASYA', 'ANKARA', 'ANTALYA',
  'ARDAHAN', 'ARTVİN', 'AYDIN', 'BALIKESİR', 'BARTIN', 'BATMAN', 'BAYBURT', 'BİLECİK',
  'BİNGÖL', 'BİTLİS', 'BOLU', 'BURDUR', 'BURSA', 'ÇANAKKALE', 'ÇANKIRI', 'ÇORUM',
  'DENİZLİ', 'DİYARBAKIR', 'DÜZCE', 'EDİRNE', 'ELAZIĞ', 'ERZİNCAN', 'ERZURUM', 'ESKİŞEHİR',
  'GAZİANTEP', 'GİRESUN', 'GÜMÜŞHANE', 'HAKKARİ', 'HATAY', 'IĞDIR', 'ISPARTA', 'İSTANBUL',
  'İZMİR', 'KAHRAMANMARAŞ', 'KARABÜK', 'KARAMAN', 'KARS', 'KASTAMONU', 'KAYSERİ', 'KIRIKKALE',
  'KIRKLARELİ', 'KIRŞEHİR', 'KİLİS', 'KOCAELİ', 'KONYA', 'KÜTAHYA', 'MALATYA', 'MANİSA',
  'MARDİN', 'MERSİN', 'MUĞLA', 'MUŞ', 'NEVŞEHİR', 'NİĞDE', 'ORDU', 'OSMANİYE',
  'RİZE', 'SAKARYA', 'SAMSUN', 'SİİRT', 'SİNOP', 'SİVAS', 'ŞANLIURFA', 'ŞIRNAK',
  'TEKİRDAĞ', 'TOKAT', 'TRABZON', 'TUNCELİ', 'UŞAK', 'VAN', 'YALOVA', 'YOZGAT', 'ZONGULDAK',
];

export const WATCH_REGIONS = {
  Ege: ['AFYONKARAHİSAR', 'AYDIN', 'DENİZLİ', 'İZMİR', 'KÜTAHYA', 'MANİSA', 'MUĞLA', 'UŞAK'],
  Marmara: ['BALIKESİR', 'BİLECİK', 'BURSA', 'ÇANAKKALE', 'EDİRNE', 'İSTANBUL', 'KIRKLARELİ', 'KOCAELİ', 'SAKARYA', 'TEKİRDAĞ', 'YALOVA'],
  Akdeniz: ['ADANA', 'ANTALYA', 'BURDUR', 'HATAY', 'ISPARTA', 'KAHRAMANMARAŞ', 'MERSİN', 'OSMANİYE'],
  'İç Anadolu': ['AKSARAY', 'ANKARA', 'ÇANKIRI', 'ESKİŞEHİR', 'KARAMAN', 'KAYSERİ', 'KIRIKKALE', 'KIRŞEHİR', 'KONYA', 'NEVŞEHİR', 'NİĞDE', 'SİVAS', 'YOZGAT'],
  Karadeniz: ['AMASYA', 'ARTVİN', 'BARTIN', 'BAYBURT', 'BOLU', 'ÇORUM', 'DÜZCE', 'GİRESUN', 'GÜMÜŞHANE', 'KARABÜK', 'KASTAMONU', 'ORDU', 'RİZE', 'SAMSUN', 'SİNOP', 'TOKAT', 'TRABZON', 'ZONGULDAK'],
  'Doğu Anadolu': ['AĞRI', 'ARDAHAN', 'BİNGÖL', 'BİTLİS', 'ELAZIĞ', 'ERZİNCAN', 'ERZURUM', 'HAKKARİ', 'IĞDIR', 'KARS', 'MALATYA', 'MUŞ', 'TUNCELİ', 'VAN'],
  'Güneydoğu Anadolu': ['ADIYAMAN', 'BATMAN', 'DİYARBAKIR', 'GAZİANTEP', 'KİLİS', 'MARDİN', 'SİİRT', 'ŞANLIURFA', 'ŞIRNAK'],
};

export type WatchRegion = keyof typeof WATCH_REGIONS;

export interface WatchPreferences {
  titles: string[];
  cities: string[];
  regions: WatchRegion[];
  institutions: string[];
}

export const EMPTY_WATCH_PREFERENCES: WatchPreferences = {
  titles: [],
  cities: [],
  regions: [],
  institutions: [],
};
