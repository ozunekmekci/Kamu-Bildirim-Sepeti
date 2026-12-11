import EventKit
import SwiftUI
import UIKit

enum FeedFilter: String, CaseIterable {
    case open = "acik", upcoming = "yaklasan", closed = "kapali", all = "hepsi"
    var title: String {
        switch self {
        case .open: "Açık"
        case .upcoming: "Yaklaşan"
        case .closed: "Kapalı"
        case .all: "Son eklenen"
        }
    }
}

enum FeedSort: String, CaseIterable {
    case deadline
    case newest
    case quota

    var title: String {
        switch self {
        case .deadline: "Son başvuru yaklaşan"
        case .newest: "Son eklenenler"
        case .quota: "Kontenjan (yüksekten)"
        }
    }
}

struct FeedView: View {
    @EnvironmentObject private var account: AccountStore
    @Environment(\.scenePhase) private var scenePhase
    var onOpenSettings: () -> Void = {}

    @State private var filter: FeedFilter
    @State private var source: String
    @State private var employmentType = "hepsi"
    @State private var educationLevel = "hepsi"
    @State private var kpssScoreType = "hepsi"
    @State private var driverLicense = "hepsi"
    @State private var selectedCity = ""
    @State private var interviewFreeOnly: Bool
    @State private var sort: FeedSort = .deadline
    @State private var search = ""
    @State private var showingCityPicker = false
    @State private var showingSaveSearch = false
    @State private var feed: FeedResponse?
    @State private var lastRevision: String?
    @State private var failure: String?
    @State private var actionError: String?

    init(onOpenSettings: @escaping () -> Void = {}) {
        self.onOpenSettings = onOpenSettings
        let defaults = UserDefaults.standard
        let defaultStatus = defaults.string(forKey: "kbs.defaultStatus") ?? FeedFilter.open.rawValue
        let defaultSource = defaults.string(forKey: "kbs.defaultSource") ?? "hepsi"
        let defaultInterviewFree = defaults.bool(forKey: "kbs.defaultInterviewFree")
        _filter = State(initialValue: FeedFilter(rawValue: defaultStatus) ?? .open)
        _source = State(initialValue: defaultSource)
        _interviewFreeOnly = State(initialValue: defaultInterviewFree)
    }

    private let sources: [(String, String)] = [
        ("hepsi", "Tüm kaynaklar"),
        ("kariyer_kapisi", "Kariyer Kapısı"),
        ("sbb", "SBB Kamu İlan"),
        ("iskur", "İŞKUR"),
        ("resmi_gazete", "Resmî Gazete"),
        ("ilan_gov", "İlan.gov.tr"),
        ("yerel_yonetimler", "Yerel Yönetimler")
    ]

    private let employmentTypes: [(String, String)] = [
        ("hepsi", "Tüm kategoriler"),
        ("memur_ab", "Memur (A / B)"),
        ("sozlesmeli_4b", "Sözleşmeli 4/B"),
        ("akademik", "Akademik"),
        ("isci", "Kamu İşçi"),
        ("askeri_guvenlik", "Askerî & Kolluk")
    ]

    private let educationLevels: [(String, String)] = [
        ("hepsi", "Tüm öğrenim düzeyleri"),
        ("lisans", "Lisans"),
        ("onlisans", "Ön lisans"),
        ("ortaogretim", "Ortaöğretim")
    ]

    private let kpssScoreTypes: [(String, String)] = [
        ("hepsi", "Tüm puan türleri"),
        ("P3", "KPSS P3"),
        ("P93", "KPSS P93"),
        ("P94", "KPSS P94")
    ]

    private let driverLicenses: [(String, String)] = [
        ("hepsi", "Ehliyet fark etmez"),
        ("B", "B sınıfı"),
        ("C", "C sınıfı"),
        ("D", "D sınıfı"),
        ("E", "E sınıfı"),
        ("A", "A sınıfı"),
        ("A2", "A2 sınıfı")
    ]

    private var usesNewestServerSort: Bool {
        filter == .all || sort == .newest
    }

    private var hasSecondaryFilter: Bool {
        source != "hepsi"
            || employmentType != "hepsi"
            || educationLevel != "hepsi"
            || kpssScoreType != "hepsi"
            || driverLicense != "hepsi"
            || !selectedCity.isEmpty
            || interviewFreeOnly
            || sort != .deadline
    }

    private var hasAnyFilter: Bool {
        hasSecondaryFilter || !search.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private var isDefaultOpenFeed: Bool {
        filter == .open
            && source == "hepsi"
            && employmentType == "hepsi"
            && educationLevel == "hepsi"
            && kpssScoreType == "hepsi"
            && driverLicense == "hepsi"
            && selectedCity.isEmpty
            && !interviewFreeOnly
            && sort == .deadline
            && search.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private var currentSavedSearchFilters: SavedSearchFilters {
        let trimmedQuery = search.trimmingCharacters(in: .whitespacesAndNewlines)
        return SavedSearchFilters(
            q: trimmedQuery.isEmpty ? nil : trimmedQuery,
            city: selectedCity.isEmpty ? nil : selectedCity,
            source: source == "hepsi" ? nil : source,
            status: filter == .all ? nil : filter.rawValue,
            employmentType: employmentType == "hepsi" ? nil : employmentType,
            examType: interviewFreeOnly ? "kpss_only" : nil,
            educationLevel: educationLevel == "hepsi" ? nil : educationLevel,
            kpssScoreType: kpssScoreType == "hepsi" ? nil : kpssScoreType,
            driverLicense: driverLicense == "hepsi" ? nil : driverLicense
        )
    }

    private var suggestedSearchName: String {
        var parts: [String] = []
        let trimmedQuery = search.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmedQuery.isEmpty { parts.append(trimmedQuery) }
        if !selectedCity.isEmpty { parts.append(selectedCity) }
        if source != "hepsi", let label = sources.first(where: { $0.0 == source })?.1 {
            parts.append(label)
        }
        if employmentType != "hepsi", let label = employmentTypes.first(where: { $0.0 == employmentType })?.1 {
            parts.append(label)
        }
        if educationLevel != "hepsi", let label = educationLevels.first(where: { $0.0 == educationLevel })?.1 {
            parts.append(label)
        }
        if kpssScoreType != "hepsi" { parts.append(kpssScoreType) }
        if driverLicense != "hepsi" { parts.append("\(driverLicense) ehliyet") }
        if interviewFreeOnly { parts.append("Mülakatsız") }
        let combined = parts.joined(separator: ", ")
        return combined.isEmpty ? "Kayıtlı arama" : String(combined.prefix(120))
    }

    private var queryTaskKey: String {
        [
            filter.rawValue,
            source,
            employmentType,
            educationLevel,
            kpssScoreType,
            driverLicense,
            selectedCity,
            interviewFreeOnly ? "1" : "0",
            usesNewestServerSort ? "newest" : "default",
            search,
            account.user?.email ?? ""
        ].joined(separator: "|")
    }

    private var livePollKey: String {
        "\(scenePhase == .active ? "1" : "0")|\(queryTaskKey)"
    }

    private var sortedItems: [Announcement]? {
        guard let items = feed?.items else { return nil }
        if sort == .newest || (filter == .all && sort == .deadline) {
            return items.sorted {
                if $0.newestSortKey != $1.newestSortKey {
                    return $0.newestSortKey > $1.newestSortKey
                }
                if $0.publishedAt != $1.publishedAt {
                    return $0.publishedAt > $1.publishedAt
                }
                return $0.id < $1.id
            }
        }
        switch sort {
        case .deadline:
            if filter == .upcoming {
                return items.sorted {
                    if $0.publishedAt != $1.publishedAt { return $0.publishedAt < $1.publishedAt }
                    if $0.deadlineAt != $1.deadlineAt { return $0.deadlineAt < $1.deadlineAt }
                    return $0.id < $1.id
                }
            }
            return items.map { ($0, $0.deadlineDay ?? .distantFuture) }.sorted {
                if $0.1 != $1.1 { return $0.1 < $1.1 }
                return $0.0.id < $1.0.id
            }.map { $0.0 }
        case .newest:
            return items
        case .quota:
            return items.sorted {
                let q0 = $0.quota ?? 0
                let q1 = $1.quota ?? 0
                if q0 != q1 { return q0 > q1 }
                return $0.deadlineAt < $1.deadlineAt
            }
        }
    }

    private var activeSummaryHeader: String {
        let base: String
        if let total = feed?.total {
            base = "\(total) ilan"
        } else {
            base = filter.title
        }
        if let checked = Portal.formatIstanbulTimestamp(feed?.freshness?.lastCheckedAt, timeOnly: true) {
            return "\(base) · Kontrol \(checked)"
        }
        return base
    }

    var body: some View {
        List {
            Section {
                Picker("Başvuru durumu", selection: $filter) {
                    ForEach(FeedFilter.allCases, id: \.self) { Text($0.title).tag($0) }
                }
                .pickerStyle(.segmented)
                .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
                .listRowBackground(Color.clear)

                if hasSecondaryFilter {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            if source != "hepsi", let label = sources.first(where: { $0.0 == source })?.1 {
                                ActiveFilterChip(label: label) { source = "hepsi" }
                            }
                            if employmentType != "hepsi", let label = employmentTypes.first(where: { $0.0 == employmentType })?.1 {
                                ActiveFilterChip(label: label) { employmentType = "hepsi" }
                            }
                            if educationLevel != "hepsi", let label = educationLevels.first(where: { $0.0 == educationLevel })?.1 {
                                ActiveFilterChip(label: label) { educationLevel = "hepsi" }
                            }
                            if kpssScoreType != "hepsi" {
                                ActiveFilterChip(label: "KPSS \(kpssScoreType)") { kpssScoreType = "hepsi" }
                            }
                            if driverLicense != "hepsi" {
                                ActiveFilterChip(label: "\(driverLicense) ehliyet") { driverLicense = "hepsi" }
                            }
                            if !selectedCity.isEmpty {
                                ActiveFilterChip(label: selectedCity) { selectedCity = "" }
                            }
                            if interviewFreeOnly {
                                ActiveFilterChip(label: "Mülakatsız") { interviewFreeOnly = false }
                            }
                            if sort != .deadline {
                                ActiveFilterChip(label: sort.title) { sort = .deadline }
                            }
                        }
                        .padding(.vertical, 2)
                    }
                    .listRowInsets(EdgeInsets(top: 2, leading: 0, bottom: 2, trailing: 0))
                    .listRowBackground(Color.clear)
                }
            }

            if let failure, feed == nil {
                Section {
                    LoadingFailure(message: failure) { Task { await load() } }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 24)
                        .listRowBackground(Color.clear)
                }
            } else if let items = sortedItems {
                if let failure {
                    Section {
                        HStack {
                            Text(failure)
                                .font(.footnote)
                                .foregroundStyle(.secondary)
                            Spacer()
                            Button("Tekrar dene") { Task { await load() } }
                                .font(.footnote.weight(.medium))
                        }
                    }
                }
                if items.isEmpty {
                    Section {
                        ContentUnavailableView {
                            Label("İlan bulunamadı", systemImage: "magnifyingglass")
                        } description: {
                            Text("Aramayı veya seçili filtreleri değiştirin.")
                        } actions: {
                            if hasAnyFilter {
                                Button("Filtreleri sıfırla") { resetFilters() }
                                    .buttonStyle(.bordered)
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 24)
                        .listRowBackground(Color.clear)
                    }
                } else {
                    Section {
                        ForEach(items) { announcement in
                            let isSaved = account.savedIds.contains(announcement.id)
                            NavigationLink {
                                AnnouncementDetail(id: announcement.id)
                            } label: {
                                AnnouncementRow(announcement: announcement, isSaved: isSaved)
                            }
                            .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                if account.user != nil {
                                    Button(role: isSaved ? .destructive : nil) {
                                        Task { await toggleRowSave(announcement.id) }
                                    } label: {
                                        Label(
                                            isSaved ? "Kaldır" : "Kaydet",
                                            systemImage: isSaved ? "bookmark.slash" : "bookmark.fill"
                                        )
                                    }
                                    .tint(isSaved ? .red : .accentColor)
                                }
                            }
                        }
                    } header: {
                        Text(activeSummaryHeader)
                            .textCase(nil)
                    } footer: {
                        if feed?.limited == true, let total = feed?.total, total > items.count {
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Önizlemede \(items.count) / \(total) ilan gösteriliyor. Arama yaparak tüm ilanlarda filtreleme yapabilirsiniz.")
                                if account.user == nil {
                                    Button("Tam akış için Ayarlar'dan giriş yapın", action: onOpenSettings)
                                        .font(.footnote.weight(.medium))
                                }
                            }
                            .padding(.top, 4)
                        }
                    }
                }
            } else {
                Section {
                    HStack {
                        Spacer()
                        ProgressView("İlanlar yükleniyor")
                        Spacer()
                    }
                    .padding(.vertical, 48)
                    .listRowBackground(Color.clear)
                }
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("İlanlar")
        .navigationBarTitleDisplayMode(.large)
        .searchable(
            text: $search,
            placement: .navigationBarDrawer(displayMode: .always),
            prompt: "Kurum, unvan veya şehir"
        )
        .refreshable { await load() }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Picker("Kaynak", selection: $source) {
                        ForEach(sources, id: \.0) { Text($0.1).tag($0.0) }
                    }
                    Picker("Kategori", selection: $employmentType) {
                        ForEach(employmentTypes, id: \.0) { Text($0.1).tag($0.0) }
                    }
                    Picker("Öğrenim düzeyi", selection: $educationLevel) {
                        ForEach(educationLevels, id: \.0) { Text($0.1).tag($0.0) }
                    }
                    Picker("KPSS puan türü", selection: $kpssScoreType) {
                        ForEach(kpssScoreTypes, id: \.0) { Text($0.1).tag($0.0) }
                    }
                    Picker("Ehliyet", selection: $driverLicense) {
                        ForEach(driverLicenses, id: \.0) { Text($0.1).tag($0.0) }
                    }
                    Button {
                        showingCityPicker = true
                    } label: {
                        Label(
                            selectedCity.isEmpty ? "Şehir seç" : "Şehir: \(selectedCity)",
                            systemImage: "mappin.and.ellipse"
                        )
                    }
                    Picker("Sıralama", selection: $sort) {
                        ForEach(FeedSort.allCases, id: \.self) { Text($0.title).tag($0) }
                    }
                    Toggle("Sadece mülakatsız (KPSS)", isOn: $interviewFreeOnly)
                    if account.user != nil && hasAnyFilter {
                        Divider()
                        Button {
                            showingSaveSearch = true
                        } label: {
                            Label("Bu aramayı alarma kaydet", systemImage: "bell.badge.plus")
                        }
                    }
                    if hasSecondaryFilter {
                        Divider()
                        Button("Filtreleri sıfırla", role: .destructive) { resetSecondaryFilters() }
                    }
                } label: {
                    Label(
                        "Filtreler",
                        systemImage: hasSecondaryFilter
                            ? "line.3.horizontal.decrease.circle.fill"
                            : "line.3.horizontal.decrease.circle"
                    )
                }
            }
        }
        .sheet(isPresented: $showingCityPicker) {
            CityPickerSheet(selectedCity: $selectedCity, emptyLabel: "Tüm iller")
        }
        .sheet(isPresented: $showingSaveSearch) {
            SaveSearchSheet(
                defaultName: suggestedSearchName,
                filters: currentSavedSearchFilters
            )
        }
        .task(id: queryTaskKey) {
            if !search.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                try? await Task.sleep(for: .milliseconds(300))
            }
            if !Task.isCancelled { await load() }
        }
        .task(id: livePollKey) {
            guard scenePhase == .active else { return }
            if lastRevision != nil {
                await checkForRevisionUpdate()
            }
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(15))
                if Task.isCancelled { break }
                await checkForRevisionUpdate()
            }
        }
        .alert(
            "Kayıtlı ilanlar",
            isPresented: Binding(get: { actionError != nil }, set: { if !$0 { actionError = nil } })
        ) {
            Button("Tamam", role: .cancel) { actionError = nil }
        } message: { Text(actionError ?? "") }
    }

    private func resetSecondaryFilters() {
        source = "hepsi"
        employmentType = "hepsi"
        educationLevel = "hepsi"
        kpssScoreType = "hepsi"
        driverLicense = "hepsi"
        selectedCity = ""
        interviewFreeOnly = false
        sort = .deadline
    }

    private func resetFilters() {
        resetSecondaryFilters()
        search = ""
    }

    private func toggleRowSave(_ id: String) async {
        do {
            _ = try await account.toggleSaved(announcementId: id)
        } catch {
            actionError = Portal.message(for: error)
        }
    }

    private func checkForRevisionUpdate() async {
        do {
            let probe = try await account.portal.read(
                RevisionResponse.self,
                ["announcements"],
                query: [URLQueryItem(name: "revisionOnly", value: "1")]
            )
            try Task.checkCancellation()
            guard !probe.revision.isEmpty else { return }
            if let current = lastRevision, current == probe.revision {
                return
            }
            await load(background: true)
        } catch {
            // Keep visible announcements intact on transient background poll failure.
        }
    }

    private func load(background: Bool = false) async {
        if !background { failure = nil }
        if feed == nil && isDefaultOpenFeed,
           let cached = LocalCache.load(FeedResponse.self, key: "feed-open") {
            feed = cached
            if lastRevision == nil { lastRevision = cached.revision }
        }
        var query = [
            URLQueryItem(name: "status", value: filter.rawValue),
            URLQueryItem(name: "source", value: source),
            URLQueryItem(name: "q", value: search.trimmingCharacters(in: .whitespacesAndNewlines))
        ]
        if usesNewestServerSort {
            query.append(URLQueryItem(name: "sort", value: "newest"))
        }
        if employmentType != "hepsi" {
            query.append(URLQueryItem(name: "employmentType", value: employmentType))
        }
        if educationLevel != "hepsi" {
            query.append(URLQueryItem(name: "educationLevel", value: educationLevel))
        }
        if kpssScoreType != "hepsi" {
            query.append(URLQueryItem(name: "kpssScoreType", value: kpssScoreType))
        }
        if driverLicense != "hepsi" {
            query.append(URLQueryItem(name: "driverLicense", value: driverLicense))
        }
        if !selectedCity.isEmpty {
            query.append(URLQueryItem(name: "city", value: selectedCity))
        }
        if interviewFreeOnly {
            query.append(URLQueryItem(name: "examType", value: "kpss_only"))
        }
        do {
            let response = try await account.portal.read(FeedResponse.self, ["announcements"], query: query)
            try Task.checkCancellation()
            feed = response
            if let revision = response.revision, !revision.isEmpty {
                lastRevision = revision
            }
            failure = nil
            if isDefaultOpenFeed {
                LocalCache.save(response, key: "feed-open")
            }
        } catch {
            if !background && !Task.isCancelled && !Portal.isCancelled(error) {
                failure = Portal.message(for: error)
            }
        }
    }
}

private struct SaveSearchSheet: View {
    @EnvironmentObject private var account: AccountStore
    @Environment(\.dismiss) private var dismiss

    let defaultName: String
    let filters: SavedSearchFilters

    @State private var name = ""
    @State private var notifyEmail = true
    @State private var notifyPush = true
    @State private var saving = false
    @State private var failure: String?

    private var trimmedName: String {
        name.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Alarm adı") {
                    TextField("Örn: Ankara Mühendis", text: $name)
                        .submitLabel(.done)
                    if !filters.summaryText.isEmpty {
                        Text(filters.summaryText)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }

                Section("Bildirim kanalları") {
                    Toggle("E-posta bildirimi", isOn: $notifyEmail)
                    Toggle("Anlık bildirim", isOn: $notifyPush)
                }

                if let failure {
                    Section {
                        Text(failure).foregroundStyle(.red)
                    }
                }
            }
            .navigationTitle("Aramayı alarma kaydet")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Vazgeç") { dismiss() }
                        .disabled(saving)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Kaydet") { Task { await save() } }
                        .disabled(saving || trimmedName.isEmpty || trimmedName.count > 120)
                }
            }
            .onAppear {
                if name.isEmpty { name = defaultName }
            }
        }
    }

    private func save() async {
        guard !saving, !trimmedName.isEmpty else { return }
        saving = true
        failure = nil
        defer { saving = false }
        do {
            let input = SavedSearchInput(
                name: trimmedName,
                filters: filters,
                notifyPush: notifyPush,
                notifyEmail: notifyEmail
            )
            _ = try await account.portal.write(
                SavedSearchCreateResponse.self,
                ["saved-searches"],
                body: input
            )
            dismiss()
        } catch {
            failure = Portal.message(for: error)
        }
    }
}

struct CityPickerSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Binding var selectedCity: String
    var emptyLabel = "Seçilmedi"
    @State private var query = ""

    private var filteredCities: [String] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return TurkishLocations.cities }
        return TurkishLocations.cities.filter {
            $0.localizedCaseInsensitiveContains(trimmed)
        }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Button {
                        selectedCity = ""
                        dismiss()
                    } label: {
                        HStack {
                            Text(emptyLabel)
                            Spacer()
                            if selectedCity.isEmpty {
                                Image(systemName: "checkmark").foregroundStyle(.tint)
                            }
                        }
                    }
                    .foregroundStyle(.primary)
                }

                Section {
                    ForEach(filteredCities, id: \.self) { city in
                        Button {
                            selectedCity = city
                            dismiss()
                        } label: {
                            HStack {
                                Text(city)
                                Spacer()
                                if selectedCity == city {
                                    Image(systemName: "checkmark").foregroundStyle(.tint)
                                }
                            }
                        }
                        .foregroundStyle(.primary)
                    }
                }
            }
            .navigationTitle("İl seç")
            .navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, prompt: "İl ara")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Kapat") { dismiss() }
                }
            }
        }
    }
}

private struct ActiveFilterChip: View {
    let label: String
    let onClear: () -> Void

    var body: some View {
        Button(action: onClear) {
            HStack(spacing: 4) {
                Text(label)
                Image(systemName: "xmark.circle.fill")
                    .font(.caption2)
            }
            .font(.caption.weight(.medium))
            .foregroundStyle(.tint)
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(Color.accentColor.opacity(0.14), in: Capsule())
        }
        .buttonStyle(.plain)
    }
}

private struct TagChip: View {
    let text: String
    var tint: Color = .secondary

    var body: some View {
        Text(text)
            .font(.caption2.weight(.medium))
            .monospacedDigit()
            .foregroundStyle(tint)
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .background(tint.opacity(0.14), in: Capsule())
    }
}

private struct TagFlow: Layout {
    var spacing: CGFloat = 6

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxWidth = proposal.width ?? .greatestFiniteMagnitude
        var x: CGFloat = 0
        var y: CGFloat = 0
        var rowHeight: CGFloat = 0

        for subview in subviews {
            let size = subview.sizeThatFits(.unspecified)
            if x > 0 && x + size.width > maxWidth {
                x = 0
                y += rowHeight + spacing
                rowHeight = 0
            }
            x += size.width + spacing
            rowHeight = max(rowHeight, size.height)
        }
        return CGSize(width: proposal.width ?? x, height: y + rowHeight)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX
        var y = bounds.minY
        var rowHeight: CGFloat = 0

        for subview in subviews {
            let size = subview.sizeThatFits(.unspecified)
            if x > bounds.minX && x + size.width > bounds.maxX {
                x = bounds.minX
                y += rowHeight + spacing
                rowHeight = 0
            }
            subview.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
            x += size.width + spacing
            rowHeight = max(rowHeight, size.height)
        }
    }
}

struct AnnouncementRow: View {
    let announcement: Announcement
    var isSaved: Bool = false

    private var hasTags: Bool {
        announcement.isCorrection
            || announcement.verifiedSourceCount > 1
            || announcement.quota != nil
            || announcement.isInterviewFree
            || announcement.kpssScoreBadge != nil
            || announcement.employmentLabel != nil
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                Text(announcement.institution)
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                Spacer(minLength: 4)
                if isSaved {
                    Image(systemName: "bookmark.fill")
                        .font(.caption2)
                        .foregroundStyle(.tint)
                }
                if let badge = announcement.deadlineBadge {
                    let tint: Color = badge.urgent
                        ? .red
                        : (announcement.status == "yaklasan" ? .blue : .secondary)
                    TagChip(text: badge.text, tint: tint)
                }
            }

            Text(announcement.title)
                .font(.headline)
                .lineLimit(3)

            Text("\(announcement.city) · \(announcement.sourceName)")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .lineLimit(1)

            if hasTags {
                TagFlow(spacing: 6) {
                    if announcement.isCorrection {
                        TagChip(text: "Düzeltme", tint: .orange)
                    }
                    if announcement.verifiedSourceCount > 1 {
                        TagChip(text: "\(announcement.verifiedSourceCount) kaynak", tint: .teal)
                    }
                    if let quota = announcement.quota, quota > 0 {
                        TagChip(text: "\(quota.formatted()) kadro", tint: .secondary)
                    }
                    if announcement.isInterviewFree {
                        TagChip(text: "Mülakatsız", tint: .green)
                    }
                    if let score = announcement.kpssScoreBadge {
                        TagChip(text: score, tint: .blue)
                    }
                    if let employment = announcement.employmentLabel {
                        TagChip(text: employment, tint: .secondary)
                    }
                }
                .padding(.top, 1)
            }
        }
        .padding(.vertical, 5)
        .accessibilityElement(children: .combine)
    }
}

struct AnnouncementDetail: View {
    @EnvironmentObject private var account: AccountStore
    let id: String
    var candidateSlot = 1
    @State private var detail: DetailResponse?
    @State private var saved = false
    @State private var saving = false
    @State private var copiedInstitution = false
    @State private var loadError: String?
    @State private var saveError: String?
    @State private var calendarDeadline: CalendarDeadline?
    @State private var calendarStore = EKEventStore()
    @State private var existingCalendarEvent: EKEvent?

    private var calendarEventKey: String { "applicationDeadlineEvent." + id }

    var body: some View {
        Group {
            if let detail {
                let item = detail.announcement
                List {
                    Section {
                        VStack(alignment: .leading, spacing: 8) {
                            Text(item.institution)
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                            Text(item.title)
                                .font(.title3.weight(.semibold))
                            TagFlow(spacing: 6) {
                                TagChip(
                                    text: item.statusLabel,
                                    tint: item.cancellationUrl != nil
                                        ? .red
                                        : (item.status == "acik" ? .green : .secondary)
                                )
                                if let employment = item.employmentLabel {
                                    TagChip(text: employment, tint: .secondary)
                                }
                                if item.isInterviewFree {
                                    TagChip(text: "Mülakatsız (KPSS)", tint: .green)
                                }
                            }
                        }
                        .padding(.vertical, 4)

                        LabeledContent("Şehir", value: item.city)
                        LabeledContent("Kaynak", value: item.sourceName)
                        LabeledContent("Başvuru başlangıcı", value: item.formattedPublished).monospacedDigit()
                        LabeledContent("Son başvuru", value: item.formattedDeadline).monospacedDigit()
                        if let deadline = CalendarDeadline(announcement: item) {
                            Button {
                                Task { await openCalendar(deadline) }
                            } label: {
                                let hasEvent = UserDefaults.standard.string(forKey: calendarEventKey) != nil
                                Label(hasEvent ? "Takvim tarihini düzenle" : "Takvime ekle", systemImage: "calendar.badge.plus")
                                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                                    .contentShape(Rectangle())
                            }
                        }
                        if let quota = item.quota {
                            LabeledContent("Kontenjan", value: quota.formatted()).monospacedDigit()
                        }
                        if let examLabel = item.examLabel {
                            LabeledContent("Sınav türü", value: examLabel)
                        }
                    }

                    Section("İlan özeti") {
                        Text(item.summary)
                        if let scoreBadge = item.kpssScoreBadge {
                            LabeledContent("KPSS taban", value: scoreBadge).monospacedDigit()
                        }
                        if let edu = item.criteria?.educationLabels, !edu.isEmpty {
                            LabeledContent("Öğrenim", value: edu.joined(separator: ", "))
                        }
                        if let licenses = item.criteria?.driverLicenses, !licenses.isEmpty {
                            LabeledContent("Ehliyet", value: licenses.joined(separator: ", "))
                        }
                        if let maxAge = item.criteria?.maxAge {
                            LabeledContent("Üst yaş sınırı", value: "\(maxAge)").monospacedDigit()
                        }
                        if let departments = item.criteria?.departments, !departments.isEmpty {
                            VStack(alignment: .leading, spacing: 4) {
                                Text("İlgili bölümler")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                Text(departments.joined(separator: ", "))
                                    .font(.subheadline)
                            }
                            .padding(.vertical, 2)
                        }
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
                            Label(
                                match.eligible
                                    ? "Profilinize uygun görünüyor"
                                    : "Karşılanmayan veya doğrulanamayan şartlar var",
                                systemImage: match.eligible ? "checkmark.seal.fill" : "exclamationmark.triangle.fill"
                            )
                            .font(.headline)
                            .foregroundStyle(match.eligible ? .green : .orange)

                            ForEach(Array(match.matchedReasons.enumerated()), id: \.offset) { entry in
                                Label(entry.element, systemImage: "checkmark.circle.fill")
                                    .font(.subheadline)
                                    .foregroundStyle(.primary, .green)
                            }
                            ForEach(Array(match.missingReasons.enumerated()), id: \.offset) { entry in
                                Label(entry.element, systemImage: "xmark.circle.fill")
                                    .font(.subheadline)
                                    .foregroundStyle(.primary, .red)
                            }
                            ForEach(Array(match.unknownReasons.enumerated()), id: \.offset) { entry in
                                Label(entry.element, systemImage: "questionmark.circle")
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            }
                        }
                    }

                    if let updates = detail.updates, !updates.isEmpty {
                        Section("İlan değişiklikleri ve sonraki duyurular") {
                            ForEach(updates) { update in
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(update.title).font(.headline)
                                    if let text = update.text { Text(text).monospacedDigit() }
                                    if let url = update.url {
                                        Link("Resmî metni aç", destination: url).frame(minHeight: 44)
                                    }
                                }
                            }
                        }
                    }

                    if !detail.positions.isEmpty {
                        Section("Kadrolar (\(detail.positions.count))") {
                            ForEach(detail.positions) { position in
                                VStack(alignment: .leading, spacing: 5) {
                                    HStack(alignment: .firstTextBaseline) {
                                        Text(position.title).font(.headline)
                                        Spacer()
                                        if let quota = position.quota {
                                            TagChip(text: "\(quota) kadro", tint: .secondary)
                                        }
                                    }
                                    Text(position.city)
                                        .font(.subheadline)
                                        .foregroundStyle(.secondary)
                                    if !position.requirementsSummary.isEmpty {
                                        Text(position.requirementsSummary)
                                            .font(.subheadline)
                                    }
                                    if let match = detail.match?.matchedPositions?.first(where: { $0.id == position.id }) {
                                        if match.eligible {
                                            Label("Profilinize uygun görünüyor", systemImage: "checkmark.circle")
                                                .foregroundStyle(.green)
                                        }
                                        ForEach(Array((match.matchedReasons ?? []).enumerated()), id: \.offset) { reason in
                                            Label(reason.element, systemImage: "checkmark.circle")
                                        }
                                        ForEach(Array(match.missingReasons.enumerated()), id: \.offset) { reason in
                                            Label(reason.element, systemImage: "xmark.circle")
                                        }
                                        ForEach(Array((match.unknownReasons ?? []).enumerated()), id: \.offset) { reason in
                                            Label(reason.element, systemImage: "questionmark.circle")
                                                .foregroundStyle(.secondary)
                                        }
                                    }
                                    ForEach(Array((position.criteria?.evidence ?? []).enumerated()), id: \.offset) { entry in
                                        let proof = entry.element
                                        Text(proof.excerpt).font(.footnote).foregroundStyle(.secondary)
                                        if let url = proof.url ?? item.officialLink?.url {
                                            Link(proof.url != nil && proof.page != nil
                                                ? "Resmî PDF, sayfa \(proof.page ?? 1)" : "Resmî kaynak",
                                                destination: url).frame(minHeight: 44)
                                        }
                                    }
                                }
                                .padding(.vertical, 2)
                            }
                        }
                    }

                    Section("Resmî kaynak") {
                        if let link = item.officialLink {
                            Link(destination: link.url) {
                                Label(link.label, systemImage: "arrow.up.right.square")
                            }
                        }
                        if let sources = item.verifiedSources, sources.count > 1 {
                            VStack(alignment: .leading, spacing: 6) {
                                Label("Çoklu resmî kaynak doğrulaması (\(sources.count))", systemImage: "checkmark.shield")
                                    .font(.footnote.weight(.medium))
                                    .foregroundStyle(.green)
                                ForEach(sources) { ref in
                                    if let url = ref.safeURL {
                                        Link(destination: url) {
                                            Label(ref.displayName, systemImage: "arrow.up.right.square")
                                                .font(.subheadline)
                                                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                                        }
                                    }
                                }
                            }
                            .padding(.vertical, 2)
                        }
                        if item.isSbbPortalFallback {
                            Button {
                                UIPasteboard.general.string = item.institution
                                copiedInstitution = true
                            } label: {
                                Label(
                                    copiedInstitution ? "Kurum adı kopyalandı" : "Kurum adını kopyala",
                                    systemImage: copiedInstitution ? "checkmark" : "doc.on.doc"
                                )
                            }
                        }
                        Text(Portal.bindingNotice)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }
                .listStyle(.insetGrouped)
                .refreshable { await load() }
            } else if let loadError {
                LoadingFailure(message: loadError) { Task { await load() } }
            } else {
                ProgressView("İlan yükleniyor")
            }
        }
        .navigationTitle("İlan detayı")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if let detail {
                ToolbarItem(placement: .topBarTrailing) {
                    ShareLink(item: detail.announcement.shareURL) {
                        Label("Paylaş", systemImage: "square.and.arrow.up")
                    }
                }
                if account.user != nil {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button {
                            Task { await toggleSaved() }
                        } label: {
                            Label(
                                saved ? "Kayıttan çıkar" : "İlanı kaydet",
                                systemImage: saved ? "bookmark.fill" : "bookmark"
                            )
                        }
                        .disabled(saving)
                        .sensoryFeedback(.impact(weight: .light), trigger: saved)
                    }
                }
            }
        }
        .task(id: account.user?.email) { await load() }
        .sheet(item: $calendarDeadline) { deadline in
            CalendarDeadlineEditor(deadline: deadline, store: calendarStore, existingEvent: existingCalendarEvent) { eventId in
                if let eventId { UserDefaults.standard.set(eventId, forKey: calendarEventKey) }
                calendarDeadline = nil
                existingCalendarEvent = nil
            }
        }
        .alert(
            "Kayıtlı ilanlar",
            isPresented: Binding(get: { saveError != nil }, set: { if !$0 { saveError = nil } })
        ) {
            Button("Tamam", role: .cancel) { saveError = nil }
        } message: { Text(saveError ?? "") }
    }

    private func openCalendar(_ deadline: CalendarDeadline) async {
        if let eventId = UserDefaults.standard.string(forKey: calendarEventKey) {
            do {
                if EKEventStore.authorizationStatus(for: .event) != .fullAccess {
                    let granted = try await calendarStore.requestFullAccessToEvents()
                    guard granted else {
                        saveError = "Mevcut takvim etkinliğini düzenlemek için Takvim erişimine izin verin."
                        return
                    }
                }
                existingCalendarEvent = calendarStore.event(withIdentifier: eventId)
                if existingCalendarEvent == nil { UserDefaults.standard.removeObject(forKey: calendarEventKey) }
            } catch {
                saveError = "Takvim etkinliği açılamadı."
                return
            }
        }
        calendarDeadline = deadline
    }

    private func load() async {
        loadError = nil
        do {
            let result = try await account.portal.read(DetailResponse.self, ["announcements", id],
                query: [URLQueryItem(name: "candidate", value: String(candidateSlot))])
            try Task.checkCancellation()
            detail = result
            saved = result.saved
            if account.user != nil {
                account.markSaved(id: id, isSaved: result.saved)
            }
        } catch { if !Task.isCancelled && !Portal.isCancelled(error) { loadError = Portal.message(for: error) } }
    }

    private func toggleSaved() async {
        guard !saving else { return }
        saving = true
        defer { saving = false }
        account.markSaved(id: id, isSaved: saved)
        do {
            saved = try await account.toggleSaved(announcementId: id)
        } catch {
            saveError = Portal.message(for: error)
        }
    }
}

struct SavedView: View {
    @EnvironmentObject private var account: AccountStore
    var onOpenSettings: () -> Void = {}

    @State private var savedResponse: SavedResponse?
    @State private var failure: String?
    @State private var removeError: String?
    @State private var updatingProgress: Set<String> = []

    var body: some View {
        List {
            if let failure, savedResponse != nil {
                Section {
                    HStack {
                        Text(failure)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                        Spacer()
                        Button("Tekrar dene") { Task { await load() } }
                            .font(.footnote.weight(.medium))
                    }
                }
            }
            if let savedResponse, account.user != nil, !savedResponse.items.isEmpty {
                let groups = savedResponse.groupedByDeadline()
                if !groups.endingSoon.isEmpty {
                    savedSection(
                        groups.endingSoon,
                        title: "Son tarihi yaklaşanlar",
                        summary: groups.remaining.isEmpty ? savedResponse : nil
                    )
                }
                if !groups.remaining.isEmpty {
                    savedSection(
                        groups.remaining,
                        title: groups.endingSoon.isEmpty ? "Son başvuru sırası" : "Diğer kayıtlı ilanlar",
                        summary: savedResponse
                    )
                }
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("Kayıtlı ilanlar")
        .navigationBarTitleDisplayMode(.large)
        .refreshable {
            if account.user != nil { await load() }
        }
        .overlay {
            if account.user == nil {
                ContentUnavailableView {
                    Label("Giriş yapın", systemImage: "person.crop.circle")
                } description: {
                    Text("Kayıtlı ilanlarınızı görmek için Ayarlar sekmesinden giriş yapın.")
                } actions: {
                    Button("Ayarlar'a git", action: onOpenSettings)
                        .buttonStyle(.borderedProminent)
                }
            } else if let failure, savedResponse == nil {
                LoadingFailure(message: failure) { Task { await load() } }
            } else if let savedResponse {
                if savedResponse.items.isEmpty {
                    ContentUnavailableView(
                        "Kayıtlı ilan yok",
                        systemImage: "bookmark",
                        description: Text("Bir ilanı sola kaydırarak veya detaydaki yer imi düğmesiyle kaydedin.")
                    )
                }
            } else {
                ProgressView("Kayıtlı ilanlar yükleniyor")
            }
        }
        .task(id: account.savedChanges) {
            if account.user != nil {
                savedResponse = account.cachedSaved()
                await load()
            } else {
                savedResponse = nil
            }
        }
        .alert(
            "Kayıtlı ilanlar",
            isPresented: Binding(get: { removeError != nil }, set: { if !$0 { removeError = nil } })
        ) {
            Button("Tamam", role: .cancel) { removeError = nil }
        } message: { Text(removeError ?? "") }
    }

    private func savedSection(_ entries: [SavedEntry], title: String, summary: SavedResponse?) -> some View {
        Section {
            ForEach(entries) { entry in
                VStack(alignment: .leading, spacing: 4) {
                    NavigationLink {
                        AnnouncementDetail(id: entry.id)
                    } label: {
                        AnnouncementRow(announcement: entry.announcement, isSaved: true)
                    }
                    if let update = entry.updates?.first {
                        Label(update.title, systemImage: "bell.badge").font(.caption)
                    }
                    NavigationLink {
                        ApplicationChecklistView(entry: entry)
                    } label: {
                        Label("Belge hazırlığı (\(entry.checklist?.count ?? 0) hazır)", systemImage: "doc.badge.checkmark")
                            .frame(minHeight: 44)
                    }
                    let progress = entry.applicationProgress ?? .saved
                    Menu {
                        ForEach(ApplicationProgress.allCases, id: \.self) { option in
                            Button {
                                Task { await setProgress(option, for: entry.id) }
                            } label: {
                                if option == progress {
                                    Label(option.label, systemImage: "checkmark")
                                } else {
                                    Text(option.label)
                                }
                            }
                            .disabled(option == progress)
                        }
                    } label: {
                        Label(progress.label, systemImage: "checklist")
                            .font(.subheadline)
                            .frame(minHeight: 44)
                    }
                    .buttonStyle(.borderless)
                    .accessibilityLabel("Başvuru durumu, \(progress.label)")
                    .disabled(updatingProgress.contains(entry.id))
                }
                .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                    Button(role: .destructive) {
                        Task { await remove(id: entry.id) }
                    } label: {
                        Label("Kaldır", systemImage: "bookmark.slash")
                    }
                }
            }
        } header: {
            Text(title).textCase(nil)
        } footer: {
            if let summary {
                if let limit = summary.limit {
                    Text("Ücretsiz planda \(summary.items.count) / \(limit) kayıt hakkı kullanılıyor.")
                } else {
                    Text("\(summary.items.count) kayıtlı ilan")
                }
            }
        }
    }

    private func setProgress(_ progress: ApplicationProgress, for id: String) async {
        guard updatingProgress.insert(id).inserted else { return }
        defer { updatingProgress.remove(id) }
        let email = account.user?.email
        do {
            let result = try await account.portal.write(
                ApplicationProgressReceipt.self,
                ["saved"],
                method: "PATCH",
                body: ApplicationProgressUpdate(announcementId: id, applicationProgress: progress)
            )
            guard email == account.user?.email,
                  let index = savedResponse?.items.firstIndex(where: { $0.id == id }) else { return }
            savedResponse?.items[index].applicationProgress = result.applicationProgress
            if let savedResponse {
                account.cacheSaved(savedResponse)
                let enabled = UserDefaults.standard.bool(forKey: "kbs.localDeadlineNotifications")
                await DeadlineNotifications.sync(entries: savedResponse.items, enabled: enabled)
            }
        } catch {
            if email == account.user?.email { removeError = Portal.message(for: error) }
        }
    }

    private func load() async {
        failure = nil
        guard let email = account.user?.email else { return }
        do {
            let response = try await account.portal.read(SavedResponse.self, ["saved"])
            try Task.checkCancellation()
            guard email == account.user?.email else { return }
            savedResponse = response
            account.cacheSaved(response)
            let enabled = UserDefaults.standard.bool(forKey: "kbs.localDeadlineNotifications")
            await DeadlineNotifications.sync(entries: response.items, enabled: enabled)
        } catch { if !Task.isCancelled && !Portal.isCancelled(error) { failure = Portal.message(for: error) } }
    }

    private func remove(id: String) async {
        do {
            _ = try await account.portal.delete(
                RemoveResponse.self,
                ["saved"],
                query: [URLQueryItem(name: "announcementId", value: id)]
            )
            account.markSaved(id: id, isSaved: false)
            account.updateSaved()
        } catch {
            removeError = Portal.message(for: error)
        }
    }
}

private struct ApplicationChecklistView: View {
    @EnvironmentObject private var account: AccountStore
    let entry: SavedEntry
    @State private var checked: Set<String> = []
    @State private var custom = ""
    @State private var busy = false
    @State private var failure: String?
    private let suggestions = ["Kimlik belgesi", "Mezuniyet belgesi", "KPSS sonuç belgesi", "Başvuru formu"]

    var body: some View {
        List {
            Section {
                ForEach(suggestions + checked.subtracting(suggestions).sorted(), id: \.self) { item in
                    Toggle(item, isOn: Binding(
                        get: { checked.contains(item) },
                        set: { value in Task { await update(item, checked: value) } }
                    ))
                    .disabled(busy)
                }
                TextField("Diğer belge adı", text: $custom)
                Button("Hazır olarak ekle") {
                    let item = custom.trimmingCharacters(in: .whitespacesAndNewlines)
                    Task { await update(item, checked: true) }
                }
                .disabled(busy || custom.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || custom.count > 160)
            } footer: {
                Text(Portal.bindingNotice)
            }
            if let failure { Text(failure).foregroundStyle(.red) }
        }
        .navigationTitle("Belge hazırlığı")
        .onAppear { checked = Set(entry.checklist ?? []) }
    }

    private func update(_ item: String, checked value: Bool) async {
        guard !busy else { return }
        let email = account.user?.email
        busy = true
        failure = nil
        defer { busy = false }
        do {
            let result = try await account.portal.write(ChecklistReceipt.self, ["saved"], method: "PATCH",
                body: ChecklistChange(announcementId: entry.id, checklistItem: item, checked: value))
            guard email == account.user?.email else { return }
            if result.checked { checked.insert(result.checklistItem) }
            else { checked.remove(result.checklistItem) }
            custom = ""
            account.updateSaved()
        } catch {
            failure = Portal.message(for: error)
        }
    }
}

struct MatchedAnnouncementsView: View {
    @EnvironmentObject private var account: AccountStore
    @Environment(\.scenePhase) private var scenePhase
    var candidateSlot = 1
    @State private var response: MatchedResponse?
    @State private var lastRevision: String?
    @State private var failure: String?

    var body: some View {
        List {
            if let response, !response.locked, !response.items.isEmpty {
                Section {
                    ForEach(response.items) { entry in
                        NavigationLink {
                            AnnouncementDetail(id: entry.id, candidateSlot: candidateSlot)
                        } label: {
                            VStack(alignment: .leading, spacing: 6) {
                                AnnouncementRow(
                                    announcement: entry.announcement,
                                    isSaved: account.savedIds.contains(entry.id)
                                )
                                if let firstReason = entry.evaluation.matchedReasons.first {
                                    Label(firstReason, systemImage: "checkmark.circle.fill")
                                        .font(.caption)
                                        .foregroundStyle(.primary, .green)
                                        .lineLimit(2)
                                }
                            }
                        }
                    }
                } header: {
                    Text("\(response.totalMatches) uygun ilan (\(response.evaluatedCount) açık ilan içinde)")
                        .textCase(nil)
                }
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("Bana uygun ilanlar")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .overlay {
            if let failure {
                LoadingFailure(message: failure) { Task { await load() } }
            } else if let response {
                if response.locked {
                    ContentUnavailableView(
                        "Premium özellik",
                        systemImage: "lock.shield",
                        description: Text("Profil eşleştirmesi Premium hesaplarda açıktır. İlan detayından temel bilgileri görüntüleyebilirsiniz.")
                    )
                } else if !response.profileConfigured {
                    ContentUnavailableView(
                        "Profiliniz henüz boş",
                        systemImage: "person.text.rectangle",
                        description: Text("Öğrenim düzeyi, KPSS puanı veya takip tercihlerinizi kaydedip tekrar deneyin.")
                    )
                } else if response.items.isEmpty {
                    ContentUnavailableView(
                        "Eşleşen açık ilan yok",
                        systemImage: "sparkles",
                        description: Text("Mevcut \(response.evaluatedCount) açık ilanın hiçbiri seçtiğiniz şartlarla tam eşleşmedi.")
                    )
                }
            } else {
                ProgressView("Uygun ilanlar taranıyor")
            }
        }
        .task { await load() }
        .task(id: "\(scenePhase == .active ? "1" : "0")|\(candidateSlot)") {
            guard scenePhase == .active else { return }
            if lastRevision != nil {
                await checkMatchedRevision()
            }
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(15))
                if Task.isCancelled { break }
                await checkMatchedRevision()
            }
        }
    }

    private func checkMatchedRevision() async {
        do {
            let probe = try await account.portal.read(
                RevisionResponse.self,
                ["announcements"],
                query: [URLQueryItem(name: "revisionOnly", value: "1")]
            )
            try Task.checkCancellation()
            guard !probe.revision.isEmpty else { return }
            if let current = lastRevision, current == probe.revision {
                return
            }
            lastRevision = probe.revision
            if response != nil {
                await load(background: true)
            }
        } catch {
            // Preserve current matches on transient background poll failure.
        }
    }

    private func load(background: Bool = false) async {
        if !background { failure = nil }
        do {
            let result = try await account.portal.read(MatchedResponse.self, ["announcements", "matched"],
                query: [URLQueryItem(name: "candidate", value: String(candidateSlot))])
            try Task.checkCancellation()
            response = result
            failure = nil
            if lastRevision == nil {
                let probe = try? await account.portal.read(
                    RevisionResponse.self,
                    ["announcements"],
                    query: [URLQueryItem(name: "revisionOnly", value: "1")]
                )
                if let rev = probe?.revision, !rev.isEmpty { lastRevision = rev }
            }
        } catch {
            if !background && !Task.isCancelled && !Portal.isCancelled(error) {
                failure = Portal.message(for: error)
            }
        }
    }
}
