import Foundation

struct Portal {
    static let baseURL = URL(string: "https://kpssportal.ozunekmekci.workers.dev")!
    static let bindingNotice = "İlanı yayımlayan kamu kurumunun resmî metni bağlayıcıdır. Farklılık hâlinde resmî metin esas alınır."

    var session = URLSession.shared

    func read<Value: Decodable>(
        _ type: Value.Type, _ path: [String], query: [URLQueryItem] = []
    ) async throws -> Value {
        do {
            return try await request(type, path, query: query)
        } catch let error as PortalError where (500...504).contains(error.status ?? 0) {
            try await Task.sleep(for: .milliseconds(400))
            return try await request(type, path, query: query)
        }
    }

    func write<Value: Decodable, Body: Encodable>(
        _ type: Value.Type, _ path: [String], method: String = "POST", body: Body
    ) async throws -> Value {
        try await request(type, path, method: method, body: JSONEncoder().encode(body))
    }

    func delete<Value: Decodable>(
        _ type: Value.Type, _ path: [String], query: [URLQueryItem] = []
    ) async throws -> Value {
        try await request(type, path, query: query, method: "DELETE")
    }

    private func request<Value: Decodable>(
        _ type: Value.Type, _ path: [String], query: [URLQueryItem] = [],
        method: String = "GET", body: Data? = nil
    ) async throws -> Value {
        let endpoint = path.reduce(Self.baseURL.appendingPathComponent("api")) { url, part in
            url.appending(component: part)
        }
        var components = URLComponents(url: endpoint, resolvingAgainstBaseURL: false)!
        if !query.isEmpty { components.queryItems = query }
        var request = URLRequest(url: components.url!, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("no-cache", forHTTPHeaderField: "Cache-Control")
        if let body {
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = body
        }

        let (data, response) = try await session.data(for: request)
        guard let response = response as? HTTPURLResponse else {
            throw PortalError(message: "Sunucudan geçerli yanıt alınamadı.")
        }
        if !(200..<300).contains(response.statusCode) {
            let failure = try? JSONDecoder().decode(PortalFailure.self, from: data)
            throw PortalError(message: failure?.error ?? "İşlem şu anda tamamlanamadı. Tekrar deneyin.", status: response.statusCode)
        }
        do {
            return try JSONDecoder().decode(type, from: data)
        } catch {
            throw PortalError(message: "Sunucu verisi okunamadı. Tekrar deneyin.")
        }
    }

    static func isCancelled(_ error: Error) -> Bool {
        error is CancellationError || (error as? URLError)?.code == .cancelled
    }

    static func message(for error: Error) -> String {
        if let error = error as? PortalError { return error.message }
        return "Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip tekrar deneyin."
    }

    static func parseISODate(_ raw: String?) -> Date? {
        guard let raw, !raw.isEmpty else { return nil }
        let fractional = ISO8601DateFormatter()
        fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let parsed = fractional.date(from: raw) { return parsed }
        let standard = ISO8601DateFormatter()
        standard.formatOptions = [.withInternetDateTime]
        return standard.date(from: raw)
    }

    static func formatIstanbulTimestamp(_ raw: String?, timeOnly: Bool = false) -> String? {
        guard let date = parseISODate(raw) else { return nil }
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "tr_TR")
        formatter.timeZone = TimeZone(identifier: "Europe/Istanbul") ?? .current
        formatter.dateFormat = timeOnly ? "HH:mm" : "dd.MM.yyyy HH:mm"
        return formatter.string(from: date)
    }
}

enum TurkishLocations {
    static let cities: [String] = [
        "ADANA", "ADIYAMAN", "AFYONKARAHİSAR", "AĞRI", "AKSARAY", "AMASYA", "ANKARA", "ANTALYA",
        "ARDAHAN", "ARTVİN", "AYDIN", "BALIKESİR", "BARTIN", "BATMAN", "BAYBURT", "BİLECİK",
        "BİNGÖL", "BİTLİS", "BOLU", "BURDUR", "BURSA", "ÇANAKKALE", "ÇANKIRI", "ÇORUM",
        "DENİZLİ", "DİYARBAKIR", "DÜZCE", "EDİRNE", "ELAZIĞ", "ERZİNCAN", "ERZURUM", "ESKİŞEHİR",
        "GAZİANTEP", "GİRESUN", "GÜMÜŞHANE", "HAKKARİ", "HATAY", "IĞDIR", "ISPARTA", "İSTANBUL",
        "İZMİR", "KAHRAMANMARAŞ", "KARABÜK", "KARAMAN", "KARS", "KASTAMONU", "KAYSERİ", "KIRIKKALE",
        "KIRKLARELİ", "KIRŞEHİR", "KİLİS", "KOCAELİ", "KONYA", "KÜTAHYA", "MALATYA", "MANİSA",
        "MARDİN", "MERSİN", "MUĞLA", "MUŞ", "NEVŞEHİR", "NİĞDE", "ORDU", "OSMANİYE",
        "RİZE", "SAKARYA", "SAMSUN", "SİİRT", "SİNOP", "SİVAS", "ŞANLIURFA", "ŞIRNAK",
        "TEKİRDAĞ", "TOKAT", "TRABZON", "TUNCELİ", "UŞAK", "VAN", "YALOVA", "YOZGAT", "ZONGULDAK"
    ]

    static let regions: [String] = [
        "Ege", "Marmara", "Akdeniz", "İç Anadolu", "Karadeniz", "Doğu Anadolu", "Güneydoğu Anadolu"
    ]
}

struct PortalError: LocalizedError {
    let message: String
    var status: Int? = nil
    var errorDescription: String? { message }
}

struct PortalFailure: Decodable { let error: String }
struct EmptyBody: Encodable {}

enum LocalCache {
    private static func fileURL(for key: String) -> URL? {
        guard let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else {
            return nil
        }
        let safeKey = key.replacingOccurrences(of: "/", with: "_")
        return dir.appendingPathComponent("kbs-\(safeKey).json")
    }

    static func load<Value: Decodable>(_ type: Value.Type, key: String) -> Value? {
        guard let url = fileURL(for: key),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }

    static func save<Value: Encodable>(_ value: Value, key: String) {
        guard let url = fileURL(for: key),
              let data = try? JSONEncoder().encode(value) else { return }
        try? data.write(to: url, options: .atomic)
    }

    static func remove(key: String) {
        guard let url = fileURL(for: key) else { return }
        try? FileManager.default.removeItem(at: url)
    }
}

struct DepartmentOption: Identifiable, Hashable {
    let id: String
    let name: String
    let educationLevel: String
}

enum TurkishDepartments {
    static let all: [DepartmentOption] = [
        DepartmentOption(id: "bilgisayar-muhendisligi", name: "Bilgisayar Mühendisliği", educationLevel: "lisans"),
        DepartmentOption(id: "yazilim-muhendisligi", name: "Yazılım Mühendisliği", educationLevel: "lisans"),
        DepartmentOption(id: "bilisim-sistemleri-muhendisligi", name: "Bilişim Sistemleri Mühendisliği", educationLevel: "lisans"),
        DepartmentOption(id: "elektrik-elektronik-muhendisligi", name: "Elektrik-Elektronik Mühendisliği", educationLevel: "lisans"),
        DepartmentOption(id: "elektronik-ve-haberlesme-muhendisligi", name: "Elektronik ve Haberleşme Mühendisliği", educationLevel: "lisans"),
        DepartmentOption(id: "endustri-muhendisligi", name: "Endüstri Mühendisliği", educationLevel: "lisans"),
        DepartmentOption(id: "makine-muhendisligi", name: "Makine Mühendisliği", educationLevel: "lisans"),
        DepartmentOption(id: "insaat-muhendisligi", name: "İnşaat Mühendisliği", educationLevel: "lisans"),
        DepartmentOption(id: "cevre-muhendisligi", name: "Çevre Mühendisliği", educationLevel: "lisans"),
        DepartmentOption(id: "harita-muhendisligi", name: "Harita Mühendisliği (Geomatik)", educationLevel: "lisans"),
        DepartmentOption(id: "kimya-muhendisligi", name: "Kimya Mühendisliği", educationLevel: "lisans"),
        DepartmentOption(id: "ziraat-muhendisligi", name: "Ziraat Mühendisliği", educationLevel: "lisans"),
        DepartmentOption(id: "jeoloji-muhendisligi", name: "Jeoloji Mühendisliği", educationLevel: "lisans"),
        DepartmentOption(id: "mimarlik", name: "Mimarlık", educationLevel: "lisans"),
        DepartmentOption(id: "sehir-ve-bolge-planlama", name: "Şehir ve Bölge Planlama", educationLevel: "lisans"),
        DepartmentOption(id: "hukuk", name: "Hukuk", educationLevel: "lisans"),
        DepartmentOption(id: "iktisat", name: "İktisat (Ekonomi)", educationLevel: "lisans"),
        DepartmentOption(id: "isletme", name: "İşletme", educationLevel: "lisans"),
        DepartmentOption(id: "maliye", name: "Maliye", educationLevel: "lisans"),
        DepartmentOption(id: "kamu-yonetimi", name: "Siyaset Bilimi ve Kamu Yönetimi", educationLevel: "lisans"),
        DepartmentOption(id: "uluslararasi-iliskiler", name: "Uluslararası İlişkiler", educationLevel: "lisans"),
        DepartmentOption(id: "calisma-ekonomisi", name: "Çalışma Ekonomisi ve Endüstri İlişkileri", educationLevel: "lisans"),
        DepartmentOption(id: "hemsirelik", name: "Hemşirelik", educationLevel: "lisans"),
        DepartmentOption(id: "ebelik", name: "Ebelik", educationLevel: "lisans"),
        DepartmentOption(id: "fizyoterapi-ve-rehabilitasyon", name: "Fizyoterapi ve Rehabilitasyon", educationLevel: "lisans"),
        DepartmentOption(id: "beslenme-ve-diyetetik", name: "Beslenme ve Diyetetik", educationLevel: "lisans"),
        DepartmentOption(id: "psikoloji", name: "Psikoloji", educationLevel: "lisans"),
        DepartmentOption(id: "sosyoloji", name: "Sosyoloji", educationLevel: "lisans"),
        DepartmentOption(id: "sosyal-hizmet", name: "Sosyal Hizmet", educationLevel: "lisans"),
        DepartmentOption(id: "istatistik", name: "İstatistik", educationLevel: "lisans"),
        DepartmentOption(id: "matematik", name: "Matematik", educationLevel: "lisans"),
        DepartmentOption(id: "kimya", name: "Kimya", educationLevel: "lisans"),
        DepartmentOption(id: "biyoloji", name: "Biyoloji", educationLevel: "lisans"),
        DepartmentOption(id: "bilgi-ve-belge-yonetimi", name: "Bilgi ve Belge Yönetimi (Arşiv / Kütüphane)", educationLevel: "lisans"),
        DepartmentOption(id: "veterinerlik", name: "Veteriner Hekimlik", educationLevel: "lisans"),
        DepartmentOption(id: "ilahiyat", name: "İlahiyat / İslami İlimler", educationLevel: "lisans"),
        DepartmentOption(id: "grafik-tasarimi", name: "Grafik Tasarımı", educationLevel: "lisans"),
        DepartmentOption(id: "turk-dili-ve-edebiyati", name: "Türk Dili ve Edebiyatı", educationLevel: "lisans"),
        DepartmentOption(id: "adalet-onlisans", name: "Adalet", educationLevel: "onlisans"),
        DepartmentOption(id: "bilgisayar-programciligi-onlisans", name: "Bilgisayar Programcılığı", educationLevel: "onlisans"),
        DepartmentOption(id: "bilgisayar-teknolojisi-onlisans", name: "Bilgisayar Teknolojisi ve Bilişim", educationLevel: "onlisans"),
        DepartmentOption(id: "buro-yonetimi-onlisans", name: "Büro Yönetimi ve Yönetici Asistanlığı", educationLevel: "onlisans"),
        DepartmentOption(id: "harita-ve-kadastro-onlisans", name: "Harita ve Kadastro", educationLevel: "onlisans"),
        DepartmentOption(id: "muhasebe-ve-vergi-onlisans", name: "Muhasebe ve Vergi Uygulamaları", educationLevel: "onlisans"),
        DepartmentOption(id: "isletme-yonetimi-onlisans", name: "İşletme Yönetimi", educationLevel: "onlisans"),
        DepartmentOption(id: "insaat-teknolojisi-onlisans", name: "İnşaat Teknolojisi", educationLevel: "onlisans"),
        DepartmentOption(id: "elektrik-onlisans", name: "Elektrik", educationLevel: "onlisans"),
        DepartmentOption(id: "elektronik-teknolojisi-onlisans", name: "Elektronik Teknolojisi", educationLevel: "onlisans"),
        DepartmentOption(id: "makine-onlisans", name: "Makine", educationLevel: "onlisans"),
        DepartmentOption(id: "tibbi-dokumantasyon-onlisans", name: "Tıbbi Dokümantasyon ve Sekreterlik", educationLevel: "onlisans"),
        DepartmentOption(id: "agiz-ve-dis-sagligi-onlisans", name: "Ağız ve Diş Sağlığı", educationLevel: "onlisans"),
        DepartmentOption(id: "tibbi-laboratuvar-onlisans", name: "Tıbbi Laboratuvar Teknikleri", educationLevel: "onlisans"),
        DepartmentOption(id: "tibbi-goruntuleme-onlisans", name: "Tıbbi Görüntüleme Teknikleri (Radyoloji)", educationLevel: "onlisans"),
        DepartmentOption(id: "ilk-ve-acil-yardim-onlisans", name: "İlk ve Acil Yardım (Paramedik)", educationLevel: "onlisans"),
        DepartmentOption(id: "anestezi-onlisans", name: "Anestezi Teknikerliği", educationLevel: "onlisans"),
        DepartmentOption(id: "lojistik-onlisans", name: "Lojistik", educationLevel: "onlisans"),
        DepartmentOption(id: "sosyal-guvenlik-onlisans", name: "Sosyal Güvenlik", educationLevel: "onlisans"),
        DepartmentOption(id: "ozel-guvenlik-onlisans", name: "Özel Güvenlik ve Koruma", educationLevel: "onlisans"),
        DepartmentOption(id: "bilisim-teknolojileri-ortaogretim", name: "Bilişim Teknolojileri Alanı (Meslek Lisesi)", educationLevel: "ortaogretim"),
        DepartmentOption(id: "elektrik-elektronik-ortaogretim", name: "Elektrik-Elektronik Teknolojisi (Meslek Lisesi)", educationLevel: "ortaogretim"),
        DepartmentOption(id: "insaat-teknolojisi-ortaogretim", name: "İnşaat Teknolojisi Alanı (Meslek Lisesi)", educationLevel: "ortaogretim"),
        DepartmentOption(id: "makine-teknolojisi-ortaogretim", name: "Makine Teknolojisi Alanı (Meslek Lisesi)", educationLevel: "ortaogretim"),
        DepartmentOption(id: "adalet-ortaogretim", name: "Adalet Alanı (Meslek Lisesi)", educationLevel: "ortaogretim"),
        DepartmentOption(id: "buro-yonetimi-ortaogretim", name: "Büro Yönetimi Alanı (Meslek Lisesi)", educationLevel: "ortaogretim"),
        DepartmentOption(id: "muhasebe-finansman-ortaogretim", name: "Muhasebe ve Finansman Alanı (Ticaret Lisesi)", educationLevel: "ortaogretim"),
        DepartmentOption(id: "hemsirelik-ortaogretim", name: "Hemşire Yardımcılığı / Ebelik (Sağlık Meslek Lisesi)", educationLevel: "ortaogretim"),
        DepartmentOption(id: "acil-tip-teknisyenligi-ortaogretim", name: "Acil Tıp Teknisyenliği (ATT - Sağlık Meslek Lisesi)", educationLevel: "ortaogretim"),
        DepartmentOption(id: "harita-tapu-kadastro-ortaogretim", name: "Harita-Tapu-Kadastro Alanı (Meslek Lisesi)", educationLevel: "ortaogretim"),
        DepartmentOption(id: "hasta-yasli-bakimi-ortaogretim", name: "Hasta ve Yaşlı Hizmetleri Alanı (Meslek Lisesi)", educationLevel: "ortaogretim")
    ]

    static func displayName(for id: String) -> String {
        all.first { $0.id == id }?.name ?? id
    }
}

struct AccountUser: Codable {
    let email: String
    let fullName: String?
    let plan: String?
    let emailVerifiedAt: String?
}
struct ForgotPasswordInput: Encodable { let email: String }
struct ForgotPasswordResponse: Decodable {
    let accepted: Bool
    let previewToken: String?
}
struct ResetPasswordInput: Encodable {
    let token: String
    let newPassword: String
}
struct ResetPasswordResponse: Decodable { let reset: Bool }
struct ResendVerificationResponse: Decodable {
    let sent: Bool
    let alreadyVerified: Bool
    let provider: String
    let previewToken: String?
}
struct VerifyEmailInput: Encodable { let token: String }
struct VerifyEmailResponse: Decodable {
    let verified: Bool
    let emailVerifiedAt: String?
}
struct Entitlements: Decodable {
    let plan: String
    let maxSaved: Int?
    let canUseProfileMatch: Bool?
    let canInstantAlert: Bool?
}
struct SessionResponse: Decodable {
    let user: AccountUser?
    let entitlements: Entitlements?
}
struct LoginInput: Encodable { let email: String; let password: String }
struct RegistrationInput: Encodable {
    let email: String
    let password: String
    let acceptedTerms: Bool
    let acceptedPrivacy: Bool
}
struct CredentialsResponse: Decodable { let user: AccountUser }
struct DeletionInput: Encodable { let confirm: String }
struct DeletionResponse: Decodable { let deleted: Bool }
struct LogoutResponse: Decodable { let ok: Bool }
struct SavedChange: Encodable { let announcementId: String }
struct SaveResponse: Decodable { let saved: SavedReceipt }
struct SavedReceipt: Decodable { let announcementId: String }
struct RemoveResponse: Decodable { let removed: Bool }

struct RevisionResponse: Decodable {
    let revision: String
}

struct FeedFreshness: Codable {
    let lastCheckedAt: String?
}

struct FeedResponse: Codable {
    let revision: String?
    let items: [Announcement]
    let total: Int?
    let openTotal: Int?
    let upcomingTotal: Int?
    let closedTotal: Int?
    let limited: Bool?
    let limit: Int?
    let freshness: FeedFreshness?
}

struct SavedResponse: Codable {
    var items: [SavedEntry]
    let savedIds: [String]?
    let limit: Int?
    let plan: String?

    func groupedByDeadline(on date: Date = .now) -> (endingSoon: [SavedEntry], remaining: [SavedEntry]) {
        var dated: [(entry: SavedEntry, deadline: Date)] = []
        var undated: [SavedEntry] = []
        for entry in items {
            if let deadline = entry.announcement.upcomingDeadline(on: date) {
                dated.append((entry, deadline))
            } else {
                undated.append(entry)
            }
        }

        let calendar = Announcement.applicationCalendar
        let today = calendar.startOfDay(for: date)
        let soon = calendar.date(byAdding: .day, value: 7, to: today) ?? today
        let sorted = dated.sorted { $0.deadline < $1.deadline }
        let endingSoon = sorted.prefix { $0.deadline <= soon }
        return (endingSoon.map(\.entry), sorted.dropFirst(endingSoon.count).map(\.entry) + undated)
    }
}
struct SavedEntry: Codable, Identifiable {
    let announcement: Announcement
    var applicationProgress: ApplicationProgress?
    var checklist: [String]?
    let updates: [AnnouncementUpdate]?
    var id: String { announcement.id }
}

struct ChecklistChange: Encodable {
    let announcementId: String
    let checklistItem: String
    let checked: Bool
}

struct ChecklistReceipt: Decodable {
    let checklistItem: String
    let checked: Bool
}

struct AnnouncementUpdate: Codable, Identifiable {
    let id: Int
    let kind: String
    let previousValue: String?
    let currentValue: String?
    let officialUrl: String

    var title: String {
        switch kind {
        case "deadline": "Son başvuru tarihi değişti"
        case "requirements": "Başvuru şartları değişti"
        case "correction": "Resmî düzeltme yayımlandı"
        case "cancellation": "İlan iptal edildi"
        default: "Başvuruyla ilgili yeni duyuru"
        }
    }

    var text: String? {
        if kind == "deadline", let previousValue, let currentValue {
            let before = previousValue.split(separator: "-").reversed().joined(separator: ".")
            let after = currentValue.split(separator: "-").reversed().joined(separator: ".")
            return "\(before) → \(after)"
        }
        if kind == "requirements" {
            if previousValue != currentValue {
                return "Asgari KPSS puanı \(previousValue ?? "belirtilmemiş") → \(currentValue ?? "belirtilmemiş")"
            }
            return "Güncel şartları resmî metinden kontrol edin."
        }
        return currentValue
    }

    var url: URL? {
        guard let url = URL(string: officialUrl), url.scheme == "https" else { return nil }
        if url.host?.hasSuffix("kamuilan.sbb.gov.tr") == true && url.path.lowercased().contains("ilandetay.aspx") {
            return URL(string: "https://kamuilan.sbb.gov.tr/")
        }
        return url
    }
}

enum ApplicationProgress: String, CaseIterable, Codable {
    case saved
    case preparing
    case applied

    var label: String {
        switch self {
        case .saved: "Kayıtlı"
        case .preparing: "Hazırlanıyorum"
        case .applied: "Başvurdum"
        }
    }
}

struct ApplicationProgressUpdate: Encodable {
    let announcementId: String
    let applicationProgress: ApplicationProgress
}

struct ApplicationProgressReceipt: Decodable {
    let applicationProgress: ApplicationProgress
}

struct WatchPreferences: Codable, Equatable {
    var titles: [String]
    var cities: [String]
    var regions: [String]
    var institutions: [String]

    static let empty = WatchPreferences(titles: [], cities: [], regions: [], institutions: [])

    init(titles: [String], cities: [String], regions: [String], institutions: [String]) {
        self.titles = titles
        self.cities = cities
        self.regions = regions
        self.institutions = institutions
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        titles = try c.decodeIfPresent([String].self, forKey: .titles) ?? []
        cities = try c.decodeIfPresent([String].self, forKey: .cities) ?? []
        regions = try c.decodeIfPresent([String].self, forKey: .regions) ?? []
        institutions = try c.decodeIfPresent([String].self, forKey: .institutions) ?? []
    }
}

struct NamedCandidate: Decodable, Identifiable {
    let slot: Int
    let name: String
    let alertsEnabled: Bool
    let profile: CandidateProfile
    var id: Int { slot }
}
struct NamedCandidatesResponse: Decodable {
    let profiles: [NamedCandidate]
    let canAddProfiles: Bool
}
struct NamedCandidateInput: Encodable {
    let slot: Int
    let name: String
    let alertsEnabled: Bool
    let profile: ProfileInput
}
struct NamedCandidateReceipt: Decodable { let candidate: NamedCandidate }

struct ProfileResponse: Decodable { let profile: CandidateProfile? }
struct CandidateProfile: Decodable {
    let educationLevel: String?
    let departmentId: String?
    let kpssScoreType: String?
    let kpssScore: Double?
    let residenceCity: String?
    let militaryStatus: String?
    let driverLicenses: [String]?
    let certificates: [String]?
    let qualificationCodes: [String]?
    let watchPreferences: WatchPreferences?
}
struct ProfileInput: Encodable {
    let educationLevel: String?
    let departmentId: String?
    let kpssScoreType: String?
    let kpssScore: Double?
    let residenceCity: String?
    let militaryStatus: String?
    let driverLicenses: [String]
    let certificates: [String]
    let qualificationCodes: [String]
    let watchPreferences: WatchPreferences

    enum CodingKeys: String, CodingKey {
        case educationLevel
        case departmentId
        case kpssScoreType
        case kpssScore
        case residenceCity
        case militaryStatus
        case driverLicenses
        case certificates
        case qualificationCodes
        case watchPreferences
    }

    func encode(to encoder: Encoder) throws {
        var body = encoder.container(keyedBy: CodingKeys.self)
        try body.encode(educationLevel, forKey: .educationLevel)
        try body.encode(departmentId, forKey: .departmentId)
        try body.encode(kpssScoreType, forKey: .kpssScoreType)
        try body.encode(kpssScore, forKey: .kpssScore)
        try body.encode(residenceCity, forKey: .residenceCity)
        try body.encode(militaryStatus, forKey: .militaryStatus)
        try body.encode(driverLicenses, forKey: .driverLicenses)
        try body.encode(certificates, forKey: .certificates)
        try body.encode(qualificationCodes, forKey: .qualificationCodes)
        try body.encode(watchPreferences, forKey: .watchPreferences)
    }
}

struct SavedSearchFilters: Codable, Equatable {
    var q: String?
    var city: String?
    var category: String?
    var source: String?
    var status: String?
    var employmentType: String?
    var examType: String?
    var noticeType: String?
    var educationLevel: String?
    var kpssScoreType: String?
    var maxKpssScore: String?
    var driverLicense: String?
    var department: String?

    var summaryText: String {
        let eduLabel: String? = {
            switch educationLevel {
            case "lisans": return "Lisans"
            case "onlisans": return "Ön lisans"
            case "ortaogretim": return "Ortaöğretim"
            default: return educationLevel
            }
        }()
        let parts = [
            q,
            city,
            source.map { SourceCheckpointItem.label(for: $0) },
            employmentType,
            examType == "kpss_only" ? "Mülakatsız" : examType,
            eduLabel,
            kpssScoreType,
            driverLicense.map { "\($0) ehliyet" },
            status
        ].compactMap { value -> String? in
            guard let value, !value.isEmpty else { return nil }
            return value
        }
        return parts.joined(separator: " · ")
    }
}

struct SavedSearch: Decodable, Identifiable {
    let id: String
    let name: String
    let filters: SavedSearchFilters
    let notifyPush: Bool
    let notifyEmail: Bool
    let createdAt: String
}

struct SavedSearchesResponse: Decodable {
    let searches: [SavedSearch]
}

struct SavedSearchInput: Encodable {
    let name: String
    let filters: SavedSearchFilters
    let notifyPush: Bool
    let notifyEmail: Bool
}

struct SavedSearchCreateResponse: Decodable {
    let search: SavedSearch
}

struct SavedSearchDeleteResponse: Decodable {
    let deleted: Bool
}

struct NotificationPreferences: Decodable {
    var emailEnabled: Bool
    var instantNewAnnouncements: Bool
    var deadlineRemindersEnabled: Bool
    var reminderDaysBefore: Int
    var onlyMatchingProfile: Bool
}
struct NotificationPrefsResponse: Decodable {
    let preferences: NotificationPreferences
    let entitlements: Entitlements?
}
struct NotificationPrefsInput: Encodable {
    let emailEnabled: Bool
    let instantNewAnnouncements: Bool
    let deadlineRemindersEnabled: Bool
    let reminderDaysBefore: Int
    let onlyMatchingProfile: Bool
}

struct MatchedEntry: Decodable, Identifiable {
    let announcement: Announcement
    let evaluation: Match
    var id: String { announcement.id }
}
struct MatchedResponse: Decodable {
    let locked: Bool
    let items: [MatchedEntry]
    let totalMatches: Int
    let evaluatedCount: Int
    let profileConfigured: Bool
    let plan: String
}

struct LiveSummary: Decodable {
    let openCount: Int
    let totalCount: Int
}
struct SourceHealthItem: Decodable, Identifiable {
    let source: String
    let limitMinutes: Int
    let mode: String
    let retryAt: String?
    let ageMinutes: Int?
    let status: String

    var id: String { source }
    var isCurrent: Bool { status == "current" }
    var statusLabel: String {
        switch mode {
        case "rate_limited": return "Hız sınırı"
        case "rss": return "RSS yedeği"
        default:
            switch status {
            case "current": return "Sağlıklı"
            case "stale": return "Gecikmeli"
            case "error": return "Uyarı"
            default: return "Doğrulanmadı"
            }
        }
    }
}
struct SourceCheckpointItem: Decodable, Identifiable {
    let source: String
    let lastCheckedAt: String
    let lastSuccessfulFetchAt: String?
    let lastSuccessfulIngestAt: String?
    let lastSuccessfulRunner: String?
    let lastTransferMs: Int?
    let lastFullFetchGapMs: Int?
    let activeCount: Int
    let latestScannedCount: Int?
    let openPrimaryCount: Int?
    let lastError: String?

    var id: String { source }
    var displayName: String { Self.label(for: source) }

    static func label(for source: String) -> String {
        switch source {
        case "kariyer_kapisi": "Kariyer Kapısı"
        case "sbb": "SBB Kamu İlan"
        case "iskur": "İŞKUR"
        case "resmi_gazete": "Resmî Gazete"
        case "ilan_gov": "İlan.gov.tr"
        case "yerel_yonetimler": "Yerel Yönetimler Genel Müdürlüğü"
        default: source
        }
    }
}
struct SyncStatusResponse: Decodable {
    let checkpoints: [SourceCheckpointItem]
    let sourceHealth: [SourceHealthItem]?
    let coverageStatus: String?
    let liveSummary: LiveSummary?
}

struct Announcement: Codable, Identifiable {
    let id: String
    let title: String
    let institution: String
    let source: String
    let sourceName: String
    let sourceUrl: String
    let city: String
    let status: String
    let publishedAt: String
    let deadlineAt: String
    let summary: String
    let quota: Int?
    let employmentType: String?
    let examType: String?
    let noticeType: String?
    let positionsCount: Int?
    let cancellationUrl: String?
    let verifiedSources: [VerifiedSource]?
    let sourceListedOn: String?
    let firstIngestedAt: String?
    let criteria: Criteria?

    private static let trTimeZone = TimeZone(identifier: "Europe/Istanbul") ?? .current
    private static let trLocale = Locale(identifier: "tr_TR")

    static let applicationCalendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = trTimeZone
        return calendar
    }()

    private static let isoDayFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = trTimeZone
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()

    private static let fullDateFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = trLocale
        formatter.timeZone = trTimeZone
        formatter.dateFormat = "d MMM yyyy"
        return formatter
    }()

    private static let shortDateFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = trLocale
        formatter.timeZone = trTimeZone
        formatter.dateFormat = "d MMM"
        return formatter
    }()

    var deadlineDay: Date? { Self.parseDay(deadlineAt) }

    private static func parseDay(_ raw: String) -> Date? {
        let prefix = String(raw.trimmingCharacters(in: .whitespacesAndNewlines).prefix(10))
        guard prefix.count == 10, let date = isoDayFormatter.date(from: prefix),
              isoDayFormatter.string(from: date) == prefix else { return nil }
        return date
    }

    func upcomingDeadline(on date: Date = .now) -> Date? {
        guard status == "acik" || status == "yaklasan", cancellationUrl == nil,
              noticeType != "iptal", noticeType != "sonuc",
              let deadline = Self.parseDay(deadlineAt),
              deadline >= Self.applicationCalendar.startOfDay(for: date) else { return nil }
        return deadline
    }

    var formattedPublished: String {
        if publishedAt.isEmpty { return "Resmî ilana bakın" }
        guard let date = Self.parseDay(publishedAt) else { return publishedAt }
        return Self.fullDateFormatter.string(from: date)
    }

    var formattedDeadline: String {
        if deadlineAt.isEmpty { return "Doğrulanmadı" }
        guard let date = Self.parseDay(deadlineAt) else { return deadlineAt }
        return Self.fullDateFormatter.string(from: date)
    }

    var shortDeadline: String {
        guard let date = Self.parseDay(deadlineAt) else { return deadlineAt }
        let cal = Self.applicationCalendar
        let currentYear = cal.component(.year, from: Date())
        let targetYear = cal.component(.year, from: date)
        return targetYear == currentYear
            ? Self.shortDateFormatter.string(from: date)
            : Self.fullDateFormatter.string(from: date)
    }

    var daysRemaining: Int? {
        let now = Date()
        guard status == "acik", let deadline = upcomingDeadline(on: now) else { return nil }
        let cal = Self.applicationCalendar
        return cal.dateComponents([.day], from: cal.startOfDay(for: now), to: deadline).day
    }

    var deadlineBadge: (text: String, urgent: Bool)? {
        if cancellationUrl != nil { return ("İptal", true) }
        if noticeType == "iptal" { return ("İptal duyurusu", true) }
        if deadlineAt.isEmpty { return ("Son tarih doğrulanmadı", false) }
        if status == "yaklasan" { return ("Yaklaşan", false) }
        if status == "kapali" { return ("Kapalı", false) }
        if let days = daysRemaining {
            if days <= 0 { return ("Bugün son", true) }
            if days == 1 { return ("Yarın son", true) }
            if days <= 3 { return ("\(days) gün", true) }
            if days <= 7 { return ("\(days) gün", false) }
        }
        let short = shortDeadline.trimmingCharacters(in: .whitespacesAndNewlines)
        return short.isEmpty ? nil : (short, false)
    }

    var statusLabel: String {
        if cancellationUrl != nil { return "İptal edildi" }
        if noticeType == "iptal" { return "İptal duyurusu" }
        if deadlineAt.isEmpty { return "Son tarih doğrulanmadı" }
        if status == "yaklasan" { return "Yaklaşan" }
        return status == "acik" ? "Açık" : "Kapalı"
    }

    var employmentLabel: String? {
        switch employmentType {
        case "memur_a": "Memur A"
        case "memur_b": "Memur B"
        case "sozlesmeli_4b": "Sözleşmeli 4/B"
        case "akademik": "Akademik"
        case "isci": "Kamu İşçi"
        case "askeri_guvenlik": "Askerî & Kolluk"
        default: nil
        }
    }

    var examLabel: String? {
        switch examType {
        case "kpss_only": "Mülakatsız (KPSS)"
        case "oral_exam": "Sözlü sınav"
        case "written_and_oral": "Yazılı + Sözlü"
        case "practice_exam": "Uygulamalı sınav"
        default: nil
        }
    }

    var isInterviewFree: Bool { examType == "kpss_only" }
    var isCorrection: Bool { noticeType == "duzeltme" }
    var newestSortKey: String {
        if let firstIngestedAt, !firstIngestedAt.isEmpty { return firstIngestedAt }
        return publishedAt
    }
    var verifiedSourceCount: Int { max(verifiedSources?.count ?? 0, 1) }

    var kpssScoreBadge: String? {
        guard let min = criteria?.minKpssScore, min > 0 else { return nil }
        let formatted = min.truncatingRemainder(dividingBy: 1) == 0
            ? String(Int(min))
            : min.formatted(.number.precision(.fractionLength(0...2)))
        if let firstType = criteria?.kpssScoreTypes?.first, !firstType.isEmpty {
            return "\(firstType) \(formatted)+"
        }
        return "KPSS \(formatted)+"
    }

    var shareURL: URL {
        Portal.baseURL.appendingPathComponent("ilan").appendingPathComponent(id)
    }

    var isSbbPortalFallback: Bool {
        guard cancellationUrl == nil, source == "sbb", let url = Self.webURL(sourceUrl), Self.isProtectedSBB(url) else {
            return false
        }
        let hasAlternative = verifiedSources?.filter { $0.source != "sbb" }
            .compactMap { Self.webURL($0.url) }
            .contains { !Self.isProtectedSBB($0) } ?? false
        return !hasAlternative
    }

    var officialLink: (label: String, url: URL)? {
        if let cancellationUrl, let url = Self.webURL(cancellationUrl) {
            return ("Resmî iptal duyurusunu aç", url)
        }
        guard let url = Self.webURL(sourceUrl) else { return nil }
        if source == "sbb" && Self.isProtectedSBB(url) {
            if let alternative = verifiedSources?.filter({ $0.source != "sbb" })
                .compactMap({ Self.webURL($0.url) }).first(where: { !Self.isProtectedSBB($0) }) {
                return ("Resmî ilan metnini aç", alternative)
            }
            return ("SBB Kamu İlan portalında aç", URL(string: "https://kamuilan.sbb.gov.tr/")!)
        }
        return ("Resmî ilan metnini aç", url)
    }

    static func resolvedOfficialURL(source: String, raw: String) -> URL? {
        guard let url = webURL(raw) else { return nil }
        if source == "sbb" && isProtectedSBB(url) {
            return URL(string: "https://kamuilan.sbb.gov.tr/")
        }
        return url
    }

    static func webURL(_ text: String) -> URL? {
        guard let url = URL(string: text.trimmingCharacters(in: .whitespacesAndNewlines)),
              let scheme = url.scheme?.lowercased(), ["https", "http"].contains(scheme), url.host != nil else { return nil }
        return url
    }

    static func isProtectedSBB(_ url: URL) -> Bool {
        ["kamuilan.sbb.gov.tr", "www.kamuilan.sbb.gov.tr"].contains(url.host?.lowercased() ?? "") &&
        url.path.lowercased().hasPrefix("/ilandetay.aspx")
    }
}

struct VerifiedSource: Codable, Identifiable {
    let source: String
    let sourceName: String?
    let url: String

    var id: String { "\(source):\(url)" }
    var displayName: String {
        if let sourceName, !sourceName.isEmpty { return sourceName }
        return SourceCheckpointItem.label(for: source)
    }
    var safeURL: URL? {
        Announcement.resolvedOfficialURL(source: source, raw: url)
    }
}

struct QualificationEvidence: Codable {
    let excerpt: String
    let page: Int?
    let url: URL?
}

struct Criteria: Codable {
    let evidence: [QualificationEvidence]?
    let summaryLines: [String]?
    let requirementsReviewed: Bool?
    let minKpssScore: Double?
    let kpssScoreTypes: [String]?
    let educationLevels: [String]?
    let driverLicenses: [String]?
    let departments: [String]?
    let maxAge: Int?

    var educationLabels: [String] {
        (educationLevels ?? []).map { level in
            switch level {
            case "lisans": "Lisans"
            case "onlisans": "Ön lisans"
            case "ortaogretim": "Ortaöğretim"
            default: level
            }
        }
    }
}

struct Position: Decodable, Identifiable {
    let id: String
    let title: String
    let city: String
    let quota: Int?
    let requirementsSummary: String
    let criteria: Criteria?
}

struct Match: Decodable {
    let eligible: Bool
    let matchScore: Int?
    let matchedReasons: [String]
    let missingReasons: [String]
    let unknownReasons: [String]
    let matchedPositions: [PositionMatch]?
}

struct PositionMatch: Decodable {
    let id: String
    let matchedReasons: [String]?
    let eligible: Bool
    let missingReasons: [String]
    let unknownReasons: [String]?
}

struct DetailResponse: Decodable {
    let updates: [AnnouncementUpdate]?
    let candidateName: String?
    let announcement: Announcement
    let positions: [Position]
    let saved: Bool
    let match: Match?
}
