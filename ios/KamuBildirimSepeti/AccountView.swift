import SwiftUI

struct AccountView: View {
    @EnvironmentObject private var account: AccountStore
    @State private var creating = false
    @State private var email = ""
    @State private var password = ""
    @State private var acceptedTerms = false
    @State private var acceptedPrivacy = false
    @State private var working = false
    @State private var failure: String?

    var body: some View {
        Form {
            if let user = account.user {
                Section("Oturum") {
                    if let fullName = user.fullName, !fullName.isEmpty { Text(fullName).font(.headline) }
                    Text(user.email)
                    NavigationLink("Aday profili") { ProfileView() }
                }
                Section {
                    Button("Çıkış yap") { Task { await logout() } }.disabled(working)
                    NavigationLink("Hesabı sil") { DeleteAccountView() }
                        .foregroundStyle(.red)
                }
            } else {
                Section(creating ? "Hesap oluştur" : "Giriş yap") {
                    TextField("E-posta", text: $email)
                        .keyboardType(.emailAddress).textContentType(.emailAddress)
                        .textInputAutocapitalization(.never).autocorrectionDisabled()
                    SecureField("Parola", text: $password)
                        .textContentType(creating ? .newPassword : .password)
                    if creating {
                        Toggle("Kullanım koşullarını kabul ediyorum", isOn: $acceptedTerms)
                        Toggle("Gizlilik politikasını okudum", isOn: $acceptedPrivacy)
                    }
                    Button(creating ? "Hesap oluştur" : "Giriş yap") { Task { await signIn() } }
                        .disabled(working || email.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ||
                                  password.isEmpty || (creating && !(acceptedTerms && acceptedPrivacy)))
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
            Section("Yasal bilgiler") {
                Text("Kamu Bildirim Sepeti bağımsız bir platformdur.\n\n" + Portal.bindingNotice)
                    .foregroundStyle(.secondary)
                Link("Gizlilik politikası", destination: Portal.baseURL.appendingPathComponent("gizlilik-politikasi"))
                Link("Kullanım koşulları", destination: Portal.baseURL.appendingPathComponent("kullanim-kosullari"))
            }
        }
        .navigationTitle("Hesap")
    }

    private func signIn() async {
        guard !working else { return }
        working = true
        failure = nil
        defer { working = false; password = "" }
        let normalizedEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        do {
            let response: CredentialsResponse
            if creating {
                let input = RegistrationInput(email: normalizedEmail, password: password,
                                              acceptedTerms: acceptedTerms, acceptedPrivacy: acceptedPrivacy)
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

struct ProfileView: View {
    @EnvironmentObject private var account: AccountStore
    @State private var education = ""
    @State private var scoreType = ""
    @State private var score = ""
    @State private var city = ""
    @State private var loading = true
    @State private var saving = false
    @State private var loaded = false
    @State private var message: String?

    var body: some View {
        Form {
            if loading { ProgressView("Profil yükleniyor") }
            if loaded {
                Section("Öğrenim ve puan") {
                    Picker("Öğrenim düzeyi", selection: $education) {
                        Text("Seçilmedi").tag("")
                        Text("Ortaöğretim").tag("ortaogretim")
                        Text("Ön lisans").tag("onlisans")
                        Text("Lisans").tag("lisans")
                    }
                    Picker("Puan türü", selection: $scoreType) {
                        Text("Seçilmedi").tag("")
                        ForEach(["P3", "P93", "P94"], id: \.self) { Text($0).tag($0) }
                    }
                    TextField("KPSS puanı", text: $score).keyboardType(.decimalPad)
                    TextField("İkamet ili", text: $city).textInputAutocapitalization(.words)
                }
                Button("Profili kaydet") { Task { await save() } }.disabled(saving)
            } else if !loading {
                Button("Tekrar dene") { Task { await load() } }
            }
            if let message { Text(message).foregroundStyle(.secondary) }
        }
        .navigationTitle("Aday profili")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
    }

    private func load() async {
        loading = true
        message = nil
        defer { loading = false }
        do {
            let response = try await account.portal.read(ProfileResponse.self, ["profile"])
            education = response.profile?.educationLevel ?? ""
            scoreType = response.profile?.kpssScoreType ?? ""
            score = response.profile?.kpssScore.map { $0.formatted(.number.grouping(.never)) } ?? ""
            city = response.profile?.residenceCity ?? ""
            loaded = true
        } catch { if !Task.isCancelled { message = Portal.message(for: error) } }
    }

    private func save() async {
        guard !saving else { return }
        let rawScore = score.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: ",", with: ".")
        let value = Double(rawScore)
        if !rawScore.isEmpty && (value == nil || !(0...100).contains(value ?? -1)) {
            message = "KPSS puanı 0 ile 100 arasında olmalı."
            return
        }
        saving = true
        message = nil
        defer { saving = false }
        let trimmedCity = city.trimmingCharacters(in: .whitespacesAndNewlines)
        let input = ProfileInput(educationLevel: education.isEmpty ? nil : education,
                                 kpssScoreType: scoreType.isEmpty ? nil : scoreType, kpssScore: value,
                                 residenceCity: trimmedCity.isEmpty ? nil : trimmedCity)
        do {
            _ = try await account.portal.write(ProfileResponse.self, ["profile"], method: "PUT", body: input)
            message = "Profil kaydedildi."
        } catch { message = Portal.message(for: error) }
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
            let response = try await account.portal.write(DeletionResponse.self, ["account"], method: "DELETE",
                                                          body: DeletionInput(confirm: confirmation))
            guard response.deleted else {
                failure = "Hesap silme tamamlanamadı. Tekrar deneyin."
                return
            }
            account.setUser(nil)
            dismiss()
        } catch { failure = Portal.message(for: error) }
    }
}
