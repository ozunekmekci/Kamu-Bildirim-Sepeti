import SwiftUI

struct SettingsView: View {
    private enum Field { case email, password }

    @EnvironmentObject private var account: AccountStore
    @AppStorage("kbs.appearance") private var appearanceRaw = AppAppearance.system.rawValue
    @AppStorage("kbs.defaultStatus") private var defaultStatus = FeedFilter.open.rawValue
    @AppStorage("kbs.defaultSource") private var defaultSource = "hepsi"
    @AppStorage("kbs.defaultInterviewFree") private var defaultInterviewFree = false
    @AppStorage("kbs.localDeadlineNotifications") private var localDeadlinesEnabled = false

    @FocusState private var focusedField: Field?
    @State private var creating = false
    @State private var email = ""
    @State private var password = ""
    @State private var acceptedTerms = false
    @State private var acceptedPrivacy = false
    @State private var working = false
    @State private var confirmLogout = false
    @State private var showingForgotPassword = false
    @State private var failure: String?

    private let sources: [(String, String)] = [
        ("hepsi", "Tüm kaynaklar"),
        ("kariyer_kapisi", "Kariyer Kapısı"),
        ("sbb", "SBB Kamu İlan"),
        ("iskur", "İŞKUR"),
        ("resmi_gazete", "Resmî Gazete"),
        ("ilan_gov", "İlan.gov.tr"),
        ("yerel_yonetimler", "Yerel Yönetimler")
    ]

    private var appVersionLabel: String {
        let short = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0.6.2"
        let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "10"
        return "\(short) (\(build))"
    }

    private var canSubmitAuth: Bool {
        !working
            && !email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
            && !password.isEmpty
            && (!creating || (acceptedTerms && acceptedPrivacy))
    }

    var body: some View {
        Form {
            if let user = account.user {
                Section("Hesap") {
                    HStack(spacing: 14) {
                        Image(systemName: "person.crop.circle.fill")
                            .font(.system(size: 40))
                            .foregroundStyle(.tint)
                        VStack(alignment: .leading, spacing: 3) {
                            if let fullName = user.fullName, !fullName.isEmpty {
                                Text(fullName).font(.headline)
                            }
                            Text(user.email)
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                            Text(user.plan == "premium" ? "Premium plan" : "Ücretsiz plan")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            Label(
                                user.emailVerifiedAt != nil ? "E-posta doğrulandı" : "E-posta doğrulanmadı",
                                systemImage: user.emailVerifiedAt != nil ? "checkmark.seal.fill" : "exclamationmark.circle"
                            )
                            .font(.caption)
                            .foregroundStyle(user.emailVerifiedAt != nil ? .green : .orange)
                        }
                    }
                    .padding(.vertical, 4)

                    NavigationLink {
                        EmailVerificationView()
                    } label: {
                        LabeledContent {
                            Text(user.emailVerifiedAt != nil ? "Doğrulandı" : "Doğrulanmadı")
                                .foregroundStyle(user.emailVerifiedAt != nil ? .green : .orange)
                        } label: {
                            Label("E-posta doğrulama", systemImage: "envelope.badge")
                        }
                    }

                    Button {
                        confirmLogout = true
                    } label: {
                        Label("Çıkış yap", systemImage: "rectangle.portrait.and.arrow.right")
                    }
                    .disabled(working)

                    NavigationLink {
                        DeleteAccountView()
                    } label: {
                        Label("Hesabı sil", systemImage: "trash")
                    }
                    .foregroundStyle(.red)
                }
            } else {
                Section(creating ? "Hesap oluştur" : "Giriş yap") {
                    TextField("E-posta", text: $email)
                        .keyboardType(.emailAddress)
                        .textContentType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .submitLabel(.next)
                        .focused($focusedField, equals: .email)
                        .onSubmit { focusedField = .password }

                    SecureField("Parola", text: $password)
                        .textContentType(creating ? .newPassword : .password)
                        .submitLabel(.done)
                        .focused($focusedField, equals: .password)
                        .onSubmit {
                            if canSubmitAuth { Task { await signIn() } }
                        }

                    if creating {
                        Toggle("Kullanım koşullarını kabul ediyorum", isOn: $acceptedTerms)
                        Toggle("Gizlilik politikasını okudum", isOn: $acceptedPrivacy)
                    }

                    Button {
                        Task { await signIn() }
                    } label: {
                        Text(creating ? "Hesap oluştur" : "Giriş yap")
                            .fontWeight(.semibold)
                    }
                    .disabled(!canSubmitAuth)

                    Button(creating ? "Zaten hesabım var" : "Yeni hesap oluştur") {
                        creating.toggle()
                        password = ""
                        failure = nil
                    }
                    .disabled(working)

                    if !creating {
                        Button("Parolamı unuttum") {
                            focusedField = nil
                            showingForgotPassword = true
                        }
                        .disabled(working)
                    }
                }
            }

            if working { ProgressView() }
            if let failure { Text(failure).foregroundStyle(.red) }

            Section("Görünüm") {
                Picker("Tema", selection: $appearanceRaw) {
                    ForEach(AppAppearance.allCases, id: \.rawValue) { mode in
                        Text(mode.title).tag(mode.rawValue)
                    }
                }
                .pickerStyle(.segmented)
            }

            Section {
                Picker("Başlangıç durumu", selection: $defaultStatus) {
                    ForEach(FeedFilter.allCases, id: \.self) {
                        Text($0.title).tag($0.rawValue)
                    }
                }
                Picker("Varsayılan kaynak", selection: $defaultSource) {
                    ForEach(sources, id: \.0) {
                        Text($0.1).tag($0.0)
                    }
                }
                Toggle("Varsayılan mülakatsız filtre", isOn: $defaultInterviewFree)
            } header: {
                Text("Akış tercihleri")
            } footer: {
                Text("Bu tercihler uygulamayı bir sonraki açışınızda başlangıç filtresi olarak uygulanır.")
            }

            if account.user != nil {
                Section("Bildirimler") {
                    Toggle("Yerel son başvuru hatırlatmaları", isOn: Binding(
                        get: { localDeadlinesEnabled },
                        set: { next in Task { await setLocalDeadlines(next) } }
                    ))
                    NavigationLink {
                        NotificationPreferencesView()
                    } label: {
                        Label("Bildirim tercihleri", systemImage: "bell.badge")
                    }
                    NavigationLink {
                        SavedSearchesView()
                    } label: {
                        Label("Kayıtlı arama alarmları", systemImage: "bell.and.waves.left.and.right")
                    }
                }
            }

            Section("Sistem ve yasal") {
                NavigationLink {
                    SourceHealthView()
                } label: {
                    Label("Kaynak durumu", systemImage: "antenna.radiowaves.left.and.right")
                }

                Link(destination: Portal.baseURL.appendingPathComponent("gizlilik-politikasi")) {
                    Label("Gizlilik politikası", systemImage: "hand.raised")
                }
                Link(destination: Portal.baseURL.appendingPathComponent("kullanim-kosullari")) {
                    Label("Kullanım koşulları", systemImage: "doc.text")
                }
                LabeledContent("Sürüm", value: appVersionLabel)
                    .monospacedDigit()
                Text("Kamu Bildirim Sepeti bağımsız bir platformdur.\n\n" + Portal.bindingNotice)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .navigationTitle("Ayarlar")
        .navigationBarTitleDisplayMode(.large)
        .toolbar {
            if focusedField != nil {
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Bitti") { focusedField = nil }
                        .fontWeight(.semibold)
                }
            }
        }
        .confirmationDialog("Oturum kapatılsın mı?", isPresented: $confirmLogout, titleVisibility: .visible) {
            Button("Çıkış yap", role: .destructive) { Task { await logout() } }
            Button("Vazgeç", role: .cancel) {}
        }
        .sheet(isPresented: $showingForgotPassword) {
            ForgotPasswordSheet(initialEmail: email)
        }
    }

    private func setLocalDeadlines(_ enabled: Bool) async {
        failure = nil
        if enabled {
            let granted = await DeadlineNotifications.requestAuthorization()
            guard granted else {
                localDeadlinesEnabled = false
                await DeadlineNotifications.clearAll()
                failure = "Bildirim izni verilmedi. Ayarlar > Bildirimler bölümünden izin verebilirsiniz."
                return
            }
            localDeadlinesEnabled = true
            if let cached = account.cachedSaved() {
                await DeadlineNotifications.sync(entries: cached.items, enabled: true)
            }
            await account.refreshSavedIds()
        } else {
            localDeadlinesEnabled = false
            await DeadlineNotifications.clearAll()
        }
    }

    private func signIn() async {
        guard !working else { return }
        focusedField = nil
        working = true
        failure = nil
        defer { working = false; password = "" }
        let normalizedEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        do {
            let response: CredentialsResponse
            if creating {
                let input = RegistrationInput(
                    email: normalizedEmail,
                    password: password,
                    acceptedTerms: acceptedTerms,
                    acceptedPrivacy: acceptedPrivacy
                )
                response = try await account.portal.write(CredentialsResponse.self, ["auth", "register"], body: input)
            } else {
                let input = LoginInput(email: normalizedEmail, password: password)
                response = try await account.portal.write(CredentialsResponse.self, ["auth", "login"], body: input)
            }
            account.setUser(response.user)
        } catch { failure = Portal.message(for: error) }
    }

    private func logout() async {
        guard !working else { return }
        working = true
        failure = nil
        defer { working = false }
        do {
            _ = try await account.portal.write(LogoutResponse.self, ["auth", "logout"], body: EmptyBody())
            account.setUser(nil)
            await DeadlineNotifications.clearAll()
        } catch { failure = Portal.message(for: error) }
    }
}

private struct ForgotPasswordSheet: View {
    @EnvironmentObject private var account: AccountStore
    @Environment(\.dismiss) private var dismiss

    let initialEmail: String

    @State private var step = 1
    @State private var email = ""
    @State private var token = ""
    @State private var newPassword = ""
    @State private var confirmPassword = ""
    @State private var working = false
    @State private var completed = false
    @State private var message: String?
    @State private var failure: String?

    var body: some View {
        NavigationStack {
            Form {
                if completed {
                    Section {
                        Label("Parolanız sıfırlandı. Yeni parolanızla giriş yapabilirsiniz.", systemImage: "checkmark.circle.fill")
                            .foregroundStyle(.primary, .green)
                    }
                } else if step == 1 {
                    Section {
                        TextField("E-posta", text: $email)
                            .keyboardType(.emailAddress)
                            .textContentType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        Button {
                            Task { await requestReset() }
                        } label: {
                            Text("Sıfırlama kodu gönder").fontWeight(.semibold)
                        }
                        .disabled(working || email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    } header: {
                        Text("1. Adım: E-posta adresi")
                    } footer: {
                        Text("Kayıtlı e-posta adresinize tek kullanımlık parola sıfırlama kodu gönderilir.")
                    }

                    Section {
                        Button("Zaten sıfırlama kodum var") {
                            failure = nil
                            step = 2
                        }
                        .disabled(working)
                    }
                } else {
                    Section("2. Adım: Yeni parola") {
                        TextField("Sıfırlama kodu", text: $token)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                        SecureField("Yeni parola (en az 8 karakter)", text: $newPassword)
                            .textContentType(.newPassword)
                        SecureField("Yeni parola tekrar", text: $confirmPassword)
                            .textContentType(.newPassword)
                        Button {
                            Task { await submitReset() }
                        } label: {
                            Text("Parolayı sıfırla").fontWeight(.semibold)
                        }
                        .disabled(
                            working
                                || token.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                                || newPassword.isEmpty
                                || confirmPassword.isEmpty
                        )
                    }

                    Section {
                        Button("Tekrar kod iste") {
                            failure = nil
                            step = 1
                        }
                        .disabled(working)
                    }
                }

                if working {
                    Section { ProgressView() }
                }
                if let message {
                    Section {
                        Text(message)
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }
                if let failure {
                    Section {
                        Text(failure).foregroundStyle(.red)
                    }
                }
            }
            .navigationTitle("Parolamı unuttum")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(completed ? "Tamam" : "Kapat") { dismiss() }
                        .disabled(working)
                }
            }
            .onAppear {
                if email.isEmpty { email = initialEmail }
            }
        }
    }

    private func requestReset() async {
        let trimmed = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !working, !trimmed.isEmpty else { return }
        working = true
        failure = nil
        message = nil
        defer { working = false }
        do {
            let res = try await account.portal.write(
                ForgotPasswordResponse.self,
                ["auth", "forgot-password"],
                body: ForgotPasswordInput(email: trimmed)
            )
            if res.accepted {
                if let preview = res.previewToken, !preview.isEmpty {
                    token = preview
                    message = "Önizleme modu: sıfırlama kodu dolduruldu."
                } else {
                    message = "E-posta adresiniz kayıtlıysa sıfırlama kodu gönderildi."
                }
                step = 2
            }
        } catch {
            failure = Portal.message(for: error)
        }
    }

    private func submitReset() async {
        let trimmedToken = token.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !working, !trimmedToken.isEmpty else { return }
        guard newPassword.count >= 8 else {
            failure = "Parola en az 8 karakter olmalıdır."
            return
        }
        guard newPassword == confirmPassword else {
            failure = "Girdiğiniz parolalar eşleşmiyor."
            return
        }
        working = true
        failure = nil
        message = nil
        defer { working = false }
        do {
            let res = try await account.portal.write(
                ResetPasswordResponse.self,
                ["auth", "reset-password"],
                body: ResetPasswordInput(token: trimmedToken, newPassword: newPassword)
            )
            if res.reset {
                completed = true
                newPassword = ""
                confirmPassword = ""
            }
        } catch {
            failure = Portal.message(for: error)
        }
    }
}

private struct EmailVerificationView: View {
    @EnvironmentObject private var account: AccountStore
    @State private var token = ""
    @State private var sending = false
    @State private var verifying = false
    @State private var statusMessage: String?
    @State private var failure: String?

    private var isVerified: Bool {
        account.user?.emailVerifiedAt != nil
    }

    var body: some View {
        Form {
            Section("Durum") {
                if isVerified {
                    Label("E-posta adresiniz doğrulandı.", systemImage: "checkmark.seal.fill")
                        .foregroundStyle(.primary, .green)
                } else {
                    Label("E-posta adresiniz henüz doğrulanmadı.", systemImage: "envelope.badge")
                        .foregroundStyle(.primary, .orange)
                }
            }

            if !isVerified {
                Section("Doğrulama kodu al") {
                    Button {
                        Task { await resend() }
                    } label: {
                        Text(sending ? "Gönderiliyor..." : "Doğrulama kodu gönder")
                    }
                    .disabled(sending || verifying)
                }

                Section("Kodu doğrula") {
                    TextField("Doğrulama kodu", text: $token)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Button {
                        Task { await verify() }
                    } label: {
                        Text(verifying ? "Doğrulanıyor..." : "Doğrula")
                            .fontWeight(.semibold)
                    }
                    .disabled(sending || verifying || token.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }

            if let statusMessage {
                Section {
                    Text(statusMessage)
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }
            if let failure {
                Section {
                    Text(failure).foregroundStyle(.red)
                }
            }
        }
        .navigationTitle("E-posta doğrulama")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func resend() async {
        guard !sending else { return }
        sending = true
        failure = nil
        statusMessage = nil
        defer { sending = false }
        do {
            let res = try await account.portal.write(
                ResendVerificationResponse.self,
                ["auth", "resend-verification"],
                body: EmptyBody()
            )
            if res.alreadyVerified {
                await account.refresh()
                statusMessage = "E-posta adresiniz zaten doğrulanmış."
            } else if let preview = res.previewToken, !preview.isEmpty {
                token = preview
                statusMessage = "Önizleme modu: doğrulama kodu dolduruldu."
            } else if res.sent {
                statusMessage = "Doğrulama kodu e-posta adresinize gönderildi."
            } else {
                statusMessage = "Doğrulama kodu isteği alındı."
            }
        } catch {
            failure = Portal.message(for: error)
        }
    }

    private func verify() async {
        let trimmed = token.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !verifying, !trimmed.isEmpty else { return }
        verifying = true
        failure = nil
        statusMessage = nil
        defer { verifying = false }
        do {
            let res = try await account.portal.write(
                VerifyEmailResponse.self,
                ["auth", "verify-email"],
                body: VerifyEmailInput(token: trimmed)
            )
            if res.verified {
                await account.refresh()
                token = ""
                statusMessage = "E-posta adresiniz doğrulandı."
            }
        } catch {
            failure = Portal.message(for: error)
        }
    }
}

private struct SavedSearchesView: View {
    @EnvironmentObject private var account: AccountStore
    @State private var searches: [SavedSearch]?
    @State private var failure: String?
    @State private var deleteError: String?

    var body: some View {
        List {
            if let searches, !searches.isEmpty {
                Section {
                    ForEach(searches) { item in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(item.name).font(.headline)
                            let summary = item.filters.summaryText
                            if !summary.isEmpty {
                                Text(summary)
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            }
                            HStack(spacing: 12) {
                                if item.notifyEmail {
                                    Label("E-posta", systemImage: "envelope")
                                }
                                if item.notifyPush {
                                    Label("Anlık", systemImage: "bell")
                                }
                            }
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        }
                        .padding(.vertical, 2)
                        .swipeActions(edge: .trailing, allowsFullSwipe: true) {
                            Button("Sil", role: .destructive) {
                                Task { await remove(id: item.id) }
                            }
                        }
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("Kayıtlı arama alarmları")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .overlay {
            if let failure {
                LoadingFailure(message: failure) { Task { await load() } }
            } else if let searches {
                if searches.isEmpty {
                    ContentUnavailableView(
                        "Kayıtlı arama yok",
                        systemImage: "bell.slash",
                        description: Text("İlanlar sekmesinde filtre uygulayıp menüden arama alarmı kaydedebilirsiniz.")
                    )
                }
            } else {
                ProgressView("Arama alarmları yükleniyor")
            }
        }
        .task { await load() }
        .alert(
            "Arama alarmı",
            isPresented: Binding(get: { deleteError != nil }, set: { if !$0 { deleteError = nil } })
        ) {
            Button("Tamam", role: .cancel) { deleteError = nil }
        } message: { Text(deleteError ?? "") }
    }

    private func load() async {
        failure = nil
        do {
            let response = try await account.portal.read(SavedSearchesResponse.self, ["saved-searches"])
            try Task.checkCancellation()
            searches = response.searches
        } catch {
            if !Task.isCancelled && !Portal.isCancelled(error) { failure = Portal.message(for: error) }
        }
    }

    private func remove(id: String) async {
        do {
            let res = try await account.portal.delete(
                SavedSearchDeleteResponse.self,
                ["saved-searches"],
                query: [URLQueryItem(name: "id", value: id)]
            )
            if res.deleted {
                searches?.removeAll { $0.id == id }
            }
        } catch {
            deleteError = Portal.message(for: error)
        }
    }
}

struct NotificationPreferencesView: View {
    @EnvironmentObject private var account: AccountStore
    @State private var prefs = NotificationPreferences(
        emailEnabled: true,
        instantNewAnnouncements: false,
        deadlineRemindersEnabled: true,
        reminderDaysBefore: 3,
        onlyMatchingProfile: true
    )
    @State private var canInstantAlert = false
    @State private var loading = true
    @State private var loaded = false
    @State private var saving = false
    @State private var saveCount = 0
    @State private var message: String?

    var body: some View {
        Form {
            if loading && !loaded {
                ProgressView("Tercihler yükleniyor")
            } else if loaded {
                Section("Bildirim kanalları") {
                    Toggle("E-posta bildirimleri", isOn: $prefs.emailEnabled)
                    Toggle("Anlık yeni ilan uyarısı", isOn: $prefs.instantNewAnnouncements)
                        .disabled(!canInstantAlert)
                    if !canInstantAlert {
                        Text("Anlık yeni ilan uyarıları Premium planda etkinleşir.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }

                Section("Hatırlatmalar") {
                    Toggle("Son başvuru hatırlatması", isOn: $prefs.deadlineRemindersEnabled)
                    Stepper(
                        "Kala hatırlat: \(prefs.reminderDaysBefore) gün",
                        value: $prefs.reminderDaysBefore,
                        in: 1...30
                    )
                    .monospacedDigit()
                    .disabled(!prefs.deadlineRemindersEnabled)
                    Toggle("Yalnızca profilime uygunlar", isOn: $prefs.onlyMatchingProfile)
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
                            Text("Tercihleri kaydet").fontWeight(.semibold)
                        }
                    }
                    .disabled(saving)
                }
            } else {
                LoadingFailure(message: message ?? "Tercihler yüklenemedi.") {
                    Task { await load() }
                }
            }

            if let message, loaded {
                Section {
                    Label(message, systemImage: "checkmark.circle.fill")
                        .foregroundStyle(.secondary, .green)
                }
            }
        }
        .navigationTitle("Bildirim tercihleri")
        .navigationBarTitleDisplayMode(.inline)
        .sensoryFeedback(.success, trigger: saveCount)
        .task { await load() }
    }

    private func load() async {
        loading = true
        message = nil
        defer { loading = false }
        do {
            let res = try await account.portal.read(NotificationPrefsResponse.self, ["notifications", "preferences"])
            try Task.checkCancellation()
            prefs = res.preferences
            canInstantAlert = res.entitlements?.canInstantAlert ?? false
            loaded = true
        } catch {
            if !Task.isCancelled && !Portal.isCancelled(error) { message = Portal.message(for: error) }
        }
    }

    private func save() async {
        guard !saving else { return }
        saving = true
        message = nil
        defer { saving = false }
        let input = NotificationPrefsInput(
            emailEnabled: prefs.emailEnabled,
            instantNewAnnouncements: prefs.instantNewAnnouncements,
            deadlineRemindersEnabled: prefs.deadlineRemindersEnabled,
            reminderDaysBefore: prefs.reminderDaysBefore,
            onlyMatchingProfile: prefs.onlyMatchingProfile
        )
        do {
            let res = try await account.portal.write(
                NotificationPrefsResponse.self,
                ["notifications", "preferences"],
                method: "PUT",
                body: input
            )
            prefs = res.preferences
            saveCount += 1
            message = "Bildirim tercihleri kaydedildi."
        } catch {
            message = Portal.message(for: error)
        }
    }
}

struct SourceHealthView: View {
    @EnvironmentObject private var account: AccountStore
    @State private var status: SyncStatusResponse?
    @State private var failure: String?

    private func formatTransfer(_ ms: Int) -> String {
        if ms < 1000 { return "\(ms) ms" }
        let seconds = Double(ms) / 1000.0
        return "\(seconds.formatted(.number.precision(.fractionLength(1)))) sn"
    }

    var body: some View {
        List {
            if let summary = status?.liveSummary {
                Section("Canlı ilan havuzu") {
                    if let coverage = status?.coverageStatus {
                        let allCurrent = coverage == "current"
                        Label(
                            allCurrent ? "Tüm 6 resmî kaynak güncel" : "Kısmi kapsama uyarısı",
                            systemImage: allCurrent ? "checkmark.shield.fill" : "exclamationmark.triangle.fill"
                        )
                        .foregroundStyle(allCurrent ? .green : .orange)
                        .font(.subheadline.weight(.medium))
                    }
                    LabeledContent("Açık ilan", value: summary.openCount.formatted()).monospacedDigit()
                    LabeledContent("Toplam kayıt", value: summary.totalCount.formatted()).monospacedDigit()
                    LabeledContent("Öncelikli kontrol", value: "SBB & KK 1 dk")
                }
            }

            if let checkpoints = status?.checkpoints, !checkpoints.isEmpty {
                Section("Resmî kaynaklar (\(checkpoints.count))") {
                    ForEach(checkpoints) { cp in
                        let health = status?.sourceHealth?.first(where: { $0.source == cp.source })
                        let isHealthy = health?.isCurrent ?? (cp.lastError == nil)
                        let statusText = health?.statusLabel ?? (cp.lastError == nil ? "Sağlıklı" : "Uyarı")
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(cp.displayName).font(.headline)
                                Spacer()
                                Label(
                                    statusText,
                                    systemImage: isHealthy ? "checkmark.circle.fill" : "exclamationmark.triangle.fill"
                                )
                                .font(.caption.weight(.medium))
                                .foregroundStyle(isHealthy ? .green : .orange)
                            }
                            let openCount = cp.openPrimaryCount ?? cp.activeCount
                            if let scanned = cp.latestScannedCount {
                                Text("Açık ilan: \(openCount) · Son tarama: \(scanned)")
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                                    .monospacedDigit()
                            } else {
                                Text("Açık ilan: \(openCount)")
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                                    .monospacedDigit()
                            }
                            if let ingestTime = Portal.formatIstanbulTimestamp(cp.lastSuccessfulIngestAt) {
                                let transferPart = cp.lastTransferMs.map { " · \(formatTransfer($0))" } ?? ""
                                Text("Son tam aktarım: \(ingestTime)\(transferPart)")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                    .monospacedDigit()
                            }
                            if let age = health?.ageMinutes, age > 0, !isHealthy {
                                Text("Son başarılı aktarımdan beri \(age) dk geçti")
                                    .font(.caption)
                                    .foregroundStyle(.orange)
                                    .monospacedDigit()
                            }
                            if let err = cp.lastError, !err.isEmpty {
                                Text(err)
                                    .font(.caption)
                                    .foregroundStyle(.orange)
                            }
                        }
                        .padding(.vertical, 2)
                    }
                }
            }
        }
        .listStyle(.insetGrouped)
        .navigationTitle("Kaynak durumu")
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .overlay {
            if let failure {
                LoadingFailure(message: failure) { Task { await load() } }
            } else if status == nil {
                ProgressView("Kaynak durumu yükleniyor")
            }
        }
        .task { await load() }
    }

    private func load() async {
        failure = nil
        do {
            let res = try await account.portal.read(SyncStatusResponse.self, ["sync", "status"])
            try Task.checkCancellation()
            status = res
        } catch {
            if !Task.isCancelled && !Portal.isCancelled(error) { failure = Portal.message(for: error) }
        }
    }
}

struct DeleteAccountView: View {
    @EnvironmentObject private var account: AccountStore
    @Environment(\.dismiss) private var dismiss
    @State private var confirmation = ""
    @State private var asking = false
    @State private var working = false
    @State private var failure: String?

    var body: some View {
        Form {
            Section("Kalıcı silme") {
                Text("Hesabınız, profiliniz, kayıtlı ilanlarınız ve bildirim tercihleriniz silinir. Onaylamak için SIL yazın.")
                TextField("SIL", text: $confirmation)
                    .textInputAutocapitalization(.characters).autocorrectionDisabled()
                Button("Hesabımı ve verilerimi sil", role: .destructive) { asking = true }
                    .disabled(working || confirmation != "SIL")
                if let failure { Text(failure).foregroundStyle(.red) }
                if working { ProgressView() }
            }
        }
        .navigationTitle("Hesabı sil")
        .navigationBarTitleDisplayMode(.inline)
        .confirmationDialog("Hesap kalıcı olarak silinsin mi?", isPresented: $asking, titleVisibility: .visible) {
            Button("Kalıcı olarak sil", role: .destructive) { Task { await removeAccount() } }
            Button("Vazgeç", role: .cancel) {}
        }
    }

    private func removeAccount() async {
        guard !working, confirmation == "SIL" else { return }
        working = true
        failure = nil
        defer { working = false }
        do {
            let response = try await account.portal.write(
                DeletionResponse.self,
                ["account"],
                method: "DELETE",
                body: DeletionInput(confirm: confirmation)
            )
            guard response.deleted else {
                failure = "Hesap silme tamamlanamadı. Tekrar deneyin."
                return
            }
            account.setUser(nil)
            await DeadlineNotifications.clearAll()
            dismiss()
        } catch { failure = Portal.message(for: error) }
    }
}
