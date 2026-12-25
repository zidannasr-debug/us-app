import WidgetKit
import SwiftUI

// The "together for" counter on the Home Screen and the Lock Screen.
// The app leaves the date and the two names in the shared box (group.com.naser.us); the number grows by itself

struct Us {
    var since: Date?
    var me = "", partner = "", ar = true

    static func read() -> Us {
        let d = UserDefaults(suiteName: "group.com.naser.us")
        var u = Us()
        if let s = d?.string(forKey: "since"), let ms = Double(s) { u.since = Date(timeIntervalSince1970: ms / 1000) }
        u.me = d?.string(forKey: "me") ?? ""
        u.partner = d?.string(forKey: "partner") ?? ""
        u.ar = (d?.string(forKey: "lang") ?? "ar") != "en"
        return u
    }
    static let sample = Us(since: Date(timeIntervalSinceNow: -1000 * 86400), me: "Us", partner: "", ar: true)

    func days(_ now: Date) -> Int { since.map { max(0, Int(now.timeIntervalSince($0) / 86400)) } ?? 0 }
    // يوم، يومين، 3 أيام، 11 يوم
    func dayWord(_ n: Int) -> String { ar ? ((3...10).contains(n) ? "أيام" : "يوم") : (n == 1 ? "day" : "days") }
    var title: String { ar ? "بقالنا مع بعض" : "Together for" }
    var open: String { ar ? "افتح Us مرة" : "Open Us once" }
    var names: String { partner.isEmpty ? me : "\(me) ✦ \(partner)" }
    // 7 years, 11 months and 13 days
    func parts(_ now: Date) -> String {
        guard let s = since else { return "" }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(secondsFromGMT: 7200) ?? .current // the counter starts at midnight in Egypt, on both phones
        let c = cal.dateComponents([.year, .month, .day], from: s, to: now), y = c.year ?? 0, m = c.month ?? 0, d = c.day ?? 0
        func say(_ n: Int, _ one: String, _ two: String, _ few: String, _ e: String) -> String? {
            if n == 0 { return nil }
            if !ar { return "\(n) \(e)\(n == 1 ? "" : "s")" }
            return n == 1 ? one : n == 2 ? two : "\(n) \(n <= 10 ? few : one)"
        }
        return [say(y, "سنة", "سنتين", "سنين", "year"), say(m, "شهر", "شهرين", "شهور", "month"), say(d, "يوم", "يومين", "أيام", "day")].compactMap { $0 }.joined(separator: ar ? " و" : ", ")
    }
}

struct Moment: TimelineEntry { let date: Date; let us: Us }

struct Clock: TimelineProvider {
    func placeholder(in context: Context) -> Moment { Moment(date: Date(), us: .sample) }
    func getSnapshot(in context: Context, completion: @escaping (Moment) -> Void) {
        let u = Us.read()
        completion(Moment(date: Date(), us: u.since == nil && context.isPreview ? .sample : u))
    }
    // one picture now and one for each of the next days, at the moment the number changes
    func getTimeline(in context: Context, completion: @escaping (Timeline<Moment>) -> Void) {
        let u = Us.read(), now = Date()
        var list = [Moment(date: now, us: u)]
        if let s = u.since {
            let n = u.days(now)
            for i in 1...7 { list.append(Moment(date: s.addingTimeInterval(Double(n + i) * 86400 + 1), us: u)) }
        }
        completion(Timeline(entries: list, policy: .atEnd))
    }
}

struct Star: Shape { // the four-point star of the app's icon
    func path(in r: CGRect) -> Path {
        let c = CGPoint(x: r.midX, y: r.midY), k = min(r.width, r.height) / 2, q = k * 0.13
        var p = Path()
        p.move(to: CGPoint(x: c.x, y: c.y - k))
        p.addQuadCurve(to: CGPoint(x: c.x + k, y: c.y), control: CGPoint(x: c.x + q, y: c.y - q))
        p.addQuadCurve(to: CGPoint(x: c.x, y: c.y + k), control: CGPoint(x: c.x + q, y: c.y + q))
        p.addQuadCurve(to: CGPoint(x: c.x - k, y: c.y), control: CGPoint(x: c.x - q, y: c.y + q))
        p.addQuadCurve(to: CGPoint(x: c.x, y: c.y - k), control: CGPoint(x: c.x - q, y: c.y - q))
        return p
    }
}

struct Night: View { // black with a few small stars, like the app
    let dots: [(CGFloat, CGFloat, CGFloat, Double)] = [(0.1, 0.16, 1.6, 0.7), (0.24, 0.07, 1.1, 0.45), (0.41, 0.2, 1, 0.35), (0.62, 0.09, 1.4, 0.55), (0.07, 0.52, 1.1, 0.35), (0.93, 0.46, 1.5, 0.5), (0.86, 0.72, 1, 0.35), (0.16, 0.84, 1.4, 0.45), (0.52, 0.93, 1.1, 0.35), (0.8, 0.92, 1.3, 0.45)]
    var body: some View {
        GeometryReader { g in
            ZStack {
                LinearGradient(colors: [Color(white: 0.15), .black], startPoint: .top, endPoint: .bottom)
                ForEach(0..<dots.count, id: \.self) { i in
                    Circle().fill(.white.opacity(dots[i].3)).frame(width: dots[i].2, height: dots[i].2).position(x: g.size.width * dots[i].0, y: g.size.height * dots[i].1)
                }
            }
        }
    }
}

struct Counter: View {
    @Environment(\.widgetFamily) private var real
    let m: Moment
    var as_: WidgetFamily? = nil // only for drawing it outside a widget, to look at it
    var family: WidgetFamily { as_ ?? real }
    var n: Int { m.us.days(m.date) }
    var number: some View { Text(String(n)).font(.system(size: family == .systemMedium ? 60 : 50, weight: .heavy, design: .rounded)).minimumScaleFactor(0.5).lineLimit(1).foregroundColor(.white).shadow(color: .white.opacity(0.25), radius: 10) }

    @ViewBuilder var body: some View {
        switch family {
        case .accessoryInline:
            Text(m.us.since == nil ? "Us" : "✦ \(n) \(m.us.dayWord(n))")
        case .accessoryCircular:
            VStack(spacing: 0) {
                Star().frame(width: 9, height: 9)
                Text(m.us.since == nil ? "Us" : String(n)).font(.system(size: 17, weight: .bold, design: .rounded)).minimumScaleFactor(0.5).lineLimit(1)
                if m.us.since != nil { Text(m.us.dayWord(n)).font(.system(size: 10, weight: .medium)) }
            }
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Text(m.us.since == nil ? "Us" : m.us.names).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                Text(m.us.since == nil ? m.us.open : "\(n) \(m.us.dayWord(n))").font(.system(size: 20, weight: .bold, design: .rounded)).lineLimit(1)
                if m.us.since != nil { Text(m.us.parts(m.date)).font(.system(size: 11)).lineLimit(1).minimumScaleFactor(0.7).opacity(0.8) }
            }.frame(maxWidth: .infinity, alignment: .leading)
        default:
            VStack(spacing: family == .systemMedium ? 2 : 1) {
                HStack(spacing: 5) {
                    Star().fill(.white).frame(width: 12, height: 12).shadow(color: .white.opacity(0.8), radius: 4)
                    Text(m.us.title).font(.system(size: 13, weight: .semibold)).foregroundColor(.white.opacity(0.65))
                }
                if m.us.since == nil { Text(m.us.open).font(.system(size: 17, weight: .bold)).foregroundColor(.white).padding(.top, 10) }
                else {
                    number
                    Text(m.us.dayWord(n)).font(.system(size: 15, weight: .semibold)).foregroundColor(.white.opacity(0.75))
                    if family == .systemMedium { Text(m.us.parts(m.date)).font(.system(size: 13)).foregroundColor(.white.opacity(0.55)).padding(.top, 3) }
                }
                if family == .systemMedium, !m.us.names.isEmpty { Text(m.us.names).font(.system(size: 14, weight: .semibold)).foregroundColor(.white).padding(.top, 5) }
            }
        }
    }
}

struct Framed: ViewModifier {
    let us: Us
    func body(content: Content) -> some View {
        let c = content.environment(\.layoutDirection, us.ar ? .rightToLeft : .leftToRight)
        if #available(iOS 17.0, *) { return AnyView(c.containerBackground(for: .widget) { Night() }) }
        return AnyView(c.frame(maxWidth: .infinity, maxHeight: .infinity).padding(8).background(Night()))
    }
}

struct UsCounter: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "UsCounter", provider: Clock()) { m in Counter(m: m).modifier(Framed(us: m.us)) }
            .configurationDisplayName("Us")
            .description("بقالنا مع بعض")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

#if !LOOK
@main
struct UsWidgets: WidgetBundle { var body: some Widget { UsCounter() } }
#endif
