import test from "node:test";
import assert from "node:assert/strict";
import { branchSeeds, distanceKm, nearestBranch, candidateMappings, migrateBasePincodeIndex, backfillBranchLocations } from "../src/deliveryRadius.js";
const point={lat:13,lng:77.5};
const b=(code,lat,extra={})=>({code,active:true,locationVerified:true,location:{lat,lng:77.5},...extra});
test("seven stores preserve existing IDs and allow shared pincode",()=>{
  assert.equal(branchSeeds.length,7);
  assert.equal(new Set(branchSeeds.map(x=>x.code)).size,7);
  assert.equal(branchSeeds.filter(x=>x.basePincode==="560058").length,2);
  assert.equal(branchSeeds.filter(x=>x.locationVerified).length,7);
  assert.ok(candidateMappings().has("562162"));
  assert.ok(candidateMappings().has("560058"));
});
test("nearest active verified branch is selected even if nearer branch is disabled",()=>{
  const selected=nearestBranch([b("A",13.02),b("B",13.001,{active:false}),b("C",13.002,{locationVerified:false}),b("D",13.01)],point);
  assert.equal(selected.branch.code,"D");
  assert.ok(selected.distanceKm < 2);
});
test("five kilometre boundary rejects farther pins; invalid or missing pins fail closed",()=>{
  const delta=5/6371.0088*180/Math.PI;
  assert.ok(Math.abs(distanceKm(point,{lat:13+delta,lng:77.5})-5)<1e-8);
  assert.ok(nearestBranch([b("A",13+delta-1e-7)],point));
  assert.equal(nearestBranch([b("A",13+delta+1e-7)],point),null);
  assert.equal(nearestBranch([b("A",13)],null),null);
  assert.equal(nearestBranch([b("A",13)],{lat:"13",lng:77.5}),null);
});
test("ties deterministic and unverified or invalid coordinates never match",()=>{
  assert.equal(nearestBranch([b("B",13),b("A",13)],point).branch.code,"A");
  assert.equal(nearestBranch([b("A",13,{locationVerified:false}),b("B",13,{location:{lat:NaN,lng:77.5}})],point),null);
});
test("index migration drops only obsolete unique postcode index",async()=>{
  const dropped=[];
  await migrateBasePincodeIndex({collection:{indexes:async()=>[{name:"_id_",key:{_id:1},unique:true},{name:"basePincode_1",key:{basePincode:1},unique:true},{name:"code_1",key:{code:1},unique:true}],dropIndex:async name=>dropped.push(name)}});
  assert.deepEqual(dropped,["basePincode_1"]);
});

test("all seven supplied pins are valid and each store selects itself at its own location",()=>{
  const active = branchSeeds.map(s=>({...s,active:true}));
  for(const branch of active){
    assert.equal(nearestBranch(active,branch.location).branch.code,branch.code);
    assert.equal(nearestBranch(active,branch.location).distanceKm,0);
  }
  assert.equal(candidateMappings().size,40);
  assert.deepEqual(active.find(s=>s.code==="BR07").location,{lat:13.0562184,lng:77.4597416});
  assert.deepEqual(active.find(s=>s.code==="BR04").location,{lat:13.010515,lng:77.5066771});
});
test("coordinate backfill keeps store identity and changes only missing or old seeded map pins",async()=>{
  const calls=[];
  await backfillBranchLocations({updateOne:async(filter,update)=>calls.push({filter,update})});
  assert.equal(calls.length,7);
  for(const {filter,update} of calls){
    const seed=branchSeeds.find(s=>s.code===filter.code);
    assert.equal(filter.address,seed.address);
    assert.equal(filter.basePincode,seed.basePincode);
    assert.deepEqual(filter.$or[0],{"location.lat":{$exists:false},"location.lng":{$exists:false},locationVerified:{$ne:true}});
    assert.deepEqual(update,{$set:{location:seed.location,locationVerified:true}});
  }
  assert.equal(calls.find(c=>c.filter.code==="BR04").filter.$or.length,2);
  assert.equal(calls.filter(c=>c.filter.code!=="BR04"&&c.filter.$or.length!==1).length,0);
});
