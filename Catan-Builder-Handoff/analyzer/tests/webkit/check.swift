import WebKit
import AppKit
let page=URL(fileURLWithPath:CommandLine.arguments[1]);let script=try! String(contentsOfFile:CommandLine.arguments[2],encoding:.utf8)
class D:NSObject,WKNavigationDelegate{func webView(_ w:WKWebView,didFinish n:WKNavigation!){w.callAsyncJavaScript(script,arguments:[:],in:nil,in:.page){r in switch r{case .success(let v):print(v);case .failure(let e):print("FAIL",e)};exit(0)}}}
let app=NSApplication.shared;app.setActivationPolicy(.prohibited);let c=WKWebViewConfiguration();c.websiteDataStore=WKWebsiteDataStore.nonPersistent()
let width=Double(CommandLine.arguments[3])!;let w=WKWebView(frame:NSRect(x:0,y:0,width:width,height:900),configuration:c);let win=NSWindow(contentRect:w.frame,styleMask:[.borderless],backing:.buffered,defer:false);win.contentView=w
let d=D();w.navigationDelegate=d;w.loadFileURL(page,allowingReadAccessTo:page.deletingLastPathComponent());DispatchQueue.main.asyncAfter(deadline:.now()+50){print("TIMEOUT");exit(1)};app.run()
