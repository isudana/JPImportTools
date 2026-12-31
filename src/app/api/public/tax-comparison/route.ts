import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// Unauthenticated, read-only data for the public tax comparison page. It uses the service role
// because these tables are readable only by signed-in users, so select just the columns the form
// needs. The rate comes from the cache only: visitors must not be able to trigger a live refresh.
export async function GET() {
  const supabase = createAdminClient();
  const [vehicles, rate] = await Promise.all([
    supabase
      .from("vehicle_reference_prices")
      .select("id, name, capacity, fuel, website_value_jpy, shipping_insurance_jpy, cif_jpy")
      .order("name"),
    supabase.from("customs_exchange_rate_cache").select("jpy_rate, effective_from, effective_to").eq("id", 1).single(),
  ]);

  return NextResponse.json({
    vehicles: vehicles.data ?? [],
    jpyRate: rate.data?.jpy_rate ?? null,
    effectiveFrom: rate.data?.effective_from ?? null,
    effectiveTo: rate.data?.effective_to ?? null,
  });
}
