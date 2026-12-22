// The travel map (the magnets): a hand-drawn world with a pin for each place in
// content/travel-map.md, and the postcards that belong to it. The land is a
// rough sketch from a few points per continent, wobbled like pencil lines.

import { useState } from 'react'
import { PINS, POSTCARDS } from '../../content/objects'
import { askToOpen } from '../../interaction/store'
import { postcardPicture } from '../../scene/Interactions'
import { Paper } from './Paper'

/** Coastlines, roughly: longitude, latitude pairs. */
const LAND: number[][] = [
  // North and Central America
  [-168, 66, -156, 71, -128, 70, -110, 68, -95, 69, -88, 65, -94, 59, -82, 55, -79, 52, -77, 57, -78, 62, -70, 61, -64, 58, -56, 52, -66, 50, -60, 46, -70, 43.5, -70, 41.5, -75, 39, -76, 35, -81, 31, -80, 25.5, -82.5, 28, -84, 30, -90, 29.5, -97, 27, -97, 21.5, -91, 18.5, -87, 21, -88, 16, -83, 15, -83, 10, -78, 9, -80, 7.5, -85, 10.5, -92, 14.5, -100, 17, -106, 21, -109, 26, -114.5, 31, -112, 27, -110, 23, -115, 29, -118, 34, -124, 40, -124, 48, -131, 54, -140, 60, -152, 59, -164, 55, -158, 58.5, -166, 61],
  // Greenland
  [-55, 60.5, -44, 60, -40, 65, -22, 70, -20, 78, -32, 83, -58, 81, -70, 77, -55, 70, -53, 65],
  // South America
  [-78, 9, -72, 12, -62, 10.5, -51, 4, -50, 0, -35, -6, -39, -15, -41, -22, -48, -26, -53, -33, -58, -35, -62, -39, -65, -43, -68, -50, -69, -54, -74, -52, -74, -42, -71, -30, -70, -19, -76, -14, -81, -6, -80, 0, -77.5, 4],
  // Africa
  [-6, 35.5, 10, 37, 11, 33.5, 20, 31, 32, 31, 35, 28, 37, 20, 43, 12, 51, 11.5, 47, 4, 40, -4, 40, -15, 35, -22, 32, -28, 27, -34, 19, -34.5, 15, -26, 12, -17, 13, -8, 9, 0, 9, 4.5, 4, 6, -8, 4.5, -14, 9, -17, 14.5, -17, 21, -13, 28],
  // Europe and Asia
  [-9, 37, -9, 43, -2, 43.5, -1.5, 46.5, -4.5, 48.5, 2, 51, 8, 54, 8, 57, 11, 56, 11, 54, 20, 54.5, 22, 57.5, 28, 59.5, 22, 60, 21.5, 63, 25, 65.5, 21.5, 65.5, 17, 61.5, 18.5, 60, 16, 56.5, 12.5, 56, 10.5, 59, 6, 58.5, 5, 62, 13, 66, 19, 70, 28, 71, 40, 67.5, 33, 66.5, 40, 64.5, 45, 68, 60, 69, 68, 68.5, 70, 73, 80, 72.5, 104, 77.5, 114, 74, 130, 71.5, 150, 71.5, 170, 69.5, 180, 68.5, 178, 63, 163, 60, 162, 55, 157, 51, 156, 57, 162, 61, 150, 59.5, 142, 59, 136, 54.5, 141, 52, 138, 46, 131, 43, 127.5, 40, 129, 35.5, 126.5, 34.5, 125, 38, 121.5, 39, 118, 39, 122, 37, 119.5, 35, 122, 31, 119, 25.5, 110, 21, 106, 19.5, 109, 13, 106.5, 8.8, 105, 10, 100.5, 13.5, 100, 8, 103.5, 1.5, 100.5, 4, 98, 9, 98, 16, 94.5, 16, 91, 22.5, 87, 21, 80.5, 15.5, 80, 11, 77.5, 8, 73, 17, 72.5, 21, 67, 25, 57, 26, 50, 30, 51.5, 25, 56.5, 26, 59.5, 22.5, 55, 17.5, 45, 13, 42.5, 16, 39, 21.5, 35, 28, 34, 31.5, 36, 36.5, 30.5, 36.5, 26.5, 38.5, 29, 41, 40.5, 41, 38, 46.5, 34, 45, 31, 46.5, 28.5, 42.5, 26, 40.5, 23.5, 40.5, 24, 38, 22.5, 36.5, 19.5, 41, 13.5, 45.5, 12.5, 44, 18.5, 40, 16, 38, 15.5, 40.5, 10.5, 43, 7.5, 44, 3.5, 43, 0, 40, -2, 36.8],
  // Great Britain, Ireland, Iceland
  [-5, 50, 1.4, 51, 1.6, 53, -2, 56, -3.5, 58.6, -6, 57, -3, 54, -5, 52],
  [-10, 52, -6.5, 52.2, -6, 54.8, -9.5, 54],
  [-24, 65.5, -18, 63.4, -13.8, 65, -16, 66.5, -22, 66],
  // Japan
  [130, 31.5, 136, 33.8, 140.5, 35.5, 142, 39.5, 145, 43.3, 142, 45.4, 140, 42, 139.5, 38.5, 133, 35.4],
  // Sumatra, Java and Bali, Borneo, Sulawesi, the Philippines, New Guinea
  [95.5, 5.5, 104, -2, 105.5, -5.8, 101, -3],
  [105.5, -6.3, 114, -7.5, 116, -8.5, 108, -7.7],
  [109, 1.5, 117, 7, 118.5, 1, 116, -4, 110.5, -3],
  [119.5, 0.5, 125, 1.5, 121, -1, 122.5, -5, 119.5, -5.3],
  [120.5, 18.3, 122.3, 18, 124, 12.5, 126.5, 7, 122, 7, 120, 14],
  [131, -1, 141, -2.7, 150.5, -10.5, 143, -9, 138, -8.2, 133, -4],
  // Taiwan, Sri Lanka, Madagascar
  [121, 25.2, 122, 25, 120.8, 22],
  [80, 9.5, 81.8, 7.5, 80.3, 6],
  [49.3, -12.2, 50.3, -16, 47, -25, 43.7, -23, 44.5, -16.5],
  // Australia, Tasmania, New Zealand
  [114, -22, 122, -18, 130.5, -12, 136.5, -12, 136, -15.5, 140.5, -17.5, 142.5, -10.8, 146, -19, 153, -25.5, 150, -37.5, 140.5, -38, 137, -34, 131, -31.5, 118, -35, 115, -33.5],
  [145, -40.8, 148.3, -41, 147, -43.6],
  [172.8, -34.5, 178.3, -37.8, 175, -41.5, 173.8, -39],
  [172.8, -40.6, 174, -42, 169, -46.5, 166.6, -45.8],
  // Cuba, Hispaniola, Puerto Rico
  [-84.8, 22, -80, 23.1, -74.3, 20.1, -78, 20],
  [-74.3, 18.5, -72, 19.9, -68.5, 18.7],
  [-67.2, 18.5, -65.6, 18.4, -66, 18],
]
const VIEW = { w: 720, h: 330, top: 78, bottom: -57 }
const px = (lon: number, lat: number): [number, number] => [((lon + 180) / 360) * VIEW.w, ((VIEW.top - lat) / (VIEW.top - VIEW.bottom)) * VIEW.h]

/** A smooth closed curve through the points. */
function coast(points: number[]) {
  const p: [number, number][] = []
  for (let i = 0; i < points.length; i += 2) p.push(px(points[i], points[i + 1]))
  const mid = (a: [number, number], b: [number, number]) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`
  return `M${mid(p[p.length - 1], p[0])}` + p.map((q, i) => `Q${q[0].toFixed(1)} ${q[1].toFixed(1)} ${mid(q, p[(i + 1) % p.length])}`).join('') + 'Z'
}
const LAND_PATH = LAND.map(coast).join('')
/** Labels that would run into a neighbour's go to the left of their pin. */
const LEFT = new Set(['San Francisco', 'Hollywood'])

export function TravelMap() {
  const [chosen, setChosen] = useState<string | null>(PINS[0]?.name ?? null)
  const pin = PINS.find((p) => p.name === chosen)
  const cards = POSTCARDS.filter((c) => c.pin && c.pin.toLowerCase() === chosen?.toLowerCase())
  return (
    <Paper title="Places in this room" className="map-panel">
      <svg className="travel-map" viewBox={`0 0 ${VIEW.w} ${VIEW.h}`} role="group" aria-label="World map">
        <defs>
          <filter id="pencil" x="-2%" y="-2%" width="104%" height="104%">
            <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" />
            <feDisplacementMap in="SourceGraphic" scale="4" />
          </filter>
          <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
            <rect width="6" height="6" fill="#e9efcf" />
            <path d="M0 0V6" stroke="#c9d5a3" strokeWidth="1.6" />
          </pattern>
        </defs>
        <g filter="url(#pencil)">
          {[60, 30, 0, -30].map((lat) => (
            <path key={lat} d={`M8 ${px(0, lat)[1]}H${VIEW.w - 8}`} className="map-line" />
          ))}
          <path d={LAND_PATH} fill="url(#hatch)" className="map-land" />
          {[[95, 215], [330, 250], [590, 255]].map(([x, y]) => (
            <path key={x} d={`M${x} ${y}q5-6 10 0t10 0t10 0`} className="map-wave" />
          ))}
        </g>
        {PINS.map((p) => {
          const [x, y] = px(p.lon, p.lat)
          const left = LEFT.has(p.name)
          const on = p.name === chosen
          return (
            <g key={p.name} className={`map-pin${on ? ' is-on' : ''}`} transform={`translate(${x} ${y})`} role="button" tabIndex={0} aria-pressed={on} aria-label={p.name} onClick={() => setChosen(p.name)} onKeyDown={(e) => e.key === 'Enter' && setChosen(p.name)}>
              <circle r={16} fill="transparent" cy={-8} />
              <path d="M0 0C-3-6-7-9-7-14a7 7 0 0 1 14 0C7-9 3-6 0 0Z" />
              <circle cy={-14} r={2.6} fill="#fffaf0" />
              <text x={left ? -10 : 10} y={p.name === 'Hollywood' ? 2 : -10} textAnchor={left ? 'end' : 'start'}>
                {p.name}
              </text>
            </g>
          )
        })}
      </svg>
      {pin && (
        <div className="map-place">
          <h3>{pin.name}</h3>
          {pin.note && <p>{pin.note}</p>}
          {cards.length > 0 ? (
            <div className="map-cards">
              {cards.map((c) => (
                <button key={c.id} onClick={() => askToOpen('postcards', c.id)} aria-label={`Open the ${c.place || c.id} postcard`}>
                  <img src={postcardPicture(c.id) ?? undefined} alt="" />
                </button>
              ))}
            </div>
          ) : (
            !pin.note && <p className="map-none">A magnet on the wall, but no postcard from here.</p>
          )}
        </div>
      )}
    </Paper>
  )
}
