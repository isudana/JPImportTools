"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { VehicleReferencePrice } from "@/lib/types";
import { calculateTaxLineItems, type FuelCategory, type TaxLineItem } from "@/lib/taxRates";
import { depreciatedFob } from "@/lib/vehiclePricing";

const LKR = new Intl.NumberFormat("en-LK", { maximumFractionDigits: 0 });
const fmt = (n: number) => `Rs. ${LKR.format(n)}`;

export default function TaxCalculatorPage() {
  const supabase = createClient();
  const [vehicles, setVehicles] = useState<VehicleReferencePrice[]>([]);

  const [vehicleName, setVehicleName] = useState("");
  const [fuel, setFuel] = useState<FuelCategory>("Petrol");
  const [capacity, setCapacity] = useState("");
  const [yomWithinOneYear, setYomWithinOneYear] = useState(false);
  const [buyingPrice, setBuyingPrice] = useState("");
  const [shippingInsurance, setShippingInsurance] = useState("");
  const [rate, setRate] = useState("");
  const [liveRateNote, setLiveRateNote] = useState<string | null>(null);
  const rateEdited = useRef(false);

  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<{
    lineItems: TaxLineItem[];
    cif: number;
    invoicedCif: number;
    yellowBookCif: number | null;
    basis: "Invoiced Price" | "Yellow Book Reference Price";
  } | null>(null);

  useEffect(() => {
    supabase
      .from("vehicle_reference_prices")
      .select("*")
      .order("name")
      .then(({ data }) => setVehicles((data ?? []) as VehicleReferencePrice[]));
  }, [supabase]);

  // Pre-fill the rate with the live Customs JPY rate, unless the user has already edited it.
  useEffect(() => {
    fetch("/api/customs-exchange-rate")
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok || typeof body.jpyRate !== "number") return;
        setLiveRateNote(`Auto-filled from the live Customs rate (eff. ${body.effectiveFrom} – ${body.effectiveTo}).`);
        if (rateEdited.current) return;
        setRate(String(body.jpyRate));
      })
      .catch(() => {});
  }, []);

  function handleVehicleNameChange(value: string) {
    setVehicleName(value);
    const match = vehicles.find((v) => v.name.toLowerCase() === value.trim().toLowerCase());
    if (match) {
      setCapacity(String(match.capacity));
      setFuel(match.fuel === "Hybrid" ? "Hybrid" : match.fuel === "Series_Hybrid" ? "Series_Hybrid" : "Petrol");
      setBuyingPrice(String(depreciatedFob(match.website_value_jpy)));
      setShippingInsurance(String(match.shipping_insurance_jpy));
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setOutput(null);

    const cap = Number(capacity);
    const price = Number(buyingPrice);
    const shipping = Number(shippingInsurance);
    const rateNum = Number(rate);

    if (!Number.isFinite(cap) || cap <= 0) {
      setError(fuel === "Series_Hybrid" ? "Enter a valid motor power (kW)." : "Enter a valid engine capacity (cc).");
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setError("Enter a valid buying price.");
      return;
    }
    if (!Number.isFinite(shipping) || shipping < 0) {
      setError("Enter a valid shipping, handling and insurance amount.");
      return;
    }
    if (!Number.isFinite(rateNum) || rateNum <= 0) {
      setError("Enter a valid JPY to LKR customs exchange rate.");
      return;
    }

    const match = vehicles.find((v) => v.name.toLowerCase() === vehicleName.trim().toLowerCase());

    const totalCostJapan = price + shipping;
    const invoicedCif = totalCostJapan * rateNum;
    const yellowBookCif = match ? match.cif_jpy * rateNum : null;
    const customsCif = yellowBookCif != null ? Math.max(invoicedCif, yellowBookCif) : invoicedCif;
    const basis: "Invoiced Price" | "Yellow Book Reference Price" =
      yellowBookCif != null && yellowBookCif > invoicedCif ? "Yellow Book Reference Price" : "Invoiced Price";

    setOutput({
      lineItems: calculateTaxLineItems(fuel, cap, customsCif, yomWithinOneYear),
      cif: customsCif,
      invoicedCif,
      yellowBookCif,
      basis,
    });
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="border-l-4 border-red-700 pl-3">
        <h1 className="text-lg font-semibold text-gray-900">Vehicle Tax Calculator</h1>
        <p className="mt-1 text-sm text-gray-500">
          Estimate Sri Lanka Customs duty (CID, XID, VAT, VEL, LXT, SSCL) for importing a vehicle.
          Customs CIF is always the higher of your invoiced cost and the Yellow Book reference price — never
          only the invoiced amount.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 rounded-lg border border-gray-200 bg-white p-4">
        <label className="block">
          <span className="block text-xs font-medium text-gray-500">Vehicle</span>
          <input
            list="vehicle-options"
            value={vehicleName}
            onChange={(e) => handleVehicleNameChange(e.target.value)}
            placeholder="e.g. AQUA HYBRID 1500CC HYBRID X"
            className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
          />
          <datalist id="vehicle-options">
            {vehicles.map((v) => (
              <option key={v.id} value={v.name} />
            ))}
          </datalist>
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="block text-xs font-medium text-gray-500">Fuel Type</span>
            <select
              value={fuel}
              onChange={(e) => setFuel(e.target.value as FuelCategory)}
              className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            >
              <option value="Petrol">Petrol</option>
              <option value="Hybrid">Hybrid</option>
              <option value="Series_Hybrid">Series Hybrid (range-extender)</option>
            </select>
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-gray-500">
              {fuel === "Series_Hybrid" ? "Motor Power (kW)" : "Engine Capacity (cc)"}
            </span>
            <input
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              placeholder={fuel === "Series_Hybrid" ? "e.g. 80" : "e.g. 1500"}
              className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </label>
        </div>

        {fuel === "Series_Hybrid" && (
          <label className="block">
            <span className="block text-xs font-medium text-gray-500">Manufactured within the last 1 year?</span>
            <select
              value={yomWithinOneYear ? "Yes" : "No"}
              onChange={(e) => setYomWithinOneYear(e.target.value === "Yes")}
              className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            >
              <option value="No">No</option>
              <option value="Yes">Yes</option>
            </select>
          </label>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="block text-xs font-medium text-gray-500">Buying Price (JPY)</span>
            <input
              value={buyingPrice}
              onChange={(e) => setBuyingPrice(e.target.value)}
              placeholder="e.g. 1200000"
              className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-gray-500">Shipping, Handling &amp; Insurance (JPY)</span>
            <input
              value={shippingInsurance}
              onChange={(e) => setShippingInsurance(e.target.value)}
              placeholder="e.g. 110000"
              className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
            />
          </label>
        </div>

        <label className="block">
          <span className="block text-xs font-medium text-gray-500">Customs JPY to LKR Rate</span>
          <input
            value={rate}
            onChange={(e) => {
              rateEdited.current = true;
              setRate(e.target.value);
            }}
            placeholder="e.g. 2.10"
            className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
          />
          {liveRateNote && <span className="mt-1 block text-xs text-gray-400">{liveRateNote}</span>}
        </label>

        <button
          type="submit"
          className="rounded-md bg-red-700 px-3 py-2 text-sm font-medium text-white hover:bg-red-800"
        >
          Calculate
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>

      {output && (
        <div className="space-y-4">
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
            <p className="text-sm font-medium text-gray-900">
              Customs CIF basis: <span className="font-semibold">{output.basis}</span>
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm text-gray-600">
              <dt className="text-gray-400">Invoiced CIF (LKR)</dt>
              <dd>{fmt(output.invoicedCif)}</dd>
              <dt className="text-gray-400">Yellow Book CIF (LKR)</dt>
              <dd>{output.yellowBookCif != null ? fmt(output.yellowBookCif) : "N/A — vehicle not matched"}</dd>
              <dt className="text-gray-400 font-medium text-gray-900">Customs CIF used (LKR)</dt>
              <dd className="font-medium text-gray-900">{fmt(output.cif)}</dd>
            </dl>
          </div>

          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
            <table className="min-w-full text-sm">
              <thead className="border-b border-gray-200 text-left text-xs text-gray-400">
                <tr>
                  <th className="px-4 py-2">Tax Type</th>
                  <th className="px-4 py-2">Tax Base</th>
                  <th className="px-4 py-2">Rate</th>
                  <th className="px-4 py-2">Amount</th>
                </tr>
              </thead>
              <tbody>
                {output.lineItems.map((item) => (
                  <tr
                    key={item.type}
                    className={`border-b border-gray-100 last:border-0 ${
                      item.type === "Total" ? "font-medium text-gray-900" : "text-gray-600"
                    }`}
                  >
                    <td className="px-4 py-2">{item.type}</td>
                    <td className="px-4 py-2">
                      {item.baseFormula && <span className="block text-xs text-gray-400">{item.baseFormula}</span>}
                      {[
                        item.base != null &&
                          (item.baseUnit ? `${item.base.toLocaleString()} ${item.baseUnit}` : fmt(item.base)),
                        item.extraBase != null && fmt(item.extraBase),
                      ]
                        .filter(Boolean)
                        .join(" AND ") || "—"}
                    </td>
                    <td className="px-4 py-2">{item.rate}</td>
                    <td className="px-4 py-2">{fmt(item.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
