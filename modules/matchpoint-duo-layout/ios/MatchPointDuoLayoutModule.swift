import ExpoModulesCore
import UIKit

public final class MatchPointDuoLayoutModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MatchPointDuoLayout")
    Events("onLayoutChange")

    OnCreate {
      DuoLayoutObserver.shared.start { [weak self] snapshot in
        self?.sendEvent("onLayoutChange", snapshot)
      }
    }

    OnDestroy {
      DuoLayoutObserver.shared.stop()
    }

    Function("getSnapshot") { () -> [String: Any] in
      DuoLayoutObserver.shared.snapshot()
    }
  }
}

/// Observes the key window with public UIKit APIs: trait size classes,
/// reserved regions, and hinge interaction (effects / capability only).
final class DuoLayoutObserver: NSObject {
  static let shared = DuoLayoutObserver()

  private var probe: DuoLayoutProbeView?
  private var onChange: (([String: Any]) -> Void)?
  private var displayLink: CADisplayLink?
  private var lastPayload: NSDictionary?

  func start(onChange: @escaping ([String: Any]) -> Void) {
    self.onChange = onChange
    DispatchQueue.main.async { [weak self] in
      self?.attachProbe()
      self?.emit()
    }
  }

  func stop() {
    displayLink?.invalidate()
    displayLink = nil
    probe?.removeFromSuperview()
    probe = nil
    onChange = nil
  }

  func snapshot() -> [String: Any] {
    return probe?.snapshot() ?? fallbackSnapshot()
  }

  private func attachProbe() {
    guard probe == nil, let window = keyWindow() else { return }
    let view = DuoLayoutProbeView(frame: window.bounds)
    view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    view.isUserInteractionEnabled = false
    view.backgroundColor = .clear
    view.onLayout = { [weak self] in self?.emit() }
    window.addSubview(view)
    probe = view
    view.installHingeInteraction()

    let link = CADisplayLink(target: self, selector: #selector(tick))
    link.preferredFrameRateRange = CAFrameRateRange(minimum: 2, maximum: 8, preferred: 4)
    link.add(to: .main, forMode: .common)
    displayLink = link
  }

  @objc private func tick() {
    if probe?.window == nil {
      probe = nil
      attachProbe()
    }
    emit()
  }

  private func emit() {
    let payload = snapshot()
    let boxed = payload as NSDictionary
    if let lastPayload, lastPayload.isEqual(boxed) {
      return
    }
    lastPayload = boxed
    onChange?(payload)
  }

  private func keyWindow() -> UIWindow? {
    UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap(\.windows)
      .first(where: \.isKeyWindow)
  }

  private func fallbackSnapshot() -> [String: Any] {
    [
      "width": 0,
      "height": 0,
      "horizontalSizeClass": "unspecified",
      "verticalSizeClass": "unspecified",
      "hingeAvailable": false,
      "hingeStatus": "unavailable",
      "divisions": [],
      "occlusions": []
    ]
  }
}

final class DuoLayoutProbeView: UIView {
  var onLayout: (() -> Void)?
  private var hingeAvailable = false
  private var hingeStatus = "unavailable"
  private var hingeInteraction: AnyObject?

  override func layoutSubviews() {
    super.layoutSubviews()
    onLayout?()
  }

  override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
    super.traitCollectionDidChange(previousTraitCollection)
    onLayout?()
  }

  func installHingeInteraction() {
    if #available(iOS 27.1, *) {
      let interaction = UIHingeInteraction { [weak self] _, update in
        guard let self else { return }
        if let hinge = update.hinge {
          self.hingeAvailable = true
          self.hingeStatus = Self.statusName(hinge.status)
        } else {
          self.hingeAvailable = false
          self.hingeStatus = "unavailable"
        }
        self.onLayout?()
      }
      addInteraction(interaction)
      hingeInteraction = interaction
    }
  }

  func snapshot() -> [String: Any] {
    let traits = window?.traitCollection ?? traitCollection
    return [
      "width": bounds.width,
      "height": bounds.height,
      "horizontalSizeClass": Self.sizeClassName(traits.horizontalSizeClass),
      "verticalSizeClass": Self.sizeClassName(traits.verticalSizeClass),
      "hingeAvailable": hingeAvailable,
      "hingeStatus": hingeStatus,
      "divisions": reservedRegionPayload(kind: divisionKind()),
      "occlusions": reservedRegionPayload(kind: occlusionKind()),
      "safeArea": safeAreaPayload(),
      "tabBar": tabBarPayload()
    ]
  }

  /// Window safe area plus the live tab bar frame. The Duo vertical bar and
  /// the table-top bottom bar overlay content; they are not always in the
  /// probe view's own safeAreaInsets.
  private func safeAreaPayload() -> [String: CGFloat] {
    var top = safeAreaInsets.top
    var left = safeAreaInsets.left
    var bottom = safeAreaInsets.bottom
    var right = safeAreaInsets.right
    if let tabBar = tabBarFrame() {
      let trailing = tabBar.height > tabBar.width && tabBar.maxX > bounds.width * 0.7
      let bottomBar = tabBar.width >= tabBar.height && tabBar.maxY > bounds.height * 0.7
      if trailing {
        right = max(right, bounds.width - tabBar.minX)
      }
      if bottomBar {
        bottom = max(bottom, bounds.height - tabBar.minY)
      }
      if tabBar.minX < bounds.width * 0.3 && tabBar.height > tabBar.width {
        left = max(left, tabBar.maxX)
      }
    }
    return [
      "top": top,
      "left": left,
      "bottom": bottom,
      "right": right
    ]
  }

  private func tabBarPayload() -> [String: CGFloat] {
    guard let tabBar = tabBarFrame() else {
      return ["x": 0, "y": 0, "width": 0, "height": 0]
    }
    return [
      "x": tabBar.minX,
      "y": tabBar.minY,
      "width": tabBar.width,
      "height": tabBar.height
    ]
  }

  private func tabBarFrame() -> CGRect? {
    guard let window else { return nil }
    guard let tabBar = Self.findTabBar(in: window) else { return nil }
    return tabBar.convert(tabBar.bounds, to: window)
  }

  private static func findTabBar(in view: UIView) -> UIView? {
    if view is UITabBar, !view.isHidden, view.alpha > 0.01, view.bounds.width > 24, view.bounds.height > 24 {
      return view
    }
    let name = String(describing: type(of: view))
    let windowBounds = view.window?.bounds ?? view.bounds
    let compactBar = view.bounds.width < windowBounds.width * 0.72 || view.bounds.height < windowBounds.height * 0.42
    if name.contains("TabBar"), !name.contains("Button"), !name.contains("Item"), !name.contains("Controller"),
       !view.isHidden, view.alpha > 0.01, view.bounds.width > 40, view.bounds.height > 40, compactBar {
      return view
    }
    for subview in view.subviews {
      if let found = findTabBar(in: subview) {
        return found
      }
    }
    return nil
  }

  private func reservedRegionPayload(kind: Any?) -> [[String: Any]] {
    if #available(iOS 27.1, *) {
      guard let kind = kind as? UIView.ReservedRegion.Kind else { return [] }
      return reservedRegions(kind: kind, options: .includeInactive).map { region in
        [
          "x": region.frame.origin.x,
          "y": region.frame.origin.y,
          "width": region.frame.size.width,
          "height": region.frame.size.height,
          "active": region.isActive
        ]
      }
    }
    return []
  }

  private func divisionKind() -> Any? {
    if #available(iOS 27.1, *) {
      return UIView.ReservedRegion.Kind.division
    }
    return nil
  }

  private func occlusionKind() -> Any? {
    if #available(iOS 27.1, *) {
      return UIView.ReservedRegion.Kind.occlusion
    }
    return nil
  }

  private static func sizeClassName(_ value: UIUserInterfaceSizeClass) -> String {
    switch value {
    case .compact: return "compact"
    case .regular: return "regular"
    case .unspecified: return "unspecified"
    @unknown default: return "unspecified"
    }
  }

  @available(iOS 27.1, *)
  private static func statusName(_ status: UIHinge.Status) -> String {
    switch status {
    case .closed: return "closed"
    case .partiallyOpen: return "partiallyOpen"
    case .fullyOpen: return "fullyOpen"
    case .unknown: return "unknown"
    @unknown default: return "unknown"
    }
  }
}
