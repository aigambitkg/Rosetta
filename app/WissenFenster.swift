// Rosetta für macOS: Anbindung der Wissensbasis an das Fenster (Nachricht „wissen“ der Oberfläche). Die Regeln stehen in Wissen.swift.
import Cocoa
import PDFKit
import UniformTypeIdentifiers

extension AppDelegate {
    func wissenNachricht(_ body: [String: Any]) {
        let id = (body["id"] as? String) ?? "", op = (body["op"] as? String) ?? ""
        func antwort(_ res: [String: Any]) {
            web.evaluateJavaScript("window.__appWissen&&window.__appWissen(\(json(id)),\(json(res)));", completionHandler: nil)
        }
        switch op {
        case "lesen": antwort(Wissen.lesen(dataDir))
        case "speichern": antwort(Wissen.speichern(dataDir, body["name"] as? String, body["content"] as? String))
        case "loeschen": antwort(Wissen.loeschen(dataDir, body["name"] as? String))
        case "datei":
            // The person picks one file. Rosetta reads it, nothing more: no copy is kept, nothing is opened or run.
            let panel = NSOpenPanel()
            panel.message = tr("Datei ins Wissen aufnehmen", "Add a file to the knowledge base")
            panel.prompt = tr("Aufnehmen", "Add")
            panel.allowsMultipleSelection = false
            panel.canChooseDirectories = false
            panel.allowedContentTypes = Wissen.arten.compactMap { UTType(filenameExtension: $0) }
            panel.beginSheetModal(for: window) { result in
                guard result == .OK, let u = panel.url else { antwort(["ok": false, "abgebrochen": true]); return }
                var res = Wissen.datei(u)
                // the reader of the page comes first, the same on every system; PDFKit only steps in where that one cannot read the file
                if res["ok"] as? Bool == true, u.pathExtension.lowercased() == "pdf",
                   let t = PDFDocument(url: u)?.string?.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty {
                    res["text"] = String(t.prefix(Wissen.maxText))
                    res["weg"] = "pdfkit"
                }
                antwort(res)
            }
        default: antwort(["ok": false, "fehler": "unbekannt"])
        }
    }
}
