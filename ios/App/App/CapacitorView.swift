import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        SplashBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Ține logo-ul pe ecran până se încarcă pagina, ca pornirea să nu treacă printr-un ecran negru.
final class SplashBridgeViewController: CAPBridgeViewController {
    private var loading: NSKeyValueObservation?
    private var splash: UIImageView?

    override func viewDidLoad() {
        super.viewDidLoad()
        let cover = UIImageView(image: UIImage(named: "Splash"))
        cover.contentMode = .scaleAspectFill
        cover.clipsToBounds = true
        cover.frame = view.bounds
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(cover)
        splash = cover

        loading = webView?.observe(\.isLoading, options: [.old, .new]) { [weak self] _, change in
            guard change.oldValue == true, change.newValue == false else { return }
            DispatchQueue.main.async { self?.hideSplash() }
        }
        // Dacă pagina nu anunță că s-a încărcat, nu rămânem blocați pe logo.
        DispatchQueue.main.asyncAfter(deadline: .now() + 12) { [weak self] in self?.hideSplash() }
    }

    private func hideSplash() {
        guard let cover = splash else { return }
        splash = nil
        loading = nil
        UIView.animate(withDuration: 0.25, delay: 0.15) {
            cover.alpha = 0
        } completion: { _ in
            cover.removeFromSuperview()
        }
    }
}
