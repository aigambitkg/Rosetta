// Nur für tests/plan_faelle.py: spielt die Fälle mit app/Plan.swift nach. Aufruf: <Fälle> <Ergebnis>
import Foundation

func tu(_ p: Plan, _ o: [Any]) -> String {
    let a = o.count > 1 ? o[1] : "", b = o.count > 2 ? o[2] : ""
    func t(_ v: Any) -> String { (v as? String) ?? "" }
    func n(_ v: Any) -> Int { (v as? NSNumber)?.intValue ?? 0 }
    switch t(o[0]) {
    case "plan":
        let r = p.lesen(a)
        if !r.fehler.isEmpty { return r.fehler }
        p.setzen(r.schritte)
        return Plan.liste(r.schritte).joined(separator: " ")
    case "vorab": return p.vorab(t(a))
    case "nehmen":
        let r = p.nehmen(t(a), t(b))
        return "\(r.nr)|\(r.grund)"
    case "frei":
        let r = p.frei(t(a), t(b))
        return "\(r.nr)|\(r.grund)"
    case "fertig": p.fertig(n(a), (b as? Bool) == true)
    case "halt": return p.halt(n(a)) ? "ja" : "nein"
    case "weiter": p.haltWeiter(n(a))
    case "zaehlen": for _ in 0..<n(b) { p.zaehlen(t(a)) }
    case "grenze": return p.grenze(n(a))
    case "verlaengern": p.verlaengern(t(a), n(b))
    default: return "\(p.nummer) \(p.abgewiesen) \(p.erfuellt() ? "erfuellt" : "offen") \(p.abgleich().joined(separator: " "))"
    }
    return ""
}

let args = CommandLine.arguments
let faelle = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: args[1]))) as! [[String: Any]]
let aus = faelle.map { f -> [String] in
    let p = Plan(pflicht: (f["pflicht"] as? Bool) == true)
    return (f["ops"] as! [[Any]]).map { tu(p, $0) }
}
try JSONSerialization.data(withJSONObject: ["aus": aus, "grund": Plan.grund]).write(to: URL(fileURLWithPath: args[2]))
