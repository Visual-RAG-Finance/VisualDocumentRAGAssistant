// Draws a sample page for the mock API. The real backend returns rendered PNG files.

const WIDTH = 612;
const HEIGHT = 792;

function textLines(top: number, count: number): string {
  let lines = "";
  for (let index = 0; index < count; index += 1) {
    const width = index % 4 === 3 ? 340 : 500;
    lines += `<rect x="56" y="${top + index * 22}" width="${width}" height="9" fill="#d9d9d9"/>`;
  }
  return lines;
}

function incidentsChart(): string {
  const bars = [
    { label: "Q1", height: 150, fill: "#cfcfcf" },
    { label: "Q2", height: 240, fill: "#cfcfcf" },
    { label: "Q3", height: 195, fill: "#cfcfcf" },
    { label: "Q4", height: 300, fill: "#111111" },
  ];
  const base = 560;
  const drawn = bars
    .map(
      (bar, index) =>
        `<rect x="${130 + index * 95}" y="${base - bar.height}" width="65" height="${bar.height}" fill="${bar.fill}"/>` +
        `<text x="${162 + index * 95}" y="${base + 22}" font-size="14" text-anchor="middle" fill="#404040">${bar.label}</text>`,
    )
    .join("");
  return (
    `<text x="306" y="130" font-size="18" font-weight="600" text-anchor="middle" fill="#404040">Incidents by quarter</text>` +
    drawn +
    `<rect x="105" y="${base}" width="400" height="1" fill="#767676"/>` +
    `<text x="306" y="625" font-size="13" text-anchor="middle" fill="#6b6b6b">Figure 3. Incidents by quarter</text>`
  );
}

export function samplePageSvg(filename: string, pageNumber: number): string {
  const isFigurePage = filename === "Q3_Safety_Audit.pdf" && pageNumber === 11;
  const isScanned = filename.includes("Scan");
  const background = isScanned ? "#f3f3f1" : "#ffffff";
  const body = isFigurePage ? incidentsChart() : textLines(120, 26);

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" font-family="sans-serif">` +
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${background}"/>` +
    `<text x="56" y="76" font-size="16" font-weight="600" fill="#404040">${filename}</text>` +
    body +
    `<text x="556" y="760" font-size="12" text-anchor="end" fill="#6b6b6b">Page ${pageNumber}</text>` +
    `</svg>`
  );
}
