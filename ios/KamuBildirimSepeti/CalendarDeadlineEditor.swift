import EventKit
import EventKitUI
import SwiftUI

struct CalendarDeadline: Identifiable {
    let announcement: Announcement
    let start: Date
    let end: Date

    var id: String { announcement.id }

    init?(announcement: Announcement) {
        guard let deadline = announcement.upcomingDeadline() else { return nil }
        let day = Announcement.applicationCalendar.dateComponents([.year, .month, .day], from: deadline)
        // Preserve the announced date as an all-day event in the device's time zone.
        let calendar = Calendar(identifier: .gregorian)
        guard let start = calendar.date(from: day),
              let end = calendar.date(byAdding: .day, value: 1, to: start) else { return nil }
        self.announcement = announcement
        self.start = start
        self.end = end
    }
}

struct CalendarDeadlineEditor: UIViewControllerRepresentable {
    let deadline: CalendarDeadline
    let store: EKEventStore
    let existingEvent: EKEvent?
    let onDismiss: (String?) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(onDismiss: onDismiss)
    }

    func makeUIViewController(context: Context) -> EKEventEditViewController {
        let controller = EKEventEditViewController()
        let announcement = deadline.announcement
        let event = existingEvent ?? EKEvent(eventStore: store)
        if existingEvent == nil {
            event.title = "\(announcement.title) (son başvuru)"
            event.url = announcement.shareURL
            event.notes = "\(announcement.institution)\n\nSon başvuru saatini resmî ilandan kontrol edin.\n\(Portal.bindingNotice)"
        }
        event.isAllDay = true
        event.startDate = deadline.start
        event.endDate = deadline.end

        controller.eventStore = store
        controller.event = event
        controller.editViewDelegate = context.coordinator
        return controller
    }

    func updateUIViewController(_ controller: EKEventEditViewController, context: Context) {}

    final class Coordinator: NSObject, EKEventEditViewDelegate {
        let onDismiss: (String?) -> Void

        init(onDismiss: @escaping (String?) -> Void) {
            self.onDismiss = onDismiss
        }

        func eventEditViewController(
            _ controller: EKEventEditViewController,
            didCompleteWith action: EKEventEditViewAction
        ) {
            onDismiss(action == .saved ? controller.event?.eventIdentifier : nil)
        }
    }
}
