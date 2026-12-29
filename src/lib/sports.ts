export type Sport = 'run' | 'trail' | 'road' | 'gravel' | 'mtb' | 'swim'

type Def = {
  id: Sport
  brouter: string | null
  valhalla: 'pedestrian' | 'bicycle' | null
  first: 'brouter' | 'valhalla'
}

/** Which public router draws the line for each sport; the other one is the fallback. */
export const SPORTS: Def[] = [
  { id: 'run', brouter: 'shortest', valhalla: 'pedestrian', first: 'valhalla' },
  { id: 'trail', brouter: 'hiking-mountain', valhalla: 'pedestrian', first: 'brouter' },
  { id: 'road', brouter: 'fastbike', valhalla: 'bicycle', first: 'brouter' },
  { id: 'gravel', brouter: 'gravel', valhalla: 'bicycle', first: 'brouter' },
  { id: 'mtb', brouter: 'mtb', valhalla: 'bicycle', first: 'brouter' },
  { id: 'swim', brouter: null, valhalla: null, first: 'brouter' },
]
