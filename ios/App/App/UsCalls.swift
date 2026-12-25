import UIKit
import CallKit
import PushKit

// Rings like a normal phone call, even when the app is closed.
// The other phone's call reaches us as a special Apple push ("VoIP push"); iOS then shows its own full call screen.
// The call itself runs inside the app's page, so once you answer and the page takes over, the phone's call screen steps aside.
final class UsCalls: NSObject {
    static let shared = UsCalls()
    weak var plugin: UsNative?
    private let provider: CXProvider
    private var registry: PKPushRegistry?
    private var token: String?
    private struct Ring { var kind: String; var no: URL?; var auth: String?; var answered = false; var timer: Timer? }
    private var rings: [UUID: Ring] = [:]
    private var early: [String: Any]? // answered before the page was there to hear it

    private override init() {
        let c = CXProviderConfiguration()
        c.supportsVideo = true
        c.maximumCallGroups = 1
        c.maximumCallsPerCallGroup = 1
        c.supportedHandleTypes = [.generic]
        c.includesCallsInRecents = false
        provider = CXProvider(configuration: c)
        super.init()
        provider.setDelegate(self, queue: nil)
    }

    // as soon as the app starts, also when iOS starts it just for a call
    func start() {
        let r = PKPushRegistry(queue: .main)
        r.delegate = self
        r.desiredPushTypes = [.voIP]
        registry = r
    }
    // this phone's address for calls: the page saves it next to the ordinary notifications' one
    private func tellToken() { if let t = token { plugin?.notifyListeners("voipToken", data: ["value": t], retainUntilConsumed: true) } }
    func catchUp() {
        tellToken()
        if let e = early { early = nil; plugin?.notifyListeners("callAnswered", data: e, retainUntilConsumed: true) }
    }

    private func end(_ id: UUID, _ why: CXCallEndedReason) {
        rings[id]?.timer?.invalidate()
        rings[id] = nil
        provider.reportCall(with: id, endedAt: Date(), reason: why)
    }
    // the page is running the call now
    func taken(_ s: String?) { DispatchQueue.main.async { if let id = UUID(uuidString: s ?? ""), self.rings[id] != nil { self.end(id, .answeredElsewhere) } } }
    // the other one hung up before you answered
    func stop(_ s: String?) { DispatchQueue.main.async { if let id = UUID(uuidString: s ?? ""), self.rings[id] != nil { self.end(id, .remoteEnded) } } }

    // "decline" while the app is closed: the page may not be running, so the phone tells the server itself
    private func sayNo(_ r: Ring) {
        guard let url = r.no else { return }
        var q = URLRequest(url: url)
        q.httpMethod = "POST"
        if let a = r.auth { q.setValue("Bearer " + a, forHTTPHeaderField: "Authorization"); q.setValue(a, forHTTPHeaderField: "apikey") }
        let bg = UIApplication.shared.beginBackgroundTask(expirationHandler: nil)
        URLSession.shared.dataTask(with: q) { _, _, _ in DispatchQueue.main.async { UIApplication.shared.endBackgroundTask(bg) } }.resume()
    }
}

extension UsCalls: PKPushRegistryDelegate {
    func pushRegistry(_ registry: PKPushRegistry, didUpdate pushCredentials: PKPushCredentials, for type: PKPushType) {
        token = pushCredentials.token.map { String(format: "%02x", $0) }.joined()
        tellToken()
    }
    func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) { token = nil }

    // iOS closes an app that gets this push and doesn't show a call, so every one of them is reported
    func pushRegistry(_ registry: PKPushRegistry, didReceiveIncomingPushWith payload: PKPushPayload, for type: PKPushType, completion: @escaping () -> Void) {
        let p = payload.dictionaryPayload
        let id = UUID(uuidString: p["id"] as? String ?? "") ?? UUID()
        let stop = p["what"] as? String == "stop"
        let kind = p["kind"] as? String ?? "audio"
        let name = p["name"] as? String ?? "Us"
        let up = CXCallUpdate()
        up.remoteHandle = CXHandle(type: .generic, value: name)
        up.localizedCallerName = name
        up.hasVideo = true // answering from the lock screen then opens the app, where the call runs
        up.supportsHolding = false
        up.supportsGrouping = false
        up.supportsUngrouping = false
        up.supportsDTMF = false
        if !stop, rings[id] == nil { rings[id] = Ring(kind: kind, no: (p["no"] as? String).flatMap { URL(string: $0) }, auth: p["auth"] as? String) }
        provider.reportNewIncomingCall(with: id, update: up) { err in
            DispatchQueue.main.async {
                if stop { self.end(id, .remoteEnded) }
                else if err != nil { if (err as NSError?)?.code != CXErrorCodeIncomingCallError.callUUIDAlreadyExists.rawValue { self.rings[id] = nil } }
                else {
                    self.rings[id]?.timer = Timer.scheduledTimer(withTimeInterval: 45, repeats: false) { [weak self] _ in if self?.rings[id]?.answered == false { self?.end(id, .unanswered) } }
                }
                completion()
            }
        }
    }
}

extension UsCalls: CXProviderDelegate {
    func providerDidReset(_ provider: CXProvider) { rings.values.forEach { $0.timer?.invalidate() }; rings = [:] }

    func provider(_ provider: CXProvider, perform action: CXAnswerCallAction) {
        let id = action.callUUID
        guard rings[id] != nil else { action.fail(); return }
        rings[id]?.answered = true
        let what: [String: Any] = ["id": id.uuidString.lowercased(), "kind": rings[id]?.kind ?? "audio"]
        if let p = plugin { p.notifyListeners("callAnswered", data: what, retainUntilConsumed: true) } else { early = what }
        action.fulfill()
        // the page should take the call within seconds; if it never does, don't leave a dead call on the screen
        rings[id]?.timer?.invalidate()
        rings[id]?.timer = Timer.scheduledTimer(withTimeInterval: 40, repeats: false) { [weak self] _ in self?.end(id, .failed) }
    }
    func provider(_ provider: CXProvider, perform action: CXEndCallAction) {
        let id = action.callUUID
        if let r = rings[id] {
            r.timer?.invalidate()
            if !r.answered { sayNo(r) }
            rings[id] = nil
            plugin?.notifyListeners("callEnded", data: ["id": id.uuidString.lowercased()], retainUntilConsumed: false)
        }
        action.fulfill()
    }
}
