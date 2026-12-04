import SwiftUI

@main
@MainActor
struct KamuBildirimSepetiApp: App {
    @StateObject private var account = AccountStore()

    var body: some Scene {
        WindowGroup {
            TabView {
                NavigationStack { FeedView() }
                    .tabItem { Label("İlanlar", systemImage: "list.bullet.rectangle") }
                NavigationStack { SavedView() }
                    .tabItem { Label("Kayıtlı", systemImage: "bookmark") }
                NavigationStack { AccountView() }
                    .tabItem { Label("Hesap", systemImage: "person.crop.circle") }
            }
            .environmentObject(account)
            .tint(.accentColor)
            .environment(\.locale, Locale(identifier: "tr_TR"))
            .task { await account.refresh() }
        }
    }
}

@MainActor
final class AccountStore: ObservableObject {
    @Published private(set) var user: AccountUser?
    @Published private(set) var savedChanges = 0
    let portal = Portal()

    func refresh() async {
        do {
            let state = try await portal.read(SessionResponse.self, ["auth", "me"])
            user = state.user
        } catch { /* A transient connection error preserves the current session. */ }
    }

    func setUser(_ user: AccountUser?) {
        self.user = user
        updateSaved()
    }

    func updateSaved() { savedChanges += 1 }
}

struct LoadingFailure: View {
    let message: String
    let retry: () -> Void

    var body: some View {
        ContentUnavailableView {
            Label("Bağlantı sorunu", systemImage: "wifi.exclamationmark")
        } description: {
            Text(message)
        } actions: {
            Button("Tekrar dene", action: retry).buttonStyle(.bordered)
        }
    }
}
