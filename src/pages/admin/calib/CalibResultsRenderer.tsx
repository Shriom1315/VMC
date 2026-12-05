import type { CalibJob } from "../CalibrationStatusPage";
import { CalibGridMode, resolveGaugeTemplateCode, TEMPLATE_META } from "../../../lib/gaugeTypeConfig";
import { calcDialRevolutionErrors } from "../../../lib/calibCalculations";

interface RendererProps {
  job: CalibJob;
  variant: "datasheet" | "certificate";
}

const cell = "border border-gray-400 px-2 py-1 text-[9.5pt]";
const hcell = "border border-gray-400 px-2 py-1 text-[9.5pt] font-bold bg-gray-100 text-center";

function getActualSizeStr(job: CalibJob, paramName: string, decimals: number) {
  const rA = job.results.find(r => r.parameter === paramName && r.row === "A");
  const rB = job.results.find(r => r.parameter === paramName && r.row === "B");
  if (rA && rB) return `${rA.avg.toFixed(decimals)} / ${rB.avg.toFixed(decimals)}`;
  if (rA) return rA.avg.toFixed(decimals);
  if (rB) return rB.avg.toFixed(decimals);
  // Fallback from obsRows when results array isn't populated directly
  const obsA = (job.obsRows || []).find(o => o.dim.toLowerCase().includes(paramName.toLowerCase()) && o.dim.toLowerCase().includes("pos a"));
  const obsB = (job.obsRows || []).find(o => o.dim.toLowerCase().includes(paramName.toLowerCase()) && o.dim.toLowerCase().includes("pos b"));
  if (obsA?.actual && obsB?.actual) return `${obsA.actual} / ${obsB.actual}`;
  if (obsA?.actual) return obsA.actual;
  if (obsB?.actual) return obsB.actual;
  return "-";
}

function buildDialTurnMatrix(
  rows: NonNullable<NonNullable<CalibJob["specialData"]>["dialRows"]>,
  pickError: (r: any) => string
) {
  const byTurn: Record<number, Record<number, string>> = {};
  rows.forEach((r, idx) => {
    const t = r.turn || Math.floor(idx / 10) + 1;
    const s = parseInt(r.step || String(idx % 10), 10);
    if (!byTurn[t]) byTurn[t] = {};
    byTurn[t][s] = pickError(r) || "—";
  });
  return Object.entries(byTurn).map(([turn, cols]) => ({ turn: Number(turn), cols }));
}

export default function CalibResultsRenderer({ job, variant }: RendererProps) {
  const gCode = (job.gTypeCode as any) || resolveGaugeTemplateCode(undefined, job.name);
  const meta = TEMPLATE_META[gCode as keyof typeof TEMPLATE_META] || TEMPLATE_META[1];
  const mode: CalibGridMode = meta.calibMode;
  const sp = job.specialData;
  const unitU = (job.unit || "mm").toUpperCase();
  const obs = (job.obsRows || []).filter(r => r.dim || r.actual || r.r1);

  const params =
    job.parameters && job.parameters.length > 0
      ? job.parameters
      : [
          { parameter: "Go", basicSize: 0, specLimitMax: 0, specLimitMin: 0, wearLimit: null },
          { parameter: "No Go", basicSize: 0, specLimitMax: 0, specLimitMin: 0, wearLimit: null },
        ];

  // ── 1. Surface Plate (#11) ────────────────────────────────────────────────
  if (mode === "surface_plate") {
    const plate = sp?.surfacePlate;
    const res = plate?.result;
    return (
      <div className="mb-3 space-y-2">
        <table className="w-full border-collapse">
          <tbody>
            <tr>
              <td className={cell}><strong>Material:</strong> {plate?.material || "Granite"}</td>
              <td className={cell}><strong>Size:</strong> {plate?.lengthMm || "—"} × {plate?.widthMm || "—"} mm</td>
              <td className={cell}><strong>Block Size:</strong> {plate?.blockMm || "—"} mm</td>
              <td className={cell}><strong>Flatness Error:</strong> <strong>{res ? `${res.flatnessUm} μm` : "—"}</strong></td>
            </tr>
          </tbody>
        </table>

        {res && res.step5FinalUm.length > 0 && (
          <div>
            <div className="font-bold text-[9pt] mb-1">
              {variant === "datasheet" ? "Step 1..5: Levelled Flatness Result Table (μm)" : "Surface Flatness Deviation Grid (μm)"}
            </div>
            <div className="flex justify-between text-[8.5pt] font-bold px-1 mb-0.5">
              <span>Corner A: {res.corners.A} μm</span>
              <span>Corner B: {res.corners.B} μm</span>
            </div>
            <table className="w-full border-collapse text-center">
              <tbody>
                {res.step5FinalUm.map((row, ri) => (
                  <tr key={ri}>
                    <td className="border border-gray-400 px-1 py-0.5 text-[8.5pt] font-bold bg-gray-50">R{ri + 1}</td>
                    {row.map((val, ci) => (
                      <td key={ci} className="border border-gray-400 px-1 py-0.5 text-[8.5pt]">{val.toFixed(1)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-between text-[8.5pt] font-bold px-1 mt-0.5">
              <span>Corner C: {res.corners.C} μm</span>
              <span>Corner D: {res.corners.D} μm</span>
            </div>

            <table className="w-full border-collapse mt-2 text-center">
              <thead>
                <tr>
                  <td className={hcell}>Grade 0 Limit (μm)</td>
                  <td className={hcell}>Grade 1 Limit (μm)</td>
                  <td className={hcell}>Grade 2 Limit (μm)</td>
                  <td className={hcell}>Grade 3 Limit (μm)</td>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className={cell}>≤ {res.gradeLimitsUm.grade0}</td>
                  <td className={cell}>≤ {res.gradeLimitsUm.grade1}</td>
                  <td className={cell}>≤ {res.gradeLimitsUm.grade2}</td>
                  <td className={cell}>≤ {res.gradeLimitsUm.grade3}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // ── 2. Ring Gauge X/Y x A/B (#6) ─────────────────────────────────────────
  if (mode === "ring_xy_ab" && sp?.ringXY) {
    const r = sp.ringXY;
    if (variant === "datasheet") {
      const dsRows = [
        { lbl: "Pos A — Axis X", x1: r.ax1, x2: r.ax2, x3: r.ax3, avg: r.axAvg },
        { lbl: "Pos A — Axis Y", x1: r.ay1, x2: r.ay2, x3: r.ay3, avg: r.ayAvg },
        { lbl: "Pos B — Axis X", x1: r.bx1, x2: r.bx2, x3: r.bx3, avg: r.bxAvg },
        { lbl: "Pos B — Axis Y", x1: r.by1, x2: r.by2, x3: r.by3, avg: r.byAvg },
      ];
      return (
        <table className="w-full border-collapse mb-3 text-center">
          <thead>
            <tr>
              <td className={hcell}>Parameter (X/Y, A/B)</td>
              <td className={hcell}>X1</td>
              <td className={hcell}>X2</td>
              <td className={hcell}>X3</td>
              <td className={hcell}>Average Size ({unitU})</td>
            </tr>
          </thead>
          <tbody>
            {dsRows.map(rw => (
              <tr key={rw.lbl}>
                <td className={`${cell} font-semibold text-left`}>{rw.lbl}</td>
                <td className={cell}>{rw.x1 || "-"}</td>
                <td className={cell}>{rw.x2 || "-"}</td>
                <td className={cell}>{rw.x3 || "-"}</td>
                <td className={`${cell} font-bold`}>{rw.avg || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }

    return (
      <div className="mb-3 space-y-2">
        <table className="w-full border-collapse text-center">
          <thead>
            <tr>
              <td className={hcell}>Specified Size ({unitU})</td>
              <td className={hcell}>Parameter</td>
              <td className={hcell}>Observation X ({unitU})</td>
              <td className={hcell}>Observation Y ({unitU})</td>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={`${cell} font-bold`} rowSpan={2}>{job.specification}</td>
              <td className={`${cell} font-semibold`}>Position A</td>
              <td className={cell}>{r.axAvg || "-"}</td>
              <td className={cell}>{r.ayAvg || "-"}</td>
            </tr>
            <tr>
              <td className={`${cell} font-semibold`}>Position B</td>
              <td className={cell}>{r.bxAvg || "-"}</td>
              <td className={cell}>{r.byAvg || "-"}</td>
            </tr>
            <tr>
              <td className={cell} colSpan={2}><strong>Max Taper:</strong> {r.taperUm || "0.0"} μm</td>
              <td className={cell} colSpan={2}><strong>Max Ovality:</strong> {r.ovalityUm || "0.0"} μm</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  // ── 3. ID Master A/B (#7) ─────────────────────────────────────────────────
  if (mode === "id_master_ab" && sp?.idMasterAB) {
    const m = sp.idMasterAB;
    if (variant === "datasheet") {
      return (
        <table className="w-full border-collapse mb-3 text-center">
          <thead>
            <tr>
              <td className={hcell}>Observations</td>
              <td className={hcell}>X1</td>
              <td className={hcell}>X2</td>
              <td className={hcell}>X3</td>
              <td className={hcell}>Average Size ({unitU})</td>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={`${cell} font-semibold`}>Observation A</td>
              <td className={cell}>{m.a1 || "-"}</td>
              <td className={cell}>{m.a2 || "-"}</td>
              <td className={cell}>{m.a3 || "-"}</td>
              <td className={`${cell} font-bold`}>{m.avgA || "-"}</td>
            </tr>
            <tr>
              <td className={`${cell} font-semibold`}>Observation B</td>
              <td className={cell}>{m.b1 || "-"}</td>
              <td className={cell}>{m.b2 || "-"}</td>
              <td className={cell}>{m.b3 || "-"}</td>
              <td className={`${cell} font-bold`}>{m.avgB || "-"}</td>
            </tr>
          </tbody>
        </table>
      );
    }
    return (
      <table className="w-full border-collapse mb-3 text-center">
        <thead>
          <tr>
            <td className={hcell}>Specified Size ({unitU})</td>
            <td className={hcell}>Observation A ({unitU})</td>
            <td className={hcell}>Observation B ({unitU})</td>
            <td className={hcell}>Taper (μm)</td>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className={`${cell} font-bold`}>{job.specification}</td>
            <td className={cell}>{m.avgA || "-"}</td>
            <td className={cell}>{m.avgB || "-"}</td>
            <td className={`${cell} font-bold`}>{m.taperUm || "0.0"}</td>
          </tr>
        </tbody>
      </table>
    );
  }

  // ── 4. Caliper 3-Section (#31) ────────────────────────────────────────────
  if (mode === "caliper_3way") {
    const sections = ["Outside", "Inside", "Depth"];
    const lblMap: Record<string, string> = { Outside: "External Measurement", Inside: "Internal Measurement", Depth: "Depth Measurement" };
    return (
      <div className="mb-3 space-y-2">
        {sections.map(sec => {
          const rows = obs.filter(r => (r.section || "Outside").toLowerCase() === sec.toLowerCase());
          if (rows.length === 0) return null;
          return (
            <div key={sec}>
              <div className="font-bold text-[9pt] bg-gray-100 border border-b-0 border-gray-400 px-2 py-0.5">
                {variant === "certificate" ? lblMap[sec] : `${sec} Measurement`}
              </div>
              <table className="w-full border-collapse text-center">
                <thead>
                  <tr>
                    <td className={hcell}>Measured Dimension ({unitU})</td>
                    {variant === "datasheet" && (
                      <>
                        <td className={hcell}>X1</td>
                        <td className={hcell}>X2</td>
                        <td className={hcell}>X3</td>
                      </>
                    )}
                    <td className={hcell}>Actual Reading ({unitU})</td>
                    <td className={hcell}>Observed Error (μm)</td>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>
                      <td className={`${cell} font-medium`}>{r.dim}</td>
                      {variant === "datasheet" && (
                        <>
                          <td className={cell}>{r.r1 || "-"}</td>
                          <td className={cell}>{r.r2 || "-"}</td>
                          <td className={cell}>{r.r3 || "-"}</td>
                        </>
                      )}
                      <td className={`${cell} font-bold`}>{r.actual || "-"}</td>
                      <td className={`${cell} font-bold`}>{r.error || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
        {sp?.caliperExtras && (sp.caliperExtras.jawParallelism || sp.caliperExtras.jawWidth || sp.caliperExtras.repeatability) && (
          <table className="w-full border-collapse">
            <tbody>
              <tr>
                <td className={cell}>Jaw Parallelism: <strong>{sp.caliperExtras.jawParallelism || "—"} μm</strong></td>
                <td className={cell}>Inside Jaw Width: <strong>{sp.caliperExtras.jawWidth || "—"} mm</strong></td>
                <td className={cell}>Repeatability: <strong>{sp.caliperExtras.repeatability || "—"} μm</strong></td>
              </tr>
            </tbody>
          </table>
        )}
      </div>
    );
  }

  // ── 5. Plunger Dial (#42) & Lever Dial (#43) 10-col Turn×Step Matrices ────
  if ((mode === "dial_plunger" || mode === "dial_lever") && sp?.dialRows?.length) {
    const rows = sp.dialRows;
    const flags = sp.dialPrintFlags || Array(8).fill(true);
    const isLever = mode === "dial_lever";

    if (variant === "datasheet") {
      return (
        <table className="w-full border-collapse mb-3 text-center">
          <thead>
            <tr>
              <td className={hcell}>Turn</td>
              <td className={hcell}>Div</td>
              <td className={hcell}>Value</td>
              <td className={hcell}>{isLever ? "Sty-Up ↑ Act" : "Upward Actual"}</td>
              <td className={hcell}>Up Err (μm)</td>
              <td className={hcell}>{isLever ? "Sty-Up ↓ Act" : "Downward Actual"}</td>
              <td className={hcell}>Down Err (μm)</td>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className={cell}>{r.turn}</td>
                <td className={cell}>{r.step}</td>
                <td className={cell}>{r.nominal}</td>
                <td className={cell}>{r.upActual || "-"}</td>
                <td className={cell}>{r.upError || "-"}</td>
                <td className={cell}>{r.dnActual || "-"}</td>
                <td className={cell}>{r.dnError || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }

    const blocks: Array<{ title: string; visible: boolean; matrix: ReturnType<typeof buildDialTurnMatrix>; upErrs: number[]; dnErrs: number[] }> = [
      {
        title: isLever ? "STYLUS UP — UPWARD DIRECTION (Error in μm)" : "UPWARD DIRECTION (Error in μm)",
        visible: flags[0] !== false,
        matrix: buildDialTurnMatrix(rows, r => r.upError),
        upErrs: rows.map(r => parseFloat(r.upError)),
        dnErrs: rows.map(r => parseFloat(r.dnError)),
      },
      {
        title: isLever ? "STYLUS UP — DOWNWARD DIRECTION (Error in μm)" : "DOWNWARD DIRECTION (Error in μm)",
        visible: flags[1] !== false,
        matrix: buildDialTurnMatrix(rows, r => r.dnError),
        upErrs: rows.map(r => parseFloat(r.dnError)),
        dnErrs: [],
      },
    ];
    if (isLever) {
      blocks.push(
        {
          title: "STYLUS DOWN — UPWARD DIRECTION (Error in μm)",
          visible: flags[2] !== false,
          matrix: buildDialTurnMatrix(rows, r => r.dnStyUpError || ""),
          upErrs: rows.map(r => parseFloat(r.dnStyUpError || "")),
          dnErrs: rows.map(r => parseFloat(r.dnStyDnError || "")),
        },
        {
          title: "STYLUS DOWN — DOWNWARD DIRECTION (Error in μm)",
          visible: flags[3] !== false,
          matrix: buildDialTurnMatrix(rows, r => r.dnStyDnError || ""),
          upErrs: rows.map(r => parseFloat(r.dnStyDnError || "")),
          dnErrs: [],
        }
      );
    }

    const revUp = calcDialRevolutionErrors(blocks[0].upErrs, blocks[0].dnErrs, 10);

    return (
      <div className="mb-3 space-y-2.5">
        {blocks.filter(b => b.visible).map(blk => (
          <div key={blk.title}>
            <div className="font-bold text-[8.5pt] bg-gray-100 border border-b-0 border-gray-400 px-2 py-0.5 text-center">{blk.title}</div>
            <table className="w-full border-collapse text-center">
              <thead>
                <tr>
                  <td className={`${hcell} text-[8pt]`}>TURN</td>
                  {Array.from({ length: 10 }, (_, d) => (
                    <td key={d} className={`${hcell} text-[8pt]`}>{d}</td>
                  ))}
                </tr>
              </thead>
              <tbody>
                {blk.matrix.map(rw => (
                  <tr key={rw.turn}>
                    <td className={`${cell} font-bold text-[8pt]`}>{rw.turn}</td>
                    {Array.from({ length: 10 }, (_, d) => (
                      <td key={d} className={`${cell} text-[8pt]`}>{rw.cols[d] ?? "—"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

        <table className="w-full border-collapse text-center">
          <thead>
            <tr>
              <td className={hcell}>1/10 Rev (μm)</td>
              <td className={hcell}>Any 1 Rev (μm)</td>
              <td className={hcell}>First 2 Rev (μm)</td>
              <td className={hcell}>All Range Span (μm)</td>
              <td className={hcell}>Hysteresis (μm)</td>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={cell}>{revUp.oneTenthRevUm}</td>
              <td className={cell}>{revUp.anyOneRevUm}</td>
              <td className={cell}>{revUp.firstTwoRevUm}</td>
              <td className={cell}>{revUp.allRangeUm}</td>
              <td className={cell}>{revUp.hysteresisUm}</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  // ── 6. Slip Gauge Box Dual Pos A/B (#15) ──────────────────────────────────
  if (mode === "slip_box_dual" && sp?.slipBoxRows?.length) {
    const slips = sp.slipBoxRows;
    if (variant === "datasheet") {
      return (
        <table className="w-full border-collapse mb-3 text-center">
          <thead>
            <tr>
              <td className={hcell}>Size ({unitU})</td>
              <td className={hcell}>A1</td>
              <td className={hcell}>A2</td>
              <td className={hcell}>A3</td>
              <td className={hcell}>Avg A</td>
              <td className={hcell}>B1</td>
              <td className={hcell}>B2</td>
              <td className={hcell}>B3</td>
              <td className={hcell}>Avg B</td>
              <td className={hcell}>Dev (μm)</td>
            </tr>
          </thead>
          <tbody>
            {slips.map((s, i) => (
              <tr key={i}>
                <td className={`${cell} font-bold`}>{s.size}</td>
                <td className={cell}>{s.a1 || "-"}</td>
                <td className={cell}>{s.a2 || "-"}</td>
                <td className={cell}>{s.a3 || "-"}</td>
                <td className={`${cell} font-semibold`}>{s.avgA || "-"}</td>
                <td className={cell}>{s.b1 || "-"}</td>
                <td className={cell}>{s.b2 || "-"}</td>
                <td className={cell}>{s.b3 || "-"}</td>
                <td className={`${cell} font-semibold`}>{s.avgB || "-"}</td>
                <td className={`${cell} font-bold`}>{s.devCenter || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    }

    // Certificate multi-column 2-up layout
    const half = Math.ceil(slips.length / 2);
    const left = slips.slice(0, half);
    const right = slips.slice(half);
    return (
      <div className="grid grid-cols-2 gap-2 mb-3">
        {[left, right].map((col, ci) => (
          <table key={ci} className="w-full border-collapse text-center">
            <thead>
              <tr>
                <td className={hcell}>Nominal Size ({unitU})</td>
                <td className={hcell}>Observed Dev (μm)</td>
              </tr>
            </thead>
            <tbody>
              {col.map((s, idx) => (
                <tr key={idx}>
                  <td className={`${cell} font-medium`}>{s.size}</td>
                  <td className={`${cell} font-bold`}>{s.devCenter || s.avgA || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    );
  }

  // ── 7. Surface Roughness 10×4 (#17) ───────────────────────────────────────
  if (mode === "roughness_10x4" && sp?.roughnessRows?.length) {
    const ras = sp.roughnessRows;
    return (
      <table className="w-full border-collapse mb-3 text-center">
        <thead>
          <tr>
            <td className={hcell}>Sr.No.</td>
            <td className={hcell}>Nominal Ra (μm)</td>
            {variant === "datasheet" && (
              <>
                <td className={hcell}>Ra 1</td>
                <td className={hcell}>Ra 2</td>
                <td className={hcell}>Ra 3</td>
                <td className={hcell}>Ra 4</td>
              </>
            )}
            <td className={hcell}>Observed Avg Ra (μm)</td>
            <td className={hcell}>Deviation (μm)</td>
          </tr>
        </thead>
        <tbody>
          {ras.map(r => (
            <tr key={r.srNo}>
              <td className={cell}>{r.srNo}</td>
              <td className={cell}>{r.nominal}</td>
              {variant === "datasheet" && (
                <>
                  <td className={cell}>{r.ra1 || "-"}</td>
                  <td className={cell}>{r.ra2 || "-"}</td>
                  <td className={cell}>{r.ra3 || "-"}</td>
                  <td className={cell}>{r.ra4 || "-"}</td>
                </>
              )}
              <td className={`${cell} font-bold`}>{r.avg || "-"}</td>
              <td className={cell}>{r.deviation || "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  // ── 8. V Block (#8), Bench Centre (#9), Spline (#13), Comparator (#16) ────
  if (mode === "vblock_geom" || mode === "bench_centre" || mode === "spline_5row" || mode === "comparator_stand") {
    const visibleObs = mode === "spline_5row" && variant === "certificate"
      ? obs.filter(r => r.actual && r.actual !== "0")
      : obs;
    return (
      <div className="mb-3 space-y-2">
        <table className="w-full border-collapse text-center">
          <thead>
            <tr>
              <td className={hcell}>{mode === "spline_5row" ? "Involute Spline Data" : "Parameter"}</td>
              {variant === "datasheet" && (
                <>
                  <td className={hcell}>X1</td>
                  <td className={hcell}>X2</td>
                  <td className={hcell}>X3</td>
                </>
              )}
              <td className={hcell}>Actual / Observed ({unitU})</td>
            </tr>
          </thead>
          <tbody>
            {visibleObs.map((r, i) => (
              <tr key={i}>
                <td className={`${cell} text-left font-medium`}>{r.dim}</td>
                {variant === "datasheet" && (
                  <>
                    <td className={cell}>{r.r1 || "-"}</td>
                    <td className={cell}>{r.r2 || "-"}</td>
                    <td className={cell}>{r.r3 || "-"}</td>
                  </>
                )}
                <td className={`${cell} font-bold`}>{r.actual || "-"}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {variant === "certificate" && mode === "vblock_geom" && (
          <div className="text-[8pt] border border-gray-400 px-2 py-1 bg-gray-50">
            <strong>Acceptance Criteria (IS 2949 Grades 0 / 1 / 2):</strong> Flatness &amp; Parallelism evaluated against IS 2949 permissible deviations.
          </div>
        )}
        {variant === "certificate" && mode === "bench_centre" && (
          <div className="text-[8pt] border border-gray-400 px-2 py-1 bg-gray-50">
            <strong>Acceptance Criteria (IS 5980):</strong> Permissible geometric deviations checked per IS 5980 standard.
          </div>
        )}
      </div>
    );
  }

  // ── 9. Plain Taper Plug (#54) ─────────────────────────────────────────────
  if (mode === "taper_plug_plain") {
    const tp = sp?.taperPlugExtras;
    return (
      <div className="mb-3 space-y-2">
        <table className="w-full border-collapse text-center">
          <thead>
            <tr>
              <td className={hcell}>Taper (Deg. Min. Sec.)</td>
              <td className={hcell}>Total Gauge Length 1 (mm)</td>
              <td className={hcell}>Total Gauge Length 2 (mm)</td>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={cell}>{tp?.taperAngle || "—"}</td>
              <td className={cell}>{tp?.length1 || "—"}</td>
              <td className={cell}>{tp?.length2 || "—"}</td>
            </tr>
          </tbody>
        </table>
        <table className="w-full border-collapse text-center">
          <thead>
            <tr>
              <td className={hcell}>Parameter</td>
              <td className={hcell}>Basic Size</td>
              <td className={hcell}>Spec Limit Max</td>
              <td className={hcell}>Spec Limit Min</td>
              <td className={hcell}>Wear Limit</td>
              <td className={hcell}>Actual Size</td>
            </tr>
          </thead>
          <tbody>
            {params
              .filter(p => !["Taper Angle", "Gauge Length 1", "Gauge Length 2"].includes(p.parameter))
              .map((p, i) => (
                <tr key={i}>
                  <td className={`${cell} font-bold`}>{p.parameter}</td>
                  <td className={cell}>{p.basicSize}</td>
                  <td className={cell}>{p.specLimitMax.toFixed(4)}</td>
                  <td className={cell}>{p.specLimitMin.toFixed(4)}</td>
                  <td className={cell}>{p.wearLimit !== null ? p.wearLimit.toFixed(4) : "-"}</td>
                  <td className={`${cell} font-bold`}>{getActualSizeStr(job, p.parameter, 4)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    );
  }

  // ── 10. Taper Thread Plug/Ring (#51) ──────────────────────────────────────
  if (mode === "taper_thread") {
    return (
      <div className="mb-3 space-y-2">
        <div className="text-[9pt] font-bold">DIMENSIONS AT {(sp?.taperThreadPlane || "Small End").toUpperCase()}</div>
        <table className="w-full border-collapse text-center">
          <thead>
            <tr>
              <td className={hcell}>Parameter</td>
              <td className={hcell}>Spec Limit Min</td>
              <td className={hcell}>Spec Limit Max</td>
              <td className={hcell}>Actual Reading ({unitU})</td>
            </tr>
          </thead>
          <tbody>
            {obs.map((r, i) => {
              const pMatch = params.find(p => p.parameter.toLowerCase() === r.dim.toLowerCase());
              return (
                <tr key={i}>
                  <td className={`${cell} font-semibold text-left`}>{r.dim}</td>
                  <td className={cell}>{pMatch ? (pMatch.specLimitMin || pMatch.basicSize || "-") : "-"}</td>
                  <td className={cell}>{pMatch ? (pMatch.specLimitMax || "-") : "-"}</td>
                  <td className={`${cell} font-bold`}>{r.actual || "-"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  // ── 11. Variable Instruments (#10, #14, #32..#41, #44, #5) ────────────────
  if (
    mode === "od_multi" ||
    mode === "micrometer_set" ||
    mode === "angle_deg_min" ||
    (mode === "variable_std" && obs.length > 0)
  ) {
    return (
      <div className="mb-3 space-y-2">
        <table className="w-full border-collapse text-center">
          <thead>
            <tr>
              <td className={hcell}>{mode === "angle_deg_min" ? "Measured Angle (Deg)" : `Measured Dimension (${unitU})`}</td>
              {variant === "datasheet" && mode !== "od_multi" && (
                <>
                  <td className={hcell}>X1</td>
                  <td className={hcell}>X2</td>
                  <td className={hcell}>X3</td>
                </>
              )}
              <td className={hcell}>{mode === "angle_deg_min" ? "Actual (Deg. Min.)" : `Actual Reading (${unitU})`}</td>
              {mode !== "od_multi" && mode !== "angle_deg_min" && (
                <td className={hcell}>Observed Error (μm)</td>
              )}
            </tr>
          </thead>
          <tbody>
            {obs.map((r, i) => (
              <tr key={i}>
                <td className={`${cell} font-medium`}>{r.dim}</td>
                {variant === "datasheet" && mode !== "od_multi" && (
                  <>
                    <td className={cell}>{r.r1 || "-"}</td>
                    <td className={cell}>{r.r2 || "-"}</td>
                    <td className={cell}>{r.r3 || "-"}</td>
                  </>
                )}
                <td className={`${cell} font-bold`}>{r.actual || "-"}</td>
                {mode !== "od_multi" && mode !== "angle_deg_min" && (
                  <td className={`${cell} font-bold`}>{r.error || "-"}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        {mode === "micrometer_set" && sp?.settingMasters && sp.settingMasters.some(m => m.actual) && (
          <table className="w-full border-collapse text-center">
            <thead>
              <tr>
                <td className={hcell}>Setting Master Nominal ({unitU})</td>
                <td className={hcell}>Observed Actual ({unitU})</td>
              </tr>
            </thead>
            <tbody>
              {sp.settingMasters.filter(m => m.nominal || m.actual).map((m, idx) => (
                <tr key={idx}>
                  <td className={cell}>{m.nominal}</td>
                  <td className={`${cell} font-bold`}>{m.actual}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {mode === "micrometer_set" && sp?.micExtras && (sp.micExtras.parallelism || sp.micExtras.flatness) && (
          <div className="text-[8.5pt] border border-gray-400 px-2 py-1">
            Parallelism of Measuring Faces: <strong>{sp.micExtras.parallelism || "—"} μm</strong> &nbsp;|&nbsp;
            Flatness of Anvils: <strong>{sp.micExtras.flatness || "—"} μm</strong>
            {sp.micExtras.repeatability ? <> &nbsp;|&nbsp; Repeatability: <strong>{sp.micExtras.repeatability} μm</strong></> : null}
          </div>
        )}
      </div>
    );
  }

  // ── 12. Default Attribute Go / No-Go (#1, #2, #3 Thread 3-Wire, #4) ───────
  return (
    <div className="mb-3 space-y-2">
      {mode === "thread_3wire" && sp?.threeWire?.d && (
        <div className="text-[8.5pt] border border-gray-400 px-2 py-1 bg-gray-50">
          <strong>3-Wire Method:</strong> Wire Dia d = {sp.threeWire.d} mm | Constant c = {sp.threeWire.c} | Pitch P = {sp.threeWire.p || (sp.threeWire.tpi ? (25.4 / parseFloat(sp.threeWire.tpi)).toFixed(4) : "—")} mm | Formula: E = M − 3d + c·P
        </div>
      )}
      <table className="w-full border-collapse text-center">
        <thead>
          <tr>
            <td className={hcell}>Parameter</td>
            <td className={hcell}>Basic Size</td>
            <td className={hcell}>{mode === "attr_plug" ? "Specification Limit Max" : "Specification Limit Min"}</td>
            <td className={hcell}>{mode === "attr_plug" ? "Specification Limit Min" : "Specification Limit Max"}</td>
            <td className={hcell}>Wear Limit</td>
            <td className={hcell}>Actual Size</td>
          </tr>
        </thead>
        <tbody>
          {params.map((p, i) => (
            <tr key={i}>
              <td className={`${cell} font-bold`}>{p.parameter}</td>
              <td className={cell}>{p.basicSize}</td>
              <td className={cell}>{(mode === "attr_plug" ? p.specLimitMax : p.specLimitMin).toFixed(4)}</td>
              <td className={cell}>{(mode === "attr_plug" ? p.specLimitMin : p.specLimitMax).toFixed(4)}</td>
              <td className={cell}>{p.wearLimit !== null ? p.wearLimit.toFixed(4) : "-"}</td>
              <td className={`${cell} font-bold`}>{getActualSizeStr(job, p.parameter, 3)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
