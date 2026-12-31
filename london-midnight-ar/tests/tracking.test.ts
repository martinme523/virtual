import assert from 'node:assert/strict';
import { test } from 'node:test';
import { angleDelta, heading, openPalm, screenPalm } from '../src/tracking.ts';

const open = [
  [.48,.83],[.42,.73],[.36,.64],[.29,.57],[.21,.53],
  [.42,.60],[.39,.48],[.37,.35],[.36,.24],
  [.49,.58],[.48,.41],[.48,.28],[.48,.17],
  [.55,.60],[.56,.45],[.56,.32],[.57,.23],
  [.61,.65],[.65,.54],[.67,.44],[.68,.36],
].map(([x,y])=>({x,y,z:0,visibility:1}));

test('an open palm is accepted, curled fingers and a tucked thumb are rejected',()=>{
  assert.equal(openPalm(open,'Left'),true);
  assert.equal(openPalm(open,'Right'),false);
  const opposite=open.map(point=>({...point,x:1-point.x}));
  assert.equal(openPalm(opposite,'Right'),true);
  const curled=open.map(point=>({...point}));
  curled[12]={...curled[9],y:curled[9].y+.05};
  assert.equal(openPalm(curled),false);
  const tucked=open.map(point=>({...point}));
  tucked[4]={...tucked[5],x:tucked[5].x-.02};
  assert.equal(openPalm(tucked),false);
  assert.equal(openPalm([]),false);
});

test('portrait video cropping and selfie mirroring give reciprocal screen coordinates',()=>{
  const a=screenPalm(open,1280,720,390,844,false);
  const b=screenPalm(open,1280,720,390,844,true);
  assert.ok(Math.abs(a.x+b.x-390)<0.001);
  assert.equal(a.y,b.y);
  assert.ok(Math.abs(a.scale-b.scale)<0.001);
});

test('phone yaw distinguishes left from right and crosses the compass seam',()=>{
  assert.equal(angleDelta(heading(325,90,0)!,heading(0,90,0)!),35);
  assert.equal(angleDelta(heading(35,90,0)!,heading(0,90,0)!),-35);
  assert.equal(angleDelta(5,355),10);
  assert.equal(heading(0,0,0),null);
});
