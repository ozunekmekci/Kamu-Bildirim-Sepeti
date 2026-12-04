import Foundation

struct Portal {
    static let baseURL = URL(string: "https://kpssportal.ozunekmekci.workers.dev")!
    static let bindingNotice = "İlanı yayımlayan kamu kurumunun resmî metni bağlayıcıdır. Farklılık hâlinde resmî metin esas alınır."

    var session = URLSession.shared

    func read<Value: Decodable>(
        _ type: Value.Type, _ path: [String], query: [URLQueryItem] = []
    ) async throws -> Value {
        try await request(type, path, query: query)
    }

    func write<Value: Decodable, Body: Encodable>(
        _ type: Value.Type, _ path: [String], method: String = "POST", body: Body
    ) async throws -> Value {
        try await request(type, path, method: method, body: JSONEncoder().encode(body))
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

    static func message(for error: Error) -> String {
        if let error = error as? PortalError { return error.message }
        return "Bağlantı kurulamadı. İnternet bağlantınızı kontrol edip tekrar deneyin."
    }
}

struct PortalError: LocalizedError {
    let message: String
    var status: Int? = nil
    var errorDescription: String? { message }
}

struct PortalFailure: Decodable { let error: String }
struct EmptyBody: Encodable {}
struct AccountUser: Decodable { let email: String; let fullName: String? }
struct SessionResponse: Decodable { let user: AccountUser? }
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
struct FeedResponse: Decodable { let items: [Announcement] }
struct SavedResponse: Decodable { let items: [SavedEntry] }
struct SavedEntry: Decodable, Identifiable {
    let announcement: Announcement
    var id: String { announcement.id }
}

struct ProfileResponse: Decodable { let profile: CandidateProfile? }
struct CandidateProfile: Decodable {
    let educationLevel: String?
    let kpssScoreType: String?
    let kpssScore: Double?
    let residenceCity: String?
}
struct ProfileInput: Encodable {
    let educationLevel: String?
    let kpssScoreType: String?
    let kpssScore: Double?
    let residenceCity: String?

    enum CodingKeys: String, CodingKey { case educationLevel, kpssScoreType, kpssScore, residenceCity }

    func encode(to encoder: Encoder) throws {
        var body = encoder.container(keyedBy: CodingKeys.self)
        try body.encode(educationLevel, forKey: .educationLevel)
        try body.encode(kpssScoreType, forKey: .kpssScoreType)
        try body.encode(kpssScore, forKey: .kpssScore)
        try body.encode(residenceCity, forKey: .residenceCity)
    }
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
    let cancellationUrl: String?
    let verifiedSources: [VerifiedSource]?
    let criteria: Criteria?

    var statusLabel: String {
        if cancellationUrl != nil { return "İptal edildi" }
        if status == "yaklasan" { return "Yaklaşan" }
        return status == "acik" ? "Açık" : "Kapalı"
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
struct Criteria: Decodable { let summaryLines: [String]?; let requirementsReviewed: Bool? }
struct Position: Decodable, Identifiable {
    let id: String
    let title: String
    let city: String
    let quota: Int?
    let requirementsSummary: String
}
struct Match: Decodable {
    let eligible: Bool
    let matchedReasons: [String]
    let missingReasons: [String]
    let unknownReasons: [String]
}
struct DetailResponse: Decodable {
    let announcement: Announcement
    let positions: [Position]
    let saved: Bool
    let match: Match?
}
