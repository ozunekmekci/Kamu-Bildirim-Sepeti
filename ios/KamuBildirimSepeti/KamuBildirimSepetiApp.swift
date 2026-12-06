import SwiftUI

enum AppTab: Hashable {
    case feed
    case saved
    case profile
    case settings
}

enum AppAppearance: String, CaseIterable {
    case system
    case light
    case dark

    var title: String {
        switch self {
        case .system: "Sistem"
        case .light: "Açık"
        case .dark: "Koyu"
        }
    }

    var colorScheme: ColorScheme? {
        switch self {
        case .system: nil
        case .light: .light
        case .dark: .dark
        }
    }
}

@main
@MainActor
struct KamuBildirimSepetiApp: App {
    @StateObject private var account = AccountStore()
    @State private var selectedTab: AppTab = .feed
    @AppStorage("kbs.appearance") private var appearanceRaw = AppAppearance.system.rawValue

    private var appearance: AppAppearance {
        AppAppearance(rawValue: appearanceRaw) ?? .system
    }

    var body: some Scene {
        WindowGroup {
            TabView(selection: $selectedTab) {
                NavigationStack {
                    FeedView(onOpenSettings: { selectedTab = .settings })
                }
                .tabItem { Label("İlanlar", systemImage: "list.bullet.rectangle") }
                .tag(AppTab.feed)

                NavigationStack {
                    SavedView(onOpenSettings: { selectedTab = .settings })
                }
                .tabItem { Label("Kayıtlı", systemImage: "bookmark") }
                .badge(account.savedCount)
                .tag(AppTab.saved)

                NavigationStack {
                    ProfileView(onOpenSettings: { selectedTab = .settings })
                }
                .tabItem { Label("Profil", systemImage: "person.text.rectangle") }
                .tag(AppTab.profile)

                NavigationStack {
                    SettingsView()
                }
                .tabItem { Label("Ayarlar", systemImage: "gearshape") }
                .tag(AppTab.settings)
            }
            .environmentObject(account)
            .tint(.accentColor)
            .preferredColorScheme(appearance.colorScheme)
            .environment(\.locale, Locale(identifier: "tr_TR"))
            .task { await account.refresh() }
        }
    }
}

@MainActor
final class AccountStore: ObservableObject {
    @Published private(set) var user: AccountUser?
    @Published private(set) var savedIds: Set<String> = []
    @Published private(set) var savedChanges = 0
    let portal = Portal()

    var savedCount: Int { savedIds.count }

    func refresh() async {
        do {
            let state = try await portal.read(SessionResponse.self, ["auth", "me"])
            user = state.user
            if state.user != nil {
                await refreshSavedIds()
            } else {
                savedIds = []
                LocalCache.remove(key: "saved")
                await DeadlineNotifications.clearAll()
            }
        } catch { /* A transient connection error preserves the current session. */ }
    }

    func refreshSavedIds() async {
        guard user != nil else {
            savedIds = []
            return
        }
        do {
            let response = try await portal.read(SavedResponse.self, ["saved"])
            LocalCache.save(response, key: "saved")
            let ids = response.savedIds ?? response.items.map(\.id)
            savedIds = Set(ids)
            let enabled = UserDefaults.standard.bool(forKey: "kbs.localDeadlineNotifications")
            await DeadlineNotifications.sync(entries: response.items, enabled: enabled)
        } catch { /* Preserve cached ids on transient read error. */ }
    }

    func setUser(_ user: AccountUser?) {
        self.user = user
        if user == nil {
            savedIds = []
            LocalCache.remove(key: "saved")
            Task { await DeadlineNotifications.clearAll() }
        } else {
            Task { await refreshSavedIds() }
        }
        updateSaved()
    }

    func markSaved(id: String, isSaved: Bool) {
        if isSaved {
            savedIds.insert(id)
        } else {
            savedIds.remove(id)
        }
    }

    func toggleSaved(announcementId: String) async throws -> Bool {
        let currentlySaved = savedIds.contains(announcementId)
        if currentlySaved {
            _ = try await portal.delete(
                RemoveResponse.self,
                ["saved"],
                query: [URLQueryItem(name: "announcementId", value: announcementId)]
            )
            savedIds.remove(announcementId)
        } else {
            _ = try await portal.write(
                SaveResponse.self,
                ["saved"],
                body: SavedChange(announcementId: announcementId)
            )
            savedIds.insert(announcementId)
        }
        updateSaved()
        return !currentlySaved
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
