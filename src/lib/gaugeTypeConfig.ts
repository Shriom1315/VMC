import type { ErrorSignMode } from "./calibCalculations";

/**
 * Original VMC `g_type` (`certtype`) codes reverse-engineered from `vmc.godlink.in`.
 * Controls dynamic sub-forms at Inward (`#gy{N}`), Calibration entry grids,
 * Datasheet (`DS`), and Certificate print layouts (`Print` / `Print H`).
 */
export type GaugeTemplateCode =
  | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 13 | 14 | 15 | 16 | 17
  | 31 | 32 | 35 | 36 | 38 | 39 | 40 | 41 | 42 | 43 | 44 | 51 | 53 | 54;

export type InwardSubformMode =
  | "od_limit"          // #gy1 (Tolerance / Grade H / Direct Go-NoGo)
  | "id_limit"          // #gy2 (Tolerance / Grade h / Direct Go-NoGo)
  | "thread_plug"       // #gy3
  | "thread_ring"       // #gy4
  | "multi_size_od"     // #gy5 (Master Piece, OD Master, Feeler, Pin, Setting Rod)
  | "single_spec"       // #gy6, #gy7, #gy8, #gy9, #gy16, #gy53
  | "range_lc"          // #gy10, #gy14, #gy17, #gy31..#gy41
  | "surface_plate"     // #gy11 (Material, L, W, BlockSize, SurfaceMethod, LC)
  | "involute_spline"   // #gy13 (Spfn, -Z, Major Dia, DOP, Pin Dia, DBP)
  | "slip_box"          // #gy15 (Spfn + multi-size slip/pin/wire list)
  | "dial_plunger"      // #gy42 (Range/LC + Dial Table Preset)
  | "dial_lever"        // #gy43 (Range/LC + Dial Table Preset)
  | "angle_range"       // #gy44 (Range + LC Unit min/Deg)
  | "taper_thread"      // #gy51 (Taper Thread Spec dropdown + Max/Basic/Min step + Length)
  | "taper_plug_plain"; // #gy54 (Taper Deg.Min.Sec + Lengths + Go/No-Go)

export type CalibGridMode =
  | "attr_plug"         // #1
  | "attr_snap"         // #2
  | "thread_3wire"      // #3 (3-Wire E = M - 3*d + c*P + Go/NoGo A/B)
  | "thread_ring"       // #4 (Go/NoGo Spec & Wear + Pos A/B)
  | "od_multi"          // #5
  | "ring_xy_ab"        // #6 (2x6 X/Y x A/B -> Taper & Ovality)
  | "id_master_ab"      // #7 (Obs A & Obs B -> Taper)
  | "vblock_geom"       // #8 (IS 2949 geometry rows)
  | "bench_centre"      // #9 (IS 5980 Flatness, Co-Axiality, Run-Out)
  | "variable_std"      // #10, #14, #32, #35, #36, #40, #41
  | "surface_plate"     // #11 (8x16 grid + Step 1..5 corner A..D flatness)
  | "spline_5row"       // #13
  | "slip_box_dual"     // #15 (Pos A + Pos B + Dev at Center)
  | "comparator_stand"  // #16 (Working Flatness of Base)
  | "roughness_10x4"    // #17 (10x4 Ra matrix)
  | "caliper_3way"      // #31 (Outside, Inside, Depth + Jaw Parallelism/Width)
  | "micrometer_set"    // #38, #39 (Variable + Setting Masters + Parallelism/Flatness)
  | "dial_plunger"      // #42 (Upward/Downward + 10-col Turn x Step + Rev Errors + tbl1..4)
  | "dial_lever"        // #43 (Stylus Up/Down x Upward/Downward + 10-col matrix + tbl1..8)
  | "angle_deg_min"     // #44 (Deg/Min variable table)
  | "taper_thread"      // #51 (Pitch Dia 3 readings + Max/Basic/Min Step + Total Length)
  | "taper_ring_plain"  // #53 (Header/Spec + Remark)
  | "taper_plug_plain"; // #54 (Taper Deg.Min.Sec, Total Length 1/2 + Go/NoGo)

export interface GaugeTemplateMeta {
  code: GaugeTemplateCode;
  label: string;
  inwardMode: InwardSubformMode;
  calibMode: CalibGridMode;
  errorSign: ErrorSignMode;
  decimals: 3 | 4 | 5;
  defaultUnit?: string;
}

export const TEMPLATE_META: Record<GaugeTemplateCode, GaugeTemplateMeta> = {
  1:  { code: 1,  label: "OD Limit / Plain Plug Gauge (#1)", inwardMode: "od_limit", calibMode: "attr_plug", errorSign: "actual_minus_measured", decimals: 4 },
  2:  { code: 2,  label: "ID Limit / Snap / Ring Go-NoGo (#2)", inwardMode: "id_limit", calibMode: "attr_snap", errorSign: "actual_minus_measured", decimals: 4 },
  3:  { code: 3,  label: "Plain Thread Plug Gauge — 3-Wire (#3)", inwardMode: "thread_plug", calibMode: "thread_3wire", errorSign: "actual_minus_measured", decimals: 4 },
  4:  { code: 4,  label: "Plain Thread Ring Gauge (#4)", inwardMode: "thread_ring", calibMode: "thread_ring", errorSign: "actual_minus_measured", decimals: 4 },
  5:  { code: 5,  label: "Master Piece / OD Master / Setting Rod (#5)", inwardMode: "multi_size_od", calibMode: "od_multi", errorSign: "actual_minus_measured", decimals: 4 },
  6:  { code: 6,  label: "Master Ring / Ring Gauge X-Y (#6)", inwardMode: "single_spec", calibMode: "ring_xy_ab", errorSign: "actual_minus_measured", decimals: 4 },
  7:  { code: 7,  label: "Ring / Gap ID Master (#7)", inwardMode: "single_spec", calibMode: "id_master_ab", errorSign: "actual_minus_measured", decimals: 4 },
  8:  { code: 8,  label: "V Block / Angle Plate / Square Master (#8)", inwardMode: "single_spec", calibMode: "vblock_geom", errorSign: "actual_minus_measured", decimals: 4 },
  9:  { code: 9,  label: "Bench Centre (#9)", inwardMode: "single_spec", calibMode: "bench_centre", errorSign: "actual_minus_measured", decimals: 4 },
  10: { code: 10, label: "Dial Snap Gauge (#10)", inwardMode: "range_lc", calibMode: "variable_std", errorSign: "measured_minus_actual", decimals: 4 },
  11: { code: 11, label: "Surface Plate (#11)", inwardMode: "surface_plate", calibMode: "surface_plate", errorSign: "actual_minus_measured", decimals: 3 },
  13: { code: 13, label: "Involute Spline Plug / Ring (#13)", inwardMode: "involute_spline", calibMode: "spline_5row", errorSign: "actual_minus_measured", decimals: 4 },
  14: { code: 14, label: "Pressure Gauge (#14)", inwardMode: "range_lc", calibMode: "variable_std", errorSign: "actual_minus_measured", decimals: 3, defaultUnit: "Kg/cm2" },
  15: { code: 15, label: "Slip / Pin / Thread Wire Box (#15)", inwardMode: "slip_box", calibMode: "slip_box_dual", errorSign: "actual_minus_measured", decimals: 4 },
  16: { code: 16, label: "Comparator Stand (#16)", inwardMode: "single_spec", calibMode: "comparator_stand", errorSign: "actual_minus_measured", decimals: 3 },
  17: { code: 17, label: "Surface Roughness Master / Tester (#17)", inwardMode: "range_lc", calibMode: "roughness_10x4", errorSign: "actual_minus_measured", decimals: 3, defaultUnit: "μm" },
  31: { code: 31, label: "Vernier / Digital / Dial Caliper (#31)", inwardMode: "range_lc", calibMode: "caliper_3way", errorSign: "measured_minus_actual", decimals: 3 },
  32: { code: 32, label: "Depth Caliper (#32)", inwardMode: "range_lc", calibMode: "variable_std", errorSign: "measured_minus_actual", decimals: 3 },
  35: { code: 35, label: "2D / Electronic Height Gauge (#35)", inwardMode: "range_lc", calibMode: "variable_std", errorSign: "measured_minus_actual", decimals: 4 },
  36: { code: 36, label: "Height Gauge (#36)", inwardMode: "range_lc", calibMode: "variable_std", errorSign: "measured_minus_actual", decimals: 3 },
  38: { code: 38, label: "External / Depth Micrometer (#38)", inwardMode: "range_lc", calibMode: "micrometer_set", errorSign: "measured_minus_actual", decimals: 4 },
  39: { code: 39, label: "Internal Micrometer (#39)", inwardMode: "range_lc", calibMode: "micrometer_set", errorSign: "measured_minus_actual", decimals: 4 },
  40: { code: 40, label: "Bore / Air / Fixed Range / Thickness (#40)", inwardMode: "range_lc", calibMode: "variable_std", errorSign: "actual_minus_measured", decimals: 4 },
  41: { code: 41, label: "Digital Dial / 3-Anvil Micrometer (#41)", inwardMode: "range_lc", calibMode: "variable_std", errorSign: "actual_minus_measured", decimals: 4 },
  42: { code: 42, label: "Plunger Dial Indicator (#42)", inwardMode: "dial_plunger", calibMode: "dial_plunger", errorSign: "measured_minus_actual", decimals: 4 },
  43: { code: 43, label: "Lever Dial Indicator (#43)", inwardMode: "dial_lever", calibMode: "dial_lever", errorSign: "measured_minus_actual", decimals: 4 },
  44: { code: 44, label: "Angle Gauge / Bevel Protractor (#44)", inwardMode: "angle_range", calibMode: "angle_deg_min", errorSign: "actual_minus_measured", decimals: 3, defaultUnit: "Degree" },
  51: { code: 51, label: "Taper Thread Plug / Ring (#51)", inwardMode: "taper_thread", calibMode: "taper_thread", errorSign: "actual_minus_measured", decimals: 4 },
  53: { code: 53, label: "Plain Taper Ring Gauge (#53)", inwardMode: "single_spec", calibMode: "taper_ring_plain", errorSign: "actual_minus_measured", decimals: 4 },
  54: { code: 54, label: "Plain Taper Plug Gauge (#54)", inwardMode: "taper_plug_plain", calibMode: "taper_plug_plain", errorSign: "actual_minus_measured", decimals: 4 },
};

/** Full dropdown options for Gauge Master & Inward Item Gauge Type selector */
export const ALL_GAUGE_TYPE_OPTIONS: string[] = [
  "OD Limit Gauge",
  "ID Limit Gauge",
  "Plain Plug Gauge",
  "Plain Ring Gauge",
  "Go,No-go Ring gauge",
  "Fixed Snap Gauge",
  "Snap Gauge",
  "Paddle Plug Gauge",
  "Plain Thread Plug Gauge",
  "Thread Plug Gauge",
  "Plain Thread Ring Gauge",
  "Thread Ring Gauge",
  "Master Piece",
  "Master Ring",
  "ID Master",
  "V Block",
  "Angle Plate",
  "Bench Center",
  "Dial Snap Gauge",
  "Surface Plate",
  "Spline Gauge",
  "Pressure Gauge",
  "Slip/Feeler Gauge",
  "Comparator Stand",
  "Surface Roughness Master/Tester",
  "Vernier Caliper",
  "Caliper",
  "Depth Caliper",
  "2 D Height Gauge",
  "Height Gauge",
  "External Micrometer",
  "Depth Micrometer",
  "Internal Micrometer",
  "Micrometer",
  "Bore Gauge",
  "Fixe Range Gauge",
  "Digital Dial Gauge",
  "Plunger Dial",
  "Lever Dial",
  "Dial Indicator",
  "Angle Gauge / Bevel Protractor",
  "Taper Thread Plug Gauge",
  "Taper Thread Ring Gauge",
  "Plain Taper Ring Gauge",
  "Plain Taper Plug Gauge",
  "Taper Plug Gauge",
  "Taper Ring Gauge",
];

/** Default checkpoints for fixed/specialized geometry templates */
export const VBLOCK_DEFAULT_PARAMS = [
  "Parallelism of V-Axis with Base",
  "Symmetricity of V-Groove",
  "Squareness of End Face",
  "Parallelism of Sides",
  "Flatness of Working Faces",
  "Parallelism of Top & Bottom",
  "Clamping Slot Squareness",
  "Centre Line Consistency",
];

export const BENCH_CENTRE_DEFAULT_PARAMS = [
  "Flatness of Base",
  "Co-Axiality of the Center",
  "Run Out (R/O)",
];

export const SPLINE_DEFAULT_PARAMS = [
  { parameter: "Number of Teeth (-Z)", basicSize: "" },
  { parameter: "Major Diameter", basicSize: "" },
  { parameter: "Dimension Over Pin (DOP)", basicSize: "" },
  { parameter: "Pin Diameter (d)", basicSize: "" },
  { parameter: "Diameter Between Pin (DBP)", basicSize: "" },
];

/**
 * Resolves any stored `gaugeType` / `gaugeName` (or numeric code "1".."54") into one of the 26
 * original VMC `g_type` templates. Inspects specific gauge names before generic types so ambiguous
 * labels like "RING GAUGE (GO/NOGO)" (#2) vs "Master Ring" (#6) vs "Ring Gauge ID Master" (#7) route accurately.
 */
export function resolveGaugeTemplateCode(
  gaugeType?: string | null,
  gaugeName?: string | null
): GaugeTemplateCode {
  const rawType = (gaugeType || "").trim();
  const rawName = (gaugeName || "").trim();

  // Direct numeric code match ("1".."54")
  if (/^\d+$/.test(rawType)) {
    const num = parseInt(rawType, 10);
    if (TEMPLATE_META[num as GaugeTemplateCode]) return num as GaugeTemplateCode;
    if (num === 12) return 8;
    if (num === 33) return 40;
    if (num === 52) return 51;
    if (num === 55) return 54;
    if (num === 56) return 53;
  }

  const combined = `${rawName} | ${rawType}`.toLowerCase().replace(/guage/g, "gauge");
  const normName = rawName.toLowerCase().replace(/guage/g, "gauge");
  const normType = rawType.toLowerCase().replace(/guage/g, "gauge");

  // Priority 1: Highly specific multi-word gauge classes
  if (combined.includes("taper thread")) return 51;
  if (combined.includes("plain taper plug") || (normName.includes("taper plug") && !normName.includes("thread"))) return 54;
  if (combined.includes("plain taper ring") || (normName.includes("taper ring") && !normName.includes("thread"))) return 53;
  if (combined.includes("thread plug")) return 3;
  if (combined.includes("thread ring")) return 4;
  if (combined.includes("surface plate")) return 11;
  if (combined.includes("roughness")) return 17;
  if (combined.includes("spline")) return 13;
  if (combined.includes("comparator") || combined.includes("compator")) return 16;
  if (combined.includes("bench cent")) return 9;
  if (combined.includes("v block") || combined.includes("v-block") || combined.includes("angle plate") || combined.includes("square master")) return 8;
  if (combined.includes("slip") || combined.includes("pin box") || combined.includes("thread measuring wire") || combined.includes("feeler gauge box")) return 15;
  if (combined.includes("dial snap")) return 10;
  if (combined.includes("lever dial")) return 43;
  if (combined.includes("plunger dial") || (normType === "dial indicator" && !combined.includes("lever") && !combined.includes("digital"))) return 42;
  if (combined.includes("digital dial")) return 41;
  if (combined.includes("depth caliper")) return 32;
  if (combined.includes("internal caliper") || combined.includes("pistol caliper")) return 40;
  if (combined.includes("caliper")) return 31;
  if (combined.includes("internal micrometer")) return 39;
  if (combined.includes("three anvil") && combined.includes("53")) return 41;
  if (combined.includes("micrometer") && !combined.includes("setting rod")) return 38;
  if (combined.includes("2 d height") || combined.includes("2d height") || combined.includes("electronic height")) return 35;
  if (combined.includes("height gauge") || combined.includes("height")) return 36;
  if (combined.includes("bevel protractor") || combined.includes("angle gauge") || combined.includes("level box") || combined.includes("degree")) return 44;
  if (combined.includes("pressure")) return 14;

  // Ambiguous taper & ring checks
  if (normType.includes("taper plug")) return 54;
  if (normType.includes("taper ring")) return 53;
  if (combined.includes("id master") || combined.includes("gap gauge id")) return 7;
  if (normName.includes("go/nogo") || normName.includes("go,no-go") || normType.includes("go,no-go") || normType.includes("snap") || normType.includes("id limit")) return 2;
  if (normType === "plain ring gauge" && normName.includes("go")) return 2;
  if (combined.includes("master ring") || combined.includes("viscosity cup") || normName === "ring gauge") return 6;
  if (normType.includes("ring") && !normType.includes("thread")) return 2;

  if (
    combined.includes("master piece") || combined.includes("od master") ||
    combined.includes("concentric") || combined.includes("setting rod") ||
    combined.includes("coating foil") || combined.includes("feeler") ||
    combined.includes("measuring pin")
  ) return 5;

  if (
    combined.includes("bore gauge") || combined.includes("air gauge") ||
    combined.includes("contact plug") || combined.includes("dial thickness") ||
    combined.includes("fixe range") || combined.includes("fixed range") ||
    combined.includes("ultrasonic") || combined.includes("thermo")
  ) return 40;

  if (combined.includes("paddle plug") || combined.includes("flush pin") || combined.includes("width gauge") || combined.includes("radius gauge") || combined.includes("plain plug") || combined.includes("od limit")) return 1;

  return 1;
}
