const { Resvg } = require('@resvg/resvg-js');

function svgToPng(svg) {
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 800 } });
  return resvg.render().asPng();
}

function renderMainMenuCard() {
  const svg = `
<svg width="800" height="420" viewBox="0 0 800 420" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#050b18"/>
      <stop offset="100%" stop-color="#0c234d"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="48%" r="45%">
      <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#050b18" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="420" rx="24" fill="url(#bg)"/>
  <rect width="800" height="420" rx="24" fill="url(#glow)"/>
  <path d="M120 320 L210 245 L290 275 L400 175 L510 230 L615 125 L685 150" fill="none" stroke="#38bdf8" stroke-opacity="0.22" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="400" y="195" text-anchor="middle" fill="#e0f2fe" font-family="DejaVu Sans, Arial, sans-serif" font-size="76" font-weight="900" letter-spacing="4">POCKET</text>
  <text x="400" y="275" text-anchor="middle" fill="#38bdf8" font-family="DejaVu Sans, Arial, sans-serif" font-size="82" font-weight="900" letter-spacing="6">ROBOT</text>
  <rect x="290" y="305" width="220" height="32" rx="16" fill="#0f2957" stroke="#38bdf8" stroke-opacity="0.6" stroke-width="1.5"/>
  <text x="400" y="326" text-anchor="middle" fill="#bae6fd" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="700" letter-spacing="2">AI AUTOTRADE ENGINE</text>
</svg>`;
  return svgToPng(svg);
}

function renderAnalyzingCard() {
  const svg = `
<svg width="800" height="400" viewBox="0 0 800 400" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#060d1f"/>
      <stop offset="100%" stop-color="#0f2347"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="38%" r="42%">
      <stop offset="0%" stop-color="#0ea5e9" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#060d1f" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="400" rx="24" fill="url(#bg)"/>
  <rect width="800" height="400" rx="24" fill="url(#glow)"/>
  <circle cx="400" cy="145" r="56" fill="#0c1d3c" stroke="#38bdf8" stroke-width="4"/>
  <circle cx="380" cy="140" r="8" fill="#7dd3fc"/>
  <circle cx="420" cy="140" r="8" fill="#7dd3fc"/>
  <path d="M376 164 Q400 178 424 164" fill="none" stroke="#38bdf8" stroke-width="3.5" stroke-linecap="round"/>
  <text x="400" y="265" text-anchor="middle" fill="#ffffff" font-family="DejaVu Sans, Arial, sans-serif" font-size="38" font-weight="800" letter-spacing="2">AI IS ANALYZING</text>
  <text x="400" y="315" text-anchor="middle" fill="#38bdf8" font-family="DejaVu Sans, Arial, sans-serif" font-size="40" font-weight="900" letter-spacing="3">THE MARKET</text>
  <path d="M180 355 L240 355 L265 335 L295 370 L325 340 L355 360 L445 360 L475 332 L505 372 L535 342 L560 355 L620 355" fill="none" stroke="#38bdf8" stroke-opacity="0.65" stroke-width="3" stroke-linecap="round"/>
</svg>`;
  return svgToPng(svg);
}

function renderChoosePairCard() {
  const svg = `
<svg width="800" height="340" viewBox="0 0 800 340" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#070d1c"/>
      <stop offset="100%" stop-color="#142347"/>
    </linearGradient>
  </defs>
  <rect width="800" height="340" rx="24" fill="url(#bg)"/>
  <path d="M80 280 L180 220 L260 250 L380 160 L480 200 L600 100 L720 130" fill="none" stroke="#38bdf8" stroke-opacity="0.18" stroke-width="5"/>
  <rect x="265" y="65" width="270" height="34" rx="17" fill="#1e293b" stroke="#38bdf8" stroke-opacity="0.5"/>
  <text x="400" y="87" text-anchor="middle" fill="#7dd3fc" font-family="DejaVu Sans, Arial, sans-serif" font-size="14" font-weight="700" letter-spacing="2">HIGHEST WIN RATE</text>
  <text x="400" y="185" text-anchor="middle" fill="#ffffff" font-family="DejaVu Sans, Arial, sans-serif" font-size="54" font-weight="900" letter-spacing="2">CHOOSE</text>
  <text x="400" y="248" text-anchor="middle" fill="#38bdf8" font-family="DejaVu Sans, Arial, sans-serif" font-size="56" font-weight="900" letter-spacing="3">TRADING PAIR</text>
</svg>`;
  return svgToPng(svg);
}

function renderSignalCard(isBearish) {
  const accent = isBearish ? '#ef4444' : '#22c55e';
  const bgEnd = isBearish ? '#2b0910' : '#062616';
  const title = isBearish ? 'BEARISH SIGNAL' : 'BULLISH SIGNAL';
  const arrowPath = isBearish
    ? 'M340 120 L400 200 L460 120 M400 95 L400 198'
    : 'M340 180 L400 100 L460 180 M400 205 L400 102';

  const svg = `
<svg width="800" height="380" viewBox="0 0 800 380" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#090b10"/>
      <stop offset="100%" stop-color="${bgEnd}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="42%" r="48%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#090b10" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="380" rx="24" fill="url(#bg)"/>
  <rect width="800" height="380" rx="24" fill="url(#glow)"/>
  <circle cx="400" cy="150" r="72" fill="#0d1117" fill-opacity="0.7" stroke="${accent}" stroke-width="5"/>
  <path d="${arrowPath}" fill="none" stroke="${accent}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="400" y="300" text-anchor="middle" fill="${accent}" font-family="DejaVu Sans, Arial, sans-serif" font-size="60" font-weight="900" letter-spacing="3">${title}</text>
  <text x="400" y="338" text-anchor="middle" fill="#cbd5e1" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="600">${isBearish ? 'STRONG DOWNTREND DETECTED' : 'STRONG UPTREND DETECTED'}</text>
</svg>`;
  return svgToPng(svg);
}

function renderResultCard(isProfit) {
  const accent = isProfit ? '#22c55e' : '#ef4444';
  const bgEnd = isProfit ? '#062c18' : '#2f090e';
  const label = isProfit ? 'PROFIT' : 'LOSS';
  const sub = isProfit ? 'Well done, keep going' : 'Review settings &amp; try again';

  const svg = `
<svg width="800" height="380" viewBox="0 0 800 380" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#070a0f"/>
      <stop offset="100%" stop-color="${bgEnd}"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="40%" r="50%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#070a0f" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="380" rx="24" fill="url(#bg)"/>
  <rect width="800" height="380" rx="24" fill="url(#glow)"/>
  <path d="M350 185 L400 120 L450 185 M400 122 L400 215" fill="none" stroke="${accent}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" ${isProfit ? '' : 'transform="rotate(180 400 165)"'}/>
  <text x="400" y="290" text-anchor="middle" fill="${accent}" font-family="DejaVu Sans, Arial, sans-serif" font-size="82" font-weight="900" letter-spacing="5">${label}</text>
  <text x="400" y="330" text-anchor="middle" fill="#cbd5e1" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="600">${sub}</text>
</svg>`;
  return svgToPng(svg);
}

module.exports = {
  renderMainMenuCard,
  renderAnalyzingCard,
  renderChoosePairCard,
  renderSignalCard,
  renderResultCard,
};
