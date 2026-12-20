// Nur für tests/harness/pruefung_faelle.py: führt die Swift-Fassung der Eingangsprüfung gegen die gemeinsamen Fälle aus.
import Foundation

let args = CommandLine.arguments
let data = try! Data(contentsOf: URL(fileURLWithPath: args[1]))
let root = try! JSONSerialization.jsonObject(with: data) as! [String: Any]
var all: [[String: Any]] = []
for f in root["faelle"] as! [[String: Any]] {
    let r = Pruefung.pruefen(f["text"] as! String, f["quelle"] as! String, cloud: (f["cloud"] as? Bool) ?? false)
    all.append(["urteil": r.urteil, "treffer": r.treffer.map { ["id": $0.id, "art": $0.art] }, "text": r.text, "entfernt": r.entfernt, "versteckt": r.versteckt])
}
try! JSONSerialization.data(withJSONObject: all).write(to: URL(fileURLWithPath: args[2]))
