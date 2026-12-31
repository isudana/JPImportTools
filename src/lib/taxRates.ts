export type FuelCategory = "Petrol" | "Hybrid" | "Series_Hybrid";

export function vehicleFuelCategory(vehicle: { fuel: string }): FuelCategory {
  return vehicle.fuel === "Hybrid" ? "Hybrid" : vehicle.fuel === "Series_Hybrid" ? "Series_Hybrid" : "Petrol";
}

export const CID_RATE = 0.3;
export const VAT_RATE = 0.18;
export const SSCL_RATE = 0.025;
export const VEL_AMOUNT = 15000;
// VAT and SSCL are both charged on CIF * 1.1 + CID + XID.
export const DUTY_BASE_CIF_UPLIFT = 1.1;
// Added to the banded Excise Duty: XID = banded XID + (CIF * 1.15 + CID) * 10%.
export const XID_VALUE_CIF_UPLIFT = 1.15;
export const XID_VALUE_RATE = 0.1;

// Per-cc Excise Duty (XID) bands. capacity is engine cc for Petrol/Hybrid.
// "flat" bands ignore capacity and charge a fixed amount instead.
const PETROL_XID_BANDS: { max: number; ratePerCc: number }[] = [
  { max: 1000, ratePerCc: 2450 },
  { max: 1300, ratePerCc: 3850 },
  { max: 1500, ratePerCc: 4450 },
  { max: 1600, ratePerCc: 5150 },
  { max: 1800, ratePerCc: 6400 },
  { max: 2000, ratePerCc: 7700 },
  { max: 2500, ratePerCc: 8450 },
  { max: 2750, ratePerCc: 9650 },
  { max: 3000, ratePerCc: 10850 },
  { max: 4000, ratePerCc: 12050 },
  { max: Infinity, ratePerCc: 13300 },
];
const PETROL_UNDER_1000_FLOOR = 1992000;

const HYBRID_XID_BANDS: { max: number; ratePerCc: number }[] = [
  { max: 1300, ratePerCc: 2750 },
  { max: 1500, ratePerCc: 3450 },
  { max: 1600, ratePerCc: 4800 },
  { max: 1800, ratePerCc: 6300 },
  { max: 2000, ratePerCc: 6900 },
  { max: 2500, ratePerCc: 7250 },
  { max: 2750, ratePerCc: 8450 },
  { max: 3000, ratePerCc: 9650 },
  { max: 4000, ratePerCc: 10850 },
  { max: Infinity, ratePerCc: 12050 },
];
const HYBRID_UNDER_1000_FLAT = 1810900;

// Series (range-extender) hybrids are banded by motor power in kW, not engine cc,
// and the rate depends on whether the vehicle is under 1 year old.
const SERIES_HYBRID_XID_BANDS: { max: number; underOneYear: number; overOneYear: number }[] = [
  { max: 50, underOneYear: 30770, overOneYear: 43440 },
  { max: 100, underOneYear: 40970, overOneYear: 43440 },
  { max: 200, underOneYear: 41630, overOneYear: 63420 },
  { max: Infinity, underOneYear: 111090, overOneYear: 139440 },
];

// capacity/kW is the base and rateLabel describes the per-unit rate applied, except for the flat
// bands (Hybrid <1000cc, and Petrol/other <1000cc when the flat floor exceeds the per-cc amount),
// where there is no meaningful base — the amount is a fixed sum regardless of capacity.
type XidDetail = { base: number | null; rateLabel: string; amount: number };

function bandedXidDetail(fuel: FuelCategory, capacity: number, yomWithinOneYear: boolean): XidDetail {
  if (fuel === "Series_Hybrid") {
    const band = SERIES_HYBRID_XID_BANDS.find((b) => capacity < b.max)!;
    const rate = yomWithinOneYear ? band.underOneYear : band.overOneYear;
    return { base: capacity, rateLabel: `Rs. ${rate.toLocaleString()} / kW`, amount: rate * capacity };
  }
  if (fuel === "Hybrid") {
    if (capacity < 1000) return { base: null, rateLabel: "Flat", amount: HYBRID_UNDER_1000_FLAT };
    const band = HYBRID_XID_BANDS.find((b) => capacity < b.max)!;
    return { base: capacity, rateLabel: `Rs. ${band.ratePerCc.toLocaleString()} / cc`, amount: band.ratePerCc * capacity };
  }
  if (capacity < 1000) {
    const perCc = capacity * PETROL_XID_BANDS[0].ratePerCc;
    if (perCc < PETROL_UNDER_1000_FLOOR) return { base: null, rateLabel: "Flat (floor)", amount: PETROL_UNDER_1000_FLOOR };
    return { base: capacity, rateLabel: `Rs. ${PETROL_XID_BANDS[0].ratePerCc.toLocaleString()} / cc`, amount: perCc };
  }
  const band = PETROL_XID_BANDS.find((b) => capacity < b.max)!;
  return { base: capacity, rateLabel: `Rs. ${band.ratePerCc.toLocaleString()} / cc`, amount: band.ratePerCc * capacity };
}

// The value-based part of XID, charged on top of the banded amount.
function valueXidDetail(cif: number): { base: number; amount: number } {
  const base = cif * XID_VALUE_CIF_UPLIFT + cif * CID_RATE;
  return { base, amount: base * XID_VALUE_RATE };
}

export function calculateXid(fuel: FuelCategory, capacity: number, cif: number, yomWithinOneYear: boolean): number {
  return bandedXidDetail(fuel, capacity, yomWithinOneYear).amount + valueXidDetail(cif).amount;
}

type LxtDetail = { threshold: number; base: number; rate: number; amount: number };

function lxtDetail(fuel: FuelCategory, cif: number): LxtDetail {
  const threshold = fuel === "Hybrid" ? 5_500_000 : fuel === "Series_Hybrid" ? 6_000_000 : 5_000_000;
  const base = Math.max(0, cif - threshold);
  const rate = fuel === "Hybrid" ? 0.8 : 1;
  return { threshold, base, rate, amount: base * rate };
}

export function calculateLxt(fuel: FuelCategory, cif: number): number {
  return lxtDetail(fuel, cif).amount;
}

export type TaxBreakdown = {
  cif: number;
  cid: number;
  xid: number;
  vat: number;
  vel: number;
  lxt: number;
  sscl: number;
  total: number;
};

export function calculateTax(fuel: FuelCategory, capacity: number, cif: number, yomWithinOneYear: boolean): TaxBreakdown {
  const cid = cif * CID_RATE;
  const xid = calculateXid(fuel, capacity, cif, yomWithinOneYear);
  const dutyBase = cif * DUTY_BASE_CIF_UPLIFT + cid + xid;
  const vat = dutyBase * VAT_RATE;
  const vel = VEL_AMOUNT;
  const lxt = calculateLxt(fuel, cif);
  const sscl = dutyBase * SSCL_RATE;
  const total = cid + xid + vat + vel + lxt + sscl;
  return { cif, cid, xid, vat, vel, lxt, sscl, total };
}

export type TaxLineItem = {
  type: string;
  base: number | null;
  // How the tax base is derived, shown above the value(s).
  baseFormula?: string;
  // Set when base is an engine size or motor power rather than rupees.
  baseUnit?: "cc" | "kW";
  rate: string;
  amount: number;
};

// Same math as calculateTax, laid out as Tax Type / Tax Base / Rate / Amount rows.
export function calculateTaxLineItems(
  fuel: FuelCategory,
  capacity: number,
  cif: number,
  yomWithinOneYear: boolean,
): TaxLineItem[] {
  const cid = cif * CID_RATE;
  const bandedXid = bandedXidDetail(fuel, capacity, yomWithinOneYear);
  const valueXid = valueXidDetail(cif);
  const xid = bandedXid.amount + valueXid.amount;
  const dutyBase = cif * DUTY_BASE_CIF_UPLIFT + cid + xid;
  const vat = dutyBase * VAT_RATE;
  const vel = VEL_AMOUNT;
  const lxt = lxtDetail(fuel, cif);
  const sscl = dutyBase * SSCL_RATE;
  const total = cid + xid + vat + vel + lxt.amount + sscl;

  const isSeriesHybrid = fuel === "Series_Hybrid";
  const dutyBaseFormula = `CIF × ${DUTY_BASE_CIF_UPLIFT} + CID + XID`;

  return [
    { type: "CID", base: cif, baseFormula: "CIF", rate: `${CID_RATE * 100}%`, amount: cid },
    {
      type: isSeriesHybrid ? "XID (Motor)" : "XID (Engine)",
      base: bandedXid.base,
      // Flat amounts have no base, so there is no formula or unit to show.
      baseFormula: bandedXid.base === null ? undefined : isSeriesHybrid ? "Motor power (kW)" : "Engine capacity (cc)",
      baseUnit: isSeriesHybrid ? "kW" : "cc",
      rate: bandedXid.rateLabel,
      amount: bandedXid.amount,
    },
    {
      type: "XID (Value)",
      base: valueXid.base,
      baseFormula: `CIF × ${XID_VALUE_CIF_UPLIFT} + CID`,
      rate: `${XID_VALUE_RATE * 100}%`,
      amount: valueXid.amount,
    },
    { type: "VAT", base: dutyBase, baseFormula: dutyBaseFormula, rate: `${VAT_RATE * 100}%`, amount: vat },
    { type: "VEL", base: null, rate: "Flat", amount: vel },
    { type: "LXT", base: lxt.base, baseFormula: `CIF − Rs. ${lxt.threshold.toLocaleString()} (minimum 0)`, rate: `${lxt.rate * 100}%`, amount: lxt.amount },
    { type: "SSCL", base: dutyBase, baseFormula: dutyBaseFormula, rate: `${SSCL_RATE * 100}%`, amount: sscl },
    { type: "Total", base: null, rate: "CID + XID + VAT + VEL + LXT + SSCL", amount: total },
  ];
}

// Rules in force before SUR was removed and the value-based part was added to XID.
const PREVIOUS_SUR_RATE = 0.5;

function calculatePreviousTax(fuel: FuelCategory, capacity: number, cif: number, yomWithinOneYear: boolean) {
  const cid = cif * CID_RATE;
  const sur = cid * PREVIOUS_SUR_RATE;
  const xid = bandedXidDetail(fuel, capacity, yomWithinOneYear).amount;
  const dutyBase = cif * DUTY_BASE_CIF_UPLIFT + cid + sur + xid;
  const vat = dutyBase * VAT_RATE;
  const vel = VEL_AMOUNT;
  const lxt = calculateLxt(fuel, cif);
  const sscl = dutyBase * SSCL_RATE;
  return { cid, sur, xid, vat, vel, lxt, sscl, total: cid + sur + xid + vat + vel + lxt + sscl };
}

// previous and current are null where the tax does not exist under that set of rules.
export type TaxComparisonRow = {
  type: string;
  previous: number | null;
  current: number | null;
  previousFormula?: string;
  currentFormula?: string;
};

export function compareTaxes(
  fuel: FuelCategory,
  capacity: number,
  cif: number,
  yomWithinOneYear: boolean,
): TaxComparisonRow[] {
  const previous = calculatePreviousTax(fuel, capacity, cif, yomWithinOneYear);
  const current = calculateTax(fuel, capacity, cif, yomWithinOneYear);
  const valueXid = valueXidDetail(cif).amount;

  const isSeriesHybrid = fuel === "Series_Hybrid";
  const bandedXid = bandedXidDetail(fuel, capacity, yomWithinOneYear);
  const bandedFormula =
    bandedXid.base === null
      ? bandedXid.rateLabel
      : `${isSeriesHybrid ? "Motor power (kW)" : "Engine capacity (cc)"} × ${bandedXid.rateLabel.replace(/ \/ (cc|kW)$/, "")}`;
  const percent = (rate: number) => `${rate * 100}%`;
  const lxt = lxtDetail(fuel, cif);
  const lxtFormula = `(CIF − Rs. ${lxt.threshold.toLocaleString()}, minimum 0) × ${percent(lxt.rate)}`;
  const previousBase = `(CIF × ${DUTY_BASE_CIF_UPLIFT} + CID + SUR + XID)`;
  const currentBase = `(CIF × ${DUTY_BASE_CIF_UPLIFT} + CID + XID)`;
  // For taxes whose formula is the same under both sets of rules.
  const unchanged = (formula: string) => ({ previousFormula: formula, currentFormula: formula });

  return [
    { type: "CID", previous: previous.cid, current: current.cid, ...unchanged(`CIF × ${percent(CID_RATE)}`) },
    { type: "SUR", previous: previous.sur, current: null, previousFormula: `CID × ${percent(PREVIOUS_SUR_RATE)}` },
    {
      type: isSeriesHybrid ? "XID (Motor)" : "XID (Engine)",
      previous: previous.xid,
      current: current.xid - valueXid,
      ...unchanged(bandedFormula),
    },
    {
      type: "XID (Value)",
      previous: null,
      current: valueXid,
      currentFormula: `(CIF × ${XID_VALUE_CIF_UPLIFT} + CID) × ${percent(XID_VALUE_RATE)}`,
    },
    {
      type: "VAT",
      previous: previous.vat,
      current: current.vat,
      previousFormula: `${previousBase} × ${percent(VAT_RATE)}`,
      currentFormula: `${currentBase} × ${percent(VAT_RATE)}`,
    },
    { type: "VEL", previous: previous.vel, current: current.vel, ...unchanged("Flat") },
    { type: "LXT", previous: previous.lxt, current: current.lxt, ...unchanged(lxtFormula) },
    {
      type: "SSCL",
      previous: previous.sscl,
      current: current.sscl,
      previousFormula: `${previousBase} × ${percent(SSCL_RATE)}`,
      currentFormula: `${currentBase} × ${percent(SSCL_RATE)}`,
    },
    {
      type: "Total",
      previous: previous.total,
      current: current.total,
      previousFormula: "CID + SUR + XID + VAT + VEL + LXT + SSCL",
      currentFormula: "CID + XID + VAT + VEL + LXT + SSCL",
    },
  ];
}
