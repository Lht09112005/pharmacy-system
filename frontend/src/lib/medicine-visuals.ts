/**
 * Realistic, distinct medicine product packaging visuals (SVG Data URIs)
 * and default pharmaceutical metadata for each medicine in the catalog.
 * Loads instantaneously (0ms) and never breaks offline or online.
 */

export interface MedicineVisualMeta {
  supplierId: number | null;
  supplierName: string;
  manufacturer: string;
  packagingSpec: string;
  costPrice: number;
  imageUrl: string;
}

export interface SaleUnitOption {
  unitLabel: string; // e.g., "Viên", "Vỉ", "Hộp", "Lọ", "Gói"
  displayLabel: string; // e.g., "Viên", "Vỉ (10 Viên)", "Hộp (100 Viên)"
  multiplier: number; // Base units per 1 sale unit (e.g. 10 Viên per 1 Vỉ)
}

/**
 * Returns real-world retail sale & import unit options (Viên / Vỉ / Hộp / Lọ / Gói / Thùng)
 * mapped dynamically from the medicine's `packagingSpec` and base inventory unit (`unit`).
 */
export function getSaleUnitOptions(med: {
  id: number;
  name?: string;
  unit: string;
  packagingSpec?: string | null;
}): SaleUnitOption[] {
  const baseUnit = (med.unit || "Viên").trim();
  const baseLower = baseUnit.toLowerCase();
  const spec =
    (med.packagingSpec && med.packagingSpec.trim()) ||
    DEFAULT_MEDICINE_VISUALS[med.id]?.packagingSpec ||
    "";

  // 1. Parse "Hộp X vỉ × Y viên/ống/gói"
  const blisterMatch = spec.match(
    /hộp\s*(\d+)\s*vỉ\s*[x×*]\s*(\d+)\s*(viên|ống|gói)/i
  );
  if (blisterMatch && baseLower === blisterMatch[3].toLowerCase()) {
    const blistersPerBox = parseInt(blisterMatch[1], 10);
    const itemsPerBlister = parseInt(blisterMatch[2], 10);
    const itemsPerBox = blistersPerBox * itemsPerBlister;
    if (blistersPerBox > 0 && itemsPerBlister > 0) {
      return [
        {
          unitLabel: baseUnit,
          displayLabel: `${baseUnit} lẻ (1 ${baseUnit})`,
          multiplier: 1,
        },
        {
          unitLabel: "Vỉ",
          displayLabel: `Vỉ (${itemsPerBlister} ${baseUnit})`,
          multiplier: itemsPerBlister,
        },
        {
          unitLabel: "Hộp",
          displayLabel: `Hộp (${blistersPerBox} vỉ = ${itemsPerBox} ${baseUnit})`,
          multiplier: itemsPerBox,
        },
      ];
    }
  }

  // 2. Parse "Hộp X viên / gói / ống / lọ / tuýp / chai"
  const directBoxMatch = spec.match(
    /hộp\s*(\d+)\s*(viên|gói|ống|lọ|tuýp|chai)/i
  );
  if (directBoxMatch && baseLower === directBoxMatch[2].toLowerCase()) {
    const countPerBox = parseInt(directBoxMatch[1], 10);
    if (countPerBox > 1) {
      return [
        {
          unitLabel: baseUnit,
          displayLabel: `${baseUnit} lẻ (1 ${baseUnit})`,
          multiplier: 1,
        },
        {
          unitLabel: "Hộp",
          displayLabel: `Hộp (${countPerBox} ${baseUnit})`,
          multiplier: countPerBox,
        },
      ];
    }
  }

  // 3. Parse "Lọ/Tuýp X viên" when baseUnit is "Viên"
  const bottleMatch = spec.match(/(lọ|tuýp)\s*(\d+)\s*viên/i);
  if (bottleMatch && baseLower === "viên") {
    const containerLabel =
      bottleMatch[1].charAt(0).toUpperCase() +
      bottleMatch[1].slice(1).toLowerCase();
    const pillsPerBottle = parseInt(bottleMatch[2], 10);
    if (pillsPerBottle > 1) {
      return [
        {
          unitLabel: "Viên",
          displayLabel: "Viên lẻ (1 Viên)",
          multiplier: 1,
        },
        {
          unitLabel: containerLabel,
          displayLabel: `${containerLabel} (${pillsPerBottle} Viên)`,
          multiplier: pillsPerBottle,
        },
      ];
    }
  }

  // 4. Fallback for "Viên" when packagingSpec is empty or unparsed:
  // only expose base unit "Viên" unless standard blister/box is explicitly specified,
  // avoiding wrong hardcoded guesses while keeping 1 Viên accurate.
  return [
    {
      unitLabel: baseUnit,
      displayLabel: baseUnit,
      multiplier: 1,
    },
  ];
}

/**
 * Returns wholesale/warehouse import unit options mapped to base unit (`unit`),
 * derived dynamically from `packagingSpec` without hardcoding medicine names.
 */
export function getImportUnitOptions(med: {
  id: number;
  name?: string;
  unit: string;
  packagingSpec?: string | null;
}): SaleUnitOption[] {
  const saleUnits = getSaleUnitOptions(med);
  if (saleUnits.length > 1) {
    return saleUnits;
  }
  const baseUnit = (med.unit || "Viên").trim();
  const baseLower = baseUnit.toLowerCase();
  if (baseLower === "lọ" || baseLower === "chai" || baseLower === "tuýp") {
    return [
      {
        unitLabel: baseUnit,
        displayLabel: `1 ${baseUnit}`,
        multiplier: 1,
      },
      {
        unitLabel: `Thùng 20 ${baseUnit}`,
        displayLabel: `Thùng (20 ${baseUnit})`,
        multiplier: 20,
      },
    ];
  }
  return saleUnits;
}

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    svg.replace(/\s+/g, " ").trim()
  )}`;
}

/** 1. Hapacol 650 DHG — Hộp thuốc xanh lá đặc trưng của DHG Pharma */
const HAPACOL_650_SVG = svgToDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <rect width="240" height="240" rx="22" fill="#f0fdf4"/>
  <!-- Shadow -->
  <ellipse cx="120" cy="206" rx="78" ry="10" fill="#bbf7d0" opacity="0.7"/>
  <!-- 3D Box Side -->
  <polygon points="34,62 50,48 206,48 190,62" fill="#15803d"/>
  <polygon points="190,62 206,48 206,184 190,198" fill="#166534"/>
  <!-- Main Box Front -->
  <rect x="34" y="62" width="156" height="136" rx="8" fill="#ffffff" stroke="#16a34a" stroke-width="3"/>
  <!-- Green Top Banner -->
  <path d="M34 70 Q34 62 42 62 L182 62 Q190 62 190 70 L190 102 L34 102 Z" fill="#16a34a"/>
  <text x="46" y="81" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#dcfce7">DHG PHARMA</text>
  <rect x="142" y="69" width="38" height="18" rx="4" fill="#ffffff"/>
  <text x="161" y="82" text-anchor="middle" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#15803d">OTC</text>
  <!-- Brand Name -->
  <text x="46" y="132" font-family="Arial, sans-serif" font-size="22" font-weight="900" fill="#15803d">HAPACOL</text>
  <rect x="148" y="113" width="34" height="24" rx="5" fill="#dc2626"/>
  <text x="165" y="130" text-anchor="middle" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#ffffff">650</text>
  <!-- Active Ingredient -->
  <text x="46" y="152" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#334155">Paracetamol 650 mg</text>
  <text x="46" y="169" font-family="Arial, sans-serif" font-size="10.5" fill="#64748b">Giảm đau - Hạ sốt nhanh</text>
  <!-- Tablet illustration -->
  <rect x="136" y="158" width="42" height="18" rx="9" fill="#22c55e" stroke="#15803d" stroke-width="1.5"/>
  <line x1="157" y1="158" x2="157" y2="176" stroke="#ffffff" stroke-width="1.5"/>
  <!-- Packaging -->
  <text x="46" y="188" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#0f172a">Hộp 10 vỉ × 10 viên nén</text>
</svg>
`);

/** 2. Augmentin 1g GSK — Hộp kháng sinh trắng - xanh tím y khoa GSK */
const AUGMENTIN_1G_SVG = svgToDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <rect width="240" height="240" rx="22" fill="#eff6ff"/>
  <ellipse cx="120" cy="206" rx="78" ry="10" fill="#bfdbfe" opacity="0.7"/>
  <!-- 3D Box Side -->
  <polygon points="30,66 46,52 210,52 194,66" fill="#1e3a8a"/>
  <polygon points="194,66 210,52 210,182 194,196" fill="#172554"/>
  <!-- Main Box Front -->
  <rect x="30" y="66" width="164" height="130" rx="8" fill="#ffffff" stroke="#1d4ed8" stroke-width="2.5"/>
  <!-- Left Accent Stripe -->
  <rect x="30" y="66" width="14" height="130" rx="4" fill="#1d4ed8"/>
  <!-- GSK & Rx badge -->
  <text x="54" y="88" font-family="Arial, sans-serif" font-size="12" font-weight="900" fill="#ea580c">GSK</text>
  <rect x="148" y="74" width="36" height="18" rx="4" fill="#fef3c7" stroke="#d97706" stroke-width="1"/>
  <text x="166" y="87" text-anchor="middle" font-family="Arial, sans-serif" font-size="10.5" font-weight="bold" fill="#b45309">Rx</text>
  <!-- Title -->
  <text x="54" y="118" font-family="Arial, sans-serif" font-size="20" font-weight="900" fill="#1e3a8a">AUGMENTIN</text>
  <text x="54" y="138" font-family="Arial, sans-serif" font-size="16" font-weight="900" fill="#7c3aed">1g</text>
  <text x="80" y="137" font-family="Arial, sans-serif" font-size="10.5" font-weight="bold" fill="#475569">875mg / 125mg</text>
  <!-- Active Ingredient -->
  <text x="54" y="157" font-family="Arial, sans-serif" font-size="10.5" font-weight="bold" fill="#334155">Amoxicillin + Acid Clavulanic</text>
  <!-- Film-coated tablet -->
  <rect x="54" y="168" width="126" height="18" rx="4" fill="#eff6ff"/>
  <text x="60" y="181" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#1d4ed8">Hộp 2 vỉ × 7 viên nén bao phim</text>
</svg>
`);

/** 3. Panadol Extra Đỏ — Hộp đỏ tươi đặc trưng của GSK */
const PANADOL_EXTRA_SVG = svgToDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <rect width="240" height="240" rx="22" fill="#fef2f2"/>
  <ellipse cx="120" cy="206" rx="78" ry="10" fill="#fecaca" opacity="0.7"/>
  <!-- 3D Box -->
  <polygon points="34,64 50,50 206,50 190,64" fill="#991b1b"/>
  <polygon points="190,64 206,50 206,184 190,198" fill="#7f1d1d"/>
  <rect x="34" y="64" width="156" height="134" rx="8" fill="#dc2626" stroke="#991b1b" stroke-width="2.5"/>
  <!-- White Diagonal / Wave Card -->
  <path d="M34 140 L190 122 L190 198 L34 198 Z" fill="#ffffff"/>
  <text x="48" y="86" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#fecaca">GSK HEALTHCARE</text>
  <text x="48" y="114" font-family="Arial, sans-serif" font-size="23" font-weight="900" fill="#ffffff">Panadol</text>
  <rect x="142" y="96" width="40" height="22" rx="5" fill="#facc15"/>
  <text x="162" y="111" text-anchor="middle" font-family="Arial, sans-serif" font-size="11.5" font-weight="900" fill="#7f1d1d">EXTRA</text>
  <!-- Bottom details -->
  <text x="48" y="158" font-family="Arial, sans-serif" font-size="11.5" font-weight="bold" fill="#991b1b">Paracetamol 500mg</text>
  <text x="48" y="173" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#dc2626">+ Caffeine 65mg</text>
  <text x="48" y="190" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#475569">Hộp 15 vỉ × 12 viên nén</text>
</svg>
`);

/** 4. Nexium Mups 40mg — Hộp tím đậm & vàng đặc trưng của AstraZeneca */
const NEXIUM_MUPS_40_SVG = svgToDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <rect width="240" height="240" rx="22" fill="#faf5ff"/>
  <ellipse cx="120" cy="206" rx="78" ry="10" fill="#e9d5ff" opacity="0.7"/>
  <!-- 3D Box -->
  <polygon points="34,64 50,50 206,50 190,64" fill="#4c1d95"/>
  <polygon points="190,64 206,50 206,184 190,198" fill="#3b0764"/>
  <rect x="34" y="64" width="156" height="134" rx="8" fill="#581c87" stroke="#3b0764" stroke-width="2.5"/>
  <!-- Gold Accent Bar -->
  <rect x="34" y="134" width="156" height="8" fill="#facc15"/>
  <rect x="34" y="142" width="156" height="56" rx="4" fill="#ffffff"/>
  <text x="48" y="85" font-family="Arial, sans-serif" font-size="10.5" font-weight="bold" fill="#e9d5ff">AstraZeneca • Rx</text>
  <text x="48" y="114" font-family="Arial, sans-serif" font-size="21" font-weight="900" fill="#ffffff">Nexium</text>
  <text x="128" y="114" font-family="Arial, sans-serif" font-size="15" font-weight="bold" fill="#facc15">MUPS</text>
  <text x="48" y="129" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#fde047">40 mg</text>
  <!-- Bottom info -->
  <text x="48" y="161" font-family="Arial, sans-serif" font-size="11.5" font-weight="bold" fill="#581c87">Esomeprazole 40mg</text>
  <text x="48" y="177" font-family="Arial, sans-serif" font-size="10" fill="#475569">Viên nén kháng dịch vị dạ dày</text>
  <text x="48" y="191" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#1e293b">Hộp 4 vỉ × 7 viên</text>
</svg>
`);

/** 5. Berberin BM 100mg — Lọ nhựa trắng nắp vàng cam đặc trưng (Lọ 100 viên) */
const BERBERIN_BOTTLE_SVG = svgToDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <rect width="240" height="240" rx="22" fill="#fffbeb"/>
  <ellipse cx="120" cy="212" rx="56" ry="9" fill="#fde68a" opacity="0.8"/>
  <!-- Bottle Cap (Ribbed Amber/Orange) -->
  <rect x="82" y="28" width="76" height="26" rx="6" fill="#d97706" stroke="#b45309" stroke-width="2"/>
  <line x1="94" y1="28" x2="94" y2="54" stroke="#f59e0b" stroke-width="2"/>
  <line x1="106" y1="28" x2="106" y2="54" stroke="#f59e0b" stroke-width="2"/>
  <line x1="120" y1="28" x2="120" y2="54" stroke="#f59e0b" stroke-width="2"/>
  <line x1="134" y1="28" x2="134" y2="54" stroke="#f59e0b" stroke-width="2"/>
  <line x1="146" y1="28" x2="146" y2="54" stroke="#f59e0b" stroke-width="2"/>
  <!-- Bottle Neck -->
  <rect x="88" y="54" width="64" height="14" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2"/>
  <!-- Bottle Body -->
  <rect x="64" y="66" width="112" height="142" rx="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="2.5"/>
  <!-- Label on Bottle -->
  <rect x="66" y="90" width="108" height="94" fill="#fef3c7" stroke="#f59e0b" stroke-width="1.5"/>
  <rect x="66" y="90" width="108" height="22" fill="#15803d"/>
  <text x="120" y="105" text-anchor="middle" font-family="Arial, sans-serif" font-size="10.5" font-weight="bold" fill="#ffffff">ĐÔNG DƯỢC BM</text>
  <text x="120" y="130" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" font-weight="900" fill="#b45309">BERBERIN</text>
  <text x="120" y="146" text-anchor="middle" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#15803d">100 mg</text>
  <text x="120" y="162" text-anchor="middle" font-family="Arial, sans-serif" font-size="9.5" font-weight="bold" fill="#475569">Berberin clorid</text>
  <rect x="82" y="167" width="76" height="14" rx="4" fill="#d97706"/>
  <text x="120" y="177" text-anchor="middle" font-family="Arial, sans-serif" font-size="9.5" font-weight="bold" fill="#ffffff">LỌ 100 VIÊN</text>
  <!-- Yellow coated pills at bottom -->
  <circle cx="95" cy="196" r="5" fill="#facc15" stroke="#ca8a04" stroke-width="1"/>
  <circle cx="112" cy="198" r="5" fill="#facc15" stroke="#ca8a04" stroke-width="1"/>
  <circle cx="129" cy="196" r="5" fill="#facc15" stroke="#ca8a04" stroke-width="1"/>
  <circle cx="145" cy="197" r="5" fill="#facc15" stroke="#ca8a04" stroke-width="1"/>
</svg>
`);

/** 6. Oresol 245 DHG (Cam) — Gói thuốc bột pha uống hương cam DHG */
const ORESOL_ORANGE_SVG = svgToDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <rect width="240" height="240" rx="22" fill="#fff7ed"/>
  <ellipse cx="120" cy="212" rx="64" ry="9" fill="#fed7aa" opacity="0.8"/>
  <!-- Sachet Foil Packet -->
  <rect x="52" y="34" width="136" height="172" rx="8" fill="#ffffff" stroke="#ea580c" stroke-width="2.5"/>
  <!-- Serrated Foil Top & Bottom -->
  <rect x="52" y="34" width="136" height="12" rx="3" fill="#fdba74"/>
  <rect x="52" y="194" width="136" height="12" rx="3" fill="#fdba74"/>
  <!-- Orange Banner -->
  <rect x="54" y="46" width="132" height="58" fill="#f97316"/>
  <text x="66" y="64" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#ffedd5">DHG PHARMA</text>
  <text x="66" y="88" font-family="Arial, sans-serif" font-size="21" font-weight="900" fill="#ffffff">ORESOL 245</text>
  <text x="66" y="100" font-family="Arial, sans-serif" font-size="9.5" font-weight="bold" fill="#fef08a">CÔNG THỨC ĐỘ THẨM THẤU THẤP</text>
  <!-- Orange Fruit Illustration -->
  <circle cx="152" cy="144" r="22" fill="#fb923c" stroke="#ea580c" stroke-width="2"/>
  <circle cx="146" cy="138" r="2" fill="#ffedd5"/>
  <path d="M152 122 Q160 112 168 118 Q160 126 152 122 Z" fill="#16a34a"/>
  <!-- Details -->
  <text x="64" y="128" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#9a3412">Bù nước &amp; Điện giải</text>
  <text x="64" y="144" font-family="Arial, sans-serif" font-size="10.5" font-weight="bold" fill="#ea580c">Hương Cam dễ uống</text>
  <text x="64" y="162" font-family="Arial, sans-serif" font-size="10" fill="#475569">Pha 1 gói trong 200ml</text>
  <rect x="64" y="170" width="66" height="18" rx="4" fill="#ffedd5"/>
  <text x="97" y="183" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#c2410c">Gói 4.1g</text>
</svg>
`);

function createBoxSvg(opts: {
  bg: string;
  shadow: string;
  primary: string;
  dark: string;
  maker: string;
  badge: string;
  title: string;
  dosageBadge?: string;
  ingredient: string;
  subline: string;
  pack: string;
}): string {
  return svgToDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <rect width="240" height="240" rx="22" fill="${opts.bg}"/>
  <ellipse cx="120" cy="206" rx="78" ry="10" fill="${opts.shadow}" opacity="0.7"/>
  <polygon points="34,62 50,48 206,48 190,62" fill="${opts.primary}"/>
  <polygon points="190,62 206,48 206,184 190,198" fill="${opts.dark}"/>
  <rect x="34" y="62" width="156" height="136" rx="8" fill="#ffffff" stroke="${opts.primary}" stroke-width="2.5"/>
  <path d="M34 70 Q34 62 42 62 L182 62 Q190 62 190 70 L190 100 L34 100 Z" fill="${opts.primary}"/>
  <text x="45" y="81" font-family="Arial, sans-serif" font-size="10.5" font-weight="bold" fill="#ffffff">${opts.maker}</text>
  <rect x="144" y="68" width="38" height="18" rx="4" fill="#ffffff"/>
  <text x="163" y="81" text-anchor="middle" font-family="Arial, sans-serif" font-size="10.5" font-weight="bold" fill="${opts.dark}">${opts.badge}</text>
  <text x="45" y="128" font-family="Arial, sans-serif" font-size="18.5" font-weight="900" fill="${opts.dark}">${opts.title}</text>
  ${
    opts.dosageBadge
      ? `<rect x="138" y="111" width="44" height="22" rx="5" fill="${opts.primary}"/><text x="160" y="126" text-anchor="middle" font-family="Arial, sans-serif" font-size="10.5" font-weight="bold" fill="#ffffff">${opts.dosageBadge}</text>`
      : ""
  }
  <text x="45" y="149" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#334155">${opts.ingredient}</text>
  <text x="45" y="166" font-family="Arial, sans-serif" font-size="10" fill="#64748b">${opts.subline}</text>
  <rect x="45" y="173" width="134" height="17" rx="4" fill="${opts.bg}"/>
  <text x="52" y="185" font-family="Arial, sans-serif" font-size="9.5" font-weight="bold" fill="${opts.dark}">${opts.pack}</text>
</svg>
  `);
}

function createLiquidBottleSvg(opts: {
  bg: string;
  shadow: string;
  capColor: string;
  bodyFill: string;
  labelColor: string;
  maker: string;
  title: string;
  subtitle: string;
  pack: string;
}): string {
  return svgToDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <rect width="240" height="240" rx="22" fill="${opts.bg}"/>
  <ellipse cx="120" cy="212" rx="54" ry="9" fill="${opts.shadow}" opacity="0.75"/>
  <rect x="92" y="24" width="56" height="24" rx="5" fill="${opts.capColor}"/>
  <rect x="98" y="48" width="44" height="16" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>
  <rect x="68" y="64" width="104" height="142" rx="20" fill="${opts.bodyFill}" stroke="${opts.labelColor}" stroke-width="2.5"/>
  <rect x="72" y="92" width="96" height="90" rx="6" fill="#ffffff" stroke="${opts.labelColor}" stroke-width="1.5"/>
  <rect x="72" y="92" width="96" height="22" rx="4" fill="${opts.labelColor}"/>
  <text x="120" y="107" text-anchor="middle" font-family="Arial, sans-serif" font-size="9.5" font-weight="bold" fill="#ffffff">${opts.maker}</text>
  <text x="120" y="132" text-anchor="middle" font-family="Arial, sans-serif" font-size="15.5" font-weight="900" fill="${opts.labelColor}">${opts.title}</text>
  <text x="120" y="150" text-anchor="middle" font-family="Arial, sans-serif" font-size="10.5" font-weight="bold" fill="#334155">${opts.subtitle}</text>
  <rect x="82" y="160" width="76" height="15" rx="4" fill="${opts.bg}"/>
  <text x="120" y="171" text-anchor="middle" font-family="Arial, sans-serif" font-size="9.5" font-weight="bold" fill="${opts.labelColor}">${opts.pack}</text>
</svg>
  `);
}

function createOintmentTubeSvg(opts: {
  bg: string;
  shadow: string;
  primary: string;
  maker: string;
  title: string;
  ingredient: string;
  pack: string;
}): string {
  return svgToDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <rect width="240" height="240" rx="22" fill="${opts.bg}"/>
  <ellipse cx="120" cy="204" rx="76" ry="9" fill="${opts.shadow}" opacity="0.7"/>
  <!-- Tube Cap -->
  <rect x="24" y="98" width="24" height="44" rx="4" fill="${opts.primary}"/>
  <polygon points="48,104 62,82 62,158 48,136" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1.5"/>
  <!-- Tube Body -->
  <polygon points="62,82 204,70 204,170 62,158" fill="#ffffff" stroke="${opts.primary}" stroke-width="2.5"/>
  <rect x="204" y="70" width="10" height="100" rx="2" fill="${opts.primary}"/>
  <rect x="64" y="84" width="138" height="22" fill="${opts.primary}"/>
  <text x="74" y="99" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#ffffff">${opts.maker}</text>
  <text x="74" y="125" font-family="Arial, sans-serif" font-size="17" font-weight="900" fill="${opts.primary}">${opts.title}</text>
  <text x="74" y="142" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="#334155">${opts.ingredient}</text>
  <text x="74" y="156" font-family="Arial, sans-serif" font-size="9.5" font-weight="bold" fill="#64748b">${opts.pack}</text>
</svg>
  `);
}

function createSachetSvg(opts: {
  bg: string;
  shadow: string;
  primary: string;
  maker: string;
  title: string;
  ingredient: string;
  subline: string;
  pack: string;
}): string {
  return svgToDataUri(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240">
  <rect width="240" height="240" rx="22" fill="${opts.bg}"/>
  <ellipse cx="120" cy="212" rx="64" ry="9" fill="${opts.shadow}" opacity="0.8"/>
  <rect x="50" y="34" width="140" height="172" rx="8" fill="#ffffff" stroke="${opts.primary}" stroke-width="2.5"/>
  <rect x="50" y="34" width="140" height="11" rx="3" fill="${opts.shadow}"/>
  <rect x="50" y="195" width="140" height="11" rx="3" fill="${opts.shadow}"/>
  <rect x="52" y="45" width="136" height="54" fill="${opts.primary}"/>
  <text x="64" y="63" font-family="Arial, sans-serif" font-size="9.5" font-weight="bold" fill="#ffffff" opacity="0.9">${opts.maker}</text>
  <text x="64" y="87" font-family="Arial, sans-serif" font-size="18.5" font-weight="900" fill="#ffffff">${opts.title}</text>
  <text x="64" y="124" font-family="Arial, sans-serif" font-size="11.5" font-weight="bold" fill="${opts.primary}">${opts.ingredient}</text>
  <text x="64" y="142" font-family="Arial, sans-serif" font-size="10.5" fill="#334155">${opts.subline}</text>
  <rect x="64" y="162" width="112" height="22" rx="5" fill="${opts.bg}"/>
  <text x="120" y="177" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" font-weight="bold" fill="${opts.primary}">${opts.pack}</text>
</svg>
  `);
}

export const DEFAULT_MEDICINE_VISUALS: Record<number, MedicineVisualMeta> = {
  1: {
    supplierId: 1,
    supplierName: "Công ty Cổ phần Dược Hậu Giang (DHG Pharma)",
    manufacturer: "DHG Pharma (Việt Nam)",
    packagingSpec: "Hộp 10 vỉ × 10 viên nén",
    costPrice: 1400,
    imageUrl: HAPACOL_650_SVG,
  },
  2: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "GlaxoSmithKline - GSK (Anh)",
    packagingSpec: "Hộp 2 vỉ × 7 viên nén bao phim",
    costPrice: 17500,
    imageUrl: AUGMENTIN_1G_SVG,
  },
  3: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "GSK (Thái Lan / Anh)",
    packagingSpec: "Hộp 15 vỉ × 12 viên nén",
    costPrice: 1900,
    imageUrl: PANADOL_EXTRA_SVG,
  },
  4: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "AstraZeneca (Thụy Điển)",
    packagingSpec: "Hộp 4 vỉ × 7 viên kháng dịch vị",
    costPrice: 22500,
    imageUrl: NEXIUM_MUPS_40_SVG,
  },
  5: {
    supplierId: 2,
    supplierName: "Công ty CP Traphaco",
    manufacturer: "Công ty CP Traphaco (Việt Nam)",
    packagingSpec: "Lọ 100 viên bao đường",
    costPrice: 24000,
    imageUrl: BERBERIN_BOTTLE_SVG,
  },
  6: {
    supplierId: 1,
    supplierName: "Công ty Cổ phần Dược Hậu Giang (DHG Pharma)",
    manufacturer: "DHG Pharma (Việt Nam)",
    packagingSpec: "Hộp 20 gói × 4.1g hương cam",
    costPrice: 2100,
    imageUrl: ORESOL_ORANGE_SVG,
  },
  7: {
    supplierId: 2,
    supplierName: "Công ty CP Traphaco",
    manufacturer: "Dược phẩm Nhất Nhất (Việt Nam)",
    packagingSpec: "Hộp 3 vỉ × 10 viên nén bao phim",
    costPrice: 3100,
    imageUrl: createBoxSvg({
      bg: "#fef2f2",
      shadow: "#fecaca",
      primary: "#b91c1c",
      dark: "#7f1d1d",
      maker: "DƯỢC NHẤT NHẤT",
      badge: "OTC",
      title: "HOẠT HUYẾT",
      dosageBadge: "NHẤT NHẤT",
      ingredient: "Cao khô dược liệu hoạt huyết",
      subline: "Tăng cường tuần hoàn máu não",
      pack: "Hộp 3 vỉ × 10 viên bao phim",
    }),
  },
  8: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "Sanofi Aventis (Pháp)",
    packagingSpec: "Hộp 1 vỉ × 10 viên nén bao phim",
    costPrice: 7200,
    imageUrl: createBoxSvg({
      bg: "#fdf2f8",
      shadow: "#fbcfe8",
      primary: "#be185d",
      dark: "#831843",
      maker: "SANOFI HEALTH",
      badge: "OTC",
      title: "TELFAST HD",
      dosageBadge: "180mg",
      ingredient: "Fexofenadine HCl 180mg",
      subline: "Trị viêm mũi dị ứng, mề đay",
      pack: "Hộp 1 vỉ × 10 viên bao phim",
    }),
  },
  9: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "Takeda GmbH (Đức)",
    packagingSpec: "Hộp 2 vỉ × 7 viên kháng dịch vị",
    costPrice: 14500,
    imageUrl: createBoxSvg({
      bg: "#eff6ff",
      shadow: "#bfdbfe",
      primary: "#0369a1",
      dark: "#0c4a6e",
      maker: "TAKEDA GERMANY",
      badge: "Rx",
      title: "PANTOLOC",
      dosageBadge: "40mg",
      ingredient: "Pantoprazole 40mg",
      subline: "Viên nén kháng dịch vị dạ dày",
      pack: "Hộp 2 vỉ × 7 viên kháng dịch vị",
    }),
  },
  10: {
    supplierId: 2,
    supplierName: "Công ty CP Traphaco",
    manufacturer: "Công ty CP Traphaco (Việt Nam)",
    packagingSpec: "Hộp 5 vỉ × 20 viên bao đường",
    costPrice: 950,
    imageUrl: createBoxSvg({
      bg: "#f0fdf4",
      shadow: "#bbf7d0",
      primary: "#15803d",
      dark: "#14532d",
      maker: "TRAPHACO",
      badge: "OTC",
      title: "BOGANIC",
      dosageBadge: "FORTE",
      ingredient: "Actiso + Rau đắng đất + Bìm bìm",
      subline: "Bổ gan, giải độc, mát gan",
      pack: "Hộp 5 vỉ × 20 viên bao đường",
    }),
  },
  11: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "Abbott / Ferrer (Tây Ban Nha)",
    packagingSpec: "Hộp 16 gói thuốc bột pha uống",
    costPrice: 5800,
    imageUrl: createSachetSvg({
      bg: "#fff7ed",
      shadow: "#fed7aa",
      primary: "#ea580c",
      maker: "ABBOTT • RX",
      title: "HIDRASEC 30mg",
      ingredient: "Racecadotril 30mg",
      subline: "Thuốc bột pha uống trị tiêu chảy",
      pack: "Hộp 16 gói × 3g",
    }),
  },
  12: {
    supplierId: 1,
    supplierName: "Công ty Cổ phần Dược Hậu Giang (DHG Pharma)",
    manufacturer: "DHG Pharma (Việt Nam)",
    packagingSpec: "Hộp 3 vỉ × 10 viên nang cứng",
    costPrice: 1200,
    imageUrl: createBoxSvg({
      bg: "#ecfeff",
      shadow: "#a5f3fc",
      primary: "#0891b2",
      dark: "#164e63",
      maker: "DHG PHARMA",
      badge: "OTC",
      title: "OMEPRAZOL",
      dosageBadge: "20mg",
      ingredient: "Omeprazole 20mg (Vi hạt)",
      subline: "Giảm tiết acid dạ dày - tá tràng",
      pack: "Hộp 3 vỉ × 10 viên nang",
    }),
  },
  13: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "Pfizer Pharmaceuticals (Mỹ)",
    packagingSpec: "Hộp 3 vỉ × 10 viên nang cứng",
    costPrice: 11200,
    imageUrl: createBoxSvg({
      bg: "#eff6ff",
      shadow: "#bfdbfe",
      primary: "#1d4ed8",
      dark: "#1e3a8a",
      maker: "PFIZER • RX",
      badge: "Rx",
      title: "CELEBREX",
      dosageBadge: "200mg",
      ingredient: "Celecoxib 200mg",
      subline: "Kháng viêm, giảm đau xương khớp",
      pack: "Hộp 3 vỉ × 10 viên nang",
    }),
  },
  14: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "UPSA SAS (Pháp)",
    packagingSpec: "Hộp 4 vỉ × 4 viên sủi",
    costPrice: 2800,
    imageUrl: createBoxSvg({
      bg: "#f0f9ff",
      shadow: "#bae6fd",
      primary: "#0284c7",
      dark: "#0c4a6e",
      maker: "UPSA FRANCE",
      badge: "OTC",
      title: "EFFERALGAN",
      dosageBadge: "500mg",
      ingredient: "Paracetamol 500mg (Viên sủi)",
      subline: "Hạ sốt, giảm đau hấp thu nhanh",
      pack: "Hộp 4 vỉ × 4 viên sủi",
    }),
  },
  15: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "Bayer Consumer Care (Đức)",
    packagingSpec: "Tuýp 10 viên sủi hương cam",
    costPrice: 6800,
    imageUrl: createLiquidBottleSvg({
      bg: "#fff7ed",
      shadow: "#fed7aa",
      capColor: "#ea580c",
      bodyFill: "#fb923c",
      labelColor: "#c2410c",
      maker: "BAYER HEALTH",
      title: "BEROCCA",
      subtitle: "Vitamin B + C + Kẽm",
      pack: "Tuýp 10 viên sủi",
    }),
  },
  16: {
    supplierId: 1,
    supplierName: "Công ty Cổ phần Dược Hậu Giang (DHG Pharma)",
    manufacturer: "DHG Pharma (Việt Nam)",
    packagingSpec: "Hộp 12 gói bột pha hỗn dịch",
    costPrice: 4800,
    imageUrl: createSachetSvg({
      bg: "#f0fdf4",
      shadow: "#bbf7d0",
      primary: "#0d9488",
      maker: "DHG PHARMA • RX",
      title: "KLAMENTIN",
      ingredient: "Amoxicillin 250 + Clavulanic 31.25",
      subline: "Bột pha hỗn dịch uống trẻ em",
      pack: "Hộp 12 gói bột pha hỗn dịch",
    }),
  },
  17: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "Ipsen Pharma (Pháp)",
    packagingSpec: "Hộp 30 gói bột pha hỗn dịch",
    costPrice: 3400,
    imageUrl: createSachetSvg({
      bg: "#ecfeff",
      shadow: "#a5f3fc",
      primary: "#0369a1",
      maker: "IPSEN FRANCE",
      title: "SMECTA 3g",
      ingredient: "Diosmectite 3g (Hương Cam)",
      subline: "Bảo vệ niêm mạc tiêu hóa, trị tiêu chảy",
      pack: "Hộp 30 gói bột pha hỗn dịch",
    }),
  },
  18: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "Engelhard Arzneimittel (Đức)",
    packagingSpec: "Chai 100ml siro thảo dược",
    costPrice: 62000,
    imageUrl: createLiquidBottleSvg({
      bg: "#f0fdf4",
      shadow: "#bbf7d0",
      capColor: "#15803d",
      bodyFill: "#fef3c7",
      labelColor: "#166534",
      maker: "ENGELHARD ĐỨC",
      title: "PROSPAN",
      subtitle: "Siro Ho Lá Thường Xuân",
      pack: "Chai 100ml Siro",
    }),
  },
  19: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "Reckitt Benckiser (Anh)",
    packagingSpec: "Hộp 24 gói × 10ml hỗn dịch uống",
    costPrice: 5600,
    imageUrl: createSachetSvg({
      bg: "#fdf2f8",
      shadow: "#fbcfe8",
      primary: "#0f766e",
      maker: "RECKITT UK",
      title: "GAVISCON",
      ingredient: "Dual Action 10ml",
      subline: "Hỗn dịch chống trào ngược dạ dày",
      pack: "Hộp 24 gói × 10ml",
    }),
  },
  20: {
    supplierId: 2,
    supplierName: "Công ty CP Traphaco",
    manufacturer: "Rohto-Mentholatum (Nhật Bản / VN)",
    packagingSpec: "Lọ 13ml dung dịch nhỏ mắt",
    costPrice: 39000,
    imageUrl: createLiquidBottleSvg({
      bg: "#ecfeff",
      shadow: "#a5f3fc",
      capColor: "#0284c7",
      bodyFill: "#e0f2fe",
      labelColor: "#0369a1",
      maker: "ROHTO JAPAN",
      title: "V.ROHTO",
      subtitle: "Vitamin E, B6, Na CS",
      pack: "Lọ 13ml Nhỏ mắt",
    }),
  },
  21: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "Novartis / GSK (Thụy Sĩ)",
    packagingSpec: "Lọ 10ml thuốc nhỏ mũi",
    costPrice: 44000,
    imageUrl: createLiquidBottleSvg({
      bg: "#eff6ff",
      shadow: "#bfdbfe",
      capColor: "#1d4ed8",
      bodyFill: "#ffffff",
      labelColor: "#1e40af",
      maker: "NOVARTIS",
      title: "OTRIVIN 0.05%",
      subtitle: "Xylometazoline HCl",
      pack: "Lọ 10ml Nhỏ mũi",
    }),
  },
  22: {
    supplierId: 2,
    supplierName: "Công ty CP Traphaco",
    manufacturer: "Dongkwang Pharm (Hàn Quốc)",
    packagingSpec: "Tuýp 10g kem bôi ngoài da",
    costPrice: 19000,
    imageUrl: createOintmentTubeSvg({
      bg: "#f0fdf4",
      shadow: "#bbf7d0",
      primary: "#047857",
      maker: "DONGKWANG KOREA",
      title: "SILKRON 10g",
      ingredient: "Betamethason + Clotrimazol",
      pack: "Tuýp 10g kem bôi da",
    }),
  },
  23: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "GSK / Novartis (Thụy Sĩ)",
    packagingSpec: "Tuýp 20g gel bôi ngoài da",
    costPrice: 49000,
    imageUrl: createOintmentTubeSvg({
      bg: "#fff7ed",
      shadow: "#fed7aa",
      primary: "#c2410c",
      maker: "NOVARTIS • GSK",
      title: "VOLTAREN 20g",
      ingredient: "Diclofenac diethylamine 1.16%",
      pack: "Tuýp 20g Emulgel bôi cơ khớp",
    }),
  },
  24: {
    supplierId: 1,
    supplierName: "Công ty Cổ phần Dược Hậu Giang (DHG Pharma)",
    manufacturer: "United International Pharma",
    packagingSpec: "Hộp 10 vỉ × 10 viên nén",
    costPrice: 1450,
    imageUrl: createBoxSvg({
      bg: "#fff7ed",
      shadow: "#fed7aa",
      primary: "#d97706",
      dark: "#92400e",
      maker: "UNITED PHARMA",
      badge: "OTC",
      title: "ALAXAN",
      dosageBadge: "325/200",
      ingredient: "Paracetamol 325mg + Ibuprofen 200mg",
      subline: "Giảm đau cơ khớp, đau đầu, hạ sốt",
      pack: "Hộp 10 vỉ × 10 viên nén",
    }),
  },
  25: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "GlaxoSmithKline - GSK (Anh)",
    packagingSpec: "Hộp 1 vỉ × 10 viên nén bao phim",
    costPrice: 20500,
    imageUrl: createBoxSvg({
      bg: "#eff6ff",
      shadow: "#bfdbfe",
      primary: "#2563eb",
      dark: "#1e3a8a",
      maker: "GSK • RX",
      badge: "Rx",
      title: "ZINNAT",
      dosageBadge: "500mg",
      ingredient: "Cefuroxime axetil 500mg",
      subline: "Kháng sinh Cephalosporin thế hệ 2",
      pack: "Hộp 1 vỉ × 10 viên bao phim",
    }),
  },
  26: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "Sanofi Aventis (Việt Nam / Pháp)",
    packagingSpec: "Hộp 2 vỉ × 15 viên nén",
    costPrice: 1750,
    imageUrl: createBoxSvg({
      bg: "#fef2f2",
      shadow: "#fecaca",
      primary: "#dc2626",
      dark: "#991b1b",
      maker: "SANOFI",
      badge: "OTC",
      title: "ALPHA CHOAY",
      dosageBadge: "4.2mg",
      ingredient: "Alphachymotrypsin 21 microkatals",
      subline: "Kháng viêm, chống phù nề mô mềm",
      pack: "Hộp 2 vỉ × 15 viên nén",
    }),
  },
  27: {
    supplierId: 3,
    supplierName: "Công ty CP Xuất nhập khẩu Y tế DOMESCO",
    manufacturer: "Sanofi (Ý)",
    packagingSpec: "Hộp 2 vỉ × 10 ống uống 5ml",
    costPrice: 6400,
    imageUrl: createBoxSvg({
      bg: "#f0f9ff",
      shadow: "#bae6fd",
      primary: "#0284c7",
      dark: "#075985",
      maker: "SANOFI ITALY",
      badge: "OTC",
      title: "ENTEROGERMINA",
      dosageBadge: "2 Tỷ/5ml",
      ingredient: "Bào tử Bacillus clausii 2 tỷ",
      subline: "Men vi sinh cân bằng hệ vi khuẩn ruột",
      pack: "Hộp 2 vỉ × 10 ống 5ml",
    }),
  },
  28: {
    supplierId: 1,
    supplierName: "Công ty Cổ phần Dược Hậu Giang (DHG Pharma)",
    manufacturer: "United International Pharma",
    packagingSpec: "Hộp 10 vỉ × 10 viên bao đường",
    costPrice: 1800,
    imageUrl: createBoxSvg({
      bg: "#fffbeb",
      shadow: "#fde68a",
      primary: "#ea580c",
      dark: "#9a3412",
      maker: "UNITED PHARMA",
      badge: "OTC",
      title: "ENERVON C",
      dosageBadge: "500mg",
      ingredient: "Vitamin C 500mg + Vitamin nhóm B",
      subline: "Tăng sức đề kháng, bồi bổ cơ thể",
      pack: "Hộp 10 vỉ × 10 viên",
    }),
  },
};

/**
 * Generates an accurate SVG medicine illustration for any custom/newly added medicine
 * based on its name, unit (Lọ/Chai/Gói/Viên/Tuýp/Ống), and dosage.
 */
export function getFallbackMedicineSvg(med: {
  id: number;
  name: string;
  dosage?: string | null;
  dosageForm?: string | null;
  unit?: string;
  requiresPrescription?: boolean;
}): string {
  if (DEFAULT_MEDICINE_VISUALS[med.id]?.imageUrl) {
    return DEFAULT_MEDICINE_VISUALS[med.id].imageUrl;
  }

  const lowerName = (med.name || "").toLowerCase();
  if (lowerName.includes("hapacol")) return HAPACOL_650_SVG;
  if (lowerName.includes("augmentin")) return AUGMENTIN_1G_SVG;
  if (lowerName.includes("panadol")) return PANADOL_EXTRA_SVG;
  if (lowerName.includes("nexium")) return NEXIUM_MUPS_40_SVG;
  if (lowerName.includes("berberin")) return BERBERIN_BOTTLE_SVG;
  if (lowerName.includes("oresol")) return ORESOL_ORANGE_SVG;
  if (lowerName.includes("nhất nhất")) return DEFAULT_MEDICINE_VISUALS[7].imageUrl;
  if (lowerName.includes("telfast")) return DEFAULT_MEDICINE_VISUALS[8].imageUrl;
  if (lowerName.includes("pantoloc")) return DEFAULT_MEDICINE_VISUALS[9].imageUrl;
  if (lowerName.includes("boganic")) return DEFAULT_MEDICINE_VISUALS[10].imageUrl;
  if (lowerName.includes("hidrasec")) return DEFAULT_MEDICINE_VISUALS[11].imageUrl;
  if (lowerName.includes("omeprazol")) return DEFAULT_MEDICINE_VISUALS[12].imageUrl;
  if (lowerName.includes("celebrex")) return DEFAULT_MEDICINE_VISUALS[13].imageUrl;
  if (lowerName.includes("efferalgan")) return DEFAULT_MEDICINE_VISUALS[14].imageUrl;
  if (lowerName.includes("berocca")) return DEFAULT_MEDICINE_VISUALS[15].imageUrl;
  if (lowerName.includes("klamentin")) return DEFAULT_MEDICINE_VISUALS[16].imageUrl;
  if (lowerName.includes("smecta")) return DEFAULT_MEDICINE_VISUALS[17].imageUrl;
  if (lowerName.includes("prospan")) return DEFAULT_MEDICINE_VISUALS[18].imageUrl;
  if (lowerName.includes("gaviscon")) return DEFAULT_MEDICINE_VISUALS[19].imageUrl;
  if (lowerName.includes("rohto")) return DEFAULT_MEDICINE_VISUALS[20].imageUrl;
  if (lowerName.includes("otrivin")) return DEFAULT_MEDICINE_VISUALS[21].imageUrl;
  if (lowerName.includes("silkron")) return DEFAULT_MEDICINE_VISUALS[22].imageUrl;
  if (lowerName.includes("voltaren")) return DEFAULT_MEDICINE_VISUALS[23].imageUrl;
  if (lowerName.includes("alaxan")) return DEFAULT_MEDICINE_VISUALS[24].imageUrl;
  if (lowerName.includes("zinnat")) return DEFAULT_MEDICINE_VISUALS[25].imageUrl;
  if (lowerName.includes("alpha choay")) return DEFAULT_MEDICINE_VISUALS[26].imageUrl;
  if (lowerName.includes("enterogermina")) return DEFAULT_MEDICINE_VISUALS[27].imageUrl;
  if (lowerName.includes("enervon")) return DEFAULT_MEDICINE_VISUALS[28].imageUrl;

  const shortTitle = (med.name || "THUỐC").slice(0, 14).toUpperCase();
  const subText = (med.dosage || med.dosageForm || med.unit || "").slice(0, 22);
  const unitNorm = (med.unit || "").toLowerCase();

  if (unitNorm === "tuýp") {
    return createOintmentTubeSvg({
      bg: "#f0fdf4",
      shadow: "#bbf7d0",
      primary: "#059669",
      maker: "PHARMACY GPP",
      title: shortTitle,
      ingredient: subText || "Kem / Gel bôi ngoài da",
      pack: `ĐVT: ${med.unit || "Tuýp"}`,
    });
  }
  if (unitNorm === "lọ" || unitNorm === "chai") {
    return createLiquidBottleSvg({
      bg: "#eff6ff",
      shadow: "#bfdbfe",
      capColor: "#0284c7",
      bodyFill: "#ffffff",
      labelColor: "#0369a1",
      maker: "PHARMACY GPP",
      title: shortTitle,
      subtitle: subText || "Dung dịch / Siro",
      pack: `ĐVT: ${med.unit || "Lọ"}`,
    });
  }
  if (unitNorm === "gói") {
    return createSachetSvg({
      bg: "#fff7ed",
      shadow: "#fed7aa",
      primary: "#ea580c",
      maker: "PHARMACY GPP",
      title: shortTitle,
      ingredient: subText || "Thuốc bột / Hỗn dịch",
      subline: med.dosageForm || "Gói pha uống",
      pack: `ĐVT: ${med.unit || "Gói"}`,
    });
  }

  return createBoxSvg({
    bg: med.requiresPrescription ? "#eff6ff" : "#ecfdf5",
    shadow: med.requiresPrescription ? "#bfdbfe" : "#a7f3d0",
    primary: med.requiresPrescription ? "#1d4ed8" : "#059669",
    dark: med.requiresPrescription ? "#1e3a8a" : "#065f46",
    maker: "PHARMACY GPP",
    badge: med.requiresPrescription ? "Rx" : "OTC",
    title: shortTitle,
    ingredient: subText || "Dược phẩm đạt chuẩn GPP",
    subline: med.dosageForm || "Thuốc thành phẩm",
    pack: `ĐVT: ${med.unit || "Viên"}`,
  });
}
