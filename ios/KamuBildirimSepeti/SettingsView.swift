import SwiftUI

struct SettingsView: View {
    private enum Field { case email, password }

    @EnvironmentObject private var account: AccountStore
    @AppStorage("kbs.appearance") private var appearanceRaw = AppAppearance.system.rawValue
    @AppStorage("kbs.defaultStatus") private var defaultStatus = FeedFilter.open.rawValue
    @AppStorage("kbs.defaultSource") private var defaultSource = "hepsi"
    @AppStorage("kbs.defaultInterviewFree") private var defaultInterviewFree = false

    @FocusState private var focusedField: Field?
    @State private var creating = false
    @State private var email = ""
    @State private var password = ""
    @State private var acceptedTerms = false
    @State private var acceptedPrivacy = false
    @State private var working = false
    @State private var confirmLogout = false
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
        let short = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0.3.1"
        let build = Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "4"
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
                        }
                    }
                    .padding(.vertical, 4)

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
                    NavigationLink {
                        NotificationPreferencesView()
                    } label: {
                        Label("Bildirim tercihleri", systemImage: "bell.badge")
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
        } catch { failure = Portal.message(for: error) }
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

    var body: some View {
        List {
            if let summary = status?.liveSummary {
                Section("Canlı ilan havuzu") {
                    LabeledContent("Açık ilan", value: summary.openCount.formatted()).monospacedDigit()
                    LabeledContent("Toplam kayıt", value: summary.totalCount.formatted()).monospacedDigit()
                }
            }

            if let checkpoints = status?.checkpoints, !checkpoints.isEmpty {
                Section("Resmî kaynaklar") {
                    ForEach(checkpoints) { cp in
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(cp.displayName).font(.headline)
                                Spacer()
                                Label(
                                    cp.lastError == nil ? "Sağlıklı" : "Uyarı",
                                    systemImage: cp.lastError == nil ? "checkmark.circle.fill" : "exclamationmark.triangle.fill"
                                )
                                .font(.caption.weight(.medium))
                                .foregroundStyle(cp.lastError == nil ? .green : .orange)
                            }
                            Text("Aktif ilan: \(cp.activeCount)")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                                .monospacedDigit()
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
            dismiss()
        } catch { failure = Portal.message(for: error) }
    }
}
