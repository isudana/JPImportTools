"use client";

import { useState } from "react";
import VehicleTaxForm, { CifBasisPanel, fmt, type VehicleTaxInput } from "@/components/VehicleTaxForm";
import { calculateTaxLineItems } from "@/lib/taxRates";

export default function TaxCalculatorPage() {
  const [output, setOutput] = useState<VehicleTaxInput | null>(null);
  const lineItems = output
    ? calculateTaxLineItems(output.fuel, output.capacity, output.cif, output.yomWithinOneYear)
    : [];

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

      <VehicleTaxForm onResult={setOutput} />

      {output && (
        <div className="space-y-4">
          <CifBasisPanel result={output} />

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
                {lineItems.map((item) => (
                  <tr
                    key={item.type}
                    className={`border-b border-gray-100 last:border-0 ${
                      item.type === "Total" ? "font-medium text-gray-900" : "text-gray-600"
                    }`}
                  >
                    <td className="px-4 py-2">{item.type}</td>
                    <td className="px-4 py-2">
                      {item.baseFormula && <span className="block text-xs text-gray-400">{item.baseFormula}</span>}
                      {item.base == null
                        ? "—"
                        : item.baseUnit
                          ? `${item.base.toLocaleString()} ${item.baseUnit}`
                          : fmt(item.base)}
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
