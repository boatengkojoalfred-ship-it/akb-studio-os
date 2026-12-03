import Cocoa
import Foundation

struct Rect: Codable { let x: Int; let y: Int; let width: Int; let height: Int }
struct Cmd: Codable { let action: String; let rect: Rect?; let visible: Bool?; let snap: Bool?; let pid: Int32? }

@_silgen_name("AXUIElementCreateApplication")
func AXUIElementCreateApplication(_ pid: pid_t) -> AXUIElement
@_silgen_name("AXUIElementCopyAttributeValue")
func AXUIElementCopyAttributeValue(_ element: AXUIElement, _ attribute: CFString, _ value: UnsafeMutablePointer<CFTypeRef?>) -> AXError
@_silgen_name("AXUIElementSetAttributeValue")
func AXUIElementSetAttributeValue(_ element: AXUIElement, _ attribute: CFString, _ value: CFTypeRef) -> AXError
@_silgen_name("AXUIElementPerformAction")
func AXUIElementPerformAction(_ element: AXUIElement, _ action: CFString) -> AXError

let kAXWindows = kAXWindowsAttribute as CFString
let kAXTitle = kAXTitleAttribute as CFString
let kAXPosition = kAXPositionAttribute as CFString
let kAXSize = kAXSizeAttribute as CFString
let kAXRaise = kAXRaiseAction as CFString

func axWindows(pid: pid_t) -> [AXUIElement] {
    let app = AXUIElementCreateApplication(pid)
    var v: CFTypeRef?
    guard AXUIElementCopyAttributeValue(app, kAXWindows, &v) == .success, let arr = v as? [AXUIElement] else { return [] }
    return arr
}

func axTitle(_ win: AXUIElement) -> String {
    var v: CFTypeRef?
    guard AXUIElementCopyAttributeValue(win, kAXTitle, &v) == .success else { return "" }
    return (v as? String) ?? ""
}

func setFrame(_ win: AXUIElement, _ r: Rect) {
    var pt = CGPoint(x: r.x, y: r.y)
    var sz = CGSize(width: r.width, height: r.height)
    if let p = AXValueCreate(.cgPoint, &pt) { _ = AXUIElementSetAttributeValue(win, kAXPosition, p) }
    if let s = AXValueCreate(.cgSize, &sz) { _ = AXUIElementSetAttributeValue(win, kAXSize, s) }
}

func findScrcpyWindow(preferredPid: pid_t?) -> (pid_t, AXUIElement)? {
    if let pid = preferredPid, pid > 0 {
        for w in axWindows(pid: pid) {
            let t = axTitle(w)
            if t.contains("AKB_STUDIO_ANDROID") || t.isEmpty || true { return (pid, w) }
        }
    }
    for app in NSWorkspace.shared.runningApplications {
        let name = (app.localizedName ?? "").lowercased()
        guard name.contains("scrcpy") || app.bundleIdentifier?.lowercased().contains("scrcpy") == true else { continue }
        for w in axWindows(pid: app.processIdentifier) {
            if axTitle(w).contains("AKB_STUDIO_ANDROID") { return (app.processIdentifier, w) }
        }
    }
    if let pid = preferredPid, pid > 0 {
        let wins = axWindows(pid: pid)
        if let first = wins.first { return (pid, first) }
    }
    return nil
}

func emit(_ obj: [String: Any]) {
    if let d = try? JSONSerialization.data(withJSONObject: obj), let s = String(data: d, encoding: .utf8) {
        print(s); fflush(stdout)
    }
}

var lastVisible: Bool? = nil
var lastRect: Rect? = nil
var userMoved = false
var preferredPid: pid_t? = nil

FileHandle.standardInput.readabilityHandler = { h in
    let data = h.availableData
    guard !data.isEmpty, let line = String(data: data, encoding: .utf8) else { return }
    for raw in line.split(separator: "\n") {
        guard let d = raw.data(using: .utf8),
              let cmd = try? JSONDecoder().decode(Cmd.self, from: d) else { continue }
        switch cmd.action {
        case "set":
            if let p = cmd.pid { preferredPid = p }
            if let r = cmd.rect { lastRect = r }
            if let v = cmd.visible { lastVisible = v }
            let doSnap = cmd.snap ?? false
            if doSnap { userMoved = false }
            guard let (pid, win) = findScrcpyWindow(preferredPid: preferredPid) else { emit(["ok": false, "error": "window_not_found"]); continue }
            let app = NSRunningApplication(processIdentifier: pid)
            if lastVisible == false {
                app?.hide()
                emit(["ok": true, "hidden": true])
                continue
            }
            app?.unhide()
            if let r = lastRect, (!userMoved || doSnap) {
                setFrame(win, r)
            }
            emit(["ok": true, "pid": pid])
        case "mark-moved":
            userMoved = true
        case "snap":
            if let p = cmd.pid { preferredPid = p }
            userMoved = false
            if let (pid, win) = findScrcpyWindow(preferredPid: preferredPid), let r = lastRect {
                NSRunningApplication(processIdentifier: pid)?.unhide()
                setFrame(win, r)
                emit(["ok": true, "snapped": true, "pid": pid])
            } else { emit(["ok": false, "error": "window_not_found"]) }
        case "hide":
            if let p = cmd.pid { preferredPid = p }
            lastVisible = false
            if let (pid, _) = findScrcpyWindow(preferredPid: preferredPid) { NSRunningApplication(processIdentifier: pid)?.hide(); emit(["ok": true]) }
        case "quit":
            exit(0)
        default: break
        }
    }
}

dispatchMain()
