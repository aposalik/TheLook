import type { GarmentSemantics, Item } from "./recommend";

export type GapKind = "top" | "layer" | "bottom" | "shoes";
export type GapColor = { name: string; hex: string };
/** `item` carries the first colour; every listed colour is neutral, so the outfit rules treat them alike. */
export type GapPiece = { kind: GapKind; label: string; colors: GapColor[]; item: Item };

const WHITE = { name: "White", hex: "#F4F2EC" };
const CREAM = { name: "Cream", hex: "#E9DFCB" };
const BEIGE = { name: "Beige", hex: "#C6B08D" };
const CAMEL = { name: "Camel", hex: "#B58A57" };
const BROWN = { name: "Brown", hex: "#6B4630" };
const OLIVE = { name: "Olive", hex: "#5C5F42" };
const GREY = { name: "Grey", hex: "#9A9A98" };
const CHARCOAL = { name: "Charcoal", hex: "#45474B" };
const BLACK = { name: "Black", hex: "#1B1B1D" };
const NAVY = { name: "Navy", hex: "#1F2D4D" };
const LIGHT_BLUE = { name: "Light blue", hex: "#B4CBE2" };
const DARK_INDIGO = { name: "Dark indigo", hex: "#27344F" };
const MID_BLUE = { name: "Mid blue", hex: "#5F7FA6" };

const ALL_YEAR = ["spring", "summer", "autumn", "winter"];
const COOL = ["autumn", "winter", "spring"];
const MILD = ["spring", "autumn"];
const WARM = ["spring", "summer"];

type Detail = { formality: number; seasons: string[]; fit?: string; material: string } & Required<Pick<GarmentSemantics, "garmentType" | "fabric" | "fabricWeight">> & GarmentSemantics;

function piece(id: string, kind: GapKind, label: string, colors: GapColor[], detail: Detail): GapPiece {
  const { formality, seasons, fit = "regular", material, ...semantics } = detail;
  const layerRole = kind === "top" ? "base" : semantics.layerRole;
  const slots = kind === "bottom" ? ["bottom"]
    : kind === "shoes" ? ["shoe"]
    : layerRole === "outer" ? ["outerwear"]
    : layerRole === "mid" ? ["top", "outerwear"]
    : semantics.garmentType === "t-shirt" ? ["innerwear", "top"] : ["top"];
  return {
    kind,
    label,
    colors,
    item: {
      id: `gap:${id}`,
      slot: slots[0]!,
      slots,
      title: `${colors[0]!.name} ${label.toLowerCase()}`,
      color: colors[0]!.hex,
      palette: "neutral",
      image: "",
      category: kind === "bottom" ? "bottom" : kind === "shoes" ? "shoe" : "upper",
      layer: layerRole ?? null,
      formality,
      fit,
      color_role: "neutral",
      seasons,
      styles: [formality >= 3 ? "smart-casual" : "minimal"],
      material,
      semantics: {
        pattern: "solid",
        patternScale: "none",
        collarType: "none",
        closure: "none",
        canWearOpen: false,
        silhouetteVolume: "medium",
        length: "regular",
        isSubstantialLayer: kind === "layer",
        isLoungewear: false,
        inferenceConfidence: "high",
        ...semantics,
        ...(layerRole ? { layerRole } : {}),
      },
    },
  };
}

const openLayer = (layerRole: "mid" | "outer", closure: "buttons" | "zip") => ({ layerRole, closure, canWearOpen: true });

export const GAP_PIECES: readonly GapPiece[] = [
  piece("crew-tee", "top", "Crewneck tee", [WHITE, BLACK, GREY], { garmentType: "t-shirt", formality: 2, seasons: ALL_YEAR, material: "cotton", fabric: "cotton", fabricWeight: "light", collarType: "crew", closure: "pullover" }),
  piece("breton-tee", "top", "Breton stripe tee", [{ name: "White and navy", hex: "#D5D6DA" }], { garmentType: "t-shirt", formality: 2, seasons: ALL_YEAR, material: "cotton", fabric: "cotton", fabricWeight: "light", collarType: "crew", closure: "pullover", pattern: "stripe", patternScale: "fine" }),
  piece("oxford-shirt", "top", "Oxford shirt", [LIGHT_BLUE, WHITE], { garmentType: "button-up-shirt", formality: 3, seasons: ALL_YEAR, material: "cotton", fabric: "cotton", fabricWeight: "light", collarType: "point", closure: "buttons", canWearOpen: true }),
  piece("linen-shirt", "top", "Linen shirt", [WHITE, BEIGE, OLIVE], { garmentType: "button-up-shirt", formality: 2, seasons: WARM, fit: "relaxed", material: "linen", fabric: "linen", fabricWeight: "light", collarType: "point", closure: "buttons", canWearOpen: true }),
  piece("knit-polo", "top", "Knitted polo", [NAVY, CREAM, BROWN], { garmentType: "sweater", formality: 3, seasons: ALL_YEAR, material: "fine knit", fabric: "knit", fabricWeight: "light", collarType: "polo", closure: "pullover" }),
  piece("crewneck-sweater", "top", "Crewneck sweater", [GREY, NAVY, CREAM], { garmentType: "sweater", formality: 2, seasons: COOL, material: "wool", fabric: "wool", fabricWeight: "medium", collarType: "crew", closure: "pullover" }),
  piece("roll-neck", "top", "Fine roll neck", [BLACK, CREAM, CHARCOAL], { garmentType: "sweater", formality: 3, seasons: COOL, fit: "slim", material: "fine wool knit", fabric: "wool", fabricWeight: "light", collarType: "turtleneck", closure: "pullover" }),
  piece("hoodie", "top", "Hoodie", [GREY, BLACK, NAVY], { garmentType: "hoodie", formality: 1, seasons: COOL, fit: "relaxed", material: "cotton fleece", fabric: "fleece", fabricWeight: "heavy", collarType: "hood", closure: "pullover", isSubstantialLayer: true }),

  piece("overshirt", "layer", "Overshirt", [NAVY, OLIVE, BROWN], { garmentType: "overshirt", formality: 2, seasons: COOL, fit: "relaxed", material: "cotton twill", fabric: "cotton", fabricWeight: "medium", collarType: "point", ...openLayer("mid", "buttons") }),
  piece("cardigan", "layer", "Cardigan", [GREY, NAVY, CREAM], { garmentType: "cardigan", formality: 2, seasons: COOL, material: "wool", fabric: "wool", fabricWeight: "medium", collarType: "v-neck", ...openLayer("mid", "buttons") }),
  piece("denim-jacket", "layer", "Denim jacket", [MID_BLUE, DARK_INDIGO, BLACK], { garmentType: "jacket", formality: 2, seasons: MILD, material: "denim", fabric: "denim", fabricWeight: "medium", collarType: "point", ...openLayer("outer", "buttons") }),
  piece("bomber", "layer", "Bomber jacket", [BLACK, OLIVE, NAVY], { garmentType: "bomber-jacket", formality: 2, seasons: MILD, material: "nylon", fabric: "synthetic", fabricWeight: "medium", ...openLayer("outer", "zip") }),
  piece("blazer", "layer", "Unstructured blazer", [NAVY, CHARCOAL, BEIGE], { garmentType: "blazer", formality: 3, seasons: COOL, material: "wool", fabric: "wool", fabricWeight: "medium", collarType: "lapel", ...openLayer("outer", "buttons") }),
  piece("trench", "layer", "Trench coat", [BEIGE, NAVY, BLACK], { garmentType: "coat", formality: 3, seasons: MILD, material: "cotton gabardine", fabric: "cotton", fabricWeight: "medium", collarType: "lapel", length: "long", ...openLayer("outer", "buttons") }),
  piece("puffer", "layer", "Puffer jacket", [BLACK, NAVY, OLIVE], { garmentType: "coat", formality: 2, seasons: ["winter"], fit: "relaxed", material: "padded nylon", fabric: "synthetic", fabricWeight: "heavy", silhouetteVolume: "high", ...openLayer("outer", "zip") }),
  piece("wool-coat", "layer", "Wool overcoat", [CAMEL, CHARCOAL, NAVY], { garmentType: "coat", formality: 3, seasons: ["autumn", "winter"], material: "wool", fabric: "wool", fabricWeight: "heavy", collarType: "lapel", length: "long", ...openLayer("outer", "buttons") }),

  piece("straight-jeans", "bottom", "Straight jeans", [DARK_INDIGO, MID_BLUE, BLACK], { garmentType: "jeans", formality: 2, seasons: ALL_YEAR, material: "denim", fabric: "denim", fabricWeight: "medium" }),
  piece("tailored-trousers", "bottom", "Tailored trousers", [BLACK, CHARCOAL, NAVY], { garmentType: "trousers", formality: 3, seasons: ALL_YEAR, material: "wool blend", fabric: "wool", fabricWeight: "medium" }),
  piece("chinos", "bottom", "Chinos", [BEIGE, OLIVE, NAVY], { garmentType: "trousers", formality: 2, seasons: ALL_YEAR, material: "cotton twill", fabric: "cotton", fabricWeight: "medium" }),
  piece("wide-trousers", "bottom", "Wide-leg trousers", [CREAM, BROWN, CHARCOAL], { garmentType: "trousers", formality: 3, seasons: ALL_YEAR, fit: "relaxed", material: "viscose twill", fabric: "synthetic", fabricWeight: "light", silhouetteVolume: "high" }),
  piece("casual-shorts", "bottom", "Casual shorts", [NAVY, BEIGE, OLIVE], { garmentType: "shorts", formality: 2, seasons: WARM, material: "cotton", fabric: "cotton", fabricWeight: "light" }),

  piece("minimal-sneakers", "shoes", "Minimal sneakers", [WHITE, BLACK], { garmentType: "sneaker", formality: 2, seasons: ALL_YEAR, material: "leather", fabric: "leather", fabricWeight: "medium" }),
  piece("loafers", "shoes", "Loafers", [BROWN, BLACK], { garmentType: "dress-shoe", formality: 3, seasons: ["spring", "summer", "autumn"], material: "leather", fabric: "leather", fabricWeight: "medium" }),
  piece("derby-shoes", "shoes", "Derby shoes", [BLACK, BROWN], { garmentType: "dress-shoe", formality: 4, seasons: ALL_YEAR, material: "leather", fabric: "leather", fabricWeight: "medium" }),
  piece("chelsea-boots", "shoes", "Chelsea boots", [BLACK, BROWN], { garmentType: "boot", formality: 3, seasons: COOL, material: "leather", fabric: "leather", fabricWeight: "heavy" }),
  piece("leather-sandals", "shoes", "Leather sandals", [BROWN, BLACK], { garmentType: "sandal", formality: 2, seasons: ["summer"], material: "leather", fabric: "leather", fabricWeight: "light" }),
];
