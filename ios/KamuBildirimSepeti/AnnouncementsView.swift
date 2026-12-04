import SwiftUI
import UIKit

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
    var onOpenAccount: () -> Void = {}

    @State private var filter: FeedFilter = .open
    @State private var source = "hepsi"
    @State private var employmentType = "hepsi"
    @State private var interviewFreeOnly = false
    @State private var search = ""
    @State private var feed: FeedResponse?
    @State private var failure: String?

    private let sources = [
        ("hepsi", "Tüm kaynaklar"),
        ("kariyer_kapisi", "Kariyer Kapısı"),
        ("sbb", "SBB Kamu İlan"),
        ("iskur", "İŞKUR"),
        ("resmi_gazete", "Resmî Gazete")
    ]

    private let employmentTypes = [
        ("hepsi", "Tüm kategoriler"),
        ("memur_ab", "Memur (A / B)"),
        ("sozlesmeli_4b", "Sözleşmeli 4/B"),
        ("akademik", "Akademik"),
        ("isci", "Kamu İşçi"),
        ("askeri_guvenlik", "Askerî & Kolluk")
    ]

    private var hasSecondaryFilter: Bool {
        source != "hepsi" || employmentType != "hepsi" || interviewFreeOnly
    }

    private var hasAnyFilter: Bool {
        hasSecondaryFilter || !search.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private var queryTaskKey: String {
        [
            filter.rawValue,
            source,
            employmentType,
            interviewFreeOnly ? "1" : "0",
            search,
            account.user?.email ?? ""
        ].joined(separator: "|")
    }

    private var activeSummaryHeader: String {
        var parts: [String] = []
        if let total = feed?.total {
            parts.append("\(total) ilan")
        }
        if source != "hepsi", let label = sources.first(where: { $0.0 == source })?.1 {
            parts.append(label)
        }
        if employmentType != "hepsi", let label = employmentTypes.first(where: { $0.0 == employmentType })?.1 {
            parts.append(label)
        }
        if interviewFreeOnly {
            parts.append("Mülakatsız")
        }
        return parts.isEmpty ? filter.title : parts.joined(separator: " · ")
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
            }

            if let failure {
                Section {
                    LoadingFailure(message: failure) { Task { await load() } }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 24)
                        .listRowBackground(Color.clear)
                }
            } else if let items = feed?.items {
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
                            NavigationLink {
                                AnnouncementDetail(id: announcement.id)
                            } label: {
                                AnnouncementRow(announcement: announcement)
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
                                    Button("Tam akış için Hesap sekmesine git", action: onOpenAccount)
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
                    Toggle("Sadece mülakatsız (KPSS)", isOn: $interviewFreeOnly)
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
        .task(id: queryTaskKey) {
            if !search.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                try? await Task.sleep(for: .milliseconds(300))
            }
            if !Task.isCancelled { await load() }
        }
    }

    private func resetSecondaryFilters() {
        source = "hepsi"
        employmentType = "hepsi"
        interviewFreeOnly = false
    }

    private func resetFilters() {
        resetSecondaryFilters()
        search = ""
    }

    private func load() async {
        failure = nil
        var query = [
            URLQueryItem(name: "status", value: filter.rawValue),
            URLQueryItem(name: "source", value: source),
            URLQueryItem(name: "q", value: search.trimmingCharacters(in: .whitespacesAndNewlines))
        ]
        if employmentType != "hepsi" {
            query.append(URLQueryItem(name: "employmentType", value: employmentType))
        }
        if interviewFreeOnly {
            query.append(URLQueryItem(name: "examType", value: "kpss_only"))
        }
        do {
            let response = try await account.portal.read(FeedResponse.self, ["announcements"], query: query)
            try Task.checkCancellation()
            feed = response
        } catch {
            if !Task.isCancelled { failure = Portal.message(for: error) }
        }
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

    private var hasTags: Bool {
        announcement.isCorrection
            || announcement.quota != nil
            || announcement.isInterviewFree
            || announcement.kpssScoreBadge != nil
            || announcement.employmentLabel != nil
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                Text(announcement.institution)
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                Spacer(minLength: 4)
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
    @State private var detail: DetailResponse?
    @State private var saved = false
    @State private var saving = false
    @State private var copiedInstitution = false
    @State private var loadError: String?
    @State private var saveError: String?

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
        .alert(
            "Kayıtlı ilanlar",
            isPresented: Binding(get: { saveError != nil }, set: { if !$0 { saveError = nil } })
        ) {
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
    var onOpenAccount: () -> Void = {}

    @State private var entries: [SavedEntry]?
    @State private var failure: String?
    @State private var removeError: String?

    var body: some View {
        List {
            if let entries, account.user != nil, !entries.isEmpty {
                Section {
                    ForEach(entries) { entry in
                        NavigationLink {
                            AnnouncementDetail(id: entry.id)
                        } label: {
                            AnnouncementRow(announcement: entry.announcement)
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
                    Text("\(entries.count) kayıtlı ilan")
                        .textCase(nil)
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
                    Text("Kayıtlı ilanlarınızı görmek için Hesap sekmesini açın.")
                } actions: {
                    Button("Hesap sekmesine git", action: onOpenAccount)
                        .buttonStyle(.borderedProminent)
                }
            } else if let failure {
                LoadingFailure(message: failure) { Task { await load() } }
            } else if let entries {
                if entries.isEmpty {
                    ContentUnavailableView(
                        "Kayıtlı ilan yok",
                        systemImage: "bookmark",
                        description: Text("Bir ilanın detayındaki yer imi düğmesine dokunun.")
                    )
                }
            } else {
                ProgressView("Kayıtlı ilanlar yükleniyor")
            }
        }
        .task(id: account.savedChanges) {
            entries = nil
            if account.user != nil { await load() }
        }
        .alert(
            "Kayıtlı ilanlar",
            isPresented: Binding(get: { removeError != nil }, set: { if !$0 { removeError = nil } })
        ) {
            Button("Tamam", role: .cancel) { removeError = nil }
        } message: { Text(removeError ?? "") }
    }

    private func load() async {
        failure = nil
        do {
            let response = try await account.portal.read(SavedResponse.self, ["saved"])
            try Task.checkCancellation()
            entries = response.items
        } catch { if !Task.isCancelled { failure = Portal.message(for: error) } }
    }

    private func remove(id: String) async {
        do {
            _ = try await account.portal.write(
                RemoveResponse.self,
                ["saved"],
                method: "DELETE",
                body: SavedChange(announcementId: id)
            )
            entries?.removeAll { $0.id == id }
            account.updateSaved()
        } catch {
            removeError = Portal.message(for: error)
        }
    }
}
