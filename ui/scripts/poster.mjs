// Makes the A4 "This motor won't start" poster with a QR code to the challenge.
//   node scripts/poster.mjs https://the-public-address out.svg
// Print it from a browser at 100%. The address must be the public one: a QR for
// localhost opens nothing on anybody else's phone.
import { writeFileSync } from "node:fs";
import QRCode from "qrcode";

const [address, out = "motor-poster.svg"] = process.argv.slice(2);
if (!/^https?:\/\//.test(address || "")) {
  console.error("Give the public address, for example: node scripts/poster.mjs https://arc.example.org");
  process.exit(1);
}
const link = new URL("motor.html", address.endsWith("/") ? address : `${address}/`).href;
const { modules } = QRCode.create(link, { errorCorrectionLevel: "Q" });
const cell = 84 / modules.size; // an 84 mm code reads from across a corridor
let dots = "";
for (let y = 0; y < modules.size; y++)
  for (let x = 0; x < modules.size; x++)
    if (modules.get(y, x)) dots += `M${(63 + x * cell).toFixed(3)} ${(176 + y * cell).toFixed(3)}h${cell.toFixed(3)}v${cell.toFixed(3)}h-${cell.toFixed(3)}z`;

const coils = Array.from({ length: 24 }, (_, i) => `<circle cx="90" cy="87" r="4.2" transform="rotate(${i * 15} 90 122)"/>`).join("");
const font = 'font-family="Geist, system-ui, sans-serif" font-weight="700"';
const shown = link.replace(/^https?:\/\//, "").replace(/&/g, "&amp;").replace(/</g, "&lt;");

writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297">
  <rect width="210" height="297" fill="#2f7340"/>
  <g fill="#ffffff" ${font}>
    <text x="16" y="32" font-size="24" letter-spacing="-1">This motor</text>
    <text x="16" y="56" font-size="24" letter-spacing="-1">won't start.</text>
    <text x="16" y="80" font-size="24" letter-spacing="-1" fill="#ffe27a">Fix it.</text>
    <text x="194" y="16" font-size="9" text-anchor="end">Arc</text>
  </g>
  <g transform="translate(36 -5)">
    <circle cx="90" cy="122" r="46" fill="#fff"/><circle cx="90" cy="122" r="40" fill="#224a32"/>
    <g fill="#e07a3f">${coils}</g>
    <circle cx="90" cy="122" r="25" fill="#c5d9ca"/><circle cx="90" cy="122" r="12" fill="#fff"/><circle cx="90" cy="122" r="4" fill="#1b2430"/>
    <path d="M90 110H150V140" fill="none" stroke="#fff" stroke-width="2"/>
    <rect x="136" y="140" width="28" height="24" fill="#e07a3f" stroke="#1b2430" stroke-width="2"/>
  </g>
  <rect x="55" y="168" width="100" height="100" fill="#fff"/>
  <path d="${dots}" fill="#1b2430"/>
  <g fill="#ffffff" ${font} text-anchor="middle">
    <text x="105" y="280" font-size="8">Scan it. No sign-in.</text>
    <text x="105" y="290" font-size="4.5">${shown}</text>
  </g>
</svg>
`);
console.log(`${out}: opens ${link}`);
