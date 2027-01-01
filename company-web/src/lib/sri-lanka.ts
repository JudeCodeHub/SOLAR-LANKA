import { DISTRICTS } from "@/lib/company-options";

// Latitude and longitude of each district's main town, listed north to south.
export const PLACES: Record<(typeof DISTRICTS)[number], [number, number]> = {
  Jaffna: [9.66, 80.02],
  Kilinochchi: [9.39, 80.4],
  Mullaitivu: [9.22, 80.72],
  Mannar: [8.98, 79.95],
  Vavuniya: [8.75, 80.5],
  Trincomalee: [8.55, 81.17],
  Anuradhapura: [8.33, 80.4],
  Puttalam: [8.03, 79.87],
  Polonnaruwa: [7.93, 81.0],
  Batticaloa: [7.73, 81.65],
  Kurunegala: [7.49, 80.36],
  Matale: [7.47, 80.62],
  Kandy: [7.29, 80.63],
  Ampara: [7.29, 81.67],
  Kegalle: [7.25, 80.35],
  Gampaha: [7.09, 80.0],
  "Nuwara Eliya": [6.97, 80.77],
  Badulla: [6.99, 81.06],
  Colombo: [6.92, 79.88],
  Monaragala: [6.87, 81.35],
  Ratnapura: [6.68, 80.4],
  Kalutara: [6.58, 80.0],
  Hambantota: [6.15, 81.12],
  Galle: [6.07, 80.22],
  Matara: [5.97, 80.55],
};

// A simplified outline of the island, as longitude and latitude.
const COAST: [number, number][] = [
  [80.25, 9.83], [80.55, 9.55], [80.85, 9.3], [81.0, 8.95], [81.22, 8.6], [81.4, 8.2], [81.65, 7.85],
  [81.84, 7.45], [81.87, 7.0], [81.72, 6.55], [81.35, 6.2], [80.85, 6.05], [80.6, 5.92], [80.2, 6.02],
  [79.97, 6.45], [79.85, 6.93], [79.82, 7.4], [79.72, 7.9], [79.75, 8.25], [79.9, 8.55], [79.92, 9.0],
  [80.1, 9.3], [80.08, 9.5], [79.92, 9.7],
];

export const x = (lng: number) => (lng - 79.5) * 160;
export const y = (lat: number) => (9.95 - lat) * 160;

function onLand(lng: number, lat: number) {
  let inside = false;
  for (let i = 0, j = COAST.length - 1; i < COAST.length; j = i++) {
    const [ax, ay] = COAST[i];
    const [bx, by] = COAST[j];
    if (ay > lat !== by > lat && lng < ((bx - ax) * (lat - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

export const DOTS: [number, number][] = [];
for (let lat = 5.95; lat < 9.85; lat += 0.075)
  for (let lng = 79.7; lng < 81.9; lng += 0.075) if (onLand(lng, lat)) DOTS.push([lng, lat]);
