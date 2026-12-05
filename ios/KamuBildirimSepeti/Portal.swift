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
struct AccountUser: Decodable {
    let email: String
    let fullName: String?
    let plan: String?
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

struct FeedResponse: Decodable {
    let items: [Announcement]
    let total: Int?
    let openTotal: Int?
    let upcomingTotal: Int?
    let closedTotal: Int?
    let limited: Bool?
    let limit: Int?
}

struct SavedResponse: Decodable {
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
struct SavedEntry: Decodable, Identifiable {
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

struct AnnouncementUpdate: Decodable, Identifiable {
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
    let kpssScoreType: String?
    let kpssScore: Double?
    let residenceCity: String?
    let watchPreferences: WatchPreferences?
}
struct ProfileInput: Encodable {
    let educationLevel: String?
    let kpssScoreType: String?
    let kpssScore: Double?
    let residenceCity: String?
    let watchPreferences: WatchPreferences

    enum CodingKeys: String, CodingKey {
        case educationLevel, kpssScoreType, kpssScore, residenceCity, watchPreferences
    }

    func encode(to encoder: Encoder) throws {
        var body = encoder.container(keyedBy: CodingKeys.self)
        try body.encode(educationLevel, forKey: .educationLevel)
        try body.encode(kpssScoreType, forKey: .kpssScoreType)
        try body.encode(kpssScore, forKey: .kpssScore)
        try body.encode(residenceCity, forKey: .residenceCity)
        try body.encode(watchPreferences, forKey: .watchPreferences)
    }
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
struct SourceCheckpointItem: Decodable, Identifiable {
    let source: String
    let lastCheckedAt: String
    let lastSuccessfulFetchAt: String?
    let lastSuccessfulIngestAt: String?
    let activeCount: Int
    let lastError: String?

    var id: String { source }
    var displayName: String {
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
    let liveSummary: LiveSummary?
}

struct Announcement: Decodable, Identifiable {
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

    private static func webURL(_ text: String) -> URL? {
        guard let url = URL(string: text.trimmingCharacters(in: .whitespacesAndNewlines)),
              let scheme = url.scheme?.lowercased(), ["https", "http"].contains(scheme), url.host != nil else { return nil }
        return url
    }

    private static func isProtectedSBB(_ url: URL) -> Bool {
        ["kamuilan.sbb.gov.tr", "www.kamuilan.sbb.gov.tr"].contains(url.host?.lowercased() ?? "") &&
        url.path.lowercased().hasPrefix("/ilandetay.aspx")
    }
}

struct VerifiedSource: Decodable { let source: String; let url: String }

struct QualificationEvidence: Decodable {
    let excerpt: String
    let page: Int?
    let url: URL?
}

struct Criteria: Decodable {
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
