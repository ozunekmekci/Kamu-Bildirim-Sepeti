import SwiftUI

enum AppTab: Hashable {
    case feed
    case saved
    case account
}

@main
@MainActor
struct KamuBildirimSepetiApp: App {
    @StateObject private var account = AccountStore()
    @State private var selectedTab: AppTab = .feed

    var body: some Scene {
        WindowGroup {
            TabView(selection: $selectedTab) {
                NavigationStack {
                    FeedView(onOpenAccount: { selectedTab = .account })
                }
                .tabItem { Label("İlanlar", systemImage: "list.bullet.rectangle") }
                .tag(AppTab.feed)

                NavigationStack {
                    SavedView(onOpenAccount: { selectedTab = .account })
                }
                .tabItem { Label("Kayıtlı", systemImage: "bookmark") }
                .tag(AppTab.saved)

                NavigationStack {
                    AccountView()
                }
                .tabItem { Label("Hesap", systemImage: "person.crop.circle") }
                .tag(AppTab.account)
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
            Button("Tekrar dene", action: retry)
                .buttonStyle(.borderedProminent)
        }
    }
}
