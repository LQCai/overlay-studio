import assert from "node:assert/strict";
import { stageSize } from "../src/overlay/stage-size.mjs";

const { w: vW, h: vH } = stageSize("v");
assert.equal(vW, 1080);
assert.equal(vH, 1920);
const maxSidePlateV = Math.round(700 * (vW / 1920)) - Math.round(120 * (vW / 1920));
assert.ok(maxSidePlateV < 580);

console.log("stage-geom.test.mjs ok");