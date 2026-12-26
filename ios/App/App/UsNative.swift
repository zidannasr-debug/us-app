import UIKit
import Capacitor
import PhotosUI
import AVFoundation
import UniformTypeIdentifiers
import Network

// The things only the phone itself can do: pick a photo or video (and make the video smaller), share, keep the backup,
// feed the widget, and ring like a real phone call (UsCalls.swift). The page calls it as Capacitor.Plugins.UsNative

private final class Once { var done = false }
private final class Told { var at = -1.0 }

class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(UsNative())
    }
}

@objc(UsNative)
public class UsNative: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "UsNative"
    public let jsName = "UsNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pick", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "backupList", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "backupFetch", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "backupWrite", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "backupDelete", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "backupShare", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "widget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "callTaken", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "callStop", returnType: CAPPluginReturnPromise)
    ]
    private var pickCall: CAPPluginCall?
    private var progress: Timer?
    private var working = false // something was chosen and is being prepared

    override public func load() {
        UsCalls.shared.plugin = self
        UsCalls.shared.catchUp()
    }

    // ---------- helpers ----------
    // our own temporary folder, emptied before each new use
    private var tempDir: URL {
        let d = FileManager.default.temporaryDirectory.appendingPathComponent("us", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }
    private func temp(_ name: String) -> URL { tempDir.appendingPathComponent(name.replacingOccurrences(of: "/", with: "-")) }
    private func emptyTemp() { try? FileManager.default.removeItem(at: tempDir) }

    // ---------- a photo or a video ----------
    @objc func pick(_ call: CAPPluginCall) {
        let camera = call.getString("source") == "camera"
        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController else { call.reject("busy"); return }
            if let old = self.pickCall {
                // still choosing, or still making the last video smaller
                if vc.presentedViewController != nil || self.working { call.reject("busy"); return }
                old.reject("cancelled")
            }
            self.emptyTemp()
            self.pickCall = call
            if camera, UIImagePickerController.isSourceTypeAvailable(.camera) {
                let p = UIImagePickerController()
                p.sourceType = .camera
                p.mediaTypes = [UTType.image.identifier, UTType.movie.identifier]
                p.videoQuality = .typeHigh
                p.videoMaximumDuration = 180
                p.delegate = self
                vc.present(p, animated: true)
            } else {
                var c = PHPickerConfiguration()
                c.selectionLimit = 1
                c.filter = .any(of: [.images, .videos])
                c.preferredAssetRepresentationMode = .current // as it is: we make it smaller ourselves
                let p = PHPickerViewController(configuration: c)
                p.delegate = self
                p.presentationController?.delegate = self
                vc.present(p, animated: true)
            }
        }
    }
    private func done(_ data: [String: Any]) {
        DispatchQueue.main.async { self.progress?.invalidate(); self.progress = nil; self.working = false; self.pickCall?.resolve(data); self.pickCall = nil }
    }
    private func fail(_ why: String) {
        DispatchQueue.main.async { self.progress?.invalidate(); self.progress = nil; self.working = false; self.pickCall?.reject(why); self.pickCall = nil }
    }
    private func tell(_ p: Double) { notifyListeners("pickProgress", data: ["p": p]) }

    private func jpeg(_ img: UIImage, max side: CGFloat, quality: CGFloat, name: String) -> URL? {
        let k = min(1, side / max(img.size.width, img.size.height))
        let size = CGSize(width: (img.size.width * k).rounded(), height: (img.size.height * k).rounded())
        let f = UIGraphicsImageRendererFormat()
        f.scale = 1
        f.opaque = true
        let small = UIGraphicsImageRenderer(size: size, format: f).image { _ in img.draw(in: CGRect(origin: .zero, size: size)) } // also turns it the right way up
        guard let data = small.jpegData(compressionQuality: quality) else { return nil }
        let to = temp(name)
        do { try data.write(to: to) } catch { return nil }
        return to
    }
    private func photo(_ img: UIImage) {
        guard let u = jpeg(img, max: 2000, quality: 0.88, name: "photo-\(UUID().uuidString).jpg") else { return fail("photo") }
        done(["kind": "image", "path": u.absoluteString])
    }

    // ---------- making a video light ----------
    // 720p at about 2.5 megabits a second, less for a long one: it looks good on a phone, goes up quickly on a weak
    // connection, and always fits the 50 MB the server takes for one file
    private func shrink(_ input: URL) {
        let asset = AVURLAsset(url: input)
        let secs = CMTimeGetSeconds(asset.duration)
        guard secs.isFinite, secs > 0, let track = asset.tracks(withMediaType: .video).first else { return fail("video") }
        if secs > 300 { return fail("too long") }
        let bits = min(2_500_000, 352_000_000 / secs - 110_000)
        // a video that is light already (one that came from WhatsApp, say) goes as it is
        let codec = track.formatDescriptions.first.map { CMFormatDescriptionGetMediaSubType($0 as! CMFormatDescription) }
        if codec == kCMVideoCodecType_H264, max(track.naturalSize.width, track.naturalSize.height) <= 1300, Double(track.estimatedDataRate) < bits * 1.25 {
            return export(asset, secs, [AVAssetExportPresetPassthrough]) { self.encode(asset, secs, bits) }
        }
        encode(asset, secs, bits)
    }
    private func size(_ f: URL) -> Int { ((try? FileManager.default.attributesOfItem(atPath: f.path))?[.size] as? NSNumber)?.intValue ?? 0 }
    private var biggest: Int { 47 * 1024 * 1024 }

    // frame by frame, so we choose how heavy it gets
    private func encode(_ asset: AVURLAsset, _ secs: Double, _ bits: Double) {
        let ready = [AVAssetExportPreset960x540, AVAssetExportPreset640x480, AVAssetExportPresetMediumQuality]
        let plainWay = { self.export(asset, secs, ready) { self.fail("video") } } // the phone's own presets, if our way doesn't work
        let look = AVMutableVideoComposition(propertiesOf: asset) // the right way up
        // HDR from a new iPhone becomes ordinary colours that look right on every screen
        look.colorPrimaries = AVVideoColorPrimaries_ITU_R_709_2
        look.colorTransferFunction = AVVideoTransferFunction_ITU_R_709_2
        look.colorYCbCrMatrix = AVVideoYCbCrMatrix_ITU_R_709_2
        if CMTimeGetSeconds(look.frameDuration) < 0.0325 { look.frameDuration = CMTime(value: 1, timescale: 30) }
        let full = look.renderSize
        let k = min(1, (bits > 1_500_000 ? 1280 : 960) / max(full.width, full.height, 1))
        let w = Int(full.width * k / 2) * 2, h = Int(full.height * k / 2) * 2
        let out = temp("video-\(UUID().uuidString).mp4")
        guard w > 0, h > 0, let reader = try? AVAssetReader(asset: asset), let writer = try? AVAssetWriter(outputURL: out, fileType: .mp4) else { return plainWay() }

        let frames = AVAssetReaderVideoCompositionOutput(videoTracks: asset.tracks(withMediaType: .video), videoSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange])
        frames.videoComposition = look
        frames.alwaysCopiesSampleData = false
        let picture = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: w, AVVideoHeightKey: h, AVVideoScalingModeKey: AVVideoScalingModeResizeAspectFill,
            AVVideoColorPropertiesKey: [AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2, AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2, AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2],
            AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: Int(bits), AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoMaxKeyFrameIntervalDurationKey: 2] as [String: Any]
        ])
        picture.expectsMediaDataInRealTime = false
        guard reader.canAdd(frames), writer.canAdd(picture) else { return plainWay() }
        reader.add(frames)
        writer.add(picture)

        var sound: (AVAssetReaderOutput, AVAssetWriterInput)?
        if let t = asset.tracks(withMediaType: .audio).first {
            let from = AVAssetReaderTrackOutput(track: t, outputSettings: [AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 2, AVLinearPCMBitDepthKey: 16, AVLinearPCMIsBigEndianKey: false, AVLinearPCMIsFloatKey: false, AVLinearPCMIsNonInterleaved: false])
            let to = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 44100, AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 96_000])
            to.expectsMediaDataInRealTime = false
            guard reader.canAdd(from), writer.canAdd(to) else { return plainWay() }
            reader.add(from)
            writer.add(to)
            sound = (from, to)
        }
        writer.shouldOptimizeForNetworkUse = true
        guard reader.startReading(), writer.startWriting() else { reader.cancelReading(); return plainWay() }
        writer.startSession(atSourceTime: .zero)

        let both = DispatchGroup(), told = Told()
        pump(frames, picture, "picture", both) { at in
            if at - told.at > secs / 40 { told.at = at; self.tell(min(0.99, at / secs)) }
        }
        if let (from, to) = sound { pump(from, to, "sound", both) }
        both.notify(queue: .global(qos: .userInitiated)) {
            guard reader.status == .completed, writer.status == .writing else { reader.cancelReading(); writer.cancelWriting(); return plainWay() }
            writer.finishWriting {
                guard writer.status == .completed else { return plainWay() }
                if self.size(out) > self.biggest { try? FileManager.default.removeItem(at: out); return self.encode(asset, secs, bits * 0.75) }
                self.cover(out, secs)
            }
        }
    }
    private func pump(_ from: AVAssetReaderOutput, _ to: AVAssetWriterInput, _ name: String, _ group: DispatchGroup, _ seen: ((Double) -> Void)? = nil) {
        group.enter()
        let over = Once()
        to.requestMediaDataWhenReady(on: DispatchQueue(label: "us." + name)) {
            while !over.done && to.isReadyForMoreMediaData {
                if let b = from.copyNextSampleBuffer(), to.append(b) {
                    seen?(CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(b)))
                } else {
                    over.done = true
                    to.markAsFinished()
                    group.leave()
                }
            }
        }
    }

    private func export(_ asset: AVURLAsset, _ secs: Double, _ presets: [String], _ orElse: @escaping () -> Void) {
        guard let preset = presets.first else { return orElse() }
        let rest = Array(presets.dropFirst())
        let out = temp("video-\(UUID().uuidString).mp4")
        guard let s = AVAssetExportSession(asset: asset, presetName: preset), s.supportedFileTypes.contains(.mp4) else { return export(asset, secs, rest, orElse) }
        s.outputURL = out
        s.outputFileType = .mp4
        s.shouldOptimizeForNetworkUse = true
        DispatchQueue.main.async {
            self.progress?.invalidate()
            self.progress = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { [weak self, weak s] _ in if let s = s { self?.tell(Double(s.progress)) } }
        }
        s.exportAsynchronously {
            guard s.status == .completed, self.size(out) <= self.biggest else { try? FileManager.default.removeItem(at: out); return self.export(asset, secs, rest, orElse) }
            self.cover(out, secs)
        }
    }
    private func cover(_ video: URL, _ secs: Double) {
        let asset = AVURLAsset(url: video)
        let g = AVAssetImageGenerator(asset: asset)
        g.appliesPreferredTrackTransform = true
        g.maximumSize = CGSize(width: 1280, height: 1280)
        let at = CMTime(seconds: min(0.3, secs / 2), preferredTimescale: 600)
        guard let cg = (try? g.copyCGImage(at: at, actualTime: nil)) ?? (try? g.copyCGImage(at: .zero, actualTime: nil)) else { return fail("cover") }
        guard let pic = jpeg(UIImage(cgImage: cg), max: 720, quality: 0.78, name: "cover-\(UUID().uuidString).jpg") else { return fail("cover") }
        done(["kind": "video", "path": video.absoluteString, "cover": pic.absoluteString, "d": max(1, Int(secs.rounded())), "w": cg.width, "h": cg.height])
    }

    // ---------- share sheet ----------
    @objc func share(_ call: CAPPluginCall) {
        guard let s = call.getString("url"), let url = URL(string: s) else { call.reject("url"); return }
        let to = temp(call.getString("name") ?? "us")
        URLSession.shared.downloadTask(with: url) { file, _, _ in
            guard let file = file else { call.reject("net"); return }
            try? FileManager.default.removeItem(at: to)
            do { try FileManager.default.moveItem(at: file, to: to) } catch { call.reject("file"); return }
            self.sheet(to, call)
        }.resume()
    }
    private func sheet(_ file: URL, _ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let vc = self.bridge?.viewController else { call.reject("busy"); return }
            let a = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            a.completionWithItemsHandler = { _, ok, _, _ in call.resolve(["done": ok]) }
            a.popoverPresentationController?.sourceView = vc.view
            a.popoverPresentationController?.sourceRect = CGRect(x: vc.view.bounds.midX, y: vc.view.bounds.maxY - 60, width: 1, height: 1)
            vc.present(a, animated: true)
        }
    }

    // ---------- the backup: kept inside the app, where the phone's Files app doesn't show it ----------
    private var backupDir: URL {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Us backup", isDirectory: true)
        try? FileManager.default.createDirectory(at: d.appendingPathComponent("media", isDirectory: true), withIntermediateDirectories: true)
        return d
    }
    private func backupFile(_ name: String?) -> URL? {
        guard let n = name, !n.isEmpty, !n.contains(".."), !n.hasPrefix("/") else { return nil }
        return backupDir.appendingPathComponent(n)
    }
    @objc func backupList(_ call: CAPPluginCall) {
        let fm = FileManager.default, dir = backupDir
        var names = ((try? fm.contentsOfDirectory(atPath: dir.path)) ?? []).filter { $0 != "media" }
        names += ((try? fm.contentsOfDirectory(atPath: dir.appendingPathComponent("media").path)) ?? []).map { "media/" + $0 }
        // on Wi-Fi? The weekly copy doesn't spend the phone's data on photos
        let m = NWPathMonitor(), once = Once()
        m.pathUpdateHandler = { p in
            if once.done { return }
            once.done = true
            m.cancel()
            call.resolve(["files": names, "wifi": p.status == .satisfied && !p.isExpensive])
        }
        m.start(queue: DispatchQueue(label: "us.net"))
    }
    @objc func backupFetch(_ call: CAPPluginCall) {
        guard let to = backupFile(call.getString("name")), let s = call.getString("url"), let url = URL(string: s) else { call.reject("name"); return }
        URLSession.shared.downloadTask(with: url) { file, res, _ in
            let code = (res as? HTTPURLResponse)?.statusCode ?? 200
            guard let file = file, (200..<300).contains(code) else { call.reject("net"); return }
            try? FileManager.default.removeItem(at: to)
            do { try FileManager.default.moveItem(at: file, to: to); call.resolve() } catch { call.reject("file") }
        }.resume()
    }
    @objc func backupWrite(_ call: CAPPluginCall) {
        guard let to = backupFile(call.getString("name")), let text = call.getString("text") else { call.reject("name"); return }
        do { try Data(text.utf8).write(to: to, options: .atomic); call.resolve() } catch { call.reject("file") }
    }
    @objc func backupDelete(_ call: CAPPluginCall) {
        (call.getArray("names") as? [String] ?? []).forEach { if let f = backupFile($0) { try? FileManager.default.removeItem(at: f) } }
        call.resolve()
    }
    // the whole folder as one .zip, then the share sheet (Save to Files, iCloud Drive, AirDrop…)
    @objc func backupShare(_ call: CAPPluginCall) {
        let name = call.getString("name") ?? "Us"
        DispatchQueue.global(qos: .userInitiated).async {
            let to = self.temp(name + ".zip")
            var made = false
            var err: NSError?
            NSFileCoordinator().coordinate(readingItemAt: self.backupDir, options: [.forUploading], error: &err) { zip in
                try? FileManager.default.removeItem(at: to)
                made = (try? FileManager.default.copyItem(at: zip, to: to)) != nil
            }
            if made { self.sheet(to, call) } else { call.reject("zip") }
        }
    }

    // ---------- the widget: the app leaves it what to show ----------
    @objc func widget(_ call: CAPPluginCall) {
        let d = UserDefaults(suiteName: "group.com.naser.us")
        for k in ["since", "me", "partner", "lang"] { if let v = call.getString(k) { d?.set(v, forKey: k) } }
        refreshWidget()
        call.resolve(["shared": d != nil])
    }

    // ---------- calls (UsCalls.swift) ----------
    @objc func callTaken(_ call: CAPPluginCall) { UsCalls.shared.taken(call.getString("id")); call.resolve() }
    @objc func callStop(_ call: CAPPluginCall) { UsCalls.shared.stop(call.getString("id")); call.resolve() }
}

extension UsNative: PHPickerViewControllerDelegate, UIImagePickerControllerDelegate, UINavigationControllerDelegate, UIAdaptivePresentationControllerDelegate {
    public func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let item = results.first?.itemProvider else { return fail("cancelled") }
        working = true
        if item.hasItemConformingToTypeIdentifier(UTType.movie.identifier) {
            tell(0)
            item.loadFileRepresentation(forTypeIdentifier: UTType.movie.identifier) { url, _ in
                guard let url = url else { return self.fail("load") }
                // the phone takes this file back when this block ends: keep a copy
                let copy = self.temp("in-\(UUID().uuidString)." + (url.pathExtension.isEmpty ? "mov" : url.pathExtension))
                do { try FileManager.default.copyItem(at: url, to: copy) } catch { return self.fail("copy") }
                self.shrink(copy)
            }
        } else if item.canLoadObject(ofClass: UIImage.self) {
            item.loadObject(ofClass: UIImage.self) { obj, _ in
                if let img = obj as? UIImage { self.photo(img) } else { self.fail("load") }
            }
        } else { fail("type") }
    }
    // pulled down instead of pressing Cancel
    public func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { fail("cancelled") }

    public func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
        picker.dismiss(animated: true)
        working = true
        if let url = info[.mediaURL] as? URL { tell(0); DispatchQueue.global(qos: .userInitiated).async { self.shrink(url) } }
        else if let img = info[.originalImage] as? UIImage { DispatchQueue.global(qos: .userInitiated).async { self.photo(img) } }
        else { fail("load") }
    }
    public func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { picker.dismiss(animated: true); fail("cancelled") }
}
