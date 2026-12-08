import UIKit
import WebKit
import Capacitor

/// Naqbu's window on iPhone and iPad: Capacitor's own web view around the game's files, plus the
/// one thing a browser gave the page for free that a WKWebView does not: Settings → Export.
/// The Android app hands the page the same `window.NaqbuShell.saveFile(name, text)` (shells/android).
class ShellViewController: CAPBridgeViewController, WKScriptMessageHandler, UIDocumentPickerDelegate {

    /// The save file the game has handed over, kept until the player has said where it goes.
    private var pendingFile: URL?

    /// iPhone Duo: where the fold is, told to the page (`DuoFoldBridge`). Held as `AnyObject` so the
    /// controller itself still builds for iOS 15; it exists only on iOS 27.1 and later.
    private var duoFold: AnyObject?

    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let page = webView else { return }
        let controller = page.configuration.userContentController
        // What the game's page can ask of the app: only this. The page is the app's own files.
        controller.add(self, name: "naqbuShell")
        let shell = """
        window.NaqbuShell = { saveFile: function (name, text) {
          window.webkit.messageHandlers.naqbuShell.postMessage({ name: String(name), text: String(text) })
        } }
        """
        controller.addUserScript(WKUserScript(source: shell, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        if #available(iOS 27.1, *) { duoFold = DuoFoldBridge(webView: page) }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        // Folding, unfolding and turning all lay the window out again; the fold may have moved.
        if #available(iOS 27.1, *) { (duoFold as? DuoFoldBridge)?.refresh() }
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "naqbuShell",
              let body = message.body as? [String: Any],
              let name = body["name"] as? String,
              let text = body["text"] as? String else { return }
        // One "save to" sheet at a time: a second Export tapped before the first sheet has been
        // answered would stack another.
        if pendingFile != nil || presentedViewController != nil { return }
        let safeName = name.replacingOccurrences(of: "/", with: "-")
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(safeName.isEmpty ? "naqbu-save.json" : safeName)
        do {
            try text.write(to: file, atomically: true, encoding: .utf8)
        } catch {
            // Nothing was written; the hero is untouched and Export can be tried again.
            return
        }
        pendingFile = file
        // The system's own "save to Files" sheet picks the place; the file is copied there.
        let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
        picker.delegate = self
        picker.modalPresentationStyle = .formSheet
        present(picker, animated: true)
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { finishExport() }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finishExport() }

    private func finishExport() {
        if let file = pendingFile { try? FileManager.default.removeItem(at: file) }
        pendingFile = nil
    }
}

/// iPhone Duo's fold, told to a web page. A WKWebView gets neither of Safari's flagged fold APIs
/// (Device Posture, Viewport Segments), so the app reads the hinge and the fold itself and hands the
/// page one small state:
///
///     window.DuoFold.state = { pose: 'flat' | 'book' | 'laptop',
///                              status: 'closed' | 'partiallyOpen' | 'fullyOpen' | 'unknown' | null,
///                              angle: <radians> | null,
///                              fold: { x, y, width, height } | null }   // CSS px, margins included
///
/// with a `duo:fold` event on `window` (detail: that state) whenever it changes, `data-duo-pose` on
/// `<html>`, and `--duo-fold-x`, `--duo-fold-y`, `--duo-fold-width` and `--duo-fold-height` on it
/// (0px with no fold). A fold that runs up and down (side by side) is `book`; across (one above the
/// other) is `laptop`; flat, closed, or a phone without a hinge is `flat`. The fold's frame is in the
/// web view's own points, which are the page's CSS pixels here: the page is `width=device-width`
/// at zoom 1 and the web view's scroll view has no content inset (`contentInset: 'never'`).
///
/// It is shaped to be replaced by the shared Duo web bridge (the same event, state and variables)
/// once that exists; nothing in the game calls anything but `window.DuoFold.state` and the event.
@available(iOS 27.1, *)
final class DuoFoldBridge: NSObject, WKScriptMessageHandler {
    private weak var webView: WKWebView?
    private var hinge: UIHinge?
    /// The state last handed to the page, so an unchanged fold sends nothing.
    private var sent = ""

    private static let shim = """
    (function () {
      var root = document.documentElement
      var api = window.DuoFold = {
        state: { pose: 'flat', status: null, angle: null, fold: null },
        set: function (s) {
          api.state = s
          var f = s.fold || { x: 0, y: 0, width: 0, height: 0 }
          root.style.setProperty('--duo-fold-x', f.x + 'px')
          root.style.setProperty('--duo-fold-y', f.y + 'px')
          root.style.setProperty('--duo-fold-width', f.width + 'px')
          root.style.setProperty('--duo-fold-height', f.height + 'px')
          root.setAttribute('data-duo-pose', s.pose)
          window.dispatchEvent(new CustomEvent('duo:fold', { detail: s }))
        }
      }
      window.webkit.messageHandlers.duoFold.postMessage('ready')
    })()
    """

    init(webView: WKWebView) {
        self.webView = webView
        super.init()
        let controller = webView.configuration.userContentController
        controller.add(self, name: "duoFold")
        controller.addUserScript(WKUserScript(source: Self.shim, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        webView.addInteraction(UIHingeInteraction { [weak self] _, update in
            guard let self else { return }
            self.hinge = update.hinge
            self.refresh()
            // The fold's region can turn active a moment after the hinge reports the new pose.
            for delay in [0.25, 0.7] {
                DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in self?.refresh() }
            }
        })
    }

    /// A page that has just loaded (or reloaded) asks for the current state.
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "duoFold" else { return }
        sent = ""
        refresh()
    }

    func refresh() {
        guard let webView else { return }
        let fold = webView.reservedRegions(kind: .division).first { $0.isActive }?.frame
        let pose = fold.map { $0.height > $0.width ? "book" : "laptop" } ?? "flat"
        var status = "null"
        if let hinge {
            switch hinge.status {
            case .closed: status = "\"closed\""
            case .partiallyOpen: status = "\"partiallyOpen\""
            case .fullyOpen: status = "\"fullyOpen\""
            default: status = "\"unknown\""
            }
        }
        let angle = hinge.map { String(format: "%.3f", Double($0.angle)) } ?? "null"
        let rect = fold.map { String(format: "{\"x\":%.1f,\"y\":%.1f,\"width\":%.1f,\"height\":%.1f}", $0.minX, $0.minY, $0.width, $0.height) } ?? "null"
        let state = "{\"pose\":\"\(pose)\",\"status\":\(status),\"angle\":\(angle),\"fold\":\(rect)}"
        if state == sent { return }
        sent = state
        #if DEBUG
        print("DuoFold \(state)")
        #endif
        webView.evaluateJavaScript("window.DuoFold && window.DuoFold.set(\(state))", completionHandler: nil)
    }
}
