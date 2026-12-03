import type { TourId } from "@/lib/tours";
import type { TourDef } from "../types";
import { coachTour } from "./coach";
import { deliveryTour } from "./delivery";
import { kitchenTour } from "./kitchen";
import { kitchenTourAm } from "./kitchen-am";
import { nutritionistTour } from "./nutritionist";
import { operationsTour } from "./operations";
import { ownerTour } from "./owner";

export const TOURS: Record<TourId, TourDef> = {
  owner: ownerTour,
  operations: operationsTour,
  nutritionist: nutritionistTour,
  kitchen: kitchenTour,
  delivery: deliveryTour,
  coach: coachTour,
};

/** The tour as shown in this language (D703): Amharic for the kitchen tour, English for the rest. */
export function tourDef(id: TourId, lang: "am" | "en" = "en"): TourDef {
  if (lang === "am" && id === "kitchen") return kitchenTourAm;
  return TOURS[id];
}
