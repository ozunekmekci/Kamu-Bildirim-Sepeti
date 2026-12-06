import SwiftUI

struct ProfileView: View {
    private enum Field: Hashable { case score, certificate, qualificationCode, title, institution }

    private static let driverLicenseOptions = ["A", "A2", "B", "C", "D", "E"]
    private static let presetCertificates = ["6225", "YDS-A", "YDS-B", "YDS-C", "YDS-D"]

    @EnvironmentObject private var account: AccountStore
    var onOpenSettings: () -> Void = {}

    @FocusState private var focusedField: Field?
    @State private var candidateSlot = 1
    @State private var candidates: [NamedCandidate] = []
    @State private var allowCandidates = false
    @State private var candidateName = ""
    @State private var candidateAlerts = true
    @State private var confirmingDelete = false
    @State private var mainProfile: CandidateProfile?
    @State private var education = ""
    @State private var departmentId = ""
    @State private var scoreType = ""
    @State private var score = ""
    @State private var city = ""
    @State private var militaryStatus = ""
    @State private var driverLicenses: [String] = []
    @State private var certificates: [String] = []
    @State private var qualificationCodes: [String] = []
    @State private var watch = WatchPreferences.empty
    @State private var newCertificate = ""
    @State private var newQualificationCode = ""
    @State private var newTitle = ""
    @State private var newInstitution = ""
    @State private var showingResidenceCityPicker = false
    @State private var showingDepartmentPicker = false

    @State private var loading = true
    @State private var saving = false
    @State private var loaded = false
    @State private var saveCount = 0
    @State private var message: String?
    @State private var isErrorMessage = false

    var body: some View {
        Form {
            if account.user == nil {
                EmptyView()
            } else if loading && !loaded {
                Section {
                    HStack {
                        Spacer()
                        ProgressView("Profil yükleniyor")
                        Spacer()
                    }
                    .padding(.vertical, 24)
                    .listRowBackground(Color.clear)
                }
            } else if loaded {
                if allowCandidates {
                    Section("Aday profilleri") {
                        Picker("Düzenlenen profil", selection: $candidateSlot) {
                            Text("Ana profil").tag(1)
                            ForEach([2, 3], id: \.self) { slot in
                                Text(candidates.first(where: { $0.slot == slot })?.name ?? "Yeni aday profili \(slot)").tag(slot)
                            }
                        }
                        .disabled(saving)
                        .onChange(of: candidateSlot) { _, slot in selectCandidate(slot) }
                        if candidateSlot != 1 {
                            TextField("Profil adı", text: $candidateName)
                            Toggle("Yeni ilan bildirimlerine dahil et", isOn: $candidateAlerts)
                            if candidates.contains(where: { $0.slot == candidateSlot }) {
                                Button("Aday profilini sil", role: .destructive) { confirmingDelete = true }
                                    .disabled(saving)
                            }
                        }
                    }
                }
                Section {
                    NavigationLink {
                        MatchedAnnouncementsView(candidateSlot: candidateSlot)
                    } label: {
                        Label("Bana uygun ilanlar", systemImage: "sparkles")
                            .fontWeight(.medium)
                    }
                    .disabled(candidateSlot != 1 && !candidates.contains(where: { $0.slot == candidateSlot }))
                } header: {
                    Text("Kişisel eşleşme")
                }

                Section("Öğrenim ve KPSS") {
                    Picker("Öğrenim düzeyi", selection: $education) {
                        Text("Seçilmedi").tag("")
                        Text("Ortaöğretim").tag("ortaogretim")
                        Text("Ön lisans").tag("onlisans")
                        Text("Lisans").tag("lisans")
                    }
                    Button {
                        focusedField = nil
                        showingDepartmentPicker = true
                    } label: {
                        LabeledContent(
                            "Bölüm",
                            value: departmentId.isEmpty ? "Seçilmedi" : TurkishDepartments.displayName(for: departmentId)
                        )
                    }
                    .foregroundStyle(.primary)
                    Picker("Puan türü", selection: $scoreType) {
                        Text("Seçilmedi").tag("")
                        ForEach(["P3", "P93", "P94"], id: \.self) { Text($0).tag($0) }
                    }
                    HStack {
                        Text("KPSS puanı")
                        Spacer(minLength: 12)
                        TextField("Örn: 82,5", text: $score)
                            .keyboardType(.decimalPad)
                            .multilineTextAlignment(.trailing)
                            .monospacedDigit()
                            .focused($focusedField, equals: .score)
                        if !score.isEmpty {
                            Button {
                                score = ""
                            } label: {
                                Image(systemName: "xmark.circle.fill")
                                    .foregroundStyle(.secondary)
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel("KPSS puanını temizle")
                        }
                    }
                    Button {
                        focusedField = nil
                        showingResidenceCityPicker = true
                    } label: {
                        LabeledContent("İkamet ili", value: city.isEmpty ? "Seçilmedi" : city)
                    }
                    .foregroundStyle(.primary)
                    Picker("Askerlik durumu", selection: $militaryStatus) {
                        Text("Seçilmedi").tag("")
                        Text("Yapıldı").tag("yapildi")
                        Text("Muaf").tag("muaf")
                        Text("Tecilli").tag("tecilli")
                        Text("Muaf / İlgisiz").tag("ilgisiz")
                    }
                    NavigationLink {
                        MultiStringPickerView(
                            title: "Sürücü belgeleri",
                            options: Self.driverLicenseOptions,
                            selection: $driverLicenses,
                            searchable: false
                        )
                    } label: {
                        LabeledContent(
                            "Sürücü belgeleri",
                            value: driverLicenses.isEmpty ? "Seçilmedi" : driverLicenses.joined(separator: ", ")
                        )
                    }
                }

                Section("Sertifika ve dil belgeleri") {
                    ForEach(Self.presetCertificates, id: \.self) { cert in
                        Toggle(cert, isOn: Binding(
                            get: { certificates.contains(cert) },
                            set: { enabled in
                                if enabled {
                                    if !certificates.contains(cert) { certificates.append(cert) }
                                } else {
                                    certificates.removeAll { $0 == cert }
                                }
                            }
                        ))
                    }
                    HStack {
                        TextField("Diğer sertifika (örn. SRC2)", text: $newCertificate)
                            .submitLabel(.done)
                            .focused($focusedField, equals: .certificate)
                            .onSubmit { addCertificate() }
                        Button("Ekle") { addCertificate() }
                            .disabled(newCertificate.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                    ForEach(customCertificates, id: \.self) { cert in
                        Text(cert)
                            .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                Button("Sil", role: .destructive) {
                                    certificates.removeAll { $0 == cert }
                                }
                            }
                    }
                }

                Section {
                    HStack {
                        TextField("4 haneli ÖSYM kodu (örn. 4531)", text: $newQualificationCode)
                            .keyboardType(.numberPad)
                            .monospacedDigit()
                            .submitLabel(.done)
                            .focused($focusedField, equals: .qualificationCode)
                            .onSubmit { addQualificationCodes() }
                        Button("Ekle") { addQualificationCodes() }
                            .disabled(parsedNewQualificationCodes == nil)
                    }
                    ForEach(qualificationCodes, id: \.self) { code in
                        Text(code)
                            .monospacedDigit()
                            .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                Button("Sil", role: .destructive) {
                                    qualificationCodes.removeAll { $0 == code }
                                }
                            }
                    }
                } header: {
                    Text("Nitelik kodları")
                } footer: {
                    if qualificationCodes.isEmpty {
                        Text("4 haneli ÖSYM nitelik kodlarınızı ekleyebilirsiniz.")
                    }
                }

                Section {
                    HStack {
                        TextField("Örn: Mühendis, Memur, Hemşire", text: $newTitle)
                            .textInputAutocapitalization(.words)
                            .submitLabel(.done)
                            .focused($focusedField, equals: .title)
                            .onSubmit { addTitle() }
                        Button("Ekle") { addTitle() }
                            .disabled(newTitle.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                    ForEach(watch.titles, id: \.self) { title in
                        Text(title)
                            .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                Button("Sil", role: .destructive) {
                                    watch.titles.removeAll { $0 == title }
                                }
                            }
                    }
                } header: {
                    Text("Takip edilen unvanlar")
                } footer: {
                    if watch.titles.isEmpty {
                        Text("Unvan ekleyip sola kaydırarak silebilirsiniz.")
                    }
                }

                Section("Takip edilen konumlar") {
                    NavigationLink {
                        MultiStringPickerView(
                            title: "Bölgeler",
                            options: TurkishLocations.regions,
                            selection: $watch.regions,
                            searchable: false
                        )
                    } label: {
                        LabeledContent(
                            "Bölgeler",
                            value: watch.regions.isEmpty ? "Seçilmedi" : "\(watch.regions.count) bölge"
                        )
                    }

                    NavigationLink {
                        MultiStringPickerView(
                            title: "Görev illeri",
                            options: TurkishLocations.cities,
                            selection: $watch.cities,
                            searchable: true
                        )
                    } label: {
                        LabeledContent(
                            "Görev illeri",
                            value: watch.cities.isEmpty ? "Seçilmedi" : "\(watch.cities.count) il"
                        )
                    }
                }

                Section("Takip edilen kurumlar") {
                    HStack {
                        TextField("Örn: Sağlık Bakanlığı", text: $newInstitution)
                            .textInputAutocapitalization(.words)
                            .submitLabel(.done)
                            .focused($focusedField, equals: .institution)
                            .onSubmit { addInstitution() }
                        Button("Ekle") { addInstitution() }
                            .disabled(newInstitution.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                    ForEach(watch.institutions, id: \.self) { inst in
                        Text(inst)
                            .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                                Button("Sil", role: .destructive) {
                                    watch.institutions.removeAll { $0 == inst }
                                }
                            }
                    }
                }

                Section {
                    Button {
                        Task { await save() }
                    } label: {
                        if saving {
                            HStack(spacing: 8) {
                                ProgressView()
                                Text("Kaydediliyor")
                            }
                        } else {
                            Text("Profili kaydet").fontWeight(.semibold)
                        }
                    }
                    .disabled(saving)
                }
            } else {
                Section {
                    LoadingFailure(message: message ?? "Profil yüklenemedi.") {
                        Task { await load() }
                    }
                }
            }

            if let message, loaded {
                Section {
                    if isErrorMessage {
                        Label(message, systemImage: "exclamationmark.triangle.fill")
                            .foregroundStyle(.red)
                    } else {
                        Label(message, systemImage: "checkmark.circle.fill")
                            .foregroundStyle(.secondary, .green)
                    }
                }
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .confirmationDialog("Aday profili silinsin mi?", isPresented: $confirmingDelete, titleVisibility: .visible) {
            Button("Aday profilini sil", role: .destructive) { Task { await deleteCandidate() } }
        }
        .navigationTitle("Profil")
        .navigationBarTitleDisplayMode(.large)
        .toolbar {
            if account.user != nil && loaded {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Kaydet") { Task { await save() } }
                        .disabled(saving)
                }
            }
            ToolbarItemGroup(placement: .keyboard) {
                if focusedField == .score && !score.isEmpty {
                    Button("Temizle") { score = "" }
                }
                Spacer()
                Button("Bitti") { focusedField = nil }
                    .fontWeight(.semibold)
            }
        }
        .overlay {
            if account.user == nil {
                ContentUnavailableView {
                    Label("Giriş yapın", systemImage: "person.text.rectangle")
                } description: {
                    Text("Aday profilinizi ve kadro takip tercihlerinizi yönetmek için Ayarlar sekmesinden giriş yapın.")
                } actions: {
                    Button("Ayarlar'a git", action: onOpenSettings)
                        .buttonStyle(.borderedProminent)
                }
            }
        }
        .sheet(isPresented: $showingResidenceCityPicker) {
            CityPickerSheet(selectedCity: $city, emptyLabel: "Seçilmedi")
        }
        .sheet(isPresented: $showingDepartmentPicker) {
            DepartmentPickerSheet(selectedDepartmentId: $departmentId, educationLevel: $education)
        }
        .sensoryFeedback(.success, trigger: saveCount)
        .task(id: account.user?.email ?? "") {
            if account.user != nil {
                await load()
            } else {
                loaded = false
                loading = false
                message = nil
            }
        }
    }

    private var customCertificates: [String] {
        certificates.filter { !Self.presetCertificates.contains($0) }
    }

    private var parsedNewQualificationCodes: [String]? {
        let raw = newQualificationCode.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !raw.isEmpty else { return nil }
        let tokens = raw
            .components(separatedBy: CharacterSet(charactersIn: ",; \n\t"))
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
        guard !tokens.isEmpty,
              tokens.allSatisfy({ $0.count == 4 && $0.allSatisfy { $0.isASCII && $0.isNumber } }) else {
            return nil
        }
        return tokens
    }

    private func addCertificate() {
        let cleaned = newCertificate.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleaned.isEmpty else { return }
        if !certificates.contains(where: { $0.localizedCaseInsensitiveCompare(cleaned) == .orderedSame }) {
            certificates.append(cleaned)
        }
        newCertificate = ""
    }

    private func addQualificationCodes() {
        guard let tokens = parsedNewQualificationCodes else { return }
        for code in tokens where !qualificationCodes.contains(code) {
            qualificationCodes.append(code)
        }
        newQualificationCode = ""
    }

    private func addTitle() {
        let cleaned = newTitle.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleaned.isEmpty else { return }
        if !watch.titles.contains(where: { $0.localizedCaseInsensitiveCompare(cleaned) == .orderedSame }) {
            watch.titles.append(cleaned)
        }
        newTitle = ""
    }

    private func addInstitution() {
        let cleaned = newInstitution.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleaned.isEmpty else { return }
        if !watch.institutions.contains(where: { $0.localizedCaseInsensitiveCompare(cleaned) == .orderedSame }) {
            watch.institutions.append(cleaned)
        }
        newInstitution = ""
    }

    private func selectCandidate(_ slot: Int) {
        let candidate = candidates.first(where: { $0.slot == slot })
        let profile = slot == 1 ? mainProfile : candidate?.profile
        candidateName = candidate?.name ?? ""
        candidateAlerts = candidate?.alertsEnabled ?? true
        message = nil
        isErrorMessage = false
        education = profile?.educationLevel ?? ""
        departmentId = profile?.departmentId ?? ""
        scoreType = profile?.kpssScoreType ?? ""
        score = profile?.kpssScore.map { $0.formatted(.number.grouping(.never)) } ?? ""
        city = profile?.residenceCity ?? ""
        militaryStatus = profile?.militaryStatus ?? ""
        driverLicenses = profile?.driverLicenses ?? []
        certificates = profile?.certificates ?? []
        qualificationCodes = profile?.qualificationCodes ?? []
        newCertificate = ""
        newQualificationCode = ""
        watch = profile?.watchPreferences ?? .empty
    }

    private func deleteCandidate() async {
        let slot = candidateSlot
        guard slot != 1, !saving else { return }
        saving = true
        defer { saving = false }
        do {
            _ = try await account.portal.delete(RemoveResponse.self, ["profile", "candidates"],
                query: [URLQueryItem(name: "slot", value: String(slot))])
            candidates.removeAll { $0.slot == slot }
            candidateSlot = 1
        } catch {
            isErrorMessage = true
            message = Portal.message(for: error)
        }
    }

    private func load() async {
        loading = true
        message = nil
        isErrorMessage = false
        defer { loading = false }
        do {
            async let profile = account.portal.read(ProfileResponse.self, ["profile"])
            async let named = try? account.portal.read(NamedCandidatesResponse.self, ["profile", "candidates"])
            let response = try await profile
            let available = await named
            try Task.checkCancellation()
            mainProfile = response.profile
            candidates = available?.profiles ?? []
            allowCandidates = available?.canAddProfiles ?? false
            if !allowCandidates { candidateSlot = 1 }
            selectCandidate(candidateSlot)
            loaded = true
        } catch {
            if !Task.isCancelled && !Portal.isCancelled(error) {
                isErrorMessage = true
                message = Portal.message(for: error)
            }
        }
    }

    private func save() async {
        focusedField = nil
        guard !saving else { return }
        let rawScore = score.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: ",", with: ".")
        let value = Double(rawScore)
        if !rawScore.isEmpty && (value == nil || !(0...100).contains(value ?? -1)) {
            isErrorMessage = true
            message = "KPSS puanı 0 ile 100 arasında olmalı."
            return
        }
        saving = true
        message = nil
        isErrorMessage = false
        defer { saving = false }
        let trimmedCity = city.trimmingCharacters(in: .whitespacesAndNewlines)
        let trimmedDepartment = departmentId.trimmingCharacters(in: .whitespacesAndNewlines)
        let input = ProfileInput(
            educationLevel: education.isEmpty ? nil : education,
            departmentId: trimmedDepartment.isEmpty ? nil : trimmedDepartment,
            kpssScoreType: scoreType.isEmpty ? nil : scoreType,
            kpssScore: value,
            residenceCity: trimmedCity.isEmpty ? nil : trimmedCity,
            militaryStatus: militaryStatus.isEmpty ? nil : militaryStatus,
            driverLicenses: driverLicenses,
            certificates: certificates,
            qualificationCodes: qualificationCodes,
            watchPreferences: watch
        )
        do {
            if candidateSlot == 1 {
                let result = try await account.portal.write(ProfileResponse.self, ["profile"], method: "PUT", body: input)
                mainProfile = result.profile
            } else {
                let name = candidateName.trimmingCharacters(in: .whitespacesAndNewlines)
                guard !name.isEmpty, name.count <= 48 else {
                    isErrorMessage = true
                    message = "1 ile 48 karakter arasında bir profil adı girin."
                    return
                }
                let result = try await account.portal.write(NamedCandidateReceipt.self, ["profile", "candidates"],
                    method: "PUT", body: NamedCandidateInput(slot: candidateSlot, name: name,
                        alertsEnabled: candidateAlerts, profile: input))
                candidates.removeAll { $0.slot == result.candidate.slot }
                candidates.append(result.candidate)
            }
            saveCount += 1
            isErrorMessage = false
            message = "Profil ve takip tercihleri kaydedildi."
        } catch {
            isErrorMessage = true
            message = Portal.message(for: error)
        }
    }
}

private struct DepartmentPickerSheet: View {
    @Environment(\.dismiss) private var dismiss
    @Binding var selectedDepartmentId: String
    @Binding var educationLevel: String
    @State private var query = ""

    private var filteredDepartments: [DepartmentOption] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        let base = TurkishDepartments.all
        if trimmed.isEmpty { return base }
        return base.filter {
            $0.name.localizedCaseInsensitiveContains(trimmed) || $0.id.localizedCaseInsensitiveContains(trimmed)
        }
    }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Button {
                        selectedDepartmentId = ""
                        dismiss()
                    } label: {
                        HStack {
                            Text("Seçilmedi")
                            Spacer()
                            if selectedDepartmentId.isEmpty {
                                Image(systemName: "checkmark").foregroundStyle(.tint)
                            }
                        }
                    }
                    .foregroundStyle(.primary)
                }

                Section {
                    ForEach(filteredDepartments) { dept in
                        Button {
                            selectedDepartmentId = dept.id
                            if educationLevel.isEmpty {
                                educationLevel = dept.educationLevel
                            }
                            dismiss()
                        } label: {
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(dept.name)
                                    Text(levelLabel(dept.educationLevel))
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                                Spacer()
                                if selectedDepartmentId == dept.id {
                                    Image(systemName: "checkmark").foregroundStyle(.tint)
                                }
                            }
                        }
                        .foregroundStyle(.primary)
                    }
                }
            }
            .navigationTitle("Bölüm seç")
            .navigationBarTitleDisplayMode(.inline)
            .searchable(text: $query, prompt: "Bölüm ara")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Kapat") { dismiss() }
                }
            }
        }
    }

    private func levelLabel(_ level: String) -> String {
        switch level {
        case "lisans": "Lisans"
        case "onlisans": "Ön lisans"
        case "ortaogretim": "Ortaöğretim"
        default: level
        }
    }
}

private struct MultiStringPickerView: View {
    let title: String
    let options: [String]
    @Binding var selection: [String]
    let searchable: Bool
    @State private var query = ""

    private var visibleOptions: [String] {
        let trimmed = query.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return options }
        return options.filter { $0.localizedCaseInsensitiveContains(trimmed) }
    }

    var body: some View {
        List {
            if !selection.isEmpty {
                Section {
                    Button("Seçimi temizle (\(selection.count))", role: .destructive) {
                        selection = []
                    }
                }
            }
            Section {
                ForEach(visibleOptions, id: \.self) { item in
                    let isSelected = selection.contains(item)
                    Button {
                        if isSelected {
                            selection.removeAll { $0 == item }
                        } else {
                            selection.append(item)
                        }
                    } label: {
                        HStack {
                            Text(item)
                            Spacer()
                            if isSelected {
                                Image(systemName: "checkmark").foregroundStyle(.tint)
                            }
                        }
                    }
                    .foregroundStyle(.primary)
                }
            }
        }
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .if(searchable) { view in
            view.searchable(text: $query, prompt: "Ara")
        }
    }
}

private extension View {
    @ViewBuilder
    func `if`<Content: View>(_ condition: Bool, transform: (Self) -> Content) -> some View {
        if condition {
            transform(self)
        } else {
            self
        }
    }
}
