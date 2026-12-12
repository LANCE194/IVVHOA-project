import UIKit
import WebKit

/// IVVHOA AttendTrack for iPhone and iPad: the member/officer website
/// (Info.plist "IVVHOAWebsiteURL") in a full-screen app, like the Android app.
///
/// Native extras the website can't do on its own inside an app:
///  - camera for QR scanning and face check-in
///  - saving exported reports / QR passes (Files app: On My iPhone > IVVHOA, plus the share sheet)
///  - printing / "Save to Files" as PDF
/// The website talks to these through window.IVVHOAAndroid (the same bridge
/// the Android app provides, so the website needs no iPhone-specific code).
/// Links to other sites (e.g. Facebook Messenger) open in their own app or Safari.
final class WebViewController: UIViewController {
    static let background = UIColor(red: 0x1F / 255, green: 0x1A / 255, blue: 0x11 / 255, alpha: 1)

    private var web: WKWebView!
    private var printView: WKWebView?   // kept alive while a separate page is prepared for printing
    private var printTitle = "IVVHOA"
    private let refresh = UIRefreshControl()

    private lazy var homeURL: URL = {
        let raw = (Bundle.main.object(forInfoDictionaryKey: "IVVHOAWebsiteURL") as? String) ?? ""
        let trimmed = raw.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
        return URL(string: trimmed.isEmpty ? "https://ivvhoa.onrender.com" : trimmed) ?? URL(string: "https://ivvhoa.onrender.com")!
    }()

    private var appVersion: String {
        (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "1.0"
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = Self.background

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true                  // live camera preview inside the page
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .default()                     // keeps the sign-in between launches
        config.applicationNameForUserAgent = "Mobile/15E148 IVVHOAApp/\(appVersion) (iOS)"
        // iPad: the phone/tablet layout sized to the screen, not a shrunken desktop page.
        config.defaultWebpagePreferences.preferredContentMode = .mobile

        let content = config.userContentController
        content.add(WeakScriptHandler(self), name: "ivvhoa")
        content.addUserScript(WKUserScript(source: Self.bridgeScript(version: appVersion),
                                           injectionTime: .atDocumentStart, forMainFrameOnly: true))

        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true            // swipe from the edge to go back
        web.isOpaque = false
        web.backgroundColor = Self.background
        web.scrollView.backgroundColor = Self.background
        web.scrollView.contentInsetAdjustmentBehavior = .never
        // The page never scrolls sideways; a stray drag must not slide it off the screen.
        web.scrollView.alwaysBounceHorizontal = false
        web.scrollView.showsHorizontalScrollIndicator = false

        refresh.tintColor = .lightGray
        refresh.addTarget(self, action: #selector(pullToRefresh), for: .valueChanged)
        web.scrollView.refreshControl = refresh

        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: safe.topAnchor),
            web.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: safe.trailingAnchor)
        ])

        loadHome()
    }

    private func loadHome() {
        web.load(URLRequest(url: URL(string: homeURL.absoluteString + "/") ?? homeURL))
    }

    @objc private func pullToRefresh() {
        if web.url?.isFileURL ?? true { loadHome() } else { web.reload() }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { [weak self] in self?.refresh.endRefreshing() }
    }

    private func isOurSite(_ url: URL?) -> Bool {
        guard let url = url, url.scheme == "https", let host = url.host else { return false }
        return host.caseInsensitiveCompare(homeURL.host ?? "") == .orderedSame
    }

    private func openExternal(_ url: URL) {
        UIApplication.shared.open(url, options: [:]) { [weak self] ok in
            if !ok { self?.toast("No app can open this link.") }
        }
    }

    private func showOffline() {
        guard let page = Bundle.main.url(forResource: "offline", withExtension: "html") else { return }
        web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
    }

    private func toast(_ message: String) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        present(alert, animated: true)
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { alert.dismiss(animated: true) }
    }

    /// Where iPad popovers (share sheet, print) point: the middle of the screen.
    private func anchor(_ popover: UIPopoverPresentationController?) {
        guard let p = popover else { return }
        p.sourceView = view
        p.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
        p.permittedArrowDirections = []
    }

    // MARK: - Saving and printing (called from the website's JavaScript)

    fileprivate func handle(_ body: [String: Any]) {
        switch body["cmd"] as? String {
        case "save":
            saveFile(name: body["name"] as? String ?? "", base64: body["data"] as? String ?? "")
        case "printPage":
            printWith(formatter: web.viewPrintFormatter(), title: body["title"] as? String)
        case "printHtml":
            printHtml(body["html"] as? String ?? "", title: body["title"] as? String)
        default:
            break
        }
    }

    /// Saves to the app's folder in the Files app (On My iPhone > IVVHOA > Downloads),
    /// then opens the share sheet: Save to Files, AirDrop, Messenger, Print…
    private func saveFile(name: String, base64: String) {
        guard let data = Data(base64Encoded: base64, options: .ignoreUnknownCharacters) else {
            toast("Could not save the file.")
            return
        }
        do {
            let docs = try FileManager.default.url(for: .documentDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
            let dir = docs.appendingPathComponent("Downloads", isDirectory: true)
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
            let file = dir.appendingPathComponent(Self.cleanName(name))
            try data.write(to: file, options: .atomic)
            let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            anchor(share.popoverPresentationController)
            present(share, animated: true)
        } catch {
            toast("Could not save the file.")
        }
    }

    private func printHtml(_ html: String, title: String?) {
        let view = WKWebView(frame: CGRect(x: 0, y: 0, width: 800, height: 1100))
        view.navigationDelegate = self
        printTitle = title ?? "IVVHOA"
        printView = view
        view.loadHTMLString(html, baseURL: homeURL)
    }

    private func printWith(formatter: UIPrintFormatter, title: String?) {
        let name = (title ?? "").trimmingCharacters(in: .whitespaces)
        let info = UIPrintInfo(dictionary: nil)
        info.jobName = name.isEmpty ? "IVVHOA" : name
        info.outputType = .general
        let controller = UIPrintInteractionController.shared
        controller.printInfo = info
        controller.printFormatter = formatter
        let done: UIPrintInteractionController.CompletionHandler = { [weak self] _, _, _ in self?.printView = nil }
        if UIDevice.current.userInterfaceIdiom == .pad {
            controller.present(from: CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1),
                               in: view, animated: true, completionHandler: done)
        } else {
            controller.present(animated: true, completionHandler: done)
        }
    }

    private static func cleanName(_ name: String) -> String {
        let bad = CharacterSet(charactersIn: "\\/:*?\"<>|").union(.controlCharacters)
        var n = name.components(separatedBy: bad).joined(separator: "_").trimmingCharacters(in: .whitespaces)
        if n.isEmpty || n.hasPrefix(".") { n = "IVVHOA-download" + n }
        return n.count > 120 ? String(n.suffix(120)) : n
    }

    /// Gives the page the same window.IVVHOAAndroid object the Android app has.
    private static func bridgeScript(version: String) -> String {
        """
        (function () {
          if (window.IVVHOAAndroid) return;
          var post = function (m) { window.webkit.messageHandlers.ivvhoa.postMessage(m); };
          window.IVVHOAAndroid = {
            platform: 'ios',
            appVersion: function () { return '\(version)'; },
            saveFile: function (name, mime, data) { post({ cmd: 'save', name: String(name || ''), mime: String(mime || ''), data: String(data || '') }); return 'ok'; },
            printPage: function (title) { post({ cmd: 'printPage', title: String(title || '') }); },
            printHtml: function (html, title) { post({ cmd: 'printHtml', html: String(html || ''), title: String(title || '') }); }
          };
        })();
        """
    }
}

// MARK: - Navigation

extension WebViewController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if webView === printView { decisionHandler(.allow); return }
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        let scheme = url.scheme?.lowercased() ?? ""
        if scheme == "ivvhoa" {                       // "Try again" on the offline screen
            decisionHandler(.cancel)
            loadHome()
            return
        }
        let mainFrame = action.targetFrame?.isMainFrame ?? true
        if isOurSite(url) || ["about", "blob", "data", "file"].contains(scheme) || !mainFrame {
            decisionHandler(.allow)
            return
        }
        decisionHandler(.cancel)
        openExternal(url)                             // other websites, Messenger, phone numbers, email…
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if !response.canShowMIMEType, response.isForMainFrame, let url = response.response.url {
            decisionHandler(.cancel)                  // a file download from the server: let Safari save it
            openExternal(url)
            return
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        refresh.endRefreshing()
        if webView === printView {
            printWith(formatter: webView.viewPrintFormatter(), title: printTitle)
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        refresh.endRefreshing()
        guard webView === web else { return }
        let code = (error as NSError).code
        if code == NSURLErrorCancelled || code == 102 /* frame load interrupted */ { return }
        showOffline()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView === web { webView.reload() }
    }
}

// MARK: - New windows, dialogs and camera

extension WebViewController: WKUIDelegate {
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {             // target="_blank" / window.open
            if isOurSite(url) { webView.load(action.request) } else { openExternal(url) }
        }
        return nil
    }

    @available(iOS 15.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let ours = origin.protocol == "https" && origin.host.caseInsensitiveCompare(homeURL.host ?? "") == .orderedSame
        decisionHandler(ours ? .grant : .deny)
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(alert, animated: true)
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = UIAlertController(title: nil, message: prompt, preferredStyle: .alert)
        alert.addTextField { $0.text = defaultText }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(alert.textFields?.first?.text) })
        present(alert, animated: true)
    }
}

// MARK: - Messages from the page

/// WKUserContentController keeps its handlers alive; this keeps it from keeping the screen alive.
private final class WeakScriptHandler: NSObject, WKScriptMessageHandler {
    private weak var owner: WebViewController?
    init(_ owner: WebViewController) { self.owner = owner }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let body = message.body as? [String: Any] else { return }
        owner?.handle(body)
    }
}
