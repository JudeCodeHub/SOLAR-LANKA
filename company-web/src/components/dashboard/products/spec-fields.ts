export type SpecField = {
  key: string;
  label: string;
  type?: "number" | "long" | "category";
  max?: number;
  maxLength?: number;
};

export const PANEL_GROUPS: { title: string; fields: SpecField[] }[] = [
  {
    title: "Output",
    fields: [
      { key: "wattageW", label: "Wattage (W)", type: "number" },
      { key: "efficiencyPercent", label: "Efficiency (%)", type: "number", max: 100 },
      { key: "cellType", label: "Cell type", maxLength: 100 },
    ],
  },
  {
    title: "Electrical",
    fields: [
      { key: "voltageAtMaxPowerV", label: "Voltage at maximum power (V)", type: "number" },
      { key: "openCircuitVoltageV", label: "Open circuit voltage (V)", type: "number" },
      { key: "currentAtMaxPowerA", label: "Current at maximum power (A)", type: "number" },
      { key: "shortCircuitCurrentA", label: "Short circuit current (A)", type: "number" },
    ],
  },
  {
    title: "Warranty and origin",
    fields: [
      { key: "productWarrantyYears", label: "Product warranty (years)", type: "number" },
      { key: "performanceWarrantyYears", label: "Performance warranty (years)", type: "number" },
      { key: "countryOfManufacture", label: "Country of manufacture", maxLength: 100 },
      { key: "warrantyDetails", label: "Warranty details", type: "long", maxLength: 2000 },
    ],
  },
];

export const INVERTER_GROUPS: { title: string; fields: SpecField[] }[] = [
  {
    title: "Capacity",
    fields: [
      { key: "category", label: "Category", type: "category" },
      { key: "capacityKw", label: "Capacity (kW)", type: "number" },
      { key: "mpptCount", label: "MPPT inputs", type: "number" },
    ],
  },
  {
    title: "Warranty",
    fields: [
      { key: "warrantyYears", label: "Warranty (years)", type: "number" },
      { key: "warrantyDetails", label: "Warranty details", type: "long", maxLength: 2000 },
    ],
  },
];
