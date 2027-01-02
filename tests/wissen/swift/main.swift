// Nur für tests/wissen_faelle.py: spielt die Schritte aus der Datei mit app/Wissen.swift nach. Aufruf: <Fälle> <Datenordner> <Ergebnis>
import Foundation

let a = CommandLine.arguments
let dir = URL(fileURLWithPath: a[2])
let faelle = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: a[1]))) as! [[String: Any]]
var aus: [Any] = []
for e in faelle {
    let op = e["op"] as? String ?? "", name = e["name"] as? String
    let content = (e["mal"] as? Int).map { String(repeating: "x", count: $0) } ?? (e["content"] as? String)
    switch op {
    case "name": aus.append(Wissen.nameOk(name))
    case "speichern": aus.append(Wissen.speichern(dir, name, content))
    case "loeschen": aus.append(Wissen.loeschen(dir, name))
    case "lesen": aus.append(Wissen.lesen(dir))
    case "datei": aus.append(Wissen.datei(dir.appendingPathComponent(e["pfad"] as? String ?? "")))
    default: break
    }
}
try! JSONSerialization.data(withJSONObject: aus).write(to: URL(fileURLWithPath: a[3]))
