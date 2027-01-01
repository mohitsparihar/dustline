// Hand-picked places for the Bengaluru free roam: districts on the map, landmarks, and what gets built where.
// Coordinates are latitude, longitude.

// Big labels and fast-travel stops. [id, name, lat, lon, about]
export const STOPS = [
  ['mg', 'MG Road', 12.9752, 77.6066, 'The Purple Line runs over the old parade road.'],
  ['vidhana', 'Vidhana Soudha', 12.9787, 77.5925, 'Granite, lawns and the High Court across the road.'],
  ['majestic', 'Majestic', 12.9772, 77.5713, 'Every bus in the city ends up here.'],
  ['chickpet', 'Chickpet and KR Market', 12.9655, 77.5765, 'Silk, flowers and very narrow lanes.'],
  ['indiranagar', 'Indiranagar', 12.9719, 77.6412, '100 Feet Road and its side streets.'],
  ['koramangala', 'Koramangala', 12.9352, 77.6245, '80 Feet Road, cafés and start-ups.'],
  ['hsr', 'HSR Layout', 12.9116, 77.6446, '27th Main and its numbered sectors.'],
  ['silkboard', 'Silk Board Junction', 12.9172, 77.6228, 'The most famous traffic jam in India.'],
  ['bellandur', 'Bellandur', 12.9262, 77.6762, 'The lake, the Outer Ring Road and glass offices.'],
  ['marathahalli', 'Marathahalli', 12.9560, 77.7010, 'Where the Outer Ring meets Old Airport Road.'],
  ['ecity', 'Electronic City', 12.8452, 77.6635, 'Campuses at the end of the elevated expressway.'],
  ['ecity2', 'Electronic City Phase 2', 12.8440, 77.6760, 'Wide campus roads and metro pillars.'],
  ['whitefield', 'Whitefield', 12.9698, 77.7500, 'Old village, new towers.'],
  ['itpl', 'ITPL', 12.9868, 77.7345, 'The tech park that started Whitefield.'],
  ['sarjapur', 'Sarjapur Road', 12.9105, 77.6845, 'Apartments all the way to the horizon.'],
  ['varthur', 'Varthur', 12.9407, 77.7465, 'Lakeside road on the eastern edge.'],
  ['panathur', 'Panathur', 12.9362, 77.7040, 'Tight roads between the tech parks.'],
  ['krpuram', 'KR Puram', 13.0035, 77.6830, 'The hanging bridge and Old Madras Road.'],
  ['hebbal', 'Hebbal', 13.0355, 77.5975, 'Flyover loops beside the lake.'],
  ['manyata', 'Manyata and Nagavara', 13.0440, 77.6180, 'Outer Ring Road, north side.'],
  ['yelahanka', 'Yelahanka', 13.1005, 77.5940, 'Wide roads and the air base.'],
  ['airport', 'Kempegowda Airport', 13.1985, 77.7000, 'A long straight run up Ballari Road.'],
  ['malleswaram', 'Malleswaram', 13.0030, 77.5700, 'Margosa Road and its cross streets.'],
  ['rajajinagar', 'Rajajinagar', 12.9900, 77.5530, 'Chord Road and the temple hill.'],
  ['yeshwanthpur', 'Yeshwanthpur', 13.0240, 77.5480, 'Markets, trains and Tumakuru Road.'],
  ['peenya', 'Peenya', 13.0320, 77.5230, 'Workshops and factory sheds.'],
  ['vijayanagar', 'Vijayanagar', 12.9719, 77.5370, 'Busy west side high streets.'],
  ['jayanagar', 'Jayanagar', 12.9279, 77.5830, 'Tree-lined mains and 4th Block.'],
  ['basavanagudi', 'Basavanagudi', 12.9430, 77.5735, 'Gandhi Bazaar and Bull Temple Road.'],
  ['banashankari', 'Banashankari', 12.9190, 77.5735, 'The temple and the Green Line.'],
  ['jpnagar', 'JP Nagar', 12.9070, 77.5900, 'Quiet phases off the ring road.'],
  ['btm', 'BTM Layout', 12.9160, 77.6100, 'Hostels, food streets and Madiwala lake.'],
  ['bannerghatta', 'Bannerghatta Road', 12.8890, 77.5975, 'South to the hills.'],
  ['ulsoor', 'Ulsoor Lake', 12.9790, 77.6200, 'Islands in the middle of the city.'],
  ['frazer', 'Frazer Town', 12.9970, 77.6140, 'Old cantonment streets.'],
  ['kengeri', 'Kengeri', 12.9150, 77.4840, 'Mysuru Road heads west.'],
  ['nagarbhavi', 'Nagarbhavi', 12.9600, 77.5110, 'Ring road above the university.'],
  ['rtnagar', 'RT Nagar', 13.0220, 77.5950, 'Homes between Hebbal and Mekhri Circle.'],
  ['hennur', 'Hennur', 13.0270, 77.6310, 'North-east on the ring.'],
  ['begur', 'Begur', 12.8770, 77.6300, 'Old fort village in the new south.'],
];

// [id, name, lat, lon, width, depth, clear]  clear: metres kept free of houses around it
export const LANDMARKS = [
  ['vidhana', 'Vidhana Soudha', 12.9797, 77.5906, 110, 54, 75],
  ['highcourt', 'High Court', 12.9778, 77.5927, 90, 26, 60],
  ['palace', 'Bangalore Palace', 12.9986, 77.5920, 62, 44, 70],
  ['glasshouse', 'Lalbagh Glass House', 12.9498, 77.5866, 60, 34, 50],
  ['lalbaghrock', 'Kempegowda Tower, Lalbagh', 12.9498, 77.5840, 40, 40, 30],
  ['iskcon', 'ISKCON Temple', 13.0098, 77.5511, 50, 50, 45],
  ['basilica', "St Mary's Basilica", 12.9839, 77.6045, 24, 46, 30],
  ['ubcity', 'UB City', 12.9723, 77.5959, 50, 40, 45],
  ['stadium', 'Chinnaswamy Stadium', 12.9788, 77.5995, 150, 130, 85],
  ['wtc', 'World Trade Center', 13.0123, 77.5562, 46, 36, 40],
  ['bulltemple', 'Bull Temple', 12.9428, 77.5681, 22, 30, 24],
  ['townhall', 'Town Hall', 12.9636, 77.5856, 36, 30, 28],
  ['infosys', 'Glass Pyramid, Electronic City', 12.8480, 77.6620, 46, 46, 45],
  ['planetarium', 'Planetarium', 12.9846, 77.5901, 34, 34, 28],
  ['airport', 'Airport Terminal', 13.1990, 77.7068, 240, 60, 140],
  ['phoenix', 'Mahadevapura Mall', 12.9970, 77.6965, 90, 60, 60],
];

// What is built where. [lat, lon, radius m, kind]. The first match wins.
export const ZONES = [
  [12.9660, 77.5770, 950, 'market'], [12.9772, 77.5735, 600, 'market'], [12.9850, 77.6045, 480, 'market'], [12.9440, 77.5715, 320, 'market'],
  [12.9752, 77.6050, 1250, 'cbd'], [12.9670, 77.6010, 900, 'cbd'], [12.9868, 77.5960, 600, 'green'],
  [12.8480, 77.6640, 1700, 'tech'], [12.8420, 77.6780, 1500, 'tech'], [12.9868, 77.7345, 1100, 'tech'], [12.9790, 77.7240, 900, 'tech'],
  [13.0480, 77.6200, 950, 'tech'], [12.9790, 77.6610, 600, 'tech'], [12.9510, 77.6430, 650, 'tech'], [12.9262, 77.6815, 900, 'tech'],
  [12.9370, 77.6930, 1100, 'tech'], [12.9480, 77.6990, 700, 'tech'], [12.9800, 77.6950, 800, 'tech'], [12.9920, 77.6990, 500, 'tech'],
  [13.0310, 77.5180, 2300, 'works'], [12.8130, 77.6900, 2200, 'works'], [12.9960, 77.6640, 600, 'works'],
  [13.0060, 77.5790, 800, 'green'], [12.9430, 77.5735, 900, 'green'], [12.9280, 77.5830, 1500, 'green'], [12.9719, 77.6412, 1200, 'green'],
  [13.0030, 77.5700, 900, 'green'], [12.9352, 77.6245, 1400, 'green'], [12.9116, 77.6430, 1700, 'homes'], [12.9140, 77.6100, 1100, 'homes'],
  [12.9050, 77.6900, 2200, 'flats'], [12.8950, 77.6700, 1800, 'flats'], [12.9362, 77.7100, 1300, 'flats'], [12.9500, 77.7350, 2200, 'flats'],
  [12.9700, 77.7500, 2000, 'flats'], [13.0650, 77.6350, 2200, 'flats'], [13.0500, 77.6600, 2000, 'flats'], [12.8800, 77.5600, 2500, 'flats'],
  [12.8850, 77.6000, 1800, 'flats'], [13.1000, 77.5850, 2000, 'homes'],
];

// Where the pink trumpet trees (Tabebuia rosea, which the city calls its cherry blossom) are known for flowering. [name, lat, lon, metres]
// From newspaper and city guides: Outer Ring Road between Marathahalli and Silk Board, BTM and Madiwala lake, Jayanagar 4th Block, Lalbagh,
// Cubbon Park, AECS Layout, Whitefield and Yelahanka.
export const BLOOM = [
  ['Outer Ring Road blossoms, Marathahalli', 12.9500, 77.6990, 900],
  ['Outer Ring Road blossoms, Bellandur', 12.9290, 77.6800, 1000],
  ['Outer Ring Road blossoms, HSR', 12.9190, 77.6480, 1100],
  ['BTM and Madiwala Lake blossoms', 12.9100, 77.6150, 800],
  ['Jayanagar 4th Block blossoms', 12.9285, 77.5835, 700],
  ['Lalbagh blossoms', 12.9500, 77.5850, 600],
  ['Cubbon Park blossoms', 12.9760, 77.5930, 700],
  ['AECS Layout blossoms', 12.9640, 77.7130, 700],
  ['Whitefield blossoms', 12.9700, 77.7480, 900],
  ['Yelahanka blossoms', 13.1000, 77.5930, 800],
];
