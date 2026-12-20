import type { ArenaDrill, ParkingKind, RouteKind, TrafficDensity, WeatherKind } from '../types';

/** כל הטקסטים בעברית לבוררים — במקום אחד, כדי שיהיה קל לשנות */
export const LABELS = {
  route: { neighborhood: 'שכונה · 30', city: 'עירוני · 50', highway: 'דרך מהירה · 110', mountain: 'הררי · 80' } satisfies Record<RouteKind, string>,
  weather: { day: 'יום', sunset: 'שקיעה', night: 'לילה', rain: 'גשם', fog: 'ערפל' } satisfies Record<WeatherKind, string>,
  traffic: { light: 'דלילה', normal: 'רגילה', heavy: 'עמוסה' } satisfies Record<TrafficDensity, string>,
  parking: { perpendicular: 'בניצב', parallel: 'במקביל', slope: 'בעלייה' } satisfies Record<ParkingKind, string>,
  drill: { slalom: 'סלאלום', moose: 'מבחן האייל', wetBrake: 'בלימה רטובה' } satisfies Record<ArenaDrill, string>,
};

export function options<T extends string>(map: Record<T, string>): { value: T; label: string }[] {
  return (Object.keys(map) as T[]).map((value) => ({ value, label: map[value] }));
}
