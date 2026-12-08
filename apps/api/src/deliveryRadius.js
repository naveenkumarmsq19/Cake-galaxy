// Operator's preliminary postcode shortlist; final eligibility depends on a map pin.
export const branchSeeds = [
  {
    "code": "BR01",
    "name": "Peenya",
    "address": "Laggere Main Rd, Preethi Nagar, MEI Colony, Phase 3, Peenya, Bengaluru, Karnataka 560058",
    "basePincode": "560058",
    "coverageCandidates": [
      "560058",
      "560096",
      "560086",
      "560079",
      "560057",
      "560022",
      "560054",
      "560010",
      "560055",
      "560073",
      "560015",
      "560091",
      "560013"
    ],
    "location": {
      "lat": 13.0187067,
      "lng": 77.5200814
    },
    "locationVerified": true
  },
  {
    "code": "BR02",
    "name": "Nagasandra",
    "address": "1st Main Road, Chikkabidrikallu, Nagasandra, near Government School, Bengaluru, Karnataka 560073",
    "basePincode": "560073",
    "coverageCandidates": [
      "560073",
      "562162",
      "560057",
      "560015",
      "560058",
      "560090",
      "560107",
      "560115",
      "560091"
    ],
    "location": {
      "lat": 13.0565259,
      "lng": 77.5065399
    },
    "locationVerified": true
  },
  {
    "code": "BR03",
    "name": "Nagarbhavi",
    "address": "No 1, Cake Galaxy, Nagarabhavi Main Rd, opp. Bank Of Baroda, Govindaraja Nagar Ward, Mudalapalya, Nagarbhavi, Bengaluru, Karnataka 560072",
    "basePincode": "560072",
    "coverageCandidates": [
      "560072",
      "560040",
      "560056",
      "560039",
      "560026",
      "560104",
      "560079",
      "560091",
      "560085",
      "560110",
      "560010",
      "560023",
      "560098"
    ],
    "location": {
      "lat": 12.9686086,
      "lng": 77.5243377
    },
    "locationVerified": true
  },
  {
    "code": "BR04",
    "name": "Hegganahalli",
    "address": "2G64+6M3, 1st Main Rd, Rajagopala Nagar, Hegganahalli, Bengaluru, Karnataka 560058",
    "basePincode": "560058",
    "coverageCandidates": [
      "560058",
      "560057",
      "560073",
      "560091",
      "560079",
      "560086",
      "560096",
      "560072",
      "560110",
      "560015"
    ],
    "location": {
      "lat": 13.010515,
      "lng": 77.5066771
    },
    "locationVerified": true
  },
  {
    "code": "BR05",
    "name": "Arehalli / AGS Layout",
    "address": "82/2, Arehalli Main Rd, AGS Layout, Uttarahalli Hobli, Bengaluru, Karnataka 560061",
    "basePincode": "560061",
    "coverageCandidates": [
      "560061",
      "560085",
      "560070",
      "560111",
      "560078",
      "560062",
      "560098",
      "560050",
      "560041",
      "560109",
      "560108",
      "560028",
      "560026"
    ],
    "location": {
      "lat": 12.9115933,
      "lng": 77.5394951
    },
    "locationVerified": true
  },
  {
    "code": "BR06",
    "name": "Kammagondahalli",
    "address": "3G4M+2PQ, Kammagondahalli, Jalahalli West, Bengaluru, Karnataka 560015",
    "basePincode": "560015",
    "coverageCandidates": [
      "560015",
      "560013",
      "560057",
      "560073",
      "560090",
      "560058",
      "560097",
      "560054",
      "560107",
      "562162"
    ],
    "location": {
      "lat": 13.055088,
      "lng": 77.534359
    },
    "locationVerified": true
  },
  {
    "code": "BR07",
    "name": "Madanayakanahalli",
    "address": "Lakshmipura Rd, Madanayakahalli, Madanayakanahalli, Karnataka 562162",
    "basePincode": "562162",
    "coverageCandidates": [
      "562162",
      "560073",
      "560107",
      "560090",
      "562123",
      "562130"
    ],
    "location": {
      "lat": 13.0562184,
      "lng": 77.4597416
    },
    "locationVerified": true
  }
];
export const radiusMode = () => process.env.DELIVERY_RADIUS_ENABLED === "true";
export const validLocation = point => point != null && typeof point.lat === "number" && typeof point.lng === "number" &&
  Number.isFinite(point.lat) && Number.isFinite(point.lng) && point.lat >= 6 && point.lat <= 38 && point.lng >= 68 && point.lng <= 98;
export function distanceKm(a, b) {
  if (!validLocation(a) || !validLocation(b)) return Infinity;
  const rad = n => n * Math.PI / 180;
  const dLat = rad(b.lat-a.lat), dLng = rad(b.lng-a.lng);
  const h = Math.sin(dLat/2)**2 + Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;
  return 6371.0088 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0,h))));
}
export function nearestBranch(branches, location) {
  if (!validLocation(location)) return null;
  return branches.filter(b => b.active === true && b.locationVerified === true && validLocation(b.location))
    .map(branch => ({ branch, distanceKm: distanceKm(branch.location, location) }))
    .filter(result => result.distanceKm <= 5)
    .sort((a,b) => a.distanceKm-b.distanceKm || String(a.branch.code).localeCompare(String(b.branch.code)))[0] || null;
}
export function candidateMappings(seeds=branchSeeds) {
  const mappings = new Map();
  for (const branch of seeds) for (const pin of branch.coverageCandidates) {
    if (!mappings.has(pin)) mappings.set(pin, branch.code);
  }
  return mappings;
}
export async function migrateBasePincodeIndex(Branch) {
  try {
    for (const idx of await Branch.collection.indexes()) {
      if (idx.unique && Object.keys(idx.key).length === 1 && idx.key.basePincode === 1) {
        try { await Branch.collection.dropIndex(idx.name); }
        catch (error) { if (error.code !== 27) throw error; }
      }
    }
  } catch (error) { if (error.code !== 26) throw error; }
}
export async function seedRadiusAreas(Branch, ServiceArea, deliveryFee) {
  const stored = await Branch.find({}, { code:1, _id:1 }).lean();
  const ids = new Map(stored.map(branch => [branch.code,branch._id]));
  for (const [pincode,code] of candidateMappings()) {
    if (!ids.has(code)) continue;
    await ServiceArea.updateOne({pincode}, {$setOnInsert:{pincode,branchId:ids.get(code),deliveryFee,active:true,radiusOnly:true}}, {upsert:true});
  }
}

// Backfill the operator-supplied map pins for existing matching store records.
 // Never overwrite a subsequently edited address, an operator's own pin, or branch activation.
export async function backfillBranchLocations(Branch) {
  for (const seed of branchSeeds) {
    const identity = { code: seed.code, address: seed.address, basePincode: seed.basePincode };
    const eligible = [
      { "location.lat": { $exists: false }, "location.lng": { $exists: false }, locationVerified: { $ne: true } }
    ];
    if (seed.code === "BR04") eligible.push({ "location.lat": 13.010513, "location.lng": 77.506672, locationVerified: true });
    await Branch.updateOne({ ...identity, $or: eligible }, { $set: { location: seed.location, locationVerified: true } });
  }
}
