import assert from "node:assert/strict";
import { test } from "node:test";
import { ParameterSetChangeDetector } from "../parameterSetChange";

const START = [0, 0, 0, 1];
const SPS_PORTRAIT = [0x67, 0x42, 0xc0, 0x1f, 0xda, 0x02, 0xd0];
const SPS_LANDSCAPE = [0x67, 0x42, 0xc0, 0x1f, 0xda, 0x05, 0x00];
const PPS = [0x68, 0xce, 0x3c, 0x80];
const IDR = [0x65, 0x88, 0x84, 0x00];
const SLICE = [0x41, 0x9a, 0x02];

function stream(...units: number[][]): Uint8Array {
  return Uint8Array.from(units.flatMap((unit) => [...START, ...unit]));
}

test("the first SPS of a connection is not a change", () => {
  const detector = new ParameterSetChangeDetector();
  assert.equal(detector.changedBy(stream(SPS_PORTRAIT, PPS)), false);
});

test("the same SPS resent before every key frame is not a change", () => {
  const detector = new ParameterSetChangeDetector();
  detector.changedBy(stream(SPS_PORTRAIT, PPS));
  assert.equal(detector.changedBy(stream(SPS_PORTRAIT, PPS, IDR)), false);
  assert.equal(detector.changedBy(stream(SLICE)), false);
  assert.equal(detector.changedBy(stream(SPS_PORTRAIT, PPS, IDR)), false);
});

test("a different SPS is a change, once", () => {
  const detector = new ParameterSetChangeDetector();
  detector.changedBy(stream(SPS_PORTRAIT, PPS));
  assert.equal(detector.changedBy(stream(SPS_LANDSCAPE, PPS)), true);
  assert.equal(detector.changedBy(stream(SPS_LANDSCAPE, PPS, IDR)), false);
});

test("an SPS in a message that also carries slices is still seen", () => {
  const detector = new ParameterSetChangeDetector();
  detector.changedBy(stream(SPS_PORTRAIT, PPS, IDR));
  assert.equal(detector.changedBy(stream(SPS_LANDSCAPE, PPS, IDR)), true);
});

test("three-byte start codes are recognised", () => {
  const detector = new ParameterSetChangeDetector();
  detector.changedBy(Uint8Array.from([0, 0, 1, ...SPS_PORTRAIT, 0, 0, 1, ...PPS]));
  assert.equal(detector.changedBy(Uint8Array.from([0, 0, 1, ...SPS_LANDSCAPE, 0, 0, 1, ...PPS])), true);
});
