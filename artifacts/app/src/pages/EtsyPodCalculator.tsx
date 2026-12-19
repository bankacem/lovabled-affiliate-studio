import { useMemo, useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router-dom";
import { Calculator, DollarSign, Percent, TrendingUp, AlertTriangle, CheckCircle2, ArrowRight } from "lucide-react";
import { Layout } from "@/components/layout/Layout";

interface Preset {
  id: string;
  label: string;
  retailPrice: number;
  shippingCharged: number;
  productionCost: number;
  providerShipping: number;
}

const PRESETS: Preset[] = [
  { id: "bc3001", label: "Bella+Canvas 3001 Tee", retailPrice: 26.99, shippingCharged: 0, productionCost: 8.70, providerShipping: 4.75 },
  { id: "cc1717", label: "Comfort Colors 1717 Tee", retailPrice: 32.99, shippingCharged: 0, productionCost: 11.40, providerShipping: 4.75 },
  { id: "hoodie", label: "Gildan 18500 Hoodie", retailPrice: 46.99, shippingCharged: 0, productionCost: 18.50, providerShipping: 8.49 },
  { id: "mug", label: "11oz Ceramic Mug", retailPrice: 18.99, shippingCharged: 0, productionCost: 4.80, providerShipping: 5.50 },
  { id: "poster", label: "Framed Wall Art (18×24)", retailPrice: 59.99, shippingCharged: 0, productionCost: 24.00, providerShipping: 9.99 },
];

const EtsyPodCalculator = () => {
  const [activePreset, setActivePreset] = useState<string>("bc3001");
  const [retailPrice, setRetailPrice] = useState<number>(26.99);
  const [shippingCharged, setShippingCharged] = useState<number>(0);
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [productionCost, setProductionCost] = useState<number>(8.70);
  const [providerShipping, setProviderShipping] = useState<number>(4.75);
  const [offsiteAdsRate, setOffsiteAdsRate] = useState<number>(0);
  const [processingPercent, setProcessingPercent] = useState<number>(3.0);
  const [processingFixed, setProcessingFixed] = useState<number>(0.25);

  const applyPreset = (p: Preset) => {
    setActivePreset(p.id);
    setRetailPrice(p.retailPrice);
    setShippingCharged(p.shippingCharged);
    setProductionCost(p.productionCost);
    setProviderShipping(p.providerShipping);
    setDiscountPercent(0);
  };

  const results = useMemo(() => {
    const discountedRetail = retailPrice * (1 - Math.max(0, Math.min(90, discountPercent)) / 100);
    const grossRevenue = discountedRetail + shippingCharged;

    const listingFee = 0.20;
    const transactionFee = grossRevenue * 0.065;
    const paymentProcessingFee = grossRevenue * (processingPercent / 100) + processingFixed;
    const offsiteAdsFee = grossRevenue * (offsiteAdsRate / 100);

    const totalEtsyFees = listingFee + transactionFee + paymentProcessingFee + offsiteAdsFee;
    const totalPodCost = productionCost + providerShipping;
    const totalCosts = totalEtsyFees + totalPodCost;

    const netProfit = grossRevenue - totalCosts;
    const profitMargin = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0;
    const roi = totalPodCost > 0 ? (netProfit / totalPodCost) * 100 : 0;

    // Target 35% net margin recommended retail price (assuming free shipping, 0% discount)
    const variableFeeRate = 0.065 + processingPercent / 100 + offsiteAdsRate / 100;
    const denominator = 1 - variableFeeRate - 0.35;
    const recommendedPrice35 = denominator > 0
      ? (totalPodCost + listingFee + processingFixed) / denominator
      : 0;

    return {
      discountedRetail,
      grossRevenue,
      listingFee,
      transactionFee,
      paymentProcessingFee,
      offsiteAdsFee,
      totalEtsyFees,
      totalPodCost,
      netProfit,
      profitMargin,
      roi,
      recommendedPrice35,
    };
  }, [retailPrice, shippingCharged, discountPercent, productionCost, providerShipping, offsiteAdsRate, processingPercent, processingFixed]);

  const canonicalUrl = "https://aiprintverse.com/tools/etsy-pod-profit-calculator";

  const softwareSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Etsy Print on Demand Profit & Fee Calculator (2026)",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: canonicalUrl,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description: "Free interactive Etsy Print on Demand profit margin and fee calculator for 2026. Calculate listing, transaction, payment processing, and Offsite Ads fees for Printify, Printful, and Gelato.",
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: "What are Etsy's exact seller fees for Print on Demand in 2026?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "For US sellers in 2026, Etsy charges a $0.20 listing fee, a 6.5% transaction fee on the total order (item price plus shipping), and a 3% + $0.25 Etsy Payments processing fee. That equals 9.5% + $0.45 per order before optional Offsite Ads (15% under $10,000 annual revenue, or 12% above $10,000).",
        },
      },
      {
        "@type": "Question",
        name: "What is a healthy profit margin for Etsy Print on Demand?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Aim for a 30% to 40% net profit margin before ads. A 35%+ buffer ensures your order stays profitable even when Etsy charges a 15% Offsite Ads fee or when you run a 15%–20% storewide sale.",
        },
      },
      {
        "@type": "Question",
        name: "Does Etsy charge the 6.5% transaction fee on shipping?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Yes. Etsy applies its 6.5% transaction fee and payment processing fee to the entire order total paid by the buyer, including both the item price and any separate shipping charge.",
        },
      },
    ],
  };

  const isHealthy = results.profitMargin >= 30;
  const isNegative = results.netProfit < 0;

  return (
    <Layout>
      <Helmet>
        <title>Etsy Print on Demand Profit &amp; Fee Calculator (2026) | AIPrintVerse</title>
        <meta
          name="description"
          content="Free 2026 Etsy POD Profit Calculator. Instantly calculate Etsy listing, 6.5% transaction, payment processing, and 15% Offsite Ads fees for Printify, Printful, and Gelato."
        />
        <link rel="canonical" href={canonicalUrl} />
        <script type="application/ld+json">{JSON.stringify(softwareSchema)}</script>
        <script type="application/ld+json">{JSON.stringify(faqSchema)}</script>
      </Helmet>

      {/* Hero Header */}
      <section className="bg-[#111318] text-white py-12 md:py-16 border-b border-white/10">
        <div className="container mx-auto px-4 max-w-5xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-[#F07167] mb-4">
            <Calculator className="w-3.5 h-3.5" />
            Free 2026 Seller Tool
          </div>
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight mb-4">
            Etsy Print on Demand Profit &amp; Fee Calculator (2026)
          </h1>
          <p className="text-base md:text-lg text-white/75 max-w-3xl">
            Calculate your real net profit, Etsy seller fees (6.5% transaction + 3% + $0.25 processing + $0.20 listing), and 15% Offsite Ads impact for Printify, Printful, and Gelato orders in seconds.
          </p>
        </div>
      </section>

      {/* Main Calculator */}
      <section className="py-10 md:py-14 bg-background">
        <div className="container mx-auto px-4 max-w-5xl">
          {/* Quick Presets */}
          <div className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
              Quick Product Presets (Click to Load Typical 2026 POD Costs)
            </p>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors ${
                    activePreset === preset.id
                      ? "bg-[#111318] text-white border-[#111318]"
                      : "bg-card text-foreground border-border hover:border-[#F07167]"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Inputs Panel */}
            <div className="lg:col-span-7 bg-card border border-border rounded-2xl p-6 shadow-sm space-y-6">
              <div>
                <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-[#F07167]" />
                  1. Revenue &amp; Discounts
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block">
                    <span className="text-xs font-medium text-muted-foreground">Retail Price ($)</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={retailPrice}
                      onChange={(e) => setRetailPrice(parseFloat(e.target.value) || 0)}
                      className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F07167]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-muted-foreground">Shipping Charged ($)</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={shippingCharged}
                      onChange={(e) => setShippingCharged(parseFloat(e.target.value) || 0)}
                      className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F07167]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-muted-foreground">Sale Discount (%)</span>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="90"
                      value={discountPercent}
                      onChange={(e) => setDiscountPercent(parseFloat(e.target.value) || 0)}
                      className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F07167]"
                    />
                  </label>
                </div>
              </div>

              <div className="border-t border-border pt-6">
                <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-[#F07167]" />
                  2. Print-on-Demand Fulfillment Costs
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="text-xs font-medium text-muted-foreground">Base Blank + Print Cost ($)</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={productionCost}
                      onChange={(e) => setProductionCost(parseFloat(e.target.value) || 0)}
                      className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F07167]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-muted-foreground">Provider Shipping Cost ($)</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={providerShipping}
                      onChange={(e) => setProviderShipping(parseFloat(e.target.value) || 0)}
                      className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F07167]"
                    />
                  </label>
                </div>
              </div>

              <div className="border-t border-border pt-6">
                <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  <Percent className="w-5 h-5 text-[#F07167]" />
                  3. Etsy Fees &amp; Offsite Ads
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <label className="block">
                    <span className="text-xs font-medium text-muted-foreground">Offsite Ads Fee</span>
                    <select
                      value={offsiteAdsRate}
                      onChange={(e) => setOffsiteAdsRate(parseFloat(e.target.value))}
                      className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F07167]"
                    >
                      <option value={0}>No Offsite Ad (0%)</option>
                      <option value={15}>Under $10k/yr (15%)</option>
                      <option value={12}>Over $10k/yr (12%)</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-muted-foreground">Payment Fee (%)</span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={processingPercent}
                      onChange={(e) => setProcessingPercent(parseFloat(e.target.value) || 0)}
                      className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F07167]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-muted-foreground">Payment Fixed ($)</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={processingFixed}
                      onChange={(e) => setProcessingFixed(parseFloat(e.target.value) || 0)}
                      className="mt-1.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F07167]"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Results Panel */}
            <div className="lg:col-span-5 space-y-5">
              <div className={`rounded-2xl p-6 border ${isNegative ? "bg-red-500/10 border-red-500/30" : isHealthy ? "bg-emerald-500/10 border-emerald-500/30" : "bg-amber-500/10 border-amber-500/30"}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-muted-foreground">Estimated Net Profit</span>
                  {isHealthy ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" /> Healthy Margin
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="w-4 h-4" /> {isNegative ? "Losing Money" : "Thin Margin"}
                    </span>
                  )}
                </div>
                <div className="text-4xl font-bold tracking-tight mb-4">
                  ${results.netProfit.toFixed(2)}
                </div>
                <div className="grid grid-cols-2 gap-3 pt-4 border-t border-border/60">
                  <div>
                    <div className="text-xs text-muted-foreground">Profit Margin</div>
                    <div className="text-xl font-bold">{results.profitMargin.toFixed(1)}%</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Return on Cost (ROI)</div>
                    <div className="text-xl font-bold">{results.roi.toFixed(1)}%</div>
                  </div>
                </div>
              </div>

              <div className="bg-card border border-border rounded-2xl p-6 shadow-sm space-y-3 text-sm">
                <h3 className="font-semibold text-base mb-2">Full Order Breakdown</h3>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Buyer Pays (Gross Revenue)</span>
                  <span className="font-semibold">${results.grossRevenue.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>POD Blank + Print + Shipping</span>
                  <span>-${results.totalPodCost.toFixed(2)}</span>
                </div>
                <div className="border-t border-border pt-2 space-y-1.5 text-muted-foreground">
                  <div className="flex justify-between">
                    <span>Etsy Listing Fee</span>
                    <span>-${results.listingFee.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Etsy Transaction Fee (6.5%)</span>
                    <span>-${results.transactionFee.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Etsy Payment Processing</span>
                    <span>-${results.paymentProcessingFee.toFixed(2)}</span>
                  </div>
                  {results.offsiteAdsFee > 0 && (
                    <div className="flex justify-between text-amber-600 dark:text-amber-400 font-medium">
                      <span>Etsy Offsite Ads ({offsiteAdsRate}%)</span>
                      <span>-${results.offsiteAdsFee.toFixed(2)}</span>
                    </div>
                  )}
                </div>
                <div className="border-t border-border pt-2 flex justify-between font-semibold">
                  <span>Total Etsy Fees</span>
                  <span>-${results.totalEtsyFees.toFixed(2)}</span>
                </div>
                {results.recommendedPrice35 > 0 && (
                  <div className="mt-4 rounded-xl bg-muted/60 p-3.5 text-xs">
                    <span className="font-semibold text-foreground">35% Target Margin Price: </span>
                    To clear a 35% net margin with these costs (free shipping), price this item at{" "}
                    <strong className="text-foreground">${results.recommendedPrice35.toFixed(2)}</strong>.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Related 2026 Pillar Guides (Internal Linking) */}
          <div className="mt-14 pt-10 border-t border-border">
            <h2 className="text-2xl font-bold mb-6">2026 Etsy &amp; Print-on-Demand Guides</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <Link
                to="/blog/printful-vs-printify-vs-gelato-2026"
                className="group rounded-xl border border-border bg-card p-5 hover:border-[#F07167] transition-colors"
              >
                <h3 className="font-semibold mb-2 group-hover:text-[#F07167]">
                  Printful vs Printify vs Gelato (2026)
                </h3>
                <p className="text-sm text-muted-foreground mb-3">
                  Real unit-economics tables, paid plan break-even math, and hybrid fulfillment strategy.
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F07167]">
                  Read Comparison <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
              <Link
                to="/blog/best-print-on-demand-niches-for-etsy-2026"
                className="group rounded-xl border border-border bg-card p-5 hover:border-[#F07167] transition-colors"
              >
                <h3 className="font-semibold mb-2 group-hover:text-[#F07167]">
                  15 Best Print on Demand Niches for Etsy (2026)
                </h3>
                <p className="text-sm text-muted-foreground mb-3">
                  Low-competition micro-niches, Etsy SEO title formulas, and USPTO trademark safety.
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F07167]">
                  Explore Niches <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
              <Link
                to="/blog/bella-canvas-3001-vs-gildan-5000-vs-comfort-colors-1717"
                className="group rounded-xl border border-border bg-card p-5 hover:border-[#F07167] transition-colors"
              >
                <h3 className="font-semibold mb-2 group-hover:text-[#F07167]">
                  Bella+Canvas 3001 vs Gildan 5000 vs Comfort Colors 1717
                </h3>
                <p className="text-sm text-muted-foreground mb-3">
                  10-wash shrinkage test, DTG print quality, and which blank earns the highest Etsy margin.
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F07167]">
                  Compare Blanks <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            </div>
          </div>

          {/* FAQ Section */}
          <div className="mt-14 pt-10 border-t border-border max-w-3xl">
            <h2 className="text-2xl font-bold mb-6">Frequently Asked Questions</h2>
            <div className="space-y-5">
              <div>
                <h3 className="font-semibold text-base mb-1">
                  What are Etsy&apos;s exact seller fees for Print on Demand in 2026?
                </h3>
                <p className="text-sm text-muted-foreground">
                  For US sellers in 2026, Etsy charges a $0.20 listing fee, a 6.5% transaction fee on the total order (item price plus shipping), and a 3% + $0.25 Etsy Payments processing fee. That equals 9.5% + $0.45 per order before optional Offsite Ads (15% under $10,000 annual revenue, or 12% above $10,000).
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-base mb-1">
                  What is a healthy profit margin for Etsy Print on Demand?
                </h3>
                <p className="text-sm text-muted-foreground">
                  Aim for a 30% to 40% net profit margin before ads. A 35%+ buffer ensures your order stays profitable even when Etsy charges a 15% Offsite Ads fee or when you run a 15%–20% storewide sale.
                </p>
              </div>
              <div>
                <h3 className="font-semibold text-base mb-1">
                  Does Etsy charge the 6.5% transaction fee on shipping?
                </h3>
                <p className="text-sm text-muted-foreground">
                  Yes. Etsy applies its 6.5% transaction fee and payment processing fee to the entire order total paid by the buyer, including both the item price and any separate shipping charge.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </Layout>
  );
};

export default EtsyPodCalculator;
