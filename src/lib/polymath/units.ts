export type Category =
  | "length"
  | "mass"
  | "time"
  | "temperature"
  | "area"
  | "volume"
  | "speed"
  | "data"
  | "energy"
  | "pressure"
  | "angle";

export type Unit = { id: string; label: string };
export type CustomUnit = Unit & { scale: number; offset?: number };
export type CustomUnitMap = Partial<Record<Category, CustomUnit[]>>;

type ScaledUnit = Unit & { si: number; offset?: number };

const LINEAR: Record<Exclude<Category, "temperature" | "data">, { id: string; label: string; si: number }[]> = {
  length: [
    { id: "mm", label: "millimetre", si: 0.001 },
    { id: "cm", label: "centimetre", si: 0.01 },
    { id: "m", label: "metre", si: 1 },
    { id: "km", label: "kilometre", si: 1000 },
    { id: "in", label: "inch", si: 0.0254 },
    { id: "ft", label: "foot", si: 0.3048 },
    { id: "yd", label: "yard", si: 0.9144 },
    { id: "mi", label: "mile", si: 1609.344 },
    { id: "nmi", label: "nautical mile", si: 1852 },
  ],
  mass: [
    { id: "mg", label: "milligram", si: 1e-6 },
    { id: "g", label: "gram", si: 0.001 },
    { id: "kg", label: "kilogram", si: 1 },
    { id: "t", label: "tonne", si: 1000 },
    { id: "oz", label: "ounce", si: 0.028349523125 },
    { id: "lb", label: "pound", si: 0.45359237 },
  ],
  time: [
    { id: "ns", label: "nanosecond", si: 1e-9 },
    { id: "us", label: "microsecond", si: 1e-6 },
    { id: "ms", label: "millisecond", si: 0.001 },
    { id: "s", label: "second", si: 1 },
    { id: "min", label: "minute", si: 60 },
    { id: "h", label: "hour", si: 3600 },
    { id: "d", label: "day", si: 86400 },
    { id: "wk", label: "week", si: 604800 },
  ],
  area: [
    { id: "mm2", label: "mm²", si: 1e-6 },
    { id: "cm2", label: "cm²", si: 1e-4 },
    { id: "m2", label: "m²", si: 1 },
    { id: "ha", label: "hectare", si: 10000 },
    { id: "km2", label: "km²", si: 1e6 },
    { id: "ft2", label: "ft²", si: 0.09290304 },
    { id: "acre", label: "acre", si: 4046.8564224 },
  ],
  volume: [
    { id: "ml", label: "millilitre", si: 1e-6 },
    { id: "l", label: "litre", si: 0.001 },
    { id: "m3", label: "m³", si: 1 },
    { id: "floz", label: "US fl oz", si: 2.95735295625e-5 },
    { id: "gal", label: "US gallon", si: 0.003785411784 },
  ],
  speed: [
    { id: "mps", label: "m/s", si: 1 },
    { id: "kph", label: "km/h", si: 1 / 3.6 },
    { id: "mph", label: "mph", si: 0.44704 },
    { id: "kn", label: "knot", si: 1852 / 3600 },
    { id: "c", label: "speed of light", si: 299792458 },
  ],
  energy: [
    { id: "J", label: "joule", si: 1 },
    { id: "kJ", label: "kilojoule", si: 1000 },
    { id: "cal", label: "calorie", si: 4.184 },
    { id: "kcal", label: "kilocalorie", si: 4184 },
    { id: "Wh", label: "watt-hour", si: 3600 },
    { id: "kWh", label: "kilowatt-hour", si: 3.6e6 },
    { id: "eV", label: "electronvolt", si: 1.602176634e-19 },
  ],
  pressure: [
    { id: "Pa", label: "pascal", si: 1 },
    { id: "kPa", label: "kilopascal", si: 1000 },
    { id: "bar", label: "bar", si: 1e5 },
    { id: "atm", label: "atmosphere", si: 101325 },
    { id: "psi", label: "psi", si: 6894.757293168 },
    { id: "mmHg", label: "mmHg", si: 133.322387415 },
  ],
  angle: [
    { id: "deg", label: "degree", si: 1 },
    { id: "rad", label: "radian", si: 180 / Math.PI },
    { id: "grad", label: "gradian", si: 0.9 },
    { id: "turn", label: "turn", si: 360 },
    { id: "arcmin", label: "arcminute", si: 1 / 60 },
  ],
};

const DATA_SI = [
  { id: "B", label: "byte", si: 1 },
  { id: "kB", label: "kilobyte", si: 1e3 },
  { id: "MB", label: "megabyte", si: 1e6 },
  { id: "GB", label: "gigabyte", si: 1e9 },
  { id: "TB", label: "terabyte", si: 1e12 },
];

const DATA_IEC = [
  { id: "B", label: "byte", si: 1 },
  { id: "KiB", label: "kibibyte", si: 1024 },
  { id: "MiB", label: "mebibyte", si: 1024 ** 2 },
  { id: "GiB", label: "gibibyte", si: 1024 ** 3 },
  { id: "TiB", label: "tebibyte", si: 1024 ** 4 },
];

const TEMPERATURE: ScaledUnit[] = [
  { id: "C", label: "Celsius", si: 1, offset: 273.15 },
  { id: "F", label: "Fahrenheit", si: 5 / 9, offset: 273.15 - (32 * 5) / 9 },
  { id: "K", label: "kelvin", si: 1, offset: 0 },
];

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: "length", label: "Length" },
  { id: "mass", label: "Mass" },
  { id: "time", label: "Time" },
  { id: "temperature", label: "Temp" },
  { id: "area", label: "Area" },
  { id: "volume", label: "Volume" },
  { id: "speed", label: "Speed" },
  { id: "data", label: "Data" },
  { id: "energy", label: "Energy" },
  { id: "pressure", label: "Pressure" },
  { id: "angle", label: "Angle" },
];

function baseUnitsFor(cat: Category, iec: boolean): ScaledUnit[] {
  if (cat === "temperature") return TEMPERATURE;
  if (cat === "data") return iec ? DATA_IEC : DATA_SI;
  return LINEAR[cat];
}

export function unitsFor(cat: Category, iec: boolean, custom: CustomUnitMap = {}): Unit[] {
  return [
    ...baseUnitsFor(cat, iec).map(({ id, label }) => ({ id, label })),
    ...(custom[cat] ?? []).map(({ id, label }) => ({ id, label })),
  ];
}

export function convert(
  value: number,
  cat: Category,
  from: string,
  to: string,
  iec: boolean,
  custom: CustomUnitMap = {},
): number {
  const table: ScaledUnit[] = [
    ...baseUnitsFor(cat, iec),
    ...(custom[cat] ?? []).map(({ id, label, scale, offset }) => ({
      id,
      label,
      si: scale,
      offset: offset ?? 0,
    })),
  ];
  const a = table.find((u) => u.id === from);
  const b = table.find((u) => u.id === to);
  if (!a || !b) throw new Error("Unknown unit");
  if (from === to) return value;
  if (cat === "temperature") {
    const baseValue = value * a.si + (a.offset ?? 0);
    return (baseValue - (b.offset ?? 0)) / b.si;
  }
  return (value * a.si) / b.si;
}
