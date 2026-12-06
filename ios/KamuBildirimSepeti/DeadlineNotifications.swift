import Foundation
import UserNotifications

@MainActor
enum DeadlineNotifications {
    private static let prefix = "kbs-deadline-"

    static func requestAuthorization() async -> Bool {
        do {
            return try await UNUserNotificationCenter.current()
                .requestAuthorization(options: [.alert, .sound, .badge])
        } catch {
            return false
        }
    }

    static func clearAll() async {
        let center = UNUserNotificationCenter.current()
        let pending = await center.pendingNotificationRequests()
        let ids = pending.map(\.identifier).filter { $0.hasPrefix(prefix) }
        if !ids.isEmpty {
            center.removePendingNotificationRequests(withIdentifiers: ids)
        }
    }

    static func sync(entries: [SavedEntry], enabled: Bool) async {
        await clearAll()
        guard enabled else { return }

        let center = UNUserNotificationCenter.current()
        let settings = await center.notificationSettings()
        let status = settings.authorizationStatus
        guard status == .authorized || status == .provisional else { return }

        let now = Date()
        let calendar = Announcement.applicationCalendar
        let targets = entries
            .compactMap { entry -> (entry: SavedEntry, deadline: Date)? in
                guard entry.applicationProgress != .applied,
                      entry.announcement.cancellationUrl == nil,
                      let deadline = entry.announcement.upcomingDeadline(on: now) else {
                    return nil
                }
                return (entry, deadline)
            }
            .sorted { $0.deadline < $1.deadline }
            .prefix(18)

        let schedules: [(offset: Int, hour: Int)] = [(3, 10), (1, 10), (0, 9)]
        for target in targets {
            for schedule in schedules {
                guard let day = calendar.date(byAdding: .day, value: -schedule.offset, to: target.deadline) else {
                    continue
                }
                var components = calendar.dateComponents([.year, .month, .day], from: day)
                components.calendar = calendar
                components.timeZone = calendar.timeZone
                components.hour = schedule.hour
                components.minute = 0
                components.second = 0

                guard let triggerDate = calendar.date(from: components), triggerDate > now else {
                    continue
                }

                let content = UNMutableNotificationContent()
                content.title = schedule.offset == 0
                    ? "Bugün son başvuru günü"
                    : "Son başvuruya \(schedule.offset) gün kaldı"
                content.body = "\(target.entry.announcement.title) (\(target.entry.announcement.institution))"
                content.sound = .default
                content.userInfo = ["announcementId": target.entry.id]

                let identifier = "\(prefix)\(target.entry.id)-\(schedule.offset)d"
                let trigger = UNCalendarNotificationTrigger(dateMatching: components, repeats: false)
                let request = UNNotificationRequest(identifier: identifier, content: content, trigger: trigger)
                try? await center.add(request)
            }
        }
    }
}
