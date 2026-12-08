import test from "node:test";
import assert from "node:assert/strict";
import { branchSeeds, distanceKm, nearestBranch, candidateMappings, migrateBasePincodeIndex } from "../src/deliveryRadius.js";
const point={lat:13,lng:77.5};
const b=(code,lat,extra={})=>({code,active:true,locationVerified:true,location:{lat,lng:77.5},...extra});
test("seven stores preserve existing IDs and allow shared pincode",()=>{
  assert.equal(branchSeeds.length,7);
  assert.equal(new Set(branchSeeds.map(x=>x.code)).size,7);
  assert.equal(branchSeeds.filter(x=>x.basePincode==="560058").length,2);
  assert.equal(branchSeeds.filter(x=>x.locationVerified).length,2);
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
