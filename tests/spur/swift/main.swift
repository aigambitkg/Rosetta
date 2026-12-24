// Nur für tests/spur_faelle.py: spielt die Schritte aus der Datei mit app/Spur.swift nach. Aufruf: <Fälle> <Ordner> <Ergebnis>
// Auf dem Mac liefert CryptoKit die Prüfsumme; hier steht eine eigene, damit die Prüfung auch unter Linux läuft.
import Foundation

func sha256(_ data: Data) -> String {
    func bruch(_ x: Double) -> UInt32 { UInt32((x - x.rounded(.down)) * 4294967296.0) }
    var prim: [Int] = [], z = 2
    while prim.count < 64 { if !prim.contains(where: { z % $0 == 0 }) { prim.append(z) }; z += 1 }
    let k = prim.map { bruch(cbrt(Double($0))) }
    var h = prim.prefix(8).map { bruch(Double($0).squareRoot()) }
    var m = [UInt8](data)
    let bits = UInt64(m.count) * 8
    m.append(0x80)
    while m.count % 64 != 56 { m.append(0) }
    for i in (0..<8).reversed() { m.append(UInt8(truncatingIfNeeded: bits >> UInt64(i * 8))) }
    func rot(_ x: UInt32, _ n: UInt32) -> UInt32 { (x >> n) | (x << (32 - n)) }
    for b in stride(from: 0, to: m.count, by: 64) {
        var w = (0..<16).map { i in (0..<4).reduce(UInt32(0)) { $0 << 8 | UInt32(m[b + i * 4 + $1]) } }
        for i in 16..<64 {
            let s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >> 3)
            let s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >> 10)
            w.append(w[i - 16] &+ s0 &+ w[i - 7] &+ s1)
        }
        var v = h
        for i in 0..<64 {
            let s1 = rot(v[4], 6) ^ rot(v[4], 11) ^ rot(v[4], 25)
            let ch = (v[4] & v[5]) ^ (~v[4] & v[6])
            let t1 = v[7] &+ s1 &+ ch &+ k[i] &+ w[i]
            let s0 = rot(v[0], 2) ^ rot(v[0], 13) ^ rot(v[0], 22)
            let maj = (v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2])
            v = [t1 &+ s0 &+ maj, v[0], v[1], v[2], v[3] &+ t1, v[4], v[5], v[6]]
        }
        for i in 0..<8 { h[i] = h[i] &+ v[i] }
    }
    return h.map { String(format: "%08x", $0) }.joined()
}

let a = CommandLine.arguments
let faelle = try JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: a[1]))) as! [[String: Any]]
let ordner = URL(fileURLWithPath: a[2])
var aus: [Any] = [], live: [String] = []
var jetzt = Date(timeIntervalSince1970: 0), zufall = ""
let spur = Spur(ordner, sha256: sha256, melden: { live.append($0) })
let inh = SpurInhalte(ordner.appendingPathComponent("inhalte"))
spur.jetzt = { jetzt }
spur.zufall = { zufall }
inh.jetzt = { jetzt }
let iso = DateFormatter()
iso.locale = Locale(identifier: "en_US_POSIX")
iso.timeZone = TimeZone(secondsFromGMT: 0)
iso.dateFormat = "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'"
var lauf = SpurLauf(id: "")
for s in faelle {
    func t(_ k: String) -> String { (s[k] as? String) ?? "" }
    let d = (s["daten"] as? [String: Any]) ?? [:]
    let von = t("von").isEmpty ? "app" : t("von")
    if let z = iso.date(from: t("zeit")) { jetzt = z }
    if !t("zufall").isEmpty { zufall = t("zufall") }
    var r: Any = "ok"
    do {
        switch t("tu") {
        case "beginn": lauf = try spur.beginn(d); r = lauf.id
        case "start": r = try spur.start(lauf, t("art"), d, von: von)
        case "ende": try spur.ende(lauf, (s["nr"] as! NSNumber).intValue, d)
        case "eintrag": r = try spur.eintrag(lauf, t("art"), d, von: von)
        case "schluss": let x = try spur.schluss(lauf, d); r = [x["lauf"]!, x["schritte"]!, x["summe"]!]
        case "aufraeumen": r = spur.aufraeumen((s["monate"] as! NSNumber).intValue)
        case "datei":
            let u = ordner.appendingPathComponent(t("name"))
            try FileManager.default.createDirectory(at: u.deletingLastPathComponent(), withIntermediateDirectories: true)
            try Spur.anhaengen(Data(t("text").utf8), u)
        case "inhalt": r = inh.anhaengen(t("zeile"))
        case "inhaltLesen": r = inh.lesen(t("lauf"))
        case "inhaltAufraeumen": r = inh.aufraeumen(alles: s["alles"] as! Bool)
        default: break
        }
    } catch { r = "SpurFehler" }
    aus.append(r)
}
try JSONSerialization.data(withJSONObject: ["aus": aus, "live": live]).write(to: URL(fileURLWithPath: a[3]))
