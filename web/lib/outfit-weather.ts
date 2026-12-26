import { inferLegacyGarmentSemantics, isSubstantialLayerPiece, type GarmentSemantics, type Item } from "./recommend";
import type { DayForecast } from "./weather";

export type OutfitWarning = { kind: "cold" | "wet" | "hot"; message: string };

const COLD_HIGH = 10;
const HOT_HIGH = 28;
// WMO codes. Light drizzle (51) and light snow (71) are too slight to call an outfit wrong.
const RAIN_CODES = new Set([53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);
const SNOW_CODES = new Set([73, 75, 85, 86]);
const WARM_TYPES = new Set<GarmentSemantics["garmentType"]>(["overshirt", "sweater", "cardigan", "hoodie", "bomber-jacket", "jacket", "blazer", "coat"]);
const HEAVY_TYPES = new Set<GarmentSemantics["garmentType"]>(["coat", "hoodie"]);
const WARM_FABRICS = new Set<GarmentSemantics["fabric"]>(["wool", "fleece", "knit"]);

type Piece = {
  item: Item;
  title: string;
  zone: "upper" | "bottom" | "shoe" | "accessory";
  type: GarmentSemantics["garmentType"];
  fabric: GarmentSemantics["fabric"];
  /** Only set from the garment analysis: the text fallback answers "light" when it knows nothing. */
  weight: GarmentSemantics["fabricWeight"];
  outer: boolean;
};

function zoneOf(item: Item, role: string | undefined): Piece["zone"] {
  const place = role || item.category || item.slot;
  if (place === "bottom") return "bottom";
  if (place === "shoe" || place === "shoes") return "shoe";
  return place === "accessory" ? "accessory" : "upper";
}

const FAUX_SUEDE = /\b(faux|vegan|imitation|micro)[ -]?suede|suede[ -](look|effect|like)/i;

function describe(item: Item, role: string | undefined): Piece {
  const analysed = item.semantics && item.semantics.inferenceConfidence !== "low" ? item.semantics : {};
  const inferred = inferLegacyGarmentSemantics(item);
  const type = analysed.garmentType && analysed.garmentType !== "other" ? analysed.garmentType : inferred.garmentType;
  const fabric = analysed.fabric ?? inferred.fabric;
  const text = `${item.title ?? ""} ${item.subcategory ?? ""} ${item.description ?? ""} ${item.material ?? ""}`;
  return {
    item,
    title: item.title || "This piece",
    zone: zoneOf(item, role),
    // The text fallback finds "coat" in "waistcoat" and "suede" in "faux suede".
    type: type === "coat" && /waistcoat/i.test(text) ? "other" : type,
    fabric: fabric === "suede" && FAUX_SUEDE.test(text) ? "synthetic" : fabric,
    weight: analysed.fabricWeight,
    outer: role === "outer" || (!role && item.layer === "outer"),
  };
}

function onlyFor(item: Item, season: string): boolean {
  return Boolean(item.seasons?.length) && item.seasons!.every((entry) => entry === season);
}

function isWarm({ item, type, fabric, weight, outer }: Piece): boolean {
  return outer || WARM_TYPES.has(type) || WARM_FABRICS.has(fabric) || weight === "heavy" || onlyFor(item, "winter") || isSubstantialLayerPiece(item);
}

function isHeavy({ item, type, fabric, weight }: Piece): boolean {
  if (weight === "light" || fabric === "linen" || fabric === "silk") return false;
  return weight === "heavy" || HEAVY_TYPES.has(type) || fabric === "fleece" || onlyFor(item, "winter");
}

/** Judges only what is known about each garment: an unrecognised piece never causes a warning. */
export function outfitWeatherWarnings(items: Item[], roles: string[], forecast: DayForecast): OutfitWarning[] {
  const pieces = items.map((item, index) => describe(item, roles[index]));
  const uppers = pieces.filter((piece) => piece.zone === "upper");
  const shoes = pieces.filter((piece) => piece.zone === "shoe");
  const snow = SNOW_CODES.has(forecast.weatherCode);
  const wet = snow || RAIN_CODES.has(forecast.weatherCode);
  const warnings: OutfitWarning[] = [];

  if (forecast.tempMax <= COLD_HIGH && uppers.length && uppers.every((piece) => piece.type !== "other" && !isWarm(piece))) {
    warnings.push({ kind: "cold", message: `Only ${forecast.tempMax}° at most and no warm layer. A coat, jacket or warm knit would help.` });
  }

  if (wet) {
    const weather = snow ? "snow" : "rain";
    const covered = uppers.some((piece) => piece.outer);
    const openShoe = shoes.find((piece) => piece.type === "sandal");
    const suede = pieces.find((piece) => piece.fabric === "suede" && piece.zone !== "accessory" && (piece.zone !== "upper" || piece.outer || !covered));
    const lowShoe = snow ? shoes.find((piece) => piece.type === "sneaker" || piece.type === "dress-shoe") : undefined;
    if (openShoe) warnings.push({ kind: "wet", message: `${openShoe.title} will leave your feet wet in the ${weather}. Closed shoes or boots would help.` });
    if (suede) warnings.push({ kind: "wet", message: `${suede.title} is suede, which ${weather} can stain. Another material would be safer.` });
    if (lowShoe && lowShoe !== suede) warnings.push({ kind: "wet", message: `${lowShoe.title} may not cope with snow. Boots would help.` });
  }

  if (forecast.tempMax >= HOT_HIGH) {
    const heavy = uppers.filter(isHeavy);
    if (heavy.length) {
      warnings.push({ kind: "hot", message: `Up to ${forecast.tempMax}° is hot for ${heavy.map((piece) => piece.title).join(" and ")}. A lighter layer, or none, would help.` });
    }
  }
  return warnings;
}
