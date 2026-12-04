import SwiftUI

private enum FeedFilter: String, CaseIterable {
    case open = "acik", upcoming = "yaklasan", closed = "kapali", all = "hepsi"
    var title: String {
        switch self {
        case .open: "Açık"
        case .upcoming: "Yaklaşan"
        case .closed: "Kapalı"
        case .all: "Tümü"
        }
    }
}

struct FeedView: View {
    @EnvironmentObject private var account: AccountStore
    @State private var filter: FeedFilter = .open
    @State private var source = "hepsi"
    @State private var search = ""
    @State private var announcements: [Announcement]?
    @State private var failure: String?

    private let sources = [("hepsi", "Tüm kaynaklar"), ("kariyer_kapisi", "Kariyer Kapısı"),
                           ("sbb", "SBB Kamu İlan"), ("iskur", "İŞKUR"), ("resmi_gazete", "Resmî Gazete")]

    var body: some View {
        Group {
            if let failure {
                LoadingFailure(message: failure) { Task { await load() } }
            } else if let announcements {
                if announcements.isEmpty {
                    ContentUnavailableView("İlan bulunamadı", systemImage: "magnifyingglass",
                                           description: Text("Aramayı veya seçili filtreleri değiştirin."))
                } else {
                    List {
                        ForEach(announcements) { announcement in
                            NavigationLink {
                                AnnouncementDetail(id: announcement.id)
                            } label: { AnnouncementRow(announcement: announcement) }
                        }
                    }
                    .listStyle(.plain)
                    .refreshable { await load() }
                }
            } else {
                ProgressView("İlanlar yükleniyor")
            }
        }
        .navigationTitle("İlanlar")
        .searchable(text: $search, prompt: "Kurum, unvan veya şehir")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Picker("Başvuru durumu", selection: $filter) {
                        ForEach(FeedFilter.allCases, id: \.self) { Text($0.title).tag($0) }
                    }
                    Picker("Kaynak", selection: $source) {
                        ForEach(sources.indices, id: \.self) { index in Text(sources[index].1).tag(sources[index].0) }
                    }
                } label: { Label("Filtreler", systemImage: "line.3.horizontal.decrease.circle") }
            }
        }
        .safeAreaInset(edge: .top, spacing: 0) {
            Text("\(filter.title) · \(sources.first { $0.0 == source }?.1 ?? "Tüm kaynaklar")")
                .font(.footnote).foregroundStyle(.secondary)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal).padding(.vertical, 8)
                .background(.background)
        }
        .task(id: [filter.rawValue, source, search, account.user?.email ?? ""]) {
            if !search.isEmpty {
                try? await Task.sleep(for: .milliseconds(300))
            }
            if !Task.isCancelled { await load() }
        }
    }

    private func load() async {
        failure = nil
        do {
            let response = try await account.portal.read(FeedResponse.self, ["announcements"], query: [
                URLQueryItem(name: "status", value: filter.rawValue),
                URLQueryItem(name: "source", value: source),
                URLQueryItem(name: "q", value: search.trimmingCharacters(in: .whitespacesAndNewlines))
            ])
            try Task.checkCancellation()
            announcements = response.items
        } catch {
            if !Task.isCancelled { failure = Portal.message(for: error) }
        }
    }
}

struct AnnouncementRow: View {
    let announcement: Announcement

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(announcement.institution).font(.caption).foregroundStyle(.secondary)
            Text(announcement.title).font(.headline)
            Text("\(announcement.city) · \(announcement.statusLabel) · \(announcement.sourceName)")
                .font(.subheadline).foregroundStyle(.secondary)
        }
        .padding(.vertical, 7)
        .accessibilityElement(children: .combine)
    }
}

struct AnnouncementDetail: View {
    @EnvironmentObject private var account: AccountStore
    let id: String
    @State private var detail: DetailResponse?
    @State private var saved = false
    @State private var saving = false
    @State private var loadError: String?
    @State private var saveError: String?

    var body: some View {
        Group {
            if let detail {
                let item = detail.announcement
                List {
                    Section {
                        AnnouncementRow(announcement: item)
                        LabeledContent("Başvuru başlangıcı", value: item.publishedAt).monospacedDigit()
                        LabeledContent("Son başvuru", value: item.deadlineAt).monospacedDigit()
                        if let quota = item.quota { LabeledContent("Kontenjan", value: quota.formatted()).monospacedDigit() }
                    }
                    Section("İlan özeti") {
                        Text(item.summary)
                        if item.criteria?.requirementsReviewed == false {
                            Label("Bazı şartlar inceleme bekliyor", systemImage: "doc.text.magnifyingglass")
                                .foregroundStyle(.secondary)
                        }
                        ForEach(Array((item.criteria?.summaryLines ?? []).enumerated()), id: \.offset) { entry in
                            Text(entry.element).font(.subheadline)
                        }
                    }
                    if let match = detail.match {
                        Section("Profil eşleşmesi") {
                            Text(match.eligible ? "Profilinize uygun görünüyor" : "Karşılanmayan veya doğrulanamayan şartlar var")
                                .font(.headline)
                            ForEach(Array((match.matchedReasons + match.missingReasons + match.unknownReasons).enumerated()), id: \.offset) { entry in
                                Text(entry.element).font(.subheadline)
                            }
                        }
                    }
                    if !detail.positions.isEmpty {
                        Section("Kadrolar") {
                            ForEach(detail.positions) { position in
                                VStack(alignment: .leading, spacing: 5) {
                                    Text(position.title).font(.headline)
                                    Text(position.city).foregroundStyle(.secondary)
                                    if let quota = position.quota { Text("Kontenjan \(quota)").monospacedDigit() }
                                    if !position.requirementsSummary.isEmpty { Text(position.requirementsSummary).font(.subheadline) }
                                }
                            }
                        }
                    }
                    Section("Resmî kaynak") {
                        Text(Portal.bindingNotice).font(.subheadline).foregroundStyle(.secondary)
                        if let link = item.officialLink { Link(link.label, destination: link.url) }
                    }
                }
            } else if let loadError {
                LoadingFailure(message: loadError) { Task { await load() } }
            } else {
                ProgressView("İlan yükleniyor")
            }
        }
        .navigationTitle("İlan detayı")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if account.user != nil && detail != nil {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        Task { await toggleSaved() }
                    } label: {
                        Label(saved ? "Kayıttan çıkar" : "İlanı kaydet", systemImage: saved ? "bookmark.fill" : "bookmark")
                    }
                    .disabled(saving)
                }
            }
        }
        .task(id: account.user?.email) { await load() }
        .alert("Kayıtlı ilanlar", isPresented: Binding(get: { saveError != nil }, set: { if !$0 { saveError = nil } })) {
            Button("Tamam", role: .cancel) { saveError = nil }
        } message: { Text(saveError ?? "") }
    }

    private func load() async {
        loadError = nil
        do {
            let result = try await account.portal.read(DetailResponse.self, ["announcements", id])
            try Task.checkCancellation()
            detail = result
            saved = result.saved
        } catch { if !Task.isCancelled { loadError = Portal.message(for: error) } }
    }

    private func toggleSaved() async {
        guard !saving else { return }
        saving = true
        defer { saving = false }
        do {
            let input = SavedChange(announcementId: id)
            if saved {
                _ = try await account.portal.write(RemoveResponse.self, ["saved"], method: "DELETE", body: input)
            } else {
                _ = try await account.portal.write(SaveResponse.self, ["saved"], body: input)
            }
            saved.toggle()
            account.updateSaved()
        } catch { saveError = Portal.message(for: error) }
    }
}

struct SavedView: View {
    @EnvironmentObject private var account: AccountStore
    @State private var entries: [SavedEntry]?
    @State private var failure: String?

    var body: some View {
        Group {
            if account.user == nil {
                ContentUnavailableView("Giriş yapın", systemImage: "person.crop.circle",
                                       description: Text("Kayıtlı ilanlarınızı görmek için Hesap sekmesini açın."))
            } else if let failure {
                LoadingFailure(message: failure) { Task { await load() } }
            } else if let entries {
                if entries.isEmpty {
                    ContentUnavailableView("Kayıtlı ilan yok", systemImage: "bookmark",
                                           description: Text("Bir ilanın detayındaki yer imi düğmesine dokunun."))
                } else {
                    List(entries) { entry in
                        NavigationLink {
                            AnnouncementDetail(id: entry.id)
                        } label: { AnnouncementRow(announcement: entry.announcement) }
                    }
                    .listStyle(.plain)
                    .refreshable { await load() }
                }
            } else {
                ProgressView("Kayıtlı ilanlar yükleniyor")
            }
        }
        .navigationTitle("Kayıtlı ilanlar")
        .task(id: account.savedChanges) {
            entries = nil
            if account.user != nil { await load() }
        }
    }

    private func load() async {
        failure = nil
        do {
            let response = try await account.portal.read(SavedResponse.self, ["saved"])
            try Task.checkCancellation()
            entries = response.items
        } catch { if !Task.isCancelled { failure = Portal.message(for: error) } }
    }
}
