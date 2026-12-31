"use client";

import { useState } from "react";
import VehicleTaxForm, { CifBasisPanel, fmt, type VehicleTaxInput } from "@/components/VehicleTaxForm";
import { compareTaxes } from "@/lib/taxRates";

const amount = (n: number | null) => (n != null ? fmt(n) : "—");

// New minus previous, so a positive value means the new rules cost more.
function difference(previous: number | null, current: number | null) {
  const diff = Math.round((current ?? 0) - (previous ?? 0));
  if (diff === 0) return { text: fmt(0), color: "text-gray-400" };
  return diff > 0
    ? { text: `+ ${fmt(diff)}`, color: "text-red-700" }
    : { text: `− ${fmt(-diff)}`, color: "text-green-700" };
}

export default function TaxComparisonPage() {
  const [output, setOutput] = useState<VehicleTaxInput | null>(null);
  const rows = output ? compareTaxes(output.fuel, output.capacity, output.cif, output.yomWithinOneYear) : [];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="border-l-4 border-red-700 pl-3">
        <h1 className="text-lg font-semibold text-gray-900">Tax Comparison</h1>
        <p className="mt-1 text-sm text-gray-500">
          Compare Sri Lanka Customs taxes for the same vehicle before and from 2027 Jan 01. The earlier rules include
          SUR (50% of CID) and do not have the value-based part of XID.
        </p>
      </div>

      <VehicleTaxForm onResult={setOutput} publicData />

      {output && (
        <div className="space-y-4">
          <CifBasisPanel result={output} />

          <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
            <table className="min-w-full text-sm">
              <thead className="border-b border-gray-200 text-left text-xs text-gray-400">
                <tr>
                  <th className="px-4 py-2">Tax Type</th>
                  <th className="px-4 py-2 text-right align-top">Before 2027 Jan 01</th>
                  <th className="px-4 py-2 text-right align-top">From 2027 Jan 01</th>
                  <th className="px-4 py-2 text-right align-top">Difference</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const diff = difference(row.previous, row.current);
                  return (
                    <tr
                      key={row.type}
                      className={`border-b border-gray-100 last:border-0 ${
                        row.type === "Total" ? "font-medium text-gray-900" : "text-gray-600"
                      }`}
                    >
                      <td className="px-4 py-2 align-top">{row.type}</td>
                      <td className="px-4 py-2 text-right align-top">
                        {amount(row.previous)}
                        {row.previousFormula && <span className="block text-xs text-gray-400">{row.previousFormula}</span>}
                      </td>
                      <td className="px-4 py-2 text-right align-top">
                        {amount(row.current)}
                        {row.currentFormula && <span className="block text-xs text-gray-400">{row.currentFormula}</span>}
                      </td>
                      <td className={`px-4 py-2 text-right align-top ${diff.color}`}>{diff.text}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
